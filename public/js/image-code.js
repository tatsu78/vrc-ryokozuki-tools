// DOMに依存しない共有コード。通常のscriptとして両ページの本体より先に読み込む。
const ImageCode = (()=>{
// -- 並び順のコード --------------------------------------------------------
// Xに投稿するとファイル名もEXIFも消えるので、何枚目かは絵そのものに描くしかない。
// 半券の右端に縦向きのPDF417風のコードを敷く。video.html が同じ決まりで読むので、
// このファイルで書き込み・読み取りの形式を一元管理する。
//
// 2列で1組。1列34マスなので1組68ビット。右の4列は押印が絶対に届かないので、
// そこに1組ぶんが必ず残る。左の2列は押印が乗ってよい2組目で、読めたら儲けもの。
const CODE = Object.freeze({
  colW: 16, step: 8, cols: 6, rows: 46,   // 2048px 出力での実寸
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
  start: Object.freeze([3,1,1,1]),
  stop: Object.freeze([2,1,1,1,1]),
  epoch: Date.UTC(2026, 0, 1),            // 日時はここからの経過秒（30ビットで34年ぶん）
});
// 太さの列（バー・空き・バー…）をマスの列に開く
const runsToBits = a => a.flatMap((n, k) => Array(n).fill(k % 2 ? 0 : 1));
const CODE_START = Object.freeze(runsToBits(CODE.start));
const CODE_STOP = Object.freeze(runsToBits(CODE.stop));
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
// 版3 ＋ 日時30 ＋ 人8 ＋ 何枚目か2 ＋ レイアウト2 ＋ CRC16
function codeParse(d){
  const get = (o, n) => { let v = 0; for(let k = 0; k < n; k++) v = v*2 + d[o+k]; return v; };
  if(crc16(d.slice(0, 45)) !== get(45, 16)) return null;
  if(get(0, 3) !== 1) return null;             // 知らない版は読まない
  return {sec:get(3, 30), who:get(33, 8), i:get(41, 2) + 1, lay:get(43, 2)};
}

return Object.freeze({spec: CODE, start: CODE_START, stop: CODE_STOP, dataSize: CODE_DATA,
  codeWhiten, crc16, codeWho, codePayload, codeParse});
})();
