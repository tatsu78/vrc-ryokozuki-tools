// このページの前には Cloudflare Access（Zero Trust）を置いてあり、通れた人だけがここに届きます。
// 以前ページ側で訊いていた合言葉は、目隠しにしかならない（照合がブラウザの中で終わる）ので
// 消しました。戻したくなったときのために、README の「動画作成ツール」に取り出し方を書いてあります。

// 出力サイズ。16:9のフルHD
const OUT = {w:1920, h:1080};

// 「旅行好き写真画像作成ツール」の出力（2048×2048）で、写真が入っている帯。
// 写真の位置はレイアウトによらず固定してあるので、画像の中身を見なくてもこの範囲を
// 切れば写真だけが残る。index.html の FRAME やバーの高さを変えたら、この2つも直すこと。
//
// 上端は metrics() の barH（＝紙のカードの上端。FRAME.top が 0 なので一致する）。
// 下端はミシン目（perfY）そのものではなく、そこから notchR ぶん上げてある。
// ミシン目の両端はカードを丸く抜いた切り欠きで、台紙の青が出ているため、
// perfY で切ると帯の下の両隅に青が入る。perfY - notchR なら切り欠きにも穴にも掛からない。
//   index.html のコンソールで: const m = metrics(); [m.barH, m.perfY - m.notchR]
const PHOTO_TOP = 167/2048, PHOTO_BOTTOM = 1559/2048;

// 左右もカードの内側に限る。よんコマは紙一色ではなく「青い台紙の上に紙のカード」なので、
// 画像の左右の端は紙ではなく台紙の青。ここを入れたままにすると、
//   ・「写真だけ」の両脇に青い筋が残る
//   ・findCells() の外周削り（紙色を頼りに削る）が端で止まり、いちばん外の写真に
//     青と紙の余白が付いたまま返る（実測で最大111px＝画像の5%ずれた）
// 端が紙に戻るので、外周削りはこれまでどおり効く。
//   index.html のコンソールで: const m = metrics(); [m.card.x, m.card.x + m.card.w]
const PHOTO_LEFT = 16/2048, PHOTO_RIGHT = 2032/2048;

// 並び順のコード。よんコマが半券の右端に敷いている縦向きのPDF417風のコードで、
// Xを通ってもファイル名と違って消えない。ここを読めば並べ替えは人の手を要らなくなる。
// 決まりは index.html の CODE と対。片方だけ変えると読めなくなる（?selftest=1 が突き合わせる）。
//   index.html のコンソールで: const m = metrics(); [m.codeX, m.codeY, m.codeColW, m.codeStep]
const CODE = {
  x: 1886/2048, y: 1628/2048, colW: 16/2048, step: 8/2048,
  // ストップはスタートの鏡ではない。鏡にすると列が180°回転対称になって上下を見分けられない
  cols: 6, rows: 46, start: [3,1,1,1], stop: [2,1,1,1,1],
  epoch: Date.UTC(2026, 0, 1),            // 日時の起点。index.html の CODE.epoch と同じ
};
const runsToBits = a => a.flatMap((n, k) => Array(n).fill(k % 2 ? 0 : 1));
const CODE_START = runsToBits(CODE.start);
const CODE_STOP = runsToBits(CODE.stop);
const CODE_DATA = CODE.rows - CODE_START.length - CODE_STOP.length;
// 押印は強い青。紙とインクは青と赤の差が小さいので、この差で「押印に潰された列」を外せる
const CODE_STAMP_BLUE = 26;

function codeWhiten(cx, k){
  let h = Math.imul(cx*128 + k + 1, 2654435761) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0;
  return (h ^ (h >>> 16)) & 1;
}
function crc16(bits){
  let c = 0xffff;
  for(const b of bits){
    const hi = ((c >> 15) & 1) ^ b;
    c = (c << 1) & 0xffff;
    if(hi) c ^= 0x1021;
  }
  return c;
}
// 版3 ＋ 日時30 ＋ 人8 ＋ 何枚目か2 ＋ レイアウト2 ＋ CRC16
function codeParse(d){
  const get = (o, n) => { let v = 0; for(let k = 0; k < n; k++) v = v*2 + d[o+k]; return v; };
  if(crc16(d.slice(0, 45)) !== get(45, 16)) return null;
  if(get(0, 3) !== 1) return null;             // 知らない版は読まない
  return {sec:get(3, 30), who:get(33, 8), i:get(41, 2) + 1, lay:get(43, 2)};
}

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

