// 本番の認証はページ配信前のCloudflare Accessで行う。設定と旧実装: docs/deployment.md。

// 出力サイズ。16:9のフルHD
const OUT = {w:1920, h:1080};

// 写真の帯。上端=metrics().barH、下端=perfY-notchR（切り欠きの青を除く）。
// 配置変更時の反映手順: docs/design.md「動画の切り出しとマス目探し」。
const PHOTO_TOP = 167/2048, PHOTO_BOTTOM = 1559/2048;

// 左右は紙のカード内に限定する。台紙の青を含めると紙色による外周削りが止まる。
const PHOTO_LEFT = 16/2048, PHOTO_RIGHT = 2032/2048;

// 並び順コードの形式・復号は写真作成側と共通。読み取り位置だけは画像内の割合で持つ。
// 配置変更時は index.html の metrics() と位置を照合する。
const {start: CODE_START, stop: CODE_STOP, dataSize: CODE_DATA,
  codeWhiten, crc16, codeParse} = ImageCode;
const CODE = {...ImageCode.spec,
  x: 1886/2048, y: 1628/2048,
  colW: ImageCode.spec.colW/2048, step: ImageCode.spec.step/2048,
};
// 押印は強い青。紙とインクは青と赤の差が小さいので、この差で「押印に潰された列」を外せる
const CODE_STAMP_BLUE = 26;

// 画像からコードを読む。読めなければ null。
// 1組は2列にまたがるので、左から2列ずつ組にして、最初に通ったものを返す
function readCode(img){
  // canvas をそのまま渡せるようにしておく（?selftest=1 は作り物の絵で読み戻す）
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if(!w || !h) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', {willReadFrequently:true});
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, w, h).data;
  const colW = CODE.colW*w, step = CODE.step*h, x0 = CODE.x*w, y0 = CODE.y*h;
  const samp = (cx, cy)=>{
    const cxp = x0 + cx*colW + colW/2, cyp = y0 + cy*step + step/2;
    const rx = Math.max(0.5, colW*0.28), ry = Math.max(0.4, step*0.26);
    let R = 0, G = 0, B = 0, n = 0;
    for(let dy = -ry; dy <= ry; dy++) for(let dx = -rx; dx <= rx; dx++){
      const X = Math.round(cxp + dx), Y = Math.round(cyp + dy);
      if(X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const o = (Y*w + X)*4; R += px[o]; G += px[o+1]; B += px[o+2]; n++;
    }
    return n ? {b:B/n, r:R/n, l:(.299*R + .587*G + .114*B)/n} : {b:0, r:0, l:0};
  };
  const halves = [];
  for(let cx = 0; cx < CODE.cols; cx++){
    const col = [];
    for(let cy = 0; cy < CODE.rows; cy++) col.push(samp(cx, cy));
    if(col.some(v => v.b - v.r > CODE_STAMP_BLUE)){ halves.push(null); continue; }
    // 明暗の基準は列全体の分位点から取る。見張りの「明1マス」だけを頼ると、
    // 上下を暗に挟まれているぶん縮小で潰れて基準が狂う
    const sorted = col.map(v => v.l).sort((a, b) => a - b);
    const dark = sorted[Math.floor(sorted.length*0.15)];
    const light = sorted[Math.floor(sorted.length*0.85)];
    const mods = col.map(v => Math.abs(v.l - dark) < Math.abs(v.l - light) ? 1 : 0);
    const fits = (want, at) => want.every((v, k) => mods[at + k] === v);
    halves.push(fits(CODE_START, 0) && fits(CODE_STOP, CODE.rows - CODE_STOP.length)
      ? mods.slice(CODE_START.length, CODE.rows - CODE_STOP.length).map((v, k) => v ^ codeWhiten(cx, k))
      : null);
  }
  for(let a = 0; a + 1 < CODE.cols; a += 2){
    if(!halves[a] || !halves[a+1]) continue;
    const got = codeParse([...halves[a], ...halves[a+1]]);
    if(got) return got;
  }
  return null;
}

