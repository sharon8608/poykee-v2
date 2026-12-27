// Regression: Turbopack's ICO decoder requires the embedded PNGs to be RGBA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('favicon ICO stores valid 32-bit RGBA PNG frames', () => {
  const ico = readFileSync(new URL('../src/app/favicon.ico', import.meta.url));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  const count = ico.readUInt16LE(4);
  assert.equal(count, 4);
  const dimensions = [];
  const signature = Buffer.from([137,80,78,71,13,10,26,10]);
  for (let i = 0; i < count; i++) {
    const e = 6 + 16*i;
    const width = ico[e] || 256, height = ico[e+1] || 256;
    const length = ico.readUInt32LE(e+8), offset = ico.readUInt32LE(e+12);
    assert.equal(ico.readUInt16LE(e+6), 32);
    assert.ok(length >= 33 && offset >= 6+16*count && offset+length <= ico.length);
    const png = ico.subarray(offset, offset+length);
    assert.deepEqual(png.subarray(0,8), signature);
    assert.equal(png.toString('ascii',12,16), 'IHDR');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
    assert.equal(png[24], 8); // bit depth
    assert.equal(png[25], 6); // PNG colour type RGBA
    dimensions.push(width);
  }
  assert.deepEqual(dimensions.sort((a,b)=>a-b), [16,32,48,64]);
});
