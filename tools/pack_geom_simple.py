"""Split 模拟器简化模型.STL (11.7k triangles) into its parts and pack it.

CAD frame: X span (centre 700), Y up (64 .. 2106), Z length (bow at +Z, 0..2047).
Body frame: X starboard, Y up, Z aft, CG at the origin.

usage: python pack_geom_simple.py <npz> <outdir>
"""
import sys, os, io, base64
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from decimate2 import normals_of, render_smooth

# the frame is picked from the file itself: X centred on the hull, Z centred on
# the length, Y such that the keel lands 0.26 m below the CG
CX, CY, CZ = 700.0, 330.0, 1023.0
# The finished machine stands 2.00 m tall (keel to sail head = 2042.11 mm in the
# STL), so the whole model is scaled by exactly that ratio.
S = 2.0 / 2042.11


def to_body(p):
    x = (p[:, 0] - CX) * S
    y = (p[:, 1] - CY) * S
    z = -(p[:, 2] - CZ) * S
    return np.stack([x, y, z], 1)


def weld(points, tol=0.005):
    key = np.round(points / tol).astype(np.int64)
    uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return points[first], inv.reshape(-1)


def components(nv, f):
    parent = np.arange(nv)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for i in range(3):
        for x, y in zip(f[:, i].tolist(), f[:, (i + 1) % 3].tolist()):
            union(x, y)
    return np.array([find(i) for i in range(nv)])


def fit_line(pts):
    c = pts.mean(0)
    cov = np.cov((pts - c).T)
    w, vec = np.linalg.eigh(cov)
    return c, vec[:, int(np.argmax(w))]