// 切り出す範囲は、画像の幅と高さを1とした割合で持つ。全体と、写真の帯まるごとの2つは
// 画像を見なくても決まる。写真1枚ずつのぶんは findCells() が画像から探す。
const WHOLE = {x:0, y:0, w:1, h:1};
const BAND  = {x:PHOTO_LEFT, y:PHOTO_TOP, w:PHOTO_RIGHT - PHOTO_LEFT, h:PHOTO_BOTTOM - PHOTO_TOP};

// 写真番号順のマス目（2048px出力での実寸）。写真側の計算結果だけを持つ。
// 配置変更時に取り直すこと。取得コード: docs/design.md「配置を変更したとき」。
const LAYOUT_CELLS = {
  '1枚':         [[66,231.8,1916,1277.3]],
  '2枚 横並び':   [[169.9,231.8,851.6,1277.3],[1026.5,231.8,851.6,1277.3]],
  '左1＋右2':     [[119.3,231.8,851.6,1277.3],[975.9,231.8,952.8,635.2],[975.9,874,952.8,635.2]],
  '4枚 田の並び': [[68.8,231.8,952.8,635.2],[1026.5,231.8,952.8,635.2],
                   [68.8,874,952.8,635.2],[1026.5,874,952.8,635.2]],
};
// コードの中のレイアウト番号（0〜3）から表の名前へ。index.html の LAYOUTS と同じ並び
const LAYOUT_NAMES = Object.keys(LAYOUT_CELLS);
const layoutCells = name => LAYOUT_CELLS[name].map(([x,y,w,h])=>
  ({x: x/2048, y: y/2048, w: w/2048, h: h/2048}));
// 手で選ばれていればそちら、なければ画像から探した結果を使う
const cellsOf = it => it.layout ? layoutCells(it.layout) : it.cells;

// 見せ方。id は '+' 区切りで、画像1枚から出すコマをその順に並べたもの。
// whole＝画像の全体、band＝写真の部分をまとめて1コマ、cells＝写真を1枚ずつ。
const MODES = [
  {id:'whole',       label:'画像の全体'},
  {id:'whole+cells', label:'全体と1枚ずつ'},
  {id:'whole+cells+whole', label:'全体→1枚ずつ→全体'},
];
const SECONDS = [1, 2, 3];

// mp4 で録れるならそれを選ぶ。webm は端末によっては再生も投稿もできず、
// ブラウザによっては長さの情報が入らない
const MIME_TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4',
                    'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

// iOSのSafariはダウンロードしても写真アプリには入らない（index.html と同じ見分け方）
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const state = { items: [], sec: 1, mode: 'whole+cells+whole', frame: 0 };

const $ = id => document.getElementById(id);
const stage = $('stage'), sctx = stage.getContext('2d');
const listEl = $('list'), hintEl = $('hint'), createBtn = $('createBtn');
const fileInput = $('fileInput'), dropEl = $('drop');
const addBtn = $('addBtn'), loadNote = $('loadNote');

// -- 写真1枚ずつの切り出し --------------------------------------------------

// コードからレイアウトを読めない画像は、縦の隙間で列を分け、列内を横に分ける。
// 写真の白い部分を分割しないよう、紙色に加えて筋の幅を制限する。
const PAPER = [242, 236, 225];   // index.html の C.paper
const PAPER_TOL = 8;             // JPEG のあとでも隙間は±4程度に収まっていたので、その倍を見る
const GAP_RATIO = 0.9;           // 筋とみなすのに必要な、紙の色である割合
const SCAN_STEP = 8;             // 何画素おきに見るか（隙間は5〜7px幅なので、走査の方向には刻まない）
const MIN_CELL = 0.05;           // これより細いものはマス目とみなさない（画像の幅・高さに対する割合）
const MAX_GUTTER = 0.004;        // 中を割ってよい筋の太さの上限（2048²で8px。隙間は横5px・縦7px）

// JPEGで紙色から外れた隙間を、周囲より明るく均一な細い筋として再検出する。
// 原寸でも必要になるため、画像サイズでは制限しない。
const FAINT_TOL = 45;            // 潰れた隙間として許す、紙からの離れ具合
const RIDGE_MUL = 2, RIDGE_MIN = 25;   // まわりがこれだけ暗ければ「筋」とみなす
const MAX_PHOTOS = 4;            // 画像作成ツールのレイアウトは最大4枚。緩い見方がこれを超えたら信じない

