"""Pack the OBJ model into geom-data.js with a quadric decimation (pyfqmr).

Source: 测试模型2.obj (3ds Max export, 1.22 M verts / 2.44 M tris, no UVs).
The OBJ is Z-up but exported with Z pointing *down* (the sail lives at -Z), the
length runs along +Y with the stern at Y=0 and the bow at Y~2038, and the span is
X with the centreline at X=128. Everything is mapped into the simulator's body
frame (X starboard, Y up, Z aft) and cut into the airframe plus the two linked
elevator panels and the rudder.

usage: python pack_geom_obj.py <model.npz> <outdir>
"""
import sys, os, base64, json
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from decimate2 import normals_of, render_smooth

OBJ = dict(cx=128.0, z_keel=893.1, y_cg=1180.0, s=0.001)
CG_HEIGHT = 0.266   # CG above the keel, metres

# cut regions in BODY frame metres (see obj_body_layout.txt)
CUT = dict(
    elev_z_min=0.50,      # only the aft part of the big low panels moves
    elev_dx_min=0.25,
    elev_y_max=0.10,
    rud_z_min=0.98,       # the centreline fin at the extreme tail
    rud_x_half=0.05,
    rud_y_max=0.55,       # keep the tall sail's trailing edge out of the rudder
    rud_y_min=0.05,       # and the keel's aft end out of it
)

BUDGET = {'body': 50000, 'elevatorL': 4500, 'elevatorR': 4500, 'rudder': 3000}

# keep the model as ONE piece for now: no control-surface cuts, no hinges
WHOLE = True


def to_body(v_obj):
    x = (v_obj[:, 0] - OBJ['cx']) * OBJ['s']
    y = (OBJ['z_keel'] - v_obj[:, 2]) * OBJ['s'] - CG_HEIGHT
    z = -(v_obj[:, 1] - OBJ['y_cg']) * OBJ['s']
    return np.stack([x, y, z], 1)


def classify(cent):
    x, y, z = cent[:, 0], cent[:, 1], cent[:, 2]
    label = np.array(['body'] * len(cent), dtype=object)
    rud = ((np.abs(x) < CUT['rud_x_half']) & (z > CUT['rud_z_min']) &
           (y < CUT['rud_y_max']) & (y > CUT['rud_y_min']))
    label[rud] = 'rudder'
    elev = (np.abs(x) > CUT['elev_dx_min']) & (z > CUT['elev_z_min']) & (y < CUT['elev_y_max'])
    label[elev & (x < 0)] = 'elevatorL'
    label[elev & (x >= 0)] = 'elevatorR'
    return label


def decimate(verts, faces, target):
    """Vertex-cluster decimation, fully vectorised.

    Quadric decimators (pyfqmr / fast-simplification) stall at about 25 % of the
    input on this model: it is a surface model made of ~5 mm-thick shells, so most
    edge collapses would flip faces. Clustering the vertices and relaxing the
    result keeps the silhouette and keeps the thin sheets readable.
    """
    v = verts.astype(np.float64)
    f = faces.astype(np.int64)
    tri = v[f]
    area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1).sum()
    cell = float(np.sqrt(area / max(1.0, target) / 0.62))
    mn = v.min(0)
    key = np.floor((v - mn) / cell).astype(np.int64)
    _, inv, counts = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    n = len(counts)
    vc = np.stack([np.bincount(inv, weights=v[:, i], minlength=n) / counts for i in range(3)], 1)
    t = inv[f]
    good = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    t = t[good]
    srt = np.sort(t, axis=1)
    _, keep = np.unique(srt, axis=0, return_index=True)
    t = t[np.sort(keep)]
    # two Laplacian relax passes over the decimated edge graph
    e = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    e = np.unique(e, axis=0)
    deg = np.bincount(e.reshape(-1), minlength=n).astype(float)
    deg[deg == 0] = 1
    for _ in range(2):
        acc = np.stack([
            np.bincount(e[:, 0], weights=vc[e[:, 1], i], minlength=n) +
            np.bincount(e[:, 1], weights=vc[e[:, 0], i], minlength=n) for i in range(3)], 1)
        vc = vc * 0.45 + (acc / deg[:, None]) * 0.55
    return vc, t.astype(np.int64)

def main():
    npz, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    d = np.load(npz)
    v_obj = d['v'].astype(np.float64)
    f = d['f'].astype(np.int64)
    print('input verts %d faces %d' % (len(v_obj), len(f)))

    body_v = to_body(v_obj)
    cent = body_v[f].mean(1)
    if WHOLE:
        label = np.array(['body'] * len(f), dtype=object)
    else:
        label = classify(cent)
    import collections
    print('regions', dict(collections.Counter(label)))

    parts = {}
    previews = []
    names = ('body',) if WHOLE else ('body', 'elevatorL', 'elevatorR', 'rudder')
    for name in names:
        sel = label == name
        sub_f = f[sel]
        if len(sub_f) < 20:
            print('WARN empty', name)
            continue
        used = np.unique(sub_f)
        remap = -np.ones(len(body_v), dtype=np.int64)
        remap[used] = np.arange(len(used))
        sub_v = body_v[used].astype(np.float32)
        sub_f = remap[sub_f].astype(np.uint32)
        # first pass keeps the borders (quality), second pass lets them go if the
        # first one could not reach the budget
        v2, f2 = decimate(sub_v, sub_f, BUDGET[name])
        q = np.round(v2 / 0.0005).astype(np.int32)
        clipped = bool(q.min() < -32768 or q.max() > 32767)
        q16 = np.clip(q, -32768, 32767).astype(np.int16)
        parts[name] = {
            'n': int(len(f2)), 'm': int(len(v2)),
            'pos': base64.b64encode(q16.astype('<i2').tobytes()).decode('ascii'),
            'idx': base64.b64encode(f2.astype('<u2').tobytes()).decode('ascii'),
            'bbox': [float(x) for x in v2.min(0)] + [float(x) for x in v2.max(0)],
        }
        print('%-10s src=%8d -> verts=%6d tris=%6d%s' % (name, len(sub_f), len(v2), len(f2),
                                                       '  CLIPPED' if clipped else ''))
        nrm = normals_of(v2, f2)
        im = render_smooth(v2, f2, nrm, (0.72, -0.72, 0.45), (0, 1, 0), 430, 0.06)
        ImageDraw.Draw(im).text((6, 6), '%s %d' % (name, len(f2)), fill=(120, 255, 160))
        previews.append(im)

    if previews:
        W = 430 * len(previews)
        sheet = Image.new('RGB', (W, 430), (12, 12, 12))
        for i, im in enumerate(previews):
            sheet.paste(im, (i * 430, 0))
        sheet.save(os.path.join(outdir, 'geom_preview.png'))

    js = ['/* generated by tools/pack_geom_obj.py - do not edit by hand */',
          'const GEOM_DATA = {',
          '  q: 0.5,',
          '  parts: {']
    for name, p in parts.items():
        js.append('    %s: { n: %d, m: %d,' % (name, p['n'], p['m']))
        js.append('      bbox: %s,' % json.dumps([round(x, 1) for x in p['bbox']]))
        js.append('      pos: "%s",' % p['pos'])
        js.append('      idx: "%s" },' % p['idx'])
    js.append('  },')
    js.append('};')
    js.append('')
    text = '\n'.join(js)
    with open(os.path.join(outdir, 'geom-data.js'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)
    print('wrote geom-data.js %.0f KB' % (len(text) / 1024))


if __name__ == '__main__':
    main()
