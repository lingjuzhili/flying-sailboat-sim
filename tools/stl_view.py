"""Render binary STL as shaded point splats from several orthographic views.

Usage: python stl_view.py <stl> <outprefix> [scale]
Writes <outprefix>_<view>.png and prints bbox / stats.
"""
import sys, struct, os
import numpy as np
from PIL import Image, ImageDraw


def load_stl(path):
    with open(path, 'rb') as f:
        head = f.read(84)
        n = struct.unpack('<I', head[80:84])[0]
        size = os.path.getsize(path)
        expect = 84 + n * 50
        if expect != size:
            # ascii stl fallback
            f.seek(0)
            txt = f.read().decode('utf-8', 'ignore').split()
            vals = []
            verts = []
            i = 0
            while i < len(txt):
                if txt[i] == 'vertex':
                    verts.append([float(txt[i + 1]), float(txt[i + 2]), float(txt[i + 3])])
                    i += 4
                else:
                    i += 1
            arr = np.array(verts, dtype=np.float64).reshape(-1, 3, 3)
            return arr
        data = np.frombuffer(f.read(n * 50), dtype=np.uint8).reshape(n, 50)
        tri = data[:, 12:48].copy().view('<f4').reshape(n, 3, 3).astype(np.float64)
        return tri


def normals(tri):
    a = tri[:, 1] - tri[:, 0]
    b = tri[:, 2] - tri[:, 0]
    n = np.cross(a, b)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    ln[ln == 0] = 1
    return n / ln


VIEWS = {
    'side':  ((0, -1, 0), (0, 0, 1), (1, 0, 0)),    # look along -Y, up +Z, right +X
    'front': ((1, 0, 0), (0, 0, 1), (0, 1, 0)),
    'top':   ((0, 0, -1), (0, 1, 0), (1, 0, 0)),
    'iso':   ((0.75, -0.75, 0.55), (0, 0, 1), None),
    'iso2':  ((-0.75, -0.6, 0.45), (0, 0, 1), None),
    'rear':  ((-1, -0.15, 0.1), (0, 0, 1), None),
}


def render(tri, view, px=900, margin=0.06):
    fwd, up, right = VIEWS[view]
    fwd = np.array(fwd, dtype=float)
    fwd /= np.linalg.norm(fwd)
    up = np.array(up, dtype=float)
    up = up - fwd * np.dot(up, fwd)
    up /= np.linalg.norm(up)
    right = np.cross(up, -fwd)
    right /= np.linalg.norm(right)
    pts = tri.reshape(-1, 3)
    nrm = np.repeat(normals(tri), 3, axis=0)
    u = pts @ right
    v = pts @ up
    d = pts @ fwd
    # fit
    u0, u1 = u.min(), u.max()
    v0, v1 = v.min(), v.max()
    span = max(u1 - u0, v1 - v0)
    sc = px * (1 - 2 * margin) / span
    cx = (u0 + u1) / 2
    cy = (v0 + v1) / 2
    cols = ((u - cx) * sc + px / 2).astype(np.int32)
    rows = (px / 2 - (v - cy) * sc).astype(np.int32)
    ok = (cols >= 0) & (cols < px) & (rows >= 0) & (rows < px)
    # lighting: headlight + a bit of ambient
    light = -fwd + np.array([0.25, 0.1, 0.55])
    light /= np.linalg.norm(light)
    shade = np.clip(nrm @ light, 0, 1) * 0.82 + 0.18
    # depth buffer via painter sort (far first)
    order = np.argsort(-d[ok])
    c = cols[ok][order]
    r = rows[ok][order]
    s = shade[ok][order]
    img = np.zeros((px, px))
    img[r, c] = s
    # dilate a little to close gaps
    for _ in range(1):
        img2 = img.copy()
        img2[1:, :] = np.maximum(img2[1:, :], img[:-1, :])
        img2[:-1, :] = np.maximum(img2[:-1, :], img[1:, :])
        img3 = img2.copy()
        img3[:, 1:] = np.maximum(img3[:, 1:], img2[:, :-1])
        img3[:, :-1] = np.maximum(img3[:, :-1], img2[:, 1:])
        img = img3
    mask = img > 0
    out = np.zeros((px, px, 3), dtype=np.uint8)
    base = np.array([176, 190, 205], dtype=float)
    for i in range(3):
        out[:, :, i] = np.where(mask, np.clip(base[i] * img * 1.05, 0, 255), 22)
    return Image.fromarray(out)


def main():
    path = sys.argv[1]
    outprefix = sys.argv[2]
    tri = load_stl(path)
    pts = tri.reshape(-1, 3)
    print('triangles:', len(tri))
    print('bbox min:', pts.min(axis=0).round(2))
    print('bbox max:', pts.max(axis=0).round(2))
    print('size:', (pts.max(axis=0) - pts.min(axis=0)).round(2))
    print('center:', pts.mean(axis=0).round(2))
    for v in VIEWS:
        im = render(tri, v)
        fn = f'{outprefix}_{v}.png'
        im.save(fn)
        print('wrote', fn)


if __name__ == '__main__':
    main()