// 帯の中を走査してマス目を探す。返すのは画像の幅・高さを1とした割合の矩形。
// 見つからなければ空。呼ぶ側は帯まるごと（BAND）に読み替えます。
//
// 紙色の写真や隙間に似た縞は判定が難しい。コードなし画像用に走査と手動指定を残す。
function findCells(img){
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const top = Math.round(h*PHOTO_TOP), bandH = Math.round(h*PHOTO_BOTTOM) - top;
  if(w < 8 || bandH < 8) return [];

  // バーや切り欠きのJPEG滲みを避けるため、帯の端から内側を走査する。
  // 写真側の配置変更時は、この寄せ幅が実際の写真に掛からないかも確認する。
  const bleed = Math.max(2, Math.round(h*0.006));

  const c = document.createElement('canvas');
  c.width = w; c.height = bandH;
  const cx = c.getContext('2d', {willReadFrequently:true});
  cx.drawImage(img, 0, -top);
  const d = cx.getImageData(0, 0, w, bandH).data;

  // 一直線ぶんを測る。紙とみなせる割合・少し広めに見た割合・紙からの離れ具合の平均を1回で出す
  const measure = (fixed, from, to, vertical)=>{
    let n = 0, pure = 0, near = 0, sum = 0;
    for(let v = from; v < to; v += SCAN_STEP){
      const i = (vertical ? v*w + fixed : fixed*w + v)*4;
      const dist = Math.max(Math.abs(d[i] - PAPER[0]), Math.abs(d[i+1] - PAPER[1]), Math.abs(d[i+2] - PAPER[2]));
      n++; sum += dist;
      if(dist <= PAPER_TOL) pure++;
      if(dist <= FAINT_TOL) near++;
    }
    return n ? {pure: pure/n, near: near/n, dist: sum/n} : {pure:0, near:0, dist:255};
  };
  const profileOf = (len, from, to, vertical)=>
    Array.from({length: len}, (_, i)=> measure(i, from, to, vertical));

  const maxGutter = Math.max(2, Math.round((w + h)/2 * MAX_GUTTER));
  const look = maxGutter + 1;   // 筋の外側（両隣の写真）を見る距離

  // faint は紙色から外れた隙間の再検出。むらのある写真内の線は near で除外する。
  const isGap = (prof, i, faint)=>{
    const m = prof[i];
    if(m.pure >= GAP_RATIO) return true;
    if(!faint || m.near < GAP_RATIO || m.dist > FAINT_TOL) return false;
    const a = prof[i - look], b = prof[i + look];
    return !!a && !!b
        && a.dist >= m.dist*RIDGE_MUL + RIDGE_MIN
        && b.dist >= m.dist*RIDGE_MUL + RIDGE_MIN;
  };
  // 端の紙の余白を落として、中身が入っている範囲だけにする（外側の余白は太くてよい）。
  // ここは緩い見方を使わない。外側は必ず広い紙で、潰れようが無いため
  const trim = (prof, from, to)=>{
    let a = from, b = to;
    while(a < b && prof[a].pure >= GAP_RATIO) a++;
    while(b > a && prof[b-1].pure >= GAP_RATIO) b--;
    return [a, b];
  };
  // 中を細い筋のところで区切る。太い紙色の帯では区切らない（写真の中身とみなす）
  const split = (prof, from, to, minLen, faint)=>{
    const segs = [];
    let start = from, gapFrom = null;
    for(let i = from; i <= to; i++){
      if(i < to && isGap(prof, i, faint)){ if(gapFrom === null) gapFrom = i; continue; }
      if(gapFrom !== null){
        if(i - gapFrom <= maxGutter && gapFrom > start){ segs.push([start, gapFrom]); start = i; }
        gapFrom = null;
      }
    }
    segs.push([start, to]);
    return segs.filter(([a, b])=> b - a >= minLen);
  };

  // 台紙の青とJPEG滲みを避け、カードの端からさらに bleed ぶん内側で外周を削る。
  const colProf = profileOf(w, bleed, bandH - bleed, true);
  const [bx1, bx2] = trim(colProf, Math.round(w*PHOTO_LEFT) + bleed, Math.round(w*PHOTO_RIGHT) - bleed);
  if(bx2 - bx1 < w*MIN_CELL) return [];
  const [by1, by2] = trim(profileOf(bandH, bx1, bx2, false), bleed, bandH - bleed);
  if(by2 - by1 < bandH*MIN_CELL) return [];

  const scan = (faint)=>{
    const found = [];
    for(const [x1, x2] of split(colProf, bx1, bx2, w*MIN_CELL, faint)){
      // 上下の端は列ごとではなく全体で決める。写真の上の方が紙に近い色（空など）のとき、
      // その列だけ上端が下がってしまうのを防ぐため
      const rowProf = profileOf(bandH, x1, x2, false);
      for(const [y1, y2] of split(rowProf, by1, by2, bandH*MIN_CELL, faint)){
        found.push({x: x1/w, y: (top + y1)/h, w: (x2-x1)/w, h: (y2-y1)/h});
      }
    }
    return found;
  };

  // 一部の隙間だけ潰れる場合もある。最大枚数未満なら再検出し、枚数が増えたときだけ採る。
  let cells = scan(false);
  if(cells.length < MAX_PHOTOS){
    const relaxed = scan(true);
    if(relaxed.length > cells.length && relaxed.length <= MAX_PHOTOS) cells = relaxed;
  }
  if(!cells.length) return [];

  // 写真の番号と同じ並び（上の段から、段の中は左から）に直す。列ごとに拾っているので、
  // 4枚の田の並びだと 左上→左下→右上→右下 の順で溜まっているため
  const near = Math.min(...cells.map(r=> r.h))/2;
  cells.sort((a, b)=> Math.abs(a.y - b.y) > near ? a.y - b.y : a.x - b.x);
  return cells;
}

