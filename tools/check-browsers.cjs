/**
 * Cross-browser smoke test for the standalone page.
 *
 *   node tools/check-browsers.cjs
 *
 * Chromium engines (Edge, Chrome): run the page with ?probe=1 headless and
 * read the embedded probe report out of the dumped DOM.
 * Gecko (Firefox): the page is served over a local HTTP server with a tiny
 * injected beacon that POSTs the same probe report back to the server.
 * Every browser that is found gets a screenshot too (standalone/check-<name>.png).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const http = require('http');
const path = require('path');
const { spawnSync, spawn } = require('child_process');

const ROOT = path.dirname(__dirname);
const PAGE = path.join(ROOT, 'standalone', 'flying-sailboat.html');

const BROWSERS = [
  { id: 'edge',    name: 'Microsoft Edge', kind: 'chromium', exe: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
  { id: 'chrome',  name: 'Google Chrome',  kind: 'chromium', exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
  { id: 'firefox', name: 'Mozilla Firefox', kind: 'gecko',   exe: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe' },
];

const only = process.argv[2] || '';
const found = BROWSERS.filter(function (b) { return fs.existsSync(b.exe) && (!only || b.id === only); });
if (!found.length) { console.log('SKIP: no browser found'); process.exit(0); }
if (!fs.existsSync(PAGE)) { console.log('FAIL: no standalone page'); process.exit(1); }

function version(exe) {
  try {
    const out = spawnSync('powershell', ['-NoProfile', '-Command',
      '(Get-Item "' + exe + '").VersionInfo.FileVersion'], { encoding: 'utf8' });
    return (out.stdout || '').trim();
  } catch (e) { return ''; }
}

function parseProbe(text) {
  const f = {};
  text.split(/\r?\n/).forEach(function (line) {
    const i = line.indexOf(': ');
    if (i > 0) f[line.slice(0, i).trim()] = line.slice(i + 2).trim();
  });
  return f;
}

function judge(f) {
  const fails = [];
  function need(cond, label, extra) { if (!cond) fails.push(label + (extra !== undefined ? ' (' + extra + ')' : '')); }
  need(f.standalone === 'true', 'standalone');
  need(f.spec === 'true', 'spec');
  need(f.panel === 'true', 'panel');
  need(f.rendered === 'true', 'rendered');
  need(Number(f.nodes) > 120, 'nodes', f.nodes);
  need(/true \d+x\d+/.test(f.canvas || ''), 'canvas', f.canvas);
  need(f.fallback === 'false', 'webgl-available', f.fallback);
  need(f.renderer === 'true', 'renderer', f.renderer);
  need(f.drawError === 'none', 'drawError', f.drawError);
  need(f.centerPixel && f.centerPixel !== 'read error', 'centerPixel', f.centerPixel);
  need(f.glAfterFrames === '0', 'glError', f.glAfterFrames);
  need(f.channels === '3', 'channels', f.channels);
  need(f.sections.split('|').length === 7, 'sections', f.sections);
  need(f.errors === '0', 'runtimeErrors', f.errors);
  return fails;
}

/* ---------- local HTTP server (for the Gecko path) ---------- */
let reportReceived = null;
let reportWaiters = [];
const server = http.createServer(function (req, res) {
  if (req.method === 'POST' && req.url === '/report') {
    let body = '';
    req.on('data', function (c) { body += c; });
    req.on('end', function () {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('ok');
      reportReceived = body;
      reportWaiters.forEach(function (w) { w(body); });
      reportWaiters = [];
    });
    return;
  }
  if (req.url === '/probe.html') {
    let html = fs.readFileSync(PAGE, 'utf8');
    const inject = [
      '<script>(function(){var n=0;function tick(){n++;requestAnimationFrame(tick);}requestAnimationFrame(tick);',
      'var iv=setInterval(function(){var el=document.getElementById("probe");var t=el&&el.textContent||"";',
      'if(t.indexOf("errors:")>=0&&t.length>60){',
      'try{fetch("/report",{method:"POST",body:t+"\\nraf: "+n});}catch(e){}',
      'if(n>40)clearInterval(iv);}},400);})();</script>',
    ].join('');
    html = html.replace('</body>', inject + '</body>');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  if (req.url === '/slow.png') {
    /* a 1x1 transparent gif that only answers after a delay: the image holds
     * back the load event, which is what firefox --screenshot waits for, so
     * the shot lands several seconds into the flight instead of at t=0 */
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
    setTimeout(function () { res.writeHead(200, { 'content-type': 'image/gif' }); res.end(gif); }, 5000);
    return;
  }
  if (req.url === '/shot.html') {
    let html = fs.readFileSync(PAGE, 'utf8');
    html = html.replace('</body>', '<img src="/slow.png" style="position:absolute;left:0;top:0;width:1px;height:1px;opacity:0"></body>');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  res.writeHead(404); res.end('nope');
});

function listen() {
  return new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', function () { resolve(server.address().port); });
  });
}

