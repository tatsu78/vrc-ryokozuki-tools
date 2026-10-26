// DOMに依存しない共有コード。通常のscriptとして両ページの本体より先に読み込む。
const ImageCode = (()=>{
// 並び順コードの共通形式。2列で68ビットを持ち、6列に同じ内容を3組描く。
// 描画位置と押印を避ける範囲は各ページで管理する。仕様: docs/design.md「並び順コード」。
const CODE = Object.freeze({
  colW: 16, step: 8, cols: 6, rows: 46,   // 2048px 出力での実寸
  // 上下は非対称の6マスのマーカー。未知の画像や向きの違いを検出するため鏡にしない。
  start: Object.freeze([3,1,1,1]),
  stop: Object.freeze([2,1,1,1,1]),
  epoch: Date.UTC(2026, 0, 1),            // 日時はここからの経過秒（30ビットで34年ぶん）
});
// 太さの列（バー・空き・バー…）をマスの列に開く
const runsToBits = a => a.flatMap((n, k) => Array(n).fill(k % 2 ? 0 : 1));
const CODE_START = Object.freeze(runsToBits(CODE.start));
const CODE_STOP = Object.freeze(runsToBits(CODE.stop));
const CODE_DATA = CODE.rows - CODE_START.length - CODE_STOP.length;   // 1列ぶんのマス

// 同じ内容の反復が横縞にならないよう、列ごとにXORする。復号時も同じ値を使う。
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
// v1の保護対象は61ビット、残り7ビットは予備。総枚数は持たず、組番号だけを保存する。
function codePayload(sec, who8, i, lay){
  const d = [], put = (v, n) => { for(let k = n-1; k >= 0; k--) d.push((v >>> k) & 1); };
  put(1, 3); put(sec, 30); put(who8, 8); put(i - 1, 2); put(lay, 2);
  put(crc16(d), 16);
  while(d.length < CODE_DATA*2) d.push(0);
  return d;
}
// v1をCRC照合して読む。ビット配置は codePayload() と対。
function codeParse(d){
  const get = (o, n) => { let v = 0; for(let k = 0; k < n; k++) v = v*2 + d[o+k]; return v; };
  if(crc16(d.slice(0, 45)) !== get(45, 16)) return null;
  if(get(0, 3) !== 1) return null;             // 知らない版は読まない
  return {sec:get(3, 30), who:get(33, 8), i:get(41, 2) + 1, lay:get(43, 2)};
}

return Object.freeze({spec: CODE, start: CODE_START, stop: CODE_STOP, dataSize: CODE_DATA,
  codeWhiten, crc16, codeWho, codePayload, codeParse});
})();
