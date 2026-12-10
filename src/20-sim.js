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

