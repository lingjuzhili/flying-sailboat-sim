"""Parse a big OBJ (3ds Max export) into a compact npz, and report its axes.

usage: python obj_parse.py <obj> <out.npz>
"""
import sys, io
import numpy as np


def main():
    obj, out = sys.argv[1], sys.argv[2]
    verts = []
    faces = []
    nv = 0
    with io.open(obj, 'r', encoding='utf-8', errors='ignore') as f:
        for line in f:
            if not line:
                continue
            c = line[0]
            if c == 'v' and line[1:2] == ' ':
                nv += 1
                # v x y z [w]
                p = line.split()
                verts.append((float(p[1]), float(p[2]), float(p[3])))
            elif c == 'f' and line[1:2] == ' ':
                p = line.split()
                # f v | v/vt | v//vn | v/vt/vn
                idx = []
                for tok in p[1:]:
                    j = tok.find('/')
                    if j >= 0:
                        tok = tok[:j]
                    idx.append(int(tok))
                if len(idx) == 3:
                    faces.append(idx)
                elif len(idx) == 4:
                    a, b, cc, d = idx
                    faces.append((a, b, cc))
                    faces.append((a, cc, d))
                elif len(idx) > 4:
                    for k in range(1, len(idx) - 1):
                        faces.append((idx[0], idx[k], idx[k + 1]))
    v = np.asarray(verts, dtype=np.float32)
    f = np.asarray(faces, dtype=np.int32) - 1
    print('verts', v.shape, 'faces', f.shape, 'max index', int(f.max()))
    mn, mx = v.min(0), v.max(0)
    print('bbox min', mn.round(1), 'max', mx.round(1), 'size', (mx - mn).round(1))
    # cross-section profile along each axis to identify length / height / span
    for axis, name in ((0, 'X'), (1, 'Y'), (2, 'Z')):
        lo, hi = mn[axis], mx[axis]
        bins = 16
        hist = np.histogram(v[:, axis], bins=bins, range=(lo, hi))[0]
        print(name, 'profile', ' '.join(str(int(x // 1000)) for x in hist))
    np.savez_compressed(out, v=v, f=f)
    print('wrote', out)


if __name__ == '__main__':
    main()
