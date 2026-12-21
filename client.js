/**
 * 飞行帆船样机 — Flying Sailboat Prototype (3D)
 *
 * A self-contained DSH Web client plugin. Everything the user sees is generated
 * here: the airframe is the finished model's own CAD geometry (decimated in
 * tools/pack_geom.py), the sail, mast, coaxial props and camera pod are built
 * procedurally, the six-degree-of-freedom flight model runs at 120 Hz, and the
 * scene is drawn with plain WebGL. The module imports only React from the
 * browser module table.
 *
 * Airframe (measured on the finished 1.8 m machine):
 *   - hull / wings / tail as one carbon-epoxy lifting body, 1.80 m long;
 *   - wing span 1.30 m, low aspect ratio, delta planform with inboard flaperons;
 *   - one big vertical sail, 1.58 m tall, 1.2 m chord at the mast, its lateral
 *     lift gives the small-radius turns the design notes describe;
 *   - coaxial counter-rotating 19x10E pair at the bow, 2x Dualsky ECO 5322C.
 *
 * Flight model
 *   - 6-DOF rigid body, quaternion attitude, semi-implicit Euler at 120 Hz;
 *   - coefficient-based aero: CL(alpha) with stall, sail side force from beta,
 *     weathercock and dihedral coupling, rate damping on all three axes;
 *   - thrust falls off with airspeed (pitch speed of the 19x10E pair), two 6S
 *     packs sag under load, and the servos slew at their real rate.
 *
 * RC bridge: the same commands that fly the model are emitted as six servo
 * channels (two flaperons, two elevators, rudder, throttle) with angle, actual
 * angle and 1000-2000 us pulse width, so the numbers can be replayed on the
 * real aircraft.
 */
window.__ModuleLoader__.load({
  id: '@local/flying-sailboat-sim',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'flyingSailboat';
    const PANEL = 'flying-sailboat-sim';
    const BUILD_TAG = 'v1.0.0';

    /* ================================================================== *
     * 0. Locale dictionaries (both must keep the same key set)
     * ================================================================== */
    const ZH = {
      'nav.label': '飞行帆船',
      'title': '飞行帆船样机',
      'subtitle': '简化模型：2.00 m 高 · 1.37 m 翼展 · 无副翼，升降舵联动、方向舵耦合滚转',
      'badge.live': '3D 实时',
      'badge.paused': '已暂停',
      'badge.rec': '录制中',
      'badge.crash': '坠机',

      'hud.speed': '空速',
      'hud.alt': '高度',
      'hud.vs': '升降率',
      'hud.throttle': '油门',
      'hud.heading': '航向',
      'hud.pitch': '俯仰',
      'hud.roll': '滚转',
      'hud.alpha': '迎角',
      'hud.beta': '侧滑',
      'hud.gload': '过载',
      'hud.batt': '电量',
      'hud.volt': '电压',
      'hud.amp': '电流',
      'hud.rpm': '转速',
      'hud.thrust': '推力',
      'hud.wind': '风',
      'hud.stall': '失速',
      'hud.yawRate': '偏航角速度',
      'hud.rollRate': '滚转角速度',
      'hud.rate': '俯仰角速度',
      'hud.ground': '地面',
      'hud.idle': '待飞',
      'hud.air': '飞行中',

      'view.chase': '追尾视角',
      'view.spectator': '跑道视角',
      'view.orbit': '环视视角',
      'view.toggleHint': '切换视角（V）',

      'sec.logic': '运动逻辑',
      'logic.hint': '这架没有副翼：左右升降舵联动管俯仰，滚转与偏航由方向舵耦合决定。下面这条链就是它的运动逻辑——舵 → 偏航 → 侧滑 → 帆面侧力与上反 → 滚转 → 转弯。',
      'sec.flight': '飞行数据',
      'sec.stick': '遥控杆量',
      'sec.channels': '舵机通道',
      'sec.tuning': '调参',
      'sec.env': '环境与视角',
      'sec.record': '记录与输出',
      'sec.help': '怎么飞',

      'stick.throttle': '油门',
      'stick.elevator': '升降',
      'stick.aileron': '副翼',
      'stick.rudder': '方向',
      'stick.pad': '虚拟摇杆（鼠标拖动）；真实手柄：左摇杆控姿态，LT 减速 / RT 加速（松开回 50%），右摇杆转视角，Start 暂停',
      'stick.gamepad': '手柄',
      'stick.gamepadFound': '已连接',
      'stick.gamepadNone': '未检测到',
      'stick.gamepadHint': '把遥控器插 USB 并选 Joystick 模式，按一下摇杆即可被识别',

      'ch.aileronL': '左副翼',
      'ch.aileronR': '右副翼',
      'ch.elevator': '升降舵（联动）',
      'ch.rudder': '方向舵',
      'ch.throttle': '油门',
      'ch.smoke': '拉烟',
      'ch.head.us': '脉宽',
      'ch.hint': '两路舵机 + 油门：升降舵左右联动只算一路，滚转没有独立通道。',

      'btn.reset': '重新起飞',
      'btn.level': '改平',
      'btn.trim': '配平',
      'btn.pause': '暂停',
      'btn.resume': '继续',
      'btn.smoke': '拉烟',
      'btn.view': '换视角',
      'btn.invertOn': '反Y轴 开',
      'btn.invertOff': '反Y轴 关',
      'btn.record': '开始录制',
      'btn.stop': '停止并下载 CSV',
      'btn.snapshot': '复制快照 JSON',
      'btn.saveDefaults': '保存为默认参数',
      'btn.restoreDefaults': '恢复默认参数',
      'btn.clearDefaults': '清除自定义默认',
      'btn.copyParams': '复制参数 JSON',

      'rec.idle': '未录制',
      'rec.count': '已录',
      'rec.rows': '行',
      'rec.saved': '默认参数已保存于',
      'rec.never': '没有保存过默认参数',

      'help.title': '操控方式',
      'help.key': '键位',
      'help.action': '作用',
      'help.k.ws': 'W / S',
      'help.k.ad': 'A / D',
      'help.k.shift': 'Shift',
      'help.k.space': '空格',
      'help.k.v': 'V',
      'help.k.y': 'Y',
      'help.k.i': 'I / RB',
      'help.k.l': 'L',
      'help.k.p': 'P',
      'help.k.h': 'H',
      'help.k.n': 'N',
      'help.a.ws': '俯仰（拉杆 / 推杆）',
      'help.a.ad': '左 / 右方向舵（滚转耦合，无副翼）',
      'help.a.shift': '油门增加（按住持续加）',
      'help.a.space': '油门减少（按住持续减）',
      'help.a.v': '切换视角',
      'help.a.y': '反转俯仰轴（适应不同手感）',
      'help.a.i': '红色拉烟 开 / 关（手柄 RB）',
      'help.a.l': '力的箭头与名称 开 / 关',
      'help.a.p': '暂停 / 继续',
      'help.a.h': '俯仰滚转归零（改平）',
      'help.a.n': '回跑道重新起飞',

      'note.sim': '物理步长 120 Hz，舵机按真实速率限制；帆面侧向升力已计入偏航与滚转耦合。鼠标拖动画面可转视角，双击复位。',
      'note.crash': '机体触地损伤，按 N 回跑道重新起飞。',
      'note.stall': '失速：迎角超过',
      'note.ready': '推油门到 60% 以上，滑跑后拉杆起飞。',
      'note.ground': '在地面：油门不足时机体不动。',
      'note.sail': '偏航时帆面产生侧向升力，小半径盘旋就靠它。',
      'note.axes': '没有副翼：A / D 打的就是方向舵，舵一偏机身自己就滚过去。',

      'unit.mps': 'm/s',
      'unit.kmh': 'km/h',
      'unit.m': 'm',
      'unit.ms': 'm/s',
      'unit.deg': '°',
      'unit.g': 'g',
      'unit.pct': '%',
      'unit.v': 'V',
      'unit.a': 'A',
      'unit.rpm': 'rpm',
      'unit.n': 'N',

      'param.mass': '整机质量',
      'param.wingArea': '升力面积',
      'param.sailArea': '帆面面积',
      'param.thrust': '满油静推力',
      'param.cg': '重心前后',
      'param.gyro': '增稳增益',
      'param.expo': '摇杆指数',
      'param.rate': '舵量倍率',
      'param.wind': '风速',
      'param.windDir': '风向',
      'param.gust': '扰动强度',
      'param.timeScale': '时间倍率',
      'param.smokeRate': '拉烟浓度',
      'param.camDist': '视距',

      'group.airframe': '机体',
      'group.control': '操控手感',
      'group.weather': '天气',
      'group.scene': '场景',

      'fallback.title': '这个浏览器不支持 WebGL',
      'fallback.body': '样机需要 WebGL 才能绘制三维视图。请换用 Edge 或 Chrome，或在设置里打开硬件加速。',
      'crash.title': '视图出错',
      'foot.version': '样机',
    };

    const EN = {
      'nav.label': 'Sailboat sim',
      'title': 'Flying sailboat prototype',
      'subtitle': 'Simplified model: 2.04 m long, 1.40 m span, no ailerons - linked elevators, rudder-coupled roll',
      'badge.live': '3D live',
      'badge.paused': 'Paused',
      'badge.invertY': 'Invert Y',
      'badge.smoke': 'Smoke',
      'badge.rec': 'Recording',
      'badge.crash': 'Crashed',

      'hud.speed': 'Airspeed',
      'hud.alt': 'Altitude',
      'hud.vs': 'Vario',
      'hud.throttle': 'Throttle',
      'hud.heading': 'Heading',
      'hud.pitch': 'Pitch',
      'hud.roll': 'Roll',
      'hud.alpha': 'AoA',
      'hud.beta': 'Sideslip',
      'hud.gload': 'G load',
      'hud.batt': 'Battery',
      'hud.volt': 'Voltage',
      'hud.amp': 'Current',
      'hud.rpm': 'RPM',
      'hud.thrust': 'Thrust',
      'hud.wind': 'Wind',
      'hud.stall': 'Stall',
      'hud.yawRate': 'Yaw rate',
      'hud.rollRate': 'Roll rate',
      'hud.rate': 'Pitch rate',
      'hud.ground': 'Ground',
      'hud.idle': 'Ready',
      'hud.air': 'Airborne',

      'view.chase': 'Chase view',
      'view.spectator': 'Runway view',
      'view.orbit': 'Orbit view',
      'view.toggleHint': 'Cycle view (V)',

      'sec.logic': 'Motion logic',
      'logic.hint': 'No ailerons on this airframe: the linked elevators fly pitch, and roll is coupled to yaw through the rudder. The chain below is the whole motion logic: rudder -> yaw -> sideslip -> sail and dihedral -> roll -> turn.',
      'sec.flight': 'Flight data',
      'sec.stick': 'Stick input',
      'sec.channels': 'Servo channels',
      'sec.tuning': 'Tuning',
      'sec.env': 'Scene and view',
      'sec.record': 'Record and export',
      'sec.help': 'How to fly',

      'stick.throttle': 'Throttle',
      'stick.elevator': 'Elevator',
      'stick.aileron': 'Aileron',
      'stick.rudder': 'Rudder',
      'stick.pad': 'Drag the sticks, or use a gamepad: left stick flies, LT slows / RT speeds up (springs back to 50%), right stick looks around, Start pauses',
      'stick.gamepad': 'Transmitter',
      'stick.gamepadFound': 'connected',
      'stick.gamepadNone': 'not detected',
      'stick.gamepadHint': 'Plug the radio in over USB, choose Joystick mode and move a stick once',

      'ch.aileronL': 'L flaperon',
      'ch.aileronR': 'R flaperon',
      'ch.elevator': 'Elevator (linked)',
      'ch.rudder': 'Rudder',
      'ch.throttle': 'Throttle',
      'ch.smoke': 'Smoke',
      'ch.head.us': 'Pulse',
      'ch.hint': 'Two servo channels plus throttle: the linked elevator pair is one channel, roll has none.',

      'btn.reset': 'Respawn',
      'btn.level': 'Level out',
      'btn.trim': 'Trim',
      'btn.pause': 'Pause',
      'btn.resume': 'Resume',
      'btn.smoke': 'Smoke',
      'btn.view': 'Camera',
      'btn.record': 'Start recording',
      'btn.stop': 'Stop and download CSV',
      'btn.snapshot': 'Copy snapshot JSON',
      'btn.saveDefaults': 'Save as defaults',
      'btn.restoreDefaults': 'Restore defaults',
      'btn.clearDefaults': 'Clear custom defaults',
      'btn.copyParams': 'Copy parameters JSON',

      'rec.idle': 'Not recording',
      'rec.count': 'Recorded',
      'rec.rows': 'rows',
      'rec.saved': 'Defaults saved at',
      'rec.never': 'No saved defaults yet',

      'help.title': 'Controls',
      'help.key': 'Key',
      'help.action': 'Action',
      'help.k.ws': 'W / S',
      'help.k.ad': 'A / D',
      'help.k.shift': 'Shift',
      'help.k.space': 'Space',
      'help.k.v': 'V',
      'help.k.y': 'Y',
      'help.k.i': 'I / RB',
      'help.k.l': 'L',
      'help.k.p': 'P',
      'help.k.h': 'H',
      'help.k.n': 'N',
      'help.a.ws': 'Pitch (pull / push)',
      'help.a.ad': 'Left / right rudder (roll is coupled, no ailerons)',
      'help.a.shift': 'Throttle up (hold)',
      'help.a.space': 'Throttle down (hold)',
      'help.a.v': 'Cycle camera',
      'help.a.y': 'Invert the pitch axis',
      'help.a.i': 'Red smoke on / off (RB on a pad)',
      'help.a.l': 'Force arrows and labels on / off',
      'help.a.p': 'Pause / resume',
      'help.a.h': 'Zero pitch and roll',
      'help.a.n': 'Back to the runway',

      'note.sim': '120 Hz physics, real servo rate limits; sail side force couples yaw into roll. Drag the picture to orbit the camera, double-click to reset.',
      'note.crash': 'Airframe damaged on the ground - press N to respawn.',
      'note.stall': 'Stall: AoA above',
      'note.ready': 'Throttle past 60%, roll out and pull.',
      'note.ground': 'On the ground: not enough thrust to move.',
      'note.sail': 'In yaw the sail makes side lift - that is what buys the tight turns.',
      'note.axes': 'No ailerons: A / D is the rudder, and the airframe banks itself into the turn.',

      'unit.mps': 'm/s',
      'unit.kmh': 'km/h',
      'unit.m': 'm',
      'unit.ms': 'm/s',
      'unit.deg': 'deg',
      'unit.g': 'g',
      'unit.pct': '%',
      'unit.v': 'V',
      'unit.a': 'A',
      'unit.rpm': 'rpm',
      'unit.n': 'N',

      'param.mass': 'All-up mass',
      'param.wingArea': 'Lifting area',
      'param.sailArea': 'Sail area',
      'param.thrust': 'Static thrust',
      'param.cg': 'CG position',
      'param.gyro': 'Rate damping',
      'param.expo': 'Stick expo',
      'param.rate': 'Throw scale',
      'param.wind': 'Wind speed',
      'param.windDir': 'Wind from',
      'param.gust': 'Gusts',
      'param.timeScale': 'Time scale',
      'param.smokeRate': 'Smoke density',
      'param.camDist': 'View distance',

      'group.airframe': 'Airframe',
      'group.control': 'Stick feel',
      'group.weather': 'Weather',
      'group.scene': 'Scene',

      'fallback.title': 'This browser has no WebGL',
      'fallback.body': 'The prototype needs WebGL for its 3D view. Use Edge or Chrome, or enable hardware acceleration.',
      'crash.title': 'View error',
      'foot.version': 'Prototype',
    };

    let localeSvc = null;
    const localeListeners = [];

    function T(key) {
      let id = 'zh';
      try {
        const snap = localeSvc && localeSvc.getSnapshot ? localeSvc.getSnapshot() : null;
        const raw = snap && (snap.id || snap.locale || snap.language);
        if (raw && String(raw).toLowerCase().indexOf('zh') === 0) id = 'zh';
        else if (raw) id = 'en';
      } catch (err) { id = 'zh'; }
      const dict = id === 'en' ? EN : ZH;
      if (dict[key] !== undefined) return dict[key];
      return ZH[key] !== undefined ? ZH[key] : key;
    }

    /* ================================================================== *
     * 1. Vector / quaternion / matrix helpers
     * ================================================================== */
    function v3(x, y, z) { return { x: x, y: y, z: z }; }
    function vadd(a, b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
    function vsub(a, b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
    function vmul(a, s) { return v3(a.x * s, a.y * s, a.z * s); }
    function vdot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
    function vcross(a, b) {
      return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
    }
    function vlen(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
    function vnorm(a) { const l = vlen(a) || 1; return v3(a.x / l, a.y / l, a.z / l); }
    /** Swing a camera offset around a focus point: yaw about world Y, then pitch. */
    function orbitAround(eye, focus, yaw, pitch) {
      const dx = eye.x - focus.x, dy = eye.y - focus.y, dz = eye.z - focus.z;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const rx = dx * cy + dz * sy;
      const rz = -dx * sy + dz * cy;
      const r = Math.sqrt(rx * rx + rz * rz);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const r2 = r * cp + dy * sp;
      const y2 = dy * cp - r * sp;
      const k = r > 1e-6 ? r2 / r : 0;
      return v3(focus.x + rx * k, focus.y + y2, focus.z + rz * k);
    }
    function vlerp(a, b, t) { return v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }

    function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function smoothstep(e0, e1, x) {
      const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
      return t * t * (3 - 2 * t);
    }
    const DEG = Math.PI / 180;
    const RAD = 180 / Math.PI;

    function quatMul(a, b) {
      return {
        w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
        x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
        y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
      };
    }
    function quatNormalize(q) {
      const l = Math.sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z) || 1;
      return { w: q.w / l, x: q.x / l, y: q.y / l, z: q.z / l };
    }
    function quatFromAxisAngle(axis, angle) {
      const a = vnorm(axis);
      const s = Math.sin(angle / 2);
      return { w: Math.cos(angle / 2), x: a.x * s, y: a.y * s, z: a.z * s };
    }
    function quatRotate(q, v) {
      const w = q.w, x = q.x, y = q.y, z = q.z;
      const tx = 2 * (y * v.z - z * v.y);
      const ty = 2 * (z * v.x - x * v.z);
      const tz = 2 * (x * v.y - y * v.x);
      return v3(
        v.x + w * tx + (y * tz - z * ty),
        v.y + w * ty + (z * tx - x * tz),
        v.z + w * tz + (x * ty - y * tx),
      );
    }
    function quatConj(q) { return { w: q.w, x: -q.x, y: -q.y, z: -q.z }; }
    function quatFromEuler(pitch, roll, yaw) {
      const qy = quatFromAxisAngle(v3(0, 1, 0), yaw);
      const qp = quatFromAxisAngle(v3(1, 0, 0), pitch);
      const qr = quatFromAxisAngle(v3(0, 0, 1), roll);
      return quatNormalize(quatMul(quatMul(qy, qp), qr));
    }
    function eulerFromQuat(q) {
      const sinP = clamp(2 * (q.w * q.x - q.y * q.z), -1, 1);
      const pitch = Math.asin(sinP);
      const roll = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.x * q.x + q.z * q.z));
      const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
      return { pitch: pitch, roll: roll, yaw: yaw };
    }

    function m4identity() {
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    }
    function m4mul(a, b) {
      const o = new Array(16);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          let s = 0;
          for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
          o[i * 4 + j] = s;
        }
      }
      return o;
    }
    function m4perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      const nf = 1 / (near - far);
      return [
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, 2 * far * near * nf, 0,
      ];
    }
    function m4lookAt(eye, target, up) {
      const z = vnorm(vsub(eye, target));
      const x = vnorm(vcross(up, z));
      const y = vcross(z, x);
      return [
        x.x, y.x, z.x, 0,
        x.y, y.y, z.y, 0,
        x.z, y.z, z.z, 0,
        -vdot(x, eye), -vdot(y, eye), -vdot(z, eye), 1,
      ];
    }
    function m4fromQuatPos(q, p) {
      const x = q.x, y = q.y, z = q.z, w = q.w;
      const x2 = x + x, y2 = y + y, z2 = z + z;
      const xx = x * x2, xy = x * y2, xz = x * z2;
      const yy = y * y2, yz = y * z2, zz = z * z2;
      const wx = w * x2, wy = w * y2, wz = w * z2;
      return [
        1 - (yy + zz), xy + wz, xz - wy, 0,
        xy - wz, 1 - (xx + zz), yz + wx, 0,
        xz + wy, yz - wx, 1 - (xx + yy), 0,
        p.x, p.y, p.z, 1,
      ];
    }
    function m4rotX(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
    }
    function m4rotY(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
    }
    function m4rotZ(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    }
    function m4translate(p) {
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.x, p.y, p.z, 1];
    }
    function m4scale(s) {
      return [s.x, 0, 0, 0, 0, s.y, 0, 0, 0, 0, s.z, 0, 0, 0, 0, 1];
    }
    function m4invert(m) {
      const inv = new Array(16);
      inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
      inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
      inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
      inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
      inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
      inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
      inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
      inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
      inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
      inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
      inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
      inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
      inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
      inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
      inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
      inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
      const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
      const d = det === 0 ? 1 : 1 / det;
      for (let i = 0; i < 16; i++) inv[i] *= d;
      return inv;
    }
    function m4normalMat(m) {
      const inv = m4invert(m);
      return [
        inv[0], inv[1], inv[2],
        inv[4], inv[5], inv[6],
        inv[8], inv[9], inv[10],
      ];
    }

    /* ================================================================== *
     * 2. Palette, airframe frame, tuning parameters
     * ================================================================== */
    const PAL = {
      hull: [0.315, 0.345, 0.385],
      hullLight: [0.52, 0.555, 0.60],
      hullDark: [0.16, 0.175, 0.20],
      sail: [0.90, 0.895, 0.86],
      pod: [0.42, 0.46, 0.50],
      white: [0.455, 0.470, 0.495],   // hull grey
      hull: [0.56, 0.58, 0.62],
      sail: [0.94, 0.94, 0.92],
      surface: [0.90, 0.52, 0.22],
      prop: [0.22, 0.23, 0.25],
      spinnerYellow: [0.985, 0.830, 0.075],
      forceLift: [0.35, 0.95, 0.55],
      forceThrust: [1.00, 0.58, 0.12],
      forceDrag: [0.35, 0.68, 1.00],
      forceSide: [0.95, 0.32, 0.78],
      forceElev: [0.55, 0.92, 1.00],
      forceRud: [0.85, 0.95, 0.25],
      bark: [0.32, 0.24, 0.17],
      leafTree: [0.20, 0.42, 0.20],
      leafBush: [0.30, 0.50, 0.24],
      leafBlossom: [0.82, 0.55, 0.62],
      shell1: [0.955, 0.945, 0.915],
      shell2: [0.955, 0.905, 0.715],
      shell3: [0.955, 0.845, 0.835],
      elevator: [0.92, 0.45, 0.16],
      rudder: [0.13, 0.62, 0.58],
      smoke: [0.92, 0.85, 0.82],
      skyTop: [0.16, 0.36, 0.68],
      skyHorizon: [0.70, 0.80, 0.90],
      fog: [0.72, 0.80, 0.90],
    };

    /* The packed geometry is already in the body frame (metres, quantised to
     * 0.5 mm): X starboard, Y up, Z aft, origin at the CG. */
    const AIR = {
      cx: 0.0,
      cy: 0.0,
      cz: 0.0,
      s: 0.001,
    };
    function cadToBody(x, y, z) {
      return v3((x - AIR.cx) * AIR.s, (y - AIR.cy) * AIR.s, (z - AIR.cz) * AIR.s);
    }

    const GROUND_Y = 0;
    const KEEL_DROP = 0.260;      // body y of the lowest hull point
    const RHO = 1.225;

    const DEFAULT_PARAMS = {
      mass: 12.0,
      wingArea: 1.20,
      sailArea: 0.95,
      thrust: 167,
      cg: 0.0,
      gyro: 0.35,
      expo: 0.35,
      rate: 1.0,
      rudderBank: 0.8,
      slipWash: 1.0,
      pitchWash: 0.75,
      wind: 1.5,
      windDir: 70,
      gust: 0.25,
      timeScale: 1.0,
      smokeRate: 0.6,
      camDist: 1.0,
    };

    const PARAM_SPECS = [
      { key: 'mass', group: 'airframe', min: 6, max: 18, step: 0.1, unit: 'kg', digits: 1 },
      { key: 'wingArea', group: 'airframe', min: 0.38, max: 1.8, step: 0.01, unit: 'm2', digits: 2 },
      { key: 'sailArea', group: 'airframe', min: 0.5, max: 1.5, step: 0.01, unit: 'm2', digits: 2 },
      { key: 'thrust', group: 'airframe', min: 60, max: 220, step: 1, unit: 'N', digits: 0 },
      { key: 'cg', group: 'airframe', min: -0.08, max: 0.08, step: 0.005, unit: 'm', digits: 3 },
      { key: 'gyro', group: 'control', min: 0, max: 1, step: 0.01, unit: '', digits: 2 },
      { key: 'expo', group: 'control', min: 0, max: 0.8, step: 0.01, unit: '', digits: 2 },
      { key: 'rate', group: 'control', min: 0.4, max: 1.8, step: 0.01, unit: 'x', digits: 2 },
      { key: 'rudderBank', group: 'control', min: 0, max: 2.4, step: 0.02, unit: '', digits: 2 },
      { key: 'slipWash', group: 'airframe', min: 0, max: 2, step: 0.05, unit: 'x', digits: 2 },
      { key: 'pitchWash', group: 'airframe', min: 0, max: 2, step: 0.05, unit: 'x', digits: 2 },
      { key: 'wind', group: 'weather', min: 0, max: 9, step: 0.1, unit: 'm/s', digits: 1 },
      { key: 'windDir', group: 'weather', min: 0, max: 359, step: 1, unit: 'deg', digits: 0 },
      { key: 'gust', group: 'weather', min: 0, max: 1, step: 0.01, unit: '', digits: 2 },
      { key: 'timeScale', group: 'scene', min: 0.25, max: 2, step: 0.05, unit: 'x', digits: 2 },
      { key: 'smokeRate', group: 'scene', min: 0, max: 1, step: 0.01, unit: '', digits: 2 },
      { key: 'camDist', group: 'scene', min: 0.6, max: 2.2, step: 0.05, unit: 'x', digits: 2 },
    ];

    const PARAM_GROUPS = [
      { id: 'airframe', titleKey: 'group.airframe' },
      { id: 'control', titleKey: 'group.control' },
      { id: 'weather', titleKey: 'group.weather' },
      { id: 'scene', titleKey: 'group.scene' },
    ];

    /* Servo map: this airframe has no ailerons. The two elevators are one
     * mechanically linked channel; roll is coupled to yaw through the rudder. */
    const SERVO_CHANNELS = [
      { id: 'elevator', nameKey: 'ch.elevator', range: 35, home: 0 },
      { id: 'rudder', nameKey: 'ch.rudder', range: 35, home: 0 },
      { id: 'throttle', nameKey: 'ch.throttle', range: 100, home: 0 },
    ];
    const SERVO_RATE = 480;   // deg per second of deflection slew

    function sliderRange(spec, params) {
      return { min: spec.min, max: spec.max };
    }
    function fmtSigned(v, digits) {
      const s = Math.abs(v).toFixed(digits);
      return (v < 0 ? '-' : '') + s;
    }

    /* Packed geometry (tools/pack_geom_simple.py) is injected here at build
     * time. When the file is missing the airframe is generated in code instead,
     * which is what 10-geometry.js falls back to. */
/* generated by tools/pack_geom_simple.py - do not edit by hand */
const GEOM_DATA = {
  q: 0.5,
  parts: {
    body: { n: 7512, m: 3756,
      pos: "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vP/GACb+vf88APP8vf+uAPn9vf+6/v8Cvf9K/yAEvf92/yAEvf/A/1H5vf/TAC/+vv9CAeD4vv9rAaz7vv/2AGD+vv/aADH+vv/D/1D5v/9VAbr7v/9GAIn4v//iADH+v//9/pIDv/8uAHn8v/92/yAEwP9IAGADwP9+AGgEwP8WAWb9wP/oAC7+wf91Aan7wf9t/yAEwf8wAJ78wf87AY38wf/H/0/5wv9aADD4wv8fATD4wv9MAcz+wv+IAOADwv/xACf+wv+CAVQBwv87/8r5wv+TAT77w/+JANwBw//PADkBw/9TAU75xP+dAG8BxP+B/2f5xP8fAVr9xf9+Aab7xv++AdoAxv+gATj/xv9cAEkDxv9jAJUCx/9s/uABx/+fAS7/x/+UAH79x/83AbUByP8CAQn+yP9hADj9yf8oAU/9yf+jAQb6yf/P/035yf9N/yIEyv+kAG4Byv89/yIEy/8bAJT6y/9gAOECy/8KAff9y/82/5j5y/+Q/kH7y//fArf+zP+kAdX6zP9LAPb8zP+i/xz5zf+sAG8Bzf+1AG8Bzf+FAaT7zf/j/+8Ezv+h/xb5zv8y/yIEzv8x/yIEzv9s/zL5zv+SASsCzv8VAeoEzv+j/xX5zv/u/4n5z/8wAUX9z/8TAd/9z/9TADD4z/8nATD4z//TArwAz/+NATj50P9tADMD0P+SAGAD0P9ZARf80P+n/xT50f8EAOb50f+bATz70f88Af390f8eAW8E0f9OAYH80f+PAVj+0f86/m/90f+EAC390v9lARH80v8t/2T50v84AKX80//kArX90/+2/oD60/8aAcj90/+M//740/9vAHgC1P9qAQ781P9eAPj81P9qAHMF1P8dAcD91f8tAHf81f/dAYYC1v82ATz91v+G/vwC1v9O//741v+t/xH51/99AA/91//G/iT61/8d/zH51/9uAQv81/9dAOr81/9YAU751/8wAJD51/93APcC2P8xAOv42P95ADoC2P9bATb82f9wAJf82f/QA2H/2f92/+H42f8rAFv82f90/+L42f+LAaL72f94/+H42v99A2z+2v/ZAPQB2v8SBCIA2v90ALIC2//k/iIE2/97/9/42//a/0j52/8FAd0F2/8F//742/9N/yYF2/8mAfsD3P9EAXsC3P/b/iIE3P88AHP63P/nAjT93f+4AXoF3f8oAZr93f9yAQn83f/W/iIE3f+IAe793f8qAFf83v89AIL43v/IAsEC3v9cAUn83v81AZz93/92AOn83/9fAUX83/+4AfYF3/+z/sr53/+A/9343/+iAfsC3//n/s343/9t/y0F4P9K/7r44P9iAUL84P9FAKv84f9C/7P44f9F/7L44f+4AdME4f93CNIC4f8qA3j94f+OAAsD4f9kAT/84f8CASgG4v8tCNoB4v8zAIH84v9I/7H44v9iAP0F4v/4/pr44v/l/nsE4/+y/v744//E/p344/92AGUC4/8vAYH95P+3/wz55P+4AVkG5P8m/5345P9nAT385P+nBNgB5P+BACIC5P+r/iIE5f97AJwC5f92AQf85f9L/6745f9xAND85f/m/9wF5v8rAGP85v9aAXj85v/pAvT85v+AACcC5v8M/4n45/8P/4j45/+N/qT45/8NAyT95/+dAPwC5/+EAbn95//yAawD5//yAawD5//yAawD5//yAa0D5/8HCF4B6P8Q/4f46P/dDGcF6P/dDIIF6P/B/mn46P9AAS796P/CCMoD6P+bAPsC6P/wAa8D6P8CAr4D6P/U/mr46P+x/m0E6P/x/nX46f9VAK786f+LANAC6f8KAscD6f9N/7UF6f/z/nT46f/vAa8D6f/b/tYE6f8IAsgD6f/l/m346f+mAVoD6f+H/9j46v+eAPcC6v/+AcED6v8yAkoF6v9eAV/86v8T/4T46v/uAbAD6v9fAVz86v8GAsoD6v/V/mH46//BAvYD6/9bAvYF6/9hAVr86/+0/lD46//W/mD46/9t/7wF6/+7/lL46//dDD0F6/92AScD6//C/lT46/+hAPMC6/9bAU757P/xBLMC7P9iAVf87P83Av4D7P/X/l/47P+EACAC7P9lARQD7P+2/kv47P+p/kX47P+t/kb47P9+ADEC7P+w/kf47P9+ADEC7P+j/j/47P+l/kD47P+m/kD47P8uAaAD7P+g/jz47P+h/j347P+f/jv47P8D/t3+7P8O/kf97P8R/oMA7P8z/kH77P85/kAC7P9E/ln67P9M/sr57P9R/lz57P9T/ir57P9U/v/47P9V/q347P9V/mP47P9Y/lL47P9k/kD47P93/jb47P97/iIE7P+N/jT47P+R/jX47P+X/jf47P+a/jj47P+b/jn47P+c/jn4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///dDBUF//99AiAF//8mAFj8//9kAvcE///HAR8E//8OA7UG//+XDbIF//8OA7UG//86DWMF//88AHz8//9pDYsF//+6AQ8E//+8AREE//+XDbIF//9+AiAF//99ADwCAAAOA7UGAABlAvcEAAA6DWMFAABpDYsFAAAOA7UGAAAOA7UGAAA7AHv8AACYDbIFAAAOA7UGAABpDYsFAAAOA7UGAAA6AHr8AAD4/d3+AAAD/kb9AAAF/oQAAAAu/kECAAA5/ln6AAA8/kwFAABC/psFAABC/gwFAABH/ir5AABK/mP4AABg/qsEAABw/iIEAAB0/mQEAACi/jD4AAAd/3v4AABt/7L4AACS/9D4AADD/wH5AADz/0/5AAACAIP5AAANAMr5AAAaAEH6AAAlAEv8AAAlAAr7AAAmAFj8AAAnAK37AAAqAGX8AAAuAML5AAAxALr4AAA5AHn6AAA6AH/4AAA7AHv8AABHADD4AABpAKH8AAB8AHMCAAB8AHECAAB8AGMCAAB8AFoCAAB9AEgCAAB9ADwCAAB/ADcCAACAADQCAACCADECAACFAJsCAACIAC0CAACOACwCAACQACsCAACVACwCAACZAC0CAACbAC4CAACgADMCAAClANcCAAAyATD4AAA2AX0DAAA8AVL9AABLAb/4AABQAd78AABdAU75AABfAWr8AABjAVj8AABrATf8AAB4AQX8AACBAYz9AACQAaD7AACUATb5AACbAWT7AAChATr7AACqAQT6AACtAUP6AACuAXD6AAC4AQwEAAC8AREEAAC+ARMEAAC/ARQEAADAARUEAADAARUEAADAARUEAADAARYEAADAARYEAADIAR8EAADYATIEAAD2AVcEAAATAn4EAAAwAqYEAABLAs4EAABWAt8EAABlAvcEAAB+AiAFAACKAjYFAACWAksFAACsAnYFAADAAqIFAADTAs8FAADfAvEFAADjAvwFAADqArz8AADyAisGAAD+AloGAAAHA4kGAAAOA7UGAADjB+gAAABgCv8CAADdDBUFAABpDYsFAACYDbIFAAAOA7UGAAAOA7UGAABpDYsFAAA7AHv8AACYDbIFAAAOA7UGAAAOA7UGAABpDYsFAAA6DWMFAABlAvcEAAAOA7UGAQB9ADwCAQB+AiAFAQC8AREEAQCXDbIFAQC6AQ8EAQBpDYsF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+ALa/5/++QIHANUB+QLf/6j++gKx/7YD+gKx/0AB+gIQAJ4B+wLm/7z+/AIDAMAB/AIaANz//AKy/5QD/QKw/9QB/QIdAO4A/QLx/+T+/gLS/8P+/gIHAKAB/wICADb/AAO1/4cBAAP9/4YBAAO1/xABAAOz/5MDAAPB/33/AQMPAGIBAgOy/7MBAgOz/7EDAgOu/1YCAgOz/7gDBAO6/4cABAO4/1kBBQP//1wBBwO1/7kDBwO6/+AABwPH/2j/CAO6/zABCAO7/ywBCAO1/5IBCAMCADYBCAPz/ygBCQMRAF4ACgO+/xUBCgO9/8oACwPL/1//DAPr/wMBDAO3/4IBDAMHAOoADAPB//4ADAPo//kADAPO/1v/DQPS/0j/DQPZ/03/DQPB/1kADQPF/+4ADQPe/1T/DgPB/7QADgPH/+YADgPh/+YADgPl/2X/DgO0/7QBDwPb/9wADwPv/4f/DwPM/9sADwP9/87/DwPO/9gADwPV/9YADwPQ/9YAEAPS/9UAEAP2/8wAEAO5/3IBEQPH/54AEgPH/0UAEgPL/9P/EwPK/5QAEwP4/3QAFAO7/2cBFAPL/zsAFAPS/40AFQPS/9X/FQPs/zkAFgPj/x0AFgPS/wYAFgPc/w8AGAOm/40DHAO+/1gBHAOq/24CIAO+/44DIgPB/1MBIgPA/1cBIgO9/44DJQPC/1EBJwOw/90BKQPE/1EBLAO3/5UBLAPF/1IBLwO9/3EBMAPB/2ABMQPF/1cBMQPG/1UBMQPG/1UBMgPF/8YDMwPH/1gBNQPG/zIDNgPN/zEBNgPI/1wBNwPR/yIBNwPT/xsBNwPV/xgBNwPY/xcBNwPX/xcBOQPI/2EBOgOe/4YCOwPI/1oDPAON/4kDPgPJ/2gBPgO3/4oBPwO7/3oBQAO//3IBQAPA/3ABQAPB/24BQQPD/20BQQPD/20BQQPE/20BQQPJ//wCQQPE/20BQQPJ/xQDQQPE/20BQgPD/24BQwPK/3IBQwPD/3ABRQPK/+kCRQPC/3MBRgOi/wICSQO//3kBSgOI/xEDSgPL/4UBSwOa/4oDTAOo/8EBTQPM/40BTQPY/zkBTQPa/zcBTQO9/38BTwOu/6EBUAOy/5IBUQO1/4oBUQO2/4kBUgO3/4cBUgO5/4YBUgO6/4UBUgPM/54CUwO0/xIDUwPN/6QBUwPG/5IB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",
      idx: "bwozC4YK7An7CbQJ1glvCh4KHgoHCtYJvAqZCrIKrQrUCuQK4wogC0YL4wqtCiALrQr/CiALrQrkCv8KRgtaC+MKWgv0CuMKWgtfC/QKeQtdC3ILEQoqCg8KEQoHCioKiQm/B0UHvweJCfQHiQlFCPQHiQmuCEUIrgiJCT8JiQlnCT8JiQkaCmcJGgqUCWcJGgqmCZQJ7AlgCvsJjAhCB0QHjAi0CUIHtAn7CWsJ+wmMCWsJ+wkzCowJMwqOCYwJMwo7Co4JOwp1CY4JOwoMCnUJDAo7CrQKOwr0CrQKOwozCvQKMwrjCvQKMwr7CeMK+wmtCuMK+wlgCq0KYArUCq0KYAqZCtQKmQrVCtQKmQq8CtUKvArXCtUKBwoeCioKHgo2CioKHgpvCjYKbwpyCjYKbwqGCnIKpgkaCtYJGgpvCtYJGgo0C28KNAszC28KNAtdCzMLXQt4CzMLXQt5C3gLtAlrCUIHawlAB0IHawmMCUAHjAk/B0AHjAmOCT8HjglBBz8Hjgl1CUEHQQd1CUUHdQmJCUUHdQkMCokJDAoaCokJDAq0ChoKtAo0CxoKtAr0CjQL9ApdCzQL9ApfC10LXwtyC10LZQqzCi4KNgojCioKhgplCnIKAglbB10HWQtzC1gLLwsYC+cKGAuwCucKGAvYCrAKYQrPCpoKmgq8CrIKzwrSCpoK0gq8CpoK0grXCrwKAgmQCVsHkAkBClsHkAniCQEKfgpoCoUKaApfCoUKXwoZCoUKGQrvCYUKGQr8Ce8JigmpCbAJXgc8CXoIPAkTCXoIPAmpCRMJqQlpCRMJqQmKCWkJQAhvCCoJbwi7CCoJuwhMCSoJTAmYCSoJTAlzCZgJtwmbCZ8J3wm2CcoJygnUCfQJ1AkXCvQJ1AnpCRcKKgojCg8KIwoJCg8KIwoCCgkK6QnzCRcK8wkjChcK8wn6CSMK+gkCCiMK+gn+CQIKzwphCtgKYQqwCtgKYQrtCbAK7QkBCrAK7Qm1CQEKtQmNCAEKjQhbBwEKjQhYB1sHtgnfCdIJ3wnvCdIJ3wkuCu8JLgqFCu8JLgqzCoUKswp+CoUKswrxCn4K8QqCCn4K8QrnCoIK5wpuCoIK5wqwCm4KsApICm4KsAoBCkgKAQooCkgKAQriCSgKtgnSCZ8J0gm3CZ8J0gnvCbcJ7wmpCbcJ7wn8CakJ/AmwCakJQAgqCd4HKglaB94HKglcB1oHmwm3CXMJtwmYCXMJtwmpCZgJqQkqCZgJqQk8CSoJPAlcByoJPAleB1wHygn0Cd8J9AkuCt8J9AkXCi4KFwplCi4KFwojCmUKIwpyCmUKIwo2CnIKMwt4CycLeAtZCycLeAt8C1kLfAtzC1kLLwvnClYL5wpYC1YL5wrxClgL8QpZC1gL8QqzClkLswonC1kLswplCicLZQozCycLZQqGCjMLuAfDB4MHVgiBCFcIgQjPCFcIgQgNCc8IDQkBCc8IDQlqCQEJaglGCQEJagmzCUYJuAf4B8MH+AfwB8MH+AckCPAHJAgqCPAHJAhgCCoIKghgCHUIYAjBCHUIYAi/CMEIvwg7CcEIRgmzCYAJswmICYAJswnHCYgJxwmCCYgJxwmhCYIJoQlaCYIJoQl0CVoJdAk2CVoJdAk7CTYJOwnOCDYJOwm/CM4IhwhlCIgI+gdHCCMIRwg2CCMI7Qf6B7YHEAmqCO4IqgjACO4Iqgi0CMAI/wgbCSAJdgiBCFYIgQh2CIkIdgi6CIkIdgitCLoIrQj/CLoIrQjLCP8IywgbCf8IywgQCRsJEAnLCKoIywh3CKoIywitCHcIrQhHCHcIrQh2CEcIdgg2CEcIdghWCDYI+gftB0cI7Qd3CEcI7QcxCHcIMQiqCHcIMQhlCKoIZQi0CKoIZQiHCLQIiAgmBhAGiAgsBiYGiAgQBo4IEAamCI4IEAZIBqYISAZrCKYISAZNBmsIawhNBmYITQYsCGYITQaIBiwI+QbDBrYHwwbtB7YHwwaCBu0HggYxCO0HggZOBjEITgZlCDEITgYsBmUILAaICGUIXAb6ByMIVwhcBlYIXAY2CFYIXAYjCDYI+gdcBrYHXAb5BrYHXAa1BvkGtQZcBo8GXAZ9Bo8GXAZbBn0GXAZXCF0GVwhYCF0GWAhTCF0GUwhgBl0GUwgoCGAGKAiKBmAGKAjvB4oG7wfBBooG7wfjB8EG4wfMBsEG4wfJB8wGyQfmBswGyQe1B+YG5ga1B/oGtQcGB/oGtQepBwYHqQejBwYHjAcfB5EHHwebB5EHHwcVB5sHFQejB5sHFQcOB6MHDgcGB6MHUwhYCLMIUAipCHEIsQfOB9UHzgcTCNUH1QcQCAIITwgTCFwI1QcTCBAIEwgpCBAIEwhPCCkIkQebB5QHmwedB5QHmwejB50HoweuB50HowepB64HjweVB4sHlQeKB4sHlQefB4oHnwenB4oHnwexB6cHsQe8B6cHsQfVB7wH1QfoB7wH1QcCCOgHjAeRB4sHkQePB4sHkQeUB48HlAeVB48HlAedB5UHnQefB5UHnQeuB58HrgexB58HrgfEB7EHxAfOB7EHxAf5B84H+QcTCM4H+QdQCBMIUAhcCBMIUAhxCFwIqQe1B64HtQfEB64HtQfmB8QH5gf5B8QH5gczCPkHMwhQCPkHMwhnCFAIZwipCFAIZwiZCKkIqQiZCAYJmQgtCQYJmQizCC0JswgsCS0Jswi4CCwJswiZCFMImQgoCFMImQhnCCgIZwjvBygIZwgzCO8HMwjjB+8HMwjmB+MH5gfJB+MH5ge1B8kHuAizCFgIaAgpCE8I0AenB7wHiAe4B4MHiAe+B7gHvgf4B7gHvgfkB/gH5AckCPgH5AcSCCQIEghgCCQIEghKCGAISgi/CGAISgiDCL8IgwjOCL8IgwjFCM4IxQg2Cc4IxQgvCTYJLwlaCTYJLwlWCVoJvAfoB9AHigenB4kHpwfGB4kHpwfQB8YH0AfrB8YH0AcgCOsHfghZCEQIWQglCEQIWQggCCUIIAj+ByUIIAjQB/4H6AcCCNAHAgj+B9AHAggQCP4HEAglCP4HEAgpCCUIKQhECCUIKQhoCEQIaAh+CEQIaAikCH4ILwnFCKQIxQh+CKQIxQiDCH4IgwhZCH4IgwhKCFkISgggCFkISggSCCAIEgjrByAIEgjkB+sH5AfGB+sH5Ae+B8YHvgeJB8YHvgeIB4kHzwi+CFcIvghYCFcIvggpCVgIWglWCYIJVgmICYIJVglbCYgJWwmACYgJWwkpCYAJKQlGCYAJKQm+CEYJvggBCUYJvgjPCAEJWAgpCbgIKQksCbgIKQlbCSwJWwktCSwJWwlWCS0JVgkGCS0JVgkvCQYJLwmpCAYJLwmkCKkIpAhxCKkIpAhoCHEIaAhcCHEIaAhPCFwIpwiOCKYI7ggVCRAJFQkmCRAJJgkbCRAJJgkgCRsJtAjKCMAIygjuCMAIygjNCNAIhwiICLQIiAjKCLQIiAiOCMoIjgjNCMoIjginCM0I7gjKCBUJyggRCRUJygjQCBEJMQkyCSYJMgkzCSYJMQkmCTAJJgknCTAJJgkVCScJFQkdCScJFQkRCR0JGQnMCAUJqwjMCBEJzAgdCREJzAgZCR0JGQknCR0JGQkwCScJawirCKYIqwinCKYIpwirCM0IqwjQCM0IqwgRCdAIZgijCGsIowirCGsIowjCCKsIwgjMCKsIwgj7CMwI+wgFCcwILAhpCGYIaQijCGYIaQiSCKMIkgjCCKMIkgiyCMIIsgj7CMIIiQgNCYEIswlqCZkJagkzCZkJagkmCTMJJglqCSAJagn/CCAJagkNCf8IDQm6CP8IDQmJCLoIgwfDB2IHwwfdB2IHwwfwB90H8AcfCN0H8AcqCB8IKghkCB8IKgh1CGQIdQi1CGQIdQjBCLUIwQg0CbUIwQg7CTQJOwlvCTQJOwl0CW8JdAmoCW8JdAmhCagJoQnYCagJoQnHCdgJxwncCdgJxwmzCdwJswndCdwJswmZCd0JcwlMCWgJUQoxCjgKMwljCZkJMAkZCTEJGQkyCTEJYwn7CHcJMgkZCTMJGQljCTMJGQkFCWMJBQn7CGMJeAiBCXwIgQmiCHwIgQl3CaIIdwmyCKIIdwn7CLIINQogCjwKUQpKClQKMQpRCmIKUQpdCmIKUQpUCl0K/wkxCk0KMQpkCk0KMQpiCmQKTQobChEKGwoHChEKGwoSCgcKEgrWCQcKEgrTCdYJ0wmmCdYJ0wmjCaYJowmUCaYJowmPCZQJjwlnCZQJjwlDCWcJQwk/CWcJQwkiCT8JIgmuCD8JIgmKCK4IighFCK4IighdCEUIXQj0B0UIQwdFB5AHRQeeB5AHRQe/B54HvwfqB54Hvwf0B+oH9Af/B+oH9AddCP8H/wn+CfoJ/gn/CQIK/wkJCgIK/wlNCgkKTQoPCgkKTQoRCg8Kygm2CasJtgmfCasJygmrCdQJqwnpCdQJqwn/CekJ/wnzCekJ/wn6CfMJaAmrCXMJqwmbCXMJqwmfCZsJvAkcCugJOAoxCgsKMQoQCgsKMQr/CRAK/wnrCRAK/wmrCesJvAnVCRwK1Qk1ChwK1QnjCTUK4wkgCjUK4wnCCSAK3QmZCegJmQm8CegJmQljCbwJYwnVCbwJYwl3CdUJdwnjCdUJdwmBCeMJgQnCCeMJgQl4CMIJYgfdB1oH3QfeB1oH3QcfCN4HHwhACN4HHwhkCEAIZAhvCEAIZAi1CG8ItQi7CG8ItQg0CbsINAlMCbsINAlvCUwJbwloCUwJbwmoCWgJqAmrCWgJqAnYCasJ2AnrCasJ2AncCesJ3AkQCusJ3AndCRAK3QkLChAK3QnoCQsK6Ak4CgsK6AkcCjgKHApRCjgKHAo1ClEKNQpKClEKNQo8CkoKtwb4BuwG+AaDB+wGpwUzBuUFMwZcBuUFMwZbBlwGBAVMBTgFTAVwBTgFTAWnBXAFpwWzBXAFpwXlBbMFegVTBvIFUwY/BvIFUwaOBj8GjgaJBj8Gjga3BokGtwa/BokGtwbsBr8GUwZ6BfQFegXmBfQFegVEBeYFRAV/BeYFRAUVBX8FFQVeBX8FFQXwBF4F8AQ2BV4F8AQEBTYFBAUwBTYFBAU4BTAFMwY+BlsGfQZtBo8GtQbDBvkG4wXpBaUFmgW1BZUFCwbjBfMF8wX/BQsGTgYtBiwGtQaPBsMGjwZtBsMGbQaCBsMGbQY9BoIGPQZOBoIGPQYLBk4GCwYtBk4GCwb/BS0G4wULBukFCwYIBukFCwY9BggGPQY+BggGPQZtBj4GbQZbBj4GbQZ9BlsGMwYrBj4GKwYIBj4GKwb5BQgG+QXpBQgG+QW1BekFtQWlBekFtQWaBaUFXQZgBgAGygbMBuYGiweKBxoHigcQBxoHigcIBxAHCAf+BhAHTAaABmMGgAafBmMGgAa2Bp8GtgbaBp8G8wbHBtoGxwafBtoGxwavBp8GrwZlBp8GEgcfBxsHHwchBxsHHweMByEHHwcSBxUHEgcOBxUHEgcBBw4HAQcGBw4HAQfrBgYH6wb6BgYH6wbmBvoG5gbrBsoG6wbhBsoG6wYBB+EGAQf+BuEGAQcSB/4GEgcQB/4GEgcbBxAHGwcaBxAHGwchBxoHIQeLBxoHIQeMB4sHXQYABvsFAAaJBfsFAAYcBokFiQUcBogFHAauBYgFHAZMBq4FTAYMBq4FTAZjBgwGYwZDBgwGYwafBkMGnwZYBkMGnwZlBlgGYAaKBgAGigYcBgAGigbBBhwGwQZMBhwGwQbMBkwGzAaABkwGzAbKBoAGyga2BoAGygbhBrYG4QbaBrYG4Qb+BtoG/gbzBtoG/gYIB/MGEQYMBkMGjQavBrEGrwbHBrEG6QaKB4kHswWMBXAFoAZTBmoG+AaIB4MHoAbLBlMGywaOBlMGywbyBo4G8ga3Bo4G8gb4BrcGxwbzBrEG8wbfBrEG8wYIB98GigfpBggH6QbfBggH6QbEBt8GxAaxBt8GrwaNBnAGjQZaBnAGjQaxBloGsQaSBloGsQbEBpIGEQZLBjYGQwZYBhEGWAZLBhEGWAZlBksG+AbyBogH8gaJB4gH8gbLBokHywbpBokHywagBukGoAbEBukGoAZqBsQGagaSBsQGagYxBpIGMQZaBpIGMQbwBVoGXQb1BVwG9QXlBVwG9QWzBeUFjAVdBXAFXQU4BXAFXQViBTgFOAViBTAFYgU2BTAFYgWGBTYFhgVeBTYFhgXwBV4F8AV/BV4F8AUxBn8FMQbmBX8FMQZqBuYFagb0BeYFagZTBvQFswX1BYwF9QX7BYwF9QVdBvsFrwZwBmUGcAZLBmUGcAZaBksGWgY2BksGWgbwBTYG8AURBjYG8AWGBREGhgUMBhEGhgViBQwGYgWuBQwGYgVdBa4FXQWIBa4FXQWMBYgFjAWJBYgFjAX7BYkFhQWOBY8FjgWfBY8FhQWPBYQFjwWDBYQFjwWCBYMF5wXrBeQF6wWjBeQF6wWfBaMFnwWYBaMFnwWOBZgFJgYOBhAG4wXrBfMF6wX/BfMFDgYmBucFJgbrBecFJgYsBusFLAb/BesFLAYtBv8F4wWlBesFpQWfBesFpQWaBZ8FmgWPBZ8FmgWVBY8FDgZIBhAGowUKBuQFCgbnBeQFCgYOBucF6AWjBZgFnAWOBYUFDgYKBkgGCgZNBkgGCgYSBk0GEgaIBk0GEgZKBogGowXoBQoG6AUSBgoG6AXxBRIG8QVKBhIG8QUjBkoGjgWcBZgFnAXoBZgFnAWvBegFrwXxBegFrwW4BfEFuAUjBvEFuAUBBiMGjwUfBYIFMwanBSsGpwX5BSsGpwVMBfkF+QVMBbUFTAWVBbUFTAWPBZUFjwVMBR8FTAXbBB8FTAUEBdsEBAXcBNsEBAXwBNwE3ATwBOAE8AQPBeAE8AQVBQ8FFQVJBQ8FFQVEBUkFRAWBBUkFRAV6BYEFegX+BYEFegXyBf4F8gVPBv4F8gU/Bk8GPwaTBk8GPwaJBpMGiQbSBpMGiQa/BtIGvwbsBtIG7AZiB9IG7AaDB2IHrwVBBbgFAQY3BRMGOAb1BDwGHgdFB0MHuwbwBsUGBwYDBnYFawWBBfgFgQX+BfgFWgfRBmIH0QbSBmIH0gbRBpMG0QZPBpMG0QZzBk8G/gVPBvgFTwZFBvgFTwZzBkUGDAVOBR0FTgVGBR0FTgVrBUYFzgQMBboEDAXjBLoEDAXtBOME7QQMBQEFDAUXBQEFDAUdBRcFuwS6BL8EuwS3BLoEvwS6BMYEugTQBMYEugTjBNAEaQSnBJ4EpwRpBKkEaQSwBKkEaQSKBLAETwXkBCQF5AQRBSQF5ASmBBEFpgThBBEFpgSeBOEEngSyBOEEngSnBLIE5ARPBRsFTwUoBRsFTwV2BSgFdgWTBSgFdgUDBpMFBwZvBgMGbwYqBgMGbwa7BioGuwZWBioGuwbFBlYG8AZFB8UGRQcRB8UGRQceBxEHWQSKBFQEigRSBFQEigRpBFIEEwY3BTgGNwX1BDgGNwXVBPUE1QSZBPUE1QSFBJkEhQR9BJkEhQRsBH0EhAWDBYUFgwWcBYUFgwWCBZwFggUfBZwFnAVUBa8FVAVBBa8FVAX8BEEF/ATiBEEF/ATRBOIE0QSdBOIEYgRlBFkEZQSKBFkEZQSCBIoEggSoBIoEggStBKgEawVOBYEFTgVJBYEFTgUMBUkFDAUPBUkFDAXOBA8FzgTgBA8FzgTcBOAE2wTcBK0E3ASoBK0E3ATOBKgEzgSKBKgEzgS6BIoEugSwBIoEugS3BLAEhQTVBJ0E1QTiBJ0E1QQ3BeIENwVBBeIENwUBBkEFAQa4BUEFnAUfBVQFHwX8BFQFHwXbBPwE2wTRBPwE2wStBNEErQSdBNEErQSCBJ0EggSFBJ0EggRlBIUEZQRsBIUEZQRiBGwEIgeHB4YHHAeGBxgHhgcPBxgH2Qa0BtsGRgZpBiQGRgYkBvoFJAaoBfoFJAagBagF1gahBtkGoQa0BtkGoQaDBrQG7waGB4UHDweGBw0HhgcABw0HhgfvBgAHIgeGByAHhgcdByAHhgccBx0HhQeEB/EGhAcEB/EGhAeCBwQH8QaAB38H8QYEB4AHBAeBB4AHBAeCB4EHfwd+B/YGfgd9B/YG1gbYBqEG2AauBqEG2AbeBq4GUgYlBmwGJQZpBmwGaQYlBiQGJQagBSQGJQZSBqAFUgb8BaAFUgaLBvwFiwZEBvwFiwa5BkQGuQZ6BkQGuQbgBnoGewcWB3wHFgd9B3wHFgcJB30HCQf2Bn0HCQf/BvYGCwcZB3gHGQd5B3gHGQd6B3kHdwf/BngH/wYLB3gH/wYJBwsHCQcZBwsHCQcWBxkHFgd6BxkHFgd7B3oH3gbkBq4G5AbNBq4G5AZzB80Gqwb1BtMG9QYFB9MG9QYUBwUH4Aa5BvsGuQblBvsGuQaLBuUGiwbABuUGiwZSBsAGUgaVBsAGUgZsBpUGcwfkBnQH5AZ1B3QH5AZ2B3UH7waFB9sGhQfZBtsGhQfxBtkG8QbWBtkG8QZ/B9YGfwfYBtYGfwf2BtgG9gbeBtgG9gb/Bt4G/wbkBt4G/wZ3B+QGdwd2B+QGcgdrB3MHawdqB3MHDAdzB2oH4Ab7BgcH+wYMBwcH+wblBgwH5QZzBwwH5QbABnMHwAbNBnMHwAaVBs0GlQauBs0GlQZsBq4GbAahBq4GbAZpBqEGaQaDBqEGaQZGBoMGZgbtBtcG7QYDB9cG7QYTBwMHagcTBxQHEwcFBxQHEwftBgUH7QbTBgUH7QZmBtMGZgarBtMGZgYEBqsGAwcTB2oH1wYDBwIHAwdqBwIH+gWoBW0FqAVRBW0FqAWgBVEFoAVFBVEFoAX8BUUF/AVcBUUF/AVEBlwFRAYEBlwFRAZ6BgQGegarBgQGegbgBqsG4Ab1BqsG4AYHB/UGBwcUB/UGBwcMBxQHDAdqBxQHCAk+CawFPgl3BawFPglTCXcFUwllBXcFUwlXCWUFVwlhBWUFVwlKCWEFSgltBWEFSgm5CG0FuQj6BW0FuQhtCPoFbQhGBvoFbQgwCEYGMAiDBkYGMAj7B4MG+we0BoMG+wfUB7QG1AfbBrQG1AfAB9sGDQcAB68HAAfAB68HAAfvBsAH7wbbBsAHHAeSBx0HkgcgBx0HkgeOByAHkwcPB5cHDwegB5cHDwcNB6AHDQeiB6AHDQevB6IHkweSBw8HkgcYBw8HkgccBxgHjgeNByAHjQciByAHjQeHByIHHAIdAh8CHQIeAh8ChQMKA5kDIQXVBXIFfwP2A0EDdAPuAioDfwMyBPYDMgSjBPYDMgTvBKMEcgVIBSEFSAWzBCEFSAVCBbMEwAQ6BfoE+gSYBMAEmARLBMAEmAQtBEsEhgMmA7YDhgMWAyYDFgPsAiYDFgPeAuwC3gLdAuwC3gLQAt0C1wLuAusC7gJBA+sC7gJ0A0EDdAN/A0EDOgXABEIFwASzBEIFwARLBLMESwS2A7MESwQtBLYDLQSGA7YDhQOUA0kDlAN6A0kDlAPsA3oD7AMoBHoDxgUQBccF3wScBMoFnATIBcoFnARvBMgFbwTGBcgFbwRrBMYFawQQBcYFawR7BBAFKATsA98E7AOcBN8E7AOUA5wElANvBJwElAOFA28EhQNrBG8EhQOZA2sEmQN7BGsEtgMmA08DJgMJA08DJgPsAgkD7AL3AgkD7ALdAvcC6wJBAwoDQQOZAwoDQQP2A5kD9gN7BJkD9gOjBHsEowQQBXsEowTvBBAF7wTHBRAF7wTJBccF1QUhBcoFIQXfBMoFIQWzBN8EswQoBN8EswS2AygEtgN6AygEtgNPA3oDTwNJA3oDTwMJA0kDCQOFA0kDCQP3AoUD9wIKA4UD9wLdAgoD3QLrAgoD3QLQAusC0ALXAusCzwUaBs4FRwZ3BpwGGQYWBskFFgbHBckFFgYVBscFFQbGBccFFQYXBsYFFwbIBcYFFwYYBsgFGAbKBcgFGAYFBsoFBQbVBcoFzgUaBs0FGgbMBc0FGgYZBswFGQbLBcwFGQbJBcsFzwXQBRoG0AUdBhoG0AXRBR0GowZ5Bh0GeQYaBh0GeQZ4BhoGeAYZBhoGeAZ1BhkGdQYWBhkGdQZ0BhYGdAYVBhYGdAZ2BhUGdgYXBhUGdgZ3BhcGdwYYBhcGdwZHBhgGRwYFBhgGLQcsB6MGLAd5BqMGLAcoB3kGKAd4BnkGKAclB3gGJQd1BngGJQckB3UGJAd0BnUGJAcmB3QGJgd2BnQGJgcnB3YGJwd3BnYGJwcvB3cGLwecBncGFgN4AwcD5ALKAs8C4wIqA+4CzQLuAtcC0ALJAtcCyQLNAtcCyQK6As0CFgOGA3gDhgMlBHgDhgMtBCUELQSLBCUELQSYBIsEmAT5BIsEmAT6BPkE3gLZAtAC2QLJAtAC2QLLAskCywK6AskCywK4AroCBwNpA/ECBwN4A2kDeAMTBGkDeAMlBBMEJQRnBBMEJQSLBGcEiwTqBGcEiwT5BOoEKgPjAhED4wLyAhED4wLSAvIC0gLkAvIC0gK/AuQCvwLKAuQCwAKrAq4C8QJNA+cC8QJpA00DaQMBBE0DaQMTBAEEEwQ6BAEEEwRnBDoEZwS0BDoEZwTqBLQEygK/AqwCvwKuAqwCvwLSAq4C0gLAAq4C0gLjAsACrAKuApwCrgKZApwCrgKrApkCqwKaApkCqwKeApoC7gLNAuMCzQLAAuMCzQK6AsACugKrAsACugK4AqsCuAKeAqsCuAKqAp4CFgMHA94CBwPZAt4CBwPxAtkC8QLLAtkC8QLnAssC5wK4AssC5wK9ArgCvQKqArgCXgQfBLQEHwQ6BLQEHwTVAzoE1QMBBDoE1QMrAwEEKwNNAwEEKwMCA00DAgPnAk0DAgPVAucC1QK9AucCpAGpAaoBCwI8AhcCTwJXAkoClwKFApsCvgKhAsICoQLDAsICoQLEAsMCtwKjArwCqAJ8Aq8ChQKAApsCkAKUApYCsQKmArQDpgJsA7QDpgKdAmwDnQLTAmwDnQKYAtMCmAKyAtMCmAKiArICWwJLAlkCeAJ5AnACeQJrAnACeQJXAmsCVwJWAmsCVwJPAlYCWQJ6AlsCegJ8AlsCegKlAnwCpQKvAnwCpQK2Aq8CmwKAAqgCgAJ8AqgCgAJeAnwCXgJbAnwCXgI6AlsCOgJLAlsCOgI3AksCjgKTAqECkwLEAqECkwLGAsQCvAKjAr4CowKhAr4CowJ5AqECeQKOAqECeQJ4Ao4CtgKlArcCpQKjArcCpQJ6AqMCegJ5AqMCegJZAnkCWQJXAnkCWQJLAlcCSwJKAlcCSwI3AkoCYAJUAnICVAJsAnICVAJOAmwCTgJiAmwCTgJDAmICQwI9AmICOgJeAj0CXgJiAj0CXgKAAmICgAJsAmICgAKFAmwChQJyAmwClAKQAosCkAJ0AosCkAKEAnQChAJxAnQChAJ1AnECfwJ3ArECdwKmArECdwJ1AqYCdQKdAqYCdQKEAp0ChAKYAp0ChAKQApgCkAKiApgCkAKWAqICNQIyAiACCwLlATIC5QEgAjIC5QHjASACFwI8AhwCPAIdAhwCPAIeAh0CkAGKAZEBigGTAZEBigGVAZMBkAGGAYoBhgGHAYoBhgGCAYcBngGbAZwBmwGNAZwBqQGzAaoBqgGzAbABswGvAbABswG/Aa8BvwGxAa8BvwG2AbEBjAGfAY0BnwGcAY0BnwG3AZwBhQGLAYIBiwGHAYIBiwGMAYcBjAGKAYcBjAGNAYoBjQGVAYoBjQGbAZUBngGcAaQBnAGpAaQBnAG3AakBtwGzAakBtwHcAbMB3AG/AbMB3AHNAb8BzQG2Ab8BzQHBAbYBKgIhAvIBIQL5AfIBIQL8AfkBMwI0AioCNAIhAioCNAIjAiECIwL8ASECIwIFAvwBCwIyAjwCMgJMAjwCMgI1AkwCNQJNAkwCNQIVAk0C8gH5AcsB+QGiAcsB+QH8AaIB/AGoAaIB/AEFAqgBBQKyAagBBQIQArIBEAK9AbIBEAIiAr0BIgLYAb0BIgIxAtgBMQIVAtgBMQJAAhUCQAJNAhUCywGiAaEBogGFAaEBogGoAYUBqAGLAYUBqAGyAYsBsgGMAYsBsgG9AYwBvQGfAYwBvQHYAZ8B2AG3AZ8B2AEVArcBFQLcAbcBFQI1AtwBNQLNAdwBNQIgAs0BIALBAc0BIALjAcEBWAJTAn8CUwJ3An8CUwJSAncCUgJ1AncCUgJcAnUCXAJxAnUCXAJgAnECYAJ0AnECYAJyAnQCcgKLAnQCcgKFAosChQKUAosChQKXApQCTwJKAjMCSgI0AjMCSgI3AjQCNwIjAjQCNwI6AiMCOgIFAiMCOgI9AgUCPQIQAgUCPQJDAhACQwIiAhACQwJOAiICTgIxAiICTgJUAjECVAJAAjECVAJgAkACYAJNAkACYAJcAk0CXAJMAk0CXAJSAkwCUgI8AkwCUgJTAjwCUwIeAjwCUwJYAh4CEwMyA1UDVQNYAxMD8APxA/MD5APqA+YD6gPrA+YD6gPuA+sDzgPNA88DwAPIA8QDxAPIA8kDyAPLA8kDyAPNA8sDzQPMA8sDzQPOA8wDsgOtA68DrQOnA68DrQOaA6cDcgN+A30DfgOaA30DlgKaAp4ClgKUApoCngKqApYCqgKiApYCqgK9AqICtANsA/8DbAOLA/8DbAPTAosDvQLVAqIC1QKyAqIC1QICA7ICAgPTArICAgMrA9MCKwOLA9MCKwPVA4sD1QP/A4sD1QMfBP8DHwS0A/8DHwReBLQDxgIZA8QCxAIZA8MCGQPCAsMCGQMIA8ICwgIIA74CCAO8Ar4CCAP0ArwCmgKUApkClAKcApkClAKXApwClwKsApwClwKbAqwCmwLKAqwCmwKoAsoCqALPAsoCqAKvAs8CrwLoAs8CrwK2AugCtgL0AugCtgK3AvQCtwK8AvQC6wPuA/AD7gPxA/AD7gPqA/ED6gPeA/ED6gPkA94D5APhA94D5APmA+EDvQPbA8gD2wPNA8gD2wPeA80D3gPPA80D3gPhA88DWANwA3IDcAN+A3IDcAOYA34DmAOaA34DmAOjA5oDowOnA5oDowO9A6cDvQOvA6cDvQPIA68DyAOyA68DyAPAA7IDWANVA3ADVQNTA3ADVQMyA1MDKQN2A1MDdgNwA1MDdgOcA3ADnAOYA3ADnAO7A5gDuwOjA5gDuwPcA6MD3AO9A6MD3APpA70D6QPbA70D6QPtA9sD7QPeA9sD7QPyA94D8gPxA94D8gP1A/ED9QPzA/ED9QP3A/MDzwLoAuoC6AITA+oC6AL0AhMD9AIyAxMD9AIIAzIDCANTAzIDCAMZA1MDGQMpA1MDGQPGAikDuQK0AsgCCwT4A7wDdQMkA3kDJAOOA3kDJAM1A44DJwSqAxsEqgOlAxsEqgNiA6UDYgNUA6UDYgM5A1QDOQMYA1QD5gLIAscCyAK1AscCyAK0ArUCDAR7A/wDewNtA/wDewMiA20DbQMiAw8DIgMAAw8DIgPmAgAD5gLRAgAD5gLHAtECxQKfArsCnwKgArsCnwLFAqQCxQKpAqQCxQLUAqkC1AKzAqkC1ALtArMC7QLMArMC7QI1A8wCNQMBA8wCNQMkAwEDEgSWAwwElgN7AwwElgM8A3sDPAMiA3sDPAP5AiID+QLmAiID+QLhAuYC4QLIAuYC4QLaAsgC2gK5AsgC2gLpArkCvANoAwsEaAOkAwsEaAM0A6QDNANuA6QDNAMXA24DbgMXA0sDFwMxA0sDFwP4AjED+AIjAzED+AL7AiMD+wIbAyMD+wIYAxsDGAMsAxsDGAM5AywDjgM1A6sDNQNzA6sDNQPtAnMD7QInA3MD7QLUAicD1ALzAicD1ALFAvMCxQLpAvMCxQK7AukCuwK5AukCuwKgArkCoAK0ArkCGwSlAxIEpQOWAxIEpQNUA5YDVAM8A5YDVAMYAzwDGAP5AjwDGAP7AvkC+wLhAvkC+wL4AuEC+ALaAuEC+AIXA9oCFwPpAtoCFwM0A+kCNAPzAukCNANoA/MCaAMnA/MCaAO8AycDvANzAycDvAP4A3MD+AOrA3MDkQWZBWcF+QQ/BegEOgVCBWcFQgWRBWcFQgVIBZEFSAVyBZEFlwZkBpYGZAZ8BpYGZAY3BnwGNwZnBnwGNwbtBWcG7QU1BmcG7QUCBjUG1QUCBnIFAgaRBXIFAgbtBZEF7QWZBZEF7QU3BpkFNwYJBpkFNwZkBgkGZAZJBgkGZAaXBkkGlgWYBpkGOgVnBfoEZwX5BPoEZwWZBfkEmQU/BfkEmQUJBj8FCQaWBT8FCQZJBpYFSQaYBpYFSQaXBpgGmgaWBZkG6AQ/BcgEPwVWBcgEPwWWBVYFlgWsBVYFlgWaBqwFmgabBqwFRATCBJMEtQQMBPwDDAS1BBIEtQQbBBIEtQQnBBsE+QToBOoE6AS0BOoE6ATIBLQEyAReBLQEyATCBF4EHgJCAh8CHgJYAkICQgJYAlUCWAJvAlUCWAJ/Am8CfwKCAm8CfwKxAoICggKxApUCsQLlApUCsQK0A+UCtAP8A+UCtANeBPwDXgS1BPwDXgTCBLUEwgQnBLUEwgREBCcESgR2BGAEdgSiBGAEvAUtBb4FLQXUBC8ElQMQBBQEEAQjBBQEEAQ2BCMEbgOiA6QDogMLBKQDogMOBAsEDgSiAxQEogOVAxQEogNuA5UDbgNOA5UDbgNLA04DSwMxA04DXwMjAxsDLAMoAxsDKAOBAxsDKAPdA4EDLAM5AygDOQPdAygDOQNiA90DYgOqA90DqgNEBN0DqgMnBEQEPQQpBBUEKQQqBBUELQUvBKIELwRgBKIELwSBA2AEgQNKBGAEgQMzBEoEMwSBAyoEgQMVBCoEgQPdAxUE3QM9BBUE3QNEBD0ERARfBD0ERASTBF8ENgQQBKsEEAQYBKsEEASVAxgElQNfAxgElQNOA18DTgMjA18DTgMxAyMDGwOBA18DgQMYBF8DgQMvBBgELwSrBBgELwTUBKsE1ARxBasE1AQtBXEFLQV7BXEFLQW8BXsFhgGBAYIBKQIMAhgCSQJuAmMCrgQgBCQEigO3A6cCtwOsA6cCtwMXBKwDPQfdBjoHDwbXA0oFSgXXAzIF1wPBBDIF1wNqBMEECgXrBDgH6wQ5BzgH6wQ7BzkHJAQWBK4E4AIABP0D/QP5A+ACKQPgAnYD4AL5A3YD+QOcA3YD+QO7A5wDuwP5A9wD+QPpA9wD+QPtA+kD7QP5A/ID+QP1A/ID+QP3A/UD/ANtA+UCbQPbAuUCbQMPA9sCDwPWAtsCxwLWAtEC1gIAA9EC1gIPAwADpAKGAp8ChgKgAp8ChgKPAqACjwK0AqACpAKpAoYCqQKBAoYCqQKzAoECdQOtAiQDrQIBAyQDrQLMAgEDawJqAnACagJ4AnACagKNAngCaAKMAmkCeAKNAo4CjQKTAo4CjQLiApMC4gLGApMC4gIpA8YCaAKKAowCigLgAowCigLfAuAC3wIABOAC3wIgBAAEOwfrBAYE6wQWBAYE6wQKBRYECgWuBBYECgU4B64EiQKIAtwCiALYAtwCiAKHAtgChwLOAtgChwKDAs4CgwLBAs4CgwKwAsECsAL6A8ECsALXA/oDZwJmAokCZgKIAokCZgJkAogCZAKHAogCZAJhAocCYQKDAocCYQJ+AoMCfgKwAoMCagTXAxcE1wOsAxcE1wOwAqwDsAKnAqwDsAJ+AqcC3QY9Bw8GPQfXAw8GPQc7B9cDOwf6A9cDOwcGBPoDBgTBAvoDBgQWBMECFgTOAsECFgQkBM4CJATYAs4CJAQgBNgCIATcAtgCIATfAtwC3wKJAtwC3wKKAokCigJnAokCigJoAmcC5QLbApUC2wKSApUC2wLWApIC1gKRApIC1gLHApECxwKPApECxwK1Ao8CtQK0Ao8C/gH9AQMC/QEAAgMC/gEDAgcCAwINAgcCAwIAAg0CAAIGAg0C/gEHAv8BBwITAv8BBwINAhMCDQIZAhMCDQIGAhkCBgIJAhkCRQIoAjkCCQIMAhkCDAIbAhkCDAIpAhsCHwJCAhgCQgIpAhgCQgI4AikCOAIbAikCOAIrAhsCKwIZAhsCKwIkAhkCJAITAhkCJAIIAhMCCAL/ARMCCALwAf8BOQJQAkUCUAJlAkUCUAJVAmUCVQJtAmUCVQJvAm0CkAGSAYYBkgGBAYYBkgGXAYEBlwGDAYEBlwGaAYMBhAGaAaMBoQGFAaABhQGdAaABpwGsAY8BrQGsAbUByQHAAdIB+wH6AfgB+gHzAfgB+gHvAfMB7wHqAfMB7wHmAeoB5gHiAeoB5gHeAeIB3gHXAeIB1wHeAdQB3gHbAdQB3gHmAdsB5gHwAdsB5gHvAfAB7wH/AfAB7wH6Af8B+gH+Af8B+gH7Af4B+wH9Af4B1wHUAdIB1AHTAdIB1AHbAdMB2wHZAdMB2wHwAdkB8AH2AdkB8AEIAvYBCAIaAvYBCAIkAhoCtQHDAa0BwwG8Aa0BwwHMAbwBzAHWAbwBzAH3AdYB0gHTAckB0wHQAckB0wHZAdAB2QHaAdAB2QH2AdoB9gEOAtoB9gEaAg4CGgIoAg4CGgIkAigCJAI5AigCJAIrAjkCKwJQAjkCKwI4AlACOAJVAlACOAJCAlUCrAGtAY8BrQGlAY8BrQG8AaUBvAHFAaUBvAHWAcUB1gESAsUB1gH3ARIC8gEUAioCFAIwAioCFAIRAjACEQIvAjACEQIPAi8CDwIuAi8CDwIsAi4CRwJIAjMCSAJPAjMCywHRAfIB0QEUAvIB0QHPARQCzwERAhQCzwHKARECygEPAhECygEKAg8CCgIsAg8CCgImAiwCKQPiAuAC4gKMAuAC4gKNAowCjQJpAowCjQJqAmkCagJWAmkCagJrAlYCYQJkAj4CZAJBAj4CZAJmAkECZgJEAkECZgJnAkQCZwJGAkQCZwJoAkYCaAJHAkYCaAJpAkcCaQJIAkcCaQJWAkgCVgJPAkgCzAKtArMCrQKBArMCrQJ9AoECfQJfAoECfQJdAl8CXQI/Al8CXQI7Aj8COwIlAj8COwImAiUCJgIBAiUCJgIKAgECCgLEAQECCgLKAcQBygGZAcQBygHPAZkBzwGdAZkBzwHRAZ0B0QGgAZ0B0QHLAaABywGhAaABowGJAYQBiQGUAYQBiQGrAZQBqwHIAZQBqwHoAcgB6AEWAsgB6AEnAhYCJwJJAhYCJwJRAkkCUQJuAkkCUQJzAm4CmgGEAYMBhAGWAYMBhAGUAZYBlAHCAZYBlAHIAcIByAEEAsIByAEWAgQCFgItAgQCFgJJAi0CKgIwAjMCMAJHAjMCMAIvAkcCLwJGAkcCLwIuAkYCLgJEAkYCLgIsAkQCLAJBAkQCLAImAkECJgI+AkECJgI7Aj4COwJhAj4COwJdAmECXQJ+AmECXQJ9An4CfQKnAn4CfQKtAqcCrQKKA6cCrQJ1A4oDpwGPAaMBjwGJAaMBjwGlAYkBpQGrAYkBpQHFAasBxQHoAasBxQESAugBEgInAugBEgI2AicCNgJRAicCNgJaAlECWgJzAlECWgJ2AnMCggJ7Am8CewJtAm8CewJ2Am0CdgJlAm0CdgJaAmUCWgJFAmUCWgI2AkUCNgIoAkUCNgISAigCEgIOAigCEgL3AQ4C9wHaAQ4C9wHMAdoBzAHQAdoBzAHDAdABwwHJAdABwwG1AckBtQHAAckBtQGsAcABggGBAYUBgQGdAYUBgQGDAZ0BgwGZAZ0BgwGWAZkBlgHEAZkBlgHCAcQBwgEBAsQBwgEEAgECBAIlAgECBAItAiUCLQI/AiUCLQJJAj8CSQJfAj8CSQJjAl8CYwKBAl8CYwJuAoECbgKGAoECbgJzAoYCcwKPAoYCcwJ2Ao8CdgKRAo8CdgJ7ApECewKSApECewKCApICggKVApICBQYvBtUFLwYCBtUFLwZVBgIGVQY1BgIGVQaEBjUGhAZnBjUGhAadBmcGnQZ8BmcGnQa4BnwGuAaWBnwGRwZoBgUGaAYvBgUGaAaHBi8GhwZVBi8GhwaqBlUGqgaEBlUGqga8BoQGvAadBoQGvAbcBp0G3Aa4Bp0GnAazBkcGswZoBkcGswbGBmgGxgaHBmgGxgbiBocG4gaqBocG4gbuBqoG7ga8BqoG7gb8BrwG/AbcBrwGLwcwB5wGMAezBpwGMAcuB7MGLgfGBrMGLgcrB8YGKwfiBsYGKwcpB+IGKQfuBuIGKQcqB+4GKgf8Bu4GmwYbCBwIGAj3BxcIKgeXBvwG9wcYCNMHGAiyB9MHGAgqB7IH/AaXBtwGlwa4BtwGlwaWBrgGKgcYCJcGGAiYBpcGGAgZCJgGGQgaCJgGGgiZBpgGGggbCJkGGwiaBpkGGwibBpoGHAgICZsGCAmsBZsGngWNBYAF9AZZB1cH9AbnBlkHsQVZBgYGWQaRBgYGWQawBpEGsAbnBpEGsAbjBucG4wZZB+cGjQVfBYAFXwUHBYAFXwUGBQcFdQTPBHgEeATPBHwEzwTDBHwEzwQHBcMEBwXdBMMEBwUGBd0EzwR1BMQEdQSqBMQEdQR3BKoEdwSTBKoEVgX3BMgE9wTCBMgEdwVWBawFVgV3BfcEdwUcBfcEdwVlBRwFYQU9BWUFPQUcBWUFPQXEBBwFxAT3BBwFxASqBPcEqgTCBPcEqgSTBMIERQU9BVEFPQVtBVEFPQVhBW0FXAX9BEUFWQfjBmoH4wYCB2oH4wawBgIHsAbXBgIHsAZZBtcGWQZmBtcGWQbCBWYGwgUEBmYGwgVABQQGQAVcBQQGQAUNBVwFDQX9BFwFRQX9BD0F/QTEBD0F/QQNBcQEDQXPBMQEDQVABc8EQAUHBc8EQAXCBQcFwgWABQcFwgVZBoAFWQaeBYAFWQaxBZ4F3QSGBMMEcgRfBJMESAf9BkcHVwdPB6wG/QaUBkcHSQdKB/cGSgcXB/cGSgdLBxcH6gb9BvcG/QZJB/cG/QZIB0kHlAb9Bs4G/QboBs4G/QbqBugGLQVqBb4FagUpBr4FagWUBikGlAaMBikGlAbOBowGLQWiBGoFogQZBWoFogR2BBkFdgTeBBkFdgRKBN4ESgSXBN4ESgQzBJcERweUBkYHlAbPBkYHlAZqBc8GagX9Bc8GagUZBf0FGQVzBf0FGQXeBHMF3gQ5BXMF3gSXBDkFlwTsBDkFlwRYBOwEWASGBOwEWARoBIYEaATDBIYEaAR8BMMErAZxBlcHVwdxBvQGcQbnBvQGcQYUBucGFAaRBucGFAaUBZEGlAUGBpEGlAWxBQYGdwR1BHIEdQRoBHIEdQR4BGgEeAR8BGgEcgRoBF8EaAQ9BF8EaARYBD0EWAQpBD0EWASXBCkElwQqBCkElwQzBCoEdwRyBJMERgfPBk8HzwasBk8Hzwb9BawG/QVxBqwG/QVzBXEGcwUUBnEGcwU5BRQGOQWUBRQGOQXsBJQF7AQrBZQF7ASGBCsFsQWUBZ4FlAWNBZ4FlAUrBY0FKwVfBY0FKwWGBF8FhgQGBV8FhgTdBAYFHAIfAgICHwLOAQICzgEfArgBHwK0AbgBHwI9AbQBPQFvAbQBPQHaAG8B2gC9AG8B2gB1AL0AJwAgAB0AIAAaAB0AIAAOABoADgAPABoADgAMAA8AIAAnACIAJwAqACIAJwA/ACoAPwA0ACoAPwB1ADQAdQBGADQAdQDaAEYAAwAMAAIADAAAAAIADAAKAAAACgAJAAAADwAMAA0ADAALAA0ADAAIAAsACAAMAAYADAAEAAYADAADAAQAAQAAAAUAAAAHAAUAAAAJAAcAvACwAMoAvACZALAAmQCAALAAmQB0AIAA3gC8ANkAvADLANkAvADKAMsAUgEJAWIBCQHsAGIBCQHeAOwA3gDqAOwA3gDZAOoAXwBZAF4AXwBgAFkAVwBZAGMAWQBiAGMAWQBgAGIAdABaAIAAWgB6AIAAWgBWAHoAVgBxAHoAVgBXAHEAVwBrAHEAVwBjAGsANwHpACIB+QDlAOQA/wAOAQ8BgQBxAGsAcABiAGAAdwCDAHgAgwB8AHgAlgCKAIkAiQCUAJYArACdAJsAqQCxALQAqQC0AKoAtAC1AKoAtADSALUAmwC2AKwAkwCSAJsAkgCVAJsAZgBkAG8AZABeAG8AZABfAF4AaQBvAGoAeQB2AG8AdgByAG8AaABwAGcAcABsAG4AXwBkAGAAZABwAGAAZABmAHAAZgBnAHAAZgBvAGcAbwBoAGcAbwBpAGgAaQBwAGgAaQBqAHAAagBsAHAAagBvAGwAbwBuAGwAbwByAG4AcgBwAG4AawBjAIEAYwB+AIEAYwBiAH4AYgB8AH4AYgBwAHwAcAB4AHwAcAByAHgAcgB3AHgAcgB2AHcAdgCDAHcAdgB5AIMAnACtALIAiQCKAIMAigB8AIMAigCMAHwAjAB+AHwAjACPAH4AjwCBAH4AjwCHAIEAhwBxAIEAhwB6AHEAnACyALAAsgDKALAAsgDLAMoAuwC+AK0AvgCyAK0AvgDQALIA0ADLALIA+QD/AAAB9gD3AOIA9wDjAOIA9wD4AOMAAAH6APkA+gDlAPkA+gDmAOUA6QDoACIB6AAcASIB6ADnABwB5wAUARwB5wDmABQB5gATARQB5gD6ABMB+gASARMB+gAAARIBAAERARIBAAH/ABEB/wAQAREB/wAPARAB9ADgAO4A4ADfAO4A4ADbAN8A/QD1APQA9QDgAPQA9QDhAOAA4QDbAOAA4QDSANsA2wDSANEA0gDEANEA0gC0AMQAtACzAMQAtACxALMAsQCpAKUAqQCbAKUAqQCqAJsAqgC2AJsAqgC1ALYAtQDTALYAtQDSANMAgACLALAAiwCcALAAiwCYAJwAmACtAJwAmACfAK0AnwC7AK0AnwCeALsAngC6ALsAngCdALoAnQC5ALoAnQCsALkArAC3ALkArAC2ALcAtgDUALcAtgDTANQA0wDjANQA0wDSAOMA0gDiAOMA0gDhAOIA4QD2AOIA4QD1APYA9QD+APYA9QD9AP4A/QALAf4A/QAKAQsBlQCSAJEAkgCJAJEAkgCTAIkAkwCUAIkAkwCbAJQAmwCWAJQAmwCdAJYAnQCKAJYAnQCeAIoAngCMAIoAngCfAIwAnwCPAIwAnwCYAI8AmACHAI8AmACLAIcAiwB6AIcAiwCAAHoA6gDrAOwA6gDZAOsANwE+AekAPgHrAOkAPgFUAesAVAHsAOsAVAFiAewAywDQANkA0ADrANkA0AC+AOsAvgDpAOsAvgC7AOkAuwDoAOkAuwC6AOgAugDnAOgAugC5AOcAuQDmAOcAuQC3AOYAtwDlAOYAtwDUAOUA1ADkAOUA1ADjAOQA4wD5AOQA4wD4APkA+AD/APkA+AD3AP8A9wAOAf8A9wD2AA4B9gANAQ4B9gD+AA0B/gAMAQ0B/gALAQwB1wUhBtYF1wXYBSEG3AUiBtsFIgbaBdsFIgbZBdoF3AXdBSIG3QX3BSIG3QXeBfcF2QUiBtgFIgYhBtgFIgaoBiEGqAanBiEGqAYxB6cGMQcNCKcGlwgNCJgIDQgOCJgIDQgxBw4I4wjiCJgI4giXCJgI4gjhCJcI4wiYCOQImAjlCOQImAjmCOUI5giYCOcImAjoCOcImAi8COgIvAjpCOgI3AiTCN0IkwiUCN0IkwgJCJQICQgKCJQICQgtBwoILQekBgoI0gUeBtEFHgYdBtEFHgakBh0GpAajBh0GpAYtB6MG1gUhBtQFIQYgBtQFIQanBiAGpwamBiAGpwYNCKYGDQgMCKYGDQiXCAwIlwiWCAwIlwjhCJYI4QjfCJYI1AUgBtMFIAYfBtMFIAamBh8GpgalBh8GpgYMCKUGDAgLCKUGDAiWCAsIlgiVCAsIlgjfCJUI3wjeCJUI0wUfBtIFHwYeBtIFHwalBh4GpQakBh4GpQYLCKQGCwgKCKQGCwiVCAoIlQiUCAoIlQjeCJQI3gjdCJQIjwTuBNIEUgXNBcwFxAXABcEF4AXfBd0F3wXeBd0FbgTYBI0E9wMsBEAELASNBEAELAQ8BI0EPARuBI0EzQUmBc4FJgXPBc4FPgVVBWgFVQV+BWgF4AXdBeEF3QXiBeEF3QXcBeIF3AXFBeIF3AXbBcUF2wXDBcUFwAW7BcEFuwW9BcEFuwWtBb0FpgWwBZAFsAWtBZAFsAW5Ba0FuQW9Ba0FxQXDBcQFwwXABcQFwwW/BcAFvwW7BcAFvwW6BbsFugWtBbsFugWqBa0FqgWQBa0FqgWKBZAFigVmBZAFigVpBWYFpgWQBZsFkAWSBZsFkAVmBZIFZgV8BZIFZgVuBXwFbgVmBVoFZgVVBVoFZgVpBVUFaQV+BVUF0QV+BdIFfgXTBdIFfgVpBdMFaQXUBdMFaQWKBdQFigXWBdQFigWqBdYFqgXXBdYFqgW6BdcFugXYBdcFugW/BdgFvwXZBdgFvwXDBdkFwwXaBdkFwwXbBdoF0gTuBFIF7gTNBVIF7gQTBc0FEwUmBc0FQASNBI8EjQTuBI8EjQTYBO4E2AQTBe4E2AT7BBMF+wQmBRMF+wQiBSYFVwUiBTMFIgUYBTMFIgX7BBgF+wTzBBgF+wTYBPME2ASJBPME2ARuBIkEWgVVBVcFVQUiBVcFVQU+BSIFPgUmBSIFPgVoBSYFaAXPBSYFaAV+Bc8FfgXQBc8FfgXRBdAFEQNFAyoDzwPMA84DxQPCA8EDwgOzA8EDwgO1A7MDtQOwA7MDtQOxA7ADsQObA7ADsQOdA5sDnQOHA5sDnQONA4cDjQNnA4cDjQNxA2cDcQM2A2cDcQNWAzYDVgMSAzYDVgNFAxIDRQPyAhIDRQMRA/IC6gLkAs8CZwM2AxMDNgPqAhMDNgMSA+oCEgPkAuoCEgPyAuQCygPJA8sDyQPFA8QDxQPAA8QDxQPBA8ADwQOyA8ADwQOzA7IDswOtA7IDswOwA60DsAOaA60DsAObA5oDmwN9A5oDmwOHA30DhwNyA30DhwNnA3IDZwNYA3IDZwMTA1gDjwQaBEAE5wNFA1YDjQMaBHEDGgQKBHEDGgSRBAoExQNABMIDxQPJA0AEQATzA/cD8wNABPADQATrA/ADQATmA+sD5gNABOEDQATPA+EDQATMA88DzANABMsDQATKA8sDQATJA8oDwgNABLUDQASxA7UDQAQaBLEDGgSdA7EDGgSNA50DzAXLBVIFywUlBVIFJQWkBFIFpATSBFIFpASPBNIEjwSkBBoEpASRBBoEpAQlBZEEJQUWBZEEJQXLBRYFywXvBBYFywXJBe8EMgR/A2QEfwPnA2QEfwN0A+cDdANFA+cDdAMqA0UDcQMKBFYDCgTnA1YDCgSRBOcDkQRkBOcDkQQWBWQEFgUyBGQEFgXvBDIEPAZBBkIGQQZRBkIGQQYbBlEGGwYyBlEGGwa3BTIGtwXuBTIGtwVxBe4FcQV7Be4FUAaFBl4GvgUwBrwFMAYuBrwFMAZXBi4GVwZrBi4GVwZuBmsGbgZ+BmsGfgaFBmsGfgaGBoUGhgaBBoUGgQZeBoUGgQZhBl4GQgZRBlAGUQaFBlAGUQYyBoUGMgZrBoUGMgbuBWsG7gUuBmsG7gV7BS4GewW8BS4GMwedBTQHtgUiBvcFlwW2BasFIwVsBZ0FbAU0B50FbAU1BzQH+AQYBfMEywT+BLwE/gT4BLwE/gQxBfgEMQUYBfgEMQUzBRgFMQX+BDUF/gQJBTUF/gTLBAkFywTnBAkFywSOBOcEjgQ8BecEjgT/BDwF/wQ2BzwF/wQ3BzYHgwS2BHkEQwRJBHkESQSDBHkESQRcBIME8wSJBLYEiQR5BLYEiQRuBHkEbgRDBHkEbgQ8BEMEPAQsBEMEwQX3BcQFqwW2BbAFtgW5BbAFtgX3BbkF9wW9BbkF9wXBBb0FxAX3BcUF9wXiBcUF9wXhBeIF4QX3BeAF9wXfBeAF9wXeBd8FfQVkBYcFZAWiBYcFZAV1BaIFVwVbBVoFWwVuBVoFbgVbBX0FWwVkBX0FWwU7BWQFOwV1BWQFOwVTBXUFfAWXBZIFlwWbBZIFlwWrBZsFqwWmBZsFqwWwBaYFogV1BQ0GdQWdBQ0GdQVTBZ0FUwUjBZ0FUwU7BSMFMQeoBjIHqAZ7BjIHqAYiBnsG9wP5AywE+QNDBCwE+QP9A0ME/QNJBEME/QMABEkEAARcBEkEAAQgBFwE8wS2BPgEtgS8BPgEtgSDBLwEgwTLBLwEgwRcBMsEXASOBMsEXAQgBI4EIAT/BI4EIASuBP8ErgQ3B/8ErgQ4BzcHMwUxBVcFMQVbBVcFMQU1BVsFNQU7BVsFNQUJBTsFCQUjBTsFCQXnBCMF5wRsBSMF5wQ8BWwFPAU1B2wFPAU2BzUHbgV9BXwFfQWXBXwFfQWHBZcFhwW2BZcFhwWiBbYFogUiBrYFogUNBiIGDQZ7BiIGDQadBXsGnQUyB3sGnQUzBzIHkAYwBl8G1AbVBqkG1Qa9BqkG1QbQBr0G0AbJBr0G0AbIBskGyAa+BskGyAbCBr4GKQaMBqkGjAbUBqkGjAbOBtQGvgUpBjAGKQZfBjAGKQapBl8GqQaQBl8GqQa9BpAGvQayBpAGvQbJBrIGyQaiBrIGyQa+BqIGMAaQBlcGkAZuBlcGkAayBm4GsgZ+Bm4GsgaiBn4GogaGBn4GogaBBoYGwgatBr4GrQaiBr4GrQZ/BqIGfwaBBqIGfwZhBoEGFwfUBvcGSwdMBxcHTAfUBhcHTAdNB9QGTQdOB9QG9wbUBuoG1AboBuoG1AbOBugGTgdQB9QGUAfVBtQGUAdRB9UGUQfQBtUGUQdSB9AGUgdTB9AGUwfIBtAGUwdUB8gGwgbIBlYHyAZVB1YHyAZUB1UHngYsCIgGFAhWB+wHwgZWB54GVgcsCJ4GVgcUCCwIXgY0BlAGEwY4BjQGOAZQBjQGOAZCBlAGYgbCBp4GwgZiBq0GYgZ/Bq0GYgY0Bn8GNAZhBn8GNAZeBmEGEwY0BgEGNAYjBgEGNAZiBiMGYgZKBiMGYgaeBkoGngaIBkoGPAZCBjgG9AQbBkEGJgQLBA4ETgRiBFkEDgQUBCYEFAQuBCYEFAQjBC4EIwQ+BC4EIwQ2BD4ENgRdBD4ENgSrBF0EqwTXBF0EqwRxBdcEJgRNBEEEJgQuBE0ELgRjBE0ELgQ+BGMEPgSABGMEPgRdBIAEXQTpBIAEXQTXBOkE1wS3BekE1wRxBbcFQQRmBFoEQQRNBGYETQR0BGYETQRjBHQEYwSVBHQEYwSABJUEgAT0BJUEgATpBPQE6QQbBvQE6QS3BRsGPAb1BEEG9QT0BEEG9QSZBPQEmQSVBPQEmQR9BJUEfQR0BJUEfQRsBHQEbARmBHQEbARiBGYEYgRaBGYEYgROBFoETgRBBFoETgQ1BEEENQQmBEEENQQhBCYEIQQLBCYEKwRCBCIErgMCBPQDeQOTA3UDUgQ5BDsEOQQZBDsEOQQRBBkEEQT+AxkEKwQ1BEIEjgOrA64DqwMCBK4DqwP4AwIE+AMPBAIE+AMLBA8ECwQhBA8EvgMIBP4DCAQZBP4DCAQiBBkEIgQ7BBkEIgRCBDsEQgRSBDsEQgRUBFIEVARCBFkEQgROBFkEQgQ1BE4ENQQrBCEEKwQPBCEEKwQiBA8EIgQCBA8EIgQIBAIECAT0AwIECAS+A/QDvgOuA/QDvgOTA64DkwOOA64DkwN5A44DDQQeBD8EPgc8BwoHUgRMBDkEPAc6BwoHeAVABg8GQAbdBg8GwQR4BTIFeAVKBTIFeAUPBkoFUwTJBGoEyQTBBGoEyQQeBcEEHgV4BcEEDQQXBLcD7wO3A4oD5ASIBKYEiASeBKYEiARMBJ4ETARpBJ4ETARSBGkE8gTkBBsFWQXyBJMF8gQoBZMF8gQbBSgFVAbsBVYG7AUqBlYG7AVZBSoGWQUDBioGWQWTBQMGHgdUBhEHVAbFBhEHVAZWBsUGIwceB0MHHgcjB1QGIwe6BlQGIwc+B7oGtwPvAw0E7wMeBA0E7wMRBB4EEQTvA/4D7wO+A/4D7wOKA74DigOTA74DigN1A5MDsQQUBVMEFAXJBFMEFAVjBckEYwUeBckEYwX2BR4F9gV4BR4F9gVyBngFcgZABngFOQRMBBEETAQeBBEETASIBB4EiAQ/BB4EiASxBD8EsQQNBD8EsQRTBA0EUwQXBA0EUwRqBBcE5ATyBIgE8gSxBIgE8gRZBbEEWQUUBbEEWQXsBRQF7AVjBRQF7AVUBmMFVAb2BWMFVAa6BvYFugZyBvYFugY+B3IGPgdABnIGPgcKB0AGCgfdBkAGCgc6B90GMAAoADEAIQASABMAHQAkACcAJAA/ACcAHQAaACQAGgAeACQAGgAPAB4ADwANAB4ADQAbAB4ADQALABsACwAYABsACwAIABgAGAAIABUACAAUABUACAAGABQABgAEABQABAAQABQABAADABAAAwARABAAAwACABEAAgASABEAAgAAABIAAAATABIAAAABABMAPwAkADwAJAA5ADwAJAAeADkAHgA3ADkAHgAbADcAGwAyADcAGwAYADIAGAAuADIAGAAVAC4AFQAsAC4AFQAUACwAFAAtACwAFAAQAC0AEAAvAC0AEAARAC8AEQAwAC8AEQASADAAEgAoADAAEgAhACgA0gEWAdcB1QCCANcAggCIANcAzgDMAHMAzABlAHMAzADGAGUAxgBhAGUAxgDCAGEAwgBdAGEAwgDBAF0AwQBcAF0AwQDAAFwATAA4AE0AOABOAE0AOAA6AE4AOgBPAE4AOgA7AE8AOwA9AE8ASwBIAEUAUgBbAFgAWwCiAFgAAQECAZIBAgGXAZIBAgEDAZcBAwGaAZcBAwEFAZoBmgEFAaMBBQGnAaMBBQEHAacBpwEHAawBBwEIAawBCAHAAawBCAHSAcABvwABAQQBAQGSAQQBkgFnAQQBkgGQAWcB0gEIARYBCAHOABYBCAEHAc4ABwHMAM4ABwEFAcwABQHGAMwABQEDAcYAAwHCAMYAAwECAcIAAgHBAMIAAgEBAcEAAQHAAMEAAQG/AMAAHwIYAj0BGAIqAT0BGAIMAioB1wEWAeIBFgHqAeIBFgHzAeoB8wEWAfgBFgH7AfgBFgH9AfsB/QEWAQACFgEGAgACFgEqAQYCKgEJAgYCKgEMAgkCOABMADYATAA1ADYATABLADUASwAzADUASwBFADMARQAxADMATwA9AFAAPQCCAFAAPQA+AIIAPgCIAIIAPgBGAIgARgDXAIgARgDaANcAXADAAFsAwACiAFsAwAC/AKIAvwDDAKIAvwAEAcMABAEsAcMABAFnASwBSABLAFIASwBbAFIASwBMAFsATABcAFsATABNAFwATQBdAFwATQBOAF0ATgBhAF0ATgBPAGEATwBlAGEATwBQAGUAUABzAGUAUACCAHMAggDOAHMAggDVAM4A1QAWAc4A1QDXABYB1wAqARYB1wDaACoB2gA9ASoBHAFVASIBPwFlAVoBZQFbAVoBZQFrAVsBawFcAVsBawFuAVwBdQFyAXEBewF3AXkBiAF7AX8BewF8AX8BewF5AXwBdQF3AXIBdwFzAXIBdwF7AXMBewF0AXMBewGIAXQBiAGOAZgBjgGmAZgB4AG5Ad8BuQHdAd8B1QGYAcYBxgGYAbsBmAGuAbsBmAGmAa4BuQHtAesB5wG5AeQBuQHhAeQBuQHgAeEB8QG5AewBuQHpAewBuQHnAekB7QG5AfUBuQH0AfUBuQHxAfQBZAF+AYABfgHuAYABcQFyAXABcgFuAXABcgFdAW4BXQFcAW4BXQFJAVwBSQFbAVwBSQFIAVsBSAFaAVsBSAFGAVoBRgE/AVoBGAELAQoBIAEOAR8BGAEeAQsBHgEMAQsBHgEfAQwBHwENAQwBHwEOAQ0BLwEuATsBLgE6ATsBLgEtAToBDgEgAQ8BIAEQAQ8BIAEhARABIQERARABIQESAREBMQFLATIBSwE0ATIBSwFMATQBTAE1ATQBTAFNATUBTQFRATUBLwE7ATABOwExATABOwFKATEBSgFLATEBSgFeAUsBXgFMAUsBXgFfAUwBXwFNAUwBXwFgAU0BYAFRAU0BYAF2AVEBdgF4AVEBLQEuAR4BLgEfAR4BLgEvAR8BLwEgAR8BLwEwASABMAEhASABMAExASEBMQESASEBMQEyARIBMgETARIBMgE0ARMBNAEUARMBNAE1ARQBNQEcARQBNQFRARwBUQFVARwBUQF4AVUBZAE+ATcBZAGAAT4BgAFUAT4BgAFiAVQBIgFVATcBVQFkATcBVQF4AWQBeAF+AWQBeAG5AX4BuQHuAX4BuQHrAe4BPwFGAS0BRgE6AS0BRgFIAToBSAE7AToBSAFJATsBSQFKATsBSQFdAUoBXQFeAUoBXQFyAV4BcgFfAV4BcgFzAV8BcwFgAV8BcwF0AWABdAF2AWABdAGIAXYBiAF4AXYBiAGYAXgBmAG5AXgBmAHVAbkB1QHdAbkBfQGAAb4BgAHHAb4BgAHuAccBYgGAAVIBgAF6AVIBgAF9AXoBHQH7ACMBQwEbAUABUgEGAQkByACoAMkAswDFAMQAVgFFAVkBRQFtAVkBOAE5ASMBOQEdASMBOQE8AR0BPAFEAR0ByADHAKcAxwCmAKcAxwDFAKYAfQCQAI4AkACoAI4AkACrAKgAqwDJAKgAqwDNAMkAiQCNAJEAjQCVAJEAjQCnAJUApwCbAJUApwCmAJsApgClAJsApgDFAKUAxQCxAKUAxQCzALEAeQCOAIMAyACnAKgApwCOAKgApwCNAI4AjQCDAI4AjQCJAIMAWQBtAF4AbQBvAF4AbQB7AG8AewB5AG8AeQB7AI4AewB9AI4AewBtAH0AbQBXAH0AbQBZAFcAuAC8ANYAvADYANYAvADeANgA/ABFATYBRQFHATYBRQFWAUcBfQFtAXoBbQFSAXoBbQFFAVIBRQEGAVIBRQH8AAYBLQFBAT8BFwEeARUBHgEXAS0BFwFBAS0BFwEZAUEBGQFCAUEBGQEaAUIB/QAVAQoBFQEYAQoBFQEeARgB9ADtAP0A7QAVAf0A7QDvABUB7wAXARUB7wDwABcB8AAZARcB8ADxABkB8QAaARkB8QDyABoB2wDtAN8A7QDuAN8A7QD0AO4A0QDEANsAxADtANsAxADFAO0AxQDvAO0AxQDHAO8AxwDwAO8AxwDIAPAAyADxAPAAyADJAPEAyQDyAPEAyQDNAPIAQgEaAUMBGgEbAUMBGgHyABsB8gDzABsB8gDNAPMAzQDPAPMAzQCrAM8AqwCuAM8AqwCQAK4AkACXAK4AkAB9AJcAfQB/AJcAfQBXAH8AVwBWAH8AdACZAFoAmQCGAFoAmQC8AIYAvACaAIYAvAC4AJoAOAEjAUcBIwE2AUcBIwH7ADYB+wD8ADYB+wDWAPwA1gAGAfwA1gDYAAYB2AAJAQYB2ADeAAkBWgCGAFYAhgB/AFYAhgCaAH8AmgCXAH8AmgC4AJcAuACuAJcAuADWAK4A1gDPAK4A1gD7AM8A+wDzAM8A+wAdAfMAHQEbAfMAHQFEARsBRAFAARsBRAFQAUABUAFDAUABUAFTAUMBUwFCAUMBUwFXAUIBVwFBAUIBVwFhAUEBYQE/AUEBYQFlAT8BvQCvAG8BrwBjAW8BrwBYAWMBWAGvAFYBrwBHAVYBrwA4AUcBKAHdACkB3QArASkB3QAsASsBdQBVAL0AVQCvAL0AVQCkAK8ApAA4Aa8ALAHdAMMA3QCiAMMA3QCgAKIAoACEAKIAoACFAIQAhQBRAIQAhQBTAFEAQwBFAEgAMQBCADAASABHAEEARwBEAEEARQBDADEAQwBCADEAQwBIAEIASABAAEIASABBAEAAVABKAFMASgBJAFMAogCEAFgAhABSAFgAhABRAFIAUQBIAFIAUQBTAEgAUwBHAEgAUwBJAEcASQBEAEcASQBKAEQAJQHcACQB3AAmASQB3AAnASYBOAGkADkBpAAzATkBpACjADMBowAlATMBowChACUBoQDcACUBSgBUAFUAVACkAFUAVABTAKQAUwCjAKQAUwCFAKMAhQChAKMAhQCgAKEAoADcAKEAoADdANwA3QAnAdwA3QAoAScBMABCAC8AQgAtAC8AQgBAAC0AQAAsAC0AQABBACwAQQAuACwAQQBEAC4ARAAyAC4ARABKADIASgA3ADIASgBVADcAVQA5ADcAVQB1ADkAdQA8ADkAdQA/ADwAZgEsAWcBWQFYAVYBWQFtAVgBbQFjAVgBbQF9AWMB7gEcAgIC7gHrARwCYwF9AW8BfQG0AW8BfQG6AbQBugG4AbQBugHOAbgBAgLOAe4BzgHHAe4BzgG6AccBugG+AccBugF9Ab4B9AELAvUB9AHxAQsC5AHlAecB5QHpAecB5QELAukBCwLsAekBCwLxAewBHALrARcC6wELAhcC6wHtAQsC7QH1AQsC3QHVAeMB1QHBAeMB1QHGAcEB3QHjAd8B4wHgAd8B4wHlAeAB5QHhAeAB5QHkAeEBeQGwAXwBsAGvAXwBrwGxAXwBsQF/AXwBsQG2AX8BtgGIAX8BtgGOAYgBjgG2AaYBtgGuAaYBtgHBAa4BwQG7Aa4BwQHGAbsBbAF3AXUBawFsAW4BbgFsAXABbAFxAXABbAF1AXEBRAE8ATMBPAE5ATMBRAEzAVABMwFTAVABMwFXAVMBVwEzAWEBMwFlAWEBMwElAWUBKAEpAU8BKQFOAU8BKQErAU4BLAFmASsBZgFOASsBZgFoAU4BaAFPAU4BaAFpAU8BaQFqAU8BZQElAWsBJQFsAWsBJQEkAWwBJAFqAWwBJAEmAWoBJgFPAWoBJgEnAU8BJwEoAU8BeQF3AbABdwGqAbABdwFsAaoBbAGkAaoBbAFqAaQBkAGRAWcBkQFmAWcBkQGTAWYBkwFoAWYBkwGVAWgBlQFpAWgBlQGbAWkBmwFqAWkBmwGeAWoBngGkAWoBJQAfADgADgAmAB8ABQAHABYABwAXABYABwAJABcAGQAKABwACgAMABwANAArACoAKwAiACoAKwAgACIARgA+ADQAPgArADQAPgAmACsAJgAgACsAJgAOACAAOAA2ACUANgAjACUANgA1ACMANQApACMANQAzACkACgAZAAkAGQAXAAkAGQAhABcAIQAWABcAIQATABYAEwAFABYAEwABAAUAMQAoADMAKAApADMAKAAhACkAIQAjACkAIQAZACMAGQAlACMAGQAcACUAHAAfACUAHAAMAB8ADAAOAB8AOAAfADoAHwA7ADoAHwAmADsAJgA9ADsAJgA+AD0AzAQJBFUEPgM9A1kDPQNEA1kD1APDA3wDwwNcA3wDwwNZA1wDWQNXA1wDWQNEA1cD4wMJBNMDCQS4A9MDCQTUA7gD1AOXA7gD1AN8A5cDHAT7AwUECQTjA1UE4wMcBFUE4wPiAxwE4gP7AxwE4gPgA/sDbwYvBbsGbwYHBi8FnwQRBeEEEQWfBCQFnwRPBSQFnwQvBU8FLwV2BU8FLwUHBnYFmwSQBIQEQgdLBUQHSwUnBkQHfwSHBCwFhwRLBSwFhwS+BEsFvgQnBksFvgQCBScGAgW+BMwEvgQJBMwEvgSHBAkEhwTUAwkEhwR/BNQDfwTDA9QDuwYvBfAGLwVFB/AGLwVDBUUHQwVBB0UHQwU/B0EHhARFBJsERQRHBJsERQQwBEcEhAODAzAEgwNHBDAEgwMDBEcEqQSQBKcEkASyBKcEkASbBLIEmwThBLIEmwRHBOEERwSfBOEERwQDBJ8EAwQvBZ8EAwSsBC8FrARDBS8FrAQqBUMFKgU/B0MFKgVABz8HQgdAB0sFQAcsBUsFQAcqBSwFKgV/BCwFKgWsBH8ErATDA38ErAQDBMMDAwRZA8MDAwSDA1kDgwM+A1kDgwOEAz4DoQRRBJYEIAV5BQ4FawUgBUYFsASQBKkEbQTQA0gEOgZ5BV4HCAUOBS4FDgVNBS4FDgV5BU0FeQWhBU0FeQU6BqEFMQTKBKAEygS9BKAEOAQxBE8EMQRXBE8EMQSgBFcESATGAzQEkgQHBG0E1gQpBbgEKQVbB7gEKQWyBVsHsgVdB1sHBQT7Ax0E+wPlAx0E+wPgA+UDVgQdBN8DHQToA98DHQTlA+gD0AOIA2ADbQQHBNADBwSIA9ADBwSfA4gDSATQA8YD0ANdA8YD0ANgA10DOgNeA0MDvwSWBLsElgS3BLsElgSwBLcExQTQBOME2QTjBO0E7QQBBdkEAQXlBNkEAQUXBeUERgUABR0FXAeLBVoHiwXRBloH0QaLBXMGiwVFBnMGiwX4BUUG1gS4BJIEuAQHBJIEuARWBAcEVgSfAwcEVgTfA58DVgS4BM0EuAQDBc0EuARbBwMFWwcoBgMFWwdYBygGNATGAzgExgMxBDgExgMEBDEEBATKBDEE4wTZBMUE2QSMBMUE2QTlBIwERgUgBQAFIAXKBAAFIAUOBcoEDgW9BMoEDgUIBb0EXgd5BVwHeQWLBVwHeQUgBYsFIAX4BYsFIAVrBfgFsASWBJAElgSEBJAElgRRBIQEkANRBIwEUQTFBIwEUQShBMUEoQTQBMUEoQSWBNAElgTGBNAElgS/BMYEhARRBEUEUQQwBEUEUQSQAzAEkAOEAzAEkANeA4QDXgM+A4QDXgM6Az4DHQUABRcFAAXlBBcFAAXKBOUEygSMBOUEygQEBIwEBASQA4wEBATGA5ADxgNeA5ADxgNdA14DXQNDA14DVQTNBMwEWAdEBygGRAcDBSgGRAfNBAMFzATNBAIFzQQnBgIFzQREBycGBQQdBBwEHQRVBBwEHQRWBFUEVgTNBFUEOAQ3BDQEtAVeB+oFpAVNBaEFGgW5BBIFxwQnBdoESARwBG0ErwR+BGEEfgRGBGEENAQ3BEgENwRwBEgENwRGBHAERgR6BHAERgR+BHoE2gSaBMcEmgSBBMcEmgRzBIEEJwXHBBoFxwS5BBoFxwSBBLkEgQRxBLkEcwRbBIEEWwRxBIEEWwRQBHEEUARXBHEEUARPBFcEpAVQBU0FUAUuBU0FUAUSBS4FEgUIBS4FEgW5BAgFuQS9BAgFuQRxBL0EcQSgBL0EcQRXBKAEXgepBTkGOgZeBzkG7wXqBTsG6gVeBzsGqQVeB7QFCwU0BWUHNAVjB2UHNAV0BWMHdAVhB2MHdAXvBWEH7wVgB2EH7wU7BmAHOwZfB2AHOwZeB18HqQW0BVgFtAVgBVgFtAXqBWAF6gVvBWAF6gXvBW8F7wVHBW8F7wV0BUcFdAX2BEcFdAU0BfYENAXTBPYENAULBdMECwWlBNMECwXxBKUE8QSUBKUE8QTmBJQEZAfmBGcH5gRoB2cH5gTxBGgH8QRpB2gH8QQLBWkHCwVmB2kHCwVlB2YHYQRGBHMERgRbBHMERgQ3BFsENwRQBFsENwQ4BFAEOARPBFAEOgY5BqEFOQakBaEFOQapBaQFqQVQBaQFqQVYBVAFWAUSBVAFWAVgBRIFYAUaBRIFYAVvBRoFbwUnBRoFbwVHBScFRwXaBCcFRwX2BNoE9gSaBNoE9gTTBJoE0wRzBJoE0wSlBHMEpQRhBHMEpQSUBGEElASvBGEElATmBK8E5gQFBa8E5gRkBwUFKQXWBH4E1gR6BH4E1gSSBHoEkgRwBHoEkgRtBHAEXQeyBWQHsgUFBWQHsgUpBQUFKQWvBAUFKQV+BK8EFQP1AgMDjwOJA+ADiQNlA1oDRgNMA2EDTAOAA2EDTANqA4ADagOPA4ADagNlA48DZQOJA48DWgNlAxQDZQMuAxQDZQNqAy4DagM3Ay4DagNMAzcDIAMMAy0DDAMcAy0DDAP8AhwD/AIFAxwD/AL9AgUDAwMLAxUDCwMlAxUDCwMeAyUD+gL9Au8C/QL1Au8C/QL8AvUC/AIDA/UC/AIMAwMDDAMLAwMDDAMgAwsDIAMeAwsDRANSA1cDUgNcA1cDUgNvA1wDbwN8A1wDbwOXA3wDPgNCA0QDQgNSA0QDQgNKA1IDSgNvA1IDuQPRA9YD0QPZA9YD0QPgA9kDlwOMA6EDjAO/A6EDjAOmA78DlwOhA7gDoQPTA7gDoQO/A9MDvwPjA9MDvwPWA+MD1gPiA+MD1gPZA+ID2QPgA+IDvwOmA9YDpgO5A9YDpgOeA7kDngPRA7kDngPgA9ED8AIQAw4DEAMaAw4DEAM+AxoDFAMuA/oCLgP9AvoCLgM3A/0CNwMFA/0CNwNMAwUDTAMcAwUDTANGAxwDRgMtAxwDRgNbAy0DWwMgAy0DWwM/AyADPwMeAyADPwMzAx4DMwMlAx4DMwM+AyUDFQMlAz4D7wL1AvAC9QIQA/AC9QIVAxADFQM+AxAD4AOeA48DngOAA48DngOmA4ADpgNhA4ADpgOMA2EDjANGA2EDjAOXA0YDlwNbA0YDlwNvA1sDbwM/A1sDbwNKAz8DSgMzAz8DSgNCAzMDQgM+AzMDPQM+A0QDYwNHAzADPgM7Ax8DxwPfA+gD2APlA9oD5QPgA9oDQwM+AzoDQAM+A0MDZgM4A2sD4AOJA5EDggNQA2QDUANHA2QDUAMdA0cDZgMvAzgDLwMGAzgDLwP+AgYDBgP+Av8C/gL2Av8C/gLvAvYCOwNjAx8DYwMhAx8DYwMwAyEDoAPSA+ADkgOoA6kDqAPHA6kDxwOoA98DqAOfA98DqAOSA58D9gIaAz4D0gOgA7oDoAOCA7oDoANrA4IDawNQA4IDawM4A1ADOAMdA1ADOAMGAx0DBgMNAx0DBgP/Ag0D/wIEAw0D/wL2AgQD9gI+AwQDGgP2Ag4D9gLwAg4D9gLvAvACRwMdAzADHQMhAzADHQMNAyEDDQMfAyEDDQMEAx8DBAM+Ax8D7wL+AvoC/gIUA/oC/gIvAxQDLwNaAxQDLwNmA1oDZgOJA1oDZgNrA4kDawORA4kDawOgA5EDoAPgA5ED2APaA7oD2gPSA7oD2gPgA9IDQANDA0gDQwNRA0gDQwNdA1EDXQNIA1EDXQNgA0gDYAN3A0gDYAOIA3cDiAOfA3cD5QPYA+gD2APHA+gD2AO6A8cDugOpA8cDugOCA6kDggOSA6kDggNkA5IDZAOfA5IDZANHA58DRwN3A58DRwNjA3cDYwNIA3cDYwM7A0gDOwNAA0gDOwM+A0ADjQhEB1gHjQi1CUQHtAntCewJ7QlgCuwJ7QlhCmAKtQntCUQH7QmMCEQH7Qm0CYwImQpgCrIKYAqaCrIKYAphCpoKnQneCZEJSQowCn8KMApwCn8KRApwClUKcAoYClUKcAowChgKSQpuCkgKSAlYCZEJWAmdCZEJWAlgCZ0JWwo5CmYKOQpGCmYKOQryCUYK8gkACkYK8gmlCQAKXgd6CHsIeggPCXsIeggTCQ8JEwlmCQ8JEwlpCWYJaQmKCWYJpQmKCbAJRAofClsKHwo5ClsKHwreCTkK3gnyCTkK3gmdCfIJnQmlCfIJnQlgCaUJYAmKCaUJsAn8CaUJ/AkACqUJ/AkZCgAKGQpGCgAKGQpfCkYKXwpmCkYKXwpoCmYKXgcACckIrAljB4QJYwdhB4QJYQdBCYQJYQdgB0EJXgfJCHkIyQhICXkIyQgACUgJAAlYCUgJAAkLCVgJCwlgCVgJiglgCWYJYAkPCWYJYAkLCQ8JCwl7CA8JCwkACXsIAAleB3sIZAdnB8UJZwfRCcUJXwfECGAHxAhBCWAHxAhxCUEJcQmECUEJcQnBCYQJwQmsCYQJwQnnCawJ5wnGCawJ5wkUCsYJFArRCcYJFAolCtEJJQrFCdEJJQrlCcUJYwesCWUHrAlmB2UHrAnGCWYHxglpB2YHxgnRCWkH0QloB2kH0QlnB2gHSQp/Cm4KfwqCCm4Kfwp+CoIKRApbCnAKWwp/CnAKWwpmCn8KZgp+Cn8KZgpoCn4KXgd5CF8HeQjECF8HeQhICcQISAlxCcQISAmRCXEJkQnBCXEJkQneCcEJ3gnnCcEJ3gkfCucJHwoUCucJHwpEChQKRAolChQKRApVCiUKVQrlCSUKVQoYCuUJkAkwCuIJMAooCuIJMApJCigKSQpICigKMAqQCRgKkAnlCRgKkAkCCeUJAgnFCeUJAgldB8UJXQdkB8UJWwtwC4kL5AoWC/8K3grVCtcK5greCtcKcgt4C3kLdAt4C3ILKAsZC9cKKAtMCxkLeAuRC6ELkQurC6ELkQuYC6sLmAuqC6sLmAuWC6oLlguaC6oL1wouCygLLgtMCygLLgtRC0wLUQt/C0wLUQuIC38LiAuxC38LiAu5C7ELuQu6C7ELuQvBC7oLugvBC7MLwQumC7MLwQvGC6YL1Ar5CuQK+QoWC+QK+QoRCxYLNwv+ChkL/woWCyALFgsrCyALFgsRCysLeAumC5wLpguoC5wLpgvGC6gLGQtMCzcLTAtqCzcLTAt/C2oLfwuaC2oLfwuxC5oLsQuqC5oLsQu6C6oLugurC6oLuguzC6sLswuhC6sLswumC6ELpgt4C6ELxgvBC8cLwQu8C8cLwQu5C7wLuQuiC7wLuQuIC6ILiAtcC6ILiAtRC1wLUQsuC1wLNwtqC1ULagtwC1ULaguaC3ALmguJC3ALmguWC4kLlgtbC4kLlguYC1sLmAt3C1sLmAuRC3cLdwuRC4MLkQt4C4ML1QreCuEK3gr+CuEK3grmCv4K5goZC/4K5grXChkLdAtyC2wLcgtkC2wLcgtfC2QLXwtsC2QLXwtaC2wLWgtHC2wLWgtGC0cLRgsgC0cL1QrhCtQK4Qr5CtQK4Qr+CvkK/goRC/kK/go3CxELNwsrCxELNwtVCysLVQsgCysLVQtwCyALcAtHCyALcAtbC0cLWwtsC0cLWwt3C2wLdwt0C2wLdwuDC3QLgwt4C3QLcwt4C3YLxwvAC8YLqQuGC5ULLgvXCiYLbwtmC1ILZgs1C1ILZgtLCzULSwsmCzULSwtQCyYLUAsuCyYLUAtcCy4LXAtQC6ILUAuHC6ILUAtLC4cLSwt+C4cLSwtmC34LlQuXC6kLlwuyC6kLlwt4C7ILhgupC5kLqQu3C5kLqQuyC7cLsgvAC7cLsgt4C8ALmQu3C7ALtwu4C7ALtwvAC7gLwAu8C7gLwAvHC7wLZQtuC1gLbgtWC1gLbgs+C1YLPgsvC1YLPgsYCy8LeAt7C3YLfAt4C3ML/QrlCt8K5QrdCt8K5QrXCt0KDgvwCiUL8AoPCyULJQsPCxgLDwvYChgLDwvwCtgK8ArPCtgK8ArfCs8K3wrSCs8K3wrdCtIK3QrXCtIK8AoOC98KDgv9Ct8KDgsXC/0KFwvlCv0KFwvXCuUKxgvAC6gLwAucC6gLwAt4C5wLoguHC7wLhwu4C7wLhwt+C7gLfguwC7gLfgtmC7ALZguZC7ALZgtvC5kLbwuGC5kLbwtTC4YLUwuVC4YLUwt7C5ULewuXC5ULewt4C5cL1woXCyYLFws1CyYLFwsOCzULDgtSCzULDgslC1ILJQtvC1ILJQsYC28LGAtTC28LGAs+C1MLPgt7C1MLPgtuC3sLbgt2C3sLbgtlC3YLZQtzC3YLZQtYC3ML2AfcBwEInAesB2oHrAeqB8IHBQhLCEgI1we9B9kHMAiQCEsIogeGB6AHhgeXB6AHjgeGB40HhgeHB40HlweGB5MHhgeSB5MHhgeOB5IHEQjWB/sH1gfUB/sH1gfAB9QHMAhtCJAIbQgMCZAIbQi5CAwJuQhlCQwJuQhKCWUJ2Qe9B4UHvQeEB4UHvQetB4QHrQeCB4QHggetB4EHrQeAB4EHrQe9B4AHvQd/B4AHvQfXB38H1wfZBxEI2QfWBxEI2QeFB9YHhQfAB9YHhQeGB8AHhgevB8AHhgeiB68HSwiQCEgIkAiPCEgIkAgMCY8IuQfMB7AHsAelB6YHpQeZB6YHsAemB7kHpgd9B7kHpgeZB30HmQd8B30HmQd7B3wHeAd5B5YHeQd6B5YHJwj2B+4H9gfKB+4H9gfPB8oHzwe0B8oHzwe6B7QHYQgdCI8IHQhICI8IHQjiB0gI4gcFCEgI4gfMBwUIzAfRBwUIzAe5B9EH7gfKB3MHygehB3MHyge0B6EHtAeoB6EHtAe6B6gHdQfMB3QHzAdzB3QHzAfiB3MH4gfuB3MH4gcdCO4HHQgnCO4HHQhhCCcIoQdvB3AHoQdrB2wHrAecB6oHnAeaB6oHnAdqB5oHeweZB3oHmQeWB3oHmQelB5YHpQd4B5YHpQewB3gHsAd3B3gHsAfMB3cHzAd2B3cHzAd1B3YH2AerB8IHqwesB8IHqwdqB6wH3AcHCAEIBwhCCAEIBwg5CEIIOQhuCEIIOQhwCG4IbghwCMMIcAgYCcMIcAi3CBgJGAm3CE0JtwhtCU0JtwgUCW0JFAluCW0JFAlyCW4JMAhLCPsHSwgRCPsHSwgFCBEIBQjXBxEIBQjRB9cH0Qd/B9cH0Qe5B38HuQd+B38HuQd9B34HugfPB9wHzwcHCNwHzwf2BwcI9gc5CAcI9gcnCDkIJwhwCDkIJwhhCHAIYQi3CHAIYQiPCLcIjwgUCbcIjwgMCRQJDAlyCRQJDAllCXIJawdqB2wHagduB20HbwdqB3AHagdyB3EHagdyB3MHawdyB2oHagdxB3AHcQehB3AHcQdyB6EHcgdzB6EHcgdqB3MHagdtB2wHbQehB2wHbQduB6EHbgdvB6EHbgdqB28HoQdqB2sH2AfCB9wHwge6B9wHwgeqB7oHqgeoB7oHqgeaB6gHmgehB6gHmgdqB6EHlgyYDJcMmAyZDJcMHQqOCtcJygpHCiMLvQn5CSEKBgpECZcJRAkGCnAJBgp2CXAJBgr5CXYJ+Ql+CXYJ+Qm9CX4JpwnSCMgJ0gjUCMgJpwnICRUKyAnBChUKyAmECsEKhAp1C8EKhApBC3ULAQuQCzELkAugCzELkAvYC6ALiQprCjELawoBCzELawqOCgELIwttC8oKbQs7C8oKbQutCzsLrQtnCzsLrQvKC2cLRwrKCh0KygqOCh0Kygo7C44KOwsBC44KOwtnCwELZwuQCwELZwvKC5ALygvYC5ALIQr5CYkK+QlrCokK+QkGCmsKBgqOCmsKBgqXCY4KlwnXCY4K5gvZC98L2QvLC98L2Qu+C8sL0Qg+CksKPgoyC0sKPgoeCzILHgu+CzILHgusC74LrAvLC74LrAvIC8sLyAvfC8sLjAvIC0ELyAt1C0ELyAusC3ULrAvBCnULrAseC8EKHgsVCsEKHgs+ChUKPgqnCRUKPgrRCKcJ0QjSCKcJ2AvKC+YLygvZC+YLygutC9kLrQu+C9kLrQttC74LbQsyC74LbQsjCzILIwtLCjILIwtHCksKRwrRCEsKRwodCtEIHQrTCNEIHQrXCdMI1wnVCNMI1wmXCdUIlwngCNUIlwlECeAI2AigCNkIbAieCLAILwcnBxYIJwc9CBYIJwcmBz0IJgc8CD0IJgckBzwIJAc6CDwIJAclBzoIJQc7CDoIJQcoBzsICQg/CC0HPwgsBy0HnwicCDsInAg6CDsInAibCDoImwg8CDoImwidCDwInQg9CDwInQieCD0InggWCD0InghsCBYIkwigCAkIoAg/CAkIoAg+CD8IPggsBz8IPggoBywHsAieCOAIngjVCOAIngidCNUInQjTCNUInQibCNMImwjRCNMImwicCNEI0QicCNIInAjUCNIInAifCNQInwjWCNQInwjXCNYIKAc+CDsIPgifCDsIPgigCJ8IoAjXCJ8IoAjYCNcI2QigCNoIoAjbCNoIoAiTCNsIkwjcCNsIvgkvCs0JIQq+Cb0JvgkhCi8KIQqRCi8KIQqJCpEKiQo9C5EKiQoxCz0LMQuvCz0LMQugC68LoAvdC68LoAvYC90L2AvtC90L2AvmC+0L5gvpC+0L5gvfC+kL3wvTC+kL3wvIC9MLyAulC9MLyAuMC6ULCwwIDB0MCAwaDB0MCAz3CxoM9wsKDBoM9wvSCwoM0gvsCwoM0gvnC+wL/gsLDBgMCwwcDBgMCwwdDBwMzwv+C/kL/gsMDPkL/gsYDAwMaQvPC7QLzwvhC7QLzwv5C+ELBAp8ClgKfAqXClgKfAq2CpcKtgriCpcKtgppC+IKaQuLC+IKaQu0C4sL0gv3C8QL9wvkC8QL9wsIDOQLCAz2C+QLCAwLDPYLCwz8C/YLCwz+C/wL/gvrC/wL/gvPC+sLzwvFC+sLzwtpC8ULaQtNC8ULaQu2Ck0LtgqjCk0Ltgp8CqMKfApPCqMKfAoECk8KxAvkC6UL5AvTC6UL5Av2C9ML9gvpC9ML9gv8C+kL/AvtC+kL/AvrC+0L6wvdC+0L6wvFC90LxQuvC90LxQtNC68LTQs9C68LTQujCj0LowqRCj0LowpPCpEKTwovCpEKTwoECi8KBArNCS8KsAz4DKUMGA3+DBUN/wzoDPYMIw0uDSQNEww5DBEMBQwDCxAMAwtKCxAMEAxKCxkMSgseDBkMSgvjCx4MKgwlDCAMJQwUDCAMJQweDBQMHgwEDBQMHgzjCwQMBww1DA4MNQwbDA4MNQwwDBsMMAwfDBsMMAwqDB8MKgwiDB8MKgwgDCIM/wv6CxEM+gsTDBEM+gv4CxMM+Av0CxMM8gsVDPMLXgxrDFwMawxpDFwMawyBDGkMgQx+DGkMgQyUDH4MeAxaDHsMSgw8DEYMPAw9DEYMPAwmDD0M8AsmDPILJgwVDPILJgw8DBUMPAw7DBUMPAxaDDsMWgxXDDsMWgx4DFcMeAxyDFcM8wsVDPQLFQwTDPQLFQw7DBMMOww5DBMMOwxXDDkMVwxTDDkMVwxyDFMMcgxJDFMMcgxmDEkMZgxDDEkMZgxhDEMMYQxBDEMMYQxVDEEMVQwxDEEMGQweDDEMHgxBDDEMHgwlDEEMJQxDDEEMJQwqDEMMKgxJDEMMKgwwDEkMMAxTDEkMMAw1DFMMNQw5DFMMNQwHDDkMBwwRDDkMBwwADBEMAAz/CxEM0gyDDJUMgwxoDJUMgwxjDGgMngyDDKoMgwzQDKoMgwzSDNAMlgx5DJgMeQyZDJgMeQyeDJkMngx5DIMMeQxjDIMMeQyWDGMMlgxiDGMMlgxdDGIMKg0hDR8NHw0ZDSoN/wz2DAQN9gwFDQQN9gwCDQUNAg0KDQUNAg0LDQoNCw0QDQoNIQ0qDSMNKg0uDSMNKg0tDS4NLQ0yDS4NLQ0pDTINFg0YDRkNGA0nDRkNGA0VDScNFQ0oDScNFQ0DDSgN6AzZDPYM2QwCDfYM2Qz+DAIN/gwLDQIN/gwYDQsNGA0QDQsNGA0WDRANLw0SDRMNEg3xDBMNEg28DPEMGQ0nDSoNJw0tDSoNJw0oDS0NKA0pDS0NKA0DDSkNAw0MDSkNAw25DAwNXwxqDF4MagxrDF4MagyCDGsMggyBDGsMggyRDIEMkQyUDIEMkQzDDJQM8Qy8DMMMvAyUDMMMvAySDJQMkgx+DJQMkgx7DH4MewxpDH4MewxaDGkMWgxcDGkMWgw8DFwMPAxeDFwMPAxKDF4MSgxfDF4M+AzdDKUM3QyTDKUM3QygDJMMkwygDIQMoAx1DIQMoAyADHUMgAxnDHUMgAxZDGcMWQxEDGcMWQxADEQMuQwDDbAMAw34DLAMAw0VDfgMFQ3dDPgMFQ3+DN0M/gygDN0M/gzZDKAM2QyADKAM2QzoDIAM6Az0DIAM6Az/DPQMNgw+DF0MPgxiDF0MPgxADGIMQAxjDGIMQAxZDGMMWQxoDGMMWQyADGgMgAyVDGgMgAz0DJUM9AzSDJUMBQwQDDYMEAw+DDYMEAwZDD4MGQxADD4MGQwxDEAMMQxEDEAMMQxVDEQMVQxnDEQMVQxhDGcMYQx1DGcMYQxmDHUMZgyEDHUMZgxyDIQMcgyTDIQMcgx4DJMMeAylDJMMeAx7DKUMewywDKUMewySDLAMkgy5DLAMkgy8DLkMvAwMDbkMvAwSDQwNEg0pDQwNEg0vDSkNLw0yDSkNnQs/C40LHwtFCzgLlwriCrgK4gosC7gK4gqLCywLtAvjC4sL4wssC4sL4wtKCywLSgu4CiwLSgsDC7gKAwuXCrgKAwtYCpcKtAvhC+ML4QsEDOML4Qv5CwQM+QsUDAQM+QsMDBQMDAwgDBQMDAwYDCAMGAwcDCAMHAwiDCAMHAwdDCIMHQwaDCIMGgwfDCIMGgwKDB8MCgwbDB8MCgzsCxsM7AsODBsM7AvnCw4MwgvOC6MLzgvMC6MLzgvnC8wLHQsKCxALCgsICxALCgsFCwgLCAvpCugK8woFC/cK6QoIC+sKCAvsCusKCAsFC+wKBQvuCuwKBQvzCu4KCAvoCuoK6ArZCuoK6ArWCtkK1grTCtkK1grRCtMKzArHCssKxwrGCssKxwrECsYK8AvyC40L8gudC40L8gvzC50L8wv0C50LwguuC/8Lrgv6C/8Lrgv4C/oL5wvOCw4MzgsHDA4MzgvCCwcMwgsADAcMwgv/CwAMwArCCsQKwgrGCsQKwgrFCsYKxQrLCsYKxQrNCssKzQrMCssK3Ar6Cu8KOAsdCx8LHQsUCx8LHQsQCxQLEAv6ChQLEAsIC/oKCAvvCvoKCAvqCu8K6grcCu8K6grZCtwKhAthC2MLYQtFC2MLYQtDC0ULQws4C0ULQws5CzgLOQsdCzgLzArNCtEKzQrTCtEKzQrFCtMKxQrZCtMKxQrJCtkKyQrcCtkKyQrOCtwKzgr6CtwKzgrbCvoK2woUC/oK2wr8ChQL/AofCxQL/AobCx8LGwtFCx8LGws/C0ULPwtjC0ULPwudC2MLQwthC14LYQujC14LYQuEC6MLhAvCC6MLhAtjC8ILYwuuC8ILYwudC64LnQv4C64LnQv0C/gL4gvqC8kLqwpOC/sK+wq/CqsKgQs8CykLmwoSC48KEgsNC48KEgtiCw0L7gvvCwEMlAs6C6cLOgtJC6cLOguqCkkLqgq7CkkL7gvQC+8L0AvlC+8L0AuUC+ULlAu2C+ULlAunC7YLDAtCCykLQguBCykLQguPC4ELjwvJC4ELjwvDC8kLwwviC8kLwwvNC+IL6gu1C8kLtQuBC8kLtQuSC4ELkgs8C4ELkgtACzwLqgo6C6QKOgshC6QKOguUCyELlAt6CyELlAvQC3oL0Au9C3oL0AvuC70L7gvVC70L7gv9C9UL/QvcC9UL/Qv7C9wL+wvNC9wL+wvxC80L8QviC80L8QsDDOILAwzqC+ILnwuCC2sLggtIC2sLggtOC0gLTgsTC0gLTgurChMLDQtiC1QLYgt9C1QLYgueC30LnguKC30Lngu7C4oLuwubC4oLuwu/C5sLvwuTC5sLvwufC5MLnwuFC5MLnwtrC4ULAwzxCw0M8QsSDA0M8Qv7CxIM+wsXDBIM+wv9CxcM/QsWDBcM/QvuCxYM7gsCDBYM7gsBDAIMpAohC5sKIQsSC5sKIQt6CxILegtiCxILegu9C2ILvQueC2ILvQvVC54L1Qu7C54L1QvcC7sL3Au/C7sL3AvNC78LzQufC78LzQvDC58LwwuCC58LwwuPC4ILjwtOC4ILjwtCC04LQgv7Ck4LQgsMC/sKDAu/CvsKHwkcCXkJHAlRCXkJeQm+Cc8Jvgl+Cb0JJAlECXAJeQlRCb4JUQl+Cb4JUQl2CX4JGAhOCBkITghqCBkITgh9CGoIFwg3CBgINwhOCBgINwhNCE4ITQh9CE4ITQh/CH0Iagh9CKwIfQjHCKwIfQh/CMcIfwgkCccIfwixCCQJsQhECSQJsQjgCEQJGQhqCBoIaggfCRoIagisCB8JrAgcCR8JrAjHCBwJxwhRCRwJxwgkCVEJJAl2CVEJJAlwCXYJGwgICRwIGwgaCAgJ8QlhCc8JYQl5Cc8JYQkICXkJCAkfCXkJCAkaCB8J8QkFCvcJJwr3CXEK9wmPCnEK9wkFCo8KBQqbCo8KBQqkCpsKlgwFCl0MBQo2DF0MBQoFDDYMBQwFCgMLBQpYCgMLBQrxCVgK8QkEClgK8QnPCQQKzwnNCQQKzwm+Cc0JpAoFCqoKBQq7CqoKBQqWDLsKlgzRC7sK0QuWDCEMlgwzDCEMlgxFDDMMRQyWDGAMlgxzDGAMlgyXDHMMVwuHCjYLIgtXC2gLkwqmCqIKqAoTC6sKcQpXCicKcQraClcKfQuKC9oKiguOC9oKigubC44LjwoNC3EKDQvaCnEKDQtUC9oKVAt9C9oKFQsiC0gLIgtrC0gLIgtoC2sLaAuFC2sLaAtXC4ULqAqiChMLkwqACqYKgAqeCqYKgAoNCp4KVgqHCkEKhwoWCkEK9giLCfkIiwk6CfkIiwlFCToJhwpWCjYLVgpsCjYLVgpBCmwKeQqhCo0KoQqMCo0KoQo2C4wKNguDCowKNgtsCoMKhQtXC5MLVwubC5MLVws2C5sLNguOC5sLNguhCo4LoQraCo4LoQp5CtoKeQpXCtoKFgqHCosJhwpFCYsJhwrkCUUJ5AkNCkUJ5AmHCg0KhwqeCg0KhwpXC54KVwumCp4KVwsiC6YKIguiCqYKIgsVC6IKFQsTC6IKFQtICxMLiAx6DHYMjwyfDLEM8QwUDRMNcwxlDGAMWwxlDHAMkAx8DIoMpwyMDJsMugy3DLgMzwzFDMcMLAzeCy0MTQwsDE4MjQvUC/AL/Aq+ChsLyQq+Cs4KvgrbCs4Kvgr8CtsKwAq+CsIKvgrFCsIKvgrJCsUKGwu+Cj8LvgrWCz8Lvgq6CtYLTAqfCuAKnwoLC+AKnwoACwsLTArgCvgJ4AqHCfgJ4ApsCYcJOgfSBz0H0gelCD0HCQy1C+oLLQtACw8MQAsJDA8MQAuSCwkMkgu1CwkMNAwDDA0M7wsnDAEMJwwCDAEMEgwXDC8MFwwWDC8MuwrbC0kL2wunC0kL2wu2C6cLKAw9DCYMLAwtDE4MLQxPDE4MLQwuDE8MPwvWC40L1gvUC40L1gsoDNQLKAzwC9QLKAwmDPALtwrXC7oK1wvWC7oK1wspDNYLKQwoDNYLKQxLDCgMSww9DCgMSwxGDD0M3gvoCy0M6AsuDC0M6Av1Cy4MCgo4B60JOAfMCa0JOAc5B8wJOQc7B8wJkgqgCt4LoAroC94LoAqxCugLsQr1C+gLsQq9CvULvQrgCvULvQo9B+AKPQdsCeAKPQelCGwJUQwyDFQMMgxYDFQMMgw3DFgMNwxWDFgMNww4DFYMOAxSDFYMOAw0DFIM9QvgCgYM4AoPDAYM4AoLCw8MCwstCw8MCwsACy0LTwwuDFEMLgwyDFEMLgz1CzIM9Qs3DDIM9QsGDDcMBgw4DDcMBgwPDDgMDww0DDgMDwwJDDQMCQwDDDQMCQzqCwMMTAwrDE0MKwwsDE0MKwzaCywM2gveCywM2guWCt4LlgqSCt4LlgoKCpIKCgqgCpIKCgqtCaAKrQmxCqAKrQnMCbEKzAm9CrEKzAk7B70KOwc9B70KPwwjDDoMPwwkDCMMJAzbCyMMJAzgC9sL4Au2C9sL4AvlC7YLuwrRC9sL0QsjDNsL0QshDCMMIQw6DCMMIQwzDDoMugy7DLcMuwy2DLcMuwzHDLYMxwzFDLYMxQytDLYMxQy/DK0MnAyoDKIMqAyuDKIMqAyyDK4MrAyvDJwMrwyoDJwMrwy1DKgMtQyyDKgMpwybDL8MmwytDL8MmwyiDK0Mogy2DK0MogyuDLYMrgy3DLYMrgyyDLcMsgy4DLcMsgy1DLgMqQyaDJ0MmgyLDJ0MmgyKDIsMigx9DIsMigx8DH0MYAxIDEUMYAxlDEgMZQxQDEgMZQxbDFAMWwxCDFAMWwxHDEIMRwwnDEIMRwwvDCcMLwwCDCcMLwwWDAIMcAxkDFsMZAxHDFsMZAxSDEcMUgwvDEcMUgw0DC8MNAwSDC8MNAwNDBIMLw0zDTINMw0uDTINMA0dDTENHQ0zDTENHQ0iDTMNIg0uDTMNIg0kDS4NFA0XDRMNEQ0lDQ0N4wz1DOsM9QwADesM9QwIDQAN6wwADfIMAA0HDfIMAA0IDQcNCA0lDQcNCA0NDSUN8gwHDfkMBw0PDfkMBw0lDQ8NJQ0rDQ8NJQ0RDSsNEQ0wDSsNEQ0aDTANGg0dDTAN+QwPDe8MDw0JDe8MDw0rDQkNKw0gDQkNKw0wDSANMA0eDSANMA0xDR4NMQ0bDR4NMQ0zDRsNMw0XDRsNMw0vDRcNLw0TDRcN7wwJDc0MCQ3sDM0MCQ0gDewMIA3zDOwMIA0eDfMMHg3wDPMMHg0bDfAMGw3qDPAMGw0XDeoMFw3mDOoMFw0UDeYMFA3kDOYMFA3xDOQM8QzDDOQMowy+DN8MvgzpDN8MvgzbDOkM2wzlDOkM2wzcDOUM3AziDOUM3AzaDOIM2gzhDOIM2gzXDOEMXwxtDGoMbQyCDGoMbQyFDIIMggyFDJEMhQyhDJEMhQyGDKEMhgykDKEMhgyHDKQMhwymDKQMhwyJDKYMiQyrDKYMiQyODKsMjgy0DKsMjgyxDLQMRgxLDEoMSwxMDEoMSwwpDEwMKQwrDEwMKQzXCysM1wvaCysM1wu3CtoLtwqWCtoLsQyODI8Mjgx3DI8MjgyJDHcMiQx0DHcMiQyHDHQMhwxxDHQMhwyGDHEMhgxvDHEMhgyFDG8MhQxuDG8MhQxtDG4M1wzaDM8M2gzFDM8M2gzcDMUM3Ay/DMUM3AzbDL8M2wynDL8M2wy+DKcMvgyMDKcMvgyjDIwMowyNDIwMowyfDI0MnwyIDI0MnwyPDIgMjwx6DIgMjwx3DHoMdgxsDIgMbAyNDIgMbAx/DI0MfwyMDI0Mfwx8DIwMfAybDIwMfAyQDJsMkAyiDJsMkAyKDKIMigycDKIMigyaDJwMmgysDJwMmgypDKwMkQyhDMMMoQzkDMMMoQykDOQMpAzmDOQMpAymDOYMpgzqDOYMpgyrDOoMqwzwDOoMqwy0DPAMtAzzDPAMtAyxDPMMsQzsDPMMsQyfDOwMnwzNDOwMnwyjDM0MowzvDM0MowzfDO8M3wz5DO8M3wzpDPkM6QzyDPkM6QzlDPIM5QzrDPIM5QziDOsM4gzjDOsM4gzhDOMM4QzeDOMM4QzXDN4M1wzTDN4M1wzPDNMMzwzLDNMMzwzHDMsMxwzCDMsMxwy7DMIMuwy9DMIMuwy6DL0MRQxIDDMMSAw6DDMMSAxQDDoMUAw/DDoMUAxCDD8MQgwkDD8MQgwnDCQMJwzgCyQMJwzvC+AL7wvlC+ALnQyLDJcMiwxzDJcMiwx9DHMMfQxlDHMMfQx8DGUMfAxwDGUMfAx/DHAMfwxkDHAMfwxsDGQMbAxSDGQMbAx2DFIMdgxWDFIMdgx6DFYMegxYDFYMegx3DFgMdwxUDFgMdwx0DFQMdAxRDFQMdAxxDFEMcQxPDFEMcQxvDE8MbwxODE8MbwxuDE4MbgxNDE4MbgxtDE0MbQxMDE0MbQxfDEwMXwxKDEwMhQhsCLAIFgj8By8H/AcwBy8H/AfpBzAH6QcuBzAH6QfNBy4HzQcrBy4HzQfBBysHwQcpBysH0weyB8EHsgcpB8EHsgcqBykHFghMCPwHTAjpB/wHTAgrCOkHKwjNB+kHKwgGCM0HBgjBB80HBgjzB8EH8wfTB8EH8wf3B9MH9wfzBxUI8wcvCBUI8wcGCC8IBgheCC8IBggrCF4IKwiFCF4IKwhMCIUITAhsCIUITAgWCGwI4AixCLAIsQiFCLAIsQh/CIUIfwheCIUIfwhNCF4ITQgvCF4ITQg3CC8INwgVCC8INwgXCBUIFwj3BxUIrwgACFoIKAkWCTUJnAlTCcAJUwk+CcAJCAlhCT4JYQnACT4JYQnxCcAJ8Qn3CcAJJwpACg4KQAr1CQ4KQApCCvUJQgo9CvUJPQrqCfUJPQr2CeoJ9gnbCeoJ2wmxCeoJ2wmyCbEJNQmxCSgJsQlZCSgJsQmyCVkJrwghCAAIIQjLBwAIIQjIB8sHyAe7B8sHuwdZB8sHuwdXB1kHVwl7CUoJewllCUoJUwmcCVcJnAl7CVcJnAm6CXsJugllCXsJuglyCWUJagerB1kHqwfLB1kHqwfYB8sH2AcACMsH2AcBCAAIAQhaCAAIeAnyCMMI8ghuCMMI8ghaCG4IWghCCG4IWggBCEIIcgm6CW4JugltCW4JugmqCW0JqglNCW0Jqgl4CU0JeAkYCU0JeAnDCBgJrwhaCAMJWggWCQMJWgjyCBYJ8gg1CRYJ8gh4CTUJeAmxCTUJeAmqCbEJqgnqCbEJqgm6CeoJugn1CeoJugmcCfUJnAkOCvUJnAnACQ4KwAknCg4KwAn3CScKVwpFCicKbAoiCoMKFgraCUEKjApeCo0KXgp5Co0KHghOCSYITgmLCCYIxQceCMcHHgjhB8cHHggmCOEHSQdIB7MHSAdHB7MHSwdKB5gHSge3B5gHSgdJB7cHSQfFB7cHSQezB8UHswceCMUHswdHBx4IRwdGBx4IVwp5CkUKTwfgB0YH4AceCEYH4Ae2CB4ItghOCR4ItghCCU4JQQraCWwK2gkiCmwK2gnLCSIKywk0CiIKVwe7BwMIuwdDCAMIVwcDCE8HAwjgB08HAwhDCOAHQwi2COAHQwihCLYIoQhCCbYIoQghCUIJWQkhCSgJIQkWCSgJFgkhCQMJIQmvCAMJIQmhCK8IoQghCK8IoQhDCCEIQwjIByEIQwi7B8gHgwoiCowKIgpeCowKIgo0Cl4KNAp5Cl4KNApOCnkKTgpFCnkKTgpACkUKQAonCkUKsgmNCVkJjQkhCVkJjQl/CSEJfwlCCSEJfwmeCUIJnglOCUIJngmLCU4JiwmLCE4Jiwn2CIsIQApOCkIKTgo9CkIKTgo0Cj0KNAr2CT0KNArbCfYJ2wk0CrIJNAqNCbIJNArLCY0Jywl/CY0JywnaCX8J2gmeCX8J2gkWCp4JFgqLCZ4J/QyXDOcMlwyzDOcMlwyZDLMMgQ6EDokOhA6ODokOjg6LDokOjg6RDosOkQ6dDosOkQ6cDp0OnA6eDp0Ong6fDp0Ong6gDp8OgQ53DoQOdw5rDoQOdw5kDmsOZA4+DmsOZA7hDT4O4Q36DT4O4Q1+DfoNfg1FDfoNfg2XDEUNlwwBDUUNlwz9DAENqQ6fDqgOnw6nDqgOqQ6rDp8Oqw6hDp8Oqw6iDqEOpw6fDqUOnw6jDqUOnw6gDqMOog6rDqQOqw6mDqQOqw6qDqYOUg2yDWkNUg3PDbINzw3dDbINzw3RDd0N+w3dDe0N3Q3iDe0N3Q3RDeINPw4fDjcOHw4DDjcOHw77DQMO+w3vDQMO+w3tDe8NUQ5LDkwOSw5RDkoOUQ5IDkoOUQ5TDkgONw48Dj8OPA5QDj8OPA5BDlAOQQ5UDlAOQQ5FDlQORQ5TDlQORQ5HDlMORw5IDlMOwQ2oDakN2Q3GDdoNBw7oDfkNQg5KDkgOMA4rDiwOBg4dDgsOHQ4cDgsOHQ4iDhwOGg4JDhsOCQ4KDhsOCQ4BDgoOGQ4iDhcOIg4rDhcOIg4nDisOJw4sDisOGQ4XDgAOFw7+DQAOFw4WDv4NFg79Df4NFg4VDv0NFQ78Df0NFQ75DfwNPQ5DDksOQw5MDksOSA5HDkIOIA42Di4ORQ45DkcOOQ5CDkcOOQ49DkIOPQ5KDkIOPQ5LDkoO+Q0VDgcOFQ4kDgcOFQ4WDiQOFg4oDiQOFg4XDigOFw4qDigOFw4rDioOKw40DioOKw4wDjQOKQ4YDi4OGA4gDi4OGA4CDiAO4g0CDu0NAg7vDe0NAg4YDu8NGA4DDu8NGA4pDgMOxw29Db4Nxg3HDdoNxw3bDdoNxw3NDdsNqw27DaoNqw2sDbsNrA28DbsNrA2tDbwNrg3EDa0NxA28Da0NxA3DDbwNww27DbwNww3CDbsNqg27DakNuw3BDakNuw3CDcENwg3XDcENwg3DDdcNww3YDdcNww3EDdgNxA3FDdgNxA2uDcUNrg29DcUNrg2vDb0Nrw2+Db0Nrw2wDb4NsA2xDb4N2Q3aDecN2g3gDecN2g3bDeAN2w3cDeAN2w3NDdwNBg4LDgEOCw4KDgEOCw4cDgoOHA4bDgoOHA4iDhsOIg4aDhsOIg4ZDhoOGQ4JDhoOGQ4ADgkOAA4BDgkOAA70DQEOOQ5FDjYORQ4uDjYORQ5BDi4OQQ4pDi4OQQ48DikOPA4DDikOPA43DgMO0Q3oDeIN6A0CDuIN6A0HDgIOBw4gDgIOBw4kDiAOJA42DiAOJA4oDjYOKA45DjYOKA4qDjkOKg49DjkOKg40Dj0OZw3QDVIN0A3PDVINxw3GDb0Nxg3FDb0Nxg3ZDcUN2Q3YDcUN2Q3nDdgN5w3XDdgN5w3WDdcN1g3BDdcN1g3VDcEN1Q2oDcEN1Q3UDagN1A2nDagN1A3TDacN0w2fDacN0w3SDZ8N0g2ZDZ8N0g3QDZkN0A2EDZkN0A1nDYQNzw3QDdEN0A3oDdEN0A3SDegN0g35DegN0g3TDfkN0w38DfkN0w3UDfwN1A39DfwN1A3VDf0N1Q3+Df0N1Q3WDf4N1g0ADv4N1g3nDQAO5w30DQAOhQmuCZYJrgm7CZYJrgotCooKLQp6CooKLQrgCXoK4AkmCnoK4Am7CSYKuwnZCSYKuwmuCdkJUAnZCNoI7AjoCOsI6AjqCOsI6AjpCOoI8QjvCPAI7AjtCOgI7QjnCOgI7QjvCOcI7wjmCOcI7wjxCOYI4gjjCPoI4wj1CPoI4wjkCPUI5AjxCPUI5AjlCPEI5QjmCPEI8AjzCPQI8wj4CPQI8wj3CPgI9wgHCfgIJQkHCQQJBwn8CAQJBwn3CPwI4QjiCCsJ4ggKCSsJ4gj6CAoJOQlSCSMJUgkaCSMJUgklCRoJJQkOCRoJJQkECQ4JOQlJCVIJSQliCVIJSQldCWIJ4QgrCd8IKwneCN8IKwlPCd4ITwndCN4ITwk3Cd0INwncCN0INwnbCNwI2AhHCdcIwAp2Cq4KdgotCq4KdgorCi0KKwrmCS0K8Aj0CPEI9Aj1CPEI9Aj4CPUI+Aj6CPUI+AgHCfoIBwkKCfoIBwklCQoJJQkrCQoJJQlSCSsJUglPCSsJUgliCU8JYgk3CU8JYglQCTcJUAnbCDcJUAnaCNsIRwnYCMkJ2AikCckJ2AjZCKQJ2QiSCaQJ2QhQCZIJUAl6CZIJUAliCXoJYgleCXoJYgldCV4JhQmWCV4Jlgl6CV4Jlgm7CXoJuwmSCXoJuwngCZIJ4AmkCZIJ4AktCqQJLQrJCaQJLQrmCckJ5glHCckJ0gvMC+cLpQukC8QLcQulC4wLpQtxC6QLcQuAC6QLcQtgC4ALYAtPC4ALYAtEC08LRAswC08LRAsqCzALKgscCzALKgsaCxwLGgsHCxwLGgsGCwcLBgsECwcLBgsCCwQLAgv2CgQLAgv1CvYK7QrsCu4K6wroCukK7grzCvIK8grzCvUK8wr2CvUK8wr3CvYK9woEC/YK9woFCwQLBQsHCwQLBQsKCwcLCgscCwcLCgsdCxwLHQswCxwLHQs5CzALOQtDCzALQwtPCzALQwteC08LXguAC08LXgujC4ALowukC4ALowvMC6QLzAvEC6QLzAvSC8QLcQvQCmALxAp2CsAKnAoGCxoLAgt2CvUKdgryCvUKdgruCvIK7gp2Cu0KdgrsCu0KdgrrCuwK6wp2CugKdgrWCugKdgrRCtYK0Qp2CswKdgrHCswKdgrECscKGgsqC5wKKgusCpwKKgtEC6wKcQuMC9AKKQpHCRMK1wiTCdYIkwmgCdYIkwlSCqAJdgoTCisKEwrmCSsKEwpHCeYJKQoTCqwKEwqcCqwKEwp2CpwKdgoGC5wKdgoCCwYL1gigCdQIoAnICdQIoAlSCsgJUgqECsgJUgrQCoQK0ApBC4QK0AqMC0ELYAvQCkQL0AqsCkQL0ApSCqwKUgopCqwKUgqTCSkKkwlHCSkKkwnXCEcJRQn9CDoJ/QjGCDoJ/QiaCMYImgiCCMYImghzCIIIcwhiCIIIcwh4CGIIeAhyCGIIYwhiCHIIUggyCFUIMgguCFUIMggtCC4ILQg1CC4INQhJCC4INQhGCEkIRghbCEkIWwiGCEkIWwiECIYIhAiRCIYIkQj5CIYIkQj2CPkIOgnGCPkIxgiGCPkIxgiCCIYIgghJCIYIgghiCEkIYgguCEkIYghjCC4IYwhVCC4ItwosCpYKgwm/CYYJfQm5CYMJhgmuCYUJgwm5Cb8JuQkDCr8JuQn9CQMK/Qk/CgMK/Qk3Cj8KNwpzCj8KNwptCnMKfQmvCbkJrwn9CbkJrwnuCf0J7gk3Cv0J7glaCjcKWgptCjcKWgq3Cm0KlgosCgoKLAq4CQoKLArQCbgJ0Al8CbgJ0AmVCXwJlQlLCXwJlQlkCUsJ6wjqCLwI6gjpCLwI6wi8COwIvAjtCOwIvAjvCO0I7wi8CPAIvAjzCPAIvAj3CPMIDgkECQkJBAn+CAkJBAn8CP4I9wi8CPwIvAj+CPwIvAiYCP4ILglACVQJQAlkCVQJQAkXCWQJFwlLCWQJGgkeCSMJHgk4CSMJHgkuCTgJLglcCTgJLglUCVwJ/giYCBIJmAioCBIJmAgOCKgIDgg4CKgIDggxBzgIMQcyBzgItwq6Cm0KugpzCm0Kugq+CnMKvgquCnMKvgrACq4Khgm/Ca4JvwnZCa4JvwkDCtkJAwomCtkJAwo/CiYKPwp6CiYKPwpzCnoKcwqKCnoKcwquCooKIwk4CTkJOAlJCTkJOAlcCUkJXAldCUkJXAleCV0JtwpaCiwKWgrQCSwKWgruCdAJ7gmVCdAJ7gmvCZUJrwlkCZUJrwl9CWQJfQlUCWQJfQmDCVQJgwlcCVQJgwmGCVwJhgleCVwJhgmFCV4JCgq4CTgHuAk3BzgHuAl8CTcHfAk2BzcHfAlLCTYHSwk1BzYHSwkXCTUHFwk0BzUHFwkzBzQHDgkJCRoJCQkeCRoJCQn+CB4J/gguCR4J/ggSCS4JEglACS4JEgmoCEAJqAgXCUAJqAg4CBcJOAgzBxcJOAgyBzMHhAhUCJEI5QciCP0H3wfxB+cH2wfyB9oHDwjxB/0H8QflB/0H8QffB+UH3wfaB+UH4QcICNsHCAjyB9sHCAhUCPIH4QcmCAgIJghUCAgIJgiLCFQIiwiRCFQIiwj2CJEIUgg0CA8INAjxBw8INAgECPEHBAjnB/EHBAjsB+cHUggPCDIIDwgtCDIIDwj9By0I/Qc1CC0I/QciCDUIIghGCDUIIghbCEYI2gfyB+UH8gciCOUH8gdUCCIIVAhbCCIIVAiECFsIVgdVB+wHVQfnB+wHVQdUB+cH3wfnB1IH5wdTB1IH5wdUB1MHTAfbB00H2wdOB00H2wfaB04H2gdQB04H2gffB1AH3wdRB1AH3wdSB1EH2wfHB+EHxwfbB8UH2we3B8UH2wdMB7cHTAeYB7cHTAdLB5gH7AcECBQIBAhRCBQIBAg0CFEINAhSCFEIUgiACFEIUghVCIAIfAhjCHIIVQhjCIAIYwiiCIAIYwh8CKIIFAhRCCwIUQhpCCwIUQiACGkIgAiSCGkIgAiiCJIIogiyCJIIcgh4CHwIlQqoCqsKcwjDCXgIwwnCCXgIwwkkCsIJJAogCsIJJApDCiAKQwo8CiAKQwpQCjwKUApKCjwKUApcCkoKXApUCkoKXApdClQKmgjOCXMIzgnDCXMIzgk6CsMJOgokCsMJOgpTCiQKUwpDCiQKUwppCkMKaQpQCkMKaQp1ClAKdQpcClAK/QjhCZoI4QnOCZoI4QlZCs4JWQo6Cs4JWQp4CjoKeApTCjoKeAqIClMKiAppClMKiAqQCmkKkAp1CmkKRQkNCv0IDQrhCf0IDQqACuEJgApZCuEJgAqTClkKkwp4ClkKkwqiCngKogqICngKogqoCogKqAqQCogKqAqVCpAKlQp1CpAKlQqBCnUKgQpcCnUKgQpnClwKZwpdClwKZwpiCl0KJAs8C0ALuQrDCvgKwwokC/gKwwoJCyQLCQs8CyQLCQspCzwLewp0Cp0KdAqUCp0KdAqLCpQKtQqnCgwLpwq/CgwLpwqVCr8KlQqrCr8KKQsJCwwLCQu1CgwLCQvDCrUKwwqvCrUKwwq5Cq8KuQqlCq8KZApiCnsKYgp0CnsKYgpnCnQKZwqLCnQKZwqBCosKZAp7Cn0KewqlCn0KewqdCqUKnQqvCqUKnQqUCq8KlAq1Cq8KlAqLCrUKiwqnCrUKiwqBCqcKgQqVCqcK6gdfCJ4HXwiQB54HkAdfCEMHXwgjB0MHXwj1ByMH6gf/B18I/wfICF8I/wddCMgIXwmPCcQJjwlfCUMJXwkiCUMJXwnICCIJyAiKCCIJyAhdCIoIMgrECdMJxAmjCdMJxAmPCaMJTQoyChsKMgoSChsKMgrTCRIKLQskC0ALLQvICiQLnwpjCgALYwqpCgALYwp3CqkK+AmHCZoJhwk9CZoJhwlsCT0JbAl0CD0JbAmlCHQIpQikB3QIpQjSB6QHOgc8B9IHPAekB9IHPAc+B6QHPgd0CKQHPgdBCHQIJAvICvgKyAq5CvgKyAqYCrkKmAqlCrkKmAp9CqUKQQi9CHQIvQg9CXQIvQhVCT0JVQmaCT0JVQmiCZoJTArwCZ8K8AljCp8K8AkICmMKCAp3CmMKIwf1Bz4H9QdBCD4H9QdfCEEIXwi9CEEIXwjICL0IyAhVCb0IyAhfCVUJXwmiCVUJXwnECaIJAAupCi0LqQrICi0LqQp3CsgKdwqYCsgKdwpqCpgKagp9CpgK+AmaCUwKmgnwCUwKmgmiCfAJogkICvAJognECQgKxAl3CggKxAkyCncKMgpqCncKMgpNCmoKTQp9CmoKTQpkCn0Kgw6KDpkOig6YDpkOgw57DnoOmg6bDqkOmw6rDqkOmw6ZDqsOmQ6qDqsOmQ6YDqoOpQ6aDqcOmg6oDqcOmg6pDqgOmg6lDpcOpQ6WDpcOpQ6jDpYOlg6jDpMOow6QDpMOow6gDpAOjQ6ODocOjg6NDpEOjQ6cDpEOjQ6QDpwOkA6eDpwOkA6gDp4Obw6EDmsOgw6ZDnsOmQ58DnsOmQ6bDnwOmw5+DnwOmw6aDn4Omg5/Dn4Omg6XDn8Olw59Dn8Olw6WDn0Olg54Dn0Olg6TDngOkw50DngOkw6QDnQOkA5xDnQOkA6NDnEOjQ5vDnEOjQ6HDm8Ohw6EDm8Ohw6ODoQOcw5dDnIOfg3hDeQN4Q0tDuQNTw5ODl8OTg5eDl8OTg5NDl4OTQ5dDl4OTQ5JDl0OWg5bDkAOWw5GDkAOWw5cDkYOXA5JDkYOSQ5cDl0OXA5yDl0OXA5bDnIOWw5wDnIOWw5aDnAOEg5PDlIOTw5YDlIOTw5fDlgOXw5iDlgOXw5lDmIOQA5GDuoNRg7sDeoNRg5JDuwNSQ7zDewNSQ5NDvMNTQ71DfMNTQ5ODvUNTg72DfUNTg5PDvYNTw73DfYNTw4SDvcNEg74DfcNEg7uDfgNtg0IDbQNsw20DfUMtA0IDfUMIg1NDSQNCA22DQ0Ntg0RDQ0Ntg24DRENuA0aDRENuA25DRoNuQ0dDRoNuQ26DR0Nug0iDR0Nug23DSINtw1NDSINtw2PDU0NkQ3mDaUN5g2zDaUNlwyRDZ0MywylDdMMpQ3eDNMMpQ2zDd4Msw3jDN4Msw31DOMMnQyRDakMkQ2sDKkMkQ2lDawMpQ2vDKwMrwylDbUMpQ24DLUMpQ26DLgMugylDb0MpQ3CDL0MpQ3LDMIMcw51Dl0OdQ5eDl0OdQ52Dl4Odg5fDl4Odg55Dl8OeQ5lDl8OeQ56DmUObQ4tDmwOLQ5kDmwOLQ7hDWQOjw23De4Ntw34De4Ntw26DfgNug33DfgNug25DfcNuQ32DfcNuQ24DfYNuA31DfYNuA22DfUNtg3zDfUNtg20DfMNtA3sDfMNtA2zDewNsw3qDewNsw3mDeoN5g1ADuoN5g01DkAONQ5aDkAOcA5aDm4OWg5tDm4OWg41Dm0ONQ4tDm0ONQ7mDS0O5g3kDS0O5g2RDeQNkQ1+DeQNkQ2XDH4NgQ1zDXQNcw1YDXQNQw1EDUINxgw2DTQNTw1iDWANjg11DX0NdQ1PDX0NdQ1uDU8N2Az8DNYM/AzVDNYM/AzUDNUM1Az8DNEM/AzODNEM/AzMDM4MzAz8DMkM/AzEDMkM/AzBDMQMwQz8DMAM/AzIDMAM/AzKDMgMBg0cDfoMHA3uDPoMHA38DO4M/AzgDO4M/AzYDOAMLA0cDSYNHA0ODSYNHA0GDQ4NQQ1ADTkNQA01DTkNQA0sDTUNQw1CDT8NQg09DT8NQg1BDT0NQQ07DT0NQQ05DTsNOQ04DTsNOQ01DTgNXw1ZDV0NZg1ZDWQNWQ1aDV0NRA1GDUINRg1YDUINRg1ZDVgNWQ10DVgNWQ1mDXQNcg1xDVcNcQ1WDVcNcQ1VDVYNrg2dDa8NnQ2wDa8NnQ2jDbANow2xDbANmw2sDasNrQ2cDa4NnA2dDa4NnA2NDZ0NjQ2ODZ0NjQ2BDY4NgQ11DY4NgQ10DXUNdA1uDXUNdA1mDW4NZg1PDW4NZg1kDU8NZA1iDU8NZA1ZDWINWQ1gDWINWQ1fDWANXw1PDWANXw1dDU8NXQ1bDU8NXQ1aDVsNWg1PDVsNWg1ZDU8NWQ1JDU8NWQ1GDUkNQA1BDVUNQQ1WDVUNQQ1CDVYNQg1XDVYNQg1YDVcNWA1yDVcNWA1zDXINcw2ADXINcw2BDYANgQ2MDYANgQ2NDYwNjQ2bDYwNjQ2cDZsNnA2sDZsNnA2tDawNiw2aDYoNmg2pDYoNmg2qDakNag1vDYYNbw2HDYYNbw1wDYcNcA2JDYcNig2pDYkNqQ2HDYkNqQ2oDYcNqA2GDYcNqA2nDYYNpw1qDYYNpw2fDWoNnw2ZDWoNUg00DWcNNA1QDWcNNA02DVANNg1lDVANNg08DWUNPA0+DWUNcA1vDVQNbw0+DVQNbw1qDT4Nag1lDT4Nag2ZDWUNmQ1QDWUNmQ2EDVANhA1nDVANygz8DMYM/Aw2DcYM/AwcDTYNHA08DTYNHA0sDTwNLA0+DTwNLA1ADT4NQA1UDT4NQA1VDVQNVQ1wDVQNVQ1xDXANcQ2JDXANcQ1yDYkNcg2KDYkNcg2ADYoNgA2LDYoNgA2MDYsNjA2aDYsNjA2bDZoNmw2qDZoNmw2rDaoN9ww6DTcNNA3tDMYMaQ06DVINOg00DVINOg33DDQN9wztDDQNBQ7rDekNpA2dDY4NUw19DU8NfQ1TDXsNUw16DXsNUw1hDXoNYQ15DXoNYQ1oDXkNaA1rDXkNaw18DXkNaw14DXwNYw2FDXYNhQ2DDXYNXA1HDXcNRw06DXcNRw03DToNIg4mDicOJg4sDicOJg4lDiwOMA47DjQOOw49DjQOLA4lDjAOJQ47DjAOJQ4jDjsOOA46DiMOOg47DiMOOg5EDjsORA49DjsORA5DDj0OIQ4IDgUOCA7rDQUOCA4MDusNDA7wDesNDA4NDvANDQ7xDfANDQ4ODvENDg7yDfENDg4PDvINDw70DfINDw4BDvQN5Q3/DekN/w0FDukN/w0eDgUOHg4hDgUOHg4vDiEOUA5UDjgOVA46DjgOVA5TDjoOUw5EDjoOUw5RDkQOUQ5DDkQOUQ5MDkMO+w3jDd0NXA13DWMNdw2FDWMNdw21DYUNfQ17DY4New2kDY4New16DaQNeg2iDaQNeg15DaINeQ2hDaINeQ18DaENfA2gDaENfA14DaANeA2eDaANeA1/DZ4Now2mDbENpg2+DbENpg3ODb4Nzg3HDb4Nzg3NDccNpA2iDcwNog3LDcwNog2hDcsNoQ3KDcsNoQ2gDcoNoA3JDcoNoA2eDckNng3IDckNng2YDcgNmA3ADcgNmA2/DcANzQ3ODdwNzg3gDdwNzg30DeAN9A3nDeAN4w2/DbUNvw2FDbUNvw2YDYUNmA2DDYUNmA2eDYMNng2CDYMNng1/DYINAQ4PDgYODw4dDgYODw4ODh0ODg4iDh0ODg4NDiIODQ4mDiIODQ4MDiYODA4lDiYODA4IDiUOCA4jDiUOCA4hDiMOIQ44DiMOIQ4vDjgOLw5QDjgO4w21Dd0NtQ2yDd0NtQ13DbINdw1pDbINdw06DWkNUA4vDj8OLw4fDj8OLw4eDh8OHg77DR8OHg7/DfsN/w3jDfsN/w3lDeMN5Q2/DeMN5Q3pDb8N6Q3ADb8N6Q3rDcAN6w3IDcAN6w3wDcgN8A3JDcgN8A3xDckN8Q3KDckN8Q3yDcoN8g3LDcoN8g30DcsN9A3MDcsN9A3ODcwNzg2kDcwNzg2mDaQNpg2dDaQNpg2jDZ0NYA5VDlYOlw3fDZYNag5iDmgOYg5nDmgOYg5lDmcObw5VDnEOkg2QDd4NkA2PDd4NBA4+DvoNBA5jDXYNRQ1RDfoNUQ0EDvoNUQ1eDQQOXg1jDQQOlg0QDogNEA6CDYgNEA4EDoINBA6DDYINBA52DYMNWA5iDlkOYg5jDlkOYg5qDmMOag5pDmMOZg5hDmkOYQ5jDmkOYQ5XDmMOVw5ZDmMOVw4xDlkOMQ5YDlkOMQ4zDlgOMw4yDlgOMg4zDhQOMw4TDhQOMw4xDhMOMQ4RDhMOMQ5XDhEOVw5WDhEOVw5hDlYOYQ5gDlYOYQ5mDmAO3w3eDRIO3g3uDRIO3g2PDe4Nkg3eDZMN3g2UDZMN3g3fDZQN3w2VDZQN3w2XDZUNWA4yDlIOMg4SDlIOMg4UDhIOFA7fDRIOFA4TDt8NEw6WDd8NEw4RDpYNEQ4QDpYNEQ5WDhAOVg4EDhAOVg5VDgQOVQ4+DgQOVQ5vDj4Obw5rDj4OcQ5VDnQOVQ54DnQOVQ5gDngOYA59DngOYA5mDn0OZg5/Dn0OZg5pDn8OaQ5+Dn8OaQ5qDn4Oag58Dn4Oag5oDnwOaA57DnwOaA5nDnsOZw56DnsOZw5lDnoO7Qz3DPsM9ww3DfsMxgztDLMM7QznDLMM7Qz7DOcM+wz9DOcMiA1TDU8NUw2IDWENiA1oDWENiA1rDWgNaw2IDXgNiA1/DXgNiA2CDX8NPw1IDUMNSA1EDUMNTw1JDYgNSQ2WDYgNSQ1GDZYNSA0FDQoNPw09DUgNPQ0FDUgNPQ07DQUNJg3/DCwN/wwEDSwNBA01DSwNBA0FDTUNBQ04DTUNBQ07DTgN1gzSDNgM0gzgDNgM0gz0DOAM9AzuDOAM7gz0DPoM9AwGDfoM9Az/DAYN/wwODQYN/wwmDQ4NyAzKDKoMygyeDKoMygzGDJ4MxgyZDJ4MxgyzDJkMyAyqDMAMqgzBDMAMqgzEDMEMxAyqDMkMqgzMDMkMqgzQDMwM0AzSDMwM0gzODMwM0gzRDM4M0QzSDNQM0gzVDNQM0gzWDNUM/Qz7DAEN+wxFDQEN+ww3DUUNNw1RDUUNNw1HDVENRw1eDVENRw1cDV4NXA1jDV4Njw2QDU0NkA1ODU0NkA1tDU4NTg1tDUwNbQ1LDUwNbQ1sDUsNbA1KDUsNbA2VDUoNlQ1sDZQNbA2TDZQNbA1tDZMNbQ2SDZMNbQ2QDZINRA1IDUYNSA2WDUYNSA1KDZYNSg2XDZYNSg2VDZcNTQ1ODSQNTg0jDSQNTg1MDSMNTA0hDSMNTA1LDSENSw0fDSENSw1KDR8NHw1KDRkNSg0WDRkNSg1IDRYNSA0QDRYNSA0KDRANjA5uDoUOig6VDpgOiw6ADokOgA6BDokOgA53DoEOgA6LDoUOiw6MDoUOiw6dDowOnQ6PDowOnQ6fDo8Onw6SDo8Onw6hDpIOpA6mDpUOpg6YDpUOpg6qDpgOdw6ADmQOgA5sDmQOgA6FDmwOhQ5tDmwOhQ5uDm0Oig6DDoIOgw55DoIOgw56DnkOpA6VDqIOlQ6UDqIOlQ6KDpQOig6IDpQOig6CDogOgg52DogOgg55DnYOcA6GDnIOhg5zDnIOhg6IDnMOiA51DnMOiA52DnUOog6UDqEOlA6SDqEOlA6IDpIOiA6PDpIOiA6GDo8Ohg6MDo8Ohg5wDowOcA5uDowO" },
    elevatorRO: { n: 992, m: 498,
      pos: "1QLQ/9MD1QLQ/9MD1QLP/9kD1QLQ/9ID1QLQ/9kD1QLQ/9ID1QLR/9MD1gLR/9kD1gLR/9MD1gLS/9MD1gLQ/88D1gLR/9kD1gLS/9MD1wLS/9MD1wLS/9kD1wLS/9MD1wLR/80D1wLQ/80D1wLS/80D1wLR/8wD1wLQ/8wD2ALS/80D2ALS/80D2ALS/80D2ALT/84D2QLT/80D2wKv/9MD2wKv/9kD2wLS/8gD2wLR/8gD2wKv/9ID2wLT/8gD2wKu/9MD2wKu/9kD2wKu/9ID2wKu/9kD2wLS/8cD3ALT/8kD3ALR/8cD3ALT/8gD3AKt/9MD3AKu/9kD3AKt/9ID3AKv/88D3ALT/8gD3ALT/8kD3AKt/9kD3AKt/9MD3AKt/9kD3ALU/8kD3QKt/9ID3QKv/8wD3QKt/9MD3QKt/9gD3QKt/9ID3QKu/8wD3QKv/8wD3gKu/8wD3gKu/80D3gKu/8wD3gKt/80D3wKt/8wD3wKt/80D3wKt/80D4ALT/8QD4ALU/8UD4ALS/8QD4QLU/8UD4QLV/8YD4QLT/8QD4QLU/8QD4QLT/8QD4QKv/8cD4QLU/8UD4QKv/8cD4QLV/8YD4QLU/88D4gKu/8gD4gKu/8gD4wKu/8kD5ALT/8MD5gLO/zsE5gLO/zsE5gLP/zsE5gLW/8QD5gLV/8MD5gLW/8UD5wLQ/zoE5wLV/8MD5wKw/8QD5wLU/8ID5wKv/8QD5wKv/8QD5wLW/8QD5wLW/8QD5wLV/8MD5wKw/8MD5wLQ/zoE5wLV/8MD5wKu/8UD5wKv/8MD5wLU/8ID6AKv/8QD6AKu/8UD6AKu/8QD6AKu/8UD6gKw/8MD7ALX/8UD7ALX/8QD7QLW/8QD7QKx/8ID7QLW/8MD7QKw/8ID7QKv/8MD7QLV/8MD7QKv/8MD7QKv/8QD7gKx/8ID7gKw/8ID7gKw/8MD7gKv/8MD7gKv/8QD8wKw/8UD8wKy/8MD8wKw/8QD8wKx/8MD8wKx/8MD9gLM/5wE9gLN/5wE9gLN/5wE9wLO/5wE+ALO/5wE+QK4/5YE+QK3/5YE+gK2/5YE+wK2/5YEBAO0/wQEBgO2/8gDBgO0/8oDBgO2/8gDBgO1/8kDBgO1/8gDBgPK//0EBgPL//0EBwPM//0EBwPM//0ECAPM//0EEQPJ/z8FEQPK/z8FEQPK/z8FEgPJ/z8FEgPK/z4FEgPK/z8FEgPL/z4FEgPJ/0AFEgPK/0AFEgPL/z8FEgPL/z4FEwPK/0AFEwPJ/0AFEwPA/z4FEwPA/z4FEwPK/0AFEwPL/z4FEwPL/z8FEwPK/0AFEwPL/z8FEwPA/z8FEwPA/z8FEwPL/0AFEwPK/0AFFAPJ/0AFFAO//z8FFAO//0AFFAO//zsFFAO//0AFFQPA/0AFFgO9/yMFGQO7/wcFGgO7//0EGgO9/84DGgO7/88DGgO9/84DGgO7/88DGgO8/84DIQO8/6kEIgO8/6AEMAPE/+wDMgPG/9QDMgPG/9QDMgPE/9YDMgPE/9YDMgPF/9YDMgPG/9UDMgPF/9UDlgPS/6sEmQPX//MDmgPZ//EDmgPX//IDmgPX//EDmgPY//EDngPV/1AEngPk/yYFngPk/ycFnwPj/ycFnwPi/ygFpgPZ//YDqAP4//kDqAP4//gDqQP4//cDqQP3//cDqQP2//cD6AMAAEoE7wP9/48E9gP5/9MEBATo/+sECwTo/6gEGgTt/xYEZAQaACwEZAQaACsEZAQZACsEZQQZACoEZQQYACoEbgQUAJcEcQQPAM0EcwQKAAAFdQT+/wIFeQT9/90EfwT+/6YEjAQBADUEuQQJAKUEwwQLAEQE6QQfAOsE6QQfAOwE6QQfAOwE6QQfAOwE6QQeAO0E6QQeAO0E6gQeAO0E6gQdAO0E6gQiAN0E6wQTAO0E6wQlAMYE7QQpAK0E7gQgAOsE7gQrAJ8E7wQTAMUE7wQtAI0E7wQlAM8E8AQwAHgE8gQTAKAE8wQUAMoE8wQzAFME8wQzAFME8wQzAFIE8wQzAFIE8wQyAFIE8wQyAFEE8wQxAFEE8wQyAFEE9AQhAOkE9QQVAOsE9QQhAOkE9QQUANQE9wQrAKME+AQUAFME+AQUAFME+QQWAFEE+QQUAFIE+QQUAFIE+QQVAFIE+QQVAFEE+gQUAFME+gQWAFIE+gQVAFME+gQWAFIE+gQVAFIE+gQVAKYE/AQpALoE/wQxAHIEAAUWALwEAwUzAFcEBAUkAOcEBQUkAOYEBwUuAJgECAUYAOgECQUYAGAECwUYAFgECwUaAFYECwUYAFcECwUZAFYECwUYAFcEDAUyAFoEDQUyAFkEDQUyAFkEDQUwAFgEDQUxAFgEEgUxAHYEFAUaAIsEFQUnAOQEGgUxAF0EGgUxAF0EGgUxAFwEGgUvAFsEGgUtAKwEGgUwAFwEGwUbAF0EHAUdAFsEHAUcAFwEHAUdAFsEHAUcAFsEHAUcALcEHgUoAOIEHgUoAOMEHgUoAOMEHgUnAOQEHgUmAOQEIAUxAF8EIAUxAF4EIQUwAF4EIQUvAF0EIQUwAF0EIgUpAOEEJAUdAF8EJAUfAF0EJAUdAF4EJAUeAF0EJAUeAF4EJwUuAJwEJwUwAGEEJwUwAGAEJwUwAF8EJwUuAF8EJwUvAF8ELAUfAGEELAUhAF8ELAUfAGEELAUgAGAELAUgAGAELAUfAOEELgUvAGIELgUvAGIELgUvAGEELgUuAGEELgUuAGEEMAUrAN8EMAUgAGIEMAUiAGEEMAUgAGIEMAUhAGEEMQUhAGEEMwUvAI4EMwUvAGQENQUhAJwENgUkAGIENgUiAGQENgUjAGIENgUiAGMENgUiAGMENwUhAN8EOAUuAGUEOAUuAGQEOAUuAGQEOAUtAGMEOAUtAGMEOQUvAIkEPgUtANwEPwUuAIUEQAUtAGcEQAUtAGYEQAUsAGUEQAUtAGYEQAUsAGUEQQUjAN4EQQUnAGUEQQUkAI4EQQUnAGUEQQUlAGcEQQUmAGYEQQUmAGYEQwUtAGgEQwUrAGYEQwUtAGcEQwUsAGYEQwUsAGYERAUuANsERAUuANwERAUtANwERAUtAN0ERAUsAN0ERQUpAGYERQUpAGYERQUrAGYERQUoAGcERQUuAIMERQUoAGgERQUoAGcERQUrAGcERQUqAGcERQUsAGgERQUsAGcERQUsAGgERQUqAGcERgUrAGcERgUqAGcERgUrAGcERgUrAGcERgUqAGcERgUqAGcERgUsAGgERgUsAGcERgUsAGgERgUsAGkERgUpAGcERgUrAGcERgUpAGgERgUqAGcERgUsAGoERgUrAGgERgUpAGgERgUsAGgERgUqAGcERgUqAGcERgUsAGkERwUrAGgERwUqAGgERwUqAGcERwUqAGgERwUqAGgERwUrAGgERwUqAGkERwUrAGkERwUsAGoERwUmAIgERwUqAGgERwUqAGgERwUqAGkERwUqAGoERwUrAGoERwUqAGoESAUsAHEESAUsAHEESAUtAIIESAUqAHEESAUrAHEESQUqAHEESgUtAIIESgUoAIQESwUpAIEESwUpAIMETAUvANoETQUtAI0ETQUsAI0ETQUqAI0ETgUsAI0ETgUrAI0EUgUvANkEUgUvANkEUwUvANoEUwUuANoEUwUtANoEVAUoANoEVgUvANgEVgUvANkEVgUvANkEVgUtANoEVgUuANoEWQUtANkEWQUtANkEWQUsANkEWQUsANkEWQUsANkEWQUuANcEWQUuANcEWgUtANkEWgUtANkEWgUtANkEWgUuANkEWgUrANkEWgUuANgEWgUtANkEWgUuANkEWgUsANkEWgUuANgEWgUuANkEWgUuANgEWgUuANgEWgUuANgEWgUuANgEWgUrANkEWgUtANkEWgUuANgEWwUtANkEWwUtANgEWwUsANkEWwUtANgEWwUsANkEWwUsANgE",
      idx: "cgCJAHsAVwFEAUwBRAEzAUwBRAFXAU8BVwFbAU8BVwFrAVsBawFiAVsBawFyAWIBcgF2AWIBcgF9AXYBiQByALQAcgC8ALQAcgDTALwA0wDFALwA0wDeAMUA3gALAcUA3gACAQsBAgERAQsBAgEnAREBJwEgAREBJwEvASABLwEzASABLwFAATMBQAFMATMBjgGIAZIBfQGIAXYBiAGGAXYBiAGOAYYB8QDvAOIA7wDNAOIAzQCwAOIAzQCrALAAZwE8AVMBPAEdAVMBPAHvAB0B7wAFAR0B7wDxAAUB3gHXAc0B1wF1Ac0B1wFnAXUBPAFnAYUBZwHMAYUBZwHRAcwB1gHVAdcB1QFnAdcB1QHUAWcB1AHRAWcB1AHTAdEBNwEYASoBrgGjAasBWgFhAU4BEAH6AAkBWgFjAWEBYQFjAXcBYwGxAXcBYwF5AbEBwAHBAaMBwQGLAaMBwQG/AYsBQwEqATIBKgEeATIBKgEYAR4BGAEVAR4BGAEHARUBBwH7ABUBBwHxAPsAMgEeAR8BHgEQAR8BHgEVARABFQH6ABABFQH7APoA+wD2APoA+wDxAPYAzQG/Ad4BvwHpAd4BvwHBAekBwQHFAekBwQHAAcUBwAG7AcUBwAGjAbsBowG1AbsBowGuAbUBiwG/AXkBvwGxAXkBvwHNAbEBzQF3AbEBzQF1AXcBdQFhAXcBdQFnAWEBZwFTAWEB8QAHAQUBBwEdAQUBBwEYAR0BGAFTAR0BGAE3AVMBNwFhAVMBNwEqAWEBKgFOAWEBKgFDAU4BOAEcASsBSQFIAV8BVAFtAWABuAG+AcMBmQGPAZwBjwGhAZwBjwG4AaEBuAGPAb4BjwG6Ab4BjwF8AboBfAGKAboBfAFwAYoBcAFvAYoBcAFoAW8BSAEpATABSQE9AUgBPQEpAUgBPQEsASkBLAEkASkBJAEXASkBJAEZARcB9wAXAfkAFwH8APkAFwEZAfwA8gDwAPgA8AD0APgA8ADoAPQAGwEWARoBFgEGARoBFgH4AAYB+AAEAQYB+AD0AAQBSQFfAVQBXwFtAVQBXwGBAW0BgQHCAW0BwwG+AdgBvgHOAdgBvgG6Ac4BugHIAc4BugGKAcgBigHCAcgBigFvAcIBbwFtAcIBbwFoAW0BaAFgAW0B8wAIAfUA8gD4APMA+AAIAfMA+AAWAQgBFgEcAQgBFgEbARwBGwErARwBgQFfAW4BXwFZAW4BXwFIAVkBSAFCAVkBSAEwAUIBMAE4AUIBMAEpATgBKQEcATgBKQEXARwBFwEIARwBFwH3AAgB9wD1AAgBkwCOAKAAjgCEAKAAjgB/AIQAfwBRAIQAUQAbAIQAUQACABsATwC5ALMAigCIAHoAiAB5AHoAiAB0AHkAdACIAGkAiABnAGkAiABPAGcAuwCIAL4ATwCIALkAiAC6ALkAiAC7ALoAvgCIAL8AiAC1AL8AiACKALUAsQA+ALIAPgCzALIAPgA/ALMAPwBPALMArgCHALEAhwA+ALEAhwA1AD4ANQA2AD4ANQA0ADYA4wDYAOQAvgDEALsAxADJALsAxADOAMkAzgDZAMkA+gDnAAkBsgDXALEA1wCuALEA1wCsAK4A9gDjAPoA4wDmAPoA4wDkAOYAwwC5ALoAuQDDALMAwwCyALMAwwDYALIA2ADXALIA2ADjANcA+gDmAOcA5gDlAOcA5gDkAOUA5ADZAOUA5ADYANkA2ADJANkA2ADDAMkAwwC7AMkAwwC6ALsArQCsAK8ArACwAK8ArADXALAA1wDiALAA1wDjAOIA4wDxAOIA4wD2APEA3wDUANUA1ADaAM8AYQBMAA4AMQBMAEQATABLAEQATABWAEsAVgBMAF4ATABrAF4ATABhAGsADgBMAA0ATAAPAA0ATAAYAA8AGABMABkATAAtABkATAAxAC0A1gCDAJIAygCSAKMA4ADwAPIAkgDKANYAygDgANYAygDhAOAA4QDwAOAA4QDoAPAA3wDzAPUA9QD3AN8A9wDUAN8A9wD5ANQA+QDaANQA+QD8ANoAawBhAM8AYQDUAM8AYQCDANQAgwDVANQAgwDWANUA1gDfANUA1gDgAN8A4ADzAN8A4ADyAPMAUABgAEcAYABCAEcAYABZAEIAWQAmAEIAWQBIACYASAAdACYASAA4AB0AOAAUAB0AOAAzABQAMwARABQAMwArABEAKwAKABEAKwAeAAoAHgADAAoAHgAaAAMAGgAAAAMAGgAbAAAAGwACAAAAYABQAGoAUABuAGoAUABaAG4AWgB1AG4AWgBlAHUAZQB7AHUAZQByAHsAvQC0ALwAvQDBALQAtADBALYAwQC4ALYAwQDCALgAwgC3ALgAwgDAALcAwAC1ALcAwAC/ALUAigCMALUAjAC3ALUAjACNALcAjQC4ALcAjQCLALgAiwC2ALgAiwCJALYAiQC0ALYAegB8AIoAfACMAIoAfAB+AIwAfgCNAIwAfgB9AI0AfQCLAI0AfQB7AIsAewCJAIsALgAvADAAMAA0ADUAIwAoACkAKAAuACkAIAAjACEAIgAgABoAIAAbABoAIAAhABsAMAAvADQALwA2ADQALwAyADYAMgA+ADYAMgA8AD4APAA/AD4APAA9AD8APQBPAD8APQBOAE8ATgBnAE8ATgBjAGcAYwBpAGcAYwBoAGkALgAoAC8AKAAyAC8AKAAqADIAKgA8ADIAKgA6ADwAOgA9ADwAOgA7AD0AOwBOAD0AOwBNAE4ATQBjAE4ATQBcAGMAXABoAGMAXABmAGgAIwAgACgAIAAqACgAIAAiACoAIgA6ACoAIgA3ADoANwA7ADoANwA5ADsAOQBNADsAOQBKAE0ASgBcAE0ASgBbAFwAWwBmAFwAWwBkAGYAagBkAGAAZABZAGAAZABbAFkAWwBIAFkAWwBKAEgASgA4AEgASgA5ADgAOQAzADgAOQA3ADMANwArADMANwAiACsAIgAeACsAIgAaAB4AaQBoAHQAaABzAHQAaABmAHMAZgBxAHMAZgBkAHEAZABwAHEAZABqAHAAagBuAHAAdQB2AG4AdgBwAG4AdgB3AHAAdwBxAHAAdwB4AHEAeABzAHEAeAB5AHMAeQB0AHMAewB9AHUAfQB2AHUAfQB+AHYAfgB3AHYAfgB8AHcAfAB4AHcAfAB6AHgAegB5AHgAMACGAC4AhQCgAIQAoACFAKEAhQCnAKEAhQCoAKcANQCHADAAhwCGADAAhwCuAIYArgCsAIYALgCGACkAhgCFACkAhgCsAIUArACoAIUArACtAKgAGwAhAIQAIQCFAIQAIQAjAIUAIwApAIUA/wAoAQABKAEBAQABKAEDAQEBJgH/AP4AJQH+AP0AmwGPAZkBkAGaAZYBjQGVAZMBkwGSAY0BmwGRAY8BkQF8AY8BkQF+AXwBfgFwAXwBfgFxAXABcQFoAXABcQFpAWgBaQFgAWgBaQFVAWABYAFVAVQBVQFJAVQBVQFKAUkBSgE9AUkBSgE+AT0BPgEsAT0BPgEtASwBLQEkASwBLQElASQBJQEZASQBJQH9ABkB/QD8ABkB/gAlASYBJQEuASYBJQEtAS4BLQE/AS4BLQE+AT8BPgFLAT8BPgFKAUsBSgFWAUsBSgFVAVYBVQFqAVYBVQFpAWoBaQFzAWoBaQFxAXMBcQGAAXMBcQF+AYABfgGQAYABfgGRAZABkQGaAZABkQGbAZoB/wAmASgBJgExASgBJgEuATEBLgFBATEBLgE/AUEBPwFNAUEBPwFLAU0BSwFYAU0BSwFWAVgBVgFsAVgBVgFqAWwBagF0AWwBagFzAXQBcwF/AXQBcwGAAX8BgAGNAX8BgAGQAY0BkAGVAY0BkAGWAZUBkgGIAY0BiAF/AY0BiAF9AX8BfQF0AX8BfQFyAXQBcgFsAXQBcgFrAWwBawFYAWwBawFXAVgBVwFNAVgBVwFMAU0BTAFBAU0BTAFAAUEBQAExAUEBQAEvATEBLwEoATEBLwEnASgBJwEDASgBJwECAQMB/AD9ANoA/QDbANoA/QDcANsA3QDcAP8A3AD+AP8A3AD9AP4A3gDdAAIB3QADAQIBAwHdAAEB3QAAAQEB3QD/AAAB0wDSAN4A0gDdAN4A0gDRAN0A0QDcAN0A0QDQANwA0ADbANwA0ADPANsAzwDaANsAcgBvANMAbwDSANMAbwBtANIAbQDRANIAbQBsANEAbADQANEAbABrANAAawDPANAABAAAAAIABwABAAQACwAGAAcADgAJAAsABAABAAAAAQADAAAAAQAFAAMABQAKAAMABQAQAAoACgAQABEAEAAUABEAEAATABQAEwAdABQAEwAcAB0AHAAmAB0AHAAkACYAJABCACYAJABAAEIAQABHAEIAQABFAEcARQBQAEcARQBYAFAAUABYAFoAWABlAFoAWABiAGUAYgByAGUAYgBvAHIABwAGAAEABgAFAAEABgAIAAUACAAQAAUACAASABAAEgATABAAEgAVABMAFQAcABMAFQAfABwAHwAkABwAHwAnACQAJwBAACQAJwBBAEAAQQBFAEAAQQBGAEUARgBYAEUARgBVAFgAVQBiAFgAVQBfAGIAXwBvAGIAXwBtAG8ACwAJAAYACQAIAAYACQAMAAgADAASAAgADAAWABIAFgAVABIAFgAXABUAFwAfABUAFwAlAB8AJQAnAB8AJQAsACcALABBACcALABDAEEAQwBGAEEAQwBJAEYASQBVAEYASQBUAFUAVABfAFUAVABdAF8AXQBtAF8AXQBsAG0ADgANAAkADQAMAAkADQAPAAwADwAWAAwADwAYABYAGAAXABYAGAAZABcAGQAlABcAGQAtACUALQAsACUALQAxACwAMQBDACwAMQBEAEMARABJAEMARABLAEkASwBUAEkASwBWAFQAVgBdAFQAVgBeAF0AXgBsAF0AXgBrAGwAkQCjAJIAkwCUAI4AlACPAI4AlACVAI8AlQCQAI8AowCRAJ0AkQCZAJ0AkQCQAJkAkACXAJkAkACVAJcAgwCCAJIAggCRAJIAggCBAJEAgQCQAJEAgQCAAJAAgACPAJAAgAB/AI8AfwCOAI8AYQBXAIMAVwCCAIMAVwBTAIIAUwCBAIIAUwBSAIEAUgCAAIEAUgBRAIAAUQB/AIAADgALAGEACwBXAGEACwAHAFcABwBTAFcABwAEAFMABABSAFMABAACAFIAAgBRAFIAvwDEAL4AxwDGAMAAxgC/AMAAyADCAMEAxQDIALwAyAC9ALwAyADBAL0ACwEPAcUADwHIAMUADwHHAMgAxwDCAMgAxwDAAMIAvwDGAMQAxgDOAMQAxgDZAM4A2QDGAAwBxgANAQwBxgDHAA0BxwAOAQ0BxwAPAQ4B2QAMAeUADAHnAOUADAEKAecACgEJAecAFAEhARIBCgEQAQkBDQESAQwBEgEKAQwBEwEOAQ8BEQEPAQsBCgESARABEgEfARABEgEhAR8BIQEyAR8BIQE0ATIBNAFDATIBNAFFAUMBRQFOAUMBRQFQAU4BUAFaAU4BUAFcAVoBXAFjAVoBXAFlAWMBZQF5AWMBZQF7AXkBewGLAXkBewGMAYsBjAGjAYsBjAGfAaMBowGfAasBnwGpAasBnwGlAakBFAEjASEBIwE0ASEBIwE2ATQBNgFFATQBNgFHAUUBRwFQAUUBRwFSAVABUgFcAVABUgFeAVwBXgFlAVwBXgFmAWUBZgF7AWUBZgF6AXsBegGMAXsBegGJAYwBiQGfAYwBiQGdAZ8BnQGlAZ8BnQGgAaUBDQEOARIBDgEUARIBDgETARQBEwEjARQBEwEiASMBIgE2ASMBIgE1ATYBNQFHATYBNQFGAUcBRgFSAUcBRgFRAVIBUQFeAVIBUQFdAV4BXQFmAV4BXQFkAWYBZAF6AWYBZAF4AXoBeAGJAXoBeAGHAYkBhwGdAYkBhwGUAZ0BlAGgAZ0BlAGYAaABDwERARMBEQEiARMBEQEgASIBIAE1ASIBIAEzATUBMwFGATUBMwFEAUYBRAFRAUYBRAFPAVEBTwFdAVEBTwFbAV0BWwFkAV0BWwFiAWQBYgF4AWQBYgF2AXgBdgGHAXgBdgGGAYcBhgGUAYcBhgGOAZQBjgGYAZQBjgGSAZgBmwGiAZoBlwGSAZMBqQGmAasBkgGXAZgBlwGgAZgBlwGmAaABpgGlAaABpgGpAaUBlgGeAZUBngGTAZUBrAGiAa0BogGoAa0BogGbAagBmwGkAagBmwGZAaQBmgGiAZYBogGeAZYBogGsAZ4BrAGqAZ4BrAGrAaoBqwGsAbMBrAGyAbMBrAGtAbIBkwGeAZcBngGmAZcBngGqAaYBqgGrAaYB7gHHAfAB5wHEAegBxAHjAegBxAHZAeMB5wHrAcYB6wHtAcYB8AHGAfEBxgHvAfEBxgHtAe8BxQHuAekB5wHGAcQBxgG5AcQBxgG8AbkBvAGwAbkBvAG2AbABtgGnAbABtgGvAacBmQGcAacBnAGwAacBnAGhAbABoQG5AbABoQG4AbkBuAHEAbkBuAHDAcQBwwHZAcQBwwHYAdkBmQGnAaQBpwGoAaQBpwGvAagBrwGtAagBrwGyAa0B8AHHAcYBxwG8AcYBxwG9AbwBvQG2AbwBvQG3AbYBtwGvAbYBtwG0Aa8BtAGyAa8BtAGzAbIB7gHFAccBxQG9AccBxQG7Ab0BuwG3Ab0BuwG1AbcBtQG0AbcBtQGuAbQBrgGzAbQBrgGrAbMBwgHJAcgB8QHsAfAB7gHiAekB6QHXAd4B7gHwAeIB8QHvAewB7wHqAewB7wHtAeoB4wHmAegB5gHnAegB5gHrAecBzgHPAdgBzwHZAdgBzwHfAdkB3wHjAdkB3wHlAeMB5QHmAeMBBAH0AOkA9ADoAOkABgE5ARoBOQEbARoBOQHrADoBBAHpAAYB6QA5AQYB6QDqADkB6gDrADkB7gA6Ae0AOgHsAO0AOgHrAOwAOgHuADsB7gA8ATsB7gDvADwB6QHiAdcB4gHWAdcB4gHgAdYB4AHVAdYB4AHcAdUB3AHUAdUB3AHbAdQB2wHTAdQB2wHaAdMB2gHRAdMB2gHSAdEB8AHsAeIB7AHgAeIB7AHqAeAB6gHcAeAB6gHkAdwB5AHbAdwB5AHhAdsB4QHaAdsB4QHdAdoB3QHSAdoB3QHQAdIB7QHrAeoB6wHkAeoB6wHmAeQB5gHhAeQB5gHlAeEB5QHdAeEB5QHfAd0B3wHQAd0B3wHPAdAByAHJAc4ByQHPAc4ByQHKAc8BygHQAc8BygHLAdABywHSAdABywHMAdIBzAHRAdIBzAHLAYUBywGEAYUBywHKAYQBygGDAYQBygHJAYMByQGCAYMByQHCAYIBGwE5ASsBOQE4ASsBOQFCATgBWQGCAW4BggGBAW4BggHCAYEBQgE5AVkBOQGCAVkBOQE6AYIBOgGDAYIBOgE7AYMBOwGEAYMBOwE8AYQBPAGFAYQB7wDuAM0A7gDMAM0A6gDLAOsAywDsAOsAywDMAOwAzADtAOwAzADuAO0A4QDpAOgApADKAKMA6QDhAOoA4QDLAOoA4QDKAMsAygCmAMsAygCkAKYAzQDMAKsAzACqAKsAzADLAKoAywCpAKoAywCmAKkAlACYAJUAnQCkAKMAlwCcAJkAnACdAJkAnQCcAKQAnACmAKQAnACeAKYApQCeAKIAngCbAKIAngCcAJsAnACYAJsAnACXAJgAlwCVAJgAkwCWAJQAlgCYAJQAlgCaAJgAmgCbAJgAmgCfAJsAnwCiAJsAnwCrAKIApQCiAKsApgCeAKkAngCqAKkAngClAKoApQCrAKoAoAChAJMAoQCWAJMAoQCnAJYApwCoAJYAqACaAJYAqACtAJoArQCfAJoArQCvAJ8ArwCrAJ8ArwCwAKsA" },
    elevatorLO: { n: 984, m: 494,
      pos: "pfosANgEpfosANkEpfotANgEpfosANkEpfotANgEpfotANkEpvouANgEpvotANkEpvorANkEpvouANgEpvouANgEpvouANgEpvouANgEpvouANkEpvouANgEpvosANkEpvouANkEpvotANkEpvouANgEpvorANkEpvouANkEpvotANkEpvotANkEp/otANkEp/ouANcEp/ouANcEp/osANkEp/osANkEp/osANkEp/otANkEp/otANkEqvouANoEqvotANoEqvovANkEqvovANkEqvovANgErPooANoErfotANoErfouANoErfovANoErvovANkErvovANkEsvorAI0EsvosAI0Es/oqAI0Es/osAI0Es/otAI0EtPovANoEtfopAIMEtfopAIEEtvooAIQEtvotAIIEt/oqAHEEuPorAHEEuPoqAHEEuPotAIIEuPosAHEEuPosAHEEufoqAGoEuforAGoEufoqAGoEufoqAGkEufoqAGgEufomAIgEufoqAGgEuforAGkEufosAGoEufoqAGkEufoqAGgEuforAGgEufoqAGgEufoqAGcEufoqAGgEuforAGgEuvosAGkEuvoqAGcEuvoqAGcEuvosAGgEuvopAGgEuvorAGgEuvosAGoEuvopAGgEuvoqAGcEuvorAGcEuvopAGcEuvosAGkEuvosAGgEuvosAGcEuvoqAGcEuvosAGgEuvoqAGcEuvorAGcEuvorAGcEuvoqAGcEuvorAGcEu/oqAGcEu/osAGgEu/osAGcEu/osAGgEu/oqAGcEu/ooAGcEu/orAGcEu/ooAGgEu/ouAIMEu/ooAGcEu/orAGYEu/opAGYEvPopAGYEvPosAN0EvPotAN0EvPotANwEvPouANwEvPouANsEvfosAGYEvfosAGYEvfotAGcEvforAGYEvfotAGgEv/omAGYEv/omAGYEv/olAGcEv/onAGUEv/okAI4Ev/onAGUEv/ojAN4EwPosAGUEwPotAGYEwPosAGUEwPotAGYEwPotAGcEwfouAIUEwvotANwEx/ovAIkEyPotAGMEyPotAGMEyPouAGQEyPouAGQEyPouAGUEyfohAN8EyvoiAGMEyvoiAGMEyvojAGIEyvoiAGQEyvokAGIEy/ohAJwEzfovAGQEzfovAI4E0PohAGEE0PogAGIE0PohAGEE0PogAGIE0PoiAGEE0PorAN8E0vouAGEE0vouAGEE0vovAGEE0vovAGIE0vovAGIE1PofAOEE1PogAGAE1PogAGAE1PofAGEE1PohAF8E1PofAGEE2fovAF8E2fouAF8E2fowAF8E2fowAGAE2fowAGEE2fouAJwE3PoeAF4E3PoeAF0E3PodAF4E3PofAF0E3PodAF8E3vopAOEE3/owAF0E3/ovAF0E4PowAF4E4PoxAF4E4PoxAF8E4vomAOQE4vonAOQE4vooAOME4vooAOME4vooAOIE5PocALcE5PocAFsE5PodAFsE5PocAFwE5PodAFsE5fobAF0E5votAKwE5vowAFwE5vovAFsE5voxAFwE5voxAF0E5voxAF0E6/onAOQE7PoaAIsE7voxAHYE8/owAFgE8/oxAFgE8/oyAFkE8/oyAFkE9PoyAFoE9foYAFcE9foZAFYE9foYAFcE9foaAFYE9foYAFgE9/oYAGAE+PoYAOgE+fouAJgE+/okAOYE/PokAOcE/fozAFcEAPsWALwEAfsxAHIEBPspALoEBvsVAKYEBvsVAFIEBvsWAFIEBvsVAFMEBvsWAFIEBvsUAFMEB/sVAFIEB/sVAFEEB/sUAFIEB/sUAFIEB/sWAFEECPsUAFMECPsUAFMECfsrAKMEC/sUANQEC/shAOkEC/sVAOsEDPshAOkEDfsxAFEEDfsyAFEEDfsyAFEEDfsyAFIEDfszAFIEDfszAFIEDfszAFMEDfszAFMEDfsUAMoED/sTAKUEEPsTAK8EEPswAHgEEfslAM8EEfstAI0EEvsrAKAEEvsgAOsEFfslAMYEFfsTAO0EFvsiAN0EFvsdAO0EF/seAO0EF/seAO0EF/sfAOwEF/sfAOwEF/sfAOwEF/sfAOsEPfsLAEQER/sJAKUEdPsBADUEgfv+/6YEh/v9/90Ei/v+/wIFjfsKAAAFj/sPAM0EkvsUAJcEm/sYACoEm/sZACoEnPsZACsEnPsaACsEnPsaACwE5vvt/xYE9fvo/6gE/Pvo/+sECvz5/9MEEfz9/48EGPwAAEoEV/z2//cDV/z3//cDV/z4//cDWPz4//gDWPz4//kDWvzZ//YDYfzi/ygFYfzj/ycFYvzk/ycFYvzk/yYFYvzV/1AEZvzX//EDZvzY//EDZ/zX//IDZ/zZ//EDZ/zX//MDavzS/6sEzvzF/9UDzvzG/9UDzvzF/9YDzvzE/9YDzvzE/9YDzvzG/9QDzvzG/9QD0PzE/+wD3vy8/6AE3/y8/6kE5vy8/84D5vy7/88D5vy9/84D5vy7/88D5vy9/84D5vy7//0E5/y7/wcF6vy9/yMF6/zA/0AF7Py//0AF7Py//zsF7Py//z8F7Py//0AF7PzJ/0AF7fzK/0AF7fzA/z8F7fzA/z8F7fzL/z8F7fzK/0AF7fzL/z8F7fzL/z4F7fzA/z4F7fzK/0AF7fzA/z4F7fzJ/0AF7fzK/0AF7vzL/z8F7vzL/z4F7vzK/0AF7vzJ/0AF7vzL/z4F7vzK/z8F7vzK/z4F7vzJ/z8F7/zK/z8F7/zK/z8F7/zJ/z8F+PzM//0E+fzM//0E+fzM//0E+vzL//0E+vzK//0E+vy1/8gD+vy1/8kD+vy2/8gD+vy0/8oD+vy2/8gD/Py0/wQEBf22/5YEBv22/5YEB/23/5YEB/24/5YECP3O/5wECf3O/5wECv3N/5wECv3N/5wECv3M/5wEDf2x/8MDDf2x/8MDDf2w/8QDDf2y/8MDDf2w/8UDEv2v/8QDEv2v/8MDEv2w/8MDEv2w/8IDE/2x/8IDE/2v/8QDE/2v/8MDE/3V/8MDE/2v/8MDE/2w/8IDE/3W/8MDE/2x/8IDE/3W/8QDFP3X/8QDFP3X/8UDFv2w/8MDGP2u/8UDGP2u/8QDGP2u/8UDGP2v/8QDGf3U/8IDGf2v/8MDGf2u/8UDGf3V/8MDGf3Q/zoEGf2w/8MDGf3V/8MDGf3W/8QDGf3W/8QDGf2v/8QDGf2v/8QDGf3U/8IDGf2w/8QDGf3V/8MDGv3Q/zoEGv3V/8MDGv3W/8UDGv3W/8QDGv3P/zsEGv3O/zsEGv3O/zsEHP3T/8MDHf2u/8kDHv2u/8gDHv2u/8gDH/3U/88DH/3V/8YDH/2v/8cDH/3U/8UDH/2v/8cDH/3T/8QDH/3U/8QDH/3T/8QDH/3V/8YDH/3U/8UDIP3S/8QDIP3U/8UDIP3T/8QDIf2t/80DIf2t/80DIf2t/8wDIv2t/80DIv2u/8wDIv2u/80DIv2u/8wDI/2v/8wDI/2u/8wDI/2t/9IDI/2t/9MDI/2t/9gDI/2v/8wDI/2t/9IDJP3U/8kDJP2t/9MDJP2t/9kDJP3T/8kDJP3T/8gDJP2t/9IDJP2v/88DJP2u/9kDJP2t/9MDJP3T/8gDJP3R/8cDJf3T/8kDJf3S/8cDJf2u/9kDJf2u/9IDJf2u/9kDJf2u/9MDJf3T/8gDJf2v/9IDJf3R/8gDJf2v/9MDJf2v/9kDJf3S/8gDJ/3T/80DKP3T/84DKP3S/80DKP3S/80DKP3S/80DKf3Q/8wDKf3R/8wDKf3S/80DKf3Q/80DKf3R/80DKf3S/9MDKf3S/9kDKf3S/9MDKv3S/9MDKv3R/9kDKv3Q/88DKv3S/9MDKv3R/9MDKv3R/9kDK/3R/9MDK/3Q/9IDK/3Q/9IDK/3Q/9kDK/3P/9kDK/3Q/9MDK/3Q/9MD",
      idx: "KgF8ATMBMwF8ATsBfAFlATsBfAFzAWUB0QDuAOAA7gDmAOAA7gARAeYAEQEqAeYAEQEcASoBHAF8ASoBmgCPAIYAjwB7AIYA7gDRAMkA0QDCAMkA0QC+AMIAvgCxAMIAvgCtALEArQClALEArQCiAKUAogCaAKUAogCXAJoAlwCPAJoAhgB7AH8AewB0AH8AewBrAHQAawBpAHQAawBjAGkAYwBfAGkARAEiAT8BIgENAT8BIgEBAQ0BDQEBAf8AAQHsAP8AAQG1AOwA7AC1ANQAtQCeANQAtQBsAJ4AbACKAJ4AbAAlAIoAEwAkABoAJAB8ABoAHACKAB0AfACKABoAigAbABoAigAcABsAHQCKAB4AigAgAB4AigAlACAA4QDcANMAMQAwACwAMAAIACwAMAATAAgARgBOAEMATgA8AEMATgA2ADwAlgB6AI4AegB4AI4AegA/AHgAPwBmAHgAPwAyAGYAMgBOAGYA0gDHAL8AxwCuAL8AxwCjAK4A4QDTANIA0wDHANIA0wDcAMcA3ADZAMcA3AD2ANkA9gDqANkA9gD/AOoAowCQAJYAkAB6AJYAkAAkAHoAJAA/AHoAJAATAD8AEwAyAD8AEwAwADIAMABOADIAMAAxAE4AMQA2AE4AMQAsADYAJACQAHwAkACKAHwAkAC6AIoAugCeAIoAugDUAJ4AowDHAJAAxwC6AJAAxwDZALoA2QDUALoA2QDqANQA6gDsANQA6gD/AOwA6AD3AOEA9wDcAOEA9wD4ANwA+AD2ANwA+AD/APYAVQBiAFkAyACpAMAA2gDIANUA/QAHAQABwACYAK8A2wDGANYA7QD6AOsA+gDXAOsA/QAAAe0AAAH6AO0AAAH+APoA/gD8APoA2gD5APUAkgCpALQAqQDFALQAqQDIAMUAyADNAMUAyADaAM0A2gDYAM0A2gD1ANgAkQCSAJ0AkgCoAJ0AkgC0AKgAVQBQAGIAkgCRAIQAkQCCAIQAkQCJAIIAiQBnAIIAiQCBAGcAgQA3AGcAgQB1ADcAdQAzADcAdQBiADMAYgA5ADMAYgBQADkAwACpAJgAqQCDAJgAqQCSAIMAkgBwAIMAkgCEAHAAhAAvAHAAhACCAC8AggApAC8AggBnACkAZwAjACkAZwA3ACMANwAZACMANwAzABkAMwAuABkAMwA5AC4A+wDpAPwA6QD6APwA6QDbAPoA2wDXAPoA2wDWANcArwC5AMAAuQDIAMAAuQDGAMgAxgDVAMgAxgDbANUA2wDaANUA2wDpANoA6QD5ANoA6QD7APkATgFgAVsBTgFqAWABagFvAWABagHSAW8B0gGdAW8B0gHrAZ0BuQG6AbgBugGwAbgBugFnAbABQQE+AWcBPgGwAWcBPgE9AbABPQE8AbABegFmAXUBnwFmAYcBZgGFAYcBZgF6AYUBsAE8Aa8BPAGfAa8BPAE2AZ8BNgFmAZ8BNgE1AWYBOgExATABdQFmAXQBZgFkAXQBZgE6AWQBOgFmATEBZgE0ATEBZgE1ATQB+AANAf8APwFDAUABGAFBAUIB6AAIAQkBCAELAQkBCAEKAQsBCgEXAQsBCgEWARcBFgEmARcBFgEhASYBNAEmATEBJgErATEBJgEhASsBNgEsATUBQQEYAT4BGAE9AT4BGAEsAT0BLAE8AT0BLAE2ATwBCQELAQwBCwEYAQwBCwEXARgBFwEsARgBFwEmASwBJgE1ASwBJgE0ATUB6AAJAfcACQH4APcACQEMAfgADAENAfgADAEYAQ0BGAE/AQ0BGAFCAT8BQgFDAT8BDwEHAQ4BXAElAUsBogHAAb0BwAGiAdQBogHVAdQBogHeAdUB3gGiAeABogHfAeABogGNAd8BmQGiAaMBogGqAaMBogG9AaoBJQFcARkBXAEaARkBXAFrARoBawEbARoBawGNARsBGwH1APkA9QAbARUBGwEgARUBGwGNASABjQGDASABjQGiAYMBogGQAYMBogGZAZABJQEZAQ4BGQEPAQ4BGQEaAQ8BGgEQAQ8BGgEbARABBwEPAQABDwH+AAABDwEQAf4AEAH8AP4AEAEbAfwAGwH7APwAGwH5APsA0QHrAdIBwwHpAc8B6QHRAc8B6QHtAdEB7QHrAdEBfAGJAXMBiQF5AXMBiQGUAXkBlAGAAXkBlAGeAYABngGEAYABngGnAYQBpwGOAYQBpwGsAY4BrAGVAY4BrAHHAZUBxwGmAZUBxwHQAaYB0AG2AaYB0AHZAbYB2QG7AbYB2QHcAbsB3AHDAbsB3AHjAcMB4wHpAcMBMAE4AToBMAEvATgBLwE3ATgBLwEtATcBLQE5ATcBLQEuATkBOwE5ATMBOQEyATMBOQEuATIBZQFjATsBYwE5ATsBYwFhATkBYQE3ATkBYQFiATcBYgE4ATcBYgFkATgBZAE6ATgBcwFxAWUBcQFjAWUBcQFwAWMBcAFhAWMBcAFyAWEBcgFiAWEBcgF0AWIBdAFkAWIBygHNAcwBzAHRAdIBxQHKAcQBxAG/AcUBugG+Ab8BzAHNAdEBzQHPAdEBzQHLAc8BywHDAc8BywG3AcMBwwG3AbsBtwG2AbsBtwG1AbYBtQGmAbYBtQGkAaYBpAGVAaYBpAGTAZUBkwGOAZUBkwGKAY4BigGEAY4BigF+AYQBhAF+AYABfgF5AYABfgF4AXkBeAFzAXkBeAFxAXMBygHFAc0BxQHLAc0BxQHCAcsBwgG3AcsBwgG0AbcBtAG1AbcBtAGzAbUBswGkAbUBswGhAaQBoQGTAaQBoQGSAZMBkgGKAZMBkgGIAYoBiAF+AYoBiAF9AX4BfQF4AX4BfQF3AXgBdwFxAXgBdwFwAXEBvwG+AcUBvgHCAcUBvgG8AcIBvAG0AcIBvAGyAbQBsgGzAbQBsgGxAbMBsQGhAbMBsQGgAaEBoAGSAaEBoAGLAZIBiwGIAZIBiwGGAYgBhgF9AYgBhgF7AX0BewF3AX0BewF2AXcBdgFwAXcBdgFyAXABugG5Ab4BuQG8Ab4BuQG4AbwBuAGyAbwBuAGwAbIBsAGxAbIBsAGvAbEBrwGgAbEBrwGfAaABnwGLAaABnwGHAYsBhwGGAYsBhwGFAYYBhQF7AYYBhQF6AXsBegF2AXsBegF1AXYBdQFyAXYBdQF0AXIBQgFGAUMBTAFqAU4BZwFoAUEBaAFCAUEBaAFpAUIBaQFGAUIBaQFHAUYB0gFqAcwBagFpAcwBagFMAWkBTAFHAWkBugG/AWcBvwFoAWcBvwHEAWgBxAFpAWgBxAHKAWkBygHMAWkB8gDLAPMAywD0APMA7wDKAPAAygDxAPAAygDyAPEAXgBpAF8AYQBcAFsAYABXAFYAiACAAIEAgAB1AIEAgABzAHUAcwBiAHUAcwBgAGIAYABZAGIAYABWAFkAXgBlAGkAZQB0AGkAZQByAHQAcgB/AHQAcgB9AH8AfQCGAH8AfQCFAIYAhQCaAIYAhQCZAJoAmQClAJoAmQCkAKUApACxAKUApACwALEAsADCALEAsADBAMIAwQDJAMIAwQDKAMkAygDuAMkAygDvAO4A8gDKAMsAygDDAMsAygDBAMMAwQCyAMMAwQCwALIAsACmALIAsACkAKYApACbAKYApACZAJsAmQCHAJsAmQCFAIcAhQB+AIcAhQB9AH4AfQBxAH4AfQByAHEAcgBhAHEAcgBlAGEAZQBcAGEAZQBeAFwA9QD0ANgA9ADMANgA9ADLAMwAywDEAMwAywDDAMQAwwCzAMQAwwCyALMAsgCnALMAsgCmAKcApgCcAKcApgCbAJwAmwCIAJwAmwCHAIgAhwCAAIgAhwB+AIAAfgBzAIAAfgBxAHMAcQBgAHMAcQBhAGAAYQBXAGAAYQBbAFcA2ADMAM0AzADFAM0AzADEAMUAxAC0AMUAxACzALQAswCoALQAswCnAKgApwCdAKgApwCcAJ0AnACRAJ0AnACIAJEAiACJAJEAiACBAIkAFAH1ABUB7gDvABEB7wASAREB7wDwABIB9QAUAfQAFAHzAPQAFAETAfMAEwHyAPMAEwESAfIAEgHxAPIAEgHwAPEAIAEfARUBHwEUARUBHwEeARQBHgETARQBHgEdARMBHQESARMBHQEcARIBHAERARIBgwGCASABggEfASABggGBAR8BgQEeAR8BgQF/AR4BfwEdAR4BfwF8AR0BfAEcAR0B4gHgAd8B5gHkAeIB6gHnAeYB6AHsAe0B7AHrAe0B7AHqAesB4gHkAeAB5AHeAeAB5AHhAd4B4QHVAd4B4QHXAdUB1wHUAdUB1wHWAdQB1gHAAdQB1gHIAcAByAG9AcAByAHBAb0BwQGqAb0BwQGrAaoBqwGjAaoBqwGlAaMB5gHnAeQB5wHhAeQB5wHlAeEB5QHXAeEB5QHbAdcB2wHWAdcB2wHYAdYB2AHIAdYB2AHOAcgBzgHBAcgBzgHGAcEBxgGrAcEBxgGtAasBrQGlAasBrQGoAaUB6gHsAecB7AHlAecB7AHoAeUB6AHbAeUB6AHdAdsB3QHYAdsB3QHaAdgB2gHOAdgB2gHTAc4B0wHGAc4B0wHJAcYByQGtAcYByQGuAa0BrgGoAa0BrgGpAagBngGpAacBqQGsAacBqQGuAawBrgHHAawBrgHJAccByQHQAccByQHTAdAB0wHZAdAB0wHaAdkB2gHcAdkB2gHdAdwB3QHjAdwB3QHoAeMB6AHpAeMB6AHtAekBowGlAZkBpQGaAZkBpQGoAZoBqAGYAZoBqAGpAZgBqQGWAZgBqQGeAZYBngGUAZYBiQGMAZQBjAGWAZQBjAGPAZYBjwGYAZYBjwGRAZgBkQGaAZgBkQGQAZoBkAGZAZoBfAF/AYkBfwGMAYkBfwGBAYwBgQGPAYwBgQGCAY8BggGRAY8BggGDAZEBgwGQAZEBXwFbAWABSwFSAVwBUgFdAVwBUgFVAV0BVQFeAV0BWwFfAVoBXwFZAVoBXwFeAVkBXgFXAVkBXgFVAVcBbwFuAWABbgFfAWABbgFtAV8BbQFeAV8BbQFsAV4BbAFdAV4BbAFrAV0BawFcAV0BnQGcAW8BnAFuAW8BnAGbAW4BmwFtAW4BmwGXAW0BlwFsAW0BlwGNAWwBjQFrAWwB6wHqAZ0B6gGcAZ0B6gHmAZwB5gGbAZwB5gHiAZsB4gGXAZsB4gHfAZcB3wGNAZcBMgEqATMBCgEIAeUACAHnAOUACAHoAOcACgHlABYB5QApARYB5QDkACkB5AAnASkB5ADiACcB4gAoAScB4gDjACgBMgEuASoBMAEpAS8BKQEtAS8BKQEnAS0BJwEuAS0BJwEoAS4BKAEqAS4BKAHjACoB4wDmACoBMQErATABKwEpATABKwEhASkBIQEWASkB3gDmAOMA5ADdAOIA3QDjAOIA5wDfAOUA3wDkAOUA4QDnAOgA5gDeAOAA3gDRAOAA3gDPANEAzwC+ANEAzwC8AL4AvACtAL4AvACrAK0AqwCiAK0AqwCgAKIAoACXAKIAoACVAJcAlQCPAJcAlQCNAI8AjQB7AI8AjQB5AHsAeQBrAHsAeQBqAGsAagBjAGsAagBdAGMA4wDdAN4A3QDPAN4A3QDOAM8AzgC8AM8AzgC7ALwAuwCrALwAuwCqAKsAqgCgAKsAqgCfAKAAnwCVAKAAnwCTAJUAkwCNAJUAkwCLAI0AiwB5AI0AiwB3AHkAdwBqAHkAdwBoAGoAaABdAGoAaABUAF0AYwBdAF8AXQBYAF8AXQBUAFgAVABSAFgAVABMAFIA5ADfAN0A3wDOAN0A3wDQAM4A0AC7AM4A0AC9ALsAvQCqALsAvQCsAKoArACfAKoArAChAJ8AoQCTAJ8AoQCUAJMAlACLAJMAlACMAIsAjAB3AIsAjAB2AHcAdgBoAHcAdgBkAGgAZABUAGgAZABRAFQAUQBMAFQAUQBIAEwA5wDhAN8A4QDQAN8A4QDSANAA0gC9ANAA0gC/AL0AvwCsAL0AvwCuAKwArgChAKwArgCjAKEAowCUAKEAowCWAJQAlgCMAJQAlgCOAIwAjgB2AIwAjgB4AHYAeABkAHYAeABmAGQAZgBRAGQAZgBOAFEATgBIAFEATgBGAEgAUgBaAFgAWgBfAFgAWgBeAF8ARgBLAEgASwBMAEgASwBSAEwASQBNAFYATQBZAFYAVwBbAE8AWwBTAE8AWwBcAFMAUgBLAFoASwBHAFoASwBGAEcARABHAEYARQBJAE8ASQBXAE8ASQBWAFcAXgBaAFwAWgBTAFwAWgBHAFMARwBPAFMARwBEAE8ARABFAE8ARABAAEUAQABEAD4ARABGAD4AAgAqAAAAKgABAAAAKgADAAEACgArAAkACQArAAYAKwAEAAYAKwACAAQAGQAtABgALQAOABgALQAKAA4AAgArACoAKwA0ACoAKwA1ADQANQA6ADQANQA7ADoAOwA9ADoAOwBBAD0ARgBDAD0AQwA6AD0AQwA8ADoAPAA0ADoAPAA2ADQANgAqADQANgAsACoALAADACoALAAIAAMARgA9AD4APQBAAD4APQBBAEAAQQBFAEAAQQBJAEUACgAtACsALQA1ACsALQA4ADUAOAA7ADUAOABCADsAQgBBADsAQgBKAEEASgBJAEEASgBNAEkAGQAuAC0ALgA4AC0ALgA5ADgAOQBCADgAOQBQAEIAUABKAEIAUABVAEoAVQBNAEoAVQBZAE0AtgABAQIBtwACAQMBBgG3AAUBtwAEAQUBtwADAQQBuADGALkA6wDXAAYB1wC4AAYB1wDWALgA1gDGALgA6wAGAe0ABgH9AO0ABgEHAf0AIgAYABIAGAAMABIAGAAOAAwADgAKAAwACgALAAwACgAJAAsABQAHAAQABwAGAAQABwANAAYAAQAFAAAABQACAAAABQAEAAIADwADAAgAcAAvAG8ALwAoAG8ALwApACgAKQAiACgAKQAjACIAIwAYACIAIwAZABgAcABvAIMAbwCYAIMAbwC4AJgAuACvAJgAuAC5AK8ABgG4ALcAuABuALcAuABvAG4AbwAnAG4AbwAoACcAKAAhACcAKAAiACEAIgAUACEAIgASABQAEgAQABQAEgAMABAADAANABAADAALAA0ACwAGAA0ACwAJAAYAAgG3ALYAtwBtALYAtwBuAG0AbgAmAG0AbgAnACYAJwAfACYAJwAhAB8AIQAXAB8AIQAUABcAFAAWABcAFAAQABYAEAAVABYAEAANABUADQARABUADQAHABEABwAPABEABwAFAA8ABQADAA8ABQABAAMAAQG2ALUAtgBsALUAtgBtAGwAbQAlAGwAbQAmACUAJgAgACUAJgAfACAAHwAeACAAHwAXAB4AFwAdAB4AFwAWAB0AFgAcAB0AFgAVABwAFQAbABwAFQARABsAEQAaABsAEQAPABoADwATABoADwAIABMABAEkAQUBBwEGAQ4BBgEFAQ4BBAEDASQBAwEjASQBAwECASMBAgEiASMBAgEBASIBBQEkAQ4BJAElAQ4BJAFLASUBRAFFASIBRQEjASIBRQFIASMBSAEkASMBSAFKASQBSgFLASQBVwFWAVkBWgFYAVsBSgFSAUsBTwFUAU0BVAFTAU0BVAFYAVMBWAFWAVMBWAFaAVYBWgFZAVYBVQFRAVcBUQFWAVcBUQFQAVYBUAFTAVYBUAFJAVMBSQFNAVMBSQFEAU0BTwFNAUQBRAFJAUUBSQFIAUUBSQFQAUgBUAFKAUgBUAFRAUoBUQFSAUoBUQFVAVIBPwFPAUQBPwFAAU8BQAFUAU8BQAFDAVQBWAFOAVsBTgFYAUwBWAFHAUwBWAFUAUcBVAFGAUcBVAFDAUYB" },
    elevatorLI: { n: 934, m: 469,
      pos: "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Rv9e/2YFSP9b/1kFSv9u/1cFTv9u/0wFT/9u/0wFT/9t/0wFT/9s/0wFUP9Z/0QFUf9Z/0QFUf9Z/0UFUv9a/0UFUv9b/0UFVf9u/zcFVv9t/zcFV/9t/zgFV/9s/zgFV/9X/zEFWP9Y/zEFWf9Y/zEFWf9Z/zEFWf9Z/zEFaf9t/wAFav9t/wAFav9U//wEa/9s/wAFa/9s/wAFa/9V//wEbP9V//wEbP9W//wEbP9W//wEbf9u//UEfv9v/8cEf/9T/8MEf/9u/8cEf/9u/8gEf/9T/8QEf/9t/8gEgP9T/8QEgf9U/8QEgf9U/8QEiP9S/6gEif9S/6kEiv9S/6kEiv9T/6kEi/9U/6kEkf9x/5IEkv9x/5IEk/9w/5IEk/9v/5IEmf9R/3sEoP9T/ysEoP9T/yoEoP9T/yoEoP9U/ykEoP96/ysEoP9V/ykEoP94/ykEoP96/ysEoP95/ykEoP95/yoEof9S/ysEof9T/ysEof9T/yoEov9U/yoEov9U/yoEov9S/ywEov9S/ysEov9T/yoEo/9T/yoEo/9U/yoEpf95/y0Epf95/ywEpv94/ywEpv93/ysEpv94/ysEpv95/y0Epv95/y0Epv9S/y4Ep/94/ywEp/93/ywEp/94/ywEp/9S/y0Ep/94/zYEp/9S/zYEp/9S/y4Ep/9S/y0EqP9T/ywEqP9S/y4EqP9U/ywEqP9S/y0EqP93/ywEqP9T/y0Eqf9U/y0Eqv94/zEEqv94/zAEq/94/zEEq/9R/zIEq/93/y8Eq/93/y8Eq/92/y8Eq/94/zEEq/9R/zMEq/9R/zEEq/93/zAErP93/zAErP92/zAErP9R/zIErP9S/zEErP9S/zEErP9R/zIErP9T/zEErf9S/zEErf9T/zEErf93/zUErf9Q/0IErf9R/zcErv93/zYErv9R/zgErv91/0MErv93/zUErv9Q/0MErv9R/zcErv93/zYErv92/0EErv9Q/z4Erv9Q/z0Erv92/zUEr/9R/zgEr/91/0MEr/92/zUEr/9R/0MEr/91/zQEr/92/zsEr/92/zYEr/92/zwEr/9R/zYEr/91/0MEr/91/0EEr/9Q/z4Er/92/zYEr/9Q/z0Er/90/0MEr/9R/zcEr/9S/0MEr/91/zUEr/9S/zYEr/9S/0MEr/9z/0MEr/92/zsEr/91/0EEsP92/zwEsP9T/zYEsP9S/zcEsP90/0EEsP9R/z4EsP9S/zcEsP9R/z0EsP90/0EEsP91/zsEsP91/zwEsP9R/z4EsP91/zsEsP9S/z0EsP91/zwEsP9S/zsEsP90/zsEsf9S/z4Esf90/zwEsf9S/z0E",
      idx: "uwDAALQAwADEALQAwADDAMQAAQBPAAIATwBDAAIATwBgAEMAYABiAEMAYAB8AGIAfACAAGIAfACTAIAAkwCZAIAAkwCiAJkAogCmAJkAogCuAKYArgC0AKYArgC3ALQAtwC7ALQAMgEnASwBJwEjASwBJwEeASMBHgEbASMBHgESARsBEgEVARsBEgERARUBvwFcAb4BXAFYAb4BXAFQAVgBUAFTAVgBUAFFAVMBRQFJAVMBRQE7AUkBOwFAAUkBOwEyAUABMgE3AUABMgEsATcB7wDwAOEA8ADiAOEA+gAaAekAGgG8AOkArQBBAUoBQQGtADgBrQAvATgBrQCyAC8BsgAuAS8BsgC8AC4BvAAkAS4BvAAaASQBrQBKAakASgGMAKkASgFLAYwASwFzAIwASwFZAXMAWQFQAHMAWQFMAFAAmAB+AWIBoAF+AbABfgGyAbABsgF+AacBfgGiAacBfgGYAKIBYgF+AXIBfgF3AXIBfgGJAXcBiQF+AYsBfgGdAYsBfgGgAZ0BTABaACMAagBaAHIAagBOAFoAIwBaACYAWgAoACYAWgAzACgAMwBaADYAWgBKADYAWgBOAEoAogGYAFkBmABMAFkBmACRAEwAkQBaAEwAkQCLAFoAiwByAFoAVAFuAF0BsAAtAbMALQG+ALMALQEoAb4AKAEfAb4AHwHCAL4AHwEWAcIAFgHXAMIAFgEDAdcAAwHgANcAAwHuAOAAPAGrAEMBqwCjAEMBsACrAC0BqwAzAS0BqwA8ATMBbgBcAF0BVAFMAW4ATAGEAG4ATAFDAYQAQwGHAIQAQwGjAIcAaAFdAV4BnwF/AZEBbQF/AWgBbQF5AX8BkQF/AYwBfwGAAYwBfwF5AYABqAF/AakBfwGhAakBfwGfAaEBaAF/AV0BfwGeAV0BfwGoAZ4BPgBfADwAXwAuADwAXwArAC4AXgFfAJIAXwB9AJIAXwB4AH0AeABfAF4AXwBXAF4AXwA+AFcAKwBfAB4AXwAbAB4AXwBeARsAXgEdABsAXgFdAR0AXQFAAB0AXQFcAEAAmwBkAZoAZAFjAZoAfgCbAJoAfgB3AJsAUwBkAGsAUwA5AGQAmwB3AI0AdwCFAI0AdwBxAIUAcQBrAIUAcQBZAGsAWQBTAGsAZAA5AEQAOQA/AEQAOQA0AD8ANAAsAD8ANAAgACwAIAAnACwAIAAYACcAJwAYABcAGAAOABcAGAADAA4AAwAJAA4AAwAAAAkAAAACAAkAAAABAAIAvgHSAb8B0gHJAb8B0gHUAckB1AHTAckB1AHQAdMB0AHRAdMB0AHHAdEBxwHDAdEBwwG8AdEBwwGcAbwBnAGvAbwBnAGaAa8BmgGVAa8BmgGIAZUBiAGPAZUBiAGGAY8BZAF1AWMBdQFsAWMBdQF7AWwBewFxAWwBewGGAXEBhgGEAXEBhgGIAYQBBQBPAAEADABRAAgAFABWABEA0ADXAOAAyQDGANAAwwDBAMkA0ADGANcAxgDCANcAxgC/AMIAvwC+AMIAvwC6AL4AugCzAL4AugCxALMAsQCwALMAsQCoALAAsACoAKsAqACjAKsAqACgAKMAoACHAKMAoACCAIcAggCEAIcAggBmAIQAHQBAABQAQABWABQAQABcAFYAXABmAFYAXABuAGYAbgCEAGYAyQDBAMYAwQC/AMYAwQC9AL8AvQC6AL8AvQC4ALoAuACxALoAuACvALEArwCoALEArwCkAKgApACgAKgApACVAKAAlQCCAKAAlQB/AIIAfwBmAIIAfwBhAGYAYQBWAGYAYQBRAFYAUQARAFYAUQAMABEAwwDAAMEAwAC9AMEAwAC7AL0AuwC4AL0AuwC3ALgAtwCvALgAtwCuAK8ArgCkAK8ArgCiAKQAogCVAKQAogCTAJUAkwB/AJUAkwB8AH8AfABhAH8AfABgAGEAYABRAGEAYABPAFEATwAIAFEATwAFAAgAEQATABQAFAAbAB0ACAAKAAwACgARAAwABAAIAAUAFAATABsAEwAeABsAEwAVAB4AFQArAB4AFQAlACsAJQAuACsAJQApAC4AKQA8AC4AKQA4ADwAOAA+ADwAOAA9AD4APQBXAD4APQBVAFcAVQBeAFcAVQBdAF4AEQAKABMACgAVABMACgANABUADQAlABUADQAfACUAHwApACUAHwAkACkAJAA4ACkAJAA3ADgANwA9ADgANwA7AD0AOwBVAD0AOwBUAFUAVABdAFUAVABbAF0ACAAEAAoABAANAAoABAAGAA0ABgAfAA0ABgAaAB8AGgAkAB8AGgAiACQAIgA3ACQAIgA1ADcANQA7ADcANQA6ADsAOgBUADsAOgBSAFQAUgBbAFQAUgBYAFsAcQBYAFkAWABTAFkAWABSAFMAUgA5AFMAUgA6ADkAOgA0ADkAOgA1ADQANQAgADQANQAiACAAIgAYACAAIgAaABgAGgADABgAGgAGAAMABgAAAAMABgAEAAAABAABAAAABAAFAAEAdwB1AHEAdQBYAHEAdQB0AFgAdABbAFgAdAB2AFsAdgBdAFsAdgB4AF0AeABeAF0AfgB7AHcAewB1AHcAewB5AHUAeQB0AHUAeQB6AHQAegB2AHQAegB9AHYAfQB4AHYAmgCXAH4AlwB7AH4AlwCWAHsAlgB5AHsAlgCUAHkAlAB6AHkAlACSAHoAkgB9AHoAkgBfAV4BkgCUAF8BlABgAV8BlACWAGABlgBhAWABlgCXAGEBlwBjAWEBlwCaAGMBXwFoAV4BYAFpAV8BYQFqAWABXwFpAWgBaQFtAWgBaQFuAW0BbgF5AW0BbgF9AXkBfQGAAXkBfQGDAYABgwGMAYABgwGSAYwBkgGRAYwBkgGWAZEBlgGfAZEBlgGlAZ8BpQGhAZ8BpQGrAaEBYAFqAWkBagFuAWkBagFvAW4BbwF9AW4BbwGBAX0BgQGDAX0BgQGFAYMBhQGSAYMBhQGXAZIBlwGWAZIBlwGZAZYBmQGlAZYBmQGzAaUBswGrAaUBswG6AasBYQFrAWoBawFvAWoBawFwAW8BcAGBAW8BcAGCAYEBggGFAYEBggGHAYUBhwGXAYUBhwGYAZcBmAGZAZcBmAGbAZkBmwGzAZkBmwG9AbMBvQG6AbMBvQHEAboB0AHEAccBxAHDAccBxAG9AcMBvQGcAcMBvQGbAZwBmwGaAZwBmwGYAZoBmAGIAZoBmAGHAYgBhwGEAYgBhwGCAYQBggFxAYQBggFwAXEBcAFsAXEBcAFrAWwBawFjAWwBawFhAWMB1AHOAdABzgHEAdABzgHIAcQByAG6AcQByAG4AboBuAGrAboBuAGpAasBqQGhAasB0gHMAdQBzAHOAdQBzAHGAc4BxgHIAc4BxgG2AcgBtgG4AcgBtgGoAbgBqAGpAbgBvgG7AdIBuwHMAdIBuwGuAcwBrgHGAcwBrgGkAcYBpAG2AcYBpAGeAbYBngGoAbYBDQEVAREBBgEUAQ0B/AATAQYBKQEgAR8BIAEWAR8BIAEXARYBFwEDARYBFwEQAQMBEAHuAAMBEAH8AO4ADQEUARUBFAEbARUBFAEZARsBGQEjARsBGQEiASMBIgEsASMBIgErASwBKwE3ASwBKwE2ATcBNgFAATcBNgE/AUABPwFJAUABPwFIAUkBSAFTAUkBSAFSAVMBUgFYAVMBUgFXAVgBBgETARQBEwEZARQBEwEYARkBGAEiARkBGAEhASIBIQErASIBIQEqASsBKgE2ASsBKgE1ATYBNQE/ATYBNQE+AT8BPgFIAT8BPgFHAUgBRwFSAUgBRwFRAVIBUQFXAVIBUQFWAVcB/AAQARMBEAEYARMBEAEXARgBFwEhARgBFwEgASEBIAEqASEBIAEpASoBKQE1ASoBKQE0ATUBNAE+ATUBNAE9AT4BPQFHAT4BPQFGAUcBRgFRAUcBRgFPAVEBTwFWAVEBTwFVAVYBXQFVAVQBVQFMAVQBVQFPAUwBTwFDAUwBTwFGAUMBRgE8AUMBRgE9ATwBPQEzATwBPQE0ATMBNAEtATMBNAEpAS0BKQEoAS0BKQEfASgBWAFXAb4BVwG7Ab4BVwFWAbsBVgGuAbsBVgFVAa4BVQGkAa4BVQFdAaQBXQGeAaQBxwC0AMQAzwC1AMcA3AC2AM8A6QC5ANwAxwC1ALQAtQCmALQAtQCnAKYApwCZAKYApwCfAJkAnwCAAJkAnwCBAIAAgQBiAIAAgQBjAGIAYwBDAGIAYwBFAEMAzwC2ALUAtgCnALUAtgCqAKcAqgCfAKcAqgChAJ8AoQCBAJ8AoQCDAIEAgwBjAIEAgwBoAGMAaABFAGMAaABJAEUA3AC5ALYAuQCqALYAuQCsAKoArAChAKoArAClAKEApQCDAKEApQCIAIMAiABoAIMAiABtAGgAbQBJAGgAbQBNAEkATABNAFAATQBzAFAATQBtAHMAbQCMAHMAbQCIAIwAiACpAIwAiAClAKkApQCtAKkApQCsAK0ArACyAK0ArAC5ALIAuQC8ALIAuQDpALwAQwBFAAIARQAHAAIARQBJAAcASQAPAAcASQBNAA8ATQAZAA8ATQBMABkATAAjABkAnACRAJgAngCQAJwAnQCPAJ4AnACQAJEAkACLAJEAkACKAIsAigByAIsAigBwAHIAcABqAHIAcABpAGoAaQBOAGoAaQBLAE4ASwBKAE4ASwBHAEoARwA2AEoARwAyADYAMgAzADYAMgAxADMAngCPAJAAjwCKAJAAjwCJAIoAiQBwAIoAiQBvAHAAbwBpAHAAbwBnAGkAZwBLAGkAZwBIAEsASABHAEsASABCAEcAQgAyAEcAQgAwADIAMAAxADIAMAAtADEAnQCOAI8AjgCJAI8AjgCGAIkAhgBvAIkAhgBsAG8AbABnAG8AbABlAGcAZQBIAGcAZQBGAEgARgBCAEgARgBBAEIAQQAwAEIAQQAvADAALwAtADAALwAqAC0AFwAqACcAKgAsACcAKgAvACwALwA/ACwALwBBAD8AQQBEAD8AQQBGAEQARgBkAEQARgBlAGQAZQBrAGQAZQBsAGsAbACFAGsAbACGAIUAhgCNAIUAhgCOAI0AjgCbAI0AjgCdAJsADgAQABcAEAAqABcAEAAWACoAFgAtACoAFgAhAC0AIQAxAC0AIQAoADEAKAAzADEACQALAA4ACwAQAA4ACwASABAAEgAWABAAEgAcABYAHAAhABYAHAAmACEAJgAoACEAAgAHAAkABwALAAkABwAPAAsADwASAAsADwAZABIAGQAcABIAGQAjABwAIwAmABwAmwBmAWQBmwCdAGYBnQBnAWYBnQCeAGcBngBlAWcBngCcAGUBnABiAWUBnACYAGIBrAGnAaIBtAG1AawBuQHBAbQBrAG1AacBtQGyAacBtQHCAbIBwgGwAbIBwgHAAbABwAGgAbABwAGmAaABpgGdAaABpgGjAZ0BowGLAZ0BowGQAYsBkAGJAYsBkAGKAYkBtAHBAbUBwQHCAbUBwQHLAcIBywHAAcIBywHKAcABygGmAcABygGxAaYBsQGjAaYBsQGqAaMBqgGQAaMBqgGTAZABkwGKAZABkwGNAYoBuQHFAcEBxQHLAcEBxQHPAcsBzwHKAcsBzwHNAcoBzQGxAcoBzQG3AbEBtwGqAbEBtwGtAaoBrQGTAaoBrQGUAZMBlAGNAZMBlAGOAY0BhgGOAY8BjgGVAY8BjgGUAZUBlAGvAZUBlAGtAa8BrQG8Aa8BrQG3AbwBtwHRAbwBtwHNAdEBzQHTAdEBzQHPAdMBzwHJAdMBzwHFAckBxQG/AckBxQG5Ab8BewF8AYYBfAGOAYYBfAF6AY4BegGNAY4BegF4AY0BeAGKAY0BeAF3AYoBdwGJAYoBdQF2AXsBdgF8AXsBdgF0AXwBdAF6AXwBdAFzAXoBcwF4AXoBcwFyAXgBcgF3AXgBZAFmAXUBZgF2AXUBZgFnAXYBZwF0AXYBZwFlAXQBZQFzAXQBZQFiAXMBYgFyAXMBtAFbAbkBBwEcAQUBBQEaAfoABwEOARwBEgEdAQ4BBQEcARoBHAEkARoBHAElASQBJQEuASQBJQEwAS4BLgEwAS8BMAE4AS8BMAE5ATgBOQFBATgBOQFCAUEBQgFKAUEBQgFNAUoBSgFNAUsBTQFZAUsBTQFaAVkBWgGiAVkBWgGsAaIBDgEdARwBHQElARwBHQEmASUBJgEwASUBJgExATABMQE5ATABMQE6ATkBOgFCATkBOgFEAUIBRAFNAUIBRAFOAU0BTgFaAU0BTgFbAVoBWwGsAVoBWwG0AawBEgEeAR0BHgEmAR0BHgEnASYBJwExASYBJwEyATEBMgE6ATEBMgE7AToBOwFEAToBOwFFAUQBRQFOAUQBRQFQAU4BUAFbAU4BUAFcAVsBXAG5AVsBXAG/AbkB7QDyAO8A+ADuAPwAEQELAQ0BCwEJAQ0BCwH/AAkB/wD+AAkB/wDvAP4ABgEBAfwAAQH4APwAAQH5APgA+QDyAPgA+QDvAPIA7gD4AOwA+ADqAOwA+ADyAOoA8gDrAOoA8gDtAOsADQEJAQYBCQEBAQYBCQH+AAEB/gD5AAEB/gDvAPkA7wD9APAA7wD/AP0A/wAIAf0A/wALAQgBEgEPAREBDwELAREBDwEKAQsBCgEIAQsB3gDtAN8A7QDhAN8A7QDvAOEA7QDeAOsA3gDqAOsA3gDgAOoA4ADsAOoA4ADuAOwAAAEMAQIBBQECAQcBAgEOAQcBAgEMAQ4BDAESAQ4BDAEPARIB+gD3AAUB9wACAQUB9wD2AAIB9gAAAQIB9gD0AAAB9ADzAAABDwEMAQoBDAEEAQoBDAEAAQQBAAH1AAQBAAHzAPUA8AD1APEA9QDzAPEACgEEAQgBBAH7AAgBBAH1APsA9QDwAPsACAH7AP0A+wDwAP0A0ADTAMkA0wDMAMkA0wDZAMwA2QDVAMwA2QDhANUAyQDMAMMAzADKAMMAzADVAMoA1QDSAMoA1QDhANIA4ADeANAA3gDTANAA3gDfANMA3wDZANMA3wDhANkA6QDoAPoA6AD3APoA6ADnAPcA5wD2APcA5wDmAPYA5gD0APYA5gDlAPQA5QDzAPQA5QDkAPMA5ADxAPMA5ADjAPEA4wDwAPEA4wDiAPAA4gDSAOEA4gDUANIA1ADKANIA1ADLAMoAywDFAMoAxQDDAMoAxQDEAMMA4wDdAOIA2wDpANwA6QDbAOgA2wDnAOgA2wDaAOcAxADFAMcAxQDIAMcAxQDLAMgAywDNAMgAywDUAM0A1ADWAM0A1ADiANYAzwDOANwAzgDbANwAzgDRANsA0QDaANsA0QDYANoA2ADdANoA2ADiAN0A5wDaAOYA2gDlAOYA2gDdAOUA3QDkAOUA3QDjAOQAxwDIAM8AyADOAM8AyADNAM4AzQDRAM4AzQDWANEA1gDYANEA1gDiANgA" },
    elevatorRI: { n: 934, m: 469,
      pos: "TwBS/z0ETwB0/zwETwBS/z4EUABS/zsEUAB0/zsEUAB1/zwEUABS/z0EUAB1/zsEUABR/z4EUAB1/zwEUAB1/zsEUAB0/0EEUABR/z0EUABS/zcEUABR/z4EUAB0/0EEUABS/zcEUABT/zYEUQB2/zwEUQB1/0EEUQB2/zsEUQBS/0MEUQBz/0MEUQBS/zYEUQB0/0MEUQBS/0MEUQB1/zUEUQBR/zcEUQB0/0MEUQBQ/z0EUQB2/zYEUQBQ/z4EUQB1/0EEUQB1/0MEUQBR/zYEUQB2/zwEUQB2/zYEUQB2/zsEUQB1/zQEUQBR/0MEUQB2/zUEUQB1/0MEUgBR/zgEUgB1/0MEUgB2/zUEUgBQ/z0EUgBQ/z4EUgB2/0EEUgB3/zYEUgBR/zcEUgBQ/0MEUgB3/zUEUgB1/0MEUgBR/zgEUgB3/zYEUwBR/zcEUwBQ/0IEUwB3/zUEUwBT/zEEUwBS/zEEVABT/zEEVABR/zIEVABS/zEEVABS/zEEVABR/zIEVAB2/zAEVAB3/zAEVQB3/zAEVQBR/zEEVQBR/zMEVQB4/zEEVQB2/y8EVQB3/y8EVQB3/y8EVQBR/zIEVQB4/zEEVgB4/zAEVgB4/zEEVwBU/y0EWABT/y0EWAB3/ywEWABS/y0EWABU/ywEWABS/y4EWABT/ywEWQBS/y0EWQBS/y4EWQBS/zYEWQB4/zYEWQBS/y0EWQB4/ywEWQB3/ywEWQB4/ywEWgBS/y4EWgB5/y0EWgB5/y0EWgB4/ysEWgB3/ysEWgB4/ywEWwB5/ywEWwB5/y0EXQBU/yoEXQBT/yoEXgBT/yoEXgBS/ysEXgBS/ywEXgBU/yoEXwBU/yoEXwBT/yoEXwBT/ysEXwBS/ysEYAB5/yoEYAB5/ykEYAB6/ysEYABV/ykEYAB4/ykEYAB6/ysEYABU/ykEYABT/yoEYABT/yoEYABT/ysEZwBR/3sEbQBv/5IEbQBw/5IEbgBx/5IEbwBx/5IEdQBU/6kEdgBT/6kEdgBS/6kEdwBS/6kEeABS/6gEfwBU/8QEfwBU/8QEgABT/8QEgQBt/8gEgQBT/8QEgQBu/8gEgQBu/8cEgQBT/8MEggBv/8cEkwBu//UElABW//wElABW//wElABV//wElQBV//wElQBs/wAFlQBs/wAFlgBU//wElgBt/wAFlwBt/wAFpwBZ/zEFpwBZ/zEFpwBY/zEFqABY/zEFqQBX/zEFqQBs/zgFqQBt/zgFqgBt/zcFqwBu/zcFrgBb/0UFrgBa/0UFrwBZ/0UFrwBZ/0QFsABZ/0QFsQBs/0wFsQBt/0wFsQBu/0wFsgBu/0wFtgBu/1cFuABb/1kFugBe/2YFugBd/2YFuwBd/2YFuwBc/2YFvABc/2YFwgBu/30FwgBv/3wFwwBw/3wFxABw/3wFxQBi/4UFxQBh/4UFxgBh/4UFxgBg/4UFxwBg/4QFyQBv/48FyQBw/44FyQBx/44FygBk/5MFygBx/44FygBk/5MFywBj/5MFywBj/5IFzABj/5IFzgBn/54FzgBm/54FzwBm/54F0ABo/6IF0ABx/6IF0ABl/54F0ABx/6IF0ABy/6IF0ABo/6IF0ABx/6IF0ABo/6IF0ABx/6IF0ABo/6IF0ABx/6MF0ABn/6IF0ABy/6EF0ABy/6EF0ABx/6MF0ABl/54F0ABy/6IF0QBn/6IF0QBy/6IF0QBo/6MF0QBo/6MF0QBx/6MF0QBn/6IF0QBx/6MF0QBz/6EF0QBo/6MF0QBn/6IF0QBx/6MF0QBy/6IF0QBy/6IF0QBy/6IF0QBy/6IF0QBn/6MF0gBx/6MF0gBo/6MF0gBx/6MF0gBm/6IF0gBn/6IF0gBn/6MF0gBn/6IF0gBn/6MFpAK0/08FpQK0/08FpQK0/08FpQK0/1AFpQK0/1AFpQKz/1AFpQKz/1AFpQKq/1EFpQKy/1EFpQKo/08FpQKo/1AFpQKp/1AFpQKz/1AFpQK0/08FpQK0/1AFpQK0/08FpgKp/1AFpgKz/1AFpgKm/0cFpgKz/1AFpgKq/1AFpgKp/1AFpgKy/1AFpgKq/1AFpgKo/08FpgKz/1AFpgK0/08FpgK0/08FpgKz/1AFpgKp/1AFpgKy/1AFpgKq/1AFpgKp/08FpwKz/08FpwKz/08FpwKn/0cFpwKy/08FpwKq/08FpwKy/08FpwKl/zoFpwKo/0cFpwKo/0cFqAKl/zoFqAKj/ysFqAKm/zoFqAK0/yIFqQKn/zoFqQKk/ysFqQK0/yIFqgKk/ysFqgKl/ysFqgK0/yIFqgKz/yIFqwKy/yIFqwKi/wwFqwK1//8ErAKi/wwFrAKh/wEFrAKj/wwFrQKj/wwFrQK1/+0ErgK1/+4ErgKh/+YErwK1/+4ErwK2/9sErwKh/+YErwK0/+4ErwKz/+4ErwK2/9sEsAKi/+cEsAKg/9UEsAKi/+cEsAK2/9sEsQKh/9UEsQK1/9sEsQLM/8EDsQLN/8EDsQLN/8IDsQKo/8EDsQLL/8EDsQK0/9sEsQLN/8MDsQKn/8EDsQKn/8EDsQKh/9UEsQKm/8IDsQKi/9UEsQKm/8MDtALN/8IDtALN/8MDtALN/8EDtALM/8EDtALM/8ADtAK6/58EtQLO/8MDtQLO/8IDtQLN/8EDtQK6/58EtQKh/5sEtQLM/8EDtQLM/8ADtQKh/5UEtQK5/58EtgKh/5sEtgK4/58EtgK4/58EtgKi/5sEtgKp/8ADtgKn/8IDtgKj/5sEtgKo/8EDtgKn/8IDtgKn/8EDtwKn/8MDtwKp/8EDtwKn/8IDtwKo/8EDtwKn/8EDuQK//2EEuQLO/8MDugKp/8EDugLO/8MDugLO/8IDugKi/14EugK//2EEugLN/8IDugLM/8EDugLO/8QDuwLO/8MDuwK+/2EEuwLO/8IDuwKj/14EuwLN/8IDuwLM/8IDuwK9/2EEuwK9/2EEvAKk/14EvAKk/14EvAKn/8oDvAKn/8QDvAKo/8MDvAKj/0MEvQKo/8MDvQLN/8sDvQKp/8IDvQKp/8IDvQKo/8UDvQKk/0MEvQKo/8QDvgKo/8MDvgKq/8MDvgKp/8MDvgKl/0MEvgLE/ysEvgKl/0MEvwLO/8YDvwLE/ywEvwLF/yEEvwLO/8UDvwLO/8cDwALD/ywEwALO/8UDwALO/8YDwALN/8UDwALD/ywEwALM/8QDwALC/ysEwALO/8YDwQLN/8UDwQKm/xAEwQLM/8UDwQKo/8gDwQKo/8cDwgKo/8gDwgKp/8cDwgKp/8YDwgKq/8YDwgKo/8gDwwKp/8cDwwLO/8oDwwKp/8cDwwKq/8cDwwLO/8sDwwLO/8oDxALO/8sDxALO/8oDxALN/8kDxAKo/8wDxALM/8kDxQLO/8oDxQKp/80DxQLN/8oDxQKp/8wDxQLO/9ADxQLM/8oDxQLO/9EDxQKp/80DxQKp/8wDxQLN/9YDxgKq/8wDxgLO/9ADxgKq/8wDxgKp/80DxgKp/9IDxgKo/9UDxgKp/9MDxgLO/9EDxgKq/80DxgLN/9YDxgKq/80DxgLM/80DxwLO/88DxwKp/9IDxwKp/9MDxwLN/9ADxwKp/9YDxwLN/88DxwLN/9YDxwLM/88DxwKp/9IDxwKp/9YDxwLN/9ADxwKp/9MDxwLM/9ADxwKq/9YDyALM/9YDyAKq/9IDyAKq/9MDyAKr/9IDyAKq/9YDyALL/9YDyAKr/9MD",
      idx: "IgEbAR8BIgETARsBEwEWARsBEwESARYB0wGTAdIBkwGHAdIBkwF0AYcBdAF2AYcBdAFWAXYBVgFaAXYBVgE9AVoBPQFDAVoBPQEwAUMBMAE0AUMBMAEiATQBIgEoATQBIgEfASgBFQB+ABYAfgB6ABYAfgCDAHoAgwCGAHoAgwCNAIYAjQCRAIYAjQCWAJEAlgCbAJEAlgCfAJsAnwCkAJsAnwCqAKQAqgCzAKQAswCvAKQAswC7AK8AuwC4AK8AuwDBALgAwQDFALgAwQDEAMUA9AD1AOYA9QDnAOYAWAA+AXQAoAF8AaMBfAGuAaMBfAGwAa4BRgF8AUsBfAFkAUsBfAFsAWQBbAF8AYgBfAGMAYgBfAGgAYwBPgGKAUYBigF8AUYBigGzAXwBswGwAXwBTQBLAFgASwA5AFgATQBYAF8AWABkAF8AWAB0AGQAIwBYACUAWAA2ACUAWAA5ADYAigE+AX0APgE0AH0APgFYADQAWAAvADQAWAAjAC8AigF9AIYBfQBjAYYBfQCLAGMBiwBKAWMBiwCMAEoBjAAtAUoBjAApAS0BqAApAacApwApAZ4AKQGVAJ4AKQGMAJUA7QAaAdwAGgG8ANwAKQGoACQBqAAaASQBqACyABoBsgC8ABoBWQF3AUQBfwF3AXgBdwFeAXgBdwFZAV4BqAGrAXcBqwG4AXcBqAF3AZoBdwGYAZoBdwF/AZgBRAF3AXgAdwG6AXgAdwG4AboBNwBXADUAVwAtADUAVwAuAC0AbgBXAGkAVwBdAGkAVwBWAF0AVgBXAEoAVwBFAEoAVwA3AEUAeAB5AG4AeQBXAG4AeQA4AFcAOAAuAFcAaAF5AHoBeQCWAXoBeQB4AJYBeAC5AZYBeAC6AbkBKwGTADMBeQBoAYIAaAGKAIIAaAFSAYoAUgGTAIoAUgFPAZMATwEzAZMAkwArAZoAKwGjAJoAKwEmAaMAJgGpAKMAJgEjAakAIwEYAakA6ADTAPYA0wD/APYA0wDAAP8AwAAUAf8AwAC3ABQBtwAYARQBtwCuABgBrgCpABgBOwFyADwBcgBzADwBPAFYATsBPAFJAVgBSQFfAVgBSQFRAV8BUQFlAV8BUQFrAWUBZQFrAX0BawGDAX0BawFyAYMBcgGdAYMBcgGSAZ0BkgGXAZ0BlwGiAZ0BlwGpAaIBqQG2AaIBqQGvAbYBrwG/AbYBvwG+AbYBvwHHAb4BxwHRAb4BxwHMAdEBzAHTAdEB0wHUAdEB0wHSAdQBagBzAHIACwAVABYAFQALAAIACwAAAAIACwABAAAAAQADAAAAAQAEAAMAUABOAEcATgBBAEcATgA8AEEAPAAmAEEAPAA6ACYAOgAaACYAOgARABoAEQAEABoAEQANAAQADQADAAQATgBQAFIAUABlAFIAUABbAGUAWwBqAGUAWwBhAGoAYQBzAGoADQEWARIBJQEcARgBHAEUARgBHAEXARQBFwH/ABQBFwEQAf8AEAH2AP8AEAEFAfYAVAE2ATMBNgErATMBNgEuASsBLgEmASsBLgElASYBJQEjASYBJQEYASMBlgGAAXoBgAFoAXoBgAFwAWgBcAFSAWgBcAFUAVIBVAFPAVIBVAEzAU8BDQEVARYBFQEbARYBFQEZARsBGQEfARsBGQEeAR8BHgEoAR8BHgEnASgBJwE0ASgBJwEyATQBMgFDATQBMgFBAUMBQQFaAUMBQQFXAVoBVwF2AVoBVwF1AXYBdQGHAXYBdQGFAYcBhQHSAYcBhQHNAdIBzQGFAYABhQFwAYABhQF1AXABdQFUAXABdQFXAVQBVwE2AVQBVwFBATYBQQEuATYBQQEyAS4BMgElAS4BMgEnASUBJwEcASUBJwEeARwBHgEXARwBHgEZARcBGQEQARcBGQEVARABFQEFARABFQENAQUBzQGAAckBgAHEAckBgAGWAcQBlgG5AcQByQHQAc0BxAHLAckBuQHCAcQBfQGDAYQBgwGcAYQBgwGdAZwBnQGhAZwBnQGiAaEBogG0AaEBogG2AbQBtgG8AbQBtgG+AbwBvgHPAbwBvgHRAc8B0QHQAc8B0QHUAdAB1AHNAdAB1AHSAc0BZQF9AWEBfQF+AWEBfQGEAX4BZQFhAV8BYQFYAV8BYQFbAVgBWwE7AVgBWwE/ATsByQHLAdABywHPAdABywHIAc8ByAG8Ac8ByAG3AbwBtwG0AbwBtwGyAbQBsgGhAbQBsgGfAaEBnwGcAaEBnwGbAZwBmwGEAZwBmwGCAYQBggF+AYQBggF7AX4BewFhAX4BewFiAWEBYgFbAWEBYgFdAVsBXQE/AVsBXQFAAT8BxAHCAcsBwgHIAcsBwgHBAcgBwQG3AcgBwQGxAbcBsQGyAbcBsQGtAbIBrQGfAbIBrQGeAZ8BngGbAZ8BngGZAZsBmQGCAZsBmQGBAYIBgQF7AYIBgQF5AXsBeQFiAXsBeQFgAWIBYAFdAWIBYAFcAV0BXAFAAV0BXAFCAUABuQG6AcIBugHBAcIBugG4AcEBuAGxAcEBuAGrAbEBqwGtAbEBqwGoAa0BqAGeAa0BqAGaAZ4BmgGZAZ4BmgGYAZkBmAGBAZkBmAF/AYEBfwF5AYEBfwF4AXkBeAFgAXkBeAFeAWABXgFcAWABXgFZAVwBWQFCAVwBWQFEAUIBOwF1AHIAOwE/AXUAPwF2AHUAPwFAAXYAQAF3AHYAQAFCAXcAQgF4AHcAQgFEAXgAdgBrAHUAdwBsAHYAeABtAHcADQARABcAEQA7ABcAEQA6ADsAOgA+ADsAOgA8AD4APABPAD4APABOAE8ATgBUAE8ATgBSAFQAUgBmAFQAUgBlAGYAZQBrAGYAZQBqAGsAagB1AGsAagByAHUAAwANAAYADQAQAAYADQAXABAAAwAGAAAABgACAAAABgAIAAIACAAVAAIACAAZABUAdgBsAGsAbABmAGsAbABnAGYAZwBUAGYAZwBVAFQAVQBPAFQAVQBRAE8AUQA+AE8AUQA/AD4APwA7AD4APwA9ADsAPQAXADsAPQAiABcAIgAQABcAIgAbABAAGwAGABAAGwAMAAYADAAIAAYADAAOAAgADgAZAAgADgAnABkAdwBtAGwAbQBnAGwAbQBoAGcAaABVAGcAaABZAFUAWQBRAFUAWQBTAFEAUwA/AFEAUwBEAD8ARAA9AD8ARABAAD0AQAAiAD0AQAAxACIAMQAbACIAMQAqABsAKgAMABsAKgAdAAwAHQAOAAwAHQAfAA4AHwAnAA4AHwAyACcAeABuAG0AbgBoAG0AbgBpAGgAaQBZAGgAaQBdAFkAXQBTAFkAXQBWAFMAVgBEAFMAVgBKAEQASgBAAEQASgBFAEAARQAxAEAARQA3ADEANwAqADEANwA1ACoANQAdACoANQAtAB0ALQAfAB0ALQAuAB8ALgAyAB8ALgA4ADIA2gDTAOgAzwDGANoAyQDDAM8AxADCAMkA2gDGANMAxgDAANMAxgC/AMAAvwC3AMAAvwC2ALcAtgCuALcAtgCtAK4ArQCpAK4ArQCiAKkAOAB5ADIAeQCBADIAeQCCAIEAggCHAIEAggCKAIcAigCQAIcAigCTAJAAkwCZAJAAkwCaAJkAmgCiAJkAmgCjAKIAowCpAKIAzwDDAMYAwwC/AMYAwwC+AL8AvgC2AL8AvgC1ALYAtQCtALYAtQCsAK0ArACiAK0ArAChAKIAoQCZAKIAoQCYAJkAmACQAJkAmACPAJAAjwCHAJAAjwCFAIcAhQCBAIcAhQCAAIEAgAAyAIEAgAAnADIAyQDCAMMAwgC+AMMAwgC9AL4AvQC1AL4AvQC0ALUAtACsALUAtACrAKwAqwChAKwAqwCgAKEAoACYAKEAoACXAJgAlwCPAJgAlwCOAI8AjgCFAI8AjgCEAIUAhACAAIUAhAB/AIAAfwAnAIAAfwAZACcAxADBAMIAwQC9AMIAwQC7AL0AuwC0AL0AuwCzALQAswCrALQAswCqAKsAqgCgAKsAqgCfAKAAnwCXAKAAnwCWAJcAlgCOAJcAlgCNAI4AjQCEAI4AjQCDAIQAgwB/AIQAgwB+AH8AfgAZAH8AfgAVABkA+gAaAe0ABwEdAfoADwEgAQcBEwEhAQ8B+gAdARoBHQEkARoBHQEqASQBswGKAb0BigGJAb0BigGGAYkBhgFpAYkBhgFjAWkBYwFOAWkBYwFKAU4BSgExAU4BSgEtATEBLQEqATEBLQEpASoBKQEkASoBBwEgAR0BIAEqAR0BIAEsASoBLAExASoBLAE1ATEBNQFOATEBNQFTAU4BUwFpAU4BUwFuAWkBbgGJAWkBbgGNAYkBjQG9AYkBjQHGAb0BDwEhASABIQEsASABIQEvASwBLwE1ASwBLwE3ATUBNwFTATUBNwFVAVMBVQFuAVMBVQFzAW4BcwGNAW4BcwGRAY0BkQHGAY0BkQHOAcYBEwEiASEBIgEvASEBIgEwAS8BMAE3AS8BMAE9ATcBPQFVATcBPQFWAVUBVgFzAVUBVgF0AXMBdAGRAXMBdAGTAZEBkwHOAZEBkwHTAc4BOQFIATgBOgFHATkBPgFFAToBrwGpAacBqQGVAacBqQGXAZUBlwGQAZUBlwGSAZABkgFxAZABkgFyAXEBcgFqAXEBcgFrAWoBawFQAWoBawFRAVABUQFIAVABUQFJAUgBSQE4AUgBSQE8ATgBvwGvAcUBrwGsAcUBrwGnAawBvwHFAccBxQHMAccBxQHKAcwBygHTAcwBygHOAdMBOQFHAUgBRwFQAUgBRwFNAVABTQFqAVABTQFnAWoBZwFxAWoBZwFvAXEBbwGQAXEBbwGOAZABjgGVAZABjgGUAZUBlAGnAZUBlAGmAacBpgGsAacBpgGqAawBqgHFAawBqgHAAcUBwAHKAcUBwAHDAcoBwwHOAcoBwwHGAc4BOgFFAUcBRQFNAUcBRQFMAU0BTAFnAU0BTAFmAWcBZgFvAWcBZgFtAW8BbQGOAW8BbQGLAY4BiwGUAY4BiwGPAZQBjwGmAZQBjwGkAaYBpAGqAaYBpAGlAaoBpQHAAaoBpQG1AcABtQHDAcABtQG7AcMBuwHGAcMBuwG9AcYBPgFGAUUBRgFMAUUBRgFLAUwBSwFmAUwBSwFkAWYBZAFtAWYBZAFsAW0BbAGLAW0BbAGIAYsBiAGPAYsBiAGMAY8BjAGkAY8BjAGgAaQBoAGlAaQBoAGjAaUBowG1AaUBowGuAbUBrgG7AbUBrgGwAbsBsAG9AbsBsAGzAb0BPgFxAHQAPgE6AXEAOgFvAHEAOgE5AW8AOQFwAG8AOQE4AXAAOAFzAHAAOAE8AXMAHAAPABgAKQATACEAEwAcACEAIAApACsAKwA0ACAARwBBAEIAQQAoAEIAQQAmACgAJgAeACgAJgAaAB4AGgAHAB4AGgAEAAcABAAFAAcABAABAAUAAQAPAAUAAQALAA8ACwAYAA8ACwAWABgAUABHAFoARwBIAFoARwBCAEgAUABaAFsAWgBhAFsAWgBgAGEAYABzAGEAYABwAHMAHAATAA8AEwAFAA8AEwAJAAUACQAHAAUACQAKAAcACgAeAAcACgAkAB4AJAAoAB4AJAAsACgALABCACgALABDAEIAQwBIAEIAQwBJAEgASQBaAEgASQBcAFoAXABgAFoAXABiAGAAYgBwAGAAYgBvAHAAKQAgABMAIAAJABMAIAASAAkAEgAKAAkAEgAUAAoAFAAkAAoAFAAwACQAMAAsACQAMAAzACwAMwBDACwAMwBGAEMARgBJAEMARgBMAEkATABcAEkATABeAFwAXgBiAFwAXgBjAGIAYwBvAGIAYwBxAG8ANAAvACAALwASACAALwAjABIAIwAUABIAIwAlABQAJQAwABQAJQA2ADAANgAzADAANgA5ADMAOQBGADMAOQBLAEYASwBMAEYASwBNAEwATQBeAEwATQBfAF4AXwBjAF4AXwBkAGMAZABxAGMAZAB0AHEAyAC4AMUA0AC5AMgA0ADRALkA3AC6ANEA3AC8ALoAvACxALoAvACyALEAsgCoALEAqACmALEAqACnAKYApwCdAKYApwCeAJ0AngCUAJ0AngCVAJQAyAC5ALgAuQCvALgAuQCwAK8AsACkAK8AsAClAKQApQCbAKQApQCcAJsAnACRAJsAnACSAJEAkgCGAJEAkgCIAIYAiAB6AIYAiAB7AHoAegAYABYAegB7ABgAewAcABgAewAhABwA0QC6ALkAugCwALkAugCxALAAsQClALAAsQCmAKUApgCcAKUApgCdAJwAnQCSAJwAnQCUAJIAlACIAJIAlACJAIgAiQB7AIgAiQB8AHsAfAAhAHsAfAApACEAKwB9ADQAlQCMAJQAjACJAJQAjACLAIkAiwB8AIkAiwB9AHwAfQApAHwAfQArACkA2ADmANcAzQDEAMkA1QDJAM8A3gDPANoA6ADpANoA6QDeANoA6QDrAN4AzwDeANUA3gDkANUA3gDrAOQA1wDLANgA5gDkAOoA5ADsAOoA5ADrAOwAyQDVAM0A1QDdAM0A1QDkAN0A5ADmAN0AxADNAMsAzQDYAMsAzQDdANgA3QDmANgA5wDXAOYAxADHAMUAxADLAMcAxwDLAMwAywDOAMwAywDXAM4A1wDZAM4A1wDnANkA5gD4APQA6AD2AOkA9gD3AOkA6QD3AOsA9wDsAOsA9wD4AOwA+ADqAOwA+ADmAOoA2wDnAN8A2wDZAOcA0QDhANwA1ADRANAAxQDHAMgAxwDKAMgAxwDMAMoAzADSAMoAzADOANIAzgDZANIAyADKANAAygDUANAAygDSANQA0gDWANQA0QDUAOEA1ADgAOEA1ADWAOAA1gDiAOAA1gDjAOIA2QDbANIA2wDWANIA2wDfANYA3wDjANYA3wDlAOMA3wDnAOUADQEKAQUBCgECAQUBCgEBAQIBAQH9AAIBAQH0AP0ABQECAfYAAgH3APYAAgH9APcA/QD4APcA/QD0APgAEgEMAQ0BDAEKAQ0BDAEEAQoBBAEBAQoBBAH0AAEB9QDlAOcA3ADhAO0A4QDuAO0A4QDgAO4A4ADvAO4A4ADiAO8A4gDxAO8A4gDjAPEA4wDwAPEA4wDlAPAA5QDzAPAA5QDyAPMA5QD1APIAEwERARIBEQEMARIBEQELAQwBCwEEAQwBCwEDAQQBAwH0AAQBAwH1APQAAAH1AAMBDgETAQ8BCAEPAQcB+gD8AAcB/AAIAQcB/AD7AAgB7QDuAPoA7gD8APoA7gDvAPwA7wD7APwA7wDxAPsA8QDwAPsADwEIAQ4BCAEGAQ4BCAH7AAYB+wD5AAYB+wDwAPkAAwELAQAB9QD5APIA+QDzAPIA+QDwAPMAEwEOAREBDgEJAREBDgEGAQkBBgH+AAkBBgH5AP4A+QD1AP4AEQEJAQsBCQEAAQsBCQH+AAAB/gD1AAAB" },
    rudder: { n: 394, m: 199,
      pos: "4//kAEYG4/8QAVIG4/8xAVsG4/+9ADwG5P9qAWoG5P9sACUG5f/KAYMG5f8wABQG5v8qABMG5//t/wEG6P/q/wAG6P8oADMG6f++//MF6v8OApEG6v9sAGQG6/+3AJAG7P8KAbgG7P9+/98F7f9lAd4G7f8lAs0G7v9eAqMG7v/KAQIH7/+w/y0G8P/n/18G8P+GAqwG8P8jAI4G8f9nALkG8f+BAtQG8f8lAhQH8v9+/ygG9P+CAh4H9f/SAr0G9v8lAloH9v/YAtwG9//rAsIG9/+BAmkH+P/bAikH+f8AA+EG+f/bAnYH+v9+/3YG+v+u/6AG+v/G/7MG+v/j/8kG+v8MAOUG+v8fAPEG+v9SAA0H+v9hABUH+v+mADQH+v8EAVcH+v9zAXgH+v/KAY0H+v8nAqIH+v8FAy8H+v92ArEH+v+XArcH+/8NA8gG+/8GA30H/P8TA+QG/P8KA8wH/P8ZAzIH/P8cA4EH/f8cA+UG/f8iAzQH/f8mA4MH/v8qA9IH/v8bA8kG/v8gA+YG/v8nAzUH/v8rA4QH/v8uA9MH//8wA9MH//8uA4QH//8pAzUH//8iA+YG//8fA8kG//8vA4QH//8xA9QH//8rAzUH//8jA+YG//8xA9QH//8gA8kG//8wA4QH//8yA9QHAAArAzUHAAAkA+YGAAAgA8kGAAAyA9QHAAAuA10HAAAkA+YGAAAyA9QHAAAkA+YGAAAgA8kGAAAyA9QHAAAuA10HAAAoAw4HAAAyA9QHAAB+/9AFAAAgA8kGAAAkA+UGAAArAzUHAAAtA04HAAAwA4UHAAAyA9QHAAAyA9QHAAAoAw4HAAAuA10HAAAgA8kGAAAyA9QHAAAkA+YGAAAkA+YGAAAyA9QHAAAuA10HAAAyA9QHAAAgA8kGAAAkA+YGAQArAzUHAQAwA4QHAQAyA9QHAQAgA8kGAQAjA+YGAQArAzUHAQAxA9QHAQAvA4QHAQAfA8kGAQAiA+YGAQApAzUHAQAuA4QHAQAwA9MHAgAuA9MHAgArA4QHAgAnAzUHAgAgA+YGAgAbA8kGAgAqA9IHAwAmA4MHAwAiAzQHAwAcA+UGBAAcA4EHBAAZAzIHBAAKA8wHBAATA+QGBQAGA30HBQANA8gGBgCXArcHBgB2ArEHBgAFAy8HBgAnAqIHBgB+/3YGBgCu/6AGBgDG/7MGBgDj/8kGBgAMAOUGBgAfAPEGBgBSAA0HBgBhABUHBgCmADQHBgAEAVcHBgBzAXgHBgDKAY0HBwDbAnYHBwAAA+EGCADbAikHCQCBAmkHCQDrAsIGCgDYAtwGCgAlAloHCwDSAr0GDACCAh4HDgB+/ygGDwAlAhQHDwCBAtQGDwBnALkGEAAjAI4GEACGAqwGEADn/18GEQCw/y0GEgDKAQgHEgBeAqMGEwAlAs0GEwBlAd4GFAB+/98FFAAKAbgGFQC3AJAGFgBsAGQGFwAOApEGFwC+//MFFwDKAcQGGAAoADMGGADq/wAGGQDt/wEGGgAqABMGGwAwABQGGwDKAYMGHABsACUGHABqAWoGHQC9ADwGHQAxAVsGHQAQAVIGHQDkAEYG",
      idx: "HQCTACcAYAC0ABEAtAAdABEAtACoAB0AqACTAB0ANQAzAJIAMwCeAJIAMwAyAJ4ATwBSAEwAUgBPAFYATwBZAFYATwBcAFkATABGAE8ARgB/AE8ARgBFAH8ARQCAAH8ARQBAAIAAQACFAIAAQAA6AIUAOgCLAIUAOgA2AIsANgCPAIsANgA1AI8ANQCQAI8ANQCSAJAAXABPAF8ATwBmAF8ATwBnAGYAZwBPAGsATwBuAGsATwBwAG4AcABPAHUATwB5AHUATwB/AHkAmwCcADAAnAAxADAAnACdADEAnQAyADEAnQCeADIAkwCUACcAlAAoACcAlACVACgAlQApACgAlQCWACkAlgAqACkAlgCXACoAlwArACoAlwCYACsAmAAsACsAmACZACwAmQAtACwAmQCaAC0AmgAuAC0AmgCbAC4AmwAvAC4AmwAwAC8AqgChAKcAaQBvAGMAYgBqAGEArQCyALEAsgC4ALEAsgDAALgAgwCIAIQAiACOAIQAiACMAI4AjACjAI4AjACgAKMAoACmAKMAoACkAKYApACtAKYAbQB2AHEAgQB+AIAAfgB/AIAAfgB6AH8AegB5AH8AegB0AHkAdAB1AHkAdABlAHUAZQBwAHUAZQBuAHAAiwCGAIUAggCBAIYAgQCFAIYAgQCAAIUAbgBlAGsAZQBnAGsAZQBmAGcAagBsAHEAbABtAHEAbABoAG0AdwBzAHgAbwBzAGMAcwByAGMAcwB3AHIAeAB9AHcAfQB8AHcAfQCCAHwArQCkAKoApAChAKoApACgAKEAoACRAKEAoACMAJEAjACKAJEAjACIAIoAiACHAIoAiACDAIcAagBiAGwAYgBoAGwAYgBjAGgAYwBtAGgAYwByAG0AcgB2AG0AcgB3AHYAdwB7AHYAdwB8AHsArQCqALIAqgCpALIAqgCnAKkApwCiAKkApwChAKIAoQCfAKIAoQCRAJ8AkQCNAJ8AkQCKAI0AigCJAI0AigCHAIkAsAClAJ4ApQCSAJ4ApQCQAJIAggB9AIEAfQB+AIEAfQB4AH4AeAB6AH4AeABzAHoAcwB0AHoAcwBvAHQAbwBlAHQAbwBpAGUAaQBkAGUAaQBjAGQAewB8AIQAfACDAIQAfACCAIMAggCHAIMAggCGAIcAhgCJAIcAhgCLAIkAiwCNAIkAiwCPAI0AjwCfAI0AjwCQAJ8AkACiAJ8AkAClAKIApQCpAKIApQCwAKkAsACyAKkAsAC6ALIAugDAALIAqwCbAJoAugDCAMAAwQC7AL8AuwC+AL8AuwC9AL4AuwDBALcAwQC2ALcAwQDDALYAtQC2AMUAtgDGAMUAtgDDAMYAsACzALoAswDCALoAswC1AMIAtQDEAMIAtQDFAMQAmgCZAKsAmQCsAKsAmQCYAKwAlACuAJUArgCWAJUArgCsAJYArACXAJYArACYAJcAuQCvALQArwCoALQAvACuALkArgCvALkArgCUAK8AlACoAK8AlACTAKgAngCdALAAnQCzALAAnQCcALMAnAC1ALMAnACbALUAmwC2ALUAmwCrALYAqwC3ALYAqwCsALcArAC7ALcArACuALsArgC9ALsArgC8AL0AvAC5AGAAuQC0AGAAxgBgAMUAYADEAMUAYADCAMQAwgBgAMAAYAC4AMAAYACxALgAsQBgAK0AYACmAK0AYACjAKYAvABgAL0AYAC+AL0AYAC/AL4AowBgAI4AYACEAI4AYAB7AIQAvwBgAMEAYADDAMEAYADGAMMAagBxAGEAcQBgAGEAcQB2AGAAdgB7AGAAIwAzADUAVwBRAGUAZQBdAFcAVQBaAFsAWgBVAFgAVQBUAFgAVQBQAFQAVABQAE4AUABJAE4AUABKAEkASgBCAEkASgBBAEIAQgBBAD0AQQA5AD0AQQA3ADkANwAlADkANwAiACUAIgAhACUAIgAfACEAEwAUAA0AFQANAAYAOgBAADwAQAA/ADwAQABFAD8ARQBEAD8ARQBGAEQARgBHAEQARgBMAEcATABLAEcATABSAEsAUgBRAEsAUgBWAFEAVgBlAFEAVgBZAGUANQA2ACMANgAmACMANgA6ACYAOgA4ACYAOgA8ADgAZgBlAF8AZQBcAF8AZQBZAFwAJAAhAB4AIQAbAB4AIQAfABsAHwAYABsAYgBeAGMAJAA0ACEANAAlACEANAA7ACUAOwA5ACUAOwA+ADkAPgA9ADkAPgBDAD0AQwBCAD0AQwBIAEIASABJAEIASABNAEkATQBOAEkATQBTAE4AUwBUAE4AUwBjAFQAYwBYAFQAYwBeAFgAXgBaAFgAXgBiAFoAYgBbAFoAYgBhAFsADQAVABMAFQAcABMAFQAyABwAMwAgADIAIAAcADIAIAAeABwAHgATABwAHgAbABMAGwAUABMAGwAYABQAMwAjACAAIwAeACAAIwAmAB4AJgAkAB4AJgA4ACQAOAA0ACQAOAA8ADQAPAA7ADQAPAA/ADsAPwA+ADsAPwBEAD4ARABDAD4ARABHAEMARwBIAEMARwBLAEgASwBNAEgASwBRAE0AUQBTAE0AUQBXAFMAVwBjAFMAVwBdAGMAXQBkAGMAXQBlAGQABgASABUAEAASAAIAEgAEAAIAEgAGAAQADwAQAAAAEAABAAAAEAACAAEADgADAAUABQAHAA4ABwALAA4ABwAIAAsAFwAJAAoAEQAWAAwAFgAKAAwAGQAaAAsAGgAOAAsAGgAPAA4ADwADAA4ADwAAAAMAFwApACoACgAWABcAFgApABcAFgAoACkACAAJAAsACQAZAAsACQAXABkAFwArABkAFwAqACsAFQASADIAEgAxADIAEgAQADEAEAAwADEAEAAPADAAKAAWACcAFgAdACcAFgARAB0AMAAPAC8ADwAuAC8ADwAaAC4AGgAtAC4AGgAZAC0AGQAsAC0AGQArACwADABgABEAFABgAA0AFAAYAGAANwBgACIAYAAfACIAYAAYAB8ADQBgAAYAYAAEAAYAYAACAAQACABgAAkAYAAKAAkAYAAMAAoAUABgAEoAYABBAEoAYAA3AEEAAgBgAAEAYAAAAAEAYAADAAAAAwBgAAUAYAAHAAUAYAAIAAcAYQBgAFsAYABVAFsAYABQAFUA" },
  },
  hinges: {
    elevatorRO: { p: [0.5334, -0.0026, 0.5283], a: [0.9606, 0.1693, 0.2204] },
    elevatorLO: { p: [-0.5338, -0.0025, 0.5284], a: [0.9604, -0.1690, -0.2215] },
    elevatorLI: { p: [-0.2014, -0.0559, 0.5104], a: [0.9662, -0.1389, 0.2171] },
    elevatorRI: { p: [0.1990, -0.0561, 0.5109], a: [0.9674, 0.1389, -0.2118] },
    rudder: { p: [-0.0000, 0.2247, 0.8323], a: [-0.0000, 0.9523, 0.3051] },
  },
};


﻿    /* ================================================================== *
     * 3. Geometry: a simplified airframe generated in code.
     *
     *    The shape follows the finished model: a boat hull as the lifting body,
     *    one big swept sail on the centreline, a low delta wing with a hinged
     *    elevator on each side, and a vertical rudder at the stern. Nothing is
     *    imported - every surface is lofted from a handful of sections, so the
     *    whole airframe is about 2k triangles and the hinges are exact.
     * ================================================================== */
    function decodeB64(str) {
      const bin = (typeof atob === 'function') ? atob(str) : '';
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    function makeMesh(vertCount, triCount) {
      return {
        pos: new Float32Array(vertCount * 3),
        nrm: new Float32Array(vertCount * 3),
        col: new Float32Array(vertCount * 3),
        gls: new Float32Array(vertCount),
        idx: new Uint16Array(triCount * 3),
        verts: vertCount,
        tris: triCount,
      };
    }

    function computeNormals(mesh) {
      const p = mesh.pos, ix = mesh.idx, n = mesh.nrm;
      n.fill(0);
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
        const ax = p[a], ay = p[a + 1], az = p[a + 2];
        const ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az;
        const vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        n[a] += nx; n[a + 1] += ny; n[a + 2] += nz;
        n[b] += nx; n[b + 1] += ny; n[b + 2] += nz;
        n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
      }
      for (let i = 0; i < n.length; i += 3) {
        const l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1;
        n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
      }
    }

    function paintMesh(mesh, base, gloss) {
      const col = mesh.col, gls = mesh.gls;
      for (let i = 0; i < mesh.verts; i++) {
        col[i * 3] = base[0];
        col[i * 3 + 1] = base[1];
        col[i * 3 + 2] = base[2];
        gls[i] = gloss;
      }
    }

    /** Loft a stack of rings (each an array of points) into a closed surface. */
    function loftRings(rings) {
      const cols = rings[0].length;
      const rows = rings.length;
      const mesh = makeMesh(rows * cols, (rows - 1) * cols * 2);
      let v = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p = rings[r][c];
          mesh.pos[v * 3] = p.x; mesh.pos[v * 3 + 1] = p.y; mesh.pos[v * 3 + 2] = p.z;
          v++;
        }
      }
      let t = 0;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols; c++) {
          const c2 = (c + 1) % cols;
          const a = r * cols + c, b = r * cols + c2;
          const d = a + cols, e = b + cols;
          mesh.idx[t++] = a; mesh.idx[t++] = d; mesh.idx[t++] = e;
          mesh.idx[t++] = a; mesh.idx[t++] = e; mesh.idx[t++] = b;
        }
      }
      return mesh;
    }

    /** Build a quad grid from a (rows x cols) list of points. */
    function buildPatch(rows, cols, pointAt) {
      const mesh = makeMesh(rows * cols, (rows - 1) * (cols - 1) * 2);
      let v = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p = pointAt(r / (rows - 1), c / (cols - 1));
          mesh.pos[v * 3] = p.x; mesh.pos[v * 3 + 1] = p.y; mesh.pos[v * 3 + 2] = p.z;
          v++;
        }
      }
      let t = 0;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c, b = a + 1;
          const d = a + cols, e = b + cols;
          mesh.idx[t++] = a; mesh.idx[t++] = b; mesh.idx[t++] = e;
          mesh.idx[t++] = a; mesh.idx[t++] = e; mesh.idx[t++] = d;
        }
      }
      return mesh;
    }

    /* ---- hull: a boat-shaped lifting body, bow at -z, stern at +z --------- */
    const HULL = { len: 2.02, beam: 0.46, keelY: -0.266, deckY: 0.22 };

    function hullSection(t) {
      // t: 0 at the bow, 1 at the stern
      const z = -HULL.len / 2 + t * HULL.len;
      const p = clamp(t, 0, 1);
      // plan form: fine bow, greatest beam just aft of midships
      const w = HULL.beam / 2 * Math.pow(Math.sin(Math.PI * Math.pow(p, 0.78)), 0.85);
      // sheer line: deck sweeps up at the bow, drops a little at the stern
      const deckY = HULL.deckY - 0.10 * Math.pow(1 - p, 1.8) + 0.02 * p;
      // keel: deep rocker amidships, rising to both ends
      const keelY = HULL.keelY * Math.pow(Math.sin(Math.PI * Math.pow(clamp(p * 0.94 + 0.03, 0, 1), 0.9)), 0.75) + 0.02;
      return { z: z, w: Math.max(w, 0.006), deckY: deckY, keelY: Math.min(keelY, deckY - 0.02) };
    }

    function buildHull() {
      const ROWS = 26, COLS = 20;
      const rings = [];
      for (let r = 0; r < ROWS; r++) {
        const t = r / (ROWS - 1);
        const s = hullSection(t);
        const ring = [];
        for (let c = 0; c < COLS; c++) {
          const a = (c / COLS) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const up = sa > 0;
          // deck is a fairly flat arc, the bottom is a soft vee
          const ey = up ? 0.42 : 1.5;
          const py = Math.pow(Math.abs(sa), 1 / ey) * (up ? 1 : -1);
          const px = Math.pow(Math.abs(ca), 1 / 2.4) * Math.sign(ca);
          const yy = up ? py * s.deckY : py * Math.abs(s.keelY);
          ring.push(v3(px * s.w, yy, s.z));
        }
        rings.push(ring);
      }
      const mesh = loftRings(rings);
      computeNormals(mesh);
      paintMesh(mesh, PAL.hull, 0.32);
      return mesh;
    }

    /* ---- sail: a swept sheet on the centreline, foot at the deck ---------- */
    const SAIL = { footY: 0.16, headY: 1.775, leFoot: -0.34, leHead: 0.62, teFoot: 0.56, teHead: 0.615 };

    function buildSail() {
      const mesh = buildPatch(14, 8, function (u, v) {
        const y = lerp(SAIL.footY, SAIL.headY, u);
        const le = lerp(SAIL.leFoot, SAIL.leHead, Math.pow(u, 1.18));
        const te = lerp(SAIL.teFoot, SAIL.teHead, Math.pow(u, 0.65));
        const z = lerp(le, te, v);
        const chord = Math.abs(te - le);
        const camber = 0.055 * chord * Math.sin(Math.PI * Math.pow(v, 0.92)) * clamp(chord / 0.9, 0.1, 1);
        return v3(camber, y, z);
      });
      computeNormals(mesh);
      paintMesh(mesh, PAL.sail, 0.14);
      return mesh;
    }

    /* ---- wing: a low delta plate with a hinged elevator at its trailing edge */
    const WING = { rootLE: -0.10, rootTE: 0.46, tipLE: 0.30, tipTE: 0.52, span: 0.68, y: -0.06 };

    function buildWing(sign) {
      const mesh = buildPatch(2, 10, function (u, v) {
        const x = u * WING.span * sign;
        const le = lerp(WING.rootLE, WING.tipLE, Math.pow(u, 1.4));
        const te = lerp(WING.rootTE, WING.tipTE, Math.pow(u, 0.9));
        const z = lerp(le, te, v);
        const y = WING.y + 0.05 * Math.pow(u, 1.5);
        return v3(x, y, z);
      });
      computeNormals(mesh);
      paintMesh(mesh, PAL.hull, 0.30);
      return mesh;
    }

    /** One elevator panel: hinged on the wing trailing edge, chord aft. */
    const ELEV = { hingeZ: 0.44, xIn: 0.15, xOut: 0.66, chord: 0.20 };

    function buildElevator(sign) {
      const mesh = buildPatch(2, 7, function (u, v) {
        const x = lerp(ELEV.xIn, ELEV.xOut, u) * sign;
        const y = WING.y + 0.05 * Math.pow(lerp(ELEV.xIn, ELEV.xOut, u) / WING.span, 1.5);
        const chord = ELEV.chord * (1 - 0.18 * u);
        const z = ELEV.hingeZ + v * chord;
        return v3(x, y, z);
      });
      computeNormals(mesh);
      paintMesh(mesh, PAL.surface, 0.28);
      return mesh;
    }

    /* ---- rudder: vertical fin at the stern, hinged on a vertical line ----- */
    const RUDDER = { hingeZ: 0.70, chord: 0.30, yBottom: -0.20, yTop: 0.48 };

    function buildRudder() {
      const mesh = buildPatch(6, 3, function (u, v) {
        const y = lerp(RUDDER.yBottom, RUDDER.yTop, u);
        const chord = RUDDER.chord * (1 - 0.30 * u * u);
        const z = RUDDER.hingeZ + v * chord;
        // a little thickness so it reads as a fin, not a zero-thickness sheet
        const x = 0.014 * (v - 0.5) * Math.sin(Math.PI * u);
        return v3(x, y, z);
      });
      computeNormals(mesh);
      paintMesh(mesh, PAL.surface, 0.28);
      return mesh;
    }
    /* ---- coaxial counter-rotating propellers on the nose ------------------ */
    // the pair sits on the nose front face: its area centroid is y=+0.049, z=-0.995
    const PROP = { hubY: 0.13, frontZ: -1.02, rearZ: -1.09, radius: 0.26, blades: 2, chord: 0.075 };

    function buildProp(hubZ) {
      const B = PROP.blades;
      const segs = 3;
      const vertsPerBlade = (segs + 1) * 2;
      const tris = B * segs * 2;
      const cone = 8;
      const mesh = makeMesh(B * vertsPerBlade + cone + 1, tris + cone);
      const pos = mesh.pos;
      let v = 0;
      /* the disc lies in the body X-Y plane and turns about +Z */
      for (let b = 0; b < B; b++) {
        const a = (b / B) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const r = 0.03 + t * (PROP.radius - 0.03);
          const pitch = (28 - 16 * t) * DEG;              // washed out toward the tip
          const chord = PROP.chord * (1 - 0.5 * Math.pow(t, 1.7));
          const half = chord * 0.5;
          // chord direction: tangent to the disc, tilted by the blade pitch
          const tx = -sa * Math.cos(pitch);
          const ty = ca * Math.cos(pitch);
          const tz = Math.sin(pitch);
          pos[v * 3] = ca * r + tx * half;
          pos[v * 3 + 1] = PROP.hubY + sa * r + ty * half;
          pos[v * 3 + 2] = hubZ + tz * half;
          v++;
          pos[v * 3] = ca * r - tx * half;
          pos[v * 3 + 1] = PROP.hubY + sa * r - ty * half;
          pos[v * 3 + 2] = hubZ - tz * half;
          v++;
        }
      }
      // spinner: a short cone pointing forward (-Z)
      const base = v;
      pos[v * 3] = 0; pos[v * 3 + 1] = PROP.hubY; pos[v * 3 + 2] = hubZ - 0.075;
      v++;
      for (let i = 0; i < cone; i++) {
        const a = (i / cone) * Math.PI * 2;
        pos[v * 3] = Math.cos(a) * 0.048;
        pos[v * 3 + 1] = PROP.hubY + Math.sin(a) * 0.048;
        pos[v * 3 + 2] = hubZ - 0.005;
        v++;
      }
      let ti = 0;
      const idx = mesh.idx;
      for (let b = 0; b < B; b++) {
        const b0 = b * vertsPerBlade;
        for (let s = 0; s < segs; s++) {
          const p0 = b0 + s * 2, p1 = p0 + 1, p2 = p0 + 2, p3 = p0 + 3;
          idx[ti++] = p0; idx[ti++] = p2; idx[ti++] = p3;
          idx[ti++] = p0; idx[ti++] = p3; idx[ti++] = p1;
        }
      }
      for (let i = 0; i < cone; i++) {
        const p0 = base, p1 = base + 1 + i, p2 = base + 1 + ((i + 1) % cone);
        idx[ti++] = p0; idx[ti++] = p1; idx[ti++] = p2;
      }
      computeNormals(mesh);
      paintMesh(mesh, PAL.prop, 0.42);
      /* the spinner cone gets a bright yellow cap, blades stay dark */
      for (let i = base; i < v; i++) {
        mesh.col[i * 3] = PAL.spinnerYellow[0];
        mesh.col[i * 3 + 1] = PAL.spinnerYellow[1];
        mesh.col[i * 3 + 2] = PAL.spinnerYellow[2];
        mesh.gls[i] = 0.55;
      }
      return mesh;
    }
    /* ---- force arrows: a unit arrow pointing +Y, scaled per force -------- */
    function buildArrow(col) {
      const mesh = makeMesh(13, 16);
      const p = mesh.pos, ix = mesh.idx;
      const shaftR = 0.055, headR = 0.16, shaftTop = 0.66;
      /* shaft: a four-sided prism from y=0 to y=shaftTop */
      const base = [[-shaftR, -shaftR], [shaftR, -shaftR], [shaftR, shaftR], [-shaftR, shaftR]];
      for (let i = 0; i < 4; i++) {
        p[i * 3] = base[i][0]; p[i * 3 + 1] = 0; p[i * 3 + 2] = base[i][1];
        p[(i + 4) * 3] = base[i][0]; p[(i + 4) * 3 + 1] = shaftTop; p[(i + 4) * 3 + 2] = base[i][1];
      }
      /* head: a four-sided pyramid on top */
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        p[(8 + i) * 3] = Math.cos(a) * headR;
        p[(8 + i) * 3 + 1] = shaftTop;
        p[(8 + i) * 3 + 2] = Math.sin(a) * headR;
      }
      p[12 * 3] = 0; p[12 * 3 + 1] = 1.0; p[12 * 3 + 2] = 0;
      let k = 0;
      for (let i = 0; i < 4; i++) {
        const a = i, b = (i + 1) % 4;
        ix[k++] = a; ix[k++] = b; ix[k++] = b + 4;
        ix[k++] = a; ix[k++] = b + 4; ix[k++] = a + 4;
        ix[k++] = a + 4; ix[k++] = b + 4; ix[k++] = 12;
        ix[k++] = 8 + a; ix[k++] = 8 + b; ix[k++] = 12;
      }
      computeNormals(mesh);
      paintMesh(mesh, col, 0.3);
      return mesh;
    }
    /* six shell tints, shared by the packer and the scatter table */
    const SHELL_COLORS = [PAL.shell1, PAL.shell2, PAL.shell3];

    /* ---- centre-of-gravity marker: a checkered octahedron ----------------- */
    function buildCgMark() {
      const r = 0.085;
      const V = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]];
      const F = [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2],
                 [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]];
      const mesh = makeMesh(24, 8);
      const p = mesh.pos, ix = mesh.idx;
      const white = [0.95, 0.95, 0.92], red = [0.87, 0.16, 0.14];
      for (let f = 0; f < F.length; f++) {
        const c = f % 2 === 0 ? red : white;
        for (let k = 0; k < 3; k++) {
          const v = f * 3 + k;
          const src = V[F[f][k]];
          p[v * 3] = src[0]; p[v * 3 + 1] = src[1]; p[v * 3 + 2] = src[2];
          mesh.col[v * 3] = c[0]; mesh.col[v * 3 + 1] = c[1]; mesh.col[v * 3 + 2] = c[2];
          mesh.gls[v] = 0.28;
        }
        ix[f * 3] = f * 3; ix[f * 3 + 1] = f * 3 + 1; ix[f * 3 + 2] = f * 3 + 2;
      }
      computeNormals(mesh);
      return mesh;
    }
    /* ---- vegetation: a trunk plus stacked cones, or a squat bush ------- */
    function buildTree(kind) {
      const seg = 6;
      const trunkTris = seg * 2;
      const coneTris = seg * 2;
      const cones = kind === 'bush' ? 2 : 3;
      const mesh = makeMesh(seg * 2 + cones * (seg + 1), trunkTris + cones * coneTris);
      const p = mesh.pos, ix = mesh.idx;
      let v = 0;
      const trunkH = kind === 'bush' ? 0.18 : 0.34;
      const trunkR = kind === 'bush' ? 0.16 : 0.11;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        p[v * 3] = Math.cos(a) * trunkR; p[v * 3 + 1] = 0; p[v * 3 + 2] = Math.sin(a) * trunkR; v++;
        p[v * 3] = Math.cos(a) * trunkR * 0.75; p[v * 3 + 1] = trunkH; p[v * 3 + 2] = Math.sin(a) * trunkR * 0.75; v++;
      }
      let ti = 0;
      for (let i = 0; i < seg; i++) {
        const a = i * 2, b = ((i + 1) % seg) * 2;
        ix[ti++] = a; ix[ti++] = b; ix[ti++] = b + 1;
        ix[ti++] = a; ix[ti++] = b + 1; ix[ti++] = a + 1;
      }
      /* canopy: cones stacked along +Y, each a fan of triangles */
      for (let c = 0; c < cones; c++) {
        const f = c / cones;
        const baseY = trunkH + f * (1 - trunkH) * 0.62;
        const r = (kind === 'bush' ? 0.85 : 0.62) * (1 - f * 0.42);
        const h = (1 - trunkH) * (kind === 'bush' ? 0.62 : 0.5);
        const ringStart = v;
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * Math.PI * 2 + f * 0.7;
          p[v * 3] = Math.cos(a) * r; p[v * 3 + 1] = baseY; p[v * 3 + 2] = Math.sin(a) * r; v++;
        }
        const apex = v;
        p[v * 3] = 0; p[v * 3 + 1] = baseY + h; p[v * 3 + 2] = 0; v++;
        for (let i = 0; i < seg; i++) {
          ix[ti++] = ringStart + i; ix[ti++] = ringStart + ((i + 1) % seg); ix[ti++] = apex;
        }
      }
      computeNormals(mesh);
      /* paint: brown trunk, green canopy (or blossom for the flowering kind) */
      const leaf = kind === 'blossom' ? PAL.leafBlossom : (kind === 'bush' ? PAL.leafBush : PAL.leafTree);
      for (let i = 0; i < mesh.verts; i++) {
        const c = p[i * 3 + 1] < trunkH ? PAL.bark : leaf;
        mesh.col[i * 3] = c[0]; mesh.col[i * 3 + 1] = c[1]; mesh.col[i * 3 + 2] = c[2];
        mesh.gls[i] = 0.22;
      }
      return mesh;
    }    /* ---- seashells: a ribbed fan that lies on the sand -------------------- */
    function buildShell(col) {
      const seg = 11;
      const mesh = makeMesh(seg + 1, seg);
      const p = mesh.pos, ix = mesh.idx;
      p[0] = 0; p[1] = 0.30; p[2] = 0;
      for (let i = 0; i < seg; i++) {
        const a = -Math.PI * 0.52 + (i / (seg - 1)) * Math.PI * 1.04;
        const r = 1.0;
        /* alternating ribs make it read as a scallop rather than a cone */
        const lift = (i % 2 === 0) ? 0.09 : 0.02;
        p[(i + 1) * 3] = Math.cos(a) * r;
        p[(i + 1) * 3 + 1] = lift;
        p[(i + 1) * 3 + 2] = Math.sin(a) * r * 0.72;
      }
      for (let i = 0; i < seg - 1; i++) {
        ix[i * 3] = 0; ix[i * 3 + 1] = i + 1; ix[i * 3 + 2] = i + 2;
      }
      ix[(seg - 1) * 3] = 0; ix[(seg - 1) * 3 + 1] = seg - 1; ix[(seg - 1) * 3 + 2] = 1;
      computeNormals(mesh);
      paintMesh(mesh, col, 0.42);
      return mesh;
    }
    /* ---- assemble ------------------------------------------------------ */
    let ASM = null;

    /** Unpack one part that tools/pack_geom_simple.py baked into GEOM_DATA. */
    function unpackPart(pack) {
      const q = decodeB64(pack.pos);
      const qi = new Int16Array(q.buffer, q.byteOffset, q.length >> 1);
      const ix = decodeB64(pack.idx);
      const uix = new Uint16Array(ix.buffer, ix.byteOffset, ix.length >> 1);
      const mesh = makeMesh(pack.m, pack.n);
      for (let i = 0; i < pack.m; i++) {
        mesh.pos[i * 3] = qi[i * 3] * 0.5 * 0.001;
        mesh.pos[i * 3 + 1] = qi[i * 3 + 1] * 0.5 * 0.001;
        mesh.pos[i * 3 + 2] = qi[i * 3 + 2] * 0.5 * 0.001;
      }
      mesh.idx.set(uix);
      return mesh;
    }

    function deleteB64(str) { return decodeB64(str); }


    function buildAssembly() {
      const parts = {};
      /* the coaxial pair is always procedural: it is not part of the hull file */
      parts.propF = buildProp(PROP.frontZ);
      parts.propR = buildProp(PROP.rearZ);

      const packed = (typeof GEOM_DATA !== 'undefined' && GEOM_DATA && GEOM_DATA.parts) || null;
      if (packed && Object.keys(packed).length) {
        // the packed retopologised model: one body plus the separated surfaces
        for (const name in packed) {
          const mesh = unpackPart(packed[name]);
          computeNormals(mesh);
          paintMesh(mesh, name === 'body' ? PAL.white : PAL.surface, name === 'body' ? 0.30 : 0.28);
          parts[name] = mesh;
        }
        parts.arrowLift = buildArrow(PAL.forceLift);
        parts.arrowThrust = buildArrow(PAL.forceThrust);
        parts.arrowDrag = buildArrow(PAL.forceDrag);
        parts.arrowSide = buildArrow(PAL.forceSide);
        parts.arrowElev = buildArrow(PAL.forceElev);
        parts.arrowRud = buildArrow(PAL.forceRud);
        parts.treeTree = buildTree('tree');
        parts.treeBush = buildTree('bush');
        parts.treeBlossom = buildTree('blossom');
        parts.cgMark = buildCgMark();
        for (let si = 0; si < SHELL_COLORS.length; si++) parts['shell' + si] = buildShell(SHELL_COLORS[si]);
        const src = GEOM_DATA.hinges || {};
        for (const key in src) {
          const h = src[key];
          HINGE[key] = { point: v3(h.p[0], h.p[1], h.p[2]), axis: vnorm(v3(h.a[0], h.a[1], h.a[2])) };
        }
        return { parts: parts };
      }
      // fallback: the procedural airframe
      const body = buildHull();
      const sail = buildSail();
      const wing = mergeMeshes([buildWing(1), buildWing(-1)]);
      parts.body = mergeMeshes([body, sail, wing]);
      parts.elevatorL = buildElevator(-1);
      parts.elevatorR = buildElevator(1);
      parts.rudder = buildRudder();
      parts.arrowLift = buildArrow(PAL.forceLift);
      parts.arrowThrust = buildArrow(PAL.forceThrust);
      parts.arrowDrag = buildArrow(PAL.forceDrag);
      parts.arrowSide = buildArrow(PAL.forceSide);
      parts.arrowElev = buildArrow(PAL.forceElev);
      parts.arrowRud = buildArrow(PAL.forceRud);
      parts.treeTree = buildTree('tree');
      parts.treeBush = buildTree('bush');
      parts.treeBlossom = buildTree('blossom');
      parts.cgMark = buildCgMark();
      for (let si = 0; si < SHELL_COLORS.length; si++) parts['shell' + si] = buildShell(SHELL_COLORS[si]);
      HINGE.elevatorL = { point: v3(-0.40, WING.y + 0.04, ELEV.hingeZ), axis: v3(1, 0, 0) };
      HINGE.elevatorR = { point: v3(0.40, WING.y + 0.04, ELEV.hingeZ), axis: v3(1, 0, 0) };
      HINGE.rudder = { point: v3(0, 0.14, RUDDER.hingeZ), axis: v3(0, 1, 0) };
      return { parts: parts };
    }

    function mergeMeshes(list) {
      let nv = 0, ni = 0;
      for (let i = 0; i < list.length; i++) { nv += list[i].verts; ni += list[i].tris; }
      const mesh = makeMesh(nv, ni);
      let vo = 0, io = 0;
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        mesh.pos.set(m.pos, vo * 3);
        mesh.nrm.set(m.nrm, vo * 3);
        mesh.col.set(m.col, vo * 3);
        mesh.gls.set(m.gls, vo);
        for (let k = 0; k < m.idx.length; k++) mesh.idx[io + k] = m.idx[k] + vo;
        vo += m.verts; io += m.idx.length;
      }
      return mesh;
    }

    /* Hinges, in body frame: elevators spanwise at the wing trailing edge, the
     * rudder on a vertical line at the stern. */
    const HINGE = {
      elevatorL: { point: v3(-0.40, WING.y + 0.04, ELEV.hingeZ), axis: v3(1, 0, 0) },
      elevatorR: { point: v3(0.40, WING.y + 0.04, ELEV.hingeZ), axis: v3(1, 0, 0) },
      rudder: { point: v3(0, 0.14, RUDDER.hingeZ), axis: v3(0, 1, 0) },
    };

    /* ================================================================== *
     * 4. Flight model: 6-DOF rigid body with coefficient-based aero.
     * ================================================================== */
    const SIM_DT = 1 / 120;

    function baseParams(over) {
      const p = {};
      for (const k in DEFAULT_PARAMS) p[k] = DEFAULT_PARAMS[k];
      if (over) for (const k in over) if (p[k] !== undefined) p[k] = over[k];
      return p;
    }

    function createSim(over) {
      const sim = {
        params: baseParams(over),
        pos: v3(0, 0, 0),
        vel: v3(0, 0, 0),
        quat: quatFromEuler(0, 0, 0),
        omega: v3(0, 0, 0),
        input: { throttle: 0, elevator: 0, rudder: 0 },
        cmd: { elevator: 0, rudder: 0, throttle: 0 },
        servo: { elevator: 0, rudder: 0, throttle: 0 },
        peak: { elevator: 0, rudder: 0 },
        diag: { Mx: 0, My: 0, Mz: 0, sideF: 0, sailRoll: 0, rudderRoll: 0, dihedralRoll: 0, qd: 0 },
        time: 0,
        wind: v3(0, 0, 0),
        windNoise: 0,
        thrustNow: 0,
        rpmF: 0, rpmR: 0,
        battery: { soc: 1, volts: 25.2, amps: 0, energy: 0, used: 0 },
        smokeOn: false,
        smokeAccum: 0,
        smoke: [],
        crashed: false,
        onGround: true,
        stall: 0,
        alpha: 0,
        beta: 0,
        gLoad: 1,
        vertErrors: 0,
        lastAccel: v3(0, 0, 0),
        tele: null,
        servoStats: { rate: 0, peakRate: 0 },
      };
      resetSim(sim);
      return sim;
    }

    function resetSim(sim) {
      sim.pos = v3(0, KEEL_DROP + 0.001, 16);
      sim.vel = v3(0, 0, 0);
      sim.quat = quatFromEuler(0, 0, 0);
      sim.omega = v3(0, 0, 0);
      sim.time = 0;
      sim.crashed = false;
      sim.onGround = true;
      sim.smokeOn = false;
      sim.smokeAccum = 0;
      sim.smoke = [];
      sim.battery.soc = 1;
      sim.battery.used = 0;
      sim.battery.volts = 25.2;
      sim.battery.amps = 0;
      sim.input.throttle = 0;
      sim.input.elevator = 0;
      sim.input.rudder = 0;
      for (const k in sim.servo) sim.servo[k] = 0;
      for (const k in sim.cmd) sim.cmd[k] = 0;
      for (const k in sim.peak) sim.peak[k] = 0;
      sim.alpha = 0;
      sim.beta = 0;
      sim.stall = 0;
      sim.rpmF = 0; sim.rpmR = 0;
      sim.thrustNow = 0;
      sim.gLoad = 1;
      sim.wind = v3(0, 0, 0);
    }

    /** Move the aircraft back to the runway threshold, keeping the parameters. */
    function respawn(sim) {
      const keep = sim.params;
      resetSim(sim);
      sim.params = keep;
    }

    function levelOut(sim) {
      const e = eulerFromQuat(sim.quat);
      sim.quat = quatFromEuler(0, 0, e.yaw);
      sim.omega = v3(0, 0, 0);
    }

    function shapeStick(v, expo) {
      const s = clamp(v, -1, 1);
      const a = Math.abs(s);
      return Math.sign(s) * (a * (1 - expo) + a * a * a * expo);
    }

    /** Advance one 1/120 s physics step. */
    function physicsStep(sim, dt) {
      const P = sim.params;
      const m = P.mass;
      const S = P.wingArea;
      const Ss = P.sailArea;
      const b = 1.30;

      /* ---- wind ---- */
      const dir = (P.windDir || 0) * DEG;
      const gustAmt = P.gust * P.wind;
      sim.windNoise += dt;
      const g1 = Math.sin(sim.windNoise * 1.7) * 0.5 + Math.sin(sim.windNoise * 0.53 + 1.2) * 0.5;
      const g2 = Math.sin(sim.windNoise * 2.3 + 2.1) * 0.5 + Math.sin(sim.windNoise * 0.31) * 0.5;
      const gustScale = 1 + gustAmt * 0.35 * g1;
      sim.wind = v3(
        Math.cos(dir) * P.wind * gustScale + gustAmt * 0.4 * g2,
        gustAmt * 0.18 * g1,
        Math.sin(dir) * P.wind * gustScale,
      );

      /* ---- air-relative velocity in body axes ---- */
      const qInv = quatConj(sim.quat);
      const vWorld = vsub(sim.vel, sim.wind);
      const vb = quatRotate(qInv, vWorld);
      const V = Math.max(0.05, vlen(vb));
      const qd = 0.5 * RHO * V * V;
      const fwd = -vb.z;
      // body axes are X starboard, Y up, Z aft, so the airflow angles are
      // atan2(downward, forward) and atan2(starboard, forward)
      let alpha = Math.atan2(-vb.y, Math.max(0.2, fwd));
      let beta = Math.atan2(vb.x, Math.max(0.2, fwd));
      // below a walking pace the airflow angles are noise: park them at zero
      if (V < 1.4) { alpha = 0; beta = 0; }
      sim.alpha = alpha * RAD;
      sim.beta = beta * RAD;

      /* ---- stick shaping ---- */
      const expo = P.expo;
      const ele = shapeStick(sim.input.elevator, expo);
      const rud = shapeStick(sim.input.rudder, expo);
      const thr = clamp(sim.input.throttle, 0, 1);

      /* ---- servos: two channels only. The left and right elevators are
       * mechanically linked, so one elevator channel drives both panels. ---- */
      const rateMul = clamp(P.rate, 0.2, 2.5);
      sim.cmd.elevator = clamp(ele * 35 * rateMul, -35, 35);
      sim.cmd.rudder = clamp(rud * 35 * rateMul, -35, 35);
      sim.cmd.throttle = thr * 100;
      const slew = SERVO_RATE * dt;
      let maxRate = 0;
      for (const k in sim.servo) {
        if (k === 'throttle') {
          // the ESC reacts faster than a servo
          const target = sim.cmd[k];
          const step = Math.min(Math.abs(target - sim.servo[k]), 900 * dt);
          sim.servo[k] += Math.sign(target - sim.servo[k]) * step;
        } else {
          const target = sim.cmd[k];
          const step = Math.min(Math.abs(target - sim.servo[k]), slew * 1.0);
          sim.servo[k] += Math.sign(target - sim.servo[k]) * step;
          const r = Math.abs(sim.servo[k] - (sim.prevServo ? sim.prevServo[k] : sim.servo[k])) / dt;
          if (r > maxRate) maxRate = r;
          if (Math.abs(sim.servo[k]) > (sim.peak[k] || 0)) sim.peak[k] = Math.abs(sim.servo[k]);
        }
      }
      sim.prevServo = {
        elevator: sim.servo.elevator, rudder: sim.servo.rudder,
      };
      if (sim.servoStats) {
        sim.servoStats.rate = maxRate;
        if (maxRate > sim.servoStats.peakRate) sim.servoStats.peakRate = maxRate;
      }

      /* ---- propulsion ---- */
      const throttleEff = clamp(sim.servo.throttle / 100, 0, 1);
      const pitchSpeed = 55.2;   // tuned so full throttle settles at 130 km/h
      const advance = clamp(1 - Math.max(0, fwd) / (pitchSpeed * 1.35), 0.12, 1);
      const T = P.thrust * Math.pow(throttleEff, 1.15) * advance;
      sim.thrustNow = T;
      sim.rpmF = throttleEff * 7600;
      sim.rpmR = throttleEff * 7600 * 0.97;

      /* ---- battery: two 6S 5000 mAh packs, 222 Wh ---- */
      const Pmax = 3400;
      const power = Pmax * Math.pow(throttleEff, 1.6) * (0.55 + 0.45 * advance);
      const soc = clamp(sim.battery.soc, 0.02, 1);
      const voc = 19.6 + 5.8 * soc;
      const amps = power / Math.max(12, voc);
      const volts = Math.max(0.85 * voc, voc - amps * 0.0032);
      sim.battery.amps = amps;
      sim.battery.volts = volts;
      sim.battery.energy += power * dt;
      sim.battery.used += (power * dt) / 3600;
      sim.battery.soc = clamp(1 - sim.battery.used / 222.0, 0, 1);

      /* ---- forces (body frame) ---- */
      /* ---- forces (body frame) ---- */
      const AR = (b * b) / Math.max(0.2, S);
      const CLalpha = (2 * Math.PI * AR) / (AR + 2);
      const stallA = 40 * DEG;   // the airframe is controllable right up to +40 deg
      let CL = CLalpha * alpha;
      // slender-body vortex lift keeps the big-alpha pull alive
      const vortex = Math.sin(alpha) * Math.sin(alpha) * Math.cos(alpha) * 2.35;
      CL += vortex * (AR < 3.6 ? 1 : 0.6);
      const aAbs = Math.abs(alpha);
      if (aAbs > stallA) {
        const stallFactor = Math.max(0.32, Math.exp(-(aAbs - stallA) * 3.4));
        CL = Math.sign(alpha) * (Math.abs(CL) * stallFactor) + Math.sign(alpha) * 0.55 * stallFactor;
      }
      sim.stall = clamp((aAbs - stallA) / (stallA * 0.7), 0, 1) * (V > 4 ? 1 : 0);
      CL = clamp(CL, -2.4, 2.6);
      // drag polar fitted to two measured numbers: L/D = 6 through the cruise
      // range, and 130 km/h flat out on 167 N of static thrust
      const CD = 0.085 + 0.040 * CL * CL + Math.sin(aAbs) * Math.sin(aAbs) * 0.25 + Math.abs(CL) * 0.012;
      const qS = qd * S;
      const lift = qS * CL;
      const drag = qS * CD;

      // wing lift acts along body Y, drag opposes the airflow
      let fx = 0, fy = 0, fz = 0;
      fy += lift;
      fx -= drag * (vb.x / V);
      fy -= drag * (vb.y / V);
      fz -= drag * (vb.z / V);
      // the coaxial pair pulls the airframe forward (-Z is the nose)
      fz -= T;

      /* sail & fuselage side force: the sail is what makes this airframe turn */
      const CYb = 0.55 + 0.30 * (Ss / 0.95);
      const sideF = -qd * Ss * CYb * beta - qS * 0.35 * beta;
      fx += sideF;

      /* the arrow overlay reads these four numbers every frame */
      sim.forces = { lift: lift, drag: drag, thrust: T, side: sideF, elev: 0, rud: 0 };

      // the sail's centre of pressure sits ~0.6 m above the CG, so its side
      // force also rolls the model: M = r x F about body Z
      const sailSideRoll = -sideF * 0.22;

      /* ---- moments (body), in the textbook q*S*c*C form so every term
       * scales with dynamic pressure by itself ---- */
      const c = 0.55;
      const qSc = qd * S * c;
      const qSb = qd * S * b;

      /* ---- prop wash over the tail ------------------------------------- *
       * The two counter-rotating props sit right in front of the wing, the
       * elevators and the fin, so every control surface sees the freestream
       * PLUS the slipstream. Momentum theory: the extra dynamic pressure in
       * the wake is  dp = T / A_disk, independent of airspeed, so at low
       * speed the surfaces stay effective instead of fading with q.
       *   A_disk = 2 * pi * r^2, r = 0.26 m  ->  0.4247 m^2
       * Full throttle:  167 N / 0.4247 = 393 Pa  (vs 138 Pa at 15 m/s!)    */
      const A_DISK = 2 * Math.PI * 0.26 * 0.26;
      const qSlip = (Math.max(0, T) / A_DISK) * clamp(P.slipWash === undefined ? 1 : P.slipWash, 0, 2);
      /* the elevators sit behind the props, but only the inboard part of the
       * tailplane is really in the core of the wake, so they get less of it */
      const pitchWash = clamp(P.pitchWash === undefined ? 0.75 : P.pitchWash, 0, 2);
      const qScT = (qd + qSlip * pitchWash) * S * c;   // elevator dynamic pressure
      const qSbT = (qd + qSlip) * S * b;   // rudder dynamic pressure
      /* the rudder's roll couple only gets part of the wash: the fin sits a
       * little above the prop axis, and full wash here made the airframe snap-roll */
      const qSbR = (qd + 0.55 * qSlip) * S * b;
      sim.diag.qSlip = qSlip;

      const de = sim.servo.elevator / 35;                        // +1 = pull
      const dr = sim.servo.rudder / 35;                          // +1 = right rudder
      const vRef = Math.max(6, V);
      const pHat = (sim.omega.z * b) / (2 * vRef);   // roll rate, non-dim
      const qHat = (sim.omega.x * c) / (2 * vRef);   // pitch rate, non-dim
      const rHat = (sim.omega.y * b) / (2 * vRef);   // yaw rate, non-dim

      const sailBoost = Ss / 0.95;
      /* No ailerons on this airframe. Pitch comes from the two linked
       * elevators; yaw comes from the rudder; roll is a coupling of the two:
       * the rudder's own side force on the high vertical tail banks the model,
       * and the resulting sideslip makes the big sail and the dihedral roll it
       * further, so one rudder command turns and banks together.
       * The control terms use qScT/qSbT (freestream + slipstream), the airframe
       * derivatives keep the plain freestream q. */
      let Mx = qSc * (0.062                              // camber
        - (0.70 + 0.28 * sailBoost) * alpha                     // static margin
        - 17.5 * qHat)                                          // pitch damping
        + qScT * 0.60 * de;                                     // linked elevators
      let My = qSb * (-(0.80 + 0.55 * sailBoost) * beta       // weathercock
        - 1.30 * rHat)                                          // yaw damping
        - qSbT * 0.155 * dr;                                    // rudder
      /* the control surfaces push back with a real force: turn the elevator and
       * rudder moments into an equivalent force at their hinges, so the overlay
       * can draw a small arrow right on the panel that produced them */
      sim.forces.elev = -(qScT * 0.60 * de) / 5.0;   // scaled so the arrow stays small
      sim.forces.rud = -(qSbT * 0.155 * dr) / 5.0;   // scaled to match

      const dihedralRoll = qSb * (0.10 + 0.03 * sailBoost) * beta;
      const rudderRoll = -clamp(P.rudderBank, 0, 2.5) * 0.115 * qSbR * dr;
      let Mz = dihedralRoll + rudderRoll + sailSideRoll - 1.35 * qSb * pHat;
      sim.diag.Mx = Mx;
      sim.diag.My = My;
      sim.diag.Mz = Mz;
      sim.diag.sideF = sideF;
      sim.diag.sailRoll = sailSideRoll;
      sim.diag.rudderRoll = rudderRoll;
      sim.diag.dihedralRoll = dihedralRoll;
      sim.diag.qd = qd;

      /* rate gyro: the optional stabiliser every big model carries */
      const gyro = P.gyro;
      Mx += -gyro * 8.0 * sim.omega.x;
      My += -gyro * 7.0 * sim.omega.y;
      Mz += -gyro * 5.0 * sim.omega.z;

      /* thrust line sits a little below the CG -> small pitch-up moment */
      Mx += T * 0.010;

      /* CG shift moves the static margin: aft CG is less stable and livelier */
      Mx += -P.cg * qSc * 4.5 * alpha;

      /* ---- ground contact: the hull rests on its keel ---- */
      const groundY = GROUND_Y + KEEL_DROP;
      const grounded = sim.pos.y <= groundY + 0.006;
      const att = eulerFromQuat(sim.quat);
      if (grounded) {
        if (sim.vel.y < -5.0) sim.crashed = true;
        sim.onGround = true;
        // keel friction: rolling drag along the runway, firm lateral grip
        const fwdDot = fwd;
        const mu = 0.06;
        const normal = Math.max(0, 9.81 * m - lift);
        fx += -Math.sign(fwdDot) * mu * normal * clamp(Math.abs(fwdDot) / 3, 0, 1);
        fx += -vb.x * 26.0;
        // the hull sits level on the ground until the wing can carry it
        const levelFade = clamp(1 - Math.abs(fwd) / 13, 0, 1);
        Mx += -sim.omega.x * 16.0 - att.pitch * 46.0 * levelFade;
        Mz += -sim.omega.z * 16.0 - att.roll * 46.0 * levelFade;
        My += -sim.omega.y * 10.0 - beta * 18.0;
        // static friction keeps it parked at idle throttle
        if (Math.abs(fwdDot) < 0.4 && T < m * 9.81 * 0.14) {
          sim.vel.x *= 0.35; sim.vel.z *= 0.35;
        }
      } else {
        sim.onGround = false;
      }

      /* ---- inertia ---- */
      const Ix = 1.95, Iy = 4.60, Iz = 3.55;
      const p = sim.omega.x, q = sim.omega.y, r = sim.omega.z;
      const pdot = (Mx + (Iy - Iz) * q * r) / Ix;
      const qdot = (My + (Iz - Ix) * r * p) / Iy;
      const rdot = (Mz + (Ix - Iy) * p * q) / Iz;

      /* ---- integrate rotation ---- */
      /* 4.2 rad/s = 240 deg/s is as fast as a 12 kg model should ever pitch;
       * the old 5.0 limit let a full pull snap straight past anything flyable */
      sim.omega.x = clamp(sim.omega.x + pdot * dt, -4.2, 4.2);
      sim.omega.y = clamp(sim.omega.y + qdot * dt, -5.0, 5.0);
      sim.omega.z = clamp(sim.omega.z + rdot * dt, -7.0, 7.0);
      const w = sim.omega;
      const dq = quatMul(sim.quat, { w: 0, x: w.x * dt * 0.5, y: w.y * dt * 0.5, z: w.z * dt * 0.5 });
      sim.quat = quatNormalize({ w: sim.quat.w + dq.w, x: sim.quat.x + dq.x, y: sim.quat.y + dq.y, z: sim.quat.z + dq.z });

      /* ---- integrate translation ---- */
      const accBody = v3(fx / m, fy / m, fz / m);
      const accWorld = quatRotate(sim.quat, accBody);
      accWorld.y -= 9.81;
      sim.lastAccel = accWorld;
      sim.vel.x += accWorld.x * dt;
      sim.vel.y += accWorld.y * dt;
      sim.vel.z += accWorld.z * dt;
      sim.pos.x += sim.vel.x * dt;
      sim.pos.y += sim.vel.y * dt;
      sim.pos.z += sim.vel.z * dt;

      if (sim.pos.y < groundY) {
        // the impact is judged here, before the normal force hides the sink rate
        if (sim.vel.y < -5.0) sim.crashed = true;
        sim.pos.y = groundY;
        if (sim.vel.y < 0) sim.vel.y = 0;
      }
      if (Math.abs(sim.pos.x) > 900 || Math.abs(sim.pos.z) > 900) {
        sim.pos.x = clamp(sim.pos.x, -900, 900);
        sim.pos.z = clamp(sim.pos.z, -900, 900);
      }

      /* ---- G load ---- */
      const gBody = quatRotate(quatConj(sim.quat), sim.lastAccel);
      sim.gLoad = (gBody.y + 9.81) / 9.81;

      sim.time += dt;

      /* after a crash the airframe is put back on the runway by itself, so every
       * attempt starts from the same place */
      if (sim.crashed) {
        if (sim.crashAt === undefined) sim.crashAt = sim.time;
        else if (sim.time - sim.crashAt > 1.6) respawn(sim);
      } else {
        sim.crashAt = undefined;
      }

      updateSmoke(sim, dt);
    }

    /* ---- red smoke: two wingtip trails that curl into a vortex ------------
     * Each puff is seeded with a small radius around the tip and a tangential
     * speed that falls off with that radius, like a trailing vortex: the puffs
     * near the core wind up faster, so the sheet twists into a helix instead of
     * hanging behind as a flat ribbon. */
    const SMOKE_LIFE = 4.2;
    const SMOKE_TIP = { x: 0.60, y: -0.03, z: 0.42 };

    function updateSmoke(sim, dt) {
      if (!sim.smoke) sim.smoke = [];
      const P = sim.params || DEFAULT_PARAMS;

      if (sim.smokeOn && !sim.crashed) {
        const rate = 88 * (0.45 + 0.55 * clamp(P.smokeRate === undefined ? 1 : P.smokeRate, 0, 1));
        sim.smokeAccum += dt * rate;
        while (sim.smokeAccum >= 1) {
          sim.smokeAccum -= 1;
          for (let side = -1; side <= 1; side += 2) {
            const local = v3(side * SMOKE_TIP.x, SMOKE_TIP.y, SMOKE_TIP.z);
            const w = vadd(sim.pos, quatRotate(sim.quat, local));
            const fwd = quatRotate(sim.quat, v3(0, 0, -1));
            /* the left and right vortices turn opposite ways */
            const up = quatRotate(sim.quat, v3(0, side, 0));
            const radial = 0.015 + Math.random() * 0.075;
            const swirl = 1.05 / (radial + 0.045);
            const jitter = 0.06;
            const out = vmul(up, swirl * side * 0.55);
            sim.smoke.push({
              x: w.x + (Math.random() - 0.5) * jitter,
              y: w.y + (Math.random() - 0.5) * jitter,
              z: w.z + (Math.random() - 0.5) * jitter,
              vx: out.x + sim.vel.x * 0.10 + fwd.x * 0.4,
              vy: out.y + sim.vel.y * 0.10 + fwd.y * 0.4,
              vz: out.z + sim.vel.z * 0.10 + fwd.z * 0.4,
              age: 0,
              r: 0.36 + Math.random() * 0.18,
              a: 0.62 + Math.random() * 0.18,
            });
          }
        }
      } else {
        sim.smokeAccum = 0;
      }

      /* integrate, fade and retire */
      const list = sim.smoke;
      let w = 0;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        s.age += dt;
        if (s.age >= SMOKE_LIFE) continue;
        const drag = Math.exp(-dt * 0.55);
        s.vx *= drag; s.vy *= drag; s.vz *= drag;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        s.r += dt * 0.52;
        const t = s.age / SMOKE_LIFE;
        s.a = Math.max(0, (1 - t) * (1 - t) * 0.8);
        list[w++] = s;
      }
      list.length = w;
      if (list.length > 900) list.splice(0, list.length - 900);
    }


    function stepSim(sim, dt) {
      if (!(dt > 0)) return sim;
      let remain = Math.min(dt, 0.1);
      let guard = 0;
      while (remain > 1e-6 && guard++ < 24) {
        const step = Math.min(SIM_DT, remain);
        physicsStep(sim, step);
        remain -= step;
      }
      return sim;
    }

    function telemetry(sim) {
      const e = eulerFromQuat(sim.quat);
      const speed = vlen(sim.vel);
      const vs = sim.vel.y;
      let heading = (Math.atan2(-sim.vel.x, -sim.vel.z) * RAD);
      if (speed < 1.2) heading = e.yaw * RAD;
      heading = ((heading % 360) + 360) % 360;
      const qInv = quatConj(sim.quat);
      const vrel = quatRotate(qInv, vsub(sim.vel, sim.wind));
      const airspeed = vlen(vrel);
      return {
        speed: speed,
        airspeed: airspeed,
        kmh: airspeed * 3.6,
        alt: sim.pos.y - KEEL_DROP,
        vs: vs,
        heading: heading,
        pitch: e.pitch * RAD,
        roll: e.roll * RAD,
        yaw: e.yaw * RAD,
        alpha: sim.alpha,
        beta: sim.beta,
        gLoad: sim.gLoad,
        throttle: sim.servo.throttle / 100,
        thrust: sim.thrustNow,
        rpm: sim.rpmF,
        soc: sim.battery.soc * 100,
        volts: sim.battery.volts,
        amps: sim.battery.amps,
        stall: sim.stall,
        onGround: sim.onGround,
        crashed: sim.crashed,
        wind: sim.wind,
        elevator: sim.servo.elevator,
        rudder: sim.servo.rudder,
        pitchRate: sim.omega.x * RAD,
        yawRate: sim.omega.y * RAD,
        rollRate: sim.omega.z * RAD,
        diag: {
          Mx: sim.diag.Mx, My: sim.diag.My, Mz: sim.diag.Mz,
          sideF: sim.diag.sideF, sailRoll: sim.diag.sailRoll,
          rudderRoll: sim.diag.rudderRoll, dihedralRoll: sim.diag.dihedralRoll,
          qd: sim.diag.qd,
        },
      };
    }

    /* ================================================================== *
     * 5. RC channel bridge
     * ================================================================== */
    function channelList(sim) {
      const out = [];
      for (let i = 0; i < SERVO_CHANNELS.length; i++) {
        const spec = SERVO_CHANNELS[i];
        const cmd = sim.cmd[spec.id] || 0;
        const act = sim.servo[spec.id] || 0;
        let us;
        if (spec.id === 'throttle' || spec.id === 'smoke') {
          us = 1000 + (act / 100) * 1000;
        } else {
          us = 1500 + (act / spec.range) * 500;
        }
        out.push({
          id: spec.id,
          nameKey: spec.nameKey,
          cmd: cmd,
          act: act,
          us: us,
          range: spec.range,
          peak: sim.peak[spec.id] || Math.abs(act),
        });
      }
      return out;
    }

    function servoSnapshot(sim) {
      const list = channelList(sim);
      const o = { t: +sim.time.toFixed(3), source: '飞行帆船样机' };
      for (let i = 0; i < list.length; i++) {
        o[list[i].id + '_deg'] = +list[i].act.toFixed(2);
        o[list[i].id + '_us'] = Math.round(list[i].us);
      }
      return o;
    }

    function resetServoStats(sim) {
      for (const k in sim.peak) sim.peak[k] = 0;
      if (sim.servoStats) sim.servoStats.peakRate = 0;
    }

    function csvRow(sim) {
      const t = telemetry(sim);
      const list = channelList(sim);
      const row = [
        sim.time.toFixed(3),
        t.airspeed.toFixed(3),
        t.alt.toFixed(3),
        t.vs.toFixed(3),
        t.pitch.toFixed(2),
        t.roll.toFixed(2),
        t.heading.toFixed(2),
        t.alpha.toFixed(2),
        t.beta.toFixed(2),
        t.gLoad.toFixed(3),
        t.throttle.toFixed(3),
        t.thrust.toFixed(1),
        t.rpm.toFixed(0),
        t.volts.toFixed(2),
        t.amps.toFixed(1),
        t.soc.toFixed(1),
        sim.pos.x.toFixed(2), sim.pos.y.toFixed(2), sim.pos.z.toFixed(2),
      ];
      for (let i = 0; i < list.length; i++) row.push(list[i].act.toFixed(2));
      for (let i = 0; i < list.length; i++) row.push(Math.round(list[i].us));
      return row;
    }

    const CSV_HEADER = ['t_seconds', 'airspeed_mps', 'alt_m', 'vario_mps', 'pitch_deg', 'roll_deg',
      'heading_deg', 'alpha_deg', 'beta_deg', 'g_load', 'throttle', 'thrust_n', 'rpm',
      'volts', 'amps', 'soc_pct', 'x_m', 'y_m', 'z_m']
      .concat(SERVO_CHANNELS.map(function (c) { return c.id + '_deg'; }))
      .concat(SERVO_CHANNELS.map(function (c) { return c.id + '_us'; }));

    function csvFromRecording(rows) {
      const out = [CSV_HEADER.join(',')];
      for (let i = 0; i < rows.length; i++) out.push(rows[i].join(','));
      return out.join('\n');
    }

﻿    /* ================================================================== *
     * 6. WebGL renderer: procedural sky, lakeside field, the airframe,
     *    smoke trails and four camera views.
     * ================================================================== */
    const SKY_VS = `
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.999, 1.0);
}
`;

    const SKY_FS = `
precision highp float;
varying vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uGroundHaze;
uniform float uCloud;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec4 near = uInvViewProj * vec4(vNdc, -1.0, 1.0);
  vec4 far = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 ray = normalize(far.xyz / far.w - near.xyz / near.w);

  float up = ray.y;
  float t = pow(clamp(up * 0.5 + 0.5, 0.0, 1.0), 1.35);
  vec3 col = mix(uSkyHorizon, uSkyTop, clamp(t * 1.55, 0.0, 1.0));
  col = mix(uGroundHaze, col, smoothstep(-0.10, 0.16, up));

  float sun = max(dot(ray, uSunDir), 0.0);
  col += vec3(1.0, 0.94, 0.82) * pow(sun, 900.0) * 3.2;
  col += vec3(1.0, 0.86, 0.66) * pow(sun, 9.0) * 0.16;
  col += vec3(1.0, 0.92, 0.80) * pow(sun, 90.0) * 0.22;

  /* clouds on a flat layer well above the field */
  if (up > 0.015) {
    float dist = 520.0 / max(up, 0.02);
    vec2 p = (uCamPos.xz + ray.xz * dist) * 0.0022;
    float n = fbm(p * 1.3 + vec2(3.2, 1.7));
    float n2 = fbm(p * 3.7 + vec2(n * 1.6, n * 0.9));
    float cover = smoothstep(0.52, 0.86, n * 0.72 + n2 * 0.42) * uCloud;
    float fade = smoothstep(0.015, 0.20, up);
    vec3 cloudCol = mix(vec3(0.72, 0.78, 0.86), vec3(1.0, 1.0, 0.98), smoothstep(0.4, 0.95, n2));
    cloudCol += vec3(0.30, 0.22, 0.14) * pow(sun, 6.0);
    col = mix(col, cloudCol, clamp(cover * fade, 0.0, 1.0) * 0.92);
  }

  /* green island ridges behind the beach, and open water everywhere else */
  float landSide = smoothstep(-0.10, 0.45, ray.x);
  if (up > -0.02 && up < 0.20 && landSide > 0.01) {
    float az = atan(ray.z, ray.x);
    float far = fbm(vec2(az * 1.5, 0.5)) * 0.085 + 0.020;
    float near = fbm(vec2(az * 4.3, 3.7)) * 0.032;
    float band = smoothstep(far + near + 0.0035, far + near - 0.0035, up);
    vec3 hillCol = mix(vec3(0.155, 0.335, 0.190), vec3(0.280, 0.470, 0.255),
                       fbm(vec2(az * 6.5, 3.0)));
    /* a little haze so the ridge sits back in the distance */
    hillCol = mix(hillCol, vec3(0.55, 0.66, 0.63), 0.22);
    col = mix(col, hillCol, band * 0.92 * landSide);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

    const LIT_VS = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec3 aCol;
attribute float aGls;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform mat3 uNormalMat;
varying vec3 vWorld;
varying vec3 vNrm;
varying vec3 vCol;
varying float vGls;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz;
  vNrm = normalize(uNormalMat * aNrm);
  vCol = aCol;
  vGls = aGls;
  gl_Position = uProj * uView * w;
}
`;

    const LIT_FS = `
precision highp float;
varying vec3 vWorld;
varying vec3 vNrm;
varying vec3 vCol;
varying float vGls;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyTop;
uniform vec3 uGroundHaze;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uAlpha;
uniform float uMode;
uniform float uTime;
uniform float uStarMask;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(41.7, 289.3))) * 24634.6345);
}

/* smooth value noise, used to break the sand up without visible cells */

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  /* rotate each octave so the layers never line up into streaks */
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.07 + vec2(3.1, 7.7);
    a *= 0.5;
  }
  return v;
}


/* a sparse five-point star in a jittered grid, used on the aft deck */
float stars(vec2 uv) {
  vec2 g = uv * vec2(46.0, 26.0);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float r = hash21(id);
  if (r < 0.62) return 0.0;
  vec2 off = vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5;
  vec2 d = abs(f - off * 0.7);
  float star = smoothstep(0.16, 0.04, d.x + d.y);
  star += smoothstep(0.09, 0.02, d.y) * smoothstep(0.09, 0.02, d.x) * 0.8;
  return star;
}

void main() {
  vec3 n = normalize(vNrm);
  if (!gl_FrontFacing) n = -n;
  vec3 toCam = normalize(uCamPos - vWorld);
  vec3 sun = normalize(uSunDir);
  vec3 col;

  if (uMode > 1.5) {
    /* ---- ground: a beach strip, the runway, and the sea beyond it ---- */
    vec2 pw = vWorld.xz;
    float lane = 0.0;
    if (abs(pw.x) < 13.0 && pw.y > -190.0 && pw.y < 190.0) lane = 1.0;
    float apron = 0.0;
    if (abs(pw.x) < 22.0 && pw.y > -190.0 && pw.y < 22.0) apron = 1.0;

    /* All of the large-scale variation is built from incommensurate sine waves:
     * hashing far-away world coordinates aliases into visible streaks. */
    float tone = 0.5
      + 0.12 * sin(pw.x * 0.63 + pw.y * 0.41)
      + 0.09 * sin(pw.x * 0.27 - pw.y * 0.79 + 1.7)
      + 0.07 * sin(pw.x * 1.13 + pw.y * 0.93 + 3.1);

    /* grain is hashed on a small wrapped tile so it stays crisp everywhere */
    vec2 wp = pw - floor(pw / 24.0) * 24.0;
    float grit = hash21(floor(wp * 17.0)) * 0.6 + hash21(floor(wp * 43.0)) * 0.4;

    /* the waterline wanders: waves plus noise offset, never a ruled line */
    float shore = -84.0
      + 15.0 * sin(pw.y * 0.0105)
      + 6.5 * sin(pw.y * 0.028 + 1.7)
      + 5.0 * sin(pw.y * 0.061 + 0.4);
    float seaMask = smoothstep(shore + 4.0, shore - 4.0, pw.x);

    /* dry sand, then a damp band where the wash reaches up the beach */
    vec3 sand = mix(vec3(0.775, 0.730, 0.610), vec3(0.838, 0.796, 0.672),
                    clamp(grit * 0.75 + tone * 0.25, 0.0, 1.0));
    float wetEdge = shore + 12.0 + 9.0 * sin(pw.y * 0.019 + 2.3);
    float wet = (1.0 - smoothstep(wetEdge, wetEdge + 20.0, pw.x)) * (1.0 - seaMask);
    sand = mix(sand, vec3(0.545, 0.505, 0.425), wet * 0.70);

    /* water: turquoise shallows fading to deep blue */
    vec3 shallow = vec3(0.20, 0.58, 0.59);
    vec3 deep = vec3(0.035, 0.185, 0.320);
    float into = smoothstep(shore, shore - 130.0, pw.x);
    vec3 water = mix(shallow, deep, into);
    /* swells roll toward the beach: the phase moves along +x with time, so the
     * crests drift in and get steeper as the water shallows */
    /* swells roll in, but their phase wobbles along the beach so the crests
     * break up instead of drawing straight bars */
    float phase = (pw.x + uTime * 1.7) * 0.075
                + sin(pw.y * 0.13) * 2.4
                + sin(pw.y * 0.052 + 1.3) * 3.1;
    float crest = smoothstep(0.62, 0.99, sin(phase) * 0.5 + 0.5);
    float shallowF = 1.0 - clamp((shore - pw.x) / 90.0, 0.0, 1.0);
    water += vec3(0.032, 0.046, 0.045) * crest * (0.06 + 0.34 * shallowF);

    /* foam: an irregular line at the waterline plus scattered breakers */
    /* the surf line runs up the sand and back out with the swell period */
    float surfEdge = shore + 2.5 + 3.2 * sin(uTime * 0.62 + pw.y * 0.045)
                              + 1.6 * sin(uTime * 1.31 - pw.y * 0.09);
    float foamLine = smoothstep(3.4, 0.0, abs(pw.x - surfEdge));
    float breakers = crest * seaMask * 0.28;
    float foam = clamp(foamLine * 0.55 + breakers, 0.0, 1.0);

    col = sand;
    col = mix(col, water, seaMask);
    col = mix(col, vec3(0.95, 0.96, 0.94), foam * 0.85);
    /* a touch of white water on the crests close to the beach */
    col = mix(col, vec3(0.88, 0.92, 0.91), crest * shallowF * 0.045 * seaMask);

    /* sun glitter on the open water */
    vec3 hv = normalize(sun + toCam);
    float glint = pow(max(hv.y, 0.0), 42.0);
    col += uSunCol * glint * seaMask * 0.55;

    /* grass takes over inland, with clumps of flowers showing through */
    float grassEdge = 46.0 + 26.0 * sin(pw.y * 0.031 + 1.1) + 12.0 * sin(pw.y * 0.087);
    float gm = clamp((pw.x - grassEdge) / 55.0, 0.0, 1.0);
    if (gm > 0.01) {
      float tuft = 0.55 + 0.45 * sin(pw.x * 1.7 + pw.y * 1.3) * sin(pw.y * 0.9);
      vec3 grass = mix(vec3(0.185, 0.335, 0.185), vec3(0.315, 0.470, 0.245), tuft);
      col = mix(col, grass * (0.88 + 0.24 * grit), gm * 0.92);
      /* flowers: sparse bright specks a little further inland */
      float fl = hash21(floor(wp * 9.0));
      float fl2 = hash21(floor(wp * 9.0) + 17.0);
      if (gm > 0.5 && fl > 0.93) {
        vec3 petal = fl2 > 0.55 ? vec3(0.95, 0.88, 0.35) : vec3(0.92, 0.55, 0.72);
        col = mix(col, petal, 0.75 * smoothstep(0.5, 0.9, gm));
      }
    }

    vec3 asphalt = vec3(0.155, 0.160, 0.170) * (0.85 + 0.3 * grit);
    if (apron > 0.5) col = mix(col, vec3(0.300, 0.298, 0.285) * (0.92 + 0.16 * grit), 0.80);
    if (lane > 0.5) col = asphalt;

    /* runway markings */
    if (lane > 0.5) {
      float edge = step(11.4, abs(pw.x));
      float centre = step(abs(pw.x), 0.55) * step(0.5, fract(pw.y * 0.055));
      float thresh = step(abs(pw.y), 176.0) * step(174.0, abs(pw.y));
      float bars = step(abs(pw.x), 9.5) * step(0.45, fract(pw.y * 0.22)) * step(abs(pw.y), 168.0) * step(150.0, abs(pw.y));
      float mark = max(max(edge, centre), max(thresh, bars));
      col = mix(col, vec3(0.86, 0.86, 0.83), mark * 0.85);
    }
    col *= 0.99 + 0.02 * grit;  } else {
    vec3 base = vCol;
    if (uStarMask > 0.5) {
      /* white stars on the black aft deck */
      float s = stars(vWorld.xz * 0.9 + 0.5);
      base = mix(base, vec3(0.88, 0.88, 0.86), s * 0.85);
    }
    float diff = max(dot(n, sun), 0.0);
    float wrap = clamp(dot(n, sun) * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(uGroundHaze, uSkyTop, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    col = base * (uSunCol * (diff * 0.92 + 0.24) + sky * 0.42);
    col += base * 0.05;

    /* specular: gloss 0 = matte fabric, 1 = polished canopy */
    float shin = mix(12.0, 190.0, vGls);
    vec3 hv = normalize(sun + toCam);
    float spec = pow(max(dot(n, hv), 0.0), shin) * mix(0.20, 1.5, vGls);
    col += uSunCol * spec;
    /* broad sheen so the black hull still reads as a surface */
    float fres = pow(1.0 - max(dot(n, toCam), 0.0), 3.0);
    col += sky * fres * mix(0.05, 0.55, vGls);
  }

  float d = length(vWorld - uCamPos);
  float fog = clamp((d - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  fog = fog * fog * (3.0 - 2.0 * fog);
  col = mix(col, uFogColor, fog * 0.92);
  gl_FragColor = vec4(col, uAlpha);
}
`;

    const SMOKE_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute float aAlpha;
attribute float aSize;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vUv;
varying float vAlpha;
varying float vFog;
void main() {
  vec3 w = aPos + uRight * (aUv.x * aSize) + uUp * (aUv.y * aSize);
  vec4 vp = uView * vec4(w, 1.0);
  vFog = clamp((-vp.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  vUv = aUv * 2.0;
  vAlpha = aAlpha;
  gl_Position = uProj * vp;
}
`;

    const SMOKE_FS = `
precision mediump float;
varying vec2 vUv;
varying float vAlpha;
varying float vFog;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uFogColor;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float soft = smoothstep(1.0, 0.15, r);
  float core = smoothstep(0.75, 0.0, r);
  vec3 c = mix(uColorB, uColorA, core);
  c = mix(c, uFogColor, vFog * 0.7);
  gl_FragColor = vec4(c, vAlpha * soft * 0.55);
}
`;

    function createRenderer(canvas) {
      ASM = ASM || buildAssembly();
      let gl = null;
      try {
        const attrs = { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' };
        gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
      } catch (err) { gl = null; }
      if (!gl) return { ok: false, error: 'no webgl context', dispose: function () {} };

      function compile(type, src) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(sh);
          gl.deleteShader(sh);
          throw new Error(log || 'shader compile failed');
        }
        return sh;
      }
      function program(vs, fs) {
        const p = gl.createProgram();
        const v = compile(gl.VERTEX_SHADER, vs);
        const f = compile(gl.FRAGMENT_SHADER, fs);
        gl.attachShader(p, v);
        gl.attachShader(p, f);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(p) || 'link failed');
        }
        return p;
      }

      let skyProg, litProg, smokeProg;
      try {
        skyProg = program(SKY_VS, SKY_FS);
        litProg = program(LIT_VS, LIT_FS);
        smokeProg = program(SMOKE_VS, SMOKE_FS);
      } catch (err) {
        return { ok: false, error: String(err && err.message || err), dispose: function () {} };
      }

      const litLoc = {
        pos: gl.getAttribLocation(litProg, 'aPos'),
        nrm: gl.getAttribLocation(litProg, 'aNrm'),
        col: gl.getAttribLocation(litProg, 'aCol'),
        gls: gl.getAttribLocation(litProg, 'aGls'),
        proj: gl.getUniformLocation(litProg, 'uProj'),
        view: gl.getUniformLocation(litProg, 'uView'),
        model: gl.getUniformLocation(litProg, 'uModel'),
        normalMat: gl.getUniformLocation(litProg, 'uNormalMat'),
        camPos: gl.getUniformLocation(litProg, 'uCamPos'),
        sunDir: gl.getUniformLocation(litProg, 'uSunDir'),
        sunCol: gl.getUniformLocation(litProg, 'uSunCol'),
        skyTop: gl.getUniformLocation(litProg, 'uSkyTop'),
        haze: gl.getUniformLocation(litProg, 'uGroundHaze'),
        fogColor: gl.getUniformLocation(litProg, 'uFogColor'),
        fogNear: gl.getUniformLocation(litProg, 'uFogNear'),
        fogFar: gl.getUniformLocation(litProg, 'uFogFar'),
        alpha: gl.getUniformLocation(litProg, 'uAlpha'),
        mode: gl.getUniformLocation(litProg, 'uMode'),
        time: gl.getUniformLocation(litProg, 'uTime'),
        starMask: gl.getUniformLocation(litProg, 'uStarMask'),
      };
      const skyLoc = {
        pos: gl.getAttribLocation(skyProg, 'aPos'),
        invViewProj: gl.getUniformLocation(skyProg, 'uInvViewProj'),
        camPos: gl.getUniformLocation(skyProg, 'uCamPos'),
        sunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
        skyTop: gl.getUniformLocation(skyProg, 'uSkyTop'),
        horizon: gl.getUniformLocation(skyProg, 'uSkyHorizon'),
        haze: gl.getUniformLocation(skyProg, 'uGroundHaze'),
        cloud: gl.getUniformLocation(skyProg, 'uCloud'),
      };
      const smokeLoc = {
        pos: gl.getAttribLocation(smokeProg, 'aPos'),
        uv: gl.getAttribLocation(smokeProg, 'aUv'),
        alpha: gl.getAttribLocation(smokeProg, 'aAlpha'),
        size: gl.getAttribLocation(smokeProg, 'aSize'),
        proj: gl.getUniformLocation(smokeProg, 'uProj'),
        view: gl.getUniformLocation(smokeProg, 'uView'),
        right: gl.getUniformLocation(smokeProg, 'uRight'),
        up: gl.getUniformLocation(smokeProg, 'uUp'),
        fogNear: gl.getUniformLocation(smokeProg, 'uFogNear'),
        fogFar: gl.getUniformLocation(smokeProg, 'uFogFar'),
        colorA: gl.getUniformLocation(smokeProg, 'uColorA'),
        colorB: gl.getUniformLocation(smokeProg, 'uColorB'),
        fogColor: gl.getUniformLocation(smokeProg, 'uFogColor'),
      };

      /* ---- static buffers ---- */
      const skyBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      const groundBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, groundBuf);
      const GS = 1400;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -GS, 0, -GS, GS, 0, -GS, GS, 0, GS, -GS, 0, GS,
      ]), gl.STATIC_DRAW);
      const groundNrm = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, groundNrm);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), gl.STATIC_DRAW);
      const groundIdx = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, groundIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 0, 3, 2]), gl.STATIC_DRAW);

      const verts = {};

      function uploadMesh(mesh) {
        if (!mesh) return null;
        const n = mesh.verts;
        const buf = new Float32Array(n * 10);
        for (let i = 0; i < n; i++) {
          buf[i * 10] = mesh.pos[i * 3];
          buf[i * 10 + 1] = mesh.pos[i * 3 + 1];
          buf[i * 10 + 2] = mesh.pos[i * 3 + 2];
          buf[i * 10 + 3] = mesh.nrm[i * 3];
          buf[i * 10 + 4] = mesh.nrm[i * 3 + 1];
          buf[i * 10 + 5] = mesh.nrm[i * 3 + 2];
          buf[i * 10 + 6] = mesh.col[i * 3];
          buf[i * 10 + 7] = mesh.col[i * 3 + 1];
          buf[i * 10 + 8] = mesh.col[i * 3 + 2];
          buf[i * 10 + 9] = mesh.gls[i];
        }
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
        const ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
        return { vbo: vbo, ibo: ibo, count: mesh.idx.length };
      }

      try {
        for (const key in ASM.parts) verts[key] = uploadMesh(ASM.parts[key]);
      } catch (err) {
        return { ok: false, error: 'geometry upload failed: ' + String(err && err.message || err), dispose: function () {} };
      }

      /* ---- smoke buffers ---- */
      const SMOKE_MAX = 1400;
      const smokeData = new Float32Array(SMOKE_MAX * 6 * 6);  // 6 verts x (pos3, uv2, alpha, size)
      const smokeVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, smokeVbo);
      gl.bufferData(gl.ARRAY_BUFFER, smokeData.byteLength, gl.DYNAMIC_DRAW);

      /* ---- vegetation scatter: deterministic, inland only ------------------ */
      const TREES = (function () {
        const list = [];
        let seed = 20261207;
        const rnd = function () {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed / 4294967296;
        };
        for (let i = 0; i < 210; i++) {
          const z = (rnd() - 0.5) * 900;
          const x = 26 + Math.pow(rnd(), 0.72) * 320;
          if (Math.abs(x) < 25) continue;
          const r = rnd();
          const kind = r < 0.20 ? 'bush' : (r < 0.34 ? 'blossom' : 'tree');
          const h = kind === 'bush' ? 0.9 + rnd() * 1.6 : 3.0 + rnd() * 7.5;
          const w = (0.75 + rnd() * 0.6) * (kind === 'bush' ? 1.5 : 1.0);
          list.push({ x: x, z: z, h: h, w: w, rot: rnd() * Math.PI * 2, kind: kind });
        }
        /* a few palms / small trees right behind the beach dune line */
        for (let i = 0; i < 26; i++) {
          list.push({
            x: 30 + rnd() * 26,
            z: (rnd() - 0.5) * 420,
            h: 2.4 + rnd() * 3.2,
            w: 0.8 + rnd() * 0.4,
            rot: rnd() * Math.PI * 2,
            kind: rnd() < 0.35 ? 'bush' : 'tree',
          });
        }
        return list;
      })();

      /* ---- seashells: a coloured scatter along the wet sand --------------- */
      const SHELLS = (function () {
        const list = [];
        let seed = 7712026;
        const rnd = function () {
          seed = (seed * 1103515245 + 12345) % 2147483648;
          return seed / 2147483648;
        };
        for (let i = 0; i < 150; i++) {
          const z = (rnd() - 0.5) * 330;
          /* between the apron and the waterline, plus a few inland of the runway */
          const seaSide = rnd() < 0.78;
          const x = seaSide ? (-30 - rnd() * 46) : (26 + rnd() * 16);
          list.push({
            x: x,
            y: 0.01,
            z: z,
            rot: rnd() * Math.PI * 2,
            s: 0.30 + rnd() * 0.34,
            c: (function () { const q = rnd(); return q < 0.76 ? 0 : (q < 0.89 ? 1 : 2); })(),
          });
        }
        return list;
      })();

      /* ---- camera helpers ---- */
      /* the pilot stands on the apron, level with the middle of the runway,
       * on the right-hand side of the centreline as he faces down the strip */
      const SPECTATOR = { eye: v3(14.6, 1.72, 0.0) };


      function cameraPose(sim, view, camState) {
        const t = telemetry(sim);
        const q = sim.quat;
        const p = sim.pos;
        const mode = view.mode || 'chase';
        const dist = 6.4 * (sim.params.camDist || 1) * (camState.zoom || 1);
        /* spectator: a pilot standing on the runway edge, tracking the aircraft
         * with his eyes. The eye never moves, only the look direction does. */
        if (mode === 'spectator') {
          const eye = SPECTATOR.eye;
          const look = camState.spectateTarget
            ? vlerp(camState.spectateTarget, p, 0.22)
            : p;
          camState.spectateTarget = look;
          const d = Math.hypot(look.x - eye.x, look.y - eye.y, look.z - eye.z);
          // people zoom in a little by narrowing attention when the model is far
          const fov = clamp(34 + 180 / Math.max(8, d), 30, 62);
          return { eye: eye, target: look, up: v3(0, 1, 0), fov: fov };
        }
        let eyeOff, targetOff;
        if (mode === 'orbit') {
          const yaw = (camState.orbitYaw || 0.6) + (camState.dragYaw || 0);
          const pitch = clamp((camState.orbitPitch || 0.28) - (camState.dragPitch || 0) * 0.6, -1.1, 1.3);
          const cd = Math.cos(pitch);
          eyeOff = v3(Math.sin(yaw) * cd * dist, Math.sin(pitch) * dist + 1.1, Math.cos(yaw) * cd * dist);
          return {
            eye: vadd(p, eyeOff),
            target: p,
            up: v3(0, 1, 0),
            fov: 52,
          };
        }
        /* chase: behind, above and off to one side, smoothed. The lateral
         * offset keeps the big sail from hiding the hull it is mounted on. */
        const back = quatRotate(q, v3(1.75, 2.05, dist * 0.70));
        const target = vadd(p, quatRotate(q, v3(0, 0.42, -0.55)));
        let want = vadd(p, back);
        const dYaw = camState.dragYaw || 0;
        const dPitch = camState.dragPitch || 0;
        if (dYaw || dPitch) want = orbitAround(want, p, dYaw, dPitch);
        camState.smoothEye = camState.smoothEye
          ? vlerp(camState.smoothEye, want, camState.smoothT || 0.18)
          : want;
        return { eye: camState.smoothEye, target: target, up: v3(0, 1, 0), fov: 52 };
      }

      /* ---- soft contact shadow: a dark disc on the ground under the model ---- */
      function buildShadowDisc() {
        const seg = 26;
        const verts = seg + 1;
        const mesh = makeMesh(verts, seg);
        const p = mesh.pos, col = mesh.col, gls = mesh.gls;
        p[0] = 0; p[1] = 0; p[2] = 0;
        col[0] = 0.02; col[1] = 0.025; col[2] = 0.03; gls[0] = 0;
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          const k = (i + 1) * 3;
          p[k] = Math.cos(a); p[k + 1] = 0; p[k + 2] = Math.sin(a);
          col[k] = 0.02; col[k + 1] = 0.025; col[k + 2] = 0.03; gls[i + 1] = 0;
        }
        for (let i = 0; i < seg; i++) {
          mesh.idx[i * 3] = 0;
          mesh.idx[i * 3 + 1] = 1 + i;
          mesh.idx[i * 3 + 2] = 1 + ((i + 1) % seg);
        }
        return mesh;
      }
      try {
        verts.shadowDisc = uploadMesh(buildShadowDisc());
      } catch (err) { /* non-fatal */ }

      function resize(dpr) {
        const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      }

      function setAttribs(prog, buf, stride, layout) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        for (let i = 0; i < layout.length; i++) {
          const l = layout[i];
          if (l.loc < 0) continue;
          gl.enableVertexAttribArray(l.loc);
          gl.vertexAttribPointer(l.loc, l.size, gl.FLOAT, false, stride, l.offset);
        }
      }

      function render(sim, view, camState) {
        const w = canvas.width, hgt = canvas.height;
        gl.viewport(0, 0, w, hgt);
        gl.clearColor(0.62, 0.72, 0.84, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        const cam = cameraPose(sim, view, camState || {});
        const proj = m4perspective((cam.fov || 56) * DEG, w / Math.max(1, hgt), 0.12, 2400);
        const viewM = m4lookAt(cam.eye, cam.target, cam.up);
        const viewProj = m4mul(proj, viewM);
        const sunDir = vnorm(v3(0.42, 0.72, 0.55));
        const sunCol = [1.06, 1.0, 0.92];
        const fogNear = 260, fogFar = 1500;

        /* ---- sky ---- */
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.useProgram(skyProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
        gl.enableVertexAttribArray(skyLoc.pos);
        gl.vertexAttribPointer(skyLoc.pos, 2, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(skyLoc.invViewProj, false, new Float32Array(m4invert(viewProj)));
        gl.uniform3fv(skyLoc.camPos, new Float32Array([cam.eye.x, cam.eye.y, cam.eye.z]));
        gl.uniform3fv(skyLoc.sunDir, new Float32Array([sunDir.x, sunDir.y, sunDir.z]));
        gl.uniform3fv(skyLoc.skyTop, new Float32Array(PAL.skyTop));
        gl.uniform3fv(skyLoc.horizon, new Float32Array(PAL.skyHorizon));
        gl.uniform3fv(skyLoc.haze, new Float32Array([0.70, 0.78, 0.86]));
        gl.uniform1f(skyLoc.cloud, view.cloud === undefined ? 1.0 : view.cloud);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);

        /* ---- ground ---- */
        gl.useProgram(litProg);
        gl.uniformMatrix4fv(litLoc.proj, false, new Float32Array(proj));
        gl.uniformMatrix4fv(litLoc.view, false, new Float32Array(viewM));
        gl.uniformMatrix4fv(litLoc.model, false, new Float32Array(m4identity()));
        gl.uniformMatrix3fv(litLoc.normalMat, false, new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]));
        gl.uniform3fv(litLoc.camPos, new Float32Array([cam.eye.x, cam.eye.y, cam.eye.z]));
        gl.uniform3fv(litLoc.sunDir, new Float32Array([sunDir.x, sunDir.y, sunDir.z]));
        gl.uniform3fv(litLoc.sunCol, new Float32Array(sunCol));
        gl.uniform3fv(litLoc.skyTop, new Float32Array(PAL.skyTop));
        gl.uniform3fv(litLoc.haze, new Float32Array([0.70, 0.78, 0.86]));
        gl.uniform3fv(litLoc.fogColor, new Float32Array(PAL.fog));
        gl.uniform1f(litLoc.fogNear, fogNear);
        gl.uniform1f(litLoc.fogFar, fogFar);
        gl.uniform1f(litLoc.alpha, 1);
        gl.uniform1f(litLoc.mode, 2);
        gl.uniform1f(litLoc.time, sim.time);
        gl.uniform1f(litLoc.starMask, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, groundBuf);
        gl.enableVertexAttribArray(litLoc.pos);
        gl.vertexAttribPointer(litLoc.pos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, groundNrm);
        gl.enableVertexAttribArray(litLoc.nrm);
        gl.vertexAttribPointer(litLoc.nrm, 3, gl.FLOAT, false, 0, 0);
        gl.disableVertexAttribArray(litLoc.col);
        gl.vertexAttrib3f(litLoc.col, 1, 1, 1);
        gl.disableVertexAttribArray(litLoc.gls);
        gl.vertexAttrib1f(litLoc.gls, 0.05);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, groundIdx);
        gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);

        /* ---- the aircraft ---- */
        gl.uniform1f(litLoc.mode, 0);

        /* contact shadow first: a dark disc projected along the sun direction */
        if (verts.shadowDisc && sim.pos.y > KEEL_DROP + 0.4) {
          const alt = sim.pos.y - KEEL_DROP;
          const sx = -sunDir.x / Math.max(0.45, sunDir.y) * alt;
          const sz = -sunDir.z / Math.max(0.45, sunDir.y) * alt;
          const sc = 1.05 + alt * 0.03;
          const shadowMat = m4mul(m4translate(v3(sim.pos.x + sx, 0.035, sim.pos.z + sz)), m4scale(v3(sc, 1, sc * 1.35)));
          gl.uniformMatrix4fv(litLoc.model, false, new Float32Array(shadowMat));
          gl.uniformMatrix3fv(litLoc.normalMat, false, new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]));
          gl.uniform1f(litLoc.starMask, 0);
          gl.uniform1f(litLoc.alpha, clamp(0.34 - alt * 0.006, 0.04, 0.34));
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.disable(gl.CULL_FACE);
          const sd = verts.shadowDisc;
          setAttribs(litProg, sd.vbo, 10 * 4, [
            { loc: litLoc.pos, size: 3, offset: 0 },
            { loc: litLoc.nrm, size: 3, offset: 12 },
            { loc: litLoc.col, size: 3, offset: 24 },
            { loc: litLoc.gls, size: 1, offset: 36 },
          ]);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sd.ibo);
          gl.drawElements(gl.TRIANGLES, sd.count, gl.UNSIGNED_SHORT, 0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
          gl.uniform1f(litLoc.alpha, 1);
        }

        const bodyMat = m4fromQuatPos(sim.quat, sim.pos);
        /* the two elevator panels are separate pieces: hinge them on the axis
         * the packer fitted through the gap */
        const parts = [];
        parts.push({ key: 'body', local: m4identity(), twoSided: true });
        /* every surface that came with a hinge rotates: the elevator panels on
         * the elevator channel (mechanically linked) and the rudder on its own */
        /* all hinge axes point spanwise (+X) for the elevators and up (+Y) for
         * the rudder, so one command moves the whole linked pair the same way:
         * pulling the stick lifts every elevator trailing edge */
        const eleAngle = -(sim.servo.elevator || 0) * DEG;
        const rudAngle = (sim.servo.rudder || 0) * DEG;
        for (const key in verts) {
          if (key === 'body' || key === 'shadowDisc') continue;
          if (key === 'propF' || key === 'propR') continue;
          const h = HINGE[key];
          if (!h) continue;
          const isRudder = key.indexOf('rudder') >= 0;
          parts.push({ key: key, local: hingeMatrix(h, isRudder ? rudAngle : eleAngle), twoSided: true });
        }

        /* coaxial pair: same rpm, opposite handedness, so the torques cancel */
        const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
        const dtSpin = camState._spinT ? Math.min(0.06, nowSec - camState._spinT) : 0.016;
        camState._spinT = nowSec;
        const rpm = Math.min(2600, Math.max(0, sim.rpmF || 0));   // cap so the blades do not strobe
        camState.propPhase = ((camState.propPhase || 0) + (rpm / 60) * Math.PI * 2 * dtSpin) % (Math.PI * 2);
        if (verts.propF) {
          parts.push({ key: 'propF', local: spinAbout(PROP.frontZ, camState.propPhase), twoSided: true });
        }
        if (verts.propR) {
          parts.push({ key: 'propR', local: spinAbout(PROP.rearZ, -camState.propPhase), twoSided: true });
        }

        /* ---- vegetation: a scatter of trees and bushes on the inland side */
        if (TREES.length) {
          for (let i = 0; i < TREES.length; i++) {
            const t = TREES[i];
            const key = t.kind === 'bush' ? 'treeBush' : (t.kind === 'blossom' ? 'treeBlossom' : 'treeTree');
            const mat = m4mul(m4translate(v3(t.x, 0, t.z)),
                              m4mul(m4rotY(t.rot), m4scale(v3(t.w, t.h, t.w))));
            parts.push({ key: key, model: mat });
          }
        }

        /* ---- seashells washed up along the beach -------------------------- */
        for (let i = 0; i < SHELLS.length; i++) {
          const s = SHELLS[i];
          const mat = m4mul(m4translate(v3(s.x, s.y, s.z)),
                            m4mul(m4rotY(s.rot), m4scale(v3(s.s, s.s, s.s))));
          parts.push({ key: 'shell' + s.c, model: mat, twoSided: true });
        }

        /* ---- centre of gravity: 10 cm ahead of the lift arrow, on the motor
         * axis (y = 0.13), drawn through the hull so it always reads ------ */
        const cgWorld = vadd(sim.pos, quatRotate(sim.quat, v3(0, 0.13, -0.20)));
        parts.push({ key: 'cgMark', model: m4translate(cgWorld), onTop: true, twoSided: true });

        /* ---- force arrows: world-space, semi-transparent, length ∝ magnitude */
        const labels = [];
        if (view.forces !== false && sim.forces) {
          const F = sim.forces;
          const q2 = sim.quat;
          const pen = 0.013;
          const put = function (key, dir, mag, alpha, origin, width, labelKey) {
            const len = clamp(mag * pen, 0.10, 2.6);
            if (!(len > 0.045)) return;
            const w = width || 1;
            if (labelKey) {
              labels.push({ key: labelKey, at: vadd(origin, vmul(dir, len * 1.12)) });
            }
            const up = v3(0, 1, 0);
            const axis = vcross(up, dir);
            const alen = vlen(axis);
            let rot;
            if (alen < 1e-4) {
              rot = dir.y >= 0 ? m4identity() : m4rotAxis(v3(1, 0, 0), Math.PI);
            } else {
              rot = m4rotAxis(vnorm(axis), Math.acos(clamp(vdot(up, dir), -1, 1)));
            }
            const scale = m4scale(v3(w, len, w));
            const mat = m4mul(m4translate(origin), m4mul(rot, scale));
            parts.push({ key: key, model: mat, alpha: alpha, twoSided: true });
          };
          const fwd = quatRotate(q2, v3(0, 0, -1));
          const right = quatRotate(q2, v3(1, 0, 0));
          const upB = quatRotate(q2, v3(0, 1, 0));
          /* anchors sit on the aircraft's centreline, clear of the hull:
           * +Y is up, -Z is the nose, and the motors turn about y = 0.13 */
          const anchor = function (lx, ly, lz) {
            return vadd(sim.pos, quatRotate(q2, v3(lx, ly, lz)));
          };
          labels.push({ key: 'cg', at: vadd(cgWorld, v3(0, 0.12, 0)) });
          /* lift: 20 cm behind the CG marker, above the deck */
          put('arrowLift', upB, Math.abs(F.lift), 0.42, anchor(0, 0.40, 0.0), 1, 'lift');
          /* thrust: on the motor axis, ahead of the prop discs */
          put('arrowThrust', fwd, Math.abs(F.thrust), 0.55, anchor(0, 0.13, -1.30), 1, 'thrust');
          const vlen2 = vlen(sim.vel);
          if (vlen2 > 0.5) {
            /* drag: same motor axis, drawn from behind the tail so it stays clear */
            const back = vmul(vnorm(sim.vel), -1);
            put('arrowDrag', back, Math.abs(F.drag), 0.42, anchor(0, 0.13, 1.10), 1, 'drag');
          }
          if (Math.abs(F.side) > 1) {
            put('arrowSide', vmul(right, Math.sign(F.side)), Math.abs(F.side), 0.42, anchor(0, 0.62, -0.05), 1, 'side');
          }
          /* the force each control surface generates, drawn on the surface */
          if (Math.abs(F.elev || 0) > 0.5) {
            const dir = vmul(upB, Math.sign(F.elev));
            put('arrowElev', dir, Math.abs(F.elev), 0.55, anchor(-0.45, -0.05, 0.50), 0.40, 'elev');
            put('arrowElev', dir, Math.abs(F.elev), 0.55, anchor(0.45, -0.05, 0.50), 0.40, '');
          }
          if (Math.abs(F.rud || 0) > 0.5) {
            const dir = vmul(right, Math.sign(F.rud));
            put('arrowRud', dir, Math.abs(F.rud), 0.55, anchor(0, 0.22, 0.86), 0.40, 'rud');
          }
        }

        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          const v = verts[part.key];
          if (!v) continue;
          const model = part.model || m4mul(bodyMat, part.local || m4identity());
          gl.uniformMatrix4fv(litLoc.model, false, new Float32Array(model));
          gl.uniformMatrix3fv(litLoc.normalMat, false, new Float32Array(m4normalMat(model)));
          gl.uniform1f(litLoc.starMask, part.starMask || 0);
          const alpha = part.alpha === undefined ? 1 : part.alpha;
          if (part.onTop) gl.disable(gl.DEPTH_TEST);
          if (part.twoSided) gl.disable(gl.CULL_FACE);
          if (alpha < 1) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.disable(gl.CULL_FACE);
          }
          gl.uniform1f(litLoc.alpha, alpha);
          setAttribs(litProg, v.vbo, 10 * 4, [
            { loc: litLoc.pos, size: 3, offset: 0 },
            { loc: litLoc.nrm, size: 3, offset: 12 },
            { loc: litLoc.col, size: 3, offset: 24 },
            { loc: litLoc.gls, size: 1, offset: 36 },
          ]);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, v.ibo);
          gl.drawElements(gl.TRIANGLES, v.count, gl.UNSIGNED_SHORT, 0);
          if (alpha < 1) {
            gl.disable(gl.BLEND);
          }
          if (part.onTop) gl.enable(gl.DEPTH_TEST);
          gl.enable(gl.CULL_FACE);
        }
        gl.disable(gl.CULL_FACE);

        /* ---- smoke ---- */
        if (view.smoke && view.smoke.length) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.useProgram(smokeProg);
          gl.uniformMatrix4fv(smokeLoc.proj, false, new Float32Array(proj));
          gl.uniformMatrix4fv(smokeLoc.view, false, new Float32Array(viewM));
          const camRight = vnorm(vcross(vsub(cam.target, cam.eye), cam.up));
          const camUp = vnorm(vcross(camRight, vsub(cam.target, cam.eye)));
          gl.uniform3fv(smokeLoc.right, new Float32Array([camRight.x, camRight.y, camRight.z]));
          gl.uniform3fv(smokeLoc.up, new Float32Array([camUp.x, camUp.y, camUp.z]));
          gl.uniform1f(smokeLoc.fogNear, fogNear);
          gl.uniform1f(smokeLoc.fogFar, fogFar);
          gl.uniform3fv(smokeLoc.colorA, new Float32Array([0.92, 0.10, 0.12]));
          gl.uniform3fv(smokeLoc.colorB, new Float32Array([1.00, 0.42, 0.40]));
          gl.uniform3fv(smokeLoc.fogColor, new Float32Array(PAL.fog));

          const puffs = view.smoke;
          const n = Math.min(puffs.length, SMOKE_MAX);
          let k = 0;
          const quad = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
          for (let i = 0; i < n; i++) {
            const s = puffs[i];
            for (let j = 0; j < 6; j++) {
              smokeData[k++] = s.x; smokeData[k++] = s.y; smokeData[k++] = s.z;
              smokeData[k++] = quad[j][0]; smokeData[k++] = quad[j][1];
              smokeData[k++] = s.a; smokeData[k++] = s.r;
            }
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, smokeVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, smokeData.subarray(0, k));
          gl.enableVertexAttribArray(smokeLoc.pos);
          gl.vertexAttribPointer(smokeLoc.pos, 3, gl.FLOAT, false, 7 * 4, 0);
          gl.enableVertexAttribArray(smokeLoc.uv);
          gl.vertexAttribPointer(smokeLoc.uv, 2, gl.FLOAT, false, 7 * 4, 12);
          gl.enableVertexAttribArray(smokeLoc.alpha);
          gl.vertexAttribPointer(smokeLoc.alpha, 1, gl.FLOAT, false, 7 * 4, 20);
          gl.enableVertexAttribArray(smokeLoc.size);
          gl.vertexAttribPointer(smokeLoc.size, 1, gl.FLOAT, false, 7 * 4, 24);
          gl.drawArrays(gl.TRIANGLES, 0, (k / 7) | 0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }

        /* project the collected anchors to screen space for the HTML labels */
        if (labels.length) {
          const mvp = m4mul(proj, viewM);
          const dw = gl.drawingBufferWidth || 1, dh = gl.drawingBufferHeight || 1;
          for (let i = 0; i < labels.length; i++) {
            const p3 = labels[i].at;
            const cx = mvp[0] * p3.x + mvp[4] * p3.y + mvp[8] * p3.z + mvp[12];
            const cy = mvp[1] * p3.x + mvp[5] * p3.y + mvp[9] * p3.z + mvp[13];
            const cw = mvp[3] * p3.x + mvp[7] * p3.y + mvp[11] * p3.z + mvp[15];
            if (cw > 0.05) {
              labels[i].x = (cx / cw * 0.5 + 0.5) * dw;
              labels[i].y = (1 - (cy / cw * 0.5 + 0.5)) * dh;
              labels[i].ok = true;
            } else {
              labels[i].ok = false;
            }
          }
        }
        return { camera: cam, drawCalls: parts.length, labels: labels };
      }

      /* rotation about an arbitrary axis through a point */
      function m4rotAxis(axis, angle) {
        const a = vnorm(axis);
        const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
        const x = a.x, y = a.y, z = a.z;
        return [
          t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
          t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
          t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
          0, 0, 0, 1,
        ];
      }

      /** Spin a propeller about the body Z axis through its hub. */
      function spinAbout(hubZ, angle) {
        const hub = v3(0, PROP.hubY, hubZ);
        return m4mul(m4translate(hub), m4mul(m4rotAxis(v3(0, 0, 1), angle), m4translate(v3(-hub.x, -hub.y, -hub.z))));
      }

      function hingeMatrix(hinge, angle) {
        const p = hinge.point || hinge.pivot;
        const neg = m4translate(v3(-p.x, -p.y, -p.z));
        return m4mul(m4translate(p), m4mul(m4rotAxis(hinge.axis, angle), neg));
      }

      return {
        ok: true,
        gl: gl,
        render: render,
        resize: resize,
        cameraPose: cameraPose,
        dispose: function () {},
      };
    }

    /* Reference frames used by the HUD overlay */
    /* no onboard cameras: a chase view, a spectator standing on the runway
     * tracking the aircraft, and a free orbit around it */
    const VIEW_MODES = ['chase', 'spectator', 'orbit'];
    const VIEW_LABEL = { chase: 'view.chase', spectator: 'view.spectator', orbit: 'view.orbit' };

﻿﻿    /* ================================================================== *
     * 7. Panel UI — built around the motion logic, not the trim details.
     * ================================================================== */
    const ReactBase = (React && React.Component) ? React.Component : (function () {
      function Base(props) { this.props = props || {}; this.state = {}; }
      Base.prototype.setState = function (patch) { this.state = Object.assign({}, this.state, patch); };
      Base.prototype.render = function () { return null; };
      return Base;
    })();

    class ErrorBoundary extends ReactBase {
      constructor(props) {
        super(props);
        this.state = { err: null };
      }
      static getDerivedStateFromError(err) {
        return { err: String(err && (err.stack || err.message) || err) };
      }
      componentDidCatch(err) {
        if (window.console && console.error) console.error('[flying-sailboat] panel crashed', err);
      }
      render() {
        if (this.state.err) {
          return h('div', { className: 'fb-root' },
            h('style', null, CSS),
            h('div', { className: 'fb-shell' },
              h('header', { className: 'fb-header' },
                h('div', { className: 'fb-title' }, T('crash.title')),
                h('div', { className: 'fb-sub' }, BUILD_TAG)),
              h('div', { className: 'fb-crash' },
                h('pre', { className: 'fb-crash-body' }, String(this.state.err)))),
          );
        }
        return this.props.children;
      }
    }

    const STORE_KEY_PARAMS = 'dsh.flyingSailboat.params.v2';
    const STORE_KEY_DEFAULTS = 'dsh.flyingSailboat.defaults.v2';
    const STORE_KEY_META = 'dsh.flyingSailboat.meta.v2';

    function loadSavedParams() {
      const out = {};
      try {
        const raw = window.localStorage.getItem(STORE_KEY_PARAMS);
        if (raw) {
          const p = JSON.parse(raw);
          for (const k in DEFAULT_PARAMS) {
            if (typeof p[k] === 'number' && isFinite(p[k])) out[k] = p[k];
          }
        }
      } catch (err) { /* ignore */ }
      return out;
    }
    function saveParams(params) {
      try { window.localStorage.setItem(STORE_KEY_PARAMS, JSON.stringify(params)); } catch (err) { /* ignore */ }
    }
    function loadDefaultParams() {
      try {
        const raw = window.localStorage.getItem(STORE_KEY_DEFAULTS);
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (!obj || !obj.values) return null;
        return obj;
      } catch (err) { return null; }
    }
    function saveDefaultParams(params) {
      const rec = { at: new Date().toISOString(), values: Object.assign({}, params) };
      try { window.localStorage.setItem(STORE_KEY_DEFAULTS, JSON.stringify(rec)); } catch (err) { /* ignore */ }
      return rec;
    }
    function defaultSavedAt() {
      const rec = loadDefaultParams();
      return rec ? rec.at : null;
    }
    function loadMeta() {
      try {
        const raw = window.localStorage.getItem(STORE_KEY_META);
        return raw ? JSON.parse(raw) : {};
      } catch (err) { return {}; }
    }
    function saveMeta(patch) {
      const meta = loadMeta();
      const next = Object.assign({}, meta, patch);
      try { window.localStorage.setItem(STORE_KEY_META, JSON.stringify(next)); } catch (err) { /* ignore */ }
      return next;
    }

    function fmtFixed(v, d) {
      if (!isFinite(v)) return '--';
      return v.toFixed(d);
    }

    /* ---- building blocks ---------------------------------------------- */
    function Section(props) {
      return h('section', { className: 'fb-sec' },
        h('div', { className: 'fb-sec-title' }, props.title),
        props.hint ? h('div', { className: 'fb-sec-hint' }, props.hint) : null,
        h('div', { className: 'fb-sec-body' }, props.children));
    }

    function Kv(props) {
      return h('div', { className: 'fb-kv' },
        h('span', { className: 'fb-kv-k' }, props.k),
        h('span', { className: 'fb-kv-v' }, props.v),
        props.u ? h('span', { className: 'fb-kv-u' }, props.u) : null);
    }

    function Bar(props) {
      const pct = clamp((props.value - (props.min || 0)) / ((props.max || 1) - (props.min || 0)), 0, 1);
      const left = props.negative ? Math.min(pct, 0.5) : 0;
      const width = props.negative ? Math.abs(pct - 0.5) : pct;
      return h('div', { className: 'fb-bar' },
        props.negative ? h('i', { className: 'fb-bar-mid' }) : null,
        h('b', {
          style: {
            left: (left * 100) + '%',
            width: (width * 100) + '%',
            background: props.color || 'rgba(126, 232, 214, .55)',
          },
        }));
    }

    function Slider(props) {
      const spec = props.spec;
      const value = props.value;
      const pct = clamp((value - spec.min) / (spec.max - spec.min), 0, 1);
      return h('div', { className: 'fb-slider' },
        h('div', { className: 'fb-slider-head' },
          h('span', { className: 'fb-slider-label' }, T('param.' + spec.key)),
          h('span', { className: 'fb-slider-val' }, fmtFixed(value, spec.digits) + (spec.unit ? ' ' + spec.unit : ''))),
        h('input', {
          type: 'range', min: spec.min, max: spec.max, step: spec.step, value: value,
          onChange: function (e) { props.onChange(Number(e.target.value)); },
          'aria-label': T('param.' + spec.key),
        }),
        h('div', { className: 'fb-slider-track' }, h('i', { style: { left: (pct * 100) + '%' } })));
    }

    function KeyRow(props) {
      return h('tr', null,
        h('td', { className: 'fb-k' }, T('help.k.' + props.k)),
        h('td', null, T('help.a.' + props.k)));
    }

    function StickPad(props) {
      const ref = React.useRef(null);
      const dragging = React.useRef(false);
      function pick(e) {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
        const y = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1, 1);
        props.onAxis(x, y);
      }
      function down(e) {
        dragging.current = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        pick(e);
      }
      function move(e) { if (dragging.current) pick(e); }
      function up() { dragging.current = false; props.onRelease && props.onRelease(); }
      const x = props.x || 0, y = props.y || 0;
      return h('div', { className: 'fb-pad-wrap' },
        h('div', {
          className: 'fb-pad', ref: ref,
          onPointerDown: down, onPointerMove: move, onPointerUp: up,
          onPointerCancel: up,
          onPointerLeave: function (e) { if (dragging.current) up(e); },
        },
        h('div', { className: 'fb-pad-cross-h' }),
        h('div', { className: 'fb-pad-cross-v' }),
        h('div', {
          className: 'fb-pad-dot',
          style: { left: ((x * 0.5 + 0.5) * 100) + '%', top: ((0.5 - y * 0.5) * 100) + '%' },
        })),
        h('div', { className: 'fb-pad-caption' }, props.caption));
    }

    /** The causal chain, with live numbers: rudder -> yaw -> sideslip -> roll. */
    function LogicChain(props) {
      const t = props.tele;
      const d = t.diag || { My: 0, Mz: 0, sideF: 0, sailRoll: 0, rudderRoll: 0, dihedralRoll: 0 };
      const row = function (label, value, unit, cls) {
        return h('div', { className: 'fb-chain-row' + (cls ? ' ' + cls : '') },
          h('span', { className: 'fb-chain-k' }, label),
          h('span', { className: 'fb-chain-v' }, value),
          h('span', { className: 'fb-chain-u' }, unit));
      };
      return h('div', { className: 'fb-chain' },
        h('div', { className: 'fb-chain-step' },
          h('div', { className: 'fb-chain-title' }, '1 · 方向舵'),
          row('舵量', fmtSigned(t.rudder, 0), '°'),
          row('偏航力矩', fmtSigned(d.My, 1), 'N·m')),
        h('div', { className: 'fb-chain-arrow' }, '→'),
        h('div', { className: 'fb-chain-step' },
          h('div', { className: 'fb-chain-title' }, '2 · 偏航'),
          row('偏航角速度', fmtSigned(t.yawRate, 0), '°/s'),
          row('侧滑角 β', fmtSigned(t.beta, 1), '°')),
        h('div', { className: 'fb-chain-arrow' }, '→'),
        h('div', { className: 'fb-chain-step' },
          h('div', { className: 'fb-chain-title' }, '3 · 帆面与上反'),
          row('帆面侧力', fmtSigned(d.sideF, 0), 'N'),
          row('帆面滚转', fmtSigned(d.sailRoll, 1), 'N·m'),
          row('上反滚转', fmtSigned(d.dihedralRoll, 1), 'N·m'),
          row('舵致滚转', fmtSigned(d.rudderRoll, 1), 'N·m')),
        h('div', { className: 'fb-chain-arrow' }, '→'),
        h('div', { className: 'fb-chain-step' },
          h('div', { className: 'fb-chain-title' }, '4 · 滚转与转弯'),
          row('滚转力矩', fmtSigned(d.Mz, 1), 'N·m'),
          row('滚转角速度', fmtSigned(t.rollRate, 0), '°/s'),
          row('坡度', fmtSigned(t.roll, 0), '°'),
          row('航向', fmtFixed(t.heading, 0), '°')));
    }

    /* ---- the panel ---------------------------------------------------- */
    function Panel() {
      const canvasRef = React.useRef(null);
      const stageRef = React.useRef(null);
      const simRef = React.useRef(null);
      const rendererRef = React.useRef(null);
      const camRef = React.useRef({ smoothEye: null, smoothT: 0.2, orbitYaw: 0.7, orbitPitch: 0.26, zoom: 1 });
      /* inverted pitch axis for pilots who fly "pull = nose up on the stick back" */
      const [invertPitch, setInvertPitch] = React.useState(function () { return !!loadMeta().invertPitch; });
      const [smokeOn, setSmokeOn] = React.useState(false);
      const [showForces, setShowForces] = React.useState(true);
      const showForcesRef = React.useRef(true);
      showForcesRef.current = showForces;
      const invertRef = React.useRef(invertPitch);
      invertRef.current = invertPitch;
      const heldRef = React.useRef({});
      const padRef = React.useRef({ throttle: 0, elevator: 0, rudder: 0 });
      const gamepadRef = React.useRef({ index: -1, axes: [0, 0, 0, 0], name: '' });
      const recRef = React.useRef({ on: false, rows: [], next: 0 });

      const [params, setParams] = React.useState(function () {
        return Object.assign({}, DEFAULT_PARAMS, loadSavedParams());
      });
      const paramsRef = React.useRef(params);
      paramsRef.current = params;

      const [view, setView] = React.useState(function () {
        // ?view=chase|spectator|orbit lets a screenshot or a link pick the camera
        const fromUrl = (function () {
          try {
            const m = /[?&]view=([a-z]+)/.exec(String(window.location.search || ''));
            return m && VIEW_MODES.indexOf(m[1]) >= 0 ? m[1] : null;
          } catch (err) { return null; }
        })();
        if (fromUrl) return fromUrl;
        const meta = loadMeta();
        return VIEW_MODES.indexOf(meta.view) >= 0 ? meta.view : 'chase';
      });
      const viewRef = React.useRef(view);
      viewRef.current = view;

      const [paused, setPaused] = React.useState(false);
      const pausedRef = React.useRef(paused);
      pausedRef.current = paused;

      const [tele, setTele] = React.useState(null);
      const [chans, setChans] = React.useState([]);
      const [recState, setRecState] = React.useState({ on: false, rows: 0 });
      const [glError, setGlError] = React.useState(null);
      const [pad, setPad] = React.useState({ throttle: 0, elevator: 0, rudder: 0 });
      const [gamepad, setGamepad] = React.useState({ index: -1, name: '', axes: [0, 0, 0, 0] });
      const [defaultsAt, setDefaultsAt] = React.useState(function () { return defaultSavedAt(); });

      function cycleView() {
        setView(function (prev) {
          const i = VIEW_MODES.indexOf(prev);
          const next = VIEW_MODES[(i + 1) % VIEW_MODES.length];
          saveMeta({ view: next });
          return next;
        });
      }

      React.useEffect(function () {
        const sim = createSim(paramsRef.current);
        simRef.current = sim;
        const canvas = canvasRef.current;
        const R = canvas ? createRenderer(canvas) : { ok: false, error: 'no canvas' };
        rendererRef.current = R;
        if (!R.ok) setGlError(R.error || 'webgl unavailable');

        function layout() {
          const el = stageRef.current;
          if (!el || !canvas) return;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const w = Math.max(1, Math.floor(el.clientWidth * dpr));
          const hh = Math.max(1, Math.floor(el.clientHeight * dpr));
          if (canvas.width !== w || canvas.height !== hh) {
            canvas.width = w;
            canvas.height = hh;
          }
        }
        layout();
        const ro = (typeof ResizeObserver === 'function') ? new ResizeObserver(layout) : null;
        if (ro && stageRef.current) ro.observe(stageRef.current);
        window.addEventListener('resize', layout);

        /* the force arrows are labelled with HTML so the text always faces the
         * screen: one absolutely positioned span per label, moved every frame */
        const LABELS = [
          { key: 'cg', text: '重心', color: '#ff6b6b' },
          { key: 'lift', text: '升力', color: '#5af28c' },
          { key: 'thrust', text: '推力', color: '#ff941f' },
          { key: 'drag', text: '阻力', color: '#5aaeff' },
          { key: 'side', text: '侧力', color: '#f452c7' },
          { key: 'elev', text: '升降舵', color: '#8debff' },
          { key: 'rud', text: '方向舵', color: '#d9f23f' },
        ];
        const labelEls = [];
        let labelLayer = null;
        if (stageRef.current) {
          labelLayer = document.createElement('div');
          labelLayer.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
          stageRef.current.appendChild(labelLayer);
          for (let i = 0; i < LABELS.length; i++) {
            const el = document.createElement('span');
            el.textContent = LABELS[i].text;
            el.style.cssText = 'position:absolute;left:0;top:0;transform:translate(-50%,-50%);' +
              'font:600 11px/1 system-ui,sans-serif;letter-spacing:.04em;padding:1px 5px;border-radius:4px;' +
              'background:rgba(6,12,16,.55);color:' + LABELS[i].color + ';white-space:nowrap;' +
              'text-shadow:0 1px 2px rgba(0,0,0,.75);display:none';
            labelLayer.appendChild(el);
            labelEls.push(el);
          }
        }
        function updateLabels(labels) {
          if (!labelLayer) return;
          labelLayer.style.display = showForcesRef.current ? '' : 'none';
          for (let i = 0; i < labelEls.length; i++) {
            labelEls[i].style.display = 'none';
          }
          if (!showForcesRef.current || !labels) return;
          const w = (stageRef.current && stageRef.current.clientWidth) || 1;
          const h = (stageRef.current && stageRef.current.clientHeight) || 1;
          const cw = canvas && canvas.width ? canvas.width : w;
          const ch = canvas && canvas.height ? canvas.height : h;
          for (let i = 0; i < labels.length; i++) {
            const L = labels[i];
            const idx = LABELS.findIndex(function (x) { return x.key === L.key; });
            if (idx < 0 || !L.ok) continue;
            const el = labelEls[idx];
            el.style.display = '';
            el.style.left = ((L.x / cw) * w).toFixed(1) + 'px';
            el.style.top = ((L.y / ch) * h).toFixed(1) + 'px';
          }
        }

        let raf = 0;
        let last = 0;
        let uiAcc = 0;

        function frame(tms) {
          raf = requestAnimationFrame(frame);
          const now = tms / 1000;
          if (!last) last = now;
          const dt = Math.min(0.05, Math.max(0, now - last));
          last = now;

          const v = viewRef.current;
          const p = pausedRef.current;
          const s = simRef.current;
          if (!s) return;

          /* a real RC transmitter enumerates as a standard gamepad */
          const gp = gamepadRef.current;
          let padState = null;
          try {
            const pads = navigator.getGamepads ? navigator.getGamepads() : [];
            let found = null;
            for (let i = 0; i < pads.length; i++) {
              if (pads[i] && pads[i].connected) { found = pads[i]; break; }
            }
            if (found) {
              gp.index = found.index;
              gp.axes = found.axes ? Array.prototype.slice.call(found.axes, 0, 8) : [];
              gp.name = found.id;
              const but = found.buttons || [];
              const trig = function (i) {
                const b = but[i];
                if (!b) return 0;
                if (typeof b.value === 'number') return clamp(b.value, 0, 1);
                return b.pressed ? 1 : 0;
              };
              padState = {
                rudder: clamp(gp.axes[0] || 0, -1, 1),
                elevator: clamp(-(gp.axes[1] || 0), -1, 1),
                /* LT = slow down, RT = speed up */
                lt: trig(6),
                rt: trig(7),
                rb: !!(but[5] && (but[5].pressed || (but[5].value || 0) > 0.5)),
                /* right stick looks around, same as dragging with the mouse */
                camX: clamp(gp.axes[2] || 0, -1, 1),
                camY: clamp(gp.axes[3] || 0, -1, 1),
                start: !!(but[9] && (but[9].pressed || (but[9].value || 0) > 0.5)),
              };
              /* Start button toggles pause on the press edge only */
              if (padState.start && !gp.startPrev) {
                setPaused(function (prev) { return !prev; });
              }
              gp.startPrev = padState.start;
              if (padState.rb && !gp.rbPrev && simRef.current) {
                simRef.current.smokeOn = !simRef.current.smokeOn;
                setSmokeOn(simRef.current.smokeOn);
              }
              gp.rbPrev = padState.rb;
            } else {
              gp.index = -1;
              gp.name = '';
              gp.startPrev = false;
              gp.rbPrev = false;
            }
          } catch (err) { /* ignore */ }

          if (!p) {
            const held = heldRef.current;
            const stick = padRef.current;
            let thr = stick.throttle;
            let ele = stick.elevator;
            let rud = stick.rudder;
            if (held.w || held.up) ele = 1;
            if (held.s || held.down) ele = -1;
            if (held.a || held.left) rud = -1;
            if (held.d || held.right) rud = 1;
            /* Shift feeds throttle in, Space pulls it back - the only throttle keys */
            if (held.shift) { thr = clamp(thr + dt * 0.6, 0, 1); stick.throttle = thr; }
            if (held.space) { thr = clamp(thr - dt * 0.6, 0, 1); stick.throttle = thr; }
            if (padState) {
              /* self-centring throttle: the triggers deflect it away from 50 %,
               * and letting go springs it back to 50 % again. The slew limit
               * keeps the change smooth instead of a step. */
              const target = clamp(0.5 + (padState.rt - padState.lt) * 0.5, 0, 1);
              const slew = 1.6 * dt;
              const diff = clamp(target - thr, -slew, slew);
              if (Math.abs(diff) > 1e-5) {
                thr = clamp(thr + diff, 0, 1);
                stick.throttle = thr;
              }
              ele = Math.abs(padState.elevator) < 0.04 ? 0 : padState.elevator;
              rud = Math.abs(padState.rudder) < 0.04 ? 0 : padState.rudder;

              /* right stick orbits the camera exactly like a mouse drag does */
              const camX = clamp(padState.camX || 0, -1, 1);
              const camY = clamp(padState.camY || 0, -1, 1);
              if (Math.abs(camX) > 0.08 || Math.abs(camY) > 0.08) {
                camRef.current.dragYaw = (camRef.current.dragYaw || 0) - camX * dt * 2.4;
                camRef.current.dragPitch = clamp((camRef.current.dragPitch || 0) + camY * dt * 1.5, -0.75, 1.25);
              }

            }
            s.input.throttle = thr;
            s.input.elevator = invertRef.current ? -ele : ele;
            s.input.rudder = rud;
            stepSim(s, dt * paramsRef.current.timeScale);
          }

          if (R.ok && canvas) {
            const frame = R.render(s, { mode: v, smoke: s.smoke || [], forces: showForcesRef.current }, camRef.current);
          updateLabels(frame && frame.labels);
          }

          const rec = recRef.current;
          if (rec.on && !p) {
            while (s.time >= rec.next) {
              rec.rows.push(csvRow(s));
              rec.next += 0.02;
              if (rec.rows.length > 30000) rec.on = false;
            }
          }

          uiAcc += dt;
          if (uiAcc > 0.08) {
            uiAcc = 0;
            setTele(telemetry(s));
            setChans(channelList(s));
            if (rec.on) setRecState({ on: true, rows: rec.rows.length });
            setPad({ throttle: s.input.throttle, elevator: s.input.elevator, rudder: s.input.rudder });
            if (gp.index >= 0 || gamepad.index >= 0) {
              setGamepad({ index: gp.index, name: gp.name || '', axes: gp.axes.slice(0, 4) });
            } else if (gamepad.index >= 0) {
              setGamepad({ index: -1, name: '', axes: [0, 0, 0, 0] });
            }
          }
        }
        raf = requestAnimationFrame(frame);

        /* ---- keyboard ---- */
        const KEYNAMES = ['w', 's', 'a', 'd', 'v', 'p', 'h', 'n', 'y', 'i', 'l'];
        function keyName(e) {
          const k = (e.key || '').toLowerCase();
          if (k === ' ') return 'space';
          if (k === 'arrowdown') return 'down';
          if (k === 'arrowup') return 'up';
          if (k === 'arrowleft') return 'left';
          if (k === 'arrowright') return 'right';
          if (k === 'shift') return 'shift';
          return KEYNAMES.indexOf(k) >= 0 ? k : null;
        }
        function typingTarget() {
          const a = document.activeElement;
          if (!a) return false;
          const tag = String(a.tagName || '').toLowerCase();
          return tag === 'input' || tag === 'textarea' || tag === 'select' || a.isContentEditable;
        }
        function panelVisible() {
          const el = stageRef.current;
          if (!el) return false;
          const r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 40;
        }
        function cycleViewInEffect() { cycleView(); }
        function onKeyDown(e) {
          if (typingTarget() || !panelVisible()) return;
          const k = keyName(e);
          if (!k) return;
          if (e.preventDefault) e.preventDefault();
          heldRef.current[k] = true;
          if (k === 'v') {
            cycleViewInEffect();
          } else if (k === 'l') {
            setShowForces(function (prev) { return !prev; });
          } else if (k === 'i') {
            if (simRef.current) {
              simRef.current.smokeOn = !simRef.current.smokeOn;
              setSmokeOn(simRef.current.smokeOn);
            }
          } else if (k === 'y') {
            setInvertPitch(function (prev) {
              const next = !prev;
              invertRef.current = next;
              saveMeta({ invertPitch: next });
              return next;
            });
          } else if (k === 'p') {
            setPaused(function (prev) { return !prev; });
          } else if (k === 'h') {
            if (simRef.current) levelOut(simRef.current);
          } else if (k === 'n') {
            if (simRef.current) {
              respawn(simRef.current);
              recRef.current = { on: false, rows: [], next: 0 };
              setRecState({ on: false, rows: 0 });
            }
          }
        }
        function onKeyUp(e) {
          const k = keyName(e);
          if (!k) return;
          heldRef.current[k] = false;
        }
        function onBlur() { heldRef.current = {}; }
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);

        /* drag the picture to look around: the offset is applied to the camera
         * as an orbit around the aircraft, so it works in every view. */
        let dragFrom = null;
        function onPointerDown(e) {
          if (e.button !== undefined && e.button !== 0) return;
          dragFrom = { x: e.clientX, y: e.clientY, yaw: camRef.current.dragYaw || 0, pitch: camRef.current.dragPitch || 0 };
          if (canvas.setPointerCapture && e.pointerId !== undefined) {
            try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          }
          stageRef.current && (stageRef.current.style.cursor = 'grabbing');
        }
        function onPointerMove(e) {
          if (!dragFrom) return;
          const dx = e.clientX - dragFrom.x;
          const dy = e.clientY - dragFrom.y;
          camRef.current.dragYaw = dragFrom.yaw - dx * 0.0075;
          camRef.current.dragPitch = clamp(dragFrom.pitch + dy * 0.0055, -0.75, 1.25);
        }
        function onPointerUp() {
          dragFrom = null;
          stageRef.current && (stageRef.current.style.cursor = 'grab');
        }
        function onDoubleClick() {
          camRef.current.dragYaw = 0;
          camRef.current.dragPitch = 0;
        }
        if (canvas) {
          canvas.addEventListener('pointerdown', onPointerDown);
          canvas.addEventListener('dblclick', onDoubleClick);
        }
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        if (stageRef.current) stageRef.current.style.cursor = 'grab';

        return function () {
          cancelAnimationFrame(raf);
          window.removeEventListener('resize', layout);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onBlur);
          if (canvas) {
            canvas.removeEventListener('pointerdown', onPointerDown);
            canvas.removeEventListener('dblclick', onDoubleClick);
          }
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
          if (labelLayer && labelLayer.parentNode) labelLayer.parentNode.removeChild(labelLayer);
          if (ro) ro.disconnect();
        };
      }, []);

      React.useEffect(function () {
        if (simRef.current) simRef.current.params = Object.assign({}, params);
        saveParams(params);
      }, [params]);

      function setParam(key, value) {
        setParams(function (prev) {
          const next = Object.assign({}, prev);
          next[key] = value;
          return next;
        });
      }

      function onThrottleStick(x, y) {
        padRef.current.rudder = x;
        padRef.current.throttle = clamp((y + 1) / 2, 0, 1);
      }
      function onPitchStick(x, y) {
        padRef.current.rudder = x;
        padRef.current.elevator = y;
      }

      const t = tele || {
        speed: 0, airspeed: 0, kmh: 0, alt: 0, vs: 0, heading: 0, pitch: 0, roll: 0,
        alpha: 0, beta: 0, gLoad: 1, throttle: 0, thrust: 0, rpm: 0, soc: 100,
        volts: 25.2, amps: 0, stall: 0, onGround: true, crashed: false,
        elevator: 0, rudder: 0, pitchRate: 0, yawRate: 0, rollRate: 0,
        diag: { Mx: 0, My: 0, Mz: 0, sideF: 0, sailRoll: 0, rudderRoll: 0, dihedralRoll: 0, qd: 0 },
      };

      const viewLabel = T(VIEW_LABEL[view] || 'view.chase');

      return h('div', { className: 'fb-root' },
        h('style', null, CSS),
        h('div', { className: 'fb-shell' },
          h('header', { className: 'fb-header' },
            h('div', { className: 'fb-head-main' },
              h('div', { className: 'fb-title' }, T('title')),
              h('div', { className: 'fb-sub' }, T('subtitle'))),
            h('div', { className: 'fb-head-right' },
              h('span', { className: 'fb-badge' }, T('badge.live')),
              paused ? h('span', { className: 'fb-badge fb-badge-warn' }, T('badge.paused')) : null,
          invertPitch ? h('span', { className: 'fb-badge' }, T('badge.invertY')) : null,
          smokeOn ? h('span', { className: 'fb-badge fb-badge-rec' }, T('badge.smoke')) : null,
              recState.on ? h('span', { className: 'fb-badge fb-badge-rec' }, T('badge.rec') + ' ' + recState.rows) : null,
              t.crashed ? h('span', { className: 'fb-badge fb-badge-bad' }, T('badge.crash')) : null,
              h('button', {
                className: 'fb-btn fb-btn-ghost',
                onClick: cycleView,
                title: T('view.toggleHint'),
              }, viewLabel))),

          h('div', { className: 'fb-body' },
            h('div', { className: 'fb-stage', ref: stageRef },
              glError ? h('div', { className: 'fb-fallback' },
                h('div', { className: 'fb-fallback-title' }, T('fallback.title')),
                h('div', { className: 'fb-fallback-body' }, T('fallback.body')),
                h('div', { className: 'fb-fallback-body' }, String(glError))) : null,
              h('canvas', { ref: canvasRef, className: 'fb-canvas' }),
              h('div', { className: 'fb-hud' },
                h('div', { className: 'fb-hud-row' },
                  h('span', { className: 'fb-hud-k' }, T('hud.speed')),
                  h('span', { className: 'fb-hud-v' }, fmtFixed(t.airspeed * 3.6, 0)),
                  h('span', { className: 'fb-hud-u' }, 'km/h'),
                  h('span', { className: 'fb-hud-k' }, T('hud.alt')),
                  h('span', { className: 'fb-hud-v' }, fmtFixed(t.alt, 1)),
                  h('span', { className: 'fb-hud-u' }, 'm'),
                  h('span', { className: 'fb-hud-k' }, T('hud.throttle')),
                  h('span', { className: 'fb-hud-v' }, fmtFixed(t.throttle * 100, 0)),
                  h('span', { className: 'fb-hud-u' }, '%'),
                  h('span', { className: 'fb-hud-k' }, T('hud.heading')),
                  h('span', { className: 'fb-hud-v' }, fmtFixed(t.heading, 0)),
                  h('span', { className: 'fb-hud-u' }, '°')),
                h('div', { className: 'fb-hud-row fb-hud-small' },
                  h('span', { className: 'fb-hud-k' }, 'α ' + fmtFixed(t.alpha, 1)),
                  h('span', { className: 'fb-hud-k' }, 'β ' + fmtFixed(t.beta, 1)),
                  h('span', { className: 'fb-hud-k' }, T('hud.roll') + ' ' + fmtFixed(t.roll, 0) + '°'),
                  h('span', { className: 'fb-hud-k' }, 'G ' + fmtFixed(t.gLoad, 2)),
                  h('span', { className: 'fb-hud-k' }, t.onGround ? T('hud.ground') : T('hud.air')))),
              t.stall > 0.25 ? h('div', { className: 'fb-warn' }, T('hud.stall')) : null,
              t.crashed ? h('div', { className: 'fb-warn fb-warn-bad' }, T('note.crash')) : null,
              h('div', { className: 'fb-stage-hint' }, T('note.axes'))),

            h('div', { className: 'fb-deck' },
              h(Section, { title: T('sec.logic'), hint: T('logic.hint') },
                h(LogicChain, { tele: t })),

              h(Section, { title: T('sec.flight') },
                h('div', { className: 'fb-kv-grid' },
                  h(Kv, { k: T('hud.speed'), v: fmtFixed(t.airspeed, 1), u: 'm/s' }),
                  h(Kv, { k: T('hud.alt'), v: fmtFixed(t.alt, 1), u: 'm' }),
                  h(Kv, { k: T('hud.vs'), v: fmtSigned(t.vs, 1), u: 'm/s' }),
                  h(Kv, { k: T('hud.pitch'), v: fmtSigned(t.pitch, 1), u: '°' }),
                  h(Kv, { k: T('hud.roll'), v: fmtSigned(t.roll, 1), u: '°' }),
                  h(Kv, { k: T('hud.heading'), v: fmtFixed(t.heading, 0), u: '°' }),
                  h(Kv, { k: T('hud.alpha'), v: fmtSigned(t.alpha, 1), u: '°' }),
                  h(Kv, { k: T('hud.beta'), v: fmtSigned(t.beta, 1), u: '°' }),
                  h(Kv, { k: T('hud.gload'), v: fmtFixed(t.gLoad, 2), u: 'g' }),
                  h(Kv, { k: T('hud.yawRate'), v: fmtSigned(t.yawRate, 0), u: '°/s' }),
                  h(Kv, { k: T('hud.rollRate'), v: fmtSigned(t.rollRate, 0), u: '°/s' }),
                  h(Kv, { k: T('hud.rate'), v: fmtSigned(t.pitchRate, 0), u: '°/s' }))),

              h(Section, { title: T('sec.stick') },
                h('div', { className: 'fb-stick-grid' },
                  h(StickPad, {
                    caption: T('stick.throttle') + ' / ' + T('stick.rudder'),
                    x: pad.rudder || 0,
                    y: pad.throttle * 2 - 1,
                    onAxis: onThrottleStick,
                  }),
                  h(StickPad, {
                    caption: T('stick.elevator') + ' / ' + T('stick.rudder'),
                    x: pad.rudder || 0,
                    y: pad.elevator || 0,
                    onAxis: onPitchStick,
                  })),
                h('div', { className: 'fb-note' }, T('stick.pad')),
                h('div', { className: 'fb-gp' },
                  h('span', { className: gamepad.index >= 0 ? 'fb-dot fb-dot-on' : 'fb-dot' }),
                  h('span', null, T('stick.gamepad') + ': ' + (gamepad.index >= 0 ? (gamepad.name || T('stick.gamepadFound')) : T('stick.gamepadNone'))),
                  gamepad.index < 0 ? h('span', { className: 'fb-note-inline' }, T('stick.gamepadHint')) : null)),

              h(Section, { title: T('sec.channels'), hint: T('ch.hint') },
                h('div', { className: 'fb-ch-head' },
                  h('span', null, ''),
                  h('span', null, ''),
                  h('span', null, '°'),
                  h('span', null, T('ch.head.us'))),
                (chans.length ? chans : SERVO_CHANNELS.map(function (c) {
                  return { id: c.id, nameKey: c.nameKey, act: 0, us: 1500, range: c.range };
                })).map(function (c) {
                  const isThr = c.id === 'throttle';
                  return h('div', { className: 'fb-ch-row', key: c.id },
                    h('span', { className: 'fb-ch-name' }, T(c.nameKey)),
                    h(Bar, {
                      value: isThr ? c.act : c.act + c.range,
                      min: 0, max: isThr ? 100 : c.range * 2,
                      negative: !isThr,
                      color: 'rgba(126, 232, 214, .62)',
                    }),
                    h('span', { className: 'fb-ch-val' }, fmtSigned(c.act, 0)),
                    h('span', { className: 'fb-ch-us' }, Math.round(c.us)));
                })),

              h(Section, { title: T('sec.env') },
                h('div', { className: 'fb-actions' },
                  h('button', {
                    className: 'fb-btn',
                    onClick: function () { setPaused(function (prev) { return !prev; }); },
                  }, paused ? T('btn.resume') : T('btn.pause')),
                  h('button', {
                    className: 'fb-btn',
                    onClick: function () { if (simRef.current) levelOut(simRef.current); },
                  }, T('btn.level')),
                  h('button', {
                    className: 'fb-btn',
                    onClick: cycleView,
                  }, T('btn.view')),
                  h('button', {
                    className: 'fb-btn',
                    onClick: function () {
                      setInvertPitch(function (prev) {
                        const next = !prev;
                        invertRef.current = next;
                        saveMeta({ invertPitch: next });
                        return next;
                      });
                    },
                  }, T(invertPitch ? 'btn.invertOn' : 'btn.invertOff')),
                  h('button', {
                    className: 'fb-btn',
                    onClick: function () {
                      if (!simRef.current) return;
                      respawn(simRef.current);
                      recRef.current = { on: false, rows: [], next: 0 };
                      setRecState({ on: false, rows: 0 });
                    },
                  }, T('btn.reset'))),
                h('div', { className: 'fb-note' }, T('note.sim'))),

              h(Section, { title: T('sec.record') },
                h('div', { className: 'fb-actions' },
                  h('button', {
                    className: 'fb-btn' + (recState.on ? ' fb-btn-on' : ''),
                    onClick: function () {
                      const rec = recRef.current;
                      if (rec.on) {
                        rec.on = false;
                        const csv = csvFromRecording(rec.rows);
                        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'flying-sailboat-' + Date.now() + '.csv';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
                        setRecState({ on: false, rows: rec.rows.length });
                      } else {
                        recRef.current = { on: true, rows: [], next: simRef.current ? simRef.current.time : 0 };
                        setRecState({ on: true, rows: 0 });
                      }
                    },
                  }, recState.on ? T('btn.stop') : T('btn.record'))),
                h('div', { className: 'fb-note' },
                  recState.on ? (T('rec.count') + ' ' + recState.rows + ' ' + T('rec.rows')) : T('rec.idle'))),

              h(Section, { title: T('sec.help') },
                h('table', { className: 'fb-keys' },
                  h('tbody', null,
                    h(KeyRow, { k: 'ws' }),
                    h(KeyRow, { k: 'ad' }),
                    h(KeyRow, { k: 'shift' }),
                    h(KeyRow, { k: 'space' }),
                    h(KeyRow, { k: 'v' }),
                    h(KeyRow, { k: 'y' }),
                    h(KeyRow, { k: 'i' }),
                    h(KeyRow, { k: 'l' }),
                    h(KeyRow, { k: 'p' }),
                    h(KeyRow, { k: 'h' }),
                    h(KeyRow, { k: 'n' })))),
              h('div', { className: 'fb-foot' }, T('foot.version') + ' ' + BUILD_TAG + ' · ' + viewLabel)),
          )));
    }

    function PanelRoot() {
      return h(ErrorBoundary, null, h(Panel));
    }

    /* Sidebar mark: a sailboat silhouette, sail and hull. */
    function Mark(props) {
      const size = (props && props.size) || 18;
      const active = !!(props && props.active);
      return h('svg', {
        viewBox: '0 0 36 36', width: size, height: size, 'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', {
        d: 'M19.4 4.2 L19.4 24.6 L8.6 24.6 Z',
        fill: active ? '#e9f6f2' : 'currentColor',
        opacity: active ? 1 : 0.82,
      }),
      h('path', {
        d: 'M21.4 8.6 L30.2 24.6 L21.4 24.6 Z',
        fill: active ? '#3ec9b4' : 'currentColor',
        opacity: active ? 0.95 : 0.5,
      }),
      h('path', {
        d: 'M5.4 27.4 L30.6 27.4 L26.4 31.6 L9.6 31.6 Z',
        fill: active ? '#c8343c' : 'currentColor',
        opacity: active ? 1 : 0.72,
      }));
    }

    const CSS = `
.fb-root, .fb-root * { box-sizing: border-box; }
.fb-root {
  --fb-teal: #3ec9b4;
  --fb-orange: #e5732a;
  height: 100%; min-height: 0; width: 100%;
  display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-layout, #14181c);
  color: var(--dsw-alias-label-primary, #e6eaee);
  font-size: 12px; line-height: 1.45;
  font-family: var(--dsw-font-sans, -apple-system, "Segoe UI", "Microsoft YaHei", system-ui, sans-serif);
  overflow: hidden;
}
.fb-shell { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.fb-header {
  flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between;
  gap: 12px; padding: 10px 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.09));
  background: var(--dsw-alias-bg-layer-1, #171c21);
}
.fb-head-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.fb-title { font-size: 14px; font-weight: 650; }
.fb-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary, #93a1ad); }
.fb-head-right { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.fb-badge {
  font-size: 10px; padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.12));
  color: var(--dsw-alias-label-secondary, #93a1ad); background: var(--dsw-alias-bg-layer-2, #1d242b);
  white-space: nowrap;
}
.fb-badge-warn { color: #e8c46a; border-color: rgba(232,196,106,.4); }
.fb-badge-rec { color: #ff8a95; border-color: rgba(255,138,149,.45); }
.fb-badge-bad { color: #ff7a7a; border-color: rgba(255,122,122,.5); }
.fb-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 386px; }
.fb-stage { position: relative; min-height: 0; overflow: hidden; background: #0d1114; border-right: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.08)); }
.fb-canvas { display: block; width: 100%; height: 100%; touch-action: none; }
.fb-hud {
  position: absolute; left: 12px; top: 12px; pointer-events: none;
  display: flex; flex-direction: column; gap: 3px;
  padding: 7px 10px; border-radius: 8px;
  background: rgba(8, 12, 15, .48); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
  border: 1px solid rgba(255,255,255,.08); font-variant-numeric: tabular-nums;
}
.fb-hud-row { display: flex; align-items: baseline; gap: 5px; }
.fb-hud-k { font-size: 9.5px; letter-spacing: .04em; color: rgba(230,240,245,.62); }
.fb-hud-v { font-size: 14px; font-weight: 650; color: #eaf6f3; }
.fb-hud-u { font-size: 9.5px; color: rgba(230,240,245,.52); margin-right: 7px; }
.fb-hud-small .fb-hud-k { font-size: 10px; color: rgba(230,240,245,.74); margin-right: 8px; }
.fb-warn {
  position: absolute; left: 50%; top: 16px; transform: translateX(-50%);
  padding: 4px 12px; border-radius: 6px; font-size: 11px; font-weight: 600;
  background: rgba(200, 52, 60, .82); color: #fff; letter-spacing: .04em; pointer-events: none;
}
.fb-warn-bad { background: rgba(120, 16, 20, .9); }
.fb-stage-hint {
  position: absolute; left: 12px; bottom: 10px; max-width: 66%;
  font-size: 10px; color: rgba(226,236,242,.66); pointer-events: none;
  text-shadow: 0 1px 3px rgba(0,0,0,.6);
}
.fb-fallback { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 8px; align-items: center; justify-content: center; padding: 24px; text-align: center; background: rgba(10,14,18,.94); z-index: 3; }
.fb-fallback-title { font-size: 14px; font-weight: 650; }
.fb-fallback-body { font-size: 11.5px; color: var(--dsw-alias-label-secondary, #93a1ad); max-width: 460px; }
.fb-deck { min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 10px 12px 18px; display: flex; flex-direction: column; gap: 10px; background: var(--dsw-alias-bg-layout, #14181c); }
.fb-sec { border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.08)); border-radius: 9px; background: var(--dsw-alias-bg-layer-1, #171c21); padding: 9px 10px 10px; }
.fb-sec-title { font-size: 9.5px; letter-spacing: .10em; text-transform: uppercase; color: var(--dsw-alias-label-secondary, #8e9ba7); margin-bottom: 5px; }
.fb-sec-hint { font-size: 10px; color: var(--dsw-alias-label-secondary, #8b98a4); margin-bottom: 7px; line-height: 1.45; }
.fb-sec-body { display: flex; flex-direction: column; gap: 7px; }
.fb-kv-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 12px; }
.fb-kv { display: flex; align-items: baseline; gap: 4px; min-width: 0; }
.fb-kv-k { font-size: 10.5px; color: var(--dsw-alias-label-secondary, #93a1ad); flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fb-kv-v { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.fb-kv-u { font-size: 9.5px; color: var(--dsw-alias-label-secondary, #93a1ad); }
/* the motion-logic chain */
.fb-chain { display: flex; align-items: stretch; gap: 4px; }
.fb-chain-step { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.fb-chain-title { font-size: 9px; letter-spacing: .06em; color: var(--fb-teal); margin-bottom: 2px; text-transform: uppercase; }
.fb-chain-row { display: flex; align-items: baseline; gap: 3px; font-variant-numeric: tabular-nums; }
.fb-chain-k { font-size: 9.5px; color: var(--dsw-alias-label-secondary, #8f9ca8); flex: 1 1 auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fb-chain-v { font-size: 11px; font-weight: 600; }
.fb-chain-u { font-size: 8.5px; color: var(--dsw-alias-label-secondary, #7d8a96); }
.fb-chain-arrow { flex: 0 0 10px; display: flex; align-items: center; justify-content: center; color: rgba(126,232,214,.55); font-size: 11px; }
.fb-stick-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.fb-pad-wrap { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.fb-pad { position: relative; width: 112px; height: 112px; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14)); background: radial-gradient(circle at 50% 45%, rgba(255,255,255,.05), rgba(0,0,0,.35)); touch-action: none; cursor: grab; }
.fb-pad-cross-h, .fb-pad-cross-v { position: absolute; background: rgba(255,255,255,.10); }
.fb-pad-cross-h { left: 8%; right: 8%; top: 50%; height: 1px; }
.fb-pad-cross-v { top: 8%; bottom: 8%; left: 50%; width: 1px; }
.fb-pad-dot { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; background: var(--fb-teal); box-shadow: 0 0 10px rgba(62,201,180,.65); pointer-events: none; }
.fb-pad-caption { font-size: 9.5px; color: var(--dsw-alias-label-secondary, #93a1ad); text-align: center; }
.fb-bar { position: relative; height: 5px; border-radius: 3px; overflow: hidden; background: rgba(255,255,255,.07); }
.fb-bar i { position: absolute; top: 0; height: 5px; }
.fb-bar b { position: absolute; top: 0; height: 5px; }
.fb-bar i.fb-bar-mid { left: 50%; width: 1px; background: rgba(255,255,255,.22); }
.fb-ch-head, .fb-ch-row { display: grid; grid-template-columns: 74px minmax(0, 1fr) 36px 44px; gap: 6px; align-items: center; }
.fb-ch-head { font-size: 9px; color: var(--dsw-alias-label-secondary, #93a1ad); text-transform: uppercase; letter-spacing: .06em; }
.fb-ch-head span:nth-child(3), .fb-ch-head span:nth-child(4) { text-align: right; }
.fb-ch-row { padding: 1px 0; }
.fb-ch-name { font-size: 10.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fb-ch-val, .fb-ch-us { font-size: 10px; text-align: right; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary, #a8b6c2); }
.fb-group { display: flex; flex-direction: column; gap: 4px; }
.fb-group-title { font-size: 9px; letter-spacing: .08em; text-transform: uppercase; color: var(--dsw-alias-label-secondary, #7f8d99); margin-top: 5px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.07)); padding-top: 6px; }
.fb-slider { display: flex; flex-direction: column; gap: 1px; }
.fb-slider-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.fb-slider-label { font-size: 10.5px; color: var(--dsw-alias-label-secondary, #a8b6c2); }
.fb-slider-val { font-size: 10.5px; font-variant-numeric: tabular-nums; }
.fb-slider input[type="range"] { width: 100%; height: 16px; margin: 0; background: transparent; appearance: none; -webkit-appearance: none; cursor: pointer; }
.fb-slider input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: rgba(255,255,255,.12); }
.fb-slider input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 11px; height: 11px; margin-top: -3.5px; border-radius: 50%; background: var(--fb-teal); border: none; box-shadow: 0 0 0 1px rgba(0,0,0,.4); }
.fb-slider input[type="range"]::-moz-range-track { height: 4px; border-radius: 2px; background: rgba(255,255,255,.12); }
.fb-slider input[type="range"]::-moz-range-thumb { width: 11px; height: 11px; border-radius: 50%; background: var(--fb-teal); border: none; }
.fb-slider-track { display: none; }
.fb-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.fb-btn { font: inherit; font-size: 10.5px; padding: 4px 9px; border-radius: 6px; cursor: pointer; border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14)); background: var(--dsw-alias-bg-layer-2, #1e252c); color: inherit; transition: background .12s ease, border-color .12s ease; }
.fb-btn:hover { background: var(--dsw-alias-bg-layer-3, #26303a); }
.fb-btn-ghost { background: transparent; }
.fb-btn-on { border-color: rgba(62,201,180,.55); color: #a8f0e2; }
.fb-note { font-size: 10px; line-height: 1.5; color: var(--dsw-alias-label-secondary, #8b98a4); }
.fb-note-inline { font-size: 9.5px; opacity: .8; }
.fb-gp { display: flex; align-items: center; gap: 6px; font-size: 10px; color: var(--dsw-alias-label-secondary, #9aa8b4); }
.fb-dot { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.22); }
.fb-dot-on { background: var(--fb-teal); box-shadow: 0 0 8px rgba(62,201,180,.8); }
.fb-keys { width: 100%; border-collapse: collapse; font-size: 10.5px; }
.fb-keys td { padding: 1.5px 0; vertical-align: top; }
.fb-keys td.fb-k { width: 74px; color: var(--dsw-alias-label-primary, #dfe7ee); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fb-keys td:last-child { color: var(--dsw-alias-label-secondary, #9aa8b4); }
.fb-foot { font-size: 9.5px; color: var(--dsw-alias-label-secondary, #7d8a96); text-align: center; padding-top: 2px; }
.fb-crash { padding: 20px; }
.fb-crash-body { white-space: pre-wrap; font-size: 11px; color: var(--dsw-alias-label-secondary, #93a1ad); }
@media (max-width: 1120px) {
  .fb-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(260px, 1fr) minmax(240px, 48%); }
  .fb-stage { border-right: none; border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.08)); }
  .fb-stage-hint { display: none; }
}
`;

﻿    /* ================================================================== *
     * 8. Registration
     * ================================================================== */
    const plugin = {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(function () {
          const dispose = ctx.locale.register(NS, { zh: ZH, en: EN });
          try { localeSvc = ctx.locale; } catch (err) { localeSvc = null; }
          const off = (ctx.locale.subscribe ? ctx.locale.subscribe(function () {
            localeListeners.forEach(function (fn) { fn(); });
          }) : function () {});
          return function () { off(); dispose(); };
        });

        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL,
            order: 10,
            locale: NS,
            label: function () { return T('nav.label'); },
          }, Mark);
        });

        ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: PANEL, locale: NS }, PanelRoot);
        });
      },
      __internals: {
        PANEL: PANEL,
        BUILD_TAG: BUILD_TAG,
        T: T,
        Panel: Panel,
        PanelRoot: PanelRoot,
        Mark: Mark,
        buildAssembly: buildAssembly,
        getAssembly: function () { ASM = ASM || buildAssembly(); return ASM; },
        createSim: createSim,
        stepSim: stepSim,
        telemetry: telemetry,
        channelList: channelList,
        servoSnapshot: servoSnapshot,
        resetServoStats: resetServoStats,
        csvRow: csvRow,
        csvFromRecording: csvFromRecording,
        CSV_HEADER: CSV_HEADER,
        resetSim: resetSim,
        respawn: respawn,
        levelOut: levelOut,
        createRenderer: createRenderer,
        orbitAround: orbitAround,
        PARAM_SPECS: PARAM_SPECS,
        DEFAULT_PARAMS: DEFAULT_PARAMS,
        SERVO_CHANNELS: SERVO_CHANNELS,
        PAL: PAL,
        AIR: AIR,
        KEEL_DROP: KEEL_DROP,
        GROUND_Y: GROUND_Y,
        quat: {
          mul: quatMul, normalize: quatNormalize, rotate: quatRotate,
          fromAxisAngle: quatFromAxisAngle, fromEuler: quatFromEuler, euler: eulerFromQuat,
        },
        m4: {
          identity: m4identity, mul: m4mul, perspective: m4perspective, lookAt: m4lookAt,
          fromQuatPos: m4fromQuatPos, invert: m4invert, rotX: m4rotX, rotY: m4rotY, rotZ: m4rotZ,
          translate: m4translate, scale: m4scale, normalMat: m4normalMat,
        },
        v3: v3,
        HINGE: HINGE,
      },
    };

    return plugin;
  },
});
