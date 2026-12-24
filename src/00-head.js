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