function waitReport(ms) {
  return new Promise(function (resolve) {
    if (reportReceived) return resolve(reportReceived);
    let done = false;
    const t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms);
    reportWaiters.push(function (b) { if (!done) { done = true; clearTimeout(t); resolve(b); } });
  });
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* ---------- chromium ---------- */
function runChromium(b) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fsb-chk-'));
  const profile = path.join(tmp, 'profile');
  const url = 'file:///' + PAGE.replace(/\\/g, '/') + '?probe=1';
  const args = [
    '--headless=new', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
    '--disable-gpu-sandbox', '--no-first-run', '--allow-file-access-from-files',
    '--user-data-dir=' + profile, '--virtual-time-budget=12000', '--dump-dom', url,
  ];
  let dom = '';
  try {
    const r = spawnSync(b.exe, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 });
    dom = r.stdout || '';
    if (!dom) dom = (r.stderr || '').slice(-2000);
  } catch (e) { return { fail: true, error: String(e && e.message) }; }
  const m = dom.match(/<textarea[^>]*id="probe"[^>]*>([\s\S]*?)<\/textarea>/);
  if (!m) return { fail: true, error: 'no probe report', tail: dom.slice(-500) };
  const text = m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const f = parseProbe(text);
  const fails = judge(f);
  /* screenshot */
  let shot = path.join(ROOT, 'standalone', 'check-' + b.id + '.png');
  try {
    spawnSync(b.exe, [
      '--headless=new', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
      '--disable-gpu-sandbox', '--no-first-run', '--allow-file-access-from-files',
      '--user-data-dir=' + profile, '--window-size=1440,940', '--virtual-time-budget=9000',
      '--screenshot=' + shot, 'file:///' + PAGE.replace(/\\/g, '/'),
    ], { encoding: 'utf8', timeout: 120000 });
  } catch (e) { shot = null; }
  return { fields: f, fails: fails, shot: shot && fs.existsSync(shot) ? shot : null };
}

/* ---------- firefox ---------- */
function ffProfile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsb-ff-'));
  fs.writeFileSync(path.join(dir, 'user.js'), [
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("browser.aboutwelcome.enabled", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("webgl.disabled", false);',
    'user_pref("webgl.force-enabled", true);',
    'user_pref("webgl.enable-webgl2", true);',
    'user_pref("gfx.webrender.software", true);',
    'user_pref("dom.max_script_run_time", 0);',
    'user_pref("toolkit.startup.max_resumed_crashes", -1);',
  ].join('\n'));
  return dir;
}

async function runGecko(b, port) {
  const prof = ffProfile();
  const url = 'http://127.0.0.1:' + port + '/probe.html';
  const child = spawn(b.exe, ['-no-remote', '-profile', prof, '-headless', '-width', '1440', '-height', '940', url], { stdio: 'ignore' });
  let got = await waitReport(90000);
  if (got) { await sleep(4000); got = reportReceived || got; }
  try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { /* ignore */ }
  let out = { fail: true, error: 'no report', fields: {} };
  if (got) {
    const f = parseProbe(got);
    out = { fields: f, fails: judge(f) };
  }
  /* screenshot: firefox --screenshot quits after load */
  const shot = path.join(ROOT, 'standalone', 'check-' + b.id + '.png');
  try { fs.rmSync(shot, { force: true }); } catch (e) { /* ignore */ }
  const prof2 = ffProfile();
  /* must NOT block: the screenshot page is served by the same Node process */
  await new Promise(function (resolve) {
    let done = false;
    const c = spawn(b.exe, ['-no-remote', '-profile', prof2, '-headless', '--window-size=1440,940',
      '--screenshot', shot, 'http://127.0.0.1:' + port + '/shot.html'], { stdio: 'ignore' });
    const finish = function () { if (done) return; done = true; resolve(); };
    c.on('exit', finish);
    c.on('error', finish);
    setTimeout(function () { try { spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { /* ignore */ } finish(); }, 120000);
  });
  out.shot = fs.existsSync(shot) ? shot : null;
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  try { fs.rmSync(prof2, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  return out;
}

/* ---------- main ---------- */
(async function main() {
  const port = await listen();
  let bad = 0;
  for (const b of found) {
    const ver = version(b.exe);
    let r;
    try {
      r = b.kind === 'chromium' ? runChromium(b) : await runGecko(b, port);
    } catch (e) { r = { fail: true, error: String(e && e.stack || e) }; }
    console.log('\n=== ' + b.name + ' ' + ver + ' ===');
    if (r.fail) { console.log('  FAIL  ' + r.error + (r.tail ? ('\n  tail: ' + r.tail) : '')); bad++; continue; }
    console.log('  webgl: ' + (r.fields.renderer === 'true' ? 'ok' : 'MISSING') +
      ' | canvas: ' + r.fields.canvas + ' | centre pixel: ' + r.fields.centerPixel +
      ' | nodes: ' + r.fields.nodes + ' | errors: ' + r.fields.errors);
    console.log('  sections: ' + (r.fields.sections || '').split('|').join(', '));
    console.log('  screenshot: ' + (r.shot ? path.relative(ROOT, r.shot) : 'none') + (r.fields.raf ? (' | animation frames: ' + r.fields.raf) : ''));
    if (r.fails && r.fails.length) { console.log('  FAIL: ' + r.fails.join('; ')); bad++; }
    else console.log('  PASS  (' + (r.fields.channels === '3' ? '3 channels' : '') + ')');
  }
  server.close();
  console.log('\nbrowsers checked: ' + found.length + '   browsers with problems: ' + bad);
  process.exit(bad ? 1 : 0);
})();
