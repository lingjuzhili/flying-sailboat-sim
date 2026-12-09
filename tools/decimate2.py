"""Decimate an STL: cluster -> project onto original surface -> laplacian relax.

This keeps feature points (wing tips, fin edges) by snapping every cluster vertex
to its nearest original surface vertex, then smoothing along the decimated mesh
and re-projecting to kill shrinkage.
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stl_view import load_stl


def cluster(tri, cell):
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


class SurfaceSnap:
    """Nearest original surface vertex via a uniform spatial hash."""

    def __init__(self, tri, cell=40.0):
        pts = np.unique(tri.reshape(-1, 3), axis=0)
        self.pts = pts
        self.cell = cell
        self.mn = pts.min(0)
        keys = np.floor((pts - self.mn) / cell).astype(np.int64)
        self.index = {}
        for i, k in enumerate(map(tuple, keys)):
            self.index.setdefault(k, []).append(i)
        self.keys = keys

    def snap(self, verts):
        out = verts.copy()
        cells = np.floor((verts - self.mn) / self.cell).astype(np.int64)
        for i, c in enumerate(cells):
            best = None
            bestd = None
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for dz in (-1, 0, 1):
                        lst = self.index.get((int(c[0] + dx), int(c[1] + dy), int(c[2] + dz)))
                        if not lst:
                            continue
                        cand = self.pts[np.array(lst)]
                        d = np.sum((cand - verts[i]) ** 2, axis=1)
                        j = int(np.argmin(d))
                        if bestd is None or d[j] < bestd:
                            bestd = d[j]
                            best = cand[j]
            if best is not None:
                out[i] = best
        return out


def edges_of(tri, n):
    e = np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    e = np.sort(e, axis=1)
    return np.unique(e, axis=0)


def relax(verts, tri, snap, iters=2, lam=0.5):
    e = edges_of(tri, len(verts))
    deg = np.bincount(e.reshape(-1), minlength=len(verts)).astype(float)
    deg[deg == 0] = 1
    for _ in range(iters):
        acc = np.zeros_like(verts)
        for i in range(3):
            acc[:, i] = np.bincount(e[:, 0], weights=verts[e[:, 1], i], minlength=len(verts)) + \
                        np.bincount(e[:, 1], weights=verts[e[:, 0], i], minlength=len(verts))
        mean = acc / deg[:, None]
        verts = verts * (1 - lam) + mean * lam
        verts = snap.snap(verts)
    return verts


def normals_of(verts, tri):
    n = np.zeros_like(verts)
    fn = np.cross(verts[tri[:, 1]] - verts[tri[:, 0]], verts[tri[:, 2]] - verts[tri[:, 0]])
    for i in range(3):
        np.add.at(n, tri[:, i], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    ln[ln == 0] = 1
    return n / ln


def decimator(tri, target, snap):
    lo, hi = 1.0, 300.0
    best = None
    for _ in range(14):
        mid = (lo * hi) ** 0.5
        v, t = cluster(tri, mid)
        n = len(t)
        if n > target:
            lo = mid
        else:
            hi = mid
        best = (mid, v, t)
        if abs(n - target) / target < 0.10:
            break
    cell, verts, t = best
    verts = snap.snap(verts)
    verts = relax(verts, t, snap, iters=2, lam=0.55)
    return cell, verts, t


def _project(verts, right, up, px, margin):
    right = np.array(right, float); right /= np.linalg.norm(right)
    up = np.array(up, float); up = up - right * np.dot(up, right); up /= np.linalg.norm(up)
    fwd = np.cross(right, up)
    u = verts @ right; v = verts @ up; d = verts @ fwd
    u0, u1, v0, v1 = u.min(), u.max(), v.min(), v.max()
    sc = px * (1 - 2 * margin) / max(u1 - u0, v1 - v0)
    cols = ((u - (u0 + u1) / 2) * sc + px / 2).astype(np.int32)
    rows = (px / 2 - (v - (v0 + v1) / 2) * sc).astype(np.int32)
    light = np.array([0.25, 0.2, 0.62]) - fwd
    light /= np.linalg.norm(light)
    return cols, rows, d, light


def _draw(cols, rows, d, tri, shade, px):
    order = np.argsort(-(d[tri].mean(1)))
    pil = Image.new('L', (px, px), 0)
    dr = ImageDraw.Draw(pil)
    for k in order:
        idx = tri[k]
        p = [(int(cols[i]), int(rows[i])) for i in idx]
        dr.polygon(p, fill=int(255 * shade[idx].mean()))
    return np.asarray(pil, float) / 255.0


def render_smooth(verts, tri, nrm, right, up, px=700, margin=0.04):
    cols, rows, d, light = _project(verts, right, up, px, margin)
    shade = np.clip(nrm @ light, 0, 1) * 0.8 + 0.2
    arr = _draw(cols, rows, d, tri, shade, px)
    out = np.zeros((px, px, 3))
    out[:, :, :] = arr[:, :, None] * (np.array([182, 197, 212]) / 255.0)[None, None, :]
    out[arr == 0] = 0.06
    return Image.fromarray((out * 255).astype(np.uint8))


def render_flat(tri, right, up, px=700, margin=0.04):
    verts = tri.reshape(-1, 3)
    cols, rows, d, light = _project(verts, right, up, px, margin)
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    shade = np.repeat(np.clip(fn @ light, 0, 1) * 0.8 + 0.2, 3)
    arr = _draw(cols, rows, d, np.arange(len(verts)).reshape(-1, 3), shade, px)
    out = np.zeros((px, px, 3))
    out[:, :, :] = arr[:, :, None] * (np.array([182, 197, 212]) / 255.0)[None, None, :]
    out[arr == 0] = 0.06
    return Image.fromarray((out * 255).astype(np.uint8))


def main():
    path, prefix = sys.argv[1], sys.argv[2]
    target = int(sys.argv[3]) if len(sys.argv) > 3 else 6000
    tri = load_stl(path)
    print('orig tris', len(tri))
    snap = SurfaceSnap(tri, 40.0)
    cell, verts, t = decimator(tri, target, snap)
    nrm = normals_of(verts, t)
    print(f'cell={cell:.2f} verts={len(verts)} tris={len(t)}')
    views = [('side', (0, 0, 1), (0, 1, 0)), ('top', (0, 0, 1), (1, 0, 0)), ('iso', (0.8, -0.8, 0.5), (0, 1, 0))]
    px = 640
    canvas = Image.new('RGB', (px * 2, px * 3), (12, 12, 12))
    for i, (name, r, u) in enumerate(views):
        canvas.paste(render_flat(tri, r, u, px), (0, i * px))
        canvas.paste(render_smooth(verts, t, nrm, r, u, px), (px, i * px))
    d = ImageDraw.Draw(canvas)
    d.text((8, 8), 'ORIGINAL | DECIMATED+RELAXED  side/top/iso', fill=(120, 255, 160))
    out = prefix + '_dec2.png'
    canvas.save(out)
    print('wrote', out)


if __name__ == '__main__':
    main()
