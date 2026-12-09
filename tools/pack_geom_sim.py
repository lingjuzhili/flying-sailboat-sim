"""Pack the SIMPLIFIED model (模拟器简化模型.SLDPRT -> STL) into geom-data.js.

The part is one surface model, so the control surfaces are cut out of the mesh
by region: the two aft outboard panels are the linked elevators and the thin
vertical stern surface is the rudder. Everything else is the airframe (hull +
sail + ventral fin), which the shader paints by region.

usage: python pack_geom_sim.py <stl> <outdir>
"""
import sys, os, base64, json
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from stl_view import load_stl
from decimate2 import SurfaceSnap, edges_of, normals_of, render_smooth

# ---- region cuts, in the CAD frame (mm): X lateral (centreline 700), Y up, Z bow + ----
CUT = dict(
    cx=700.0,
    elev_y_max=400.0,       # elevators live low on the hull
    elev_z_min=330.0,
    elev_z_max=540.0,       # aft of this is the fixed part of the panel
    elev_dx_min=240.0,
    rud_x_half=62.0,
    rud_y_min=300.0,
    rud_z_max=250.0,
)


def classify(cen):
    x, y, z = cen[:, 0], cen[:, 1], cen[:, 2]
    dx = np.abs(x - CUT['cx'])
    label = np.array(['hull'] * len(cen), dtype=object)
    rud = (dx < CUT['rud_x_half']) & (y > CUT['rud_y_min']) & (z < CUT['rud_z_max'])
    label[rud] = 'rudder'
    elev = (y < CUT['elev_y_max']) & (z > CUT['elev_z_min']) & (z < CUT['elev_z_max']) & (dx > CUT['elev_dx_min'])
    label[elev & (x < CUT['cx'])] = 'elevatorL'
    label[elev & (x >= CUT['cx'])] = 'elevatorR'
    return label


def cluster_once(tri, cell):
    pts = tri.reshape(-1, 3)
    mn = pts.min(0)
    key = np.floor((pts - mn) / cell).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    n = int(inv.max()) + 1
    counts = np.bincount(inv, minlength=n)
    verts = np.stack([np.bincount(inv, weights=pts[:, i], minlength=n) / counts for i in range(3)], 1)
    t = inv.reshape(-1, 3)
    good = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    t = t[good]
    srt = np.sort(t, axis=1)
    _, keep = np.unique(srt, axis=0, return_index=True)
    t = t[np.sort(keep)]
    return verts, t


def relax(verts, tri, snap, iters=2, lam=0.55):
    e = edges_of(tri, len(verts))
    if len(e) == 0:
        return verts
    deg = np.bincount(e.reshape(-1), minlength=len(verts)).astype(float)
    deg[deg == 0] = 1
    for _ in range(iters):
        acc = np.zeros_like(verts)
        for i in range(3):
            acc[:, i] = (np.bincount(e[:, 0], weights=verts[e[:, 1], i], minlength=len(verts)) +
                         np.bincount(e[:, 1], weights=verts[e[:, 0], i], minlength=len(verts)))
        mean = acc / deg[:, None]
        verts = verts * (1 - lam) + mean * lam
        verts = snap.snap(verts)
    return verts


def decimate(tri, target):
    area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1).sum()
    cell = max(2.0, float(np.sqrt(area / max(1.0, target) / 0.62)))
    best = None
    for f in (1.0, 0.72, 1.4, 0.5, 2.0):
        v, t = cluster_once(tri, cell * f)
        best = (cell * f, v, t)
        if abs(len(t) - target) / target < 0.30:
            break
    cell, verts, t = best
    snap = SurfaceSnap(tri, max(20.0, cell * 1.6))
    verts = snap.snap(verts)
    verts = relax(verts, t, snap)
    return cell, verts, t


def main():
    stl, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    tri = load_stl(stl)
    print('loaded', len(tri), 'tris')
    cen = tri.mean(1)
    label = classify(cen)
    import collections
    counts = collections.Counter(label)
    print('regions', dict(counts))

    budget = {'hull': 14000, 'elevatorL': 1100, 'elevatorR': 1100, 'rudder': 800}
    parts = {}
    previews = []
    for name in ('hull', 'elevatorL', 'elevatorR', 'rudder'):
        sel = label == name
        sub = tri[sel]
        if len(sub) < 20:
            print('WARN empty region', name)
            continue
        cell, verts, idx = decimate(sub, budget[name])
        q = np.round(verts / 0.5).astype(np.int16)
        ok = (q.min() > -32000) and (q.max() < 32000)
        parts[name] = {
            'n': int(len(idx)), 'm': int(len(verts)),
            'pos': base64.b64encode(q.astype('<i2').tobytes()).decode('ascii'),
            'idx': base64.b64encode(idx.astype('<u2').tobytes()).decode('ascii'),
            'bbox': [float(v) for v in verts.min(0)] + [float(v) for v in verts.max(0)],
        }
        print(f'{name:10s} src={len(sub):8d} cell={cell:5.1f} verts={len(verts):6d} tris={len(idx):6d} qok={ok}')
        nrm = normals_of(verts, idx)
        im = render_smooth(verts, idx, nrm, (0.75, -0.75, 0.5), (0, 1, 0), 400, 0.06)
        d = ImageDraw.Draw(im)
        d.text((6, 6), f'{name} {len(idx)}', fill=(120, 255, 160))
        previews.append(im)

    if previews:
        W = 400 * len(previews)
        sheet = Image.new('RGB', (W, 400), (12, 12, 12))
        for i, im in enumerate(previews):
            sheet.paste(im, (i * 400, 0))
        sheet.save(os.path.join(outdir, 'geom_preview.png'))

    js = ['/* generated by tools/pack_geom_sim.py - do not edit by hand */',
          'const GEOM_DATA = {',
          '  q: 0.5,',
          '  parts: {']
    for name, p in parts.items():
        js.append(f'    {name}: {{ n: {p["n"]}, m: {p["m"]},')
        js.append(f'      bbox: {json.dumps([round(v, 1) for v in p["bbox"]])},')
        js.append(f'      pos: "{p["pos"]}",')
        js.append(f'      idx: "{p["idx"]}" }},')
    js.append('  },')
    js.append('};')
    js.append('')
    text = '\n'.join(js)
    with open(os.path.join(outdir, 'geom-data.js'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('wrote geom-data.js %.0f KB' % (len(text) / 1024))


if __name__ == '__main__':
    main()
