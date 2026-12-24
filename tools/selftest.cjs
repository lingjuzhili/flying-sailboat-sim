/**
 * Headless self-test for the simplified-model simulator.
 *
 *   node tools/selftest.cjs
 *
 * Checks the geometry decode, the two-channel control logic (no ailerons, linked
 * elevators, rudder-coupled roll), the flight model envelope, the servo bridge and
 * the CSV export. Runs without a browser: React is stubbed, WebGL is not touched.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.dirname(__dirname);
const CLIENT = path.join(ROOT, 'client.js');

let checks = 0;
let failures = 0;
function ok(cond, label, extra) {
  checks++;
  if (cond) return true;
  failures++;
  console.log('FAIL  ' + label + (extra !== undefined ? '  -> ' + extra : ''));
  return false;
}
function near(a, b, tol, label) {
  return ok(Math.abs(a - b) <= tol, label, a + ' vs ' + b);
}
function finite(v, label) {
  return ok(typeof v === 'number' && isFinite(v), label, v);
}

const code = fs.readFileSync(CLIENT, 'utf8');
let captured = null;
const sandbox = {
  window: {
    __ModuleLoader__: { load: function (spec) { captured = spec; } },
    addEventListener: function () {}, removeEventListener: function () {},
    devicePixelRatio: 1,
    localStorage: (function () {
      const map = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
        setItem: function (k, v) { map[k] = String(v); },
        removeItem: function (k) { delete map[k]; },
      };
    })(),
    console: console,
  },
  console: console,
  atob: function (b64) { return Buffer.from(b64, 'base64').toString('binary'); },
  Blob: function () {},
  URL: { createObjectURL: function () { return 'blob:'; }, revokeObjectURL: function () {} },
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  requestAnimationFrame: function () { return 0; },
  cancelAnimationFrame: function () {},
  Math: Math, Date: Date, JSON: JSON,
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'client.js' });

ok(!!captured, 'module loader was called');
if (!captured) process.exit(1);
ok(captured.id === '@local/flying-sailboat-sim', 'module id', captured.id);

const ReactStub = {
  createElement: function () { return { type: 'stub' }; },
  Component: function C() {},
  useRef: function (v) { return { current: v }; },
  useState: function (v) { return [typeof v === 'function' ? v() : v, function () {}]; },
  useEffect: function () {}, useCallback: function (f) { return f; }, useMemo: function (f) { return f(); },
};
const plugin = captured.factory(function (name) {
  if (name === 'react') return ReactStub;
  throw new Error('unexpected require: ' + name);
});
const I = plugin.__internals;
ok(!!I, 'internals exposed');

/* ---- geometry ---- */
const ASM = I.getAssembly();
const names = Object.keys(ASM.parts).sort();
const surfaces = names.filter(function (n) {
  return n !== 'body' && n !== 'pod' && n.indexOf('prop') !== 0 && n.indexOf('arrow') !== 0 && n.indexOf('tree') !== 0 && n.indexOf('shell') !== 0 && n.indexOf('cgMark') !== 0;
});
ok(surfaces.length >= 3, 'airframe plus the separated control surfaces', names.join(','));
ok(names.indexOf('propF') >= 0 && names.indexOf('propR') >= 0, 'coaxial propellers are separate parts', names.join(','));
if (ASM.parts.propF) {
  const pb = box(ASM.parts.propF);
  ok(pb.z1 < -0.95, 'front propeller sits at the nose', pb.z1.toFixed(2));
  (function () {
    const m = ASM.parts.propF;
    let rr = 0;
    for (let i = 0; i < m.pos.length; i += 3) {
      rr = Math.max(rr, Math.hypot(m.pos[i], m.pos[i + 1] - 0.13));
    }
    near(rr, 0.26, 0.03, 'propeller radius matches the coaxial pair');
  })();
  ok((pb.z1 - pb.z0) < 0.18, 'propeller disc is flat along the thrust axis', (pb.z1 - pb.z0).toFixed(2));
}
ok(surfaces.every(function (n) { return !!I.HINGE[n]; }), 'every moving surface has a hinge axis', surfaces.join(','));
ok(names.indexOf('pod') < 0, 'no static fairing part in this hull file', names.join(','));
ok(surfaces.filter(function (n) { return n.indexOf('elevator') === 0; }).length >= 2, 'at least two elevator panels came out of the mesh');
ok(names.indexOf('rudder') >= 0, 'rudder came out of the mesh');
ok(names.indexOf('aileronL') < 0 && names.indexOf('aileronR') < 0, 'no aileron surfaces at all');