// -- 画像の出し入れ --------------------------------------------------------

// コードが読めたものを、群（作った人＋作成日時）ごとにまとめ、群の中は何枚目か順に。
// 群同士は作成日時の順に並ぶ。読めなかったものは触らず、後ろにそのまま残す
function sortByCode(){
  const keyed = state.items.filter(it => it.code), rest = state.items.filter(it => !it.code);
  keyed.sort((a, b) => a.code.sec - b.code.sec || a.code.who - b.code.who || a.code.i - b.code.i);
  state.items = [...keyed, ...rest];
}
// コードの日時から端末のローカル時刻で名前を作る。仕様と時差の制約: docs/design.md「名前を戻して保存」。
function codeName(it, items){
  const d = new Date(CODE.epoch + it.code.sec*1000), p = n => String(n).padStart(2, '0');
  // outName() は組の総数が2以上なら番号を付けるが、コードは総数を持たない。
  // 2枚目以降か、同じ群がほかにも入っていれば組があったと分かる
  const multi = it.code.i > 1 || items.some(o => o !== it && o.code
    && o.code.sec === it.code.sec && o.code.who === it.code.who);
  const extension = it.file && !['image/jpeg', 'image/jpg'].includes(it.file.type)
    ? (it.file.name.match(/\.[a-z0-9]{1,10}$/i)?.[0].toLowerCase() || '.img') : '.jpg';
  return 'PostedImage_' + d.getFullYear() + p(d.getMonth()+1) + p(d.getDate())
    + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds())
    + (multi ? '_' + it.code.i : '') + extension;
}
// 手動で決めた順番を、後から追加した画像の自動整列で崩さない。
let handOrdered = false;
let pendingItems = [], pendingCount = 0;

function addFiles(files){
  const list = [...files].filter(f => f.type.startsWith('image/'));
  if(!list.length){
    if(files.length && !pendingCount) loadNote.textContent = '画像ファイルを選んでください。';
    return;
  }
  // 置き場所を先に確保する。onload の中で push すると読み込みが終わった順に並び、
  // 選んだ順が崩れる（大きい画像が後ろへ回る）
  const items = list.map(file => ({file, img:null, url:'', name:file.name, cells:[], layout:null, code:null}));
  pendingItems.push(...items);
  pendingCount += items.length;
  loadNote.textContent = '画像を読み込み中…';
  updateZipAction();
  createBtn.disabled = true;
  const done = ()=>{
    if(--pendingCount) return;
    const loaded = pendingItems.filter(it => it.img);
    const failed = pendingItems.length - loaded.length;
    state.items.push(...loaded);
    pendingItems = [];
    loadNote.textContent = failed ? `${failed}枚の画像を読み込めませんでした。` : '';
    if(!handOrdered) sortByCode();
    for(const it of state.items) if(it.code) it.name = codeName(it, state.items);
    render();
  };
  list.forEach((file, k)=>{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      const it = items[k];
      it.img = img; it.url = url;
      it.code = readCode(img);
      // レイアウトがコードから分かるなら、マス目探しは要らない。
      // 探しは画像1枚につき1回でよいので、どちらにせよ入れたときに済ませて覚えておく
      it.cells = it.code ? layoutCells(LAYOUT_NAMES[it.code.lay]) : findCells(img);
      done();
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); done(); };
    img.src = url;
  });
}

