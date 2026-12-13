    /* ================================================================== *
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
        const cgWorld = vadd(sim.pos, quatRotate(sim.quat, v3(0, 0.13, -0.50)));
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
          /* lift: a quarter of the hull length ahead of the CG, above the deck */
          put('arrowLift', upB, Math.abs(F.lift), 0.42, anchor(0, 0.40, -0.40), 1, 'lift');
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

﻿