let totalTris = 0;
let totalVerts = 0;
const bbox = { xmin: 1e9, xmax: -1e9, ymin: 1e9, ymax: -1e9, zmin: 1e9, zmax: -1e9 };
for (const name of names) {
  const mesh = ASM.parts[name];
  ok(mesh.verts === mesh.pos.length / 3, name + ': vertex count matches positions');
  ok(mesh.idx.length === mesh.tris * 3, name + ': index count matches triangles');
  let bad = 0;
  for (let i = 0; i < mesh.pos.length; i++) if (!isFinite(mesh.pos[i])) bad++;
  ok(bad === 0, name + ': positions are finite', bad);
  let badIdx = 0;
  for (let i = 0; i < mesh.idx.length; i++) if (mesh.idx[i] >= mesh.verts) badIdx++;
  ok(badIdx === 0, name + ': indices in range', badIdx);
  totalTris += mesh.tris;
  totalVerts += mesh.verts;
  if (name === 'body') {
    for (let i = 0; i < mesh.pos.length; i += 3) {
      bbox.xmin = Math.min(bbox.xmin, mesh.pos[i]); bbox.xmax = Math.max(bbox.xmax, mesh.pos[i]);
      bbox.ymin = Math.min(bbox.ymin, mesh.pos[i + 1]); bbox.ymax = Math.max(bbox.ymax, mesh.pos[i + 1]);
      bbox.zmin = Math.min(bbox.zmin, mesh.pos[i + 2]); bbox.zmax = Math.max(bbox.zmax, mesh.pos[i + 2]);
    }
  }
}
console.log('geometry: ' + totalTris + ' tris / ' + totalVerts + ' verts');

/* the simplified model measures 2.04 m long, 1.40 m across, 2.04 m tall */
const unionBox = function () {
  const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
  for (const n of names) {
    const m = ASM.parts[n];
    for (let i = 0; i < m.pos.length; i += 3) {
      b.x0 = Math.min(b.x0, m.pos[i]); b.x1 = Math.max(b.x1, m.pos[i]);
      b.y0 = Math.min(b.y0, m.pos[i + 1]); b.y1 = Math.max(b.y1, m.pos[i + 1]);
      b.z0 = Math.min(b.z0, m.pos[i + 2]); b.z1 = Math.max(b.z1, m.pos[i + 2]);
    }
  }
  return b;
}();
near(unionBox.z1 - unionBox.z0, 2.16, 0.12, 'airframe length including the coaxial props');
near(bbox.ymax - bbox.ymin, 2.04, 0.10, 'sail head 2.04 m above the keel');
near(bbox.ymin, -I.KEEL_DROP, 0.05, 'keel sits near -KEEL_DROP below the CG');

function box(m) {
  const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
  for (let i = 0; i < m.pos.length; i += 3) {
    b.x0 = Math.min(b.x0, m.pos[i]); b.x1 = Math.max(b.x1, m.pos[i]);
    b.y0 = Math.min(b.y0, m.pos[i + 1]); b.y1 = Math.max(b.y1, m.pos[i + 1]);
    b.z0 = Math.min(b.z0, m.pos[i + 2]); b.z1 = Math.max(b.z1, m.pos[i + 2]);
  }
  return b;
}

