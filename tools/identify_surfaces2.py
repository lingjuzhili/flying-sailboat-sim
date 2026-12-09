"""Identify the retopologised model's control surfaces by patch segmentation.

Frame fix for 重拓扑2.fbx: the raw OBJ is X = span, Y = length, Z = up, with the
nose at -Y. Body frame: X starboard, Y up, Z aft  =>  x=X, y=Z, z=+Y.

usage: python identify_surfaces2.py <obj> <outdir>
"""
import sys, os, io
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from split_components import load_obj
from segment_patches import patch_of, face_normal

SCALE = 2.04 / 15.0     # metres per OBJ unit (15 units tall)
KEEL = 0.266


def to_body(v):
    x = v[:, 0] * SCALE
    y = v[:, 2] * SCALE - KEEL
    z = v[:, 1] * SCALE
    return np.stack([x, y, z], 1)


COLORS = [
    (205, 205, 205), (230, 140, 50), (60, 170, 200), (200, 80, 90),
    (150, 190, 80), (180, 120, 220), (240, 200, 70), (90, 200, 160),
    (220, 120, 180), (120, 160, 220), (200, 200, 120), (140, 200, 220),
]


def render(tri, cols, right, up, px=820):
    right = np.array(right, float); right /= np.linalg.norm(right)
    up = np.array(up, float); up = up - right * np.dot(up, right); up /= np.linalg.norm(up)
    fwd = np.cross(right, up)
    nrm = face_normal(tri)
    u = tri @ right; w = tri @ up; d = tri @ fwd
    u0, u1, w0, w1 = u.min(), u.max(), w.min(), w.max()
    sc = px * 0.9 / max(u1 - u0, w1 - w0)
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
        c = cols[k]; s = float(shade[k])
        dr.polygon([(colsx[k, 0], rows[k, 0]), (colsx[k, 1], rows[k, 1]), (colsx[k, 2], rows[k, 2])],
                   fill=tuple(int(min(255, x * s)) for x in c))
    return img


def main():
    obj, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    v, f = load_obj(obj)
    vb = to_body(v)
    print('body bbox min', vb.min(0).round(3), 'max', vb.max(0).round(3))

    roots = patch_of(vb, f, np.cos(np.deg2rad(40)))
    uniq, counts = np.unique(roots, return_counts=True)
    order = np.argsort(-counts)
    tri_cols = np.zeros((len(f), 3))
    lines = []
    for rank, idx in enumerate(order):
        comp = uniq[idx]
        sel = roots == comp
        p = vb[f[sel]].reshape(-1, 3)
        mn, mx = p.min(0), p.max(0)
        tri_cols[sel] = COLORS[rank % len(COLORS)] if rank < len(COLORS) else COLORS[0]
        lines.append('patch%02d faces=%5d X[%6.3f,%6.3f] Y[%6.3f,%6.3f] Z[%6.3f,%6.3f]' %
                     (rank, sel.sum(), mn[0], mx[0], mn[1], mx[1], mn[2], mx[2]))
    io.open(os.path.join(outdir, 'patches_body.txt'), 'w', encoding='utf-8').write('\n'.join(lines))
    print('\n'.join(lines[:16]))

    views = [('SIDE  bow left, up', (0, 0, -1), (0, 1, 0)),
             ('TOP', (0, 0, -1), (1, 0, 0)),
             ('REAR', (-1, 0, 0), (0, 1, 0))]
    ims = []
    for nm, r, u in views:
        im = render(vb[f], tri_cols, r, u)
        ImageDraw.Draw(im).text((8, 8), nm, fill=(150, 255, 190))
        ims.append(im)
    W = sum(i.width for i in ims)
    cv = Image.new('RGB', (W, ims[0].height), (10, 10, 10))
    x = 0
    for im in ims:
        cv.paste(im, (x, 0)); x += im.width
    cv.save(os.path.join(outdir, 'patches_body.png'))
    print('wrote patches_body.png')


if __name__ == '__main__':
    main()
