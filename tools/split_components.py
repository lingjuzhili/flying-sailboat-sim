"""Split the retopologised FBX (exported as OBJ) into connected components and
report / render them, so the hinge gaps the user put in can be identified.

usage: python split_components.py <obj> <outdir>
"""
import sys, os, io
import numpy as np
from PIL import Image, ImageDraw

COLORS = [
    (200, 200, 205), (230, 140, 50), (60, 170, 200), (200, 80, 90),
    (150, 190, 80), (180, 120, 220), (240, 200, 70), (90, 200, 160),
]


def load_obj(path):
    verts, faces = [], []
    with io.open(path, 'r', encoding='utf-8', errors='ignore') as f:
        for line in f:
            if line.startswith('v '):
                p = line.split()
                verts.append((float(p[1]), float(p[2]), float(p[3])))
            elif line.startswith('f '):
                idx = []
                for tok in line.split()[1:]:
                    j = tok.find('/')
                    if j >= 0:
                        tok = tok[:j]
                    idx.append(int(tok) - 1)
                if len(idx) == 3:
                    faces.append(idx)
                elif len(idx) > 3:
                    for k in range(1, len(idx) - 1):
                        faces.append((idx[0], idx[k], idx[k + 1]))
    return np.asarray(verts, dtype=np.float64), np.asarray(faces, dtype=np.int64)


def components(nverts, faces):
    parent = np.arange(nverts)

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
        a = faces[:, i]
        b = faces[:, (i + 1) % 3]
        for x, y in zip(a.tolist(), b.tolist()):
            union(x, y)
    roots = np.array([find(i) for i in range(nverts)])
    return roots


def render(tri, cols, right, up, px=760, margin=0.06):
    right = np.array(right, float); right /= np.linalg.norm(right)
    up = np.array(up, float); up = up - right * np.dot(up, right); up /= np.linalg.norm(up)
    fwd = np.cross(right, up)
    a = tri[:, 1] - tri[:, 0]
    b = tri[:, 2] - tri[:, 0]
    cr = np.cross(a, b)
    nrm = cr / np.maximum(1e-12, np.linalg.norm(cr, axis=1))[:, None]
    cen = tri.mean(1)
    u = tri @ right; w = tri @ up; d = tri @ fwd
    u0, u1, w0, w1 = u.min(), u.max(), w.min(), w.max()
    sc = px * (1 - 2 * margin) / max(u1 - u0, w1 - w0)
    cx, cy = (u0 + u1) / 2, (w0 + w1) / 2
    colsx = (u - cx) * sc + px / 2
    rows = px / 2 - (w - cy) * sc
    light = np.array([0.35, 0.3, 0.65]) - fwd
    light /= np.linalg.norm(light)
    shade = np.clip(nrm @ light, 0, 1) * 0.8 + 0.2
    order = np.argsort(-d.mean(1))
    img = Image.new('RGB', (px, px), (14, 16, 18))
    dr = ImageDraw.Draw(img)
    for k in order:
        c = cols[k]
        s = float(shade[k])
        dr.polygon([(colsx[k, 0], rows[k, 0]), (colsx[k, 1], rows[k, 1]), (colsx[k, 2], rows[k, 2])],
                   fill=tuple(int(min(255, x * s)) for x in c))
    return img


def main():
    obj, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    v, f = load_obj(obj)
    print('verts', len(v), 'faces', len(f))
    roots = components(len(v), f)
    tri_comp = roots[f[:, 0]]
    uniq, counts = np.unique(tri_comp, return_counts=True)
    order = np.argsort(-counts)
    report = []
    tri_cols = np.zeros((len(f), 3), dtype=np.float64)
    names = {}
    for rank, idx in enumerate(order):
        comp = uniq[idx]
        sel = tri_comp == comp
        tri = v[f[sel]]
        p = tri.reshape(-1, 3)
        mn, mx = p.min(0), p.max(0)
        name = 'part%d' % rank
        names[comp] = name
        tri_cols[sel] = COLORS[rank % len(COLORS)]
        report.append('%s faces=%5d  X[%7.2f,%7.2f] Y[%7.2f,%7.2f] Z[%7.2f,%7.2f]' %
                      (name, sel.sum(), mn[0], mx[0], mn[1], mx[1], mn[2], mx[2]))
        np.save(os.path.join(outdir, name + '.npy'), tri)
    print('\n'.join(report))
    io.open(os.path.join(outdir, 'components.txt'), 'w', encoding='utf-8').write('\n'.join(report))

    full = v[f]
    views = [('SIDE', (0, 0, 1), (0, 1, 0)), ('TOP', (0, 0, 1), (1, 0, 0)), ('FRONT', (1, 0, 0), (0, 0, 1))]
    ims = []
    for nm, r, u in views:
        im = render(full, tri_cols, r, u)
        ImageDraw.Draw(im).text((8, 8), nm, fill=(150, 255, 190))
        ims.append(im)
    W = sum(i.width for i in ims)
    cv = Image.new('RGB', (W, ims[0].height), (10, 10, 10))
    x = 0
    for im in ims:
        cv.paste(im, (x, 0)); x += im.width
    cv.save(os.path.join(outdir, 'components.png'))
    print('wrote components.png')


if __name__ == '__main__':
    main()
