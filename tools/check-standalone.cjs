/**
 * Real-browser check of the standalone page (Microsoft Edge, headless).
 *
 *   node tools/check-standalone.cjs
 *
 * Reads the ?probe=1 report out of the DOM, asserts on it, and captures a
 * screenshot of the panel plus one of the raw 3D view for visual review.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.dirname(__dirname);
const PAGE = path.join(ROOT, 'standalone', 'flying-sailboat.html');
const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].find(function (p) { return fs.existsSync(p); });

let checks = 0, failures = 0;
function ok(cond, label, extra) {
  checks++;
  if (cond) return;
  failures++;
  console.log('FAIL  ' + label + (extra !== undefined ? '  -> ' + extra : ''));
}

if (!EDGE) { console.log('SKIP: Edge not found'); process.exit(0); }
if (!fs.existsSync(PAGE)) { console.log('FAIL: run tools/build-standalone.cjs first'); process.exit(1); }

const profile = path.join(ROOT, 'standalone', '_check-profile');
const url = 'file:///' + PAGE.replace(/\\/g, '/');
const baseArgs = [
  '--headless=new',
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--disable-gpu-sandbox',
  '--no-first-run',
  '--allow-file-access-from-files',
  '--user-data-dir=' + profile,
];

function run(args) {
  return execFileSync(EDGE, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 });
}

let dom = '';
try {
  dom = run(baseArgs.concat(['--virtual-time-budget=12000', '--dump-dom', url + '?probe=1']));
} catch (err) {
  console.log('FAIL: edge run threw: ' + (err && err.message));
  process.exit(1);
}

const m = dom.match(/<textarea[^>]*id="probe"[^>]*>([\s\S]*?)<\/textarea>/);
if (!m) {
  console.log('FAIL: the page never produced its probe report');
  const boot = dom.match(/class="boot-error"[^>]*>([\s\S]{0,400})</);
  if (boot) console.log('  boot: ' + boot[1].replace(/\s+/g, ' '));
  process.exit(1);
}
const probe = m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const f = {};
probe.split(/\r?\n/).forEach(function (line) {
  const i = line.indexOf(': ');
  if (i > 0) f[line.slice(0, i).trim()] = line.slice(i + 2).trim();
});

ok(f.standalone === 'true', 'page identified itself as the standalone build', f.standalone);
ok(f.spec === 'true', 'client module loaded by the shim', f.spec);
ok(f.panel === 'true', 'main panel registered', f.panel);
ok(f.rendered === 'true', 'panel rendered', f.rendered);
ok(Number(f.nodes) > 120, 'panel DOM populated', f.nodes + ' nodes');
ok(/true \d+x\d+/.test(f.canvas || ''), '3D canvas has a backing size', f.canvas);
ok(f.fallback === 'false', 'no WebGL fallback panel', f.fallback);
ok(f.renderer === 'true', 'a second renderer context built for the direct draw', f.renderer);
ok(f.drawError === 'none', 'direct render frames threw nothing', f.drawError);
ok(f.centerPixel && f.centerPixel !== 'read error', 'centre pixel is readable', f.centerPixel);
ok(f.glAfterFrames === '0', 'no GL error after the frames', f.glAfterFrames);
ok(f.channels === '3', 'servo table has three channels', f.channels);
ok(f.sliders === '0', 'tuning section has been removed', f.sliders);
ok((f.sections || '').split('|').length === 7, 'all seven sections rendered', f.sections);
ok(f.errors === '0', 'no runtime errors', f.errors);
console.log('center pixel: ' + f.centerPixel);
console.log('sections: ' + f.sections);
console.log('build: ' + (f.canvas || ''));

/* ---- screenshots ---- */
function shot(args, name) {
  const out = path.join(ROOT, 'standalone', name);
  try {
    run(baseArgs.concat(args, ['--screenshot=' + out]));
    if (fs.existsSync(out)) console.log('screenshot: standalone/' + name);
  } catch (err) {
    console.log('note: screenshot ' + name + ' failed (' + (err && err.message) + ')');
  }
}
shot(['--window-size=1440,940', '--virtual-time-budget=9000', url], 'preview.png');
shot(['--window-size=1440,940', '--virtual-time-budget=9000', url + '?probe=1'], 'preview-probe.png');

try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }

console.log('\nchecks: ' + checks + '  failures: ' + failures);
if (failures) { console.log('BROWSER CHECK FAILED'); process.exit(1); }
console.log('BROWSER CHECK OK');
