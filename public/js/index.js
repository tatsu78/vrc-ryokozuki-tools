// 集会のハッシュタグ。上のバーの右端に入る。空文字にすると出ない。
const BRAND = '#VRC旅行好き写真';

// 台紙（青）のふちと、紙のカードの形。2048px 出力を基準にした実寸で、
// 出力サイズを変えても metrics() が k を掛けて比率を保つ。
// 見比べて決めたいときは ?lab を付けて開くとスライダーが出る（出力には何も影響しない）
const FRAME = {
  top: 0,       // バーの下から紙の上端まで。0＝帯と紙が直に接する
  side: 16,     // 左右
  bottom: 16,   // 紙の下端から画像の下端まで
  // 写真とメモの余白。写真の下（photoBottom）とメモの上（textTop）に挟まれた位置に
  // ミシン目が来る。両者を同じ値にするとミシン目が空きの真ん中を通る。
  // メモは左詰めで右端は字数で決まるので、左だけ持つ（photoSide と揃えると写真と左端が揃う）
  photoTop: 10, photoSide: 50, photoBottom: 18,
  textTop: 42,  textLeft: 54,  textRight: 0, textBottom: 33,
  // 上のバーの字（アイコンの左端とハッシュタグの右端）の左右。写真とは別に持つ。
  // 写真に揃える（＝photoSide と同じ）と、バーの青が紙のふちの何倍も空いて帯だけ浮く。
  // 押印の右余白（stampPad）と同じにすると、右上のハッシュタグと右下の押印で縦線が通る
  barSide: 20,
  // 押印はメモとは独立に、紙の右下からの距離で決める。
  // 左は「メモの右端＋textRight」までで、そこから右下いっぱいに広がる
  stampPad: 20,
  // 押印の右の余白だけは下と分けて持つ。右端に並び順のコードを敷くぶん、押印を左へ寄せる。
  // 下（stampPad）と共通にすると gapY まで縮んで押印そのものが小さくなるので、分けてある。
  // stampR は min(gapX, gapY) で決まるので、gapX が gapY（430）を下回らない範囲——
  // つまり frameSide+stampRight <= 138（押印の右端 >= 1910）なら大きさは変わらない
  stampRight: 98,
  // 上のバーの字（名前・ID・ハッシュタグ・アイコン）の上下位置だけをずらす。
  // 0 がバーの高さの中央で、正が下・負が上。これは見た目の位置だけの値で、
  // バーの高さにも紙のカードにも写真にも一切効かない
  barTextY: 0,
  radius: 30,   // カードの角丸
  notch: 23,    // ミシン目の両端を丸く抜く切り欠きの半径
                // 余白では頭打ちにしない。上下の空きより大きいと写真やメモに掛かる（?lab が知らせる）
};

// 出力の色（プレビューのCSS変数と同じ値にしてある）
const C = { paper:'#f2ece1', paperDim:'#e2dac9', ink:'#15131c', blue:'#1a7ff0', onBlue:'#ffffff',
            // 「全体を見せる」で写真がマス目を埋めきらないときに、余った部分を塗る色
            matte:'#000000' };

// 出力サイズ。2の累乗なのでVRChatのテクスチャ圧縮に素直に乗り、
// Xの上限4096px以内なので原寸が保持される。
const OUTPUT = { w:2048, h:2048 };

// -- 並び順のコード --------------------------------------------------------
// Xに投稿するとファイル名もEXIFも消えるので、何枚目かは絵そのものに描くしかない。
// 半券の右端に縦向きのPDF417風のコードを敷く。video.html が同じ決まりで読むので、
// 片方だけ変えると読めなくなる（?selftest=1 が両方を突き合わせる）。
//
// 2列で1組。1列34マスなので1組68ビット。右の4列は押印が絶対に届かないので、
// そこに1組ぶんが必ず残る。左の2列は押印が乗ってよい2組目で、読めたら儲けもの。
const CODE = {
  colW: 16, step: 8, cols: 6, rows: 46,   // 2048px 出力での実寸
  // 紙との明るさの差。0 で見えず、216（＝紙とインクの輝度差）でメモと同じインク色になる
  delta: 195,
  // スタート／ストップの印。本物のPDF417は 8-1-1-1-1-1-1-3 と 7-1-1-3-1-1-1-2-1 で
  // 合わせて35マスあるが、それでは中身が1ビットしか残らない。「太いバーのあとに細い交互」
  // という形だけ残して6マスずつに詰めてある。読み取りにマーカーの長さは効かない
  // （読む側は位置を知っているので、仕事は明暗の基準づくりと有無の確認だけ）。
  // ストップはスタートの鏡にしない。鏡にすると列全体が180°回転対称になって、上下の
  // 区別がつかなくなる——本物が 8… と 7… で非対称なのは、そこが向きを決めているから。
  // 太さの選び方は読み取りには効かない（5通りの形を32枚×22段階の縮小で試して、
  // 差が出たのは下の「読めない幅」の中だけだった）。なので本物のストップの作り
  // ——いちばん太いバーを中身の側に置き、外側の端は細いバーで締める——に一番近い形を採った。
  // 注意：496〜512pxと568px以上は全部読めるが、520〜560pxはどの形でも読めない。
  // 鏡だったころからそうで、この形のせいではない（読む側の標本位置の問題）。
  // Xが配るのは1200pxと2048pxなので実害は無いが、読む側を直すときの手掛かりとして残す
  start: [3,1,1,1],
  stop: [2,1,1,1,1],
  epoch: Date.UTC(2026, 0, 1),            // 日時はここからの経過秒（30ビットで34年ぶん）
};
// 太さの列（バー・空き・バー…）をマスの列に開く
const runsToBits = a => a.flatMap((n, k) => Array(n).fill(k % 2 ? 0 : 1));
const CODE_START = runsToBits(CODE.start);
const CODE_STOP = runsToBits(CODE.stop);
const CODE_DATA = CODE.rows - CODE_START.length - CODE_STOP.length;   // 1列ぶんのマス

// 列ごとに中身を撹拌する。同じ組を6列くり返しても横縞にならず、2次元コードらしい模様になる。
// 読む側は列番号から戻せるので、撹拌のために余分なビットは要らない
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
// 名前とIDを8ビットに畳む。同じ秒に別の人が作ったときに群を分けるためだけの値
function codeWho(who){
  let h = 2166136261 >>> 0;
  for(const ch of (who.name + '\u0000' + who.xid)){
    h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0;
  }
  return (h ^ (h >>> 8) ^ (h >>> 16) ^ (h >>> 24)) & 0xff;
}
// 版3 ＋ 日時30 ＋ 人8 ＋ 何枚目か2 ＋ レイアウト2 ＋ CRC16 ＝ 61ビット（残り7は予備）。
// 総数は持たない。4枚作って3枚だけ投稿するのは普通の使い方で、足りないと言っても誤警告に
// なるだけだから。順番が 1・3・4 と飛んでも、その順に並べれば正しい
function codePayload(sec, who8, i, lay){
  const d = [], put = (v, n) => { for(let k = n-1; k >= 0; k--) d.push((v >>> k) & 1); };
  put(1, 3); put(sec, 30); put(who8, 8); put(i - 1, 2); put(lay, 2);
  put(crc16(d), 16);
  while(d.length < CODE_DATA*2) d.push(0);
  return d;
}
// 紙とインクを線形に混ぜる。delta がそのまま紙との輝度差になる
const CODE_DMAX = 215.9;
function codeColor(delta){
  const rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16));
  const paper = rgb(C.paper), ink = rgb(C.ink);
  const t = Math.max(0, Math.min(1, delta/CODE_DMAX));
  return 'rgb(' + paper.map((v, i) => Math.round(v + (ink[i] - v)*t)).join(',') + ')';
}
// 組の先頭で1回だけ取る。shot ごとに取ると4枚作るあいだに秒をまたいで、
// 同じ組なのに違う群になってしまう（composeAll が入れ直す）
let codeSec = 0;
const codeNow = () => Math.floor((Date.now() - CODE.epoch)/1000) & 0x3FFFFFFF;
codeSec = codeNow();

// 本文の確保量。全角30文字×5行ぶんの枠を常に空けておく。
// 文字が短くても空けたままにするので、参加者ごとに写真の大きさが変わらず、
// ワールドに並べて展示したときに位置が揃う。
// ただし総量は枠いっぱい（30×5＝150）ではなく125で止める。この本文をそのまま共有の文にも
// 渡すため。Xは全角1文字を2として280まで数えるので、125×2＝250に改行5とハッシュタグ16を
// 足しても271で収まる。1行を長くしたぶんは行の使い方が自由になるだけで、総量は変わらない。
const TEXT_COLS = 30, TEXT_LINES = 5;
const TEXT_CAPACITY = 125;   // 全角換算の総量
// メモの字送り（2048px 出力での実寸）。余白をどう動かしても字の大きさは変えない。
// 30文字ぶんの幅 47×30＝1410 が確保する矩形の幅になる
const TEXT_PX = 47;

// レイアウトのプリセット。枚数と並びをまとめて選ぶ（Xの画像投稿の並びに合わせている）。
// cols は「左から順に並ぶ列」で、各列は上から積むマス目の縦横比（幅÷高さ）のリスト。
// 比はレイアウト側で固定する（写真の向きでは変わらない）。列の高さは全列で揃う。
// order は写真の番号 → マス目の並び順。省略すると定義順のまま。
const LAYOUTS = [
  {id:'p1', count:1, cols:[[3/2]]},
  {id:'p2', count:2, cols:[[2/3],[2/3]]},
  {id:'p3', count:3, cols:[[2/3],[3/2, 3/2]]},
  {id:'p4', count:4, cols:[[3/2, 3/2],[3/2, 3/2]], order:[0,2,1,3]}, // 番号は左上→右上→左下→右下
];

// マス目のあいだの溝。横（列と列）と縦（段と段）で別に持つ（2048px 出力での実寸）。
// 列と列のあいだを、段と段のあいだより狭くする。どちらも5pxで同じだったときは、
// 4枚のときに縦の隙間のほうが広く見えていたが、そちらを広い側として通す。
//
// 狭いほうは5pxより細くしない。video.html の「写真1枚ずつ」は隙間の筋を探して
// 分けているので、細い筋は縮小された画像で先に潰れる。実際に4pxまで詰めると、
// 800pxに縮めた4枚が3枚に割れた（video.html?selftest=1）。
// 広いほうは逆に、太くしすぎると video.html の MAX_GUTTER（2048²で8px）に掛かって
// 「筋」とみなされなくなるので、その手前で止める
const GUTTER = {x:5, y:7};

// 写真の入れ方。マス目の比はレイアウトで決まっているので、切るか余白を出すかの2択。
// 写真1枚ごとに持つ（横長の3枚は切り抜き、縦に長い1枚だけ全体を見せる、ができる）
const MODES = { cover:'切り抜く', contain:'全体を見せる' };
const DEFAULT_MODE = 'cover';
const otherMode = mode => mode === 'cover' ? 'contain' : 'cover';

const state = {
  layout: 'p4',
  images: [null,null,null,null],
  // 切り抜き位置。0.5,0.5 が中央（CSS の object-position と同じ意味）
  focal: [{x:0.5,y:0.5},{x:0.5,y:0.5},{x:0.5,y:0.5},{x:0.5,y:0.5}],
  // 拡大率。1 はマス目に収まる最大の範囲を切り出す状態で、上げるほど狭く切って寄る
  zoom: [1,1,1,1],
  // 写真の入れ方。マス目ごとに持ち、写真と一緒に動く（下の removeImage）
  modes: Array(4).fill(DEFAULT_MODE),
  avatar: null,
};

// トリミングボタンのアイコン（トンボ状の切り取り記号）
const CROP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 15h2V7c0-1.1-.9-2-2-2H9v2h8v8zM7 17V1H5v4H1v2h4v10c0 1.1.9 2 2 2h10v4h2v-4h4v-2H7z"/></svg>';

// 写真の入れ方のボタンの絵。四隅の矢印で、押すと写真がどちらへ動くかを描く。
//   外向き … 広げてマス目を埋める（＝切り抜く。はみ出たぶんが切れる）
//   内向き … 縮めてマス目に収める（＝全体を見せる。余りが黒帯になる）
// 描くのは「いまの入れ方」ではなく「押すと起きること」で、キーはその行き先。
// 同じセルの ✕（削除）もトリミングも押すと起きることを描いているうえ、矢印は
// とりわけ「これから動く向き」と読まれる。いまどちらなのかは、ボタンの絵ではなく
// セルの写真そのもの（切れているか、黒帯が出ているか）が示す
// 4本とも同じ形（矢羽根は H・V の折れ線）で、向きだけが違う
const FIT_PATH = {
  cover:   'M10 10L2.5 2.5M7 2.5H2.5V7M14 10L21.5 2.5M17 2.5H21.5V7'
         + 'M10 14L2.5 21.5M7 21.5H2.5V17M14 14L21.5 21.5M17 21.5H21.5V17',
  contain: 'M2.5 2.5L9.5 9.5M5 9.5H9.5V5M21.5 2.5L14.5 9.5M19 9.5H14.5V5'
         + 'M2.5 21.5L9.5 14.5M5 14.5H9.5V19M21.5 21.5L14.5 14.5M19 14.5H14.5V19',
};
const fitIcon = d => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"'
  + ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const FIT_ICON = { cover: fitIcon(FIT_PATH.cover), contain: fitIcon(FIT_PATH.contain) };

const grid = document.getElementById('grid');
const fileInput = document.getElementById('fileInput');
const captionInput = document.getElementById('caption');
const nameInput = document.getElementById('nameInput');
const xidInput = document.getElementById('xidInput');
const createError = document.getElementById('createError');
const xidError = document.getElementById('xidError');
// 押印に入れる集会名と、下の弧に入れる礼
const STAMP_TEXT = 'VRC旅行好き集会';
const STAMP_EN = 'THANKS FOR SHARING!';
// 第100回（2026/10/13）の記念押印。押した時刻がこれより前なら金の「100th」版になり、
// 過ぎたらいつもの青に戻る。日本時間で決めるので、端末のタイムゾーンには左右されない。
// 案の見比べは dev/stamp-100th.html（採用は「0a 同じ大きさ」）
const ANNIV_UNTIL = Date.parse('2026-10-13T22:00:00+09:00');
// 金。紙とのコントラスト比 2.8（青は 3.3）。これより明るい金・黄は紙に溶ける
const STAMP_GOLD = '#b8860b';

