const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../public/js/image-code.js'), 'utf8');
const codec = vm.runInNewContext(source + '\nImageCode;');
// 共通化前の実装が出力したビット列。実装から再生成せず、保存済み画像との互換性を守る。
const fixtures = require('./image-code-v1.json');

test('既存のv1コードと同じビット列を生成し、既存コードを読み戻す', ()=>{
  for(const {args, bits} of fixtures){
    assert.equal(codec.codePayload(...args).join(''), bits);
    const [sec, who, i, lay] = args;
    assert.deepEqual({...codec.codeParse([...bits].map(Number))}, {sec, who, i, lay});
  }
});

test('保護対象61ビットのどの1ビットが壊れても拒否する', ()=>{
  for(const {bits} of fixtures) for(let k = 0; k < 61; k++){
    const broken = [...bits].map(Number);
    broken[k] ^= 1;
    assert.equal(codec.codeParse(broken), null, `bit ${k}`);
  }
});

test('CRCが正しくても未知の版は読まない', ()=>{
  const bits = [...fixtures[1].bits].map(Number);
  bits.splice(0, 3, 0, 1, 0);
  const crc = codec.crc16(bits.slice(0, 45));
  for(let k = 0; k < 16; k++) bits[45+k] = (crc >>> (15-k)) & 1;
  assert.equal(codec.codeParse(bits), null);
});

test('CRC-16/CCITT-FALSEの既知値', ()=>{
  const bits = [...Buffer.from('123456789')].flatMap(v =>
    Array.from({length:8}, (_,k) => (v >>> (7-k)) & 1));
  assert.equal(codec.crc16(bits), 0x29b1);
});