addBtn.addEventListener('click', ()=> fileInput.click());
fileInput.addEventListener('change', ()=>{ addFiles(fileInput.files); fileInput.value = ''; });

dropEl.addEventListener('dragover', e=>{ e.preventDefault(); dropEl.classList.add('dragover'); });
dropEl.addEventListener('dragleave', ()=> dropEl.classList.remove('dragover'));
dropEl.addEventListener('drop', e=>{
  e.preventDefault();
  dropEl.classList.remove('dragover');
  addFiles(e.dataTransfer.files);
});

// マス目探しの手直し。空なら自動（探した結果）に戻す
listEl.addEventListener('change', e=>{
  const sel = e.target.closest('select');
  if(!sel) return;
  state.items[+sel.closest('li').dataset.i].layout = sel.value || null;
  render();
});

// 並べ替えと削除。一覧は毎回作り直すので、押された行は index で覚える
listEl.addEventListener('click', e=>{
  const btn = e.target.closest('button');
  if(!btn) return;
  const i = +btn.closest('li').dataset.i;
  const items = state.items;
  if(btn.dataset.act === 'up' && i > 0){ [items[i-1], items[i]] = [items[i], items[i-1]]; handOrdered = true; }
  if(btn.dataset.act === 'down' && i < items.length-1){ [items[i+1], items[i]] = [items[i], items[i+1]]; handOrdered = true; }
  if(btn.dataset.act === 'del') URL.revokeObjectURL(items.splice(i,1)[0].url);
  render();
});

let savingZip = false, zipFailed = false, recording = false;

function updateZipAction(){
  const count = state.items.length;
  $('zipActions').hidden = !count && !savingZip;
  $('renameBtn').disabled = !count || !!pendingCount || savingZip;
  const note = $('renameHint');
  note.classList.toggle('bad', zipFailed && !savingZip);
  if(savingZip) note.textContent = 'ZIPを作成中…';
  else if(pendingCount) note.textContent = '画像を読み込み中…';
  else if(!zipFailed) note.textContent = count ? `${count}枚をZIPにまとめます` : '';
}

$('renameBtn').addEventListener('click', async ()=>{
  const entries = state.items.slice();
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  savingZip = true;
  zipFailed = false;
  updateZipAction();
  try{
    const url = URL.createObjectURL(await imageZip(entries));
    const link = document.createElement('a');
    link.href = url;
    link.download = `PostedImages_${date.getFullYear()}${month}${day}.zip`;
    try{ link.click(); }
    finally{ setTimeout(()=> URL.revokeObjectURL(url), 60_000); }
  }catch(err){
    zipFailed = true;
    $('renameHint').textContent = err.message || 'ZIPを作成できませんでした。';
  }finally{
    savingZip = false;
    updateZipAction();
  }
});

// -- 描画 ------------------------------------------------------------------

// 1コマ分。切り出した範囲を16:9に収めて、余った側は黒で埋める
function drawSlide(ctx, img, rect){
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, OUT.w, OUT.h);
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const sx = iw*rect.x, sy = ih*rect.y, sw = iw*rect.w, sh = ih*rect.h;
  const scale = Math.min(OUT.w/sw, OUT.h/sh);
  const w = sw*scale, h = sh*scale;
  ctx.drawImage(img, sx, sy, sw, sh, (OUT.w-w)/2, (OUT.h-h)/2, w, h);
}

// 間欠的にフレームを表示するプレイヤー向けに、末尾を1コマ分延長する。詳細: docs/design.md「動画の録画」。
const TAIL = 1;