/* the whole airframe measures 1.40 x 2.05 x 2.04 m */
const wholeBox = box(ASM.parts.body);
near(wholeBox.x1 - wholeBox.x0, 1.40, 0.06, 'full span 1.40 m');
near(wholeBox.z1 - wholeBox.z0, 1.90, 0.20, 'body length after cutting the tail surfaces');
near(wholeBox.y1 - wholeBox.y0, 2.05, 0.10, 'full height 2.05 m');

/* hinge sanity: elevator panels hinge spanwise, the rudder vertically */
(function () {
  const hk = Object.keys(I.HINGE);
  ok(hk.length >= 3, 'hinge table has an axis per surface', hk.join(','));
  let allSpan = true, rudOk = false;
  for (const k of hk) {
    if (k.indexOf('rudder') >= 0) { if (Math.abs(I.HINGE[k].axis.y) > 0.7) rudOk = true; }
    else if (Math.abs(I.HINGE[k].axis.x) < 0.7) allSpan = false;
  }
  ok(allSpan, 'elevator hinges run spanwise');
  ok(rudOk, 'rudder hinge is vertical');
})();
/* hinge motion: pulling the stick must lift every elevator trailing edge, and
 * right rudder must swing the rudder trailing edge to port (nose right) */
(function () {
  const DEGR = Math.PI / 180;
  function rotAxis(axis, ang) {
    const l = Math.hypot(axis.x, axis.y, axis.z) || 1;
    const x = axis.x / l, y = axis.y / l, z = axis.z / l;
    const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    return [t*x*x+c, t*x*y+s*z, t*x*z-s*y, 0,
            t*x*y-s*z, t*y*y+c, t*y*z+s*x, 0,
            t*x*z+s*y, t*y*z-s*x, t*z*z+c, 0,
            0, 0, 0, 1];
  }
  function hinge(h, ang) {
    const p = h.point;
    const neg = [1,0,0,0, 0,1,0,0, 0,0,1,0, -p.x,-p.y,-p.z,1];
    const tr = [1,0,0,0, 0,1,0,0, 0,0,1,0, p.x,p.y,p.z,1];
    return I.m4.mul(tr, I.m4.mul(rotAxis(h.axis, ang), neg));
  }
  function applyM(m, q) {
    return { x: q.x*m[0]+q.y*m[4]+q.z*m[8]+m[12],
             y: q.x*m[1]+q.y*m[5]+q.z*m[9]+m[13],
             z: q.x*m[2]+q.y*m[6]+q.z*m[10]+m[14] };
  }
  let elevOk = true, rudOk = true;
  for (const name in ASM.parts) {
    if (name === 'body') continue;
    const mesh = ASM.parts[name];
    const h = I.HINGE[name];
    if (!h) continue;
    let maxz = -1e9;
    for (let i = 2; i < mesh.pos.length; i += 3) maxz = Math.max(maxz, mesh.pos[i]);
    const isRudder = name.indexOf('rudder') >= 0;
    const m = hinge(h, (isRudder ? 26 : -20) * DEGR);
    let dy = 0, dx = 0, n = 0;
    for (let i = 0; i < mesh.pos.length; i += 3) {
      if (mesh.pos[i + 2] < maxz - 0.03) continue;
      const q = I.v3(mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]);
      const r = applyM(m, q);
      dy += r.y - q.y; dx += r.x - q.x; n++;
    }
    if (!n) continue;
    if (isRudder) { if (dx / n < 0.01) rudOk = false; }
    else { if (dy / n < 0.01) elevOk = false; }
  }
  ok(elevOk, 'pulling lifts every elevator trailing edge (one pair, not ailerons)');
  ok(rudOk, 'right rudder swings the rudder trailing edge to starboard');
})();
/* camera orbit: a drag must swing the eye around the aircraft, not move it away */
(function () {
  const f = I.v3(0, 0, 0);
  const eye = I.v3(0, 0, 10);
  const q = I.orbitAround(eye, f, Math.PI / 2, 0);
  near(q.x, 10, 0.01, 'orbit yaw swings the eye to +X');
  near(q.z, 0, 0.01, 'orbit yaw keeps the radius on the ground plane');
  near(Math.hypot(q.x, q.y, q.z), 10, 0.01, 'orbit keeps the camera distance');
  const p = I.orbitAround(eye, f, 0, -0.5);
  ok(p.y > 2.0, 'positive tilt lifts the eye', p.y.toFixed(2));
  near(Math.hypot(p.x, p.y, p.z), 10, 0.01, 'tilt keeps the camera distance');
})();
/* ---- control logic: two channels only ---- */
ok(I.SERVO_CHANNELS.length === 3, 'three servo channels', I.SERVO_CHANNELS.map(function (c) { return c.id; }).join(','));
const chIds = I.SERVO_CHANNELS.map(function (c) { return c.id; });
ok(chIds.indexOf('aileron') < 0 && chIds.indexOf('aileronL') < 0 && chIds.indexOf('aileronR') < 0,
  'no aileron channel in the bridge', chIds.join(','));

