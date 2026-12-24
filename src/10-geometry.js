    /* ================================================================== *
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

