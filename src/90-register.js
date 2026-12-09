    /* ================================================================== *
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
