// コマ順・録画時間・配置・コード互換性・マス目探しを検証する（?selftest=1）。
if(new URLSearchParams(location.search).get('selftest') === '1'){
  const ok = (cond, msg)=> console[cond ? 'log' : 'error'](`${cond ? 'OK ' : 'NG '} ${msg}`);
  const saved = {items: state.items, sec: state.sec, mode: state.mode};
  const invite = $('discordInvite');
  const inviteChecked = invite.checked;
  ok(invite.defaultChecked && slides().length === 0, 'Discord招待：初期設定はオン、画像がなければコマを追加しない');
  invite.checked = false;

  // コマの並び。マス目は2枚見つかったことにして、画像2枚で組み合わせを見る
  // 本体の cellsOf() と名前がぶつからないよう、こちらは作り物のマス目という名前にする
  const 作り物 = n => Array.from({length:n}, (_,i)=> ({x:i/n, y:PHOTO_TOP, w:1/n, h:BAND.h}));
  const A = {naturalWidth:2048, naturalHeight:2048}, B = {naturalWidth:2048, naturalHeight:2048};
  state.items = [{img:A, url:'', name:'A', cells:作り物(2), layout:null},
                 {img:B, url:'', name:'B', cells:作り物(2), layout:null}];
  const is = (slide, img, rect)=> slide.img === img && slide.rect === rect;

  state.mode = 'whole';
  ok(slides().length === 2 && slides().every(s=> s.rect === WHOLE), '全体：1枚につき1コマ');
  invite.checked = true;
  const withInvite = slides();
  ok(withInvite.length === 3 && withInvite[1].img === B && withInvite[2].name === 'Discord',
     'Discord招待：最後の画像の後に招待ページを追加する');
  invite.checked = false;
  state.mode = 'band';
  ok(slides().length === 2 && slides().every(s=> s.rect === BAND), '写真だけ：1枚につき1コマ');

  state.mode = 'cells';
  let s = slides();
  ok(s.length === 4, '写真1枚ずつ：マス目の数だけコマが出る');
  ok(is(s[0], A, state.items[0].cells[0]) && is(s[1], A, state.items[0].cells[1]),
     '写真1枚ずつ：Aのマス目を順に出す');
  ok(s[2].img === B && s[3].img === B, '写真1枚ずつ：3コマ目からB');

  state.mode = 'whole+band';
  s = slides();
  ok(s.length === 4, '全体→写真だけ：1枚につき2コマ');
  ok(is(s[0], A, WHOLE) && is(s[1], A, BAND) && is(s[2], B, WHOLE), '全体→写真だけ：A全体→A写真→B全体の順');

  state.mode = 'whole+cells';
  s = slides();
  ok(s.length === 6, '全体と1枚ずつ：1枚につき 全体＋マス目の数');
  ok(is(s[0], A, WHOLE) && is(s[1], A, state.items[0].cells[0]) && is(s[2], A, state.items[0].cells[1]),
     '全体と1枚ずつ：A全体→A写真1→A写真2の順');
  ok(is(s[3], B, WHOLE), '全体と1枚ずつ：4コマ目からB');

  state.mode = 'whole+cells+whole';
  s = slides();
  ok(s.length === 8, '全体→1枚ずつ→全体：1枚につき 全体＋マス目の数＋全体');
  ok(is(s[0], A, WHOLE) && is(s[3], A, WHOLE) && is(s[4], B, WHOLE),
     '全体→1枚ずつ→全体：A全体→A写真1→A写真2→A全体→B全体の順');

  // マス目が見つからなかった画像は、帯まるごとに読み替えて出す（コマが消えない）
  state.items = [{img:A, url:'', name:'A', cells:[], layout:null}];
  state.mode = 'cells';
  ok(slides().length === 1 && slides()[0].rect === BAND, 'マス目が無いときは帯まるごとで出す');
  state.mode = 'whole+cells';
  s = slides();
  ok(s.length === 2 && s[0].rect === WHOLE && s[1].rect === BAND, 'マス目が無くても全体→写真の2コマは出る');

  // 手で選び直したときは、探した結果を無視してそのレイアウトのマス目を使う
  state.items = [{img:A, url:'', name:'A', cells:[], layout:'4枚 田の並び'}];
  state.mode = 'cells';
  s = slides();
  ok(s.length === 4, '手で選んだとき：枠が見つかっていなくても4コマ出る');
  // 実寸で書くと、index.html の余白を変えて LAYOUT_CELLS を取り直したときに
  // ここだけ古いままになる（実際そうなっていた）。見たいのは並び順なので位置関係で見る
  ok(s[0].rect.x < s[1].rect.x && Math.abs(s[0].rect.y - s[1].rect.y) < 0.01
     && s[0].rect.y < s[2].rect.y,
     '手で選んだとき：1コマ目が左上、2コマ目が右上、3コマ目が下の段');
  state.items[0].cells = layoutCells('1枚');   // 探した結果があっても
  ok(slides().length === 4, '手で選んだほうが、探した結果より優先される');
  state.items[0].layout = null;
  ok(slides().length === 1, '自動に戻すと、探した結果に戻る');

  // 表そのものの形（index.html から取り直したときに崩れていないか）
  for(const [name, rects] of Object.entries(LAYOUT_CELLS)){
    const cells = layoutCells(name);
    ok(cells.length === rects.length && cells.every(r=>
         r.x >= 0 && r.y >= PHOTO_TOP - 0.01 && r.x + r.w <= 1.001 && r.y + r.h <= PHOTO_BOTTOM + 0.01),
       `レイアウトの表：${name} が写真の帯に収まっている`);
  }

  // 見せ方の id は '+' 区切りをそのまま順番として読むので、書けない綴りが無いか見ておく
  for(const m of MODES)
    ok(m.id.split('+').every(p=> ['whole','band','cells'].includes(p)), `見せ方 ${m.id} が読める綴り`);

  // 3コマ・1秒ずつなら0〜3秒が本編、3〜4秒は最後のコマを保持し、4秒で終了する。
  ok(frameAt(0, 1000, 3) === 0 && frameAt(1500, 1000, 3) === 1 && frameAt(2999, 1000, 3) === 2,
     '録画の時間割：1秒ずつ順にコマが進む');
  ok(frameAt(3000, 1000, 3) === 2 && frameAt(3999, 1000, 3) === 2,
     '録画の時間割：最後のコマを1コマ分長く映す');
  ok(frameAt(4000, 1000, 3) === null, '録画の時間割：余白の次で終わる');

  // 切り出す範囲が index.html の metrics()（2048²での実寸）と合っているか
  ok(Math.round(PHOTO_TOP*2048) === 167, '切り出しの上端＝上のバーの下端（167px）');
  ok(Math.round(PHOTO_BOTTOM*2048) === 1559, '切り出しの下端＝ミシン目から切り欠きぶん上（1559px）');
  ok(Math.round(PHOTO_LEFT*2048) === 16 && Math.round(PHOTO_RIGHT*2048) === 2032,
     '切り出しの左右＝紙のカードの端（16px / 2032px）');

  // 16:9に収めた結果がはみ出さず、かつ必ずどちらかの辺に接すること（＝一番大きく置けている）
  for(const [w,h] of [[2048,1429],[2048,2048],[4000,1000],[500,3000]]){
    const k = Math.min(OUT.w/w, OUT.h/h), rw = w*k, rh = h*k;
    ok(rw <= OUT.w+0.01 && rh <= OUT.h+0.01 && (Math.abs(rw-OUT.w) < 0.01 || Math.abs(rh-OUT.h) < 0.01),
       `${w}×${h} が16:9に収まり、片側は端に接する`);
  }

  // 「写真だけ」で切り出す高さが、全体より確実に小さい（＝寄って見える）こと
  ok(PHOTO_BOTTOM - PHOTO_TOP > 0 && PHOTO_BOTTOM - PHOTO_TOP < 1, '切り出す高さが元より小さい');

  // 青い台紙・紙のカード・穴・切り欠きを再現する。省略すると境界色の不具合を取り逃がす。
  // 下の寸法は写真側の metrics() と手動で照合する。
  const 作成画像風 = (rects)=>{
    const c = document.createElement('canvas'); c.width = c.height = 2048;
    const x = c.getContext('2d');
    const F = {x:16, y:167, w:2016, h:1865, r:30}, perfY = 1582, notchR = 23;
    x.fillStyle = '#1a7ff0'; x.fillRect(0,0,2048,2048);                 // 台紙＋上のバー
    x.fillStyle = '#f2ece1';                                            // 角丸のカード
    x.beginPath();
    x.moveTo(F.x+F.r, F.y);
    x.arcTo(F.x+F.w, F.y,      F.x+F.w, F.y+F.h, F.r);
    x.arcTo(F.x+F.w, F.y+F.h,  F.x,     F.y+F.h, F.r);
    x.arcTo(F.x,     F.y+F.h,  F.x,     F.y,     F.r);
    x.arcTo(F.x,     F.y,      F.x+F.w, F.y,     F.r);
    x.closePath(); x.fill();
    rects.forEach((r,i)=>{ x.fillStyle = ['#123','#312','#231','#321'][i]; x.fillRect(...r); });
    x.save();                                                           // ミシン目の穴の列
    x.strokeStyle = '#1a7ff0'; x.lineCap = 'round'; x.lineWidth = 9;
    x.setLineDash([0, 29]); x.lineDashOffset = -29/2;
    x.beginPath(); x.moveTo(F.x, perfY); x.lineTo(F.x+F.w, perfY); x.stroke();
    x.restore();
    x.fillStyle = '#1a7ff0';                                            // 両端の切り欠き
    for(const cx of [F.x, F.x+F.w]){ x.beginPath(); x.arc(cx, perfY, notchR, 0, Math.PI*2); x.fill(); }
    return c;
  };

  // LAYOUT_CELLSで描いた画像から同じマス目を検出できるか確かめる。
  // 写真側のmetrics()は呼ばないため、表と写真側の一致は別途照合が必要。
  for(const [name, rects] of Object.entries(LAYOUT_CELLS)){
    const c = 作成画像風(rects);
    const found = findCells(c);
    ok(found.length === rects.length, `マス目探し：${name} で${rects.length}枚見つかる（${found.length}枚）`);
    // 番号どおりの並び（上の段から、段の中は左から）で、位置も元のマス目と合っていること
    const ズレ = found.map((f,i)=> Math.max(Math.abs(f.x*2048 - rects[i][0]), Math.abs(f.y*2048 - rects[i][1]),
                                            Math.abs(f.w*2048 - rects[i][2]), Math.abs(f.h*2048 - rects[i][3])));
    ok(found.length === rects.length && Math.max(...ズレ) <= 3,
       `マス目探し：${name} の位置と並びが合う（最大ズレ ${Math.max(...ズレ).toFixed(1)}px）`);
  }
  // 画像作成ツールで作っていない写真（隙間の無い1枚絵）でも、帯まるごとの1枚として返ること
  const plain = document.createElement('canvas'); plain.width = plain.height = 2048;
  const px = plain.getContext('2d'); px.fillStyle = '#246'; px.fillRect(0,0,2048,2048);
  ok(findCells(plain).length <= 1, 'マス目探し：ただの写真では分割しない');

  // 苦手な絵でも、変な位置で割らずに「見つからない」側へ倒れること。
  // 紙と同じ色で埋まった写真と、隙間そっくりの細い紙色の縞を入れた写真の2つで見る。
  // 検出が苦手な色・縞の試料。範囲は固定値なので、配置変更時は写真側とも照合する。
  for(const [name, draw] of [
    ['紙と同じ色の写真', x=>{ x.fillStyle = '#f2ece1'; x.fillRect(36,187,1976,1366); }],
    ['隙間そっくりの縞', x=>{ x.fillStyle = '#333'; x.fillRect(36,187,1976,1366);
        x.fillStyle = '#f2ece1'; for(let y=187; y<1553; y+=40) x.fillRect(36,y,1976,6); }],
  ]){
    const c = 作成画像風([]);
    draw(c.getContext('2d'));
    const n = findCells(c).length;
    ok(n === 0 || n === 1, `マス目探し：${name} でも変な位置で割らない（${n}枚）`);
  }

  // -- 並び順のコード --------------------------------------------------
  // 独立したv1形式の試料を描き、破損・縮小・再圧縮への読み取りを確かめる。
  let コード付き;
  {
    // 寸法は index.html の metrics() が出す値。変えたら両方を直すこと
    ok(Math.round(CODE.x*2048) === 1886 && Math.round(CODE.y*2048) === 1628,
       `コード：置き場所（${Math.round(CODE.x*2048)}, ${Math.round(CODE.y*2048)}）`);
    ok(Math.round(CODE.colW*2048) === 16 && Math.round(CODE.step*2048) === 8,
       'コード：列の幅16px・送り8px');
    ok(Math.round((CODE.x + CODE.colW*CODE.cols)*2048) === 1982,
       'コード：右端が写真の右端（1982）に揃う');
    ok(CODE_DATA*2 === 68, `コード：1組は68ビット（${CODE_DATA*2}）`);
    ok(CODE_START.length === CODE_STOP.length
       && CODE_STOP.toReversed().some((v, k) => v !== CODE_START[k]),
       'コード：上下の印が鏡でない（列が180°回転対称でない）');
    ok(CODE_START[0] === 1 && CODE_STOP[CODE_STOP.length-1] === 1,
       'コード：外側の端がインクで締まっている');

    // 既存v1形式を独立に生成する検証用実装。共通codecの変更が過去の形式を読めなくしないか確認する。
    const 書く = (sec, who, i, lay)=>{
      const d = [], put = (v, n)=>{ for(let k = n-1; k >= 0; k--) d.push((v >>> k) & 1); };
      put(1, 3); put(sec, 30); put(who, 8); put(i - 1, 2); put(lay, 2);
      put(crc16(d), 16);
      while(d.length < CODE_DATA*2) d.push(0);
      return d;
    };
    コード付き = (sec, who, i, lay)=>{
      const c = 作成画像風([]);
      const x = c.getContext('2d');
      x.fillStyle = '#221f28';                       // Δ195 のときの色
      const bits = 書く(sec, who, i, lay);
      for(let cx = 0; cx < CODE.cols; cx++){
        const half = (cx % 2) ? bits.slice(CODE_DATA) : bits.slice(0, CODE_DATA);
        const col = [...CODE_START, ...half.map((v, k)=> v ^ codeWhiten(cx, k)), ...CODE_STOP];
        for(let cy = 0; cy < CODE.rows; cy++) if(col[cy])
          x.fillRect(CODE.x*2048 + cx*CODE.colW*2048, CODE.y*2048 + cy*CODE.step*2048,
                     CODE.colW*2048, CODE.step*2048);
      }
      return c;
    };
    const SEC = 12345678, WHO = 0xA5;
    for(let i = 1; i <= 4; i++){
      const got = readCode(コード付き(SEC, WHO, i, i - 1));
      ok(got && got.i === i && got.lay === i - 1 && got.sec === SEC && got.who === WHO,
         `コード：${i}枚目を原寸で読める`);
    }
    // 中身を1ビット変えたら、CRCが弾くこと（黙って違う順に並べないため）
    {
      const c = コード付き(SEC, WHO, 2, 3);
      const x = c.getContext('2d');
      x.fillStyle = '#f2ece1';                       // データの1マスを紙色で潰す
      x.fillRect(CODE.x*2048, CODE.y*2048 + CODE_START.length*CODE.step*2048,
                 CODE.colW*2048, CODE.step*2048);
      const got = readCode(c);
      ok(!got || (got.i === 2 && got.lay === 3),
         'コード：1マス壊しても、誤った中身は返さない');
    }
    ok(readCode(作成画像風([])) === null, 'コード：無い絵から拾わない');

    // 名前を戻す。日時はこの端末の地域で出すので、期待する時刻も地域の時刻で作る
    {
      const sec = (new Date(2026, 8, 14, 12, 34, 56) - CODE.epoch)/1000;
      const one = {code:{sec, who:1, i:1}}, two = {code:{sec, who:1, i:2}}, other = {code:{sec, who:2, i:1}};
      ok(codeName(one, [one, other]) === 'PostedImage_20260914123456.jpg', '名前：1枚だけの組は番号を付けない');
      ok(codeName(one, [one, two]) === 'PostedImage_20260914123456_1.jpg'
         && codeName(two, [one, two]) === 'PostedImage_20260914123456_2.jpg', '名前：2枚以上の組は番号を付ける');
      ok(codeName(two, [two]) === 'PostedImage_20260914123456_2.jpg', '名前：2枚目だけ入れても番号を付ける');
    }
  }

  invite.checked = inviteChecked;
  Object.assign(state, saved);
  render();

  // 縮小＋再圧縮された画像。Xのタイムラインから保存し直すとこうなる。
  // 隙間が紙の色でなくなるので、緩い見方が効いているかはここでしか分からない。
  // 画像の読み込みを待つので、この検証だけ非同期で最後に出る。
  (async ()=>{
    const c = 作成画像風([]);          // 台紙・カード・ミシン目まで実物と同じ絵で
    const x = c.getContext('2d');
    // 写真は粒を混ぜておく。のっぺりした面だと、実物より隙間が見つけやすくなってしまう。
    // 粒は種を固定した乱数で置く（Math.random だと結果が毎回変わって、通ったり落ちたりする）。
    // 描く前にマス目で切り抜く。はみ出すと粒が隙間を塗ってしまい、これも結果が揺れる原因になる
    let seed = 20260827;
    const rnd = ()=>{ seed = (seed*1103515245 + 12345) & 0x7fffffff; return seed/0x7fffffff; };
    LAYOUT_CELLS['4枚 田の並び'].forEach((r, i)=>{
      x.save();
      x.beginPath(); x.rect(...r); x.clip();
      x.fillStyle = ['#2d4a6b','#6b3d2a','#2f5a3a','#5a2f4a'][i];
      x.fillRect(...r);
      x.fillStyle = ['#4a6b8c','#8c5a44','#4a7a55','#7a4a6b'][i];
      for(let k=0; k<400; k++)
        x.fillRect(r[0] + rnd()*r[2], r[1] + rnd()*r[3], 12, 12);
      x.restore();
    });
    const load = src => new Promise(r=>{ const i = new Image(); i.onload = ()=> r(i); i.src = src; });
    const orig = await load(c.toDataURL('image/jpeg', 0.92));

    // 原寸のまま（JPEGを通しただけ）の位置。上の絵は canvas のままなので、青と紙の境目が
    // きっちり分かれている。実物は JPEG で滲み、カードの端の列が紙の色でなくなるため、
    // そこから外周削りを始めると1歩も進めず、写真の外の余白（50px）が付いたまま返っていた。
    // 滲みは JPEG を通さないと出ないので、この検証はここでしかできない
    const 期待 = LAYOUT_CELLS['4枚 田の並び'], 原寸 = findCells(orig);
    const 原寸ズレ = 原寸.length !== 期待.length ? Infinity
      : Math.max(...原寸.map((f, i)=> Math.max(Math.abs(f.x*2048 - 期待[i][0]), Math.abs(f.y*2048 - 期待[i][1]),
                                              Math.abs(f.w*2048 - 期待[i][2]), Math.abs(f.h*2048 - 期待[i][3]))));
    ok(原寸ズレ <= 4, `JPEGを通した画像：写真の外の余白が残らない（最大ズレ ${原寸ズレ.toFixed(1)}px）`);
    for(const [size, 最低] of [[1280, 4], [1024, 4], [800, 4], [512, 0]]){
      const s = document.createElement('canvas'); s.width = s.height = size;
      s.getContext('2d').drawImage(orig, 0, 0, size, size);
      const n = findCells(await load(s.toDataURL('image/jpeg', 0.85))).length;
      // 小さいほど隙間は潰れる。見つからなくなるのは構わないが、割れすぎるのは駄目
      ok(n >= 最低 && n <= MAX_PHOTOS,
         `縮小した画像：${size}px で ${最低 ? 最低+'枚見つかる' : '割れすぎない'}（${n}枚）`);
    }

    // 並び順のコードも、縮小＋再圧縮を通して読めること。ここが本番の経路そのもの
    // （Xに上げた画像を保存し直すと、長辺1200px前後まで縮んで再圧縮される）
    for(const size of [2048, 1200, 680, 512]){
      let 通った = 0;
      for(let i = 1; i <= 4; i++){
        const src = コード付き(12345678, 0xA5, i, 3);
        const s = document.createElement('canvas'); s.width = s.height = size;
        const g = s.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(src, 0, 0, size, size);
        const got = readCode(await load(s.toDataURL('image/jpeg', size >= 1200 ? 0.85 : 0.7)));
        if(got && got.i === i && got.lay === 3 && got.sec === 12345678 && got.who === 0xA5) 通った++;
      }
      ok(通った === 4, `コード：${size}px に縮めても4枚とも読める（${通った}/4）`);
    }
  })();
}