function fresh(over) { return I.createSim(over || {}); }

/* elevator: both panels move together, pitch responds */
{
  const sim = fresh();
  sim.pos.y = 200;
  sim.vel = I.v3(0, 0, -26);
  sim.input.throttle = 0.6;
  for (let i = 0; i < 120 * 2; i++) I.stepSim(sim, 1 / 120);
  const pitch0 = sim.omega.x;
  for (let i = 0; i < 120 * 0.6; i++) { sim.input.elevator = 1; I.stepSim(sim, 1 / 120); }
  ok(sim.servo.elevator > 15, 'elevator reaches its travel', sim.servo.elevator.toFixed(1));
  ok(sim.omega.x > pitch0 + 0.15, 'pulling the elevators pitches the nose up', sim.omega.x.toFixed(2));
  const chans = I.channelList(sim);
  ok(chans.length === 3, 'channel list has three entries', chans.length);
}

/* rudder: yaw AND roll, with no aileron input at all */
{
  const sim = fresh();
  sim.pos.y = 250;
  sim.vel = I.v3(0, 0, -26);
  sim.input.throttle = 0.65;
  for (let i = 0; i < 120 * 2; i++) I.stepSim(sim, 1 / 120);
  const yaw0 = sim.omega.y, roll0 = sim.omega.z;
  let maxYaw = 0, maxRoll = 0;
  for (let i = 0; i < 120 * 1.5; i++) {
    sim.input.rudder = 1;
    I.stepSim(sim, 1 / 120);
    maxYaw = Math.max(maxYaw, Math.abs(sim.omega.y - yaw0));
    maxRoll = Math.max(maxRoll, Math.abs(sim.omega.z - roll0));
  }
  ok(maxYaw > 0.08, 'right rudder yaws the model', maxYaw.toFixed(3) + ' rad/s');
  ok(maxRoll > 0.08, 'the same rudder input also rolls it (coupled)', maxRoll.toFixed(3) + ' rad/s');
  ok(sim.omega.z < 0, 'right rudder banks to the right', sim.omega.z.toFixed(3));
  ok(sim.omega.y < -0.05, 'right rudder yaws to the right', sim.omega.y.toFixed(2));
  ok(sim.servo.rudder > 18, 'rudder reaches its travel', sim.servo.rudder.toFixed(1));
  ok(sim.diag.Mz < 0, 'roll moment is the coupled one', sim.diag.Mz.toFixed(1));
}

/* the coupling must be tunable: rudderBank = 0 removes the direct part */
{
  const sim = fresh({ rudderBank: 0 });
  sim.pos.y = 250;
  sim.vel = I.v3(0, 0, -26);
  sim.input.throttle = 0.65;
  for (let i = 0; i < 120 * 2; i++) I.stepSim(sim, 1 / 120);
  for (let i = 0; i < 60; i++) { sim.input.rudder = 1; I.stepSim(sim, 1 / 120); }
  const withZero = Math.abs(sim.diag.rudderRoll);
  ok(withZero < 0.05, 'rudderBank=0 switches the direct roll coupling off', withZero.toFixed(3));
}

