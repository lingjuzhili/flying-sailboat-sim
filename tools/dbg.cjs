'use strict';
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
const ReactStub = { createElement: function () { return null; }, Component: function () {} };
const plugin = captured.factory(function () { return ReactStub; });
const I = plugin.__internals;

const sim = I.createSim({});
sim.input.throttle = 1;
sim.input.elevator = 0.35;
function dump(tag) {
  console.log(tag,
    'pos', [sim.pos.x, sim.pos.y, sim.pos.z].map(function (v) { return v.toFixed(2); }).join(','),
    'vel', [sim.vel.x, sim.vel.y, sim.vel.z].map(function (v) { return v.toFixed(2); }).join(','),
    'omega', [sim.omega.x, sim.omega.y, sim.omega.z].map(function (v) { return v.toFixed(2); }).join(','),
    'quat', [sim.quat.w, sim.quat.x, sim.quat.y, sim.quat.z].map(function (v) { return v.toFixed(3); }).join(','),
    'alpha', sim.alpha.toFixed(2), 'beta', sim.beta.toFixed(2),
    'servoE', sim.servo.elevator.toFixed(1), 'thrust', sim.thrustNow.toFixed(1),
    'stall', sim.stall.toFixed(2), 'ground', sim.onGround, 'smoke', sim.smokeAccum.toFixed(2));
}
for (let i = 0; i < 120 * 18; i++) {
  I.stepSim(sim, 1 / 120);
  if (i % 60 === 0) dump('t=' + (i / 120).toFixed(1));
  if (!isFinite(sim.pos.y)) { dump('NaN at i=' + i + ' t=' + (i / 120).toFixed(3)); break; }
}
