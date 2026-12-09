/**
 * Build the single-file standalone page: standalone/flying-sailboat.html
 *
 *   node tools/build-standalone.cjs
 *
 * Inlines React, the client module and a shim for the DSH module loader, so the
 * page runs from file:// with no network access. With ?probe=1 it appends a
 * machine-readable report for the headless browser check.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const VENDOR = path.join(__dirname, 'vendor');
const CLIENT = path.join(ROOT, 'client.js');
const OUT = path.join(ROOT, 'standalone', 'flying-sailboat.html');
const TPL = path.join(__dirname, 'standalone-template.html');

function main() {
  const client = fs.readFileSync(CLIENT, 'utf8');
  const react = fs.readFileSync(path.join(VENDOR, 'react.production.min.js'), 'utf8');
  const reactDom = fs.readFileSync(path.join(VENDOR, 'react-dom.production.min.js'), 'utf8');
  let tpl = fs.readFileSync(TPL, 'utf8');
  if (tpl.indexOf('/*@CLIENT@*/') < 0) throw new Error('template is missing the client marker');
  tpl = tpl.replace('/*@REACT@*/', function () { return react; });
  tpl = tpl.replace('/*@REACTDOM@*/', function () { return reactDom; });
  tpl = tpl.replace('/*@CLIENT@*/', function () { return client; });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, tpl, 'utf8');
  console.log('wrote standalone/flying-sailboat.html  ' + (Buffer.byteLength(tpl, 'utf8') / 1024).toFixed(0) + ' KB');
}

main();
