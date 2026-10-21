// index.js の初期化後、?selftest 指定時だけ読み込む。
function selftest(){
  const save = {...state, images:state.images.slice(), focal:state.focal.map(f=>({...f})),
                zoom:state.zoom.slice(), modes:state.modes.slice()};
  const keep = [captionInput.value, nameInput.value, xidInput.value];
  const eps = 0.01;
  const fake = (w,h)=>({width:w, height:h, src:''});
  const sets = {
    '全部横': [fake(3000,2000),fake(3000,2000),fake(2400,1800),fake(3000,2000)],
    '全部縦': [fake(2000,3000),fake(1800,2400),fake(2000,3000),fake(2000,3000)],
    '混在':   [fake(3000,2000),fake(2000,3000),fake(2400,1800),fake(2000,3000)],
    '空':     [null,null,null,null],
  };
  const texts = ['', 'あ'.repeat(150), 'a'.repeat(300), 'W'.repeat(140), 'a\nb\nc\nd\ne\nf\ng\nh',
                 'ロサンゼルスの街をABC123かけて歩きました。'.repeat(4)];

  // 入力欄の上限が、確保した領域の容量と釣り合っているか。
  // maxlength は「文字数」で数えるので、半角だけで書いたときに容量を使い切れる値が要る。
  console.assert(captionInput.maxLength >= TEXT_CAPACITY*2,
    '入力欄の maxlength が半角ぶんの容量に足りない', captionInput.maxLength, TEXT_CAPACITY*2);
  captionInput.value = 'a'.repeat(TEXT_CAPACITY*2);
  const mm = metrics();
  console.assert(mm.lines.length === mm.maxLines,
    `半角で上限まで書いても${mm.maxLines}行に届かない`, mm.lines.length, mm.maxLines);
  captionInput.value = 'あ'.repeat(TEXT_CAPACITY);
  const mz = metrics();
  console.assert(mz.lines.length === mz.maxLines,
    `全角で上限まで書いても${mz.maxLines}行に届かない`, mz.lines.length, mz.maxLines);

  // 字を打ったときに作り直すのは字のところだけか。写真ごと作り直すと、
  // 打つたびに写真の背景を貼り直すことになり、iPhone では入力が遅れる
  captionInput.value = '';
  renderPreview();
  const keepCell = grid.querySelector('.cell');
  captionInput.value = 'ひとこと';
  renderText();
  console.assert(grid.querySelector('.cell') === keepCell,
    '字を打っただけで写真まで作り直している');
  console.assert([...grid.querySelectorAll('.band div')].map(d=>d.textContent).join('') === 'ひとこと',
    '字を打っても本文に出ていない', grid.querySelector('.band').textContent);
  nameInput.value = 'たびっち';
  renderText();
  console.assert(grid.querySelector('.topbar .nm').textContent === 'たびっち',
    '名前を打っても上のバーに出ていない', grid.querySelector('.topbar .nm').textContent);
  nameInput.value = '';
  renderText();
  console.assert(grid.querySelector('.topbar .nm').hidden,
    '名前が空なのに上のバーの枠が残っている');

  // 名前とIDの上限。バーは字を小さくして収めるので、上限は「収まるか」ではなく
  // 「小さくなりすぎて読めなくならないか」で決まる。
  captionInput.value = '';
  nameInput.value = 'あ'.repeat(nameInput.maxLength);
  xidInput.value = 'a'.repeat(xidInput.maxLength);
  const mb = metrics();
  console.assert(mb.whoFont >= mb.barFont*0.45,
    '名前とIDを上限まで入れるとバーの字が小さくなりすぎる', mb.whoFont, mb.barFont);
  nameInput.value = ''; xidInput.value = '';

  // ミシン目と本文の位置がレイアウトによらず同じか（並べたときに横一線に揃うこと）
  captionInput.value = '';
  const anchors = LAYOUTS.map(L=>{ state.layout = L.id; const m = metrics(); return {id:L.id, ...m}; });
  anchors.forEach(a=>{
    console.assert(a.perfY === anchors[0].perfY, `ミシン目の位置がレイアウトで動く (${a.id})`, a.perfY, anchors[0].perfY);
    console.assert(a.textY === anchors[0].textY, `本文の位置がレイアウトで動く (${a.id})`, a.textY, anchors[0].textY);
    console.assert(a.barH === anchors[0].barH, `バーの高さがレイアウトで動く (${a.id})`, a.barH);
  });

  // バーの字の上下は見た目だけの値で、他の寸法に一切効かないこと。
  // 効いてしまうと「字だけ動かしたい」ができなくなるので、ここで縛っておく
  {
    const keep = FRAME.barTextY;
    // barTextY 自身だけ伏せて、残りの寸法をまるごと文字列にして見比べる
    const 寸法 = v =>{ FRAME.barTextY = v; const q = metrics();
      return JSON.stringify({...q, barTextY:0, lines:0, who:0, geo:0, L:0, date:0}); };
    const a0 = 寸法(0), aUp = 寸法(-40), aDown = 寸法(40);
    FRAME.barTextY = keep;
    console.assert(a0 === aUp && a0 === aDown,
      'バーの字を動かすと他の寸法まで変わる（見た目だけの値のはず）');
  }

  // 紙のカードと切り欠き。中身（写真・本文・押印）はすべてカードの内側に乗り、
  // 切り欠きは写真の下とメモの上の空きに収まる＝中身に食い込まないこと
  anchors.forEach(a=>{
    console.assert(a.card.x === a.frameSide && a.card.x + a.card.w === a.W - a.frameSide,
      `カードの左右が台紙のふちと合わない (${a.id})`, a.card);
    console.assert(a.card.y === a.barH + a.frameTop && a.card.y + a.card.h === a.H - a.frameBottom,
      `カードの上下が台紙のふちと合わない (${a.id})`, a.card);
    console.assert(a.outer === a.frameSide + a.photoSide && a.outerTop === a.frameTop + a.photoTop
                && a.outerText === a.frameSide + a.textLeft && a.outerBottom === a.frameBottom + a.textBottom
                && a.outerStamp === a.frameSide + a.stampPad && a.stampBottom === a.frameBottom + a.stampPad
                && a.outerBar === a.frameSide + a.barSide,
      `中身までの距離がふち＋余白になっていない (${a.id})`);
    // 写真とメモが、それぞれの余白ぶんカードの内側に収まっているか
    // （6つの余白を別々に動かしても崩れないこと）
    console.assert(a.y0 >= a.card.y + a.photoTop - eps,
      `写真がカードの上に食い込む (${a.id})`, a.y0, a.card.y + a.photoTop);
    console.assert(a.x0 >= a.card.x + a.photoSide - eps,
      `写真がカードの左に食い込む (${a.id})`, a.x0, a.card.x + a.photoSide);
    console.assert(a.textY + a.textH <= a.card.y + a.card.h - a.textBottom + eps,
      `本文がカードの下に食い込む (${a.id})`, a.textY + a.textH, a.card.y + a.card.h - a.textBottom);
    console.assert(a.textX >= a.card.x + a.textLeft - eps,
      `本文がカードの左に食い込む (${a.id})`, a.textX, a.card.x + a.textLeft);
    // 押印が動きうる範囲が、カードの内側かつ本文の右・写真の下に収まっているか
    const sa = a.stampArea;
    console.assert(sa.x >= a.textX + a.textW - eps && sa.y >= a.photoEnd - eps
                && sa.x + sa.w <= a.card.x + a.card.w - a.stampPad + eps
                && sa.y + sa.h <= a.card.y + a.card.h - a.stampPad + eps,
      `押印の動く範囲がはみ出す (${a.id})`, sa);
    // ミシン目が写真とメモのあいだにあり、指定どおりの空きを取れているか
    console.assert(a.y0 + a.blockH <= a.perfY + eps, `写真がミシン目を越える (${a.id})`, a.y0 + a.blockH, a.perfY);
    console.assert(a.perfY <= a.textY + eps, `ミシン目が本文より下にある (${a.id})`, a.perfY, a.textY);
    console.assert(a.textY - a.perfY === a.textTop, `メモの上の空きが指定と違う (${a.id})`);
    // 切り欠きは余白で頭打ちにしていないので、写真やメモに掛かること自体は許す（?lab が知らせる）。
    // ここで見るのはカードからはみ出さないことだけ
    console.assert(a.perfY - a.notchR > a.card.y && a.perfY + a.notchR < a.card.y + a.card.h,
      `切り欠きがカードからはみ出す (${a.id})`, a.notchR, a.perfY, a.card);
    console.assert(a.cardR*2 <= a.card.h && a.cardR*2 <= a.card.w, `角丸がカードより大きい (${a.id})`);
    // ミシン目と押印がカードの内側にあるか
    console.assert(a.perfY > a.card.y && a.perfY < a.card.y + a.card.h,
      `ミシン目がカードの外にある (${a.id})`, a.perfY, a.card);
  });
  // トリミング枠の大きさが、実際に切り出される範囲と一致しているか
  for(const L of LAYOUTS){
    state.layout = L.id;
    const m = metrics();
    for(const img of [fake(3000,2000), fake(2000,3000), fake(2400,1800), fake(2000,2000)])
    for(let i=0; i<m.count; i++){
      const r = cellRect(m, i), tr = r.w/r.h, ir = img.width/img.height;
      const fr = cropFrameRatio(img, tr);
      const id = `${L.id}/セル${i}/写真${img.width}x${img.height}`;
      // 枠の縦横比はマス目の比と一致するはず（枠は写真に対する割合なので ir を掛けて戻す）
      console.assert(Math.abs((ir*fr.w)/fr.h - tr) < 0.001, `トリミング枠の比がマス目と違う ${id}`, (ir*fr.w)/fr.h, tr);
      console.assert(fr.w <= 1 + eps && fr.h <= 1 + eps, `トリミング枠が写真より大きい ${id}`, fr);
      // 切り取りが起きていない軸は写真いっぱいのはず
      const ov = overflowOf(img, r.w, r.h, 'cover');
      console.assert(ov.x > 0.5 ? fr.w < 1 : Math.abs(fr.w - 1) < 1e-9, `横の枠がはみ出し量と合わない ${id}`, ov.x, fr.w);
      console.assert(ov.y > 0.5 ? fr.h < 1 : Math.abs(fr.h - 1) < 1e-9, `縦の枠がはみ出し量と合わない ${id}`, ov.y, fr.h);
      // 拡大しても枠の比は変わらず、範囲だけが狭くなる
      for(const z of [1, 1.5, 3]){
        const win = {w: fr.w/z, h: fr.h/z};
        console.assert(Math.abs((ir*win.w)/win.h - tr) < 0.001, `拡大時に枠の比が崩れる ${id} z=${z}`);
        console.assert(win.w <= 1 + eps && win.h <= 1 + eps, `拡大時に枠が写真を超える ${id} z=${z}`, win);
      }
    }
  }

  // 写真の入れ方はマス目ごと。左下のボタンで切り替わり、隣のマス目には移らないこと
  {
    const imgSave = state.images.slice(), modeSave = state.modes.slice(), layoutSave = state.layout;
    state.layout = 'p4';
    state.images = [fake(3000,2000), fake(2000,3000), null, null];
    state.modes = Array(4).fill('cover');
    renderPreview();
    const cellAt = i => grid.querySelector(`.cell[data-i="${i}"]`);
    const btn = (i, cls) => cellAt(i).querySelector('.cell-btn.' + cls);
    console.assert(btn(0, 'fit'), '写真の入れ方のボタンが出ていない');
    console.assert(btn(0, 'crop'), '切り抜くのときにトリミングが出ていない');
    console.assert(!btn(2, 'fit'), '写真の無いマス目に入れ方のボタンが出ている');
    btn(0, 'fit').click();
    console.assert(state.modes[0] === 'contain', 'ボタンを押しても入れ方が変わらない', state.modes[0]);
    console.assert(state.modes[1] === 'cover', '1枚目の入れ方が2枚目にまで効いている', state.modes.join());
    console.assert(!btn(0, 'crop'), '全体を見せるのにトリミングが出ている');
    // ボタンの絵は「押した先」。向きが入れ替わると、押すと起きることの逆を描くことになる
    const arrowOf = i => btn(i, 'fit').querySelector('path').getAttribute('d');
    console.assert(arrowOf(0) === FIT_PATH.cover,
      '全体を見せるのマス目に、内向き（＝全体を見せる）の矢印が出ている');
    console.assert(arrowOf(1) === FIT_PATH.contain,
      '切り抜くのマス目に、外向き（＝切り抜く）の矢印が出ている');
    console.assert(btn(1, 'crop'), '隣のマス目のトリミングまで消えている');
    // 描き分けも1枚ずつか（1枚目だけ余りを塗り、2枚目は切り抜いたまま）
    console.assert(cellAt(0).style.backgroundSize === 'contain'
                && cellAt(1).style.backgroundSize !== 'contain',
      'プレビューの描き分けがマス目ごとになっていない',
      cellAt(0).style.backgroundSize, cellAt(1).style.backgroundSize);
    btn(0, 'fit').click();
    console.assert(state.modes[0] === 'cover', 'もう一度押しても切り抜くに戻らない', state.modes[0]);
    // 写真を消したら、入れ方も写真と一緒に繰り上がること（マス目ではなく写真に付いている）
    state.images = [fake(3000,2000), fake(2000,3000), fake(2400,1800), null];
    state.modes = ['cover','contain','cover','cover'];
    removeImage(0);
    console.assert(state.modes[0] === 'contain' && state.modes[3] === DEFAULT_MODE,
      '写真を消すと入れ方が写真とずれる', state.modes.join());
    state.images = imgSave; state.modes = modeSave; state.layout = layoutSave;
    renderPreview();
  }

  // 空いている枠の番号。写真が前から詰まる以上、ここの番号と実際に入る位置は
  // いつも同じでなければならない（ずれると、断りの「あと1枚」と食い違って読める）
  {
    const imgSave = state.images.slice(), layoutSave = state.layout;
    const cellAt = i => grid.querySelector(`.cell[data-i="${i}"]`);
    const numAt = i => cellAt(i).querySelector('.plus .n')?.textContent;
    for(const L of LAYOUTS){
      state.layout = L.id;
      const n = countOf();
      state.images = Array(n).fill(null);
      renderPreview();
      for(let i=0; i<n; i++){
        // 1枚のレイアウトには見分ける相手がいないので、番号は出さない
        console.assert(numAt(i) === (n > 1 ? String(i+1) : undefined),
          `空いている枠の番号が違う (${L.id}/セル${i})`, numAt(i));
      }
    }
    state.layout = 'p4';
    state.images = [fake(3000,2000), null, null, null];
    renderPreview();
    console.assert(!cellAt(0).querySelector('.plus'), '写真の入った枠に「タップして追加」が残っている');
    console.assert(numAt(1) === '2', '1枚入れたあとの空き枠が2枚目になっていない', numAt(1));
    // 消したぶんは繰り上がるので、番号も繰り上がって前から並び直すこと
    removeImage(0);
    console.assert(numAt(0) === '1', '写真を消しても空き枠の番号が繰り上がらない', numAt(0));
    state.images = imgSave; state.layout = layoutSave;
    renderPreview();
  }

  // 作れない条件をひと通り。createProblems は全部の組を見るので、組は1つに固定する
  const pSheets = sheets.slice(), pIdx = sheetIndex;
  sheets.length = 1; sheetIndex = 0;
  state.layout = 'p4';
  const four = [fake(3000,2000),fake(3000,2000),fake(3000,2000),fake(3000,2000)];
  const problems = (imgs, nm)=>{ state.images = imgs; nameInput.value = nm; return createProblems(); };
  console.assert(problems(four, 'たびっち').length === 0, '揃っているのに作成できない');
  console.assert(problems(four, '   ').length === 1, '空白だけの名前が通ってしまう');
  console.assert(problems([four[0],four[1],four[2],null], 'たびっち').length === 1, '写真不足が検出されない');
  console.assert(problems([four[0],four[1],four[2],null], '').length === 2, '不足が2件そろわない');
  console.assert(/あと1枚/.test(problems([four[0],four[1],four[2],null], 'x')[0]),
    '不足枚数が文言に出ていない', problems([four[0],four[1],four[2],null], 'x')[0]);
  state.layout = 'p2';
  console.assert(problems([four[0],four[1],null,null], 'x').length === 0, '2枚レイアウトで後ろの空きが不足扱いになっている');
  sheets.length = 0; sheets.push(...pSheets); sheetIndex = pIdx;

  // 並び順のコード。video.html が同じ寸法・同じ決まりで読むので、ここが両者の約束になる。
  // 数字を変えたら video.html の CODE も直すこと（向こうの ?selftest=1 も同じ値を見ている）
  {
    const cm = metrics();
    console.assert(cm.codeX === 1886 && cm.codeY === 1628,
      'コードの置き場所が video.html の CODE と違う', cm.codeX, cm.codeY);
    console.assert(cm.codeColW === 16 && cm.codeStep === 8,
      'コードの列の幅と送りが video.html の CODE と違う', cm.codeColW, cm.codeStep);
    console.assert(cm.codeX + cm.codeW === cm.W - cm.outer,
      'コードの右端が写真の右端に揃っていない', cm.codeX + cm.codeW, cm.W - cm.outer);
    // 上下はメモの行の塊の中。はみ出すと紙の外や写真に掛かる
    console.assert(cm.codeY >= cm.textY && cm.codeY + cm.codeH <= cm.textY + cm.textH,
      'コードがメモの領域からはみ出している', cm.codeY, cm.codeH, cm.textY, cm.textH);
    // 押印を左へ寄せても大きさは変わらないこと。gapX が gapY を下回ると縮み始める
    console.assert(cm.stampR === 202, '押印の大きさが変わっている', cm.stampR);
    console.assert(cm.W - cm.outerStamp === 1934, '押印の右端が 1934 でない', cm.W - cm.outerStamp);
    // 押印とコードの間の空き。ここが詰まると、縮小したときに押印の縁が判定に滲む
    console.assert(cm.codeX + cm.codeColW*4 - (cm.W - cm.outerStamp) >= 16,
      'コードの保証レーンと押印の間が16px未満', cm.codeX + cm.codeColW*4 - (cm.W - cm.outerStamp));
    console.assert(CODE_DATA*2 === 68, '1組が68ビットでない', CODE_DATA*2);
    // 上下の印が鏡でないこと。鏡だと列が180°回転対称になり、上下を見分けられない
    console.assert(CODE_START.length === CODE_STOP.length
      && [...CODE_STOP].reverse().some((v, k) => v !== CODE_START[k]),
      '上下の印が鏡になっている（列が180°回転対称で、向きを持たない）');
    // どちらの端も外側はインクで締まっていること。本物のPDF417もそうなっている
    // （読み取りへの効きは実測では確かめられていない。形をそろえるための決めごと）
    console.assert(CODE_START[0] === 1 && CODE_STOP[CODE_STOP.length-1] === 1,
      'コードの外側の端が紙になっている');

    // 既存v1形式の独立した読取実装。共通codecが過去と同じ形式を書いているか確認する。
    const read = bits => {
      const get = (o, n) => { let v = 0; for(let k = 0; k < n; k++) v = v*2 + bits[o+k]; return v; };
      if(crc16(bits.slice(0, 45)) !== get(45, 16)) return null;
      return {ver:get(0, 3), sec:get(3, 30), who:get(33, 8), i:get(41, 2) + 1, lay:get(43, 2)};
    };
    for(const [sec, who, i, lay] of [[0,0,1,0], [22132028,253,3,2], [0x3FFFFFFF,255,4,3]]){
      const got = read(codePayload(sec, who, i, lay));
      console.assert(got && got.ver === 1 && got.sec === sec && got.who === who
                     && got.i === i && got.lay === lay,
        'コードの中身が読み戻せない', sec, who, i, lay, got);
    }
    // 1ビット変えたらCRCが弾くこと。黙って違う順に並べないための歯止め
    const broken = codePayload(22132028, 253, 2, 1); broken[10] ^= 1;
    console.assert(read(broken) === null, 'コードの1ビット誤りをCRCが見逃した');
    // 撹拌は列ごとに違い、同じ列では書きと読みで一致すること
    console.assert([0,1,2,3,4,5].some(cx => codeWhiten(cx, 0) !== codeWhiten(0, 0)),
      'コードの撹拌が列ごとに変わっていない（6列とも同じ模様になる）');
  }

  // 共有まわり：出力の中身がそのままFileに移っているか
  const probe = dataUrlToFile('data:image/jpeg;base64,' + btoa('ryokozuki'), outName());
  console.assert(/^ryokozuki_[0-9]{14}[.]jpg$/.test(probe.name), '出力の名前に日時が付いていない', probe.name);
  console.assert(probe.type === 'image/jpeg', '共有するFileの種類が違う', probe.type);
  console.assert(probe.size === 9, 'dataURLの中身がFileに移っていない', probe.size);
  // 共有ボタンは、この端末で画像を共有できるときだけ出す
  console.assert(shareGroup.hidden === !CAN_SHARE_FILES,
    '共有ボタンの出し方が端末の対応と合っていない', shareGroup.hidden, CAN_SHARE_FILES);
  // ダウンロードはiOSでは出さない（写真アプリに入らないうえ、押しても何も起きない端末がある）
  console.assert(resultDownload.hidden === IS_IOS,
    'ダウンロードの出し方がiOS判定と合っていない', resultDownload.hidden, IS_IOS);
  // コピーは、共有でXまで文が届くスマホのときだけ要らない。説明文ごと消す
  console.assert(copyArea.hidden === (IS_MOBILE && CAN_SHARE_FILES),
    'コピーの出し方が端末の判定と合っていない', copyArea.hidden, IS_MOBILE, CAN_SHARE_FILES);
  console.assert(resultCopy.parentElement === copyArea && copyArea.querySelector('p'),
    'コピーのボタンと説明文が同じ区画に入っていない');
  // 3つのボタンの高さは揃える。塗りつぶす側だけ枠を消すと2px低くなるので、そこを見張る。
  // 隠れていると寸法が取れないので、測る間だけ開けて元に戻す（iOSではダウンロードも隠れている）
  const resultClose = document.getElementById('resultClose');
  const wasOpen = resultOverlay.classList.contains('open'),
        wasHidden = shareGroup.hidden, wasDownload = resultDownload.hidden;
  resultOverlay.classList.add('open'); shareGroup.hidden = false; resultDownload.hidden = false;
  const btnH = [resultShare, resultDownload, resultClose]
    .map(el => Math.round(el.getBoundingClientRect().height));
  shareGroup.hidden = wasHidden; resultDownload.hidden = wasDownload;
  if(!wasOpen) resultOverlay.classList.remove('open');
  console.assert(new Set(btnH).size === 1,
    '共有・ダウンロード・閉じるの高さが揃っていない', btnH);
  // コピーは役割が違うので、3つと同じ列にも同じ形にもしない（覚えた名前を消すのと同じ見た目）。
  // 3つより下に置く：ボタンの並びが先で、コピーはそのあと
  console.assert(resultCopy.parentElement !== resultClose.parentElement,
    'コピーが共有・ダウンロード・閉じると同じ列に入っている');
  console.assert(resultClose.parentElement.compareDocumentPosition(copyArea)
    & Node.DOCUMENT_POSITION_FOLLOWING, 'コピーが3つのボタンより上にある');
  // 隠れていると（:not([hidden]) なので）見た目の指定も効かない。測る間だけ出して元に戻す
  const styleOf = (toggleEl, boxEl, textEl)=>{
    const was = toggleEl.hidden; toggleEl.hidden = false;
    const box = getComputedStyle(boxEl), text = getComputedStyle(textEl);
    const got = {line:text.textDecorationLine, border:box.borderTopWidth, color:box.color};
    toggleEl.hidden = was; return got;
  };
  const copyLook = styleOf(copyArea, resultCopy, resultCopyLabel),
        forgetLook = styleOf(forgetBtn, forgetBtn, forgetBtn);
  console.assert(copyLook.line === forgetLook.line && copyLook.color === forgetLook.color
              && copyLook.border === '0px',
    'コピーの見た目が「覚えた名前を消す」と揃っていない', copyLook, forgetLook);
  // 案内文は、共有もダウンロードも無いiOSのときだけ出す
  console.assert(saveNote.hidden === !(IS_IOS && !CAN_SHARE_FILES),
    '長押しの案内が出る条件と合っていない', saveNote.hidden, IS_IOS, CAN_SHARE_FILES);
  // その端末で長押しが唯一の保存手段になるので、長押しメニューを止めていないか見張る。
  // この指定はWebKitにしか無いので、読めるブラウザでだけ確かめる
  const callout = getComputedStyle(resultImg).webkitTouchCallout;
  console.assert(callout === undefined || callout === 'default',
    '画像の長押しメニューが止まっている（iOSで保存できなくなる）', callout);

  // 折り返し：メモ欄（ブラウザの折り返し）と画像（wrapText）の行が同じか。
  // 入力欄と同じ字・同じ幅の箱を裏に作り、1文字ずつ上端を見て見た目の行を拾う
  const visualLines = text =>{
    const cs = getComputedStyle(captionInput);
    const box = document.createElement('div');
    for(const k of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','wordSpacing',
                     'wordBreak','overflowWrap','lineBreak'])
      box.style[k] = cs[k];
    box.style.cssText += ';white-space:pre-wrap;position:absolute;visibility:hidden;left:-9999px;'
      + 'width:' + (captionInput.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) + 'px';
    box.textContent = text;
    document.body.appendChild(box);
    const node = box.firstChild, range = document.createRange(), out = [];
    let line = '', top = null;
    for(let i = 0; i < text.length; i++){
      range.setStart(node, i); range.setEnd(node, i + 1);
      const t = Math.round(range.getBoundingClientRect().top);
      if(top === null) top = t;
      if(t !== top){ out.push(line); line = ''; top = t; }
      line += text[i];
    }
    out.push(line); box.remove(); return out;
  };
  // ズレていた実例をそのまま残す：半角数字・英単語・行頭禁則・行末禁則
  for(const t of ['去年の夏にヴェネツィア、フィレンツェ、ローマにいきました。2025年は25年に一度の聖年らしく、'
                  + 'サン・ピエトロ大聖堂の普段は空いてないドアが空いてました。',
                  'あ'.repeat(28) + '12345' + 'い'.repeat(10),
                  'あ'.repeat(28) + 'Venezia' + 'い'.repeat(10),
                  'あ'.repeat(30) + '、' + 'い'.repeat(10),
                  'あ'.repeat(29) + '「' + 'い'.repeat(10),
                  'あ'.repeat(60)]){
    captionInput.value = t;
    console.assert(JSON.stringify(metrics().lines) === JSON.stringify(visualLines(t)),
      'メモ欄と画像で折り返す位置が違う', visualLines(t), metrics().lines);
  }

  // 共有の文：画像に焼いた本文と同じで、Xの上限に収まるか（折り返しの改行だけは外れる）。
  // Xは 0x10FF までを1、それ以外を2として数えて280まで（細かい例外は多めに見積もる側に倒す）
  const xWeight = s => [...s].reduce((n,ch)=> n + (ch.codePointAt(0) <= 0x10ff ? 1 : 2), 0);
  captionInput.value = '';
  updateShareText();
  console.assert(shareCaptionRow.hidden, 'メモが無いのに「メモも共有する」が出ている');
  console.assert(buildShareText(metrics()) === BRAND,
    'メモが空なのに共有の文がハッシュタグだけになっていない', buildShareText(metrics()));
  for(const [label, filler] of [['全角', 'あ'.repeat(TEXT_CAPACITY)], ['半角', 'a'.repeat(TEXT_CAPACITY*2)],
                                ['全角・枠いっぱい', 'あ'.repeat(TEXT_COLS*TEXT_LINES)]]){
    captionInput.value = filler;
    const st = buildShareText(metrics());
    console.assert(st.startsWith(filler[0]), `${label}で埋めたメモが共有の文に入っていない`, st);
    console.assert(st.endsWith(BRAND), `${label}のとき共有の文にハッシュタグが付いていない`, st);
    console.assert(st.split('\n').slice(0,-1).join('\n') === metrics().lines.join(''),
      `${label}のとき共有の文が画像の本文と食い違う`, st);
    console.assert(!st.slice(0, -BRAND.length-1).includes('\n'),
      `${label}のとき、枠で折り返しただけの改行が共有の文に残っている`, st);
    console.assert(xWeight(st) <= 280, `${label}で埋めるとXの上限を超える`, xWeight(st));
  }
  // 自分で入れた改行は残す。折り返しの改行だけ外すので、行数は段落の数と揃う
  captionInput.value = 'いち\nに\nさん';
  console.assert(buildShareText(metrics()) === 'いち\nに\nさん\n' + BRAND,
    '自分で入れた改行が共有の文で保たれていない', buildShareText(metrics()));
  // メモがあれば選択を出す。共有ごと出ない端末では囲いの方で消えている
  captionInput.value = 'テスト';
  updateShareText();
  console.assert(!shareCaptionRow.hidden, 'メモがあるのに「メモも共有する」が出ていない');
  // 囲いのぶんの下げ幅。ここがずれると共有ボタンだけ他の2つより浮く
  const gs = getComputedStyle(shareGroup);
  const lift = parseFloat(gs.borderTopWidth) + parseFloat(gs.paddingTop);
  console.assert(parseFloat(getComputedStyle(resultClose).marginTop) === lift,
    '囲いのぶんだけ下げる量が閉じる側と合っていない', lift, getComputedStyle(resultClose).marginTop);
  console.assert(shareCaptionRow.parentElement === shareGroup,
    '「メモも共有する」が共有ボタンと同じ囲いに入っていない');
  // 試したメモが残ったままだと、コピーが試験用の文を写してしまう
  captionInput.value = '';
  updateShareText();
  console.assert(resultCopyLabel.textContent === COPY_LABEL,
    'コピーの文字が元に戻っていない', resultCopyLabel.textContent);

  // XのIDの判定
  const xid = v =>{ xidInput.value = v; return xidProblem(); };
  console.assert(xid('') === '', '空のIDが弾かれている');
  console.assert(xid('tabipro') === '', '正しいIDが弾かれている');
  console.assert(xid('a_B9') === '', 'アンダースコアと数字が弾かれている');
  console.assert(xid('@tabipro') !== '', '＠付きが通ってしまう');
  console.assert(xid('＠tabipro') !== '', '全角＠が通ってしまう');
  console.assert(xid('たびっち') !== '', '日本語のIDが通ってしまう');
  console.assert(xid('tabi-pro') !== '', 'ハイフンが通ってしまう');
  console.assert(xid('tabi pro') !== '', '空白が通ってしまう');
  xidInput.value = '';

  // 押印が本文にもミシン目にも掛からず、紙に収まっているか。押印はずらすので、
  // 振れ幅の四隅で見る（どの制約も dx・dy に対して単調なので、隅が通れば中も通る）
  const stampSave = stamp;
  for(const dx of [0, 1]) for(const dy of [0, 1]){
    stamp = {...stampSave, dx, dy};
    for(const L of LAYOUTS){
      state.layout = L.id;
      const mm2 = metrics();
      const w = `(${L.id} dx${dx} dy${dy})`;
      console.assert(mm2.stampR > 0, `押印が潰れている ${w}`, mm2.stampR);
      console.assert(mm2.stampX - mm2.stampR >= mm2.textX + mm2.textW - eps, `押印が本文に掛かる ${w}`);
      console.assert(mm2.stampY - mm2.stampR >= mm2.photoEnd - eps, `押印が写真に掛かる ${w}`);
      // 押印の右下はメモや写真の余白ではなく stampPad で決まるので、そちらで見る
      console.assert(mm2.stampX + mm2.stampR <= mm2.W - mm2.outerStamp + eps
                  && mm2.stampY + mm2.stampR <= mm2.H - mm2.stampBottom + eps, `押印が紙からはみ出す ${w}`);
    }
  }

  // 押印の日付が掠れで欠けていないか。掠れ無しで同じ日付を描いた絵と見比べる。
  // 掠れ方は種で変わるので、種を振って一番悪いところを見る
  {
    const half = STAMP_PX/2, mk = ()=>{
      const c = document.createElement('canvas'); c.width = c.height = STAMP_PX;
      return c.getContext('2d');
    };
    let worst = 1, worstSeed = null, ink0 = 0;
    // 後半の12種は第100回の金版（日付の位置が違う）で見る
    for(let s=0; s<24; s++){
      rollStamp(s);
      stamp.gold = s >= 12;
      const g = mk(), g2 = mk();
      const band = drawStampArt(g, STAMP_PX);
      g2.fillStyle = C.blue; g2.translate(half, half);
      stampLine(g2, TODAY, MONO, band.y - half, band.w);
      const a = g.getImageData(0, 0, STAMP_PX, STAMP_PX).data;
      const b = g2.getImageData(0, 0, STAMP_PX, STAMP_PX).data;
      let ink = 0, left = 0;
      for(let i=3; i<b.length; i+=4) if(b[i] > 128){ ink++; if(a[i] > 128) left++; }
      ink0 = ink;
      if(left/ink < worst){ worst = left/ink; worstSeed = s; }
    }
    console.assert(ink0 > 0, '掠れ無しの日付が描けていない');
    console.assert(worst > 0.85, '押印の日付が掠れすぎて読めない', worst.toFixed(3), '種', worstSeed);
  }
  stamp = stampSave;
  stampCache = null;

  // 写真の塊の高さと上下の位置が、どのレイアウトでも同じか。
  // 揃っていれば、別々のレイアウトで作った画像を並べても写真の上端と下端が一直線になる
  console.assert(anchors.every(a=> Math.abs(a.blockH - anchors[0].blockH) < 1),
    '写真の高さがレイアウトで違う', anchors.map(a=>`${a.id}:${Math.round(a.blockH)}`));
  console.assert(anchors.every(a=> Math.abs(a.y0 - anchors[0].y0) < 1),
    '写真の上端がレイアウトで違う', anchors.map(a=>`${a.id}:${Math.round(a.y0)}`));
  // どれか1つは幅を使い切っているか（全部が幅を余らせていたら、揃える相手を間違えている）
  console.assert(anchors.some(a=> Math.abs(a.blockW - a.areaW) < 2),
    '全レイアウトが幅を余らせている（高さを詰めすぎ）',
    anchors.map(a=>`${a.id}:${Math.round(a.areaW - a.blockW)}`));
  const whos = [['',''], ['たびっち',''], ['Hanako Tabi たびっち','tabipro'],
                ['とてもとても長い名前の参加者さんです','verylongidhere']];

  for(const [name, imgs] of Object.entries(sets))
  for(const text of texts)
  for(const [wn, wx] of whos)
  for(const L of LAYOUTS)
  for(const mode of Object.keys(MODES)){
    Object.assign(state, {images:imgs, layout:L.id, modes:Array(4).fill(mode), avatar:null});
    captionInput.value = text; nameInput.value = wn; xidInput.value = wx;
    const m = metrics(), id = `${name}/"${text.slice(0,5)}"/"${wn.slice(0,4)}"/${L.id}/${mode}`;

    console.assert(m.geo.rects.length === m.count, `マス目の数と枚数が合わない ${id}`);
    console.assert(m.blockW > 0 && m.blockH > 0, `塊が潰れている ${id}`, m);
    console.assert(m.textSize > 0 && m.lineH > 0, `文字が潰れている ${id}`);
    console.assert(m.lines.length <= m.maxLines, `行数が上限を超えた ${id}`, m.lines);

    // 本文が確保した矩形に収まっているか
    mctx.font = FONT(500, m.textSize);
    m.lines.forEach((line, n)=>{
      console.assert(textUnits(line) <= m.cols*2, `${n+1}行目が全角${m.cols}文字を超えた ${id}`, line);
      console.assert(mctx.measureText(line).width <= m.textW + eps, `${n+1}行目が枠を超えた ${id}`, line);
    });
    console.assert(m.textX + m.textW <= m.W - m.outerStamp + eps, `本文が右にはみ出す ${id}`, m);
    console.assert(m.textY + m.textH <= m.H - m.outerBottom + eps, `本文が下にはみ出す ${id}`, m);
    console.assert(m.textY >= m.barH - eps, `本文がバーに重なる ${id}`, m);

    // 4枚のとき、列と列の隙間が段と段の隙間より狭いか
    if(L.id === 'p4'){
      const tl = cellRect(m, 0), tr = cellRect(m, 1), bl = cellRect(m, 2);
      console.assert(Math.abs((tr.x - (tl.x + tl.w)) - m.gutterX) < 1, `4枚の列の隙間が指定と違う ${id}`, tr.x - (tl.x + tl.w));
      console.assert(Math.abs((bl.y - (tl.y + tl.h)) - m.gutterY) < 1, `4枚の段の隙間が指定と違う ${id}`, bl.y - (tl.y + tl.h));
      console.assert(m.gutterX < m.gutterY, `列の隙間が段の隙間より広い ${id}`, m.gutterX, m.gutterY);
    }

    // マス目の比がレイアウトの指定通りか（写真の向きに影響されないこと）
    m.L.cols.flat().forEach((a, k)=>{
      const j = m.L.order ? m.L.order.indexOf(k) : k;
      const r = cellRect(m, j);
      console.assert(Math.abs(r.w/r.h - a) < 0.001, `マス目${j}の比が指定と違う ${id}`, r.w/r.h, a);
    });

    // 全マス目が紙の内側・バーの下にあり、本文と重ならないか
    for(let i=0; i<m.count; i++){
      const r = cellRect(m, i);
      console.assert(r.w > 0 && r.h > 0, `マス目${i}が潰れている ${id}`, r);
      console.assert(r.x >= m.outer - eps && r.x + r.w <= m.W - m.outer + eps, `マス目${i}が左右にはみ出す ${id}`, r);
      console.assert(r.y >= m.barH - eps && r.y + r.h <= m.H - m.outerBottom + eps, `マス目${i}が上下にはみ出す ${id}`, r);
      const hitText = r.x < m.textX + m.textW - eps && m.textX < r.x + r.w - eps &&
                      r.y < m.textY + m.textH - eps && m.textY < r.y + r.h - eps;
      console.assert(!hitText, `マス目${i}が本文に重なる ${id}`, r);
      for(let j=i+1; j<m.count; j++){
        const b = cellRect(m, j);
        const hit = r.x < b.x+b.w-eps && b.x < r.x+r.w-eps && r.y < b.y+b.h-eps && b.y < r.y+r.h-eps;
        console.assert(!hit, `マス目${i}と${j}が重なっている ${id}`, r, b);
      }
    }

    // 押印が紙の中にあり、本文と重ならないか
    console.assert(m.stampX + m.stampR <= m.W - m.outerStamp + eps
                && m.stampY + m.stampR <= m.H - m.stampBottom + eps,
                   `押印が紙からはみ出す ${id}`, m);
    const hitStamp = m.stampX - m.stampR < m.textX + m.textW - eps && m.textX < m.stampX + m.stampR - eps &&
                     m.stampY - m.stampR < m.textY + m.textH - eps && m.textY < m.stampY + m.stampR - eps;
    console.assert(!hitStamp, `押印が本文に重なる ${id}`, m);
  }

  // 覚えておいた名前・ID・アイコンが、次に開いたときそのまま戻るか
  const stored = localStorage.getItem(PROFILE_KEY);
  const keepAvatar = avatarURL;
  const testAvatar = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  nameInput.value = 'テスト名'; xidInput.value = 'test_id';
  setAvatar(testAvatar);   // 絵の読み込みを待たずに保存しても、アイコンが落ちないこと
  saveProfile();
  nameInput.value = ''; xidInput.value = ''; avatarURL = '';
  loadProfile();
  console.assert(nameInput.value === 'テスト名' && xidInput.value === 'test_id',
                 '名前とIDが復元されない', nameInput.value, xidInput.value);
  console.assert(avatarURL === testAvatar, 'アイコンが復元されない', avatarURL);
  forgetBtn.click();
  console.assert(getComputedStyle(forgetBtn).display === 'none',
    '覚えているものが無いのに「消す」ボタンが見えている', getComputedStyle(forgetBtn).display);
  console.assert(!localStorage.getItem(PROFILE_KEY) && !nameInput.value && forgetBtn.hidden,
                 '記憶を消しても残っている');

  // 覚えておく用に縮めたアイコン。横長でも、円に切り抜く108pxに短辺が足りているか
  for(const [w, h] of [[1200, 1200], [1600, 1200], [1920, 1080], [80, 60]]){
    const [sw, sh] = avatarSize(w, h);
    console.assert(Math.max(sw, sh) === Math.min(256, Math.max(w, h)),
      `アイコンの長辺が256に収まっていない ${w}x${h}`, sw, sh);
    console.assert(Math.min(sw, sh) >= Math.min(108, Math.min(w, h)),
      `アイコンの短辺が108を割る（丸く切ると引き伸ばされる） ${w}x${h}`, sw, sh);
  }
  // 端末に覚える重さ。写真のようなアイコンでも localStorage を圧迫しないこと
  const heavy = document.createElement('canvas');
  heavy.width = 1200; heavy.height = 900;
  const hx = heavy.getContext('2d'), hd = hx.createImageData(1200, 900);
  for(let i = 0; i < hd.data.length; i += 4){
    hd.data[i] = i % 251; hd.data[i+1] = i % 253; hd.data[i+2] = i % 257; hd.data[i+3] = 255;
  }
  hx.putImageData(hd, 0, 0);
  const shrunk = shrinkAvatar(heavy);
  console.assert(shrunk.length < 120*1024, 'アイコンが重すぎる', shrunk.length);
  if(stored === null) localStorage.removeItem(PROFILE_KEY); else localStorage.setItem(PROFILE_KEY, stored);
  updateForget();
  // 作る画像（組）。切り替えても写真とメモが残り、＋ は今の組から写して始まること
  {
    const sheetSave = sheets.slice(), idxSave = sheetIndex;
    sheets.length = 1; sheetIndex = 0;
    Object.assign(state, blankPhotos());
    state.layout = 'p2';
    const a = fake(3000,2000), b = fake(2000,3000);
    state.images[0] = a; state.images[1] = b;
    state.modes[1] = 'contain';        // 2枚目の写真だけ「全体を見せる」にしておく
    captionInput.value = 'いちまいめ';
    addSheet();
    console.assert(sheets.length === 2 && sheetIndex === 1, '＋ で組が増えない', sheets.length, sheetIndex);
    console.assert(state.layout === 'p2', '＋ で始めた組にレイアウトが写っていない', state.layout);
    console.assert(state.modes.every(f=> f === DEFAULT_MODE),
      '＋ で始めた組に前の組の写真の入れ方が残っている', state.modes.join());
    console.assert(captionInput.value === '', '＋ で始めた組に前の組のメモが残っている', captionInput.value);
    console.assert(!state.images.some(Boolean), '＋ で始めた組に前の組の写真が残っている');
    state.images[0] = fake(2400,1800); state.zoom[0] = 2;
    captionInput.value = 'にまいめ';
    openSheet(0);
    console.assert(state.images[0] === a && state.images[1] === b && captionInput.value === 'いちまいめ',
      '1枚目に戻ると写真かメモが失われる');
    console.assert(state.zoom[0] === 1, '2枚目のトリミングが1枚目に混ざっている', state.zoom[0]);
    console.assert(state.modes[1] === 'contain' && state.modes[0] === 'cover',
      '1枚目に戻ると写真の入れ方が失われる、または2枚目のものが混ざっている', state.modes.join());
    openSheet(1);
    console.assert(state.images[0] !== a && state.zoom[0] === 2 && captionInput.value === 'にまいめ',
      '2枚目に戻ると写真かメモが失われる');
    // 組が2つ以上あるときは、出力の名前で何枚目か分かること（1つだけなら付けない）
    console.assert(/^ryokozuki_[0-9]{14}_2[.]jpg$/.test(outName()),
      '2枚目なのに出力の名前に組の番号が付かない', outName());
    // タブは誰にでも出す。組が2つなら 1枚目・2枚目・＋ の3つ
    console.assert(!sheetRow.hidden && sheetRow.children.length === 3,
      'タブと ＋ が出ていない', sheetRow.hidden, sheetRow.children.length);
    // 上限まで増やすと ＋ が消えること（Xの1投稿に載る枚数）
    addSheet(); addSheet();
    console.assert(sheets.length === MAX_SHEETS && sheetRow.children.length === MAX_SHEETS,
      `${MAX_SHEETS}組まで増やしても ＋ が消えない`, sheets.length, sheetRow.children.length);
    // 消すときは必ず一度訊き、「戻る」を主役にしていること
    askDropSheet();
    console.assert(dropOverlay.classList.contains('open'), '組を消すのに確認が出ない');
    console.assert(document.activeElement === dropCancel,
      '確認で「戻る」に焦点が当たっていない', document.activeElement);
    dropCancel.click();
    console.assert(!dropOverlay.classList.contains('open') && sheets.length === MAX_SHEETS,
      '「戻る」で閉じない、または組が消えている', sheets.length);
    // 消すと組が減り、先頭に戻ること
    askDropSheet();
    dropGo.click();
    console.assert(sheets.length === MAX_SHEETS - 1 && sheetIndex === 0,
      '組を消しても減らない', sheets.length, sheetIndex);
    console.assert(state.images[0] === a && captionInput.value === 'いちまいめ',
      'やめたあとに戻る先が1枚目でない');
    sheets.length = 0; sheets.push(...sheetSave); sheetIndex = idxSave;
  }

  // 作成は組を全部まとめて作る。並ぶ順と名前が組の順になり、コマ送りで見て回れること。
  // 写真は canvas をそのまま使う（drawImage が受け取れて、実際に描けるため）
  {
    const sheetSave = sheets.slice(), idxSave = sheetIndex, nmSave = nameInput.value;
    sheets.length = 1; sheetIndex = 0;
    Object.assign(state, blankPhotos());
    state.layout = 'p1';
    nameInput.value = 'たびっち';
    captionInput.value = '';
    const photo = (w,h)=>{ const c = document.createElement('canvas'); c.width = w; c.height = h;
                           c.getContext('2d').fillRect(0, 0, w, h); return c; };
    console.assert(createProblems().length === 1, '写真の入っていない組が見逃される', createProblems());
    state.images[0] = photo(1200, 800);
    addSheet();
    console.assert(/^2枚目/.test(createProblems()[0] || ''),
      '足したばかりの組の写真不足が出ない', createProblems());
    state.images[0] = photo(800, 1200);
    console.assert(createProblems().length === 0, 'そろっているのに作成できない', createProblems());
    const made = composeAll();
    console.assert(made.length === 2, '作る枚数が組の数と違う', made.length);
    console.assert(/_1[.]jpg$/.test(made[0].name) && /_2[.]jpg$/.test(made[1].name),
      '並ぶ順が組の順になっていない', made.map(shot=>shot.name));
    console.assert(made.every(shot=>shot.dataUrl.startsWith('data:image/jpeg') && shot.dataUrl.length > 1024),
      '作ったものが画像になっていない', made.map(shot=>shot.dataUrl.length));
    console.assert(made.every(shot=>!CAN_SHARE_FILES || (shot.file && shot.file.type === "image/jpeg")),
      '共有に渡す File が作られていない');
    // 押印を落とす演出の材料は1枚目にだけ要る
    console.assert(!!made[0].bare === !REDUCED_MOTION && !made[1].bare,
      '押印の演出の材料が1枚目以外にも作られている');
    // 演出で落とす位置は、いまの振れではなく1枚目を作ったときの振れで出すこと。
    // （組ごとに振り直しているので、いまの振れで出すと絵の中の押印とずれる）
    if(made[0].stamp){
      const stampSave2 = stamp;
      const box = stampBox(made[0]);
      stamp = {...stamp, dx: 0, dy: 0};   const near = metrics();
      stamp = {...stamp, dx: 1, dy: 1};   const far  = metrics();
      console.assert(near.stampX !== far.stampX || near.stampY !== far.stampY,
        '押印のずれが位置に効いていない（この検査が意味を持たなくなっている）');
      const box2 = stampBox(made[0]);
      console.assert(box.stampX === box2.stampX && box.stampY === box2.stampY,
        '演出で落とす位置が、いまの振れに引きずられている', box.stampX, box2.stampX);
      stamp = stampSave2;
    }
    console.assert(sheetIndex === 1, 'まとめて作ったあと、見ている組が元に戻っていない', sheetIndex);
    // コマ送り。端まで行ったら反対の端へ回り、ダウンロードは見ているものになること
    const shotsSave = shots.slice(), shotIndexSave = shotIndex;
    shots = made; showShot(0); updateShotNote();
    console.assert(!shotNav.hidden && shotAt.textContent === '1 / 2',
      'コマ送りが出ていない', shotNav.hidden, shotAt.textContent);
    console.assert(resultDownload.textContent === 'ダウンロード',
      'ダウンロードのボタンの字を枚数で変えている', resultDownload.textContent);
    console.assert(/1枚目のメモ/.test(copyNote.textContent),
      'コピーできるのが1枚目のメモだと書いていない', copyNote.textContent);
    showShot(1);
    console.assert(shotIndex === 1 && resultDownload.download === made[1].name,
      'コマ送りでダウンロードの中身が変わっていない', resultDownload.download);
    showShot(2);
    console.assert(shotIndex === 0, 'コマ送りが端で反対側へ回らない', shotIndex);
    // メモが無ければ断ることも無い（この検査ではメモが空）
    console.assert(shotNote.hidden, 'メモが無いのに断りが出ている', shotNote.textContent);
    // メモがあるときは、共有に乗るのが1枚目のぶんだけだと断ること
    const textSave = shareText;
    shareText = 'ひとこと' + String.fromCharCode(10) + BRAND;
    updateShotNote();
    console.assert(!shotNote.hidden && /1枚目のメモのみ/.test(shotNote.textContent),
      'メモが1枚目だけという断りが出ていない', shotNote.hidden, shotNote.textContent);
    shareText = textSave;
    shots = shotsSave; shotIndex = shotIndexSave; updateShotNote();
    console.assert(!/1枚目/.test(copyNote.textContent),
      '組が1つに戻ってもコピーの案内が枚数のままになっている', copyNote.textContent);
    sheets.length = 0; sheets.push(...sheetSave); sheetIndex = idxSave; nameInput.value = nmSave;
  }

  Object.assign(state, save);
  [captionInput.value, nameInput.value, xidInput.value] = keep;
  if(keepAvatar) setAvatar(keepAvatar);   // 試しに入れたアイコンを、元のものへ戻す
  renderControls(); renderPreview(); updateCounter();
  // 使い方。初めての人には開いて出し、一度閉じた人には閉じたまま出すこと
  {
    const keepHowto = (()=>{ try{ return localStorage.getItem(HOWTO_KEY); }catch(e){ return null; } })();
    try{
      localStorage.setItem(HOWTO_KEY, 'closed'); restoreHowto();
      console.assert(!howto.open, '閉じたと覚えているのに、次も開いてしまう');
      localStorage.removeItem(HOWTO_KEY); restoreHowto();
      console.assert(howto.open, '初めての人に使い方が開いて出ない');
      // details の toggle は非同期に飛ぶので、ここでは自分で鳴らして中身を見る
      howto.open = false; howto.dispatchEvent(new Event('toggle'));
      console.assert(localStorage.getItem(HOWTO_KEY) === 'closed', '閉じたことを覚えていない');
      howto.open = true; howto.dispatchEvent(new Event('toggle'));
      console.assert(localStorage.getItem(HOWTO_KEY) === 'open', '開き直したことを覚えていない');
      if(keepHowto === null) localStorage.removeItem(HOWTO_KEY);
      else localStorage.setItem(HOWTO_KEY, keepHowto);
      restoreHowto();
    }catch(e){}   // 覚えられない端末では、この検査そのものが要らない
  }

  // 動画作成ツールの入り口。押しても、確かめる画面を挟むまでは移動しない
  console.assert(videoGo.getAttribute('href') === 'video.html',
    '「進む」の行き先が video.html でない', videoGo.getAttribute('href'));
  console.assert(videoLink.getAttribute('href') === 'video.html',
    'JSが動かないときの逃げ道（リンクの href）が無い');
  videoLink.click();
  console.assert(videoOverlay.classList.contains('open'),
    '入り口を押しても、確かめる画面が出ない');
  console.assert(document.activeElement === videoBack,
    '確かめる画面で「戻る」に焦点が当たっていない', document.activeElement);
  videoBack.click();
  console.assert(!videoOverlay.classList.contains('open'), '「戻る」で閉じない');

  console.log('selftest done');
}

selftest();
