"""Segment a mesh into smooth patches split by sharp edges, to find the control
surfaces of the retopologised model.

usage: python segment_patches.py <obj> <outdir> [angle_deg]
"""
import sys, os, io
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from split_components import load_obj, render


def face_normal(tri):
    cr = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ln = np.linalg.norm(cr, axis=1)
    ln[ln == 0] = 1
    return cr / ln[:, None]


def patch_of(v, f, cos_lim):
    n = len(f)
    fn = face_normal(v[f])
    # edge -> faces
    emap = {}
    for i in range(3):
        a = f[:, i]
        b = f[:, (i + 1) % 3]
        lo = np.minimum(a, b)
        hi = np.maximum(a, b)
        for k in range(n):
            emap.setdefault((int(lo[k]), int(hi[k])), []).append(k)

    parent = np.arange(n)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for key, faces in emap.items():
        if len(faces) != 2:
            continue
        a, b = faces
        if float(np.dot(fn[a], fn[b])) >= cos_lim:
            union(a, b)
    roots = np.array([find(i) for i in range(n)])
    return roots


def main():
    obj, outdir = sys.argv[1], sys.argv[2]
    ang = float(sys.argv[3]) if len(sys.argv) > 3 else 40.0
    os.makedirs(outdir, exist_ok=True)
    v, f = load_obj(obj)
    print('verts', len(v), 'faces', len(f))
    roots = patch_of(v, f, np.cos(np.deg2rad(ang)))
    uniq, counts = np.unique(roots, return_counts=True)
    order = np.argsort(-counts)
    print('patches:', len(uniq))
    cols = [
        (200, 200, 205), (230, 140, 50), (60, 170, 200), (200, 80, 90),
        (150, 190, 80), (180, 120, 220), (240, 200, 70), (90, 200, 160),
        (220, 120, 180), (120, 160, 220),
    ]
    tri_cols = np.zeros((len(f), 3))
    lines = []
    for rank, idx in enumerate(order[:24]):
        comp = uniq[idx]
        sel = roots == comp
        tri = v[f[sel]]
        p = tri.reshape(-1, 3)
        mn, mx = p.min(0), p.max(0)
        tri_cols[sel] = cols[rank % len(cols)]
        lines.append('patch%02d faces=%5d X[%6.2f,%6.2f] Y[%6.2f,%6.2f] Z[%6.2f,%6.2f]' %
                     (rank, sel.sum(), mn[0], mx[0], mn[1], mx[1], mn[2], mx[2]))
    print('\n'.join(lines))
    io.open(os.path.join(outdir, 'patches.txt'), 'w', encoding='utf-8').write('\n'.join(lines))

    views = [('SIDE', (0, 0, 1), (0, 1, 0)), ('TOP', (0, 0, 1), (1, 0, 0)), ('REAR', (-1, 0, 0), (0, 1, 0))]
    ims = []
    for nm, r, u in views:
        im = render(v[f], tri_cols, r, u)
        ImageDraw.Draw(im).text((8, 8), nm, fill=(150, 255, 190))
        ims.append(im)
    W = sum(i.width for i in ims)
    cv = Image.new('RGB', (W, ims[0].height), (10, 10, 10))
    x = 0
    for im in ims:
        cv.paste(im, (x, 0)); x += im.width
    cv.save(os.path.join(outdir, 'patches.png'))
    print('wrote patches.png')


if __name__ == '__main__':
    main()