// 押印の中身の振り分け。A は地球を大きく日付を控えめに、B は地球を上に逃がして
// 日付を最大にした状態で、STAMP_BALANCE がそのあいだの位置（0 で A、1 で B）。
// 上げるほど日付が大きくなるが、中身の塊ごと上に寄るので下の余白が増える。
// 上下の余白が釣り合うのは 0.20、日付を立たせつつ収まるのが 0.33 あたり。
// 見比べたいときは dev/stamp-lab.html を開く
const STAMP_A = {gy:-0.11, gr:0.25,  dy:0.44, dw:1.25, en:0.092};
const STAMP_B = {gy:-0.32, gr:0.175, dy:0.16, dw:1.50, en:0.097};
const STAMP_BALANCE = 0.33;
// 日付は作った日を自動で入れる。sv-SE は YYYY-MM-DD 形式
let TODAY;

// 種から作る乱数（mulberry32）。連番の種でも先頭から散る作りにしてある。
// 素朴な LCG だと seed*1103515245 が 2^53 を超えて精度が落ち、1分違いの種で
// ほとんど同じ値が並ぶ（＝角度も位置もほぼ動かない）
const prng = a=>()=>{
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a>>>15, 1 | a);
  t = t + Math.imul(t ^ t>>>7, 61 | t) ^ t;
  return ((t ^ t>>>14) >>> 0) / 4294967296;
};

// 押印の振れ。実際の押印は毎回わずかに違うので、角度と位置と掠れを振る。
// 種は押した時刻のミリ秒。連打しても別の絵になる。描画のたびに時計や乱数を引くと
// プレビューと出力が食い違うので、引くのはここだけにして、metrics も描画も
// 入れた値を読むだけにする
let stamp;
function rollStamp(seed = Date.now()){
  TODAY = new Date().toLocaleDateString('sv-SE').replace(/-/g, '.');
  const rnd = prng(seed);
  // dx・dy は空きに対する割合。実際に何px動かせるかは metrics が決める
  // gold は押した時刻で決める（種は selftest が差し替えるので、種からは決めない）
  // gold は押した時刻で決める（selftest は種を差し替えるので、種からは決めない）
  stamp = {seed, deg: -18 + rnd()*21, dx: rnd(), dy: rnd(), gold: Date.now() < ANNIV_UNTIL};
}
rollStamp();
// アイコン未選択のときにバーへ置く人型。枠の大きさは選択済みのときと同じ
const AVATAR_BLANK = '<svg viewBox="0 0 24 24" aria-hidden="true">'
  + '<circle cx="12" cy="12" r="12" fill="rgba(255,255,255,0.22)"/>'
  + '<g fill="rgba(255,255,255,0.6)"><circle cx="12" cy="9.8" r="3.6"/>'
  + '<path d="M6.48 19.44a5.52 5.52 0 0 1 11.04 0z"/></g></svg>';
const avatarInput = document.getElementById('avatarInput');
const avatarBtn = document.getElementById('avatarBtn');
const forgetBtn = document.getElementById('forgetBtn');
const createBtn = document.getElementById('createBtn');
const layoutRow = document.getElementById('layoutRow');
const sheetRow = document.getElementById('sheetRow');
const shotNav = document.getElementById('shotNav');
const shotPrev = document.getElementById('shotPrev');
const shotNext = document.getElementById('shotNext');
const shotAt = document.getElementById('shotAt');
const shotNote = document.getElementById('shotNote');
const counter = document.getElementById('counter');
const hint = document.querySelector('.hint');
let activeSlot = null;

// メモ欄は画像と同じ位置で折り返るように、1行を全角 TEXT_COLS 文字ぶんにする。
// 和文は1文字＝1em。余白・枠線・スクロールバーは文字の外なので、実測して足す。
// 画面が狭くて幅が足りないときは字を小さくして、折り返し位置だけは画像と合わせる。
function fitCaptionWidth(){
  // いったん素の幅に戻してから測る。前回入れた値のまま測ると、スクロールバーの有無を
  // 取り違えて折り返し位置がずれる。
  captionInput.style.fontSize = captionInput.style.maxWidth = '';
  const cs = getComputedStyle(captionInput);
  const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const frame = captionInput.offsetWidth - captionInput.clientWidth + pad;  // 枠線＋スクロールバー＋余白
  const size = Math.min(parseFloat(cs.fontSize), (captionInput.clientWidth - pad)/TEXT_COLS);
  captionInput.style.fontSize = size + 'px';
  captionInput.style.maxWidth = counter.style.maxWidth = TEXT_COLS*size + frame + 'px';
}
fitCaptionWidth();
addEventListener('resize', fitCaptionWidth);

// 文字幅を測るためだけの canvas。compose 側は width 代入で状態が飛ぶので分けてある。
const mctx = document.createElement('canvas').getContext('2d');
const FONT = (weight, size)=> `${weight} ${size}px "Zen Kaku Gothic New", sans-serif`;
const MONO = (size)=> `700 ${size}px "Space Grotesk", sans-serif`;

const layoutOf = ()=> LAYOUTS.find(l=>l.id === state.layout);
const countOf = ()=> layoutOf().count;

// -- 文字 ------------------------------------------------------------------

// 全角判定。全角なら2、半角なら1として数える。
const WIDE = /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꀀ-꓏가-힣豈-﫿︐-︙︰-﹯＀-｠￠-￦]|[\u{1F300}-\u{1FAFF}]/u;
const charUnits = ch => WIDE.test(ch) ? 2 : 1;
const textUnits = s => [...s].reduce((n,ch)=> n + charUnits(ch), 0);

// 全角換算の総量で切る。枠は30文字×5行ぶんあるので、折り返しに任せると総量を超えられる。
const clampUnits = (s, maxUnits)=>{
  let n = 0, out = '';
  for(const ch of s){ n += charUnits(ch); if(n > maxUnits) break; out += ch; }
  return out;
};

// 行頭に置けない字（、。」など）と、行末に置けない字（「（など）。メモ欄の折り返しと
// 画像の折り返しを一致させたいので、並びは決め打ちではなく Chrome の line-break:auto を
// 実測して写した。小書き仮名（っゃ）と長音（ー）はブラウザが行頭を許すので入れていない
const NO_START = '、。，．・：；！？‼⁉”’」』）］｝〉》】〕｠〟ゝゞ々‐〜%‰℃°,.:;!?)]}»';
const NO_END   = '「『（［｛〈《【〔〖“‘￥＄$([{«';
// 半角の英数字は語の途中で割らない（ブラウザと同じ。2025 が 20 と 25 に分かれない）。
// 1行に入りきらない長い語だけは、ブラウザと同じく途中で割る
const WORDCH = /[0-9A-Za-z]/;

// 文字数で折り返す。日本語は単語境界が無いので1文字ずつ積み、位置は上の禁則だけで直す。
// 半角は幅が一定でないので（W と i では倍以上違う）実測幅でも頭打ちにして、
// 文字数だけ合っていて紙からはみ出す、という事故を防ぐ。
function wrapText(text, maxUnits, maxLines, font, maxW){
  mctx.font = font;
  const lines = [];
  for(const para of text.split('\n')){
    const cs = [...para];
    let start = 0;
    for(;;){
      // まずは入るところまで積む
      let end = start, units = 0, line = '';
      while(end < cs.length){
        const ch = cs[end], u = charUnits(ch);
        if(end > start && (units + u > maxUnits || mctx.measureText(line + ch).width > maxW)) break;
        line += ch; units += u; end++;
      }
      if(end >= cs.length){ lines.push(line); break; }
      // 語の途中で切れるなら語の頭まで戻す。戻すと空行になる（＝1行より長い語）ときは戻さない
      let cut = end;
      if(WORDCH.test(cs[cut]) && WORDCH.test(cs[cut-1])){
        let b = cut;
        while(b > start && WORDCH.test(cs[b-1])) b--;
        if(b > start) cut = b;
      }
      // 行頭に置けない字が来る／行末に置けない字で終わるなら、1字ずつ次の行に下ろす
      while(cut > start + 1 && (NO_START.includes(cs[cut]) || NO_END.includes(cs[cut-1]))) cut--;
      lines.push(cs.slice(start, cut).join(''));
      if(lines.length >= maxLines) return lines;
      start = cut;
    }
    if(lines.length >= maxLines) return lines;
  }
  while(lines.length && !lines[lines.length-1]) lines.pop();
  return lines;
}

// 名前とIDがハッシュタグにぶつかるときは、削らずに字を小さくして収める。
// 下限は置かないので、長いほどどこまでも小さくなる。
function fitBarFont(who, barFont, W, outer, avatarD){
  const gap = Math.round(barFont*0.45);
  let hashW = 0;
  if(BRAND){
    mctx.font = FONT(900, barFont);
    hashW = trackedWidth(mctx, BRAND, barFont*0.12);
  }
  // drawTopBar と同じ割り当て。バー1文字分はハッシュタグとの間の余白として空けておく
  const avail = (W - outer - hashW - barFont) - (outer + avatarD + gap);
  let need = 0;
  if(who.name){ mctx.font = FONT(700, barFont); need += mctx.measureText(who.name).width; }
  if(who.xid){ mctx.font = FONT(400, barFont); need += mctx.measureText('@' + who.xid).width; }
  // 名前とIDの間の隙間は字と一緒に縮めないので、先に取り分けておく
  const room = avail - (who.name && who.xid ? gap : 0);
  if(need <= room) return barFont;
  return Math.max(1, Math.floor(barFont*room/need));
}