// よんコマの4レイアウトのマス目。2048²の出力での実寸で、写真の番号の順に並べてある。
// findCells() が外したときに手で選んでもらうための逃げ道で、検証でも同じ表を使う。
// アルゴリズム（blockGeometry）は持ち込まず、答えだけを置いている。
// index.html のレイアウトや余白を変えたら取り直すこと。index.html を開いて
// ブラウザのコンソールで次を実行すると、この表がそのまま出る:
//   LAYOUTS.map(L=>{ state.layout=L.id; const m=metrics();
//     return [L.id, Array.from({length:L.count},(_,i)=>{const r=cellRect(m,i);
//       return [r.x,r.y,r.w,r.h].map(v=>+v.toFixed(1));})]; })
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

// -- 写真1枚ずつの切り出し --------------------------------------------------

// どのレイアウトで作られた画像かは、画像そのものには書いてありません。そこでレイアウトを
// 当てにいくのではなく、マス目の隙間（紙の色の筋）を探して分けます。よんコマは
// 「左から順に列、列の中は上から積む」なので、先に縦の筋で列に分け、次に列ごとに横の筋で
// 分ければマス目になります。あとでレイアウトが増えても、この探し方はそのまま通ります。
// 色だけを頼りにすると、砂浜や白い壁のような紙に近い写真が自分の中で切れてしまいます
// （実際に紙とほぼ同じ色の写真で試すと、4枚が5枚に割れました）。そこで**幅**も見ます。
// マス目の隙間は index.html の GUTTER＝横5px・縦7px（2048²のとき）で決め打ちなので、
// 中を割ってよいのは「細い筋」だけ。太い紙色の帯は、写真の中身が紙に近いだけとみなします。
// 細いほうの筋（今は横5px）は、縮小された画像で先に潰れます（下の緩い見方で拾い直します）。
// この5pxが下限で、4pxまで詰めると800pxに縮めた4枚が3枚に割れました。
const PAPER = [242, 236, 225];   // index.html の C.paper
const PAPER_TOL = 8;             // JPEG のあとでも隙間は±4程度に収まっていたので、その倍を見る
const GAP_RATIO = 0.9;           // 筋とみなすのに必要な、紙の色である割合
const SCAN_STEP = 8;             // 何画素おきに見るか（隙間は5〜7px幅なので、走査の方向には刻まない）
const MIN_CELL = 0.05;           // これより細いものはマス目とみなさない（画像の幅・高さに対する割合）
const MAX_GUTTER = 0.004;        // 中を割ってよい筋の太さの上限（2048²で8px。隙間は横5px・縦7px）

// 縮小された画像への備え。よんコマの出力は2048²ですが、Xのタイムラインから保存し直すと
// 1200px などに縮んで戻ってきます。隙間は5px→3px以下に潰れ、両隣の写真と混ざって
// 紙の色ではなくなります（実測：1024pxで紙との差が9〜11。原寸なら1〜3）。
// ただし「まわりよりはっきり明るい細い筋」という形は残るので、そちらで拾い直します。
// この緩い見方を使うのは縮小されている画像だけで、原寸のときの結果は一切変わりません。
const FAINT_TOL = 45;            // 潰れた隙間として許す、紙からの離れ具合
const RIDGE_MUL = 2, RIDGE_MIN = 25;   // まわりがこれだけ暗ければ「筋」とみなす
const MAX_PHOTOS = 4;            // よんコマのレイアウトは最大4枚。緩い見方がこれを超えたら信じない