def main():
    npz, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    global CX, CY, CZ
    tri = np.load(npz)['tri'].astype(np.float64)
    pts = tri.reshape(-1, 3)
    mn, mx = pts.min(0), pts.max(0)
    CX = float((mn[0] + mx[0]) * 0.5)
    CZ = float((mn[2] + mx[2]) * 0.5)
    CY = float(mn[1] + 265.5)     # keel ends up at -0.26 m in body frame
    print('frame centres: CX=%.1f CY=%.1f CZ=%.1f' % (CX, CY, CZ))
    v_b, inv = weld(pts)
    f = inv.reshape(-1, 3)
    good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    f = f[good]
    print('welded verts %d faces %d' % (len(v_b), len(f)))

    vb = to_body(v_b)
    print('body bbox', vb.min(0).round(3), vb.max(0).round(3))

    roots = components(len(v_b), f)
    tri_comp = roots[f[:, 0]]
    uniq, counts = np.unique(tri_comp, return_counts=True)
    order = np.argsort(-counts)
    print('components: %d' % len(uniq))
    names = []
    for rank, idx in enumerate(order[:8]):
        comp = uniq[idx]
        sel = tri_comp == comp
        p = vb[f[sel]].reshape(-1, 3)
        mn, mx = p.min(0), p.max(0)
        print('  comp%-2d faces=%5d X[%6.3f,%6.3f] Y[%6.3f,%6.3f] Z[%6.3f,%6.3f]' %
              (rank, sel.sum(), mn[0], mx[0], mn[1], mx[1], mn[2], mx[2]))
        names.append(sel)

    if len(uniq) < 2:
        print('NOTE single component: the surfaces are welded in this file')
        return 1

    # classify: biggest = body, then by position
    parts = {}
    body_mask = names[0]
    parts['body'] = body_mask
    for rank in range(1, len(names)):
        sel = names[rank]
        p = vb[f[sel]].reshape(-1, 3)
        c = p.mean(0)
        if abs(c[0]) < 0.05 and c[2] > 0.5:
            name = 'rudder'
        elif c[2] < 0.2:
            # a static fairing ahead of the wing (not a control surface)
            name = 'pod'
        else:
            side = 'L' if c[0] < 0 else 'R'
            span = 'I' if abs(c[0]) < 0.22 else 'O'
            name = 'elevator' + side + span
        parts[name] = sel

    # hinges: fit a line through the surface vertices nearest the body
    body_pts = vb[f[body_mask]].reshape(-1, 3)
    hinges = {}
    for name, sel in parts.items():
        if name in ('body', 'pod'):
            continue
        sp = vb[f[sel]].reshape(-1, 3)
        # the hinge is the part of the panel closest to the body; the hinge
        # direction is the panel's own long axis (spanwise for a flap, vertical
        # for the rudder), which is far more stable than fitting the gap points
        d = np.empty(len(sp))
        for i in range(0, len(body_pts), 4000):
            block = body_pts[i:i + 4000]
            dd = np.min(np.linalg.norm(sp[:, None, :] - block[None, :, :], axis=2), axis=1)
            d[:] = dd if i == 0 else np.minimum(d, dd)
        near = sp[d <= d.min() + 0.025]
        c = near.mean(0)
        cc = sp.mean(0)
        w, vec = np.linalg.eigh(np.cov((sp - cc).T))
        axis = vec[:, int(np.argmax(w))]
        # force every hinge to point the same way, so one angle command moves
        # both elevator panels together instead of turning them into ailerons
        if name == 'rudder':
            if axis[1] < 0:
                axis = -axis
        else:
            if axis[0] < 0:
                axis = -axis
        hinges[name] = (c, axis)
        print('%-10s tris=%5d hinge (%+.3f,%+.3f,%+.3f) axis (%+.2f,%+.2f,%+.2f) gapmin=%.3f near=%d' %
              (name, sel.sum(), c[0], c[1], c[2], axis[0], axis[1], axis[2], d.min(), len(near)))

    # ---- write geom-data.js ----
    js = ['/* generated by tools/pack_geom_simple.py - do not edit by hand */',
          'const GEOM_DATA = {',
          '  q: 0.5,',
          '  parts: {']
    previews = []
    for name, sel in parts.items():
        sub = f[sel]
        used = np.unique(sub)
        remap = -np.ones(len(vb), dtype=np.int64)
        remap[used] = np.arange(len(used))
        pv = vb[used]
        pf = remap[sub]
        # closed shells: a negative signed volume means the winding (and with it
        # every generated normal) points inward - flip it so the panel lights up
        vol = np.einsum('ij,ij->i',
                        pv[pf[:, 0]],
                        np.cross(pv[pf[:, 1]], pv[pf[:, 2]])).sum() / 6.0
        if vol < 0:
            pf = pf[:, [0, 2, 1]]
            print('   flipped winding of %s (volume %.5f)' % (name, vol))
        q = np.round(pv / 0.0005).astype(np.int32)
        q16 = np.clip(q, -32768, 32767).astype(np.int16)
        js.append('    %s: { n: %d, m: %d,' % (name, len(pf), len(pv)))
        js.append('      pos: "%s",' % base64.b64encode(q16.astype('<i2').tobytes()).decode('ascii'))
        js.append('      idx: "%s" },' % base64.b64encode(pf.astype('<u2').tobytes()).decode('ascii'))
        nrm = normals_of(pv, pf)
        im = render_smooth(pv, pf, nrm, (0.7, 0.7, 0.4), (0, 1, 0), 400, 0.06)
        ImageDraw.Draw(im).text((6, 6), '%s %d' % (name, len(pf)), fill=(120, 255, 160))
        previews.append(im)
        print('packed %-10s verts=%5d tris=%5d' % (name, len(pv), len(pf)))
    js.append('  },')
    js.append('  hinges: {')
    for name, (c, axis) in hinges.items():
        js.append('    %s: { p: [%.4f, %.4f, %.4f], a: [%.4f, %.4f, %.4f] },' %
                  (name, c[0], c[1], c[2], axis[0], axis[1], axis[2]))
    js.append('  },')
    js.append('};')
    js.append('')
    text = '\n'.join(js)
    with io.open(os.path.join(outdir, 'geom-data.js'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)
    print('wrote geom-data.js %.0f KB' % (len(text) / 1024))
    if previews:
        W = 400 * len(previews)
        sheet = Image.new('RGB', (W, 400), (12, 12, 12))
        for i, im in enumerate(previews):
            sheet.paste(im, (i * 400, 0))
        sheet.save(os.path.join(outdir, 'geom_preview.png'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
