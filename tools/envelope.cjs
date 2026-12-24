'use strict';
/** Flight-envelope probe at altitude, with a simple altitude-hold for trim. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.dirname(__dirname);
const code = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8');
let captured = null;
const sandbox = {
  window: { __ModuleLoader__: { load: function (s) { captured = s; } }, addEventListener: function () {}, removeEventListener: function () {}, devicePixelRatio: 1, localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }, console: console },
  console: console,
  atob: function (b64) { return Buffer.from(b64, 'base64').toString('binary'); },
  Math: Math, Date: Date, JSON: JSON, setTimeout: setTimeout,
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'client.js' });
const plugin = captured.factory(function () { return { createElement: function () { return null; }, Component: function () {} }; });
const I = plugin.__internals;

function makeSim(alt, speed) {
  const sim = I.createSim({});
  sim.pos.y = alt;
  sim.vel = I.v3(0, 0, -speed);
  sim.quat = I.quat.fromEuler(0, 0, 0);
  return sim;
}

/** hold altitude with a proportional elevator, return the settled numbers */
function trimAt(throttle, seconds) {
  const sim = makeSim(180, 26);
  const dt = 1 / 120;
  let targetAlt = 180;
  let last = null;
  for (let i = 0; i < seconds / dt; i++) {
    const t = I.telemetry(sim);
    const err = targetAlt - t.alt;
    const vsCmd = clamp(err * 0.35, -6, 6);
    const ele = clamp((vsCmd - t.vs) * 0.12 - t.alpha * 0.012, -1, 1);
    sim.input.throttle = throttle;
    sim.input.elevator = ele;
    sim.input.aileron = 0;
    sim.input.rudder = 0;
    I.stepSim(sim, dt);
    last = I.telemetry(sim);
    if (!isFinite(sim.pos.y)) return { bad: true };
  }
  return { speed: last.airspeed, kmh: last.kmh, pitch: last.pitch, alpha: last.alpha, g: last.gLoad, elev: sim.servo.elevator, thrust: last.thrust };
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

console.log('== trim / envelope (altitude hold at 180 m) ==');
[0.3, 0.5, 0.7, 0.85, 1.0].forEach(function (thr) {
  const r = trimAt(thr, 26);
  if (r.bad) { console.log('  thr=' + thr + '  DIVERGED'); return; }
  console.log('  thr=' + (thr * 100).toFixed(0) + '%  airspeed=' + r.speed.toFixed(1) + ' m/s (' + r.kmh.toFixed(0) +
    ' km/h)  pitch=' + r.pitch.toFixed(1) + '  alpha=' + r.alpha.toFixed(1) + '  elevator=' + r.elev.toFixed(1) + '  thrust=' + r.thrust.toFixed(0) + ' N');
});

console.log('== aileron input must do nothing (there is no aileron) ==');
{
  const sim = makeSim(200, 26);
  sim.input.throttle = 0.65;
  for (let i = 0; i < 120 * 3; i++) I.stepSim(sim, 1 / 120);
  const roll0 = I.telemetry(sim).roll;
  let peak = 0;
  for (let i = 0; i < 120 * 0.8; i++) { sim.input.aileron = 1; I.stepSim(sim, 1 / 120); peak = Math.max(peak, Math.abs(sim.omega.z)); }
  const roll1 = I.telemetry(sim).roll;
  console.log('  roll rate peak=' + peak.toFixed(2) + ' rad/s, bank ' + roll0.toFixed(0) + ' -> ' + roll1.toFixed(0) + ' deg  (expected 0)');
  let back = 0;
  for (let i = 0; i < 120 * 2; i++) { sim.input.aileron = 0; I.stepSim(sim, 1 / 120); back = Math.abs(sim.omega.z); }
  console.log('  after release: roll rate ' + back.toFixed(3) + ' rad/s (should settle near zero)');
}

console.log('== turn on rudder alone (no aileron exists) ==');
{
  const sim = makeSim(200, 26);
  sim.input.throttle = 0.65;
  for (let i = 0; i < 120 * 3; i++) I.stepSim(sim, 1 / 120);
  const hd0 = I.telemetry(sim).heading;
  let maxBank = 0, maxBeta = 0, maxYawRate = 0, maxRollRate = 0;
  for (let i = 0; i < 120 * 4; i++) {
    sim.input.rudder = 1;
    I.stepSim(sim, 1 / 120);
    const t = I.telemetry(sim);
    maxBank = Math.min(maxBank, t.roll);
    maxBeta = Math.max(maxBeta, Math.abs(t.beta));
    maxYawRate = Math.max(maxYawRate, Math.abs(t.yawRate));
    maxRollRate = Math.max(maxRollRate, Math.abs(t.rollRate));
  }
  let t = I.telemetry(sim);
  let dh = ((t.heading - hd0) % 360 + 360) % 360;
  console.log('  heading ' + hd0.toFixed(0) + ' -> ' + t.heading.toFixed(0) + ' deg (turned ' + dh.toFixed(0) + ' deg right)');
  console.log('  peak bank ' + maxBank.toFixed(0) + ' deg, peak yaw rate ' + maxYawRate.toFixed(0) + ' deg/s, peak roll rate ' + maxRollRate.toFixed(0) + ' deg/s, max sideslip ' + maxBeta.toFixed(1) + ' deg');
  let released = 0;
  for (let i = 0; i < 120 * 3; i++) { sim.input.rudder = 0; I.stepSim(sim, 1 / 120); released = I.telemetry(sim).roll; }
  console.log('  after release: bank ' + released.toFixed(0) + ' deg (should stay banked: no ailerons to level it)');
}

console.log('== loop from level flight ==');
{
  const sim = makeSim(320, 30);
  sim.input.throttle = 1;
  for (let i = 0; i < 120 * 3; i++) I.stepSim(sim, 1 / 120);
  let minAlt = 1e9, maxAlt = -1e9, inverted = false;
  for (let i = 0; i < 120 * 12; i++) {
    sim.input.elevator = 0.85;
    I.stepSim(sim, 1 / 120);
    const t = I.telemetry(sim);
    minAlt = Math.min(minAlt, t.alt); maxAlt = Math.max(maxAlt, t.alt);
    if (Math.abs(t.roll) > 120) inverted = true;
    if (!isFinite(sim.pos.y)) break;
  }
  console.log('  alt range ' + minAlt.toFixed(0) + ' .. ' + maxAlt.toFixed(0) + ' m, ended pitch=' + I.telemetry(sim).pitch.toFixed(0) + ', speed=' + I.telemetry(sim).airspeed.toFixed(1));
}

console.log('== idle glide ==');
{
  const sim = makeSim(300, 24);
  sim.input.throttle = 0;
  let t0 = 0;
  const dt = 1 / 120;
  let vs = 0;
  for (let i = 0; i < 120 * 20; i++) {
    const t = I.telemetry(sim);
    sim.input.elevator = clamp((20 - t.airspeed) * 0.05, -0.4, 0.4);
    I.stepSim(sim, dt);
    if (i > 120 * 10) vs += I.telemetry(sim).vs;
    t0 += dt;
  }
  const t = I.telemetry(sim);
  console.log('  after 20 s: airspeed ' + t.airspeed.toFixed(1) + ' m/s, climb ' + (vs / (120 * 10)).toFixed(2) + ' m/s, alt ' + t.alt.toFixed(0));
}