// 帯の中を走査してマス目を探す。返すのは画像の幅・高さを1とした割合の矩形。
// 見つからなければ空。呼ぶ側は帯まるごと（BAND）に読み替えます。
//
// ponytail: 隙間を紙の色で見分けているので、紙とほぼ同じ色（#f2ece1）で埋まった写真は
// 見分けられません。実際に試すと、その手の写真では 0枚（＝帯まるごとに読み替え）になります。
// 変な位置で割るのではなく見つからない側に倒れるので、実害は「1枚ずつにならない」だけです。
// 確実にしたくなったら、よんコマ側が出力にレイアウトを埋める（EXIF やごく薄い印など）のが
// 本筋で、そのときはこの走査ごと消せます。
function findCells(img){
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const top = Math.round(h*PHOTO_TOP), bandH = Math.round(h*PHOTO_BOTTOM) - top;
  if(w < 8 || bandH < 8) return [];

  // 帯の上端と下端は、すぐ隣にある上のバーとミシン目の色が JPEG で滲んできます。
  // 紙のはずの行が紙でなくなり、余白を落とせなくなるので、その少しだけ内側から見ます。
  // 写真の上には必ず FRAME.pad（20px）ぶんの紙が入るので、この幅を削っても写真は削れません
  // （bleed は 2048² で12px。pad を12px より狭くすると写真を削り始めるので注意）。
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

  // 隙間かどうか。原寸なら紙の色そのままなので、それだけで足りる。
  // faint は縮小された画像のための緩い見方で、紙の色でなくなった隙間を
  // 「まわりよりはっきり明るい、むらの無い細い筋」として拾う。
  // むらを見るのが効いていて、写真の中の白い手すりや水平線のような
  // 明暗のばらつく線は near が下がって落ちる。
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

  // 外周削りはカードの内側から始める。画像の端は台紙の青で、紙ではないため
  // 0 から始めると1歩も進めず、外の余白が付いたまま残る。
  // カードの端そのものも避けて bleed ぶん内側から始める。上下と同じで、青と紙の境目は
  // JPEG で滲んで紙の色ではなくなるため、端ちょうどから始めるとやはり1歩も進めない
  // （実測：カード端の列は #dcf1ff になり、写真の外の余白 50px が付いたまま残った）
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

  // まず厳しい見方で探し、まだ4枚に届いていなければ緩い見方も試す。
  // 隙間は一部だけ潰れることがあるので（4枚のうち3枚しか割れない、など）、
  // 「何も割れなかったとき」ではなく「まだ増える余地があるとき」に切り替える。
  // 原寸なら要らないだろうと大きさで区切っていた時期があるが、粒の粗い写真だと
  // 原寸でも隙間が紙の色から外れる（実測：2048px・品質85%で1枚に潰れた）ので、
  // 大きさでは区切らない。採るのは厳しい見方より多く見つかったときだけで、
  // かつレイアウトの最大枚数まで。増えなければ厳しい見方の結果がそのまま残る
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
// Xから保存し直すとファイル名は媒体キーに変わるので、コードから作ったときの名前に戻す。
// 日時と組の番号の決まりは index.html の outName() と対。頭だけは、Xを通った画像だと分かるよう PostedImage にしてある。日時はこの端末の時計の地域で出すので、
// 作った人と時差があるとその分ずれる（そこまでは追わない）
function codeName(it, items){
  const d = new Date(CODE.epoch + it.code.sec*1000), p = n => String(n).padStart(2, '0');
  // outName() は組の総数が2以上なら番号を付けるが、コードは総数を持たない。
  // 2枚目以降か、同じ群がほかにも入っていれば組があったと分かる
  const multi = it.code.i > 1 || items.some(o => o !== it && o.code
    && o.code.sec === it.code.sec && o.code.who === it.code.who);
  return 'PostedImage_' + d.getFullYear() + p(d.getMonth()+1) + p(d.getDate())
    + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds())
    + (multi ? '_' + it.code.i : '') + '.jpg';
}
// ▲▼ で手を入れたあとは自動で並べ替えない。せっかく直した順番を、
// 画像を1枚足しただけで崩されたら困る
let handOrdered = false;