const DISCORD_INVITE_URL = 'https://discord.gg/FxRa9AXF2j';
// 上のURLを符号化した固定QR（Version 3 / 誤り訂正 M）。URL変更時は行列も再生成する。
const DISCORD_INVITE_QR = [
  '11111110010100011011101111111',
  '10000010000100000010001000001',
  '10111010110100101001001011101',
  '10111010110010001110101011101',
  '10111010101001110100101011101',
  '10000010110001111010001000001',
  '11111110101010101010101111111',
  '00000000100011010000000000000',
  '10111110000010110001101111100',
  '01011000100000011011111110001',
  '11011110011110000010001100000',
  '00001000000010101001101011010',
  '00001110111010001000000001100',
  '11100101001101110100101110001',
  '11011111011011111010110101100',
  '10111001001101010011111010010',
  '00111010010110110001000101100',
  '10000001101010011011011110101',
  '10111110110100000100100110100',
  '10010101000110101011110000010',
  '10110010101000001110111110111',
  '00000000100001110000100011111',
  '11111110001101111111101011100',
  '10000010100011010011100010000',
  '10111010101100110100111110101',
  '10111010111101011111110001100',
  '10111010101100000111011111110',
  '10000010000011001010101011010',
  '11111110110001100011011110100',
];

function drawFrame(ctx, slide){
  if(slide.img){
    drawSlide(ctx, slide.img, slide.rect);
    return;
  }
  ctx.save();
  ctx.fillStyle = '#111427';
  ctx.fillRect(0, 0, OUT.w, OUT.h);
  ctx.fillStyle = '#1d2241';
  ctx.fillRect(104, 156, 1712, 768);
  ctx.fillStyle = '#8991ff';
  ctx.fillRect(104, 156, 10, 768);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('Discordに参加', 200, 384);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 80px sans-serif';
  ctx.fillText('VRC旅行好き集会', 200, 490);
  ctx.fillStyle = '#c7cbff';
  ctx.font = '48px sans-serif';
  ctx.fillText(DISCORD_INVITE_URL, 200, 620);

  const qrSize = 760, quietZone = 4;
  const moduleSize = qrSize / (DISCORD_INVITE_QR.length + 2 * quietZone);
  const qrX = 1034, qrY = (OUT.h - qrSize) / 2;
  const edge = n => Math.round((n + quietZone) * moduleSize);
  ctx.fillStyle = '#fff';
  ctx.fillRect(qrX, qrY, qrSize, qrSize);
  ctx.fillStyle = '#000';
  DISCORD_INVITE_QR.forEach((row, y)=>{
    for(let x = 0; x < row.length; x++){
      if(row[x] === '1'){
        ctx.fillRect(qrX + edge(x), qrY + edge(y), edge(x + 1) - edge(x), edge(y + 1) - edge(y));
      }
    }
  });
  ctx.restore();
}

// 録画開始から t ミリ秒に映すコマ。最後のコマは余白のあいだ映したままにし、
// 余白まで過ぎたら null＝おしまい
function frameAt(t, per, count){
  const i = Math.floor(t/per);
  return i >= count + TAIL ? null : Math.min(i, count - 1);
}

// 動画のコマ順。見せ方の id をそのまま順番として読む（'whole+cells' なら
// 1枚につき 全体→写真1枚目→写真2枚目… ）。マス目が見つからなかった画像は帯まるごとで出す
function slides(){
  const parts = state.mode.split('+');
  const out = [];
  for(const it of state.items){
    // what はコマ送りで「今どれを見ているか」を出すためのもの。動画には出ない
    const add = (rect, what)=> out.push({img:it.img, rect, name:it.name, what});
    for(const part of parts){
      if(part === 'whole') add(WHOLE, '画像の全体');
      else if(part === 'band') add(BAND, '写真だけ');
      else {
        const cells = cellsOf(it);
        if(!cells.length) add(BAND, '写真だけ（枠が見つからず）');
        else cells.forEach((rect, k)=> add(rect, `写真${k+1}枚目`));
      }
    }
  }
  if(out.length && $('discordInvite').checked){
    out.push({name:'Discord', what:'招待URL・QRコード'});
  }
  return out;
}

