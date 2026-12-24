/**
 * Build client.js from the source parts.
 *
 *   node tools/build.js
 *
 * Concatenates every src/NN-*.js part in name order, substitutes the packed
 * geometry (src/geom-data.js) for the /*@GEOM@*\/ marker, and writes client.js.
 * Also regenerates the single-file standalone page in standalone/.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'client.js');
const GEOM = path.join(SRC, 'geom-data.js');
const MARKER = '/*@GEOM@*/';

function readParts() {
  const names = fs.readdirSync(SRC)
    .filter(function (n) { return /^\d\d-.*\.js$/.test(n); })
    .sort();
  if (!names.length) throw new Error('no src/NN-*.js parts found');
  return names.map(function (n) { return { name: n, text: fs.readFileSync(path.join(SRC, n), 'utf8') }; });
}

function main() {
  const parts = readParts();
  const geom = fs.existsSync(GEOM) ? fs.readFileSync(GEOM, 'utf8') : '';
  let out = '';
  let placed = false;
  for (const part of parts) {
    let text = part.text;
    if (text.indexOf(MARKER) >= 0 && geom) {
      text = text.split(MARKER).join(geom);
      placed = true;
    }
    out += text;
  }
  if (!placed) console.log('note: no packed geometry - the airframe is generated in code');
  if (/[\u0080-\u00ff]/.test('')) { /* no-op: keep the check below meaningful */ }
  fs.writeFileSync(OUT, out, 'utf8');
  const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(0);
  console.log('wrote client.js  ' + kb + ' KB  from ' + parts.length + ' parts');

  const standalone = path.join(__dirname, 'build-standalone.cjs');
  if (fs.existsSync(standalone)) {
    require(standalone);
  }
}

main();