/* 90 s of random stick input must not diverge */
{
  const sim = fresh();
  sim.pos.y = 220;
  sim.vel = I.v3(0, 0, -26);
  let seed = 20261209;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  let bad = false;
  for (let i = 0; i < 120 * 90; i++) {
    if (i % 40 === 0) {
      sim.input.throttle = 0.35 + rnd() * 0.65;
      sim.input.elevator = rnd() * 2 - 1;
      sim.input.rudder = rnd() * 2 - 1;
    }
    I.stepSim(sim, 1 / 120);
    if (!isFinite(sim.pos.x) || !isFinite(sim.pos.y) || !isFinite(sim.omega.x)) { bad = true; break; }
  }
  const te = I.telemetry(sim);
  ok(!bad, 'random input never produces NaN');
  finite(te.airspeed, 'airspeed stays finite');
  ok(te.airspeed < 140, 'airspeed stays physical', te.airspeed.toFixed(1));
  const q = sim.quat;
  near(Math.sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z), 1, 1e-6, 'quaternion stays normalised');
}

/* takeoff from the runway */
{
  const sim = fresh();
  sim.input.throttle = 1;
  let maxAlt = 0;
  for (let i = 0; i < 120 * 20; i++) {
    if (i > 120 * 2.4) sim.input.elevator = 0.30;
    I.stepSim(sim, 1 / 120);
    maxAlt = Math.max(maxAlt, sim.pos.y);
  }
  ok(maxAlt > 6, 'takes off from the runway and climbs', maxAlt.toFixed(1));
}

/* stall indicator */
{
  const sim = fresh();
  sim.pos.y = 150;
  sim.vel = I.v3(0, 0, -18);
  sim.input.elevator = 1;
  sim.input.throttle = 0.15;
  let saw = 0;
  for (let i = 0; i < 120 * 4; i++) { I.stepSim(sim, 1 / 120); saw = Math.max(saw, sim.stall); }
  ok(saw > 0.3, 'stall indicator lights at high alpha', saw.toFixed(2));
}

/* crash on a hard impact */
{
  const sim = fresh();
  sim.pos.y = 4;
  sim.pos.z = 40;
  sim.vel = I.v3(0, -22, -24);
  for (let i = 0; i < 60; i++) I.stepSim(sim, 1 / 120);
  ok(sim.crashed === true, 'a -22 m/s impact marks the airframe crashed');
  /* and then it puts itself back on the runway */
  for (let i = 0; i < 320; i++) I.stepSim(sim, 1 / 120);
  ok(sim.crashed === false, 'the crash clears itself after a moment');
  ok(Math.abs(sim.pos.z - 16) < 2.5 && Math.abs(sim.pos.x) < 1.5, 'respawn puts the model back at the threshold',
    sim.pos.x.toFixed(1) + ', ' + sim.pos.z.toFixed(1));
}

/* CSV + snapshot */
{
  const sim = fresh();
  sim.input.throttle = 0.5;
  const rows = [];
  for (let i = 0; i < 5; i++) { I.stepSim(sim, 1 / 50); rows.push(I.csvRow(sim)); }
  const csv = I.csvFromRecording(rows);
  const lines = csv.split('\n');
  ok(lines.length === 6, 'CSV header plus five rows', lines.length);
  ok(lines[0].split(',').length === I.CSV_HEADER.length, 'CSV column count', lines[0].split(',').length);
  ok(lines[1].split(',').length === I.CSV_HEADER.length, 'CSV row column count');
  const snap = I.servoSnapshot(sim);
  ok(snap && snap.t !== undefined, 'snapshot has a time stamp');
  ok(Object.keys(snap).length >= 8, 'snapshot carries every channel', Object.keys(snap).length);
}

console.log('\nchecks: ' + checks + '  failures: ' + failures);
if (failures) {
  console.log('SELFTEST FAILED');
  process.exit(1);
}
console.log('SELFTEST OK');
