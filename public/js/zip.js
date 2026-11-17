// ZIP32 / STORE。画像のバイト列をそのまま格納し、ヘッダーだけを組み立てる。
const zipCrcTable = Uint32Array.from({length:256}, (_, n)=>{
  for(let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

async function imageZip(entries){
  const limit = 0xffffffff;
  const tooLarge = 'ZIPに入れる画像が多すぎるか、合計サイズが大きすぎます。画像を分けて保存してください。';
  if(entries.length >= 0xffff) throw new Error(tooLarge);
  const chunks = [], directory = [], used = new Set();
  let offset = 0, directorySize = 0;
  const encoder = new TextEncoder();
  for(const {file, name: inputName} of entries){
    // ZIP内では画像を直下に置き、展開先でパスとして解釈される文字を置き換える。
    const name = inputName.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'image';
    const lastDot = name.lastIndexOf('.');
    const dot = lastDot > 0 ? lastDot : name.length;
    let unique = name;
    for(let n = 2; used.has(unique.toLowerCase()); n++) unique = name.slice(0, dot) + '-' + n + name.slice(dot);
    used.add(unique.toLowerCase());
    const filename = encoder.encode(unique);
    const local = new DataView(new ArrayBuffer(30));
    const central = new DataView(new ArrayBuffer(46));
    const nextOffset = offset + local.byteLength + filename.length + file.size;
    directorySize += central.byteLength + filename.length;
    if(nextOffset + directorySize + 22 >= limit) throw new Error(tooLarge);

    let crc = 0xffffffff;
    for(const byte of new Uint8Array(await file.arrayBuffer())) crc = (crc >>> 8) ^ zipCrcTable[(crc ^ byte) & 255];
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);       // 展開に必要な ZIP バージョン 2.0
    local.setUint16(6, 0x0800, true);   // UTF-8
    local.setUint16(12, 0x0021, true); // DOS 日付の最小値（1980-01-01）
    local.setUint32(14, crc ^ 0xffffffff, true);
    local.setUint32(18, file.size, true);
    local.setUint32(22, file.size, true);
    local.setUint16(26, filename.length, true);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4, 26));
    central.setUint32(42, offset, true);
    chunks.push(local.buffer, filename, file);
    directory.push(central.buffer, filename);
    offset = nextOffset;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end.buffer], {type:'application/zip'});
}