const escapeText = s => s.replace(/[<&"]/g, c=> ({'<':'&lt;','&':'&amp;','"':'&quot;'})[c]);

function render(){
  listEl.innerHTML = state.items.map((it, i)=> `
    <li data-i="${i}">
      <span class="no">${i+1}</span>
      <img src="${it.url}" alt="">
      <span class="nm">${escapeText(it.name)}${it.code ? `　<span class="tag">${it.code.i}枚目</span>` : ''}
        <select data-act="layout" aria-label="${escapeText(it.name)} のレイアウト"
                class="${it.layout ? 'picked' : (it.cells.length ? '' : 'miss')}">
          <option value=""${it.layout ? '' : ' selected'}>${
            it.code ? `コードから：写真${it.cells.length}枚`
                    : `自動：${it.cells.length ? `写真${it.cells.length}枚` : '枠が見つからず'}`}</option>
          ${Object.keys(LAYOUT_CELLS).map(name=>
            `<option value="${name}"${it.layout === name ? ' selected' : ''}>${name}</option>`).join('')}
        </select></span>
      <button type="button" data-act="up" aria-label="上へ" ${i === 0 ? 'disabled' : ''}>▲</button>
      <button type="button" data-act="down" aria-label="下へ" ${i === state.items.length-1 ? 'disabled' : ''}>▼</button>
      <button type="button" data-act="del" class="del" aria-label="外す">✕</button>
    </li>`).join('');

  // コードが読めなかった画像があるときだけ断る。読めた画像は並べ替え済みなので何も言わない
  const blind = state.items.filter(it => !it.code).length;
  updateZipAction();
  const note = $('orderNote');
  note.hidden = !blind;
  note.textContent = blind === state.items.length
    ? '並び順のコードが見つかりませんでした。ZIPにはすべて元の名前で入ります。'
    : `並び順のコードが読めなかった${blind}枚は、元の名前でZIPに入ります。`;

  $('secRow').innerHTML = SECONDS.map(n=>
    `<button type="button" data-key="sec" data-val="${n}" class="${state.sec === n ? 'active' : ''}">${n}秒</button>`).join('');
  $('modeRow').innerHTML = MODES.map(m=>
    `<button type="button" data-key="mode" data-val="${m.id}" class="${state.mode === m.id ? 'active' : ''}">${m.label}</button>`).join('');

  const list = slides();
  $('videoActions').hidden = !list.length && !recording;
  addBtn.classList.toggle('primary-action', !state.items.length);
  // 見せ方や並びを変えるとコマ数が変わるので、見ている位置を範囲内に収め直す
  state.frame = list.length ? Math.min(state.frame, list.length - 1) : 0;
  const now = list[state.frame];
  if(!recording){
    if(now) drawFrame(sctx, now);
    else sctx.clearRect(0, 0, OUT.w, OUT.h);
  }

  $('stageNav').hidden = list.length < 2;
  $('frameCount').textContent = `${state.frame + 1} / ${list.length}`;
  $('stageNote').textContent = now
    ? `${now.name}：${now.what}　／　全体で${list.length}コマ・${(list.length + TAIL)*state.sec}秒（最後のコマは1コマ分長め）`
    : '';
  createBtn.disabled = !list.length || !!pendingCount || recording;
}

// コマ送り。端では反対の端へ回る（何度も見返すときに行き止まらないように）
function step(delta){
  const n = slides().length;
  if(!n) return;
  state.frame = (state.frame + delta + n) % n;
  render();
}
$('framePrev').addEventListener('click', ()=> step(-1));
$('frameNext').addEventListener('click', ()=> step(1));
$('discordInvite').addEventListener('change', render);
// 矢印キーでも送れるようにする。文字を打っている最中や選択欄の操作は邪魔しない
addEventListener('keydown', e=>{
  if($('resultOverlay').open) return;
  // closest? としているのは、どこも触っていないときの相手が window や document になり、
  // その2つは要素ではないので closest を持っていないため
  if(e.target.closest?.('input, select, textarea')) return;
  if(e.key === 'ArrowLeft') step(-1);
  else if(e.key === 'ArrowRight') step(1);
});

document.addEventListener('click', e=>{
  const btn = e.target.closest('[data-key]');
  if(!btn) return;
  state[btn.dataset.key] = btn.dataset.key === 'sec' ? +btn.dataset.val : btn.dataset.val;
  render();
});

// -- 録画 ------------------------------------------------------------------

// canvasを実時間録画するため、生成には再生時間と同じだけかかる。
async function record(list, onProgress){
  const mimeType = MIME_TYPES.find(t=> MediaRecorder.isTypeSupported(t));
  if(!mimeType) throw new Error('このブラウザでは動画を作れません。Chrome か Safari の最新版でお試しください。');

  const stream = stage.captureStream(30);
  const rec = new MediaRecorder(stream, {mimeType, videoBitsPerSecond: 8000000});
  const chunks = [];
  rec.ondataavailable = e=> e.data.size && chunks.push(e.data);
  const stopped = new Promise(r=> rec.onstop = r);

  drawFrame(sctx, list[0]);
  // start() を呼んだ瞬間から録れているとは限らないので、始まった合図を待ってから数える
  await new Promise(r=>{ rec.onstart = r; rec.start(); });

  const per = state.sec*1000, total = per*(list.length + TAIL), t0 = performance.now();
  await new Promise(done=>{
    (function tick(){
      const t = performance.now() - t0;
      const i = frameAt(t, per, list.length);
      if(i === null){ done(); return; }
      // captureStream は canvas の中身を定期的に拾うので、絵が変わらなくても描き続ける
      drawFrame(sctx, list[i]);
      onProgress(t/total);
      // requestAnimationFrame ではなくタイマーで回す。裏に隠れたタブでは rAF が止まり、
      // 録画だけが進んで終わらなくなるため（タイマーも遅くはなるが止まりはしない）
      setTimeout(tick, 33);
    })();
  });

  rec.stop();
  await stopped;
  stream.getTracks().forEach(t=> t.stop());
  return new Blob(chunks, {type: mimeType});
}

let resultUrl = null, resultFile = null;

createBtn.addEventListener('click', async ()=>{
  const list = slides();
  hintEl.classList.remove('bad');
  if(!list.length){
    hintEl.classList.add('bad');
    hintEl.textContent = '⚠ 画像がありません。まず追加してください。';
    return;
  }
  recording = true;
  createBtn.disabled = true;
  try{
    const blob = await record(list, p=>{
      hintEl.textContent = `録画中… ${Math.round(p*100)}%　この画面を開いたままにしてください`;
    });
    const name = `ryokozuki.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    if(resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(blob);
    resultFile = new File([blob], name, {type: blob.type});
    $('resultVideo').src = resultUrl;
    $('resultDownload').href = resultUrl;
    $('resultDownload').download = name;
    // 動画を共有できるかは端末で違うので、File ごと訊く
    const canShare = !!(navigator.canShare && navigator.canShare({files:[resultFile]}));
    $('resultShare').hidden = !canShare;
    $('resultDownload').classList.toggle('ghost', canShare);
    $('saveNote').hidden = !(IS_IOS && canShare);
    $('shareError').textContent = '';
    hintEl.textContent = '';
    $('resultOverlay').showModal();
  }catch(err){
    hintEl.classList.add('bad');
    hintEl.textContent = '⚠ ' + (err.message || '動画を作れませんでした。');
  }finally{
    recording = false;
    render();   // 録画で最後のコマが残っているので、見ていたコマに戻す
  }
});

$('resultShare').addEventListener('click', async ()=>{
  if(!resultFile) return;
  $('shareError').textContent = '';
  try{
    await navigator.share({files:[resultFile]});
  }catch(err){
    if(err && err.name === 'AbortError') return;   // 共有シートを閉じただけ
    $('shareError').textContent = '共有できませんでした。ダウンロードから保存してください。';
  }
});
$('resultClose').addEventListener('click', ()=> $('resultOverlay').close());
// Esc で閉じたときも再生を止める
$('resultOverlay').addEventListener('close', ()=> $('resultVideo').pause());

render();

// 検証コードは指定されたときだけ読み込む。通常の script なので file:// でも動く。
if(new URLSearchParams(location.search).get('selftest') === '1'){
  const testScript = document.createElement('script');
  testScript.src = new URL('video.selftest.js', document.currentScript.src).href;
  testScript.onerror = ()=> console.error('自己テストを読み込めませんでした');
  document.body.appendChild(testScript);
}