function addFiles(files){
  const list = [...files].filter(f => f.type.startsWith('image/'));
  if(!list.length) return;
  // 置き場所を先に確保する。onload の中で push すると読み込みが終わった順に並び、
  // 選んだ順が崩れる（大きい画像が後ろへ回る）
  const items = list.map(f => ({img:null, url:'', name:f.name, cells:[], layout:null, code:null}));
  state.items.push(...items);
  let left = list.length;
  const done = ()=>{
    if(--left) return;
    state.items = state.items.filter(it => it.img);   // 読めなかった画像は外す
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

$('addBtn').addEventListener('click', ()=> fileInput.click());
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

// 名前を戻した画像を保存する。中身は入れたファイルのまま、名前だけ変えて落とす。
// 動画とは分けてある（名前を戻すだけに使う人もいる）。
// 間を空けないと端末によっては2枚目以降が落ちる（index.html のまとめて保存と同じ）
$('renameBtn').addEventListener('click', ()=>{
  state.items.filter(it => it.code).forEach((it, i)=> setTimeout(()=>{
    const a = document.createElement('a');
    a.href = it.url; a.download = it.name; a.click();
  }, i*150));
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

// 最後のコマは1コマ分長く映す。VRChat の YamaPlayer のスライドショーのように
// 一定間隔（0秒・1秒・2秒…）の絵だけを見る再生の相手をするための余白。
// 録画は canvas を実時間で拾うため、出来上がりは狙いより 0.4秒ほど遅れて始まる。
// 遅れたぶんだけ動画も長くなるので、末尾に1コマでも余白があれば
// 最後のコマは必ずどこかの間隔に当たる（余白ゼロだと、ちょうど境目で外れて映らない）。
const TAIL = 1;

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
  $('renameRow').hidden = blind === state.items.length;
  const note = $('orderNote');
  note.hidden = !blind;
  note.textContent = blind === state.items.length
    ? '並び順のコードが見つかりませんでした。一覧の並びをご確認ください。'
    : `${blind}枚は並び順のコードが読めませんでした。その${blind}枚だけ、一覧の並びをご確認ください。`;

  $('secRow').innerHTML = SECONDS.map(n=>
    `<button type="button" data-key="sec" data-val="${n}" class="${state.sec === n ? 'active' : ''}">${n}秒</button>`).join('');
  $('modeRow').innerHTML = MODES.map(m=>
    `<button type="button" data-key="mode" data-val="${m.id}" class="${state.mode === m.id ? 'active' : ''}">${m.label}</button>`).join('');

  const list = slides();
  // 見せ方や並びを変えるとコマ数が変わるので、見ている位置を範囲内に収め直す
  state.frame = list.length ? Math.min(state.frame, list.length - 1) : 0;
  const now = list[state.frame];
  if(now) drawSlide(sctx, now.img, now.rect);
  else sctx.clearRect(0, 0, OUT.w, OUT.h);

  $('stageNav').hidden = list.length < 2;
  $('frameCount').textContent = `${state.frame + 1} / ${list.length}`;
  $('stageNote').textContent = now
    ? `${now.name}：${now.what}　／　全体で${list.length}コマ・${(list.length + TAIL)*state.sec}秒（最後のコマは1コマ分長め）`
    : '画像を追加すると、ここに1コマ目が出ます';
  createBtn.classList.toggle('ready', list.length > 0);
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
// 矢印キーでも送れるようにする。文字を打っている最中や選択欄の操作は邪魔しない
addEventListener('keydown', e=>{
  if($('resultOverlay').classList.contains('open')) return;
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

// canvas をそのまま録る。ブラウザに載っている機能だけで済むかわりに、
// 動画の長さと同じ時間だけ実際に待つことになる。
// ponytail: 実時間録画。待たずに書き出したくなったら WebCodecs 版に差し替える
async function record(list, onProgress){
  const mimeType = MIME_TYPES.find(t=> MediaRecorder.isTypeSupported(t));
  if(!mimeType) throw new Error('このブラウザでは動画を作れません。Chrome か Safari の最新版でお試しください。');

  const stream = stage.captureStream(30);
  const rec = new MediaRecorder(stream, {mimeType, videoBitsPerSecond: 8000000});
  const chunks = [];
  rec.ondataavailable = e=> e.data.size && chunks.push(e.data);
  const stopped = new Promise(r=> rec.onstop = r);

  drawSlide(sctx, list[0].img, list[0].rect);
  // start() を呼んだ瞬間から録れているとは限らないので、始まった合図を待ってから数える
  await new Promise(r=>{ rec.onstart = r; rec.start(); });

  const per = state.sec*1000, total = per*(list.length + TAIL), t0 = performance.now();
  await new Promise(done=>{
    (function tick(){
      const t = performance.now() - t0;
      const i = frameAt(t, per, list.length);
      if(i === null){ done(); return; }
      // captureStream は canvas の中身を定期的に拾うので、絵が変わらなくても描き続ける
      drawSlide(sctx, list[i].img, list[i].rect);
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
    $('resultOverlay').classList.add('open');
  }catch(err){
    hintEl.classList.add('bad');
    hintEl.textContent = '⚠ ' + (err.message || '動画を作れませんでした。');
  }finally{
    createBtn.disabled = false;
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
$('resultClose').addEventListener('click', ()=>{
  $('resultOverlay').classList.remove('open');
  $('resultVideo').pause();
});

render();

// 検証コードは指定されたときだけ読み込む。通常の script なので file:// でも動く。
if(new URLSearchParams(location.search).get('selftest') === '1'){
  const testScript = document.createElement('script');
  testScript.src = new URL('video.selftest.js', document.currentScript.src).href;
  testScript.onerror = ()=> console.error('自己テストを読み込めませんでした');
  document.body.appendChild(testScript);
}
