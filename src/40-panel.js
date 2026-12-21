    /* ================================================================== *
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

