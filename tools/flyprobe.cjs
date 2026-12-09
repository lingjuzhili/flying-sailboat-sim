'use strict';
/** Flight-quality probe: takeoff, cruise stability, roll, stall, speed envelope. */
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

function fmt(sim) {
  const t = I.telemetry(sim);
  return 'v=' + t.airspeed.toFixed(1) + ' alt=' + t.alt.toFixed(1) + ' pitch=' + t.pitch.toFixed(0) +
    ' roll=' + t.roll.toFixed(0) + ' hdg=' + t.heading.toFixed(0) + ' a=' + t.alpha.toFixed(1) +
    ' b=' + t.beta.toFixed(1) + ' w=' + [sim.omega.x, sim.omega.y, sim.omega.z].map(function (v) { return v.toFixed(2); }).join('/') +
    ' thr=' + (t.throttle * 100).toFixed(0) + '%' + (sim.onGround ? ' [GROUND]' : '') + (sim.crashed ? ' [CRASH]' : '');
}

function run(label, sim, secs, ctl, every) {
  const dt = 1 / 120;
  const n = Math.round(secs / dt);
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    const c = ctl(t, sim);
    if (c) {
      if (c.throttle !== undefined) sim.input.throttle = c.throttle;
      if (c.elevator !== undefined) sim.input.elevator = c.elevator;
      if (c.aileron !== undefined) sim.input.aileron = c.aileron;
      if (c.rudder !== undefined) sim.input.rudder = c.rudder;
    }
    I.stepSim(sim, dt);
    if (every && i % Math.round(every / dt) === 0) console.log('  ' + label + ' t=' + t.toFixed(1) + '  ' + fmt(sim));
    if (!isFinite(sim.pos.y)) { console.log('  NaN at ' + t.toFixed(2)); return false; }
  }
  console.log('  ' + label + ' end  ' + fmt(sim));
  return true;
}

console.log('== takeoff ==');
let sim = I.createSim({});
run('roll', sim, 6, function (t) { return { throttle: 1, elevator: t > 2.2 ? 0.30 : 0 }; }, 1);

console.log('== hands-off cruise at 65% ==');
run('cruise', sim, 30, function (t) {
  const tr = t < 4 ? 0.55 : 0.62;
  const alt = I.telemetry(sim).alt;
  return { throttle: tr, elevator: alt > 60 ? -0.10 : (alt < 40 ? 0.12 : 0.02), aileron: 0 };
}, 5);

console.log('== roll to the right, then neutral ==');
run('roll', sim, 3, function (t) { return { aileron: t < 0.7 ? 1 : 0, elevator: 0.05, throttle: 0.6 }; }, 0.5);

console.log('== pull a loop ==');
run('loop', sim, 8, function (t) { return { elevator: t < 2.5 ? 1 : 0.05, throttle: 1 }; }, 1);

console.log('== stall test: idle and hold the nose up ==');
let sim2 = I.createSim({});
sim2.pos.y = 150;
sim2.vel = I.v3(0, 0, -20);
run('stall', sim2, 10, function () { return { throttle: 0.0, elevator: 0.55 }; }, 1);

console.log('== top speed at full throttle ==');
let sim3 = I.createSim({});
sim3.pos.y = 200;
sim3.vel = I.v3(0, 0, -25);
run('speed', sim3, 25, function () { return { throttle: 1, elevator: 0.1 }; }, 5);