// 小さくしても収まらない名前は末尾を省略する（IDとハッシュタグは削らない）
function fitName(name, font, maxW){
  if(!name) return '';
  mctx.font = font;
  if(mctx.measureText(name).width <= maxW) return name;
  let s = name;
  while(s.length > 1 && mctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}


// -- 寸法計算 --------------------------------------------------------------
// プレビュー・出力・レイアウト選択アイコンが、すべてこの計算を通る。

// レイアウトのマス目を、与えられた枠に収まる最大サイズで組む。溝は横 gx・縦 gy で別。
// 1つの列は同じ幅 Wc で、比 a のマス目の高さは Wc/a。列の高さ H が決まれば
//   Wc * Σ(1/a) + 縦の溝 = H  →  Wc = (H - 縦の溝) / Σ(1/a)
// なので列幅は H の一次式になり、塊の幅も H の一次式 W = A*H + B になる。
// あとは幅と高さのどちらが先に頭打ちになるかを見て H を決めるだけ。
function blockGeometry(L, areaW, areaH, gx, gy){
  const ks = L.cols.map(col => 1 / col.reduce((s,a)=> s + 1/a, 0));
  const A = ks.reduce((s,k)=> s + k, 0);
  const B = gx*(L.cols.length-1) - gy*L.cols.reduce((s,col,i)=> s + ks[i]*(col.length-1), 0);
  const H = Math.max(0, Math.min(areaH, (areaW - B)/A));
  const W = A*H + B;

  let rects = [], x = 0;
  L.cols.forEach((col, ci)=>{
    const Wc = (H - gy*(col.length-1)) * ks[ci];
    let y = 0;
    col.forEach(a=>{
      const h = Wc/a;
      rects.push({x, y, w:Wc, h});
      y += h + gy;
    });
    x += Wc + gx;
  });
  if(L.order) rects = L.order.map(j => rects[j]);
  return {W, H, rects};
}

function metrics(){
  const {w:W, h:H} = OUTPUT;
  const L = layoutOf();
  // 写真の入れ方はマス目ごと。寸法には効かない（マス目の比はレイアウトで決まる）ので、
  // ここでは写して渡すだけ。描く側（プレビュー・compose）が i 番目を読む
  const fits = state.modes.slice();

  // 以下の px 値は 2048px 出力を基準にした実寸。出力サイズを変えても
  // 見た目の比率が保たれるよう k を掛けている。
  const unit = (W + H) / 2;
  const k = unit/2048;
  // 台紙（青）の上に紙のカードを載せる作りなので、紙の端から中身までの距離は
  // 「台紙のふち FRAME」＋「カードの内側の余白 pad」の2段になる。
  // ふちを広げるほど券らしくなるが、そのぶん写真と字が小さくなる
  // （左右は1px 広げると中身の幅が2px 減る）。値は FRAME で決める（?lab でスライダー調整）
  const frameTop = Math.round(FRAME.top*k);
  const frameSide = Math.round(FRAME.side*k);
  const frameBottom = Math.round(FRAME.bottom*k);
  // カードの内側の余白は写真とメモで別々に持つ。両方を同じ値にすれば左端が揃う。
  // 写真とメモの余白は上・左右・下を別々に持つ。写真の下とメモの上のあいだにミシン目が来る
  const photoTop = Math.round(FRAME.photoTop*k);
  const photoSide = Math.round(FRAME.photoSide*k);
  const photoBottom = Math.round(FRAME.photoBottom*k);
  const textTop = Math.round(FRAME.textTop*k);
  const textLeft = Math.round(FRAME.textLeft*k);
  const textRight = Math.round(FRAME.textRight*k);
  const textBottom = Math.round(FRAME.textBottom*k);
  const stampPad = Math.round(FRAME.stampPad*k);
  const stampRight = Math.round(FRAME.stampRight*k);
  const barSide = Math.round(FRAME.barSide*k);
  const outer = frameSide + photoSide;          // 写真の左右
  const outerText = frameSide + textLeft;       // メモの左だけ
  const outerStamp = frameSide + stampRight;    // 押印の右（コードのぶん下より広い）
  const outerBar = frameSide + barSide;         // 上のバーの字の左右
  const outerTop = frameTop + photoTop;         // バーの下から写真まで
  const outerBottom = frameBottom + textBottom; // メモの下から紙の下端まで
  const stampBottom = frameBottom + stampPad;   // 押印の下
  const cardR = Math.round(FRAME.radius*k);
  const gutterX = Math.round(GUTTER.x*k);
  const gutterY = Math.round(GUTTER.y*k);
  const areaW = W - outer*2;
  const textAreaW = W - outerText - outerStamp;   // 参考値（字の大きさには使わない）

  // 字の大きさは余白では動かさない。余白から割り出していたころは、メモの左を広げると
  // 字まで小さくなって、余白だけ見たいときに比べられなかった
  const textSize = Math.round(TEXT_PX*k);
  const lineH = Math.round(textSize*1.6);
  // 上のバーはメモより大きく見せる。高さはアイコンが収まる大きさで決める
  const barFont = Math.round(52*k);
  const avatarD = Math.round(108*k);
  const barH = Math.round(avatarD*1.55);   // アイコンの上下に余白が残る高さ
  // バーの字の上下位置。ここから先の計算には一切入れない（見た目だけの値）
  const barTextY = Math.round(FRAME.barTextY*k);
  // ミシン目の穴の大きさと間隔
  const perfDot = Math.max(2, Math.round(textSize*0.19));
  const perfStep = Math.round(textSize*0.62);
  // 切り欠きは指定した大きさをそのまま使う。余白で頭打ちにすると、写真の下を詰めただけで
  // 切り欠きまで小さくなって、片方だけ見たいときに比べられない。
  // 上下の空きより大きくすると写真やメモに掛かるが、それは見れば分かるので
  // 止めずに ?lab の表示で知らせる（video.html の切り出し位置には効くので下の注記も参照）
  const notchR = Math.round(FRAME.notch*k);
  const textH = lineH*TEXT_LINES;
  const textW = textSize*TEXT_COLS;

  // 写真に使える高さはレイアウトによらず固定にする。こうするとミシン目と本文の位置が
  // どのレイアウトでも同じ高さに来るので、ワールドに並べたときに横一線に揃う。
  const contentTop = barH + outerTop;
  const photoH = H - contentTop - photoBottom - textTop - textH - outerBottom;

  // 写真の塊そのものの高さも揃える。レイアウトごとに「幅で頭打ちになる高さ」が違うので
  // （1枚は幅いっぱいで 1916/1.5、2枚はもっと背を伸ばせる…）、そのままだと同じ紙でも
  // 写真の上端と下端がレイアウトで上下してしまう。いちばん低いものに全部を合わせる。
  // 揃える代わりに、背を伸ばせるレイアウト（2枚・3枚）は写真が小さくなる
  const blockH = Math.min(photoH, ...LAYOUTS.map(l => blockGeometry(l, areaW, photoH, gutterX, gutterY).H));
  const geo = blockGeometry(L, areaW, blockH, gutterX, gutterY);

  const x0 = outer + (areaW - geo.W)/2;
  const y0 = contentTop + (photoH - geo.H)/2;
  const perfY = contentTop + photoH + photoBottom;
  const photoEnd = y0 + geo.H;   // 写真の塊の下端。押印はここより上には来ない
  const textX = outerText, textY = perfY + textTop;

  const text = clampUnits(captionInput.value.trim(), TEXT_CAPACITY*2);
  const lines = text ? wrapText(text, TEXT_COLS*2, TEXT_LINES, FONT(500, textSize), textW) : [];

  const who = { name:nameInput.value.trim(), xid:xidInput.value.trim().replace(/^[@＠]/,''), avatar:state.avatar };
  const whoFont = fitBarFont(who, barFont, W, outerBar, avatarD);

  // 押印は本文の右、ミシン目の下に残る空きいっぱいまで大きくする。
  // 右と下の位置はメモの余白ではなく stampPad で決めるので、メモを動かしても押印は動かない
  const stampLeft = textX + textW + textRight;   // メモの右端＋メモ右の余白から
  const gapX = (W - outerStamp) - stampLeft, gapY = (H - stampBottom) - perfY;
  const stampR = Math.floor(Math.min(gapX, gapY) / 2 * 0.94);
  // 右下の隅に密着させず、空いているぶんだけ左と上へずらす。ただし目一杯まで許すと、
  // 上はミシン目を消しきり、左はメモに接してしまう。どちらも「行けるところ」の手前で止める。
  // 上はミシン目と写真の下端の中間まで（ミシン目に掛かる回はあってよい。写真には掛けない）
  const slideYMax = (H - stampBottom) - (perfY + photoEnd)/2 - stampR*2;
  // 左は、押印の4割という元の頭打ちと、メモの右端に接するまでの中間
  const slideXNear = Math.min(gapX - stampR*2, stampR*0.4);
  const slideXFull = gapX + textRight - stampR*2;
  const slideXMax = (slideXNear + slideXFull)/2;
  const slideX = slideXMax*stamp.dx, slideY = slideYMax*stamp.dy;
  // 押印が動きうる範囲（振れの四隅を含む矩形）。?lab のときだけプレビューに出す
  const stampArea = {
    x: W - outerStamp - stampR*2 - slideXMax, y: H - stampBottom - stampR*2 - slideYMax,
    w: stampR*2 + slideXMax, h: stampR*2 + slideYMax,
  };

  // 並び順のコード（縦向きのPDF417風）。半券の右端に敷く。
  // 右端は写真の右端に揃える（W - outer）。上下はメモの行の塊の中央に置く。
  // 押印の右端（W - outerStamp）との間にクワイエットゾーンが空き、そこから右の列は
  // 押印が絶対に届かない＝いつでも読める。video.html は同じ式で位置を出す
  const codeColW = Math.round(CODE.colW*k), codeStep = Math.round(CODE.step*k);
  const codeW = codeColW*CODE.cols, codeH = codeStep*CODE.rows;
  const codeX = (W - outer) - codeW;
  const codeY = textY + Math.round((textH - codeH)/2);

  // 紙のカード。上のバーは台紙（青）に溶けるので、カードはバーの下から始まる
  const card = {x:frameSide, y:barH + frameTop, w:W - frameSide*2, h:H - barH - frameTop - frameBottom};

  return {W,H,unit,outer,outerText,outerStamp,outerBar,outerTop,outerBottom,stampBottom,
          frameTop,frameSide,frameBottom,
          photoTop,photoSide,photoBottom,textTop,textLeft,textRight,textBottom,stampPad,stampRight,barSide,
          cardR,card,stampArea,stampLeft,photoEnd,
          codeX,codeY,codeW,codeH,codeColW,codeStep,
          gutterX,gutterY,areaW,textAreaW,geo,blockW:geo.W,blockH:geo.H,x0,y0,fits,L,count:L.count,
          barH,barTextY,avatarD,barFont,textSize,lineH,textW,textH,textX,textY,lines,text,photoH,perfY,
          perfDot,perfStep,notchR,
          maxLines:TEXT_LINES, cols:TEXT_COLS,
          stampR, stampX: W - outerStamp - stampR - slideX, stampY: H - stampBottom - stampR - slideY,
          whoFont, who, date: TODAY};
}

function cellRect(m, i){
  const r = m.geo.rects[i];
  return {x: m.x0 + r.x, y: m.y0 + r.y, w: r.w, h: r.h};
}

// cover で描いたとき、セルからはみ出す量（px）。0 ならその軸は動かせない。
function overflowOf(img, w, h, fit){
  if(!img || fit !== 'cover') return {x:0, y:0};
  const scale = Math.max(w/img.width, h/img.height);
  return { x: Math.max(0, img.width*scale - w), y: Math.max(0, img.height*scale - h) };
}

// -- プレビュー ------------------------------------------------------------
// 作り直す範囲は2つに分けてある。写真・ミシン目・押印はレイアウトや写真が変わった
// ときだけ作り直し、字を打っているあいだは上のバーと本文だけを書き換える。
// 打つたびに全部作り直すと、そのたびに写真4枚ぶんの背景を貼り直すことになり、
// iPhone では入力が目に見えて遅れる。

// 出力の実寸をプレビューの割合に直す。字だけ cqw（.grid が container なので、
// 画面の大きさによらず出力と同じ比率で並ぶ）
const pw = (m, v)=> (v/m.W*100) + '%';
const ph = (m, v)=> (v/m.H*100) + '%';
const cq = (m, v)=> (v/m.W*100) + 'cqw';

// 打つたびに書き換える枠。作り直さずに中身だけ入れ替える
let barName = null, barId = null, bandEl = null;
// ?lab で調整しているあいだだけ立つ。プレビューにデバッグ表示（押印の可動域）を出す目印。
// renderPreview() が参照するので、宣言はそれより前に置く
let LAB = false;

function renderPreview(){
  const m = metrics();
  grid.innerHTML = '';

  // 紙のカード。いちばん下に敷いて、この上に写真も字も乗せる
  const card = document.createElement('div');
  card.className = 'card';
  card.style.left = pw(m, m.card.x); card.style.top = ph(m, m.card.y);
  card.style.width = pw(m, m.card.w); card.style.height = ph(m, m.card.h);
  card.style.borderRadius = cq(m, m.cardR);
  grid.appendChild(card);

  // 上のバー
  grid.appendChild(buildBar(m));

  // 写真
  for(let i=0; i<m.count; i++){
    const r = cellRect(m, i);
    const img = state.images[i];
    const fit = m.fits[i];
    const cell = document.createElement('div');
    cell.className = 'cell fit-' + fit;
    cell.dataset.i = i;
    cell.style.left = pw(m, r.x); cell.style.top = ph(m, r.y);
    cell.style.width = pw(m, r.w); cell.style.height = ph(m, r.h);

    if(img){
      cell.classList.add('has-img');
      // 背景として敷く。拡大率は background-size、位置は background-position で表せて、
      // どちらも割合で書けるのでプレビューの実寸に依存しない
      cell.style.backgroundImage = `url("${img.src}")`;
      cell.style.backgroundRepeat = 'no-repeat';
      if(fit === 'contain'){
        cell.style.backgroundSize = 'contain';
        cell.style.backgroundPosition = 'center';
        cell.style.backgroundColor = C.matte;
      } else {
        const b = cropFrameRatio(img, r.w/r.h), z = state.zoom[i], f = state.focal[i];
        cell.style.backgroundSize = `${100*z/b.w}% ${100*z/b.h}%`;
        cell.style.backgroundPosition = `${f.x*100}% ${f.y*100}%`;
      }
      cell.appendChild(cellButton('del', '✕', `${i+1}枚目を削除`, ()=> removeImage(i)));
      // 全体を見せる指定のときは切り取りが起きないので、トリミングは出さない
      if(fit === 'cover'){
        cell.appendChild(cellButton('crop', CROP_ICON, `${i+1}枚目をトリミング`, ()=> openCrop(i)));
      }
      // 入れ方の切り替え。トリミングと同じくマス目ごとの操作なので、同じ形で同じ列に置く。
      // 絵は押した先（otherMode）のもの。字のほうは、いまどちらなのかも併せて言う
      cell.appendChild(cellButton('fit', FIT_ICON[otherMode(fit)],
        `${i+1}枚目は${MODES[fit]}（押すと${MODES[otherMode(fit)]}）`, ()=> toggleFit(i)));
    } else {
      const plus = document.createElement('div');
      plus.className = 'plus';
      // 空いている枠にも「何枚目か」を出す。写真は前から詰まるので、この番号は
      // そのままここに入る写真の番号になり、削除・トリミングの案内（「3枚目を削除」）や
      // 断り（「あと1枚」）と同じ数え方で読める。写真を入れると番号ごと写真に置き換わる。
      // 1枚のレイアウトでは出さない。見分ける相手のいない番号は、何も言っていない
      if(m.count > 1){
        const n = document.createElement('span');
        n.className = 'n';
        n.textContent = String(i+1);
        n.title = `${i+1}枚目`;
        plus.appendChild(n);
      }
      plus.insertAdjacentHTML('beforeend', '<b>＋</b>タップして追加');
      cell.appendChild(plus);
    }
    bindCell(cell, m);
    grid.appendChild(cell);
  }

  // ミシン目（カードの幅ぶんの穴の列と、両端の切り欠き）
  const perf = document.createElement('div');
  perf.className = 'perf';
  perf.style.left = pw(m, m.card.x); perf.style.width = pw(m, m.card.w);
  perf.style.top = ph(m, m.perfY - m.perfDot/2);
  perf.style.height = ph(m, m.perfDot);
  // 敷き詰める1枚の大きさ。幅は自分の枠（＝カード幅）に対する割合で出す
  perf.style.backgroundSize = (m.perfStep/m.card.w*100) + '% 100%';
  grid.appendChild(perf);
  for(const cx of [m.card.x, m.card.x + m.card.w]){
    const n = document.createElement('div');
    n.className = 'notch';
    n.style.left = pw(m, cx - m.notchR); n.style.top = ph(m, m.perfY - m.notchR);
    n.style.width = pw(m, m.notchR*2); n.style.height = ph(m, m.notchR*2);
    grid.appendChild(n);
  }

  // 本文
  grid.appendChild(buildBand(m));

  // 押印はここには出さない。作成ボタンの先の画面で、押す演出とともに出す

  // 押印の可動域（?lab のときだけ）。押すたびに位置が振れるので、
  // どこまで動きうるかを見えるようにしておく。回転ぶんは含まない矩形
  if(LAB){
    const sa = document.createElement('div');
    sa.className = 'stamp-area';
    sa.style.left = pw(m, m.stampArea.x); sa.style.top = ph(m, m.stampArea.y);
    sa.style.width = pw(m, m.stampArea.w); sa.style.height = ph(m, m.stampArea.h);
    grid.appendChild(sa);
  }

  updateStampState();
  updateHint();
}

// 字が変わったときだけ呼ぶ。写真・ミシン目・押印はそのまま置いておく。
// 返す寸法は文字数カウンタが使い回す（同じ metrics() を2度回さないため）
function renderText(){
  const m = metrics();
  fillBar(m);
  fillBand(m);
  updateStampState();
  return m;
}

// 上のバー。名前とIDの枠は中身が空でも作っておき、打つたびの書き換えで済ませる。
// 空のときは hidden にする（表示から外れるので、flex の隙間も出ない）
function buildBar(m){
  const bar = document.createElement('div');
  bar.className = 'topbar';
  bar.style.height = ph(m, m.barH);
  // 字の上下位置。背景を敷いていないので、枠ごと動かしても見えるのは字とアイコンだけ
  bar.style.transform = `translateY(${cq(m, m.barTextY)})`;
  bar.style.paddingLeft = cq(m, m.outerBar);
  bar.style.paddingRight = cq(m, m.outerBar);
  bar.style.gap = cq(m, m.barFont*0.4);
  bar.style.fontSize = cq(m, m.barFont);
  if(m.who.avatar){
    const a = document.createElement('img');
    a.src = m.who.avatar.src;
    a.draggable = false;
    a.style.width = cq(m, m.avatarD); a.style.height = cq(m, m.avatarD);
    bar.appendChild(a);
  } else {
    const a = document.createElement('span');
    a.className = 'blank-av';
    a.innerHTML = AVATAR_BLANK;
    a.style.width = cq(m, m.avatarD); a.style.height = cq(m, m.avatarD);
    bar.appendChild(a);
  }
  barName = document.createElement('span'); barName.className = 'nm';
  barId = document.createElement('span'); barId.className = 'id';
  bar.appendChild(barName); bar.appendChild(barId);
  if(BRAND){
    const b = document.createElement('span'); b.className = 'hash'; b.textContent = BRAND;
    b.style.fontSize = cq(m, m.barFont);
    bar.appendChild(b);
  }
  fillBar(m);
  return bar;
}

function fillBar(m){
  barName.textContent = m.who.name;
  barName.hidden = !m.who.name;
  barName.style.fontSize = cq(m, m.whoFont);
  barId.textContent = m.who.xid ? '@' + m.who.xid : '';
  barId.hidden = !m.who.xid;
  barId.style.fontSize = cq(m, m.whoFont);
}

// 本文。枠の位置と大きさは字の量では動かないので、作り直すのは中の行だけ
function buildBand(m){
  bandEl = document.createElement('div');
  bandEl.className = 'band';
  bandEl.style.left = pw(m, m.textX); bandEl.style.top = ph(m, m.textY);
  bandEl.style.width = pw(m, m.textW); bandEl.style.height = ph(m, m.textH);
  bandEl.style.fontSize = cq(m, m.textSize);
  bandEl.style.lineHeight = (m.lineH/m.textSize).toFixed(3);
  fillBand(m);
  return bandEl;
}

function fillBand(m){
  bandEl.textContent = '';
  m.lines.forEach(line=>{
    const d = document.createElement('div');
    d.textContent = line;
    bandEl.appendChild(d);
  });
}

function cellButton(cls, html, label, onClick){
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'cell-btn ' + cls;
  b.innerHTML = html;
  b.setAttribute('aria-label', label);
  b.title = label;
  // セル側の「タップで差し替え」に伝わらないよう、ここで止める
  b.addEventListener('pointerdown', e=> e.stopPropagation());
  b.addEventListener('click', e=>{ e.stopPropagation(); onClick(); });
  return b;
}

// 写真の入れ方を1枚だけ切り替える。「全体を見せる」にするとトリミングは効かなくなるが、
// 切り抜き位置と拡大率は消さずに取っておく。切り抜くに戻したときに、決め直さずに済む
function toggleFit(i){
  state.modes[i] = otherMode(state.modes[i]);
  renderPreview();
}

// Xなどと同じく、消したぶんは後ろの写真が繰り上がる。
// 入れ方も切り抜き位置と同じで、マス目ではなく写真に付いているものなので一緒に繰り上げる
function removeImage(i){
  releaseImage(state.images[i]);
  state.images.splice(i, 1); state.images.push(null);
  state.focal.splice(i, 1); state.focal.push({x:0.5, y:0.5});
  state.zoom.splice(i, 1); state.zoom.push(1);
  state.modes.splice(i, 1); state.modes.push(DEFAULT_MODE);
  renderPreview();
}

// -- トリミング（オーバーレイ） --------------------------------------------
// 写真の全体を見せたうえで、切り取られる範囲を明るい枠で示す。
// 枠の大きさはマス目の比で決まり、動かせるのは位置だけ。

const cropOverlay = document.getElementById('cropOverlay');
const cropImg = document.getElementById('cropImg');
const cropFrame = document.getElementById('cropFrame');
const cropStage = document.getElementById('cropStage');
const cropZoom = document.getElementById('cropZoom');
// 写真とアイコンで同じ画面を使う。編集中は写しの focal/zoom を動かし、完了したときだけ done に渡す
let crop = null;   // {img, aspect, focal, zoom, done(focal, zoom)}

// 拡大率1のときに切り出される範囲を、写真に対する割合で返す。
function cropFrameRatio(img, cellAspect){
  const ir = img.width / img.height;
  return ir > cellAspect ? {w: cellAspect/ir, h: 1} : {w: 1, h: ir/cellAspect};
}

// いま切り出されている範囲（拡大率を反映した割合）
function cropWindow(){
  const b = cropFrameRatio(crop.img, crop.aspect);
  return {w: b.w/crop.zoom, h: b.h/crop.zoom};
}

function layoutCropFrame(){
  if(!crop) return;
  // 台紙を写真とぴったり同じ大きさにする。inline-block のままだと写真が
  // 高さ制限で縮んでも箱は最大幅のままになり、右側に隙間ができて影もそこに広がる
  cropStage.style.width = cropImg.clientWidth + 'px';
  cropStage.style.height = cropImg.clientHeight + 'px';

  const {w, h} = cropWindow();
  const f = crop.focal;
  cropFrame.style.width  = w*100 + '%';
  cropFrame.style.height = h*100 + '%';
  cropFrame.style.left = (1-w)*100*f.x + '%';
  cropFrame.style.top  = (1-h)*100*f.y + '%';
}

function startCrop(c, round){
  crop = c;
  cropFrame.classList.toggle('round', round);
  cropImg.src = c.img.src;
  cropZoom.value = c.zoom;
  layoutCropFrame();
  cropOverlay.classList.add('open');
}

function openCrop(i){
  const m = metrics(), r = cellRect(m, i);
  startCrop({img:state.images[i], aspect:r.w/r.h, focal:{...state.focal[i]}, zoom:state.zoom[i],
             done:(f, z)=>{ state.focal[i] = f; state.zoom[i] = z; }}, false);
}

function closeCrop(keep){
  if(keep && crop) crop.done(crop.focal, crop.zoom);
  crop = null;
  cropOverlay.classList.remove('open');
  renderPreview();
}

cropZoom.addEventListener('input', ()=>{
  if(!crop) return;
  crop.zoom = parseFloat(cropZoom.value);
  layoutCropFrame();
});
cropImg.addEventListener('load', layoutCropFrame);
addEventListener('resize', layoutCropFrame);
document.getElementById('cropDone').addEventListener('click', ()=> closeCrop(true));
document.getElementById('cropCancel').addEventListener('click', ()=> closeCrop(false));

let cropDrag = null;
cropFrame.addEventListener('pointerdown', e=>{
  if(!crop) return;
  const box = cropImg.getBoundingClientRect();
  const {w, h} = cropWindow();
  // 枠が動ける余地（px）。0 の軸は動かさない
  cropDrag = {x:e.clientX, y:e.clientY, f:{...crop.focal},
              tx: box.width*(1-w), ty: box.height*(1-h)};
  cropFrame.setPointerCapture(e.pointerId);
});
cropFrame.addEventListener('pointermove', e=>{
  if(!cropDrag) return;
  const clamp = v => Math.min(1, Math.max(0, v));
  const f = crop.focal;
  if(cropDrag.tx > 0.5) f.x = clamp(cropDrag.f.x + (e.clientX - cropDrag.x)/cropDrag.tx);
  if(cropDrag.ty > 0.5) f.y = clamp(cropDrag.f.y + (e.clientY - cropDrag.y)/cropDrag.ty);
  layoutCropFrame();
});
const endCropDrag = ()=>{ cropDrag = null; };
cropFrame.addEventListener('pointerup', endCropDrag);
cropFrame.addEventListener('pointercancel', endCropDrag);

// -- 押印 ------------------------------------------------------------------
// パスポートの入国スタンプ風。1枚の絵として描いておき、プレビューと出力の両方が
// 同じ絵を使う。かすれの入り方まで一致させたいので、SVGで描き直すのはやめた。

const STAMP_PX = 560;          // 絵の内部解像度。出力の押印は最大でも400px程度
let stampCache = null;

function stampImage(){
  const key = TODAY + '|' + STAMP_TEXT + '|' + stamp.seed + '|' + stamp.gold;
  if(stampCache && stampCache.key === key) return stampCache.canvas;
  const c = document.createElement('canvas');
  c.width = c.height = STAMP_PX;
  drawStampArt(c.getContext('2d'), STAMP_PX);
  stampCache = {key, canvas:c, url:c.toDataURL('image/png')};
  return c;
}
const stampUrl = ()=>{ stampImage(); return stampCache.url; };

// 円弧に沿って1文字ずつ置く。canvas には字を曲げる機能が無いので自前で回す。
// 送りは1字ずつ実測する。等間隔にすると VRC（0.64em）が和文（1.00em）と同じ枠を
// もらって、そこだけ字間が開く。track は字と字のあいだに足す固定の空き。
// bottom のときは字を外向きに置く（印章の定石。そのまま回すと下で逆さになる）
function arcText(ctx, text, radius, size, track, bottom){
  const chars = [...text];
  const w = chars.map(ch=> ctx.measureText(ch).width + size*track);
  const total = w.reduce((a, b)=> a + b, 0);
  let acc = -total/2;
  chars.forEach((ch, i)=>{
    const mid = acc + w[i]/2; acc += w[i];
    ctx.save();
    if(bottom){ ctx.rotate(Math.PI - mid/radius); ctx.translate(0, -radius); ctx.rotate(Math.PI); }
    else      { ctx.rotate(mid/radius);           ctx.translate(0, -radius); }
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
}

// 弧の位置は半径ではなく「字の外側がどこまで届いてよいか」で決める。半径で持つと
// 字を大きくしたとき枠に食い込む。和文は字の高さが em いっぱい、欧文は大文字だけ
// なので、中心から外側までの割合が違う
const STAMP_EDGE = 0.875;   // 枠の内側 0.92r から少し内に入れた、字が届いてよい限界
const OUT_JP = 0.48, OUT_EN = 0.36;

// 幅 maxW に収まる大きさで直線に置く。使った字の大きさを返す
function stampLine(ctx, text, font, y, maxW){
  ctx.font = font(100);
  const size = maxW/ctx.measureText(text).width*100;
  ctx.font = font(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, y);
  return size;
}


function stampGlobe(ctx, r, gy, gr){
  ctx.lineWidth = r*0.042;
  ctx.beginPath(); ctx.arc(0, gy, gr, 0, Math.PI*2); ctx.stroke();
  ctx.lineWidth = r*0.026;
  ctx.beginPath(); ctx.ellipse(0, gy, gr*0.46, gr, 0, 0, Math.PI*2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-gr, gy - gr*0.34); ctx.lineTo(gr, gy - gr*0.34);
  ctx.moveTo(-gr, gy + gr*0.34); ctx.lineTo(gr, gy + gr*0.34);
  ctx.stroke();
}

// 端を燕尾に切り込んだ帯の輪郭
function bandPath(ctx, x0, x1, y0, h, notch){
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1 - notch, y0 + h/2); ctx.lineTo(x1, y0 + h);
  ctx.lineTo(x0, y0 + h); ctx.lineTo(x0 + notch, y0 + h/2); ctx.closePath();
}

// 記念版の中身。地球の下端に帯をかぶせ、帯に「100th」を白抜きにする。
// ゴム印は一色なので、帯の重なりは白い隙間だけで見せる（後ろの尾 → 隙間 → 前の帯）。
// 帯を下げて地球を現行より大きく（0.24r）取り、日付は帯の尾のあいだに置く
function drawAnnivCenter(ctx, r){
  stampGlobe(ctx, r, -0.22*r, 0.24*r);
  const y0 = -0.04*r, h = 0.24*r, w = 0.52*r, tail = 0.24*r, drop = 0.10*r, gap = 0.03*r;
  bandPath(ctx, -w - tail, -w + r*0.06, y0 + drop, h, h*0.32); ctx.fill();
  bandPath(ctx, w - r*0.06, w + tail, y0 + drop, h, h*0.32); ctx.fill();
  const knock = draw=>{
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; draw(); ctx.restore();
  };
  knock(()=> ctx.fillRect(-w - gap, y0 - gap, (w + gap)*2, h + gap*2));
  ctx.fillRect(-w, y0, w*2, h);
  // 100th は同じ大きさで一続きの語として中央に。帯の幅と高さの両方に収める
  knock(()=>{
    ctx.font = MONO(100);
    const wN = ctx.measureText('100').width, wT = ctx.measureText('th').width, sp = 4;
    const s = Math.min(w*1.7/(wN + sp + wT)*100, h*0.80/0.70), u = s/100;
    ctx.font = MONO(s);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const base = y0 + h/2 + ctx.measureText('100').actualBoundingBoxAscent/2;
    const x0 = -(wN + sp + wT)*u/2;
    ctx.fillText('100', x0, base);
    ctx.fillText('th', x0 + (wN + sp)*u, base);
  });
  return {dy: 0.45*r, dw: 0.80*r};
}

function drawStampArt(ctx, size){
  const r = size/2;
  const at = k=> STAMP_A[k] + (STAMP_B[k] - STAMP_A[k])*STAMP_BALANCE;
  ctx.save();
  ctx.translate(r, r);
  ctx.strokeStyle = ctx.fillStyle = stamp.gold ? STAMP_GOLD : C.blue;
  ctx.lineJoin = 'round';

  ctx.lineWidth = r*0.05;
  ctx.beginPath(); ctx.arc(0, 0, r*0.945, 0, Math.PI*2); ctx.stroke();

  // 上の弧に集会名
  const nameSize = r*0.185;
  ctx.font = FONT(900, nameSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  arcText(ctx, STAMP_TEXT, r*STAMP_EDGE - nameSize*OUT_JP, nameSize, 0.10, false);

  // 中央に地球。集会のロゴ画像が用意できたらここを差し替える
  let dy = at('dy')*r, dw = at('dw')*r;
  if(stamp.gold) ({dy, dw} = drawAnnivCenter(ctx, r));
  else stampGlobe(ctx, r, at('gy')*r, at('gr')*r);

  // 日付は直線。円の中では上に置くほど弦が短くなるので、弧より直線のほうが大きい
  ctx.textAlign = 'center';
  const dh = stampLine(ctx, TODAY, MONO, dy, dw);

  // 下の弧に礼。長い欧文は弦が足りないので直線には置けない
  const enSize = at('en')*r;
  ctx.font = MONO(enSize);
  arcText(ctx, STAMP_EN, r*STAMP_EDGE - enSize*OUT_EN, enSize, 0.15, true);

  ctx.restore();
  // 日付の帯。ここだけ掠れを固定にする。selftest も読めるかどうかをここで見る
  const band = {y: r + dy, w: dw, h: dh};
  distress(ctx, size, band, stamp.seed);
  return band;
}

// 掠れの下地に使う、一様乱数の粗い画。拡大すると補間で雲状のムラになる
function inkNoise(cells, rnd){
  const n = document.createElement('canvas');
  n.width = n.height = cells;
  const g = n.getContext('2d');
  const img = g.createImageData(cells, cells);
  for(let i=0; i<cells*cells; i++) img.data[i*4 + 3] = rnd()*255;
  g.putImageData(img, 0, 0);
  return n;
}

// 掠れの度合い。雑音は細かいものを主にする（[マス目, 混ぜる割合]）。太いうねりを混ぜると
// うねりが勝って、まったく掠れない区画ができてしまう。
// 見比べたいときは dev/stamp-lab.html の「掠れ方」を開く
const INK_OCTAVES = [[180, 1], [56, 0.35]];
const INK_AMOUNT = [0.16, 0.40];  // 抜く面積の割合。押すたびにこの範囲で振れる
const INK_DATE = 0.13;            // 日付の帯だけはこの割合に固定する
const INK_EDGE = [2.6, 9];        // 閾値の切れ。小さいほど滲み、大きいほど縁の立った欠け
const INK_EDGE_CELLS = 11;        // 滲みと欠けが入れ替わる区画の粗さ

// インクの乗り残しを作る。実際の押印はゴムの当たりムラで欠けるので、雑音を拡大した
// 濃淡を作り、濃いところから抜く。閾値は分布ではなく「面積の何割を抜くか」から決めるので、
// 雑音の混ぜ方を変えても掠れ具合は変わらない。
// 抜き方は場所ごとに変える。全部を二値で抜くと欠けの縁が一本調子になり、全部を濃淡のまま
// 抜くと薄まるだけで掠れに見えない。硬い区画（欠け）と柔らかい区画（滲み）を混ぜる。
// 掠れ具合そのものも押すたびに変わる。インクの乗りや紙で毎回違うので、模様だけでなく
// 量も振る。ただし日付の帯は固定にする。掠れの強い日に当たると別の日に読めてしまう。
// 横に走る擦れ筋と、押しの傾きによる片寄りは入れない。パスポートの入国印は台に置いて
// まっすぐ押すものなので、実物にどちらも見当たらない（没案は stamp-lab.html に残してある）。
// 同じ種なら同じ絵になるので、プレビューと出力は一致する。
function distress(ctx, size, band, seed){
  const rnd = prng(seed);
  const amount = INK_AMOUNT[0] + rnd()*(INK_AMOUNT[1] - INK_AMOUNT[0]);
  const field = draw=>{
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    draw(g);
    return g.getImageData(0, 0, size, size).data;
  };
  // 濃淡。ここが濃いところからインクが抜ける
  const ink = field(g=> INK_OCTAVES.forEach(([cells, w])=>{
    g.globalAlpha = w;
    g.drawImage(inkNoise(cells, rnd), 0, 0, size, size);
  }));
  // 抜き方の硬さ。1枚の粗い雑音で、欠けの区画と滲みの区画に分ける
  const soft = field(g=> g.drawImage(inkNoise(INK_EDGE_CELLS, rnd), 0, 0, size, size));

  // 濃い側から数えて、指定した面積になるところを閾値にする
  const hist = new Uint32Array(256);
  for(let j=0; j<size*size; j++) hist[ink[j*4 + 3]]++;
  const cutAt = share=>{
    let n = 0;
    const want = size*size*share;
    for(let k=255; k>=0; k--){ n += hist[k]; if(n >= want) return k; }
    return 0;
  };
  const cut = cutAt(amount), cutDate = cutAt(INK_DATE);

  const bx0 = size/2 - band.w/2, bx1 = size/2 + band.w/2;
  const by0 = band.y - band.h/2, by1 = band.y + band.h/2;
  const m = document.createElement('canvas');
  m.width = m.height = size;
  const g = m.getContext('2d');
  const img = g.createImageData(size, size), d = img.data;
  for(let y=0, j=0; y<size; y++) for(let x=0; x<size; x++, j++){
    const c = (x > bx0 && x < bx1 && y > by0 && y < by1) ? Math.max(cut, cutDate) : cut;
    const e = INK_EDGE[0] + (INK_EDGE[1] - INK_EDGE[0])*(soft[j*4 + 3]/255);
    d[j*4 + 3] = Math.max(0, Math.min(255, (ink[j*4 + 3] - c)*e));
  }
  g.putImageData(img, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(m, 0, 0);
  ctx.restore();
}

// -- セルの操作（タップで追加 / ドラッグで切り抜き位置） --------------------

function bindCell(cell, m){
  const i = parseInt(cell.dataset.i, 10);
  let down = null;

  cell.addEventListener('pointerdown', e=>{ down = {x:e.clientX, y:e.clientY}; });
  cell.addEventListener('pointerup', e=>{
    // なぞっただけの操作でファイル選択が開かないよう、動いていない場合だけタップ扱いにする
    if(down && Math.abs(e.clientX-down.x) <= 4 && Math.abs(e.clientY-down.y) <= 4){
      activeSlot = i; fileInput.click();
    }
    down = null;
  });
  cell.addEventListener('pointercancel', ()=>{ down = null; });

  // 受け付けるのは外部から持ってきたファイルだけ。ページ内の画像を引きずってきた場合は
  // 反応しない（切り抜き位置の調整と操作が被るため）
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  cell.addEventListener('dragover', e=>{
    if(!hasFiles(e)) return;
    e.preventDefault();
    cell.classList.add('dragover');
  });
  cell.addEventListener('dragleave', ()=> cell.classList.remove('dragover'));
  cell.addEventListener('drop', e=>{
    if(!hasFiles(e)) return;
    e.preventDefault();
    cell.classList.remove('dragover');
    loadFiles(e.dataTransfer.files, i);
  });
}

// -- 画像の読み込み --------------------------------------------------------
// 写真は Blob の URL（blob:…）で持つ。dataURL にすると1枚が数MBの文字列になり、
// プレビューに貼るたび・トリミングに渡すたびに、その文字列を丸ごと扱うことになる。

// 取り込む写真の長辺の上限。超えるぶんは縮めてから持つ。
// 出力は2048pxで、一番細かく使うのは4枚並びのマス目（987px）を拡大3倍で切り出す
// ときの2961px。ふつうのiPhoneの写真（12MP＝4032px）はそのまま通り、48MPで撮った
// 8000px級だけが縮む。原寸のまま4枚持つと写真だけで数百MBを占め、端末が重くなる。
const LOAD_MAX_PX = 4096;

function loadFiles(files, startIndex){
  [...files].filter(f=>f.type.startsWith('image/'))
    .slice(0, countOf() - startIndex)
    .forEach((file, n)=> loadFile(file, startIndex + n));
}

function loadFile(file, index){
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = ()=>{
    const small = shrinkToLimit(img);
    if(!small){ placeImage(index, img); return; }
    // 縮めたものに持ち替える。canvas から Blob に戻せない端末では原寸のまま使う
    small.toBlob(blob=>{
      if(!blob){ placeImage(index, img); return; }
      const shrunk = new Image(), shrunkUrl = URL.createObjectURL(blob);
      shrunk.onload = ()=>{ URL.revokeObjectURL(url); placeImage(index, shrunk); };
      shrunk.onerror = ()=>{ URL.revokeObjectURL(shrunkUrl); placeImage(index, img); };
      shrunk.src = shrunkUrl;
    }, 'image/jpeg', 0.92);
  };
  img.onerror = ()=> URL.revokeObjectURL(url);
  img.src = url;
}

// 長辺が上限を超えるなら、収まる大きさに縮めた canvas を返す。超えていなければ null
function shrinkToLimit(img){
  const s = LOAD_MAX_PX/Math.max(img.width, img.height);
  if(s >= 1) return null;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width*s);
  c.height = Math.round(img.height*s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// 枠に写真を入れる。入れ直しなので、切り抜き位置と拡大率は初期値に戻す。
// 入れ方も同じで、前の写真のために選んだものなので既定（切り抜く）に戻す
function placeImage(index, img){
  releaseImage(state.images[index]);
  state.images[index] = img;
  state.focal[index] = {x:0.5, y:0.5};
  state.zoom[index] = 1;
  state.modes[index] = DEFAULT_MODE;
  renderPreview();
}

// 使わなくなった写真の URL を返す。放っておくと、消したはずの写真が
// ページを閉じるまで端末に残り続ける
function releaseImage(img){
  if(img && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
}

fileInput.addEventListener('change', e=>{
  if(activeSlot !== null) loadFiles(e.target.files, activeSlot);
  fileInput.value = '';
});

avatarBtn.addEventListener('click', ()=> avatarInput.click());
avatarInput.addEventListener('change', e=>{
  const file = e.target.files[0];
  avatarInput.value = '';
  if(!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = ev=>{
    const img = new Image();
    // 出力では円に切り抜くので、正方形の枠で位置と大きさを選んでもらい、その範囲だけを覚える
    img.onload = ()=> startCrop({img, aspect:1, focal:{x:0.5, y:0.5}, zoom:1, done:(f, z)=>{
      const b = cropFrameRatio(img, 1);
      const sw = img.width*b.w/z, sh = img.height*b.h/z;
      setAvatar(shrinkAvatar(img, (img.width - sw)*f.x, (img.height - sh)*f.y, sw, sh));
      saveProfile();
    }}, true);
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

// 出力に入るアイコンは 108px 相当。ただし円に切り抜くとき使われるのは短いほうの辺なので、
// 横長でも短辺が108を割らないよう、長辺256まで見て縮める（2.37:1までなら足りる）。
// WebPはPNGの1/5の重さで、透過も残る。非対応の端末では toDataURL が黙ってPNGを返す
function avatarSize(w, h){
  const s = Math.min(1, 256/Math.max(w, h));
  return [Math.round(w*s), Math.round(h*s)];
}
function shrinkAvatar(img, sx = 0, sy = 0, sw = img.width, sh = img.height){
  const c = document.createElement('canvas');
  [c.width, c.height] = avatarSize(sw, sh);
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.9);
}

function setAvatar(url){
  // 覚える分は先に控える。img.onload を待つと、その前に走る saveProfile() が
  // 空のまま保存してしまい、アイコンだけ次に開いたとき戻らなかった
  avatarURL = url;
  const img = new Image();
  img.onload = ()=>{
    state.avatar = img;
    avatarBtn.classList.add('has-img');
    avatarBtn.style.backgroundImage = `url(${url})`;
    renderPreview();
  };
  img.src = url;
}

// 使い方は初めての人に開いて出す。一度閉じた人には次からも閉じたまま出す
// （毎回たたみ直させないため）。覚えるのはこの端末のブラウザの中だけ
const HOWTO_KEY = 'ryokozuki-howto';
const howto = document.getElementById('howto');
function restoreHowto(){
  try{ howto.open = localStorage.getItem(HOWTO_KEY) !== 'closed'; }catch(e){}
}
howto.addEventListener('toggle', ()=>{
  try{ localStorage.setItem(HOWTO_KEY, howto.open ? 'open' : 'closed'); }catch(e){}
});   // 容量オーバーやプライベートモードでは黙って諦める
restoreHowto();

// 名前・XのID・アイコンはこの端末に覚えておく（毎回入れ直さなくていいように）
let avatarURL = '';
const PROFILE_KEY = 'ryokozuki-profile';
function saveProfile(){
  const p = {name:nameInput.value, xid:xidInput.value, avatar:avatarURL};
  try{
    // 全部空なら覚えるものがない。空の記録を残すと「消す」ボタンが出たままになる
    if(p.name || p.xid || p.avatar) localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    else localStorage.removeItem(PROFILE_KEY);
  }catch(e){}   // 容量オーバーやプライベートモードでは黙って諦める
  updateForget();
}
function loadProfile(){
  let p = null;
  try{ p = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); }catch(e){}
  updateForget();
  if(!p) return;
  nameInput.value = p.name || '';
  xidInput.value = p.xid || '';
  if(p.avatar) setAvatar(p.avatar);
}
// 消すボタンは、覚えているものがあるときだけ出す
function updateForget(){
  let has = false;
  try{ has = !!localStorage.getItem(PROFILE_KEY); }catch(e){}
  forgetBtn.hidden = !has;
}
forgetBtn.addEventListener('click', ()=>{
  try{ localStorage.removeItem(PROFILE_KEY); }catch(e){}
  nameInput.value = ''; xidInput.value = ''; avatarURL = '';
  state.avatar = null;
  avatarBtn.classList.remove('has-img');
  avatarBtn.style.backgroundImage = '';
  updateForget();
  renderPreview();
});

// -- コントロール ----------------------------------------------------------

// レイアウトのアイコンは出力と同じ blockGeometry で描くので、実際の形と必ず一致する。
function layoutIcon(L){
  const S = 28, g = 2;
  const geo = blockGeometry(L, S, S, g, g*GUTTER.y/GUTTER.x);
  const ox = (S - geo.W)/2, oy = (S - geo.H)/2;
  const rects = geo.rects.map(r=>
    `<rect x="${(ox+r.x).toFixed(1)}" y="${(oy+r.y).toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" rx="1.5"/>`
  ).join('');
  return `<svg viewBox="0 0 ${S} ${S}" width="28" height="28" aria-hidden="true">${rects}</svg>`;
}

// -- 作る画像（組）--------------------------------------------------------
// 写真が4枚に収まらないときは、投稿する画像そのものを増やす。1組＝画像1枚ぶんの写真で、
// いま編集している組は state に置いたままにし、切り替えるときだけ控えと入れ替える。
// こうすると写真を読む側（プレビュー・トリミング・compose）は何も変わらない。
// 組ごとに持つのは 写真・トリミング・写真の入れ方・レイアウト・メモ。名前・XのID・アイコンは
// 全部の組で共通なので、2枚目を作るために打ち直す必要がない
const MAX_SHEETS = 4;      // Xの1投稿に載る画像の上限
// 各組の控え。いま見ている組のぶんは中身が state に居るので、ここの値は古い
const sheets = [null];
let sheetIndex = 0;

const blankPhotos = ()=>({
  images: [null,null,null,null],
  focal: [0,0,0,0].map(()=>({x:0.5, y:0.5})),
  zoom: [1,1,1,1],
  modes: Array(4).fill(DEFAULT_MODE),
});
const snapSheet = ()=>({
  layout: state.layout, caption: captionInput.value,
  images: state.images.slice(),
  focal: state.focal.map(f=>({...f})),
  zoom: state.zoom.slice(),
  modes: state.modes.slice(),
});
// 控えを state に載せる。写真の配列はそのまま渡す（次に離れるときに写し直される）
function loadSheet(i){
  sheetIndex = i;
  const s = sheets[i];
  state.layout = s.layout;
  state.images = s.images; state.focal = s.focal; state.zoom = s.zoom; state.modes = s.modes;
  captionInput.value = s.caption;
  renderControls(); renderPreview(); updateCounter();
}
function openSheet(i){
  sheets[sheetIndex] = snapSheet();
  loadSheet(i);
}
function addSheet(){
  // レイアウトは今の組から写す（枚数の見当は同じことが多い）。写真の入れ方は写真に
  // 付いているもので、始めたばかりの組には写真が無いので、写す相手がいない。
  // メモは空で始める。同じ文が2枚に焼かれると複製に見えるし、写しても結局は打ち直す
  sheets.push({layout: state.layout, caption: '', ...blankPhotos()});
  openSheet(sheets.length - 1);
}
// 消す前に必ず一度訊く。押し間違いで写真ごと消えるうえ、写真の入っていない組でも、
// 消えたことに気づかないまま作業を続けるほうが困る
const dropOverlay = document.getElementById('dropOverlay');
const dropAsk = document.getElementById('dropAsk');
const dropNote = document.getElementById('dropNote');
const dropGo = document.getElementById('dropGo');
const dropCancel = document.getElementById('dropCancel');
function askDropSheet(){
  dropAsk.textContent = `${sheetIndex + 1}枚目を消しますか？`;
  dropNote.hidden = !state.images.some(Boolean);
  dropOverlay.classList.add('open');
  dropCancel.focus();      // 主役に焦点を当てる。Enter を叩けば消さない側になる
}
function dropSheet(){
  state.images.forEach(releaseImage);
  sheets.splice(sheetIndex, 1);
  loadSheet(0);            // 番号の詰め直しを考えずに済むよう、いつも先頭へ戻る
}
dropGo.addEventListener('click', ()=>{ dropOverlay.classList.remove('open'); dropSheet(); });
dropCancel.addEventListener('click', ()=> dropOverlay.classList.remove('open'));
function renderSheets(){
  sheetRow.innerHTML = '';
  sheets.forEach((_, i)=>{
    const tab = document.createElement('div');
    tab.className = 'sheet-tab' + (i === sheetIndex ? ' active' : '');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${i+1}枚目`;
    b.addEventListener('click', ()=>{ if(i !== sheetIndex) openSheet(i); });
    tab.appendChild(b);
    // 消せるのは開いている組だけ。増やす ＋ と同じ並びに置いて、対になる操作だと見せる
    if(i === sheetIndex && sheets.length > 1){
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'tab-close';
      x.textContent = '✕';
      x.title = `${i+1}枚目をやめる`;
      x.setAttribute('aria-label', `${i+1}枚目をやめる`);
      x.addEventListener('click', askDropSheet);
      tab.appendChild(x);
    }
    sheetRow.appendChild(tab);
  });
  if(sheets.length < MAX_SHEETS){
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'sheet-tab';
    add.textContent = '＋';
    add.title = '作る画像を増やす';
    add.setAttribute('aria-label', '作る画像を増やす');
    add.addEventListener('click', addSheet);
    sheetRow.appendChild(add);
  }
}

function renderControls(){
  renderSheets();
  layoutRow.innerHTML = '';
  LAYOUTS.forEach(L=>{
    const b = document.createElement('button');
    b.className = 'layout-btn' + (state.layout === L.id ? ' active' : '');
    b.innerHTML = layoutIcon(L) + `<small>${L.count}枚</small>`;
    b.setAttribute('aria-label', `${L.count}枚のレイアウト`);
    b.addEventListener('click', ()=> setState('layout', L.id));
    layoutRow.appendChild(b);
  });
  updateHint();
}

function updateHint(){
  hint.textContent = `写真${countOf()}枚と名前がそろうと押せます`;
}

function setState(key, value){
  state[key] = value;
  renderControls();
  renderPreview();
}

// 寸法を渡せば、それを使う（打つたびに metrics() を2度回さないため）
function updateCounter(m = metrics()){
  const raw = captionInput.value.trim();
  // 制約は文字数と行数の両方。1行が全角30文字を超えると自動で折り返されるので、
  // 文字数に余裕があっても行数で溢れる。上限より多めに折り返して本当の行数を出す。
  // 行数は画像に出る分（総量で切ったあと）で数える。
  const used = Math.ceil(textUnits(raw)/2);
  const text = clampUnits(raw, TEXT_CAPACITY*2);
  const all = text ? wrapText(text, m.cols*2, m.maxLines*4, FONT(500, m.textSize), m.textW) : [];
  const overCap = used > TEXT_CAPACITY, overLines = all.length > m.maxLines;
  // 文字数は全角を2・半角を1として数えた値なので、単位を付けると誤解を招く。数字だけ出す。
  counter.textContent = `${all.length} / ${m.maxLines} 行（${used} / ${TEXT_CAPACITY}）`
    + (overCap ? `　※ ${TEXT_CAPACITY}を超えた分は画像に出ません`
      : overLines ? `　※ ${m.maxLines}行に収まらない分は画像に出ません` : '');
  counter.classList.toggle('over', overCap || overLines);
}
// メモは本文と文字数に、名前とIDは上のバーと端末に覚える内容に効く。どちらも写真の
// 並びは変えないので、プレビューは字のところだけ書き換える。
// メモは端末に覚えないので、打つたびに saveProfile() まで呼ぶ必要もない。
captionInput.addEventListener('input', ()=> updateCounter(renderText()));
[nameInput, xidInput].forEach(el=>
  el.addEventListener('input', ()=>{ renderText(); saveProfile(); }));

// XのIDに使えるのは英数字とアンダースコアだけ（X公式のユーザー名規則）。
// ＠は欄の外に出してあるので、打たれていたら余分。
function xidProblem(){
  const v = xidInput.value.trim();
  if(!v) return '';
  if(/[@＠]/.test(v)) return '@は不要です';
  if(!/^[A-Za-z0-9_]+$/.test(v)) return 'XのIDに使えるのは英数字とアンダースコア（_）だけです';
  return '';
}

// 作れない理由を並べる。空なら作れる。
// 作成は組を全部まとめて作るので、写真は全部の組ぶんを見る（名前とIDは共通）
function createProblems(){
  sheets[sheetIndex] = snapSheet();      // 控えを最新にしてから全部の組を見る
  const p = [];
  sheets.forEach((sheet, i)=>{
    const need = LAYOUTS.find(L=>L.id === sheet.layout).count;
    const missing = sheet.images.slice(0, need).filter(img=>!img).length;
    if(missing) p.push(sheets.length > 1
      ? `${i+1}枚目の写真があと${missing}枚必要です`
      : `写真があと${missing}枚必要です`);
  });
  if(!nameInput.value.trim()) p.push('名前を入力してください');
  const x = xidProblem();
  if(x) p.push('XのIDを直してください');
  return p;
}

// 押される前からエラーを出すと急かしているように見えるので、一度押されてから出す
let showErrors = false;
function updateStampState(){
  const p = createProblems();
  createBtn.classList.toggle('ready', p.length === 0);
  if(showErrors && !p.length) showErrors = false;
  createError.innerHTML = showErrors ? p.map(t=>`<span>${t}</span>`).join('') : '';
  nameInput.classList.toggle('bad', showErrors && !nameInput.value.trim());
  grid.classList.toggle('show-missing', showErrors);
  // IDの誤りは「打った内容が間違っている」話なので、作成を押す前でもその場で出す
  const x = xidProblem();
  xidError.textContent = x;
  xidInput.parentElement.classList.toggle('bad', !!x);
}

// -- 合成と、共有・ダウンロード --------------------------------------------

const resultOverlay = document.getElementById('resultOverlay');
const resultImg = document.getElementById('resultImg');
const stampDrop = document.getElementById('stampDrop');
const resultDownload = document.getElementById('resultDownload');
const resultShare = document.getElementById('resultShare');
const resultCopy = document.getElementById('resultCopy');
const copyArea = document.getElementById('copyArea');
const copyNote = document.getElementById('copyNote');
const resultCopyLabel = document.getElementById('resultCopyLabel');
const saveNote = document.getElementById('saveNote');
const shareError = document.getElementById('shareError');
const shareCaption = document.getElementById('shareCaption');
const shareCaptionRow = document.getElementById('shareCaptionRow');
const shareGroup = document.getElementById('shareGroup');
document.getElementById('resultClose').addEventListener('click', ()=> resultOverlay.classList.remove('open'));

// ダウンロードでも共有でも同じ名前で渡す
// 何枚作っても上書きにならないよう、作成した時刻を末尾に付ける（端末の時計で十分）。
// 組が2つ以上あるときは、そのあとに組の番号も付ける。作った順と投稿の順は別物なので
// （2枚目を先に作り直すこともある）、時刻だけだと並べ直したときに入れ替わる。
// Xに添付する順番は添付する人が決めるものなので、名前で見分けが付けば足りる
function outName(){
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return 'ryokozuki_' + d.getFullYear() + p(d.getMonth()+1) + p(d.getDate())
    + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds())
    + (sheets.length > 1 ? '_' + (sheetIndex + 1) : '') + '.jpg';
}
// 画像に添える文。送り先がXなら投稿欄に、LINEなどなら本文に入る。
// 名前は上のバーで読めるので渡さない。メモは画像に焼いた行を渡すが、枠の幅で折り返しただけの
// 改行は外して段落に戻す（そのまま渡すと、Xの細い画面で二重に折り返ってとても読みにくくなる）。
// 自分で入れた改行は残り、5行で切った結果も長さの上限も画像と一致する（TEXT_COLS の注記）。
function buildShareText({lines, text}){
  const paras = [];
  let i = 0;
  for(const para of text.split('\n')){
    if(i >= lines.length) break;           // 5行で切られて、その先の段落は画像に無い
    let s = lines[i++];
    while(i < lines.length && s.length < para.length) s += lines[i++];
    paras.push(s);
  }
  const body = paras.join('\n').trim();
  return body ? body + '\n' + BRAND : BRAND;
}
// 作成のたびに、そのとき画像に焼いた本文から作り直す。
// メモを共有するかの選択は、メモがあるときだけ出す（無ければ選ぶものが無い）。
// 共有そのものが使えない端末では、囲いごと出ないので気にしなくていい。
let shareText = BRAND;
function updateShareText(){
  shareText = buildShareText(metrics());
  shareCaptionRow.hidden = shareText === BRAND;
}

// dataURL から File を作る。iOS Safari は共有をタップの延長でしか開かないので、
// fetch(dataUrl) のような非同期を挟まず同期で作る。
function dataUrlToFile(dataUrl, name){
  const head = dataUrl.slice(0, dataUrl.indexOf(','));
  const type = head.slice(head.indexOf(':') + 1, head.indexOf(';'));
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, {type});
}

// この端末が「画像そのもの」を共有できるか。ファイルを渡さない canShare() は当てにならないので、
// 1バイトのJPEGで実際に訊く。Firefox や古いiOSはここで false になり、ダウンロードだけが出る。
const CAN_SHARE_FILES = (()=>{
  try{
    return !!(navigator.canShare && navigator.share
      && navigator.canShare({files:[new File([new Uint8Array(1)], 'ryokozuki.jpg', {type:'image/jpeg'})]}));
  }catch(e){ return false; }
})();

// iOSのSafariはダウンロードしても写真アプリには入らない（ファイルアプリ行き）。
// iPad は MacIntel を名乗るため触れる画面かで見分ける。
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// 共有が使えるならそれが主役。使えないならダウンロードが主役（iOSを除く）。
shareGroup.hidden = !CAN_SHARE_FILES;
// iOSではダウンロードを出さない。ファイルアプリ行きで写真アプリには入らないうえ、
// 古いiOSやアプリ内ブラウザでは押しても何も起きない。押しても目的に届かないため。
// 共有が使えるならそれで保存でき、使えないなら画像の長押しで保存する（下の案内文）
resultDownload.hidden = IS_IOS;
resultDownload.classList.toggle('ghost', CAN_SHARE_FILES);
// 案内文は、押せるものが「閉じる」だけになるiOSの共有なしのときだけ出す
saveNote.hidden = !(IS_IOS && !CAN_SHARE_FILES);

// スマホの共有はXのアプリまで文ごと届くが、PCの共有シートにXは並ばない（そもそも共有が
// 無いことも多い）。PCでは画像をダウンロードして投稿欄に置くことになるので、
// そこに貼る文だけを取れる道を別に用意する。
// 共有で届く組み合わせ（スマホ＋ファイルを共有できる）のときだけ、要らないので隠す。
const IS_MOBILE = IS_IOS || /Android/i.test(navigator.userAgent);
copyArea.hidden = IS_MOBILE && CAN_SHARE_FILES;

// クリップボードへ。navigator.clipboard は https でないと無いので、
// 使えなければ画面外の入力欄を選択して従来のやり方で写す。
async function copyToClipboard(text){
  try{
    await navigator.clipboard.writeText(text);
    return true;
  }catch(e){ /* 下の道で試す */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  // 画面に見せず、選択したときに画面が飛ばない位置に置く
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try{ ok = document.execCommand('copy'); }catch(e){ ok = false; }
  ta.remove();
  return ok;
}

// 押したことが分かるよう、ボタンの文字を少しの間だけ差し替える
const COPY_LABEL = 'メモをコピー';
let copyLabelTimer = 0;
function resetCopyLabel(){
  clearTimeout(copyLabelTimer);
  copyLabelTimer = 0;
  resultCopyLabel.textContent = COPY_LABEL;
}
resultCopy.addEventListener('click', async ()=>{
  shareError.textContent = '';
  // 共有に渡すのと同じ文（メモ＋ハッシュタグ）。メモが無ければハッシュタグだけ
  if(!await copyToClipboard(shareText)){
    resetCopyLabel();
    shareError.textContent = 'コピーできませんでした。メモの文をそのまま選んでコピーしてください。';
    return;
  }
  clearTimeout(copyLabelTimer);
  resultCopyLabel.textContent = 'コピーしました';
  copyLabelTimer = setTimeout(resetCopyLabel, 1600);
});

resultShare.addEventListener('click', async ()=>{
  // いま見ているものではなく、作った全部を渡す（組が1つならこれまでと同じ1枚）
  const files = shots.map(shot=>shot.file).filter(Boolean);
  if(!files.length) return;
  // メモを共有しない選択なら、これまでどおりハッシュタグだけを渡す。
  // 組が2つ以上でも渡す文は1つで、中身は1枚目のメモ（composeAll で作っている）
  const text = shareCaption.checked ? shareText : BRAND;
  // 文を受け取らない共有先もあるので、断られたら画像だけで開く
  const withText = {files, text};
  const data = text && navigator.canShare(withText) ? withText : {files};
  shareError.textContent = '';
  try{
    await navigator.share(data);
  }catch(err){
    // 共有シートを閉じただけ（AbortError）は失敗ではないので何も出さない
    if(err && err.name === 'AbortError') return;
    // iOSにダウンロードは無いので、そちらには長押しの道を案内する
    shareError.textContent = IS_IOS
      ? '共有できませんでした。画像を長押しして「写真に追加」を選んでください。'
      : '共有できませんでした。ダウンロードから保存してください。';
  }
});

// -- 出来上がり ------------------------------------------------------------

// 全部の組を作る。押印は組ごとに振り直す（同じ絵が並ぶと写しに見える）。
// iOS は共有をタップの延長でしか開かないので、共有のときに作るのではなく、
// ここで File まで作っておいて、共有では渡すだけにする。
// 投稿に添える文は1枚目のメモ（投稿は1つなので、組ごとのメモを並べても読めない）
function composeAll(){
  const back = sheetIndex, multi = sheets.length > 1, out = [];
  // コードに焼く日時はここで1回だけ取る。組ごとに取ると4枚作るあいだに秒をまたいで、
  // 同じ組なのに違う群になってしまう
  codeSec = codeNow();
  for(let i = 0; i < sheets.length; i++){
    if(multi) openSheet(i);
    rollStamp();
    if(i === 0) updateShareText();
    const shot = {name: outName()};
    // 押印を落とす演出は1枚目にだけ掛けるので、押す前の絵もそこだけ作る。
    // 押印の絵と、そのとき振った値（傾き・ずれ）もまるごと持っておく。ずれは metrics() が
    // 押印の位置を出すのに読むので、持たずに後で読むと最後の組の振れで落ちて絵とずれる
    if(i === 0 && !REDUCED_MOTION){
      shot.bare = compose(false);
      shot.stampArt = stampUrl();
      shot.stamp = stamp;
    }
    shot.dataUrl = compose();
    shot.file = CAN_SHARE_FILES ? dataUrlToFile(shot.dataUrl, shot.name) : null;
    out.push(shot);
  }
  if(multi) openSheet(back);
  return out;
}

// 出来上がりの表示。組が2つ以上あるときは、コマ送りで全部見て回れる。
// 共有はいま見ているものではなく、作った全部を渡す（ダウンロードは見ているもの）
let shots = [], shotIndex = 0;
function showShot(i, src){
  shotIndex = (i + shots.length) % shots.length;   // 端まで行ったら反対の端へ回る
  const shot = shots[shotIndex];
  resultDownload.href = shot.dataUrl;
  resultDownload.download = shot.name;
  shotAt.textContent = (shotIndex + 1) + " / " + shots.length;
  resultImg.src = src || shot.dataUrl;
}

// 組が2つ以上あるときは、ダウンロードもまとめて保存する。a を1つずつ作って押すだけ。
// 間を空けないと端末によっては2枚目以降が落ちる。ブラウザが「複数のファイルを
// ダウンロードしますか」と訊いてくることがあるが、そのときは画面に出ているので断らない
const DOWNLOAD_GAP = 150;
resultDownload.addEventListener('click', e=>{
  if(shots.length < 2) return;           // 1枚なら href のまま端末に任せる
  e.preventDefault();
  shots.forEach((shot, i)=> setTimeout(()=>{
    const a = document.createElement('a');
    a.href = shot.dataUrl;
    a.download = shot.name;
    a.click();
  }, i * DOWNLOAD_GAP));
});
shotPrev.addEventListener("click", ()=> showShot(shotIndex - 1));
shotNext.addEventListener("click", ()=> showShot(shotIndex + 1));

// コマ送りと注意書きは、組が2つ以上あるときだけ。共有できない端末には
// 共有の話をしても仕方がないので、そのときはダウンロードの話にする
function updateShotNote(){
  const multi = shots.length > 1;
  shotNav.hidden = !multi;
  // コピーできるのは1枚目のメモ（共有に渡す文と同じもの）。組が1つならそう断る必要もない
  copyNote.textContent = multi
    ? "PCで投稿される方はこちらから1枚目のメモをコピーできます"
    : "PCで投稿される方はこちらからメモをコピーできます";
  // 画像は全部出ていくがメモは1枚目のものだけ、という食い違いだけを断る。
  // 何枚出ていくかは見れば分かるし、メモが無ければ言うことも無い
  shotNote.hidden = !multi || shareText === BRAND;
  shotNote.textContent = "共有されるテキストは1枚目のメモのみです";
}


createBtn.addEventListener('click', ()=>{
  if(createProblems().length){
    showErrors = true;
    updateStampState();
    createBtn.animate([{transform:'rotate(-8deg) translateX(0)'},{transform:'rotate(-8deg) translateX(-4px)'},{transform:'rotate(-8deg) translateX(4px)'},{transform:'rotate(-8deg) translateX(0)'}],{duration:220});
    createError.scrollIntoView({block:'nearest', behavior:'smooth'});
    return;
  }
  // 押した瞬間に全部の組を作る。押印もここで押し直すので、プレビューと食い違わない
  shots = composeAll();
  updateShotNote();
  const first = shots[0];
  // 枠の高さは絵が出るまで 0。押印は割合で置くので、出てから落とし始める
  if(first.bare) resultImg.addEventListener("load", ()=> playStamp(first), {once: true});
  showShot(0, first.bare);
  shareError.textContent = '';
  // 前の画像でコピーした跡が残っていると、新しい画像の文を写したように見えてしまう
  resetCopyLabel();
  resultOverlay.classList.add('open');
});


// 出来上がりの上に押印を落とす。画像は押印を抜いた絵から始めて、演出が終わってから
// 押印入りに差し替える
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STAMP_MS = 360;   // 押印が下りてくるまで
// 演出で押印を置く場所。押印のずれ（dx・dy）は metrics() が読むので、
// いまの振れではなく、その絵を作ったときの振れに戻してから測る
function stampBox(shot){
  const now = stamp;
  stamp = shot.stamp;
  const m = metrics();
  stamp = now;
  return m;
}
function playStamp(shot){
  const m = stampBox(shot);
  stampDrop.src = shot.stampArt;
  stampDrop.style.left = pw(m, m.stampX - m.stampR); stampDrop.style.top = ph(m, m.stampY - m.stampR);
  stampDrop.style.width = pw(m, m.stampR*2); stampDrop.style.height = ph(m, m.stampR*2);
  stampDrop.hidden = false;
  const turn = `rotate(${shot.stamp.deg}deg)`;
  // 素の状態を「着いたところ」にしておく。animate は終わると素の状態へ戻るので、
  // ここを空のままにすると、最後の一瞬だけ回転していない押印が現れて二重に見える
  stampDrop.style.transform = turn;
  const hit = STAMP_MS*0.62;   // 当たる瞬間
  // 手が下りてきて、当たった瞬間に少し潰れて戻る
  stampDrop.animate([
    {transform: `${turn} scale(2.6)`, opacity: 0},
    {transform: `${turn} scale(1.08)`, opacity: 1, offset: 0.62},
    {transform: `${turn} scale(0.985)`, offset: 0.78},
    {transform: `${turn} scale(1)`},
  ], {duration: STAMP_MS, easing: 'cubic-bezier(.2,.75,.3,1)'});
  // 当たった衝撃で紙が跳ねる
  setTimeout(()=> resultImg.animate(
    [{transform:'translateY(0)'}, {transform:'translateY(4px)'}, {transform:'translateY(0)'}],
    {duration: 160, easing: 'ease-out'}), hit);
  // 差し替えは時計で待つ。アニメの finished で待つと、裏に回ったタブでは
  // アニメが止まったまま解決せず、押印を重ねただけの状態で残ってしまう。
  // 重ねを外すのは差し替えた絵が出てから。先に外すと一瞬だけ押印が消える
  setTimeout(()=>{
    // 演出の途中で別の組へ送られていたら、そちらの絵を上書きしない
    if(shots[shotIndex] !== shot){ stampDrop.hidden = true; return; }
    resultImg.addEventListener('load', ()=>{ stampDrop.hidden = true; }, {once: true});
    resultImg.src = shot.dataUrl;
  }, STAMP_MS);
}

// 半券の右端にコードを敷く。1列ぶんのマスを上から下へ並べ、同じ値が続くところは
// 1本の帯にまとめて描く（マスの隙間を空けるとチェッカー模様に見えてしまう）
function drawCode(ctx, m){
  const lay = Math.max(0, LAYOUTS.findIndex(L => L.id === m.L.id));
  const bits = codePayload(codeSec, codeWho(m.who), sheetIndex + 1, lay);
  ctx.fillStyle = codeColor(CODE.delta);
  for(let cx = 0; cx < CODE.cols; cx++){
    // 2列で1組なので、偶数列が前半・奇数列が後半を持つ
    const half = (cx % 2) ? bits.slice(CODE_DATA) : bits.slice(0, CODE_DATA);
    const col = [...CODE_START, ...half.map((v, k) => v ^ codeWhiten(cx, k)), ...CODE_STOP];
    let cy = 0;
    while(cy < CODE.rows){
      if(!col[cy]){ cy++; continue; }
      let end = cy; while(end < CODE.rows && col[end]) end++;
      ctx.fillRect(m.codeX + cx*m.codeColW, m.codeY + cy*m.codeStep,
                   m.codeColW, (end - cy)*m.codeStep);
      cy = end;
    }
  }
}

function compose(withStamp = true){
  const canvas = document.getElementById('workCanvas');
  const ctx = canvas.getContext('2d');
  const m = metrics();
  canvas.width = m.W; canvas.height = m.H;

  // 台紙は上のバーと同じ青。その上に紙のカードを角丸で置く
  ctx.fillStyle = C.blue;
  ctx.fillRect(0,0,m.W,m.H);
  ctx.fillStyle = C.paper;
  roundRectPath(ctx, m.card.x, m.card.y, m.card.w, m.card.h, m.cardR);
  ctx.fill();

  drawTopBar(ctx, m);

  for(let i=0; i<m.count; i++){
    const r = cellRect(m, i);
    // 全体を見せる場合はマス目を埋めきらないので、余りを先に塗っておく
    if(m.fits[i] === 'contain'){
      ctx.fillStyle = C.matte;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    drawImageIn(ctx, state.images[i], r.x, r.y, r.w, r.h, m.fits[i], state.focal[i], state.zoom[i]);
  }

  // ミシン目。長さ0の破線に丸い端を付けると点になる（＝穴の列）。
  // 位相はプレビューの敷き詰めに合わせて半個ぶん進める
  ctx.save();
  ctx.strokeStyle = C.blue;
  ctx.lineCap = 'round';
  ctx.lineWidth = m.perfDot;
  ctx.setLineDash([0, m.perfStep]);
  ctx.lineDashOffset = -m.perfStep/2;
  ctx.beginPath();
  ctx.moveTo(m.card.x, m.perfY); ctx.lineTo(m.card.x + m.card.w, m.perfY);
  ctx.stroke();
  ctx.restore();

  // 両端の切り欠き。台紙と同じ青で塗るので、紙が丸く抜けて見える
  ctx.fillStyle = C.blue;
  for(const x of [m.card.x, m.card.x + m.card.w]){
    ctx.beginPath(); ctx.arc(x, m.perfY, m.notchR, 0, Math.PI*2); ctx.fill();
  }

  // 本文（確保した矩形の左上から積む。文字が短くても位置は動かさない）
  ctx.fillStyle = C.ink;
  ctx.font = FONT(500, m.textSize);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  m.lines.forEach((line, n)=> ctx.fillText(line, m.textX, m.textY + m.lineH*n + m.lineH/2, m.textW));

  // 並び順のコード。押印より先に描く（押印は上に乗ってよい）
  drawCode(ctx, m);

  // 押印。プレビューと同じ絵を、同じ角度で置く。
  // 押す演出のために、押印だけ抜いた絵も同じ関数から出せるようにしてある
  if(withStamp){
    ctx.save();
    ctx.translate(m.stampX, m.stampY);
    ctx.rotate(stamp.deg*Math.PI/180);
    ctx.drawImage(stampImage(), -m.stampR, -m.stampR, m.stampR*2, m.stampR*2);
    ctx.restore();
  }

  // Xは5MB超を受け付けず、2048²の写真をPNGで出すと簡単に超える。
  // そのうえX側でどのみちJPEG(q85)に再変換されるので、PNGで出す意味がない。
  return canvas.toDataURL('image/jpeg', 0.92);
}

// 角丸の矩形。ctx.roundRect は iOS 16.4 より前で無いので、arcTo で組む
function roundRectPath(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y,     x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x,     y + h, r);
  ctx.arcTo(x,     y + h, x,     y,     r);
  ctx.arcTo(x,     y,     x + w, y,     r);
  ctx.closePath();
}

// 上のバー。背景は台紙の青がそのまま出るので、ここでは字とアイコンだけ置く
function drawTopBar(ctx, m){
  const cy = m.barH/2 + m.barTextY, gap = Math.round(m.barFont*0.45);
  ctx.textBaseline = 'middle';

  // 右端のハッシュタグを先に置き、残りを名前に割り当てる
  let hashW = 0;
  if(BRAND){
    ctx.font = FONT(900, m.barFont);
    hashW = trackedWidth(ctx, BRAND, m.barFont*0.12);
    ctx.fillStyle = C.onBlue;
    ctx.textAlign = 'right';
    drawTracked(ctx, BRAND, m.W - m.outerBar, cy, m.barFont*0.12, 'right');
  }

  // アイコンは未選択でも枠を確保する（人型を薄く置く）
  const ar = m.avatarD/2, acx = m.outerBar + ar;
  ctx.save();
  ctx.beginPath();
  ctx.arc(acx, cy, ar, 0, Math.PI*2);
  ctx.clip();
  if(m.who.avatar){
    drawImageIn(ctx, m.who.avatar, m.outerBar, cy - ar, m.avatarD, m.avatarD, 'cover', {x:0.5, y:0.5});
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(m.outerBar, cy - ar, m.avatarD, m.avatarD);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(acx, cy - ar*0.18, ar*0.30, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(acx, cy + ar*0.62, ar*0.46, Math.PI, 0); ctx.fill();
  }
  ctx.restore();
  let x = m.outerBar + m.avatarD + gap;
  ctx.textAlign = 'left';
  const idText = m.who.xid ? '@' + m.who.xid : '';
  ctx.font = FONT(400, m.whoFont);
  const idW = idText ? ctx.measureText(idText).width + gap : 0;
  const room = (m.W - m.outerBar - hashW - m.barFont) - x - idW;
  const name = fitName(m.who.name, FONT(700, m.whoFont), room);
  if(name){
    ctx.font = FONT(700, m.whoFont);
    ctx.fillStyle = C.onBlue;
    ctx.fillText(name, x, cy);
    x += ctx.measureText(name).width + gap;
  }
  if(idText){
    ctx.font = FONT(400, m.whoFont);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(idText, x, cy);
  }
}

// canvas には字間の指定が無いので、1文字ずつ置いて詰める。
// かなは字面が全角の枠より細く（き は左右に 0.15em ずつ引っ込んでいる）、漢字と
// 同じだけ空けるとそこだけ穴が空いて見える。隣がかなの所は送りを足さない
const KANA = /[ぁ-ゟァ-ー]/;
const trackAt = (a, b, tracking)=> (KANA.test(a) || KANA.test(b)) ? 0 : tracking;

// drawTracked と同じ刻みで測った、字間ぶんを含む幅
function trackedWidth(ctx, text, tracking){
  const chars = [...text];
  return chars.reduce((w,ch,i)=> w + ctx.measureText(ch).width + (i < chars.length-1 ? trackAt(ch, chars[i+1], tracking) : 0), 0);
}

function drawTracked(ctx, text, x, y, tracking, align){
  const chars = [...text];
  let cx = align === 'right' ? x - trackedWidth(ctx, text, tracking) : x;
  ctx.textAlign = 'left';
  chars.forEach((ch, i)=>{
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + trackAt(ch, chars[i+1] || '', tracking);
  });
}


// cover = セルを埋めて溢れた分を切る / contain = 全体が入るまで縮めて余白を残す
// プレビューは background-size / background-position で同じことをしているので見た目が一致する
function drawImageIn(ctx, img, x, y, w, h, fit, focal, zoom = 1){
  const ir = img.width / img.height;
  const tr = w / h;
  if(fit === 'contain'){
    const dw = ir > tr ? w : h*ir;
    const dh = ir > tr ? w/ir : h;
    ctx.drawImage(img, x + (w-dw)/2, y + (h-dh)/2, dw, dh);
    return;
  }
  let sw, sh;
  if(ir > tr){ sh = img.height; sw = sh*tr; }
  else       { sw = img.width;  sh = sw/tr; }
  sw /= zoom; sh /= zoom;   // 拡大するほど切り出す範囲は狭くなる
  ctx.drawImage(img, (img.width-sw)*focal.x, (img.height-sh)*focal.y, sw, sh, x, y, w, h);
}

loadProfile();
// 日付は今日を初期値に（旅行の日付に変えられるよう入力欄にしてある）
renderControls();
renderPreview();
updateCounter();

// 押印は一度描いた絵を使い回すので、Webフォントが届く前に焼くと
// 代替フォントのまま固定されてしまう。届いたら捨てて描き直す。
if(document.fonts && document.fonts.ready){
  // 入力欄の幅もフォント待ち。スクロールバーの出方が変わる端末では、
  // 最初に測った値が古くなっていることがある。
  document.fonts.ready.then(()=>{ stampCache = null; renderPreview(); fitCaptionWidth(); });
}

// -- 調整用: ?lab を付けて開くと、台紙のふちと角丸をスライダーで動かせる --------
// 決まった値は FRAME に書き写す。普通に開いたときは何も出ず、出力にも影響しない。
// -- 調整用スライダーの入り口 ----------------------------------------------
// 重要：スライダーは FRAME を書き換えるので、プレビューだけでなく**出力画像も変わる**。
// プレビューと出力を食い違わせないためにわざとそうしてある（見た絵がそのまま出ないと、
// 数値を決める道具として使えない）。裏を返すと、公開サイトで誰でも開けてしまうと、
// 参加者が知らないうちに規格外の寸法で画像を作れてしまう。
//
// そこで入り口を場所で分ける：
//   公開サイト（https）… ?lab / #lab を自分で打った人だけ。キーも記憶も無し
//   手元（file:// ・localhost・エディタの data: プレビュー）… Shift+L と記憶も使える
// 手元で緩めているのは、エディタの埋め込みプレビューがページを data: URL として配り、
// クエリもハッシュも localStorage も使えなくなって ?lab が毎回落ちるため。
const DEV = location.protocol !== 'https:';
const LAB_KEY = 'yonkoma.lab';
const labStored = v =>{
  if(!DEV) return false;
  try{ if(v === undefined) return localStorage.getItem(LAB_KEY) === '1';
       v ? localStorage.setItem(LAB_KEY, '1') : localStorage.removeItem(LAB_KEY); }catch(e){}
  return false;
};
if(new URLSearchParams(location.search).has('lab') || location.hash === '#lab' || labStored()){
  buildLab();
}

// 文字を打っている最中は効かせない（メモに L を打てなくなるため）
if(DEV) addEventListener('keydown', e=>{
  if(e.key !== 'L' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  e.preventDefault();
  LAB ? closeLab() : buildLab();
});

function closeLab(){
  LAB = false;
  labStored(false);
  document.querySelector('.lab')?.remove();
  renderPreview();
}

function buildLab(){
  if(document.querySelector('.lab')) return;   // 二重に作らない
  LAB = true;
  labStored(true);
  const box = document.createElement('div');
  box.className = 'lab';
  // 出力もこの値になることは、開いている人に必ず見えるところに書いておく
  box.innerHTML = '<b>台紙のふち・余白・形</b>' +
    '<p class="lab-warn">動かすと<b>出力画像もこの値で出ます</b>。' +
    '決めた値はコードに書き写してください（この画面の値は保存されません）</p>';
  // [FRAME のキー, 見出し, 上限, 下限（省略時は0）]
  const rows = [['top','ふち 上',120], ['side','ふち 左右',120], ['bottom','ふち 下',120],
                ['photoTop','写真 上',150], ['photoSide','写真 左右',150], ['photoBottom','写真 下',150],
                ['textTop','メモ 上',150], ['textLeft','メモ 左',150],
                ['textRight','メモ 右',300], ['textBottom','メモ 下',150],
                ['stampPad','押印',150],
                ['barSide','バーの字 左右',150], ['barTextY','バーの字 上下',60,-60],
                ['radius','角丸',200], ['notch','切り欠き',60]];
  const base = {...FRAME};   // 各行の「戻す」が返す先。パネルを作った時点の値
  const knobs = rows.map(([key, label, max, min = 0])=>{
    const row = document.createElement('label');
    const out = document.createElement('output');
    const sl = document.createElement('input');
    Object.assign(sl, {type:'range', min, max, step:1, value:FRAME[key]});
    out.textContent = FRAME[key];
    const put = v =>{
      FRAME[key] = v; sl.value = v; out.textContent = v;
      row.classList.toggle('moved', v !== base[key]);
      renderPreview();
      showLabInfo();
    };
    sl.addEventListener('input', ()=> put(+sl.value));
    // 行ごとの戻し。触った行だけ目立たせて、その1つだけ元に戻せるようにする
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'undo';
    undo.textContent = '⟲';
    undo.title = `${label} を ${base[key]} に戻す`;
    undo.addEventListener('click', e=>{ e.preventDefault(); put(base[key]); });
    row.append(Object.assign(document.createElement('span'), {textContent:label}), sl, out, undo);
    box.appendChild(row);
    return {key, sl, out, row, put};
  });
  const info = document.createElement('p');
  box.appendChild(info);
  const foot = document.createElement('div');
  foot.className = 'lab-foot';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'すべて元に戻す';
  reset.addEventListener('click', ()=> knobs.forEach(k=> k.put(base[k.key])));
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '閉じる';
  close.addEventListener('click', closeLab);
  foot.append(reset, close,
    Object.assign(document.createElement('small'), {textContent:'Shift+L で開閉'}));
  box.appendChild(foot);
  grid.after(box);   // プレビューの直後。カードの後ろだとメモの下に出てしまう
  renderPreview();   // 押印の可動域を出すために描き直す

  // 写真がどれだけ小さくなるかを数字で出す。見るのは areaW×photoH（写真に使える領域）で、
  // レイアウトごとに変わる実際の塊（blockW×blockH）ではない。
  // 比べる相手は搭乗券デザインにする前（台紙も角丸も無く、紙の端から中身まで一律35だったころ）の
  // 1978×1352。FRAME の余白を 上下左右15＋写真20/メモ20、写真の下とメモの上を42にすると再現できる
  const WAS = {w:1978, h:1352};
  function showLabInfo(){
    const m = metrics();
    const d = (v, was)=> (v >= was ? '+' : '') + ((v - was)/was*100).toFixed(1) + '%';
    const 揃い = m.outer === m.outerText ? '' : `／ 写真と左端が ${Math.abs(m.outer - m.outerText)}px ずれ`;
    // 切り欠きは頭打ちにしていないので、上下の空きを食い破ったらここで知らせる。
    // video.html の切り出し下端（perfY - notchR）が写真に食い込むのが実害
    const 警告 = [];
    // 切り欠きは横にも notchR しか届かないので、写真そのものに当たるのは
    // 左右の余白が浅いときだけ。実害が出るのは video.html の切り出しのほう
    if(m.notchR > m.photoBottom)
      警告.push(`video.html の切り出しが写真を ${m.notchR - m.photoBottom}px 削る（切り欠き ${m.notchR} > 写真の下 ${m.photoBottom}）`);
    if(m.card.x + m.notchR > m.x0)
      警告.push(`切り欠きが写真の角に掛かる（左右の余白をあと ${Math.ceil(m.card.x + m.notchR - m.x0)}px）`);
    if(m.notchR > m.textTop) 警告.push(`切り欠きがメモの行に届く（切り欠き ${m.notchR} > メモの上 ${m.textTop}）`);
    if(m.stampLeft > m.W - m.outerStamp) 警告.push('メモが押印の場所を使い切っている');
    // バーの字は高さの計算に入れていないので、動かしすぎるとバーからはみ出す
    if(Math.abs(m.barTextY) > (m.barH - m.avatarD)/2)
      警告.push(`バーの字がバーからはみ出す（余裕 ±${Math.floor((m.barH - m.avatarD)/2)}px）`);
    info.innerHTML =
      `写真の領域 <b>${m.areaW}×${m.photoH}</b>（搭乗券にする前 ${WAS.w}×${WAS.h} 比 ` +
      `${d(m.areaW,WAS.w)} / ${d(m.photoH,WAS.h)}）<br>` +
      `メモ ${m.textSize}px・幅${m.textW}（${m.textX}〜${m.textX + m.textW}）${揃い}<br>` +
      `ミシン目 ${m.perfY}（写真の下${m.photoBottom} ／ メモの上${m.textTop}）<br>` +
      `押印 r${m.stampR}・左端${Math.round(m.stampLeft)} ／ ` +
      `青の見える高さ 上${m.card.y} 下${m.H - (m.card.y+m.card.h)} ／ 切り欠き r${m.notchR}<br>` +
      (警告.length ? `<em>⚠ ${警告.join(' ／ ')}</em><br>` : '') +
      `<code>FRAME = {top:${FRAME.top}, side:${FRAME.side}, bottom:${FRAME.bottom}, ` +
      `photoTop:${FRAME.photoTop}, photoSide:${FRAME.photoSide}, photoBottom:${FRAME.photoBottom}, ` +
      `textTop:${FRAME.textTop}, textLeft:${FRAME.textLeft}, textRight:${FRAME.textRight}, ` +
      `textBottom:${FRAME.textBottom}, ` +
      `stampPad:${FRAME.stampPad}, barSide:${FRAME.barSide}, barTextY:${FRAME.barTextY}, ` +
      `radius:${FRAME.radius}, notch:${FRAME.notch}}</code>` +
      // video.html は切り出し範囲をこの数値で持っているので、ここに出して写せるようにする
      `<code>video.html: PHOTO_BOTTOM = ${m.perfY - m.notchR}/2048 ／ ` +
      `PHOTO_LEFT = ${m.card.x}/2048 ／ PHOTO_RIGHT = ${m.card.x + m.card.w}/2048</code>`;
  }
  showLabInfo();
}

// -- 動画作成ツールへの入り口 ----------------------------------------------

// フッターの著作権表示が video.html へのリンクになっている。その手前には Cloudflare
// Access が掛かっていて、押すと集会のツールとは似ても似つかない認証画面がいきなり出る。
// 著作権表示のつもりで押した人がそこに放り出されないよう、行くかどうかを一度だけ訊く。
// 主役は「戻る」側。ここへ来る人の多くは、行くつもりで押していないため。
//
// リンクは href を持ったまま残してある。JSが動かない端末では、この確認が出ないかわりに
// ふつうのリンクとして video.html へ移動する（行けなくなるよりは通したほうがいい）。
const videoLink = document.getElementById('videoLink');
const videoOverlay = document.getElementById('videoOverlay');
const videoBack = document.getElementById('videoBack');
const videoGo = document.getElementById('videoGo');
videoLink.addEventListener('click', e=>{
  // 別のタブや窓で開こうとしている人は、そのまま行かせる（中クリックはそもそも
  // click ではなく auxclick なので、ここに来ずに素通りする）
  if(e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  videoOverlay.classList.add('open');
  videoBack.focus();   // 主役に焦点を当てる。Enter を叩けば戻る側になる
});
videoBack.addEventListener('click', ()=> videoOverlay.classList.remove('open'));

// 検証コードは指定されたときだけ読み込む。通常の script なので file:// でも動く。
if(new URLSearchParams(location.search).has('selftest')){
  const testScript = document.createElement('script');
  testScript.src = new URL('index.selftest.js', document.currentScript.src).href;
  testScript.onerror = ()=> console.error('自己テストを読み込めませんでした');
  document.body.appendChild(testScript);
}
