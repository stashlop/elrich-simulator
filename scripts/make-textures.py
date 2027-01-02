"""Paints the textures that no scan was available for: bark, leaves, and the sheet of wear and litter that is laid over
streets and walls. Everything is worked out from noise, so the files are original work and can be made again at any time.

    python3 scripts/make-textures.py [bark|leaves|frond|decals]

Needs numpy, scipy and Pillow. Writes to public/assets/textures.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'textures')
R = np.random.default_rng(1404)


def noise(h, w, cy, cx, octaves=5, gain=0.5, seed=0):
    """Tileable value noise, 0 to 1, with cy by cx cells in the first octave."""
    r = np.random.default_rng(seed + 7919); out = np.zeros((h, w)); a, total = 1.0, 0.0
    for o in range(octaves):
        ny, nx = cy << o, cx << o
        if ny > h or nx > w: break
        g = r.random((ny, nx)); y = np.arange(h) * ny / h; x = np.arange(w) * nx / w
        y0, x0 = y.astype(int), x.astype(int); fy, fx = y - y0, x - x0; fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        y1, x1 = (y0 + 1) % ny, (x0 + 1) % nx; fy = fy[:, None]
        v = (g[y0][:, x0] * (1 - fx) + g[y0][:, x1] * fx) * (1 - fy) + (g[y1][:, x0] * (1 - fx) + g[y1][:, x1] * fx) * fy
        out += v * a; total += a; a *= gain
    return out / total


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0


def cells(h, w, n, m, seed, jitter=0.9, sy=1.0):
    """Tileable Voronoi: distance to the nearest and second nearest point, and a random number for each cell."""
    r = np.random.default_rng(seed); py = (np.arange(n)[:, None] + 0.5 + (r.random((n, m)) - 0.5) * jitter) / n; px = (np.arange(m)[None] + 0.5 + (r.random((n, m)) - 0.5) * jitter) / m; idn = r.random((n, m))
    yy, xx = np.mgrid[0:h, 0:w]; yy = yy / h; xx = xx / w; cy = (yy * n).astype(int); cx = (xx * m).astype(int)
    d1 = np.full((h, w), 9.0); d2 = d1.copy(); who = np.zeros((h, w))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            j, i = (cy + dy) % n, (cx + dx) % m; ey = np.abs(yy - py[j, i]); ey = np.minimum(ey, 1 - ey); ex = np.abs(xx - px[j, i]); ex = np.minimum(ex, 1 - ex)
            d = np.hypot(ey * n * sy, ex * m); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, idn[j, i], who); d1 = np.where(near, d, d1)
    return d1, d2, who


def normal(height, strength):
    """OpenGL-style normal map of a tileable height field."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(height)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def save(name, a, q=84):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); f = os.path.join(OUT, name); im.save(f, quality=q, method=6, exact=False); print(name, im.size, os.path.getsize(f) // 1024, 'KB')


def bark():
    H, W = 1024, 512
    warp = noise(H, W, 6, 3, 4, seed=1)
    # long plates of cork: two sizes of stretched cells pulled about by noise
    d1, d2, who = cells(H, W, 5, 11, 3, 1.0, 0.8); e1, e2, _ = cells(H, W, 16, 26, 4, 1.0, 0.8)
    sh = lambda a, k, s: a[(np.arange(H)[:, None] + (k * (noise(H, W, 5, 4, 4, seed=s) - 0.5)).astype(int)) % H, (np.arange(W)[None] + (k * 0.7 * (noise(H, W, 7, 3, 4, seed=s + 1) - 0.5)).astype(int)) % W]
    plate = sh(smooth(0.0, 0.45, d2 - d1), 120, 10); chip = sh(smooth(0.0, 0.3, e2 - e1), 60, 20); tone = sh(who, 120, 10)
    fibre = noise(H, W, 8, 64, 3, seed=5); fine = noise(H, W, 64, 64, 4, seed=6)
    height = plate * (0.5 + 0.22 * chip) + 0.3 * fibre + 0.14 * fine
    height = np.clip((height - height.min()) / np.ptp(height), 0, 1)
    c = mix(rgb('#4a4138'), rgb('#857a6b'), smooth(0.1, 0.9, height)[..., None]); c = mix(c, rgb('#6f6252'), (tone * 0.5)[..., None]); c *= (0.8 + 0.35 * fibre)[..., None]
    lichen = smooth(0.6, 0.78, noise(H, W, 5, 3, 6, 0.6, seed=8)) * height; c = mix(c, rgb('#9aa287'), (lichen * 0.5)[..., None]); c = mix(c, rgb('#4d5a35'), (smooth(0.6, 0.85, warp) * (1 - height) * 0.7)[..., None])
    save('bark_diff.webp', c); save('bark_nor.webp', normal(nd.gaussian_filter(height, 0.8, mode='wrap'), 4.2), 86)
    ao = np.clip(0.55 + 0.5 * smooth(0.05, 0.6, nd.gaussian_filter(height, 3, mode='wrap')), 0, 1); s = np.dstack([ao, 0.82 + 0.16 * (1 - height), np.zeros_like(height)])
    save('bark_arm.webp', np.asarray(Image.fromarray((s * 255).astype(np.uint8)).resize((256, 512), Image.LANCZOS)) / 255.0)


def leaf_shape(n, kind):
    """One leaf pointing up in an n by n square: colour shade and alpha."""
    y, x = np.mgrid[0:n, 0:n]; v = 1 - (y + 0.5) / n; u = (x + 0.5) / n * 2 - 1
    w = {'broad': 0.62 * np.sin(np.pi * np.clip(v, 0, 1) ** 0.72) ** 0.85, 'long': 0.36 * np.sin(np.pi * np.clip(v, 0, 1) ** 0.85) ** 0.8, 'heart': 0.86 * np.sin(np.pi * np.clip(v * 1.02, 0, 1) ** 0.5) ** 0.9 * (1 - 0.35 * v)}[kind]
    a = np.clip((w - np.abs(u)) * n * 0.35, 0, 1); a[v < 0.02] = 0
    rib = np.exp(-(u / 0.035) ** 2); side = np.abs(np.sin((v * 1.0 - np.abs(u) * 0.55) * 30)) ** 9 * 0.4
    shade = 0.78 + 0.2 * u * np.sign(u) * 0.4 + 0.3 * rib + 0.12 * side - 0.18 * np.abs(u) / np.maximum(w, 0.02) * 0.5
    return shade, a


def leaves():
    """Four bunches of leaves on a twig, on one sheet, for the crowns of the trees."""
    N, S = 512, 2; sheet = np.zeros((N * 2, N * 2, 4)); r = np.random.default_rng(12)
    spec = [('broad', 170, 0.125, ['#3f5a26', '#557032', '#2f4a20', '#6a7d38', '#7d8440']), ('long', 210, 0.15, ['#33502a', '#456233', '#2a4424', '#5c7340', '#6d7c46']), ('heart', 150, 0.12, ['#4a6a2c', '#5f7f38', '#385724', '#769046', '#8d8a48']), ('fine', 0, 0, ['#4a6530', '#5d7638', '#3a5428', '#75833f', '#8a8648'])]
    for k, (kind, count, size, pal) in enumerate(spec):
        n = N * S; C = np.zeros((n, n, 3)); A = np.zeros((n, n)); D = np.zeros((n, n)); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); pts = []
        def twig(x, y, a, l, w, depth):
            seg = 7; p = [(x, y)]
            for i in range(seg):
                a += r.normal(0, 0.13); x += np.cos(a) * l / seg; y -= np.sin(a) * l / seg; p.append((x, y))
                if depth and i > 0:
                    for s in (-1, 1):
                        if r.random() < 0.8: twig(x, y, a + s * r.uniform(0.5, 1.05), l * r.uniform(0.4, 0.62), w * 0.6, depth - 1)
                if i > 1 or depth == 0: pts.append((x, y, a))
            d.line(p, fill=255, width=max(2, int(w)))
        twig(n * 0.5, n * 0.99, np.pi / 2, n * 0.6, n * 0.01, 2)
        tw = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8))) / 255.0; C = mix(C, rgb('#4a3b2a'), tw[..., None]); A = np.maximum(A, tw)
        r = np.random.default_rng(40 + k); pts = [q for q in pts if n * 0.13 < q[0] < n * 0.87 and n * 0.12 < q[1] < n * 0.86]
        items = [pts[i] for i in r.permutation(len(pts))]
        if kind == 'fine':  # feathery leaves: a stem with small leaflets on both sides
            jobs = []
            for (x, y, a) in items[:110]:
                b = a + r.uniform(-1.1, 1.1); L = n * r.uniform(0.09, 0.14); col = r.integers(0, 5); q = r.uniform(0.75, 1.15)
                for t in np.linspace(0.12, 1, 13):
                    for s in (-1, 1): jobs.append((x + np.cos(b) * L * t, y - np.sin(b) * L * t, b + s * 1.15, n * 0.026 * np.sin(np.pi * min(1, t * 0.85 + 0.12)) + 5, col, q))
            shape = leaf_shape(40, 'long')
        else:
            jobs = [(x, y, a + r.uniform(-1.4, 1.4), n * size * r.uniform(0.6, 1.0), r.integers(0, 5), r.uniform(0.62, 1.12)) for i in range(4) for (x, y, a) in items][:count * 2]; shape = leaf_shape(160, kind)
        for j, (x, y, a, L, col, q) in enumerate(jobs):
            m = max(6, int(L)); sh = Image.fromarray((shape[0] * 200).astype(np.uint8)).resize((m, m), Image.LANCZOS); al = Image.fromarray((shape[1] * 255).astype(np.uint8)).resize((m, m), Image.LANCZOS)
            deg = np.degrees(a) - 90; pad = int(m * 1.5); cv = Image.new('L', (pad * 2, pad * 2)); cv.paste(sh, (pad - m // 2, pad - m)); ca = Image.new('L', (pad * 2, pad * 2)); ca.paste(al, (pad - m // 2, pad - m))
            cv = np.asarray(cv.rotate(deg, Image.BICUBIC)) / 200.0; ca = np.asarray(ca.rotate(deg, Image.BICUBIC)) / 255.0; x0, y0 = int(x) - pad, int(y) - pad
            ax, ay, bx, by = max(0, x0), max(0, y0), min(n, x0 + pad * 2), min(n, y0 + pad * 2)
            if ax >= bx or ay >= by: continue
            s = (slice(ay, by), slice(ax, bx)); t = (slice(ay - y0, by - y0), slice(ax - x0, bx - x0)); light = q * (0.55 + 0.55 * j / len(jobs))
            colr = rgb(pal[col])[None, None] * (cv[t] * light)[..., None]; C[s] = mix(C[s], colr, ca[t][..., None]); A[s] = np.maximum(A[s], ca[t])
        edge = 6; A[:, :edge] = 0; A[:, -edge:] = 0; A[:edge] = 0
        # colour is spread outwards under the transparent part, or the leaves get pale outlines from far away
        solid = A > 0.5; idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); C = C[idx[0], idx[1]]
        small = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((N, N), Image.LANCZOS)) / 255.0
        cell = np.dstack([small(C), small(A)]); oy, ox = (k // 2) * N, (k % 2) * N; sheet[oy:oy + N, ox:ox + N] = cell
        print(kind, 'cover', round(float((cell[..., 3] > 0.5).mean()), 2))
    save('leaves_diff.webp', sheet, 88)


def frond():
    """One leaf of a coconut palm: a stem with some seventy narrow leaflets, a few of them torn or dry."""
    W, H, S = 256, 1024, 2; w, h = W * S, H * S; im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im); r = np.random.default_rng(77); pal = ['#3c5a24', '#4c6d2b', '#58762f', '#2f4a1f', '#6d7a35', '#7d7340']
    for s in (-1, 1):
        for i in range(62):
            t = 0.05 + 0.93 * i / 61; y0 = h * (1 - t); L = w * 0.47 * np.sin(np.pi * min(1, 0.16 + t * 0.86)) ** 0.62 * r.uniform(0.82, 1.03); lift = L * r.uniform(0.42, 0.8); x0 = w / 2; x1 = x0 + s * L * 0.95; y1 = y0 - lift
            if r.random() < 0.05: continue
            dry = r.random() < 0.1; c = rgb(pal[5] if dry else pal[r.integers(0, 5)]) * r.uniform(0.7, 1.15); wd = h * 0.0072; mx, my = (x0 + x1) / 2, (y0 + y1) / 2 - lift * 0.08
            col = tuple(int(v * 255) for v in np.clip(c, 0, 1)); d.polygon([(x0, y0 - wd * 0.6), (mx, my - wd), (x1, y1), (mx, my + wd), (x0, y0 + wd * 0.6)], fill=col + (255,)); d.line([(x0, y0), (mx, my), (x1, y1)], fill=tuple(min(255, int(v * 1.35)) for v in col) + (255,), width=2)
    d.polygon([(w / 2 - 9, h), (w / 2 + 9, h), (w / 2 + 2, h * 0.02), (w / 2 - 2, h * 0.02)], fill=(142, 132, 74, 255)); a = np.asarray(im.resize((W, H), Image.LANCZOS)) / 255.0
    C, A = a[..., :3].copy(), a[..., 3]; idx = nd.distance_transform_edt(A <= 0.5, return_distances=False, return_indices=True); C = C[idx[0], idx[1]]; print('cover', round(float((A > 0.5).mean()), 2)); save('frond_diff.webp', np.dstack([C, A]), 88)


def litter(seed, what):
    """A stretch of street about 1.2 m wide with rubbish on it, `what` says how much of each. Drawn four times as large, in centimetres, and every piece is creased."""
    S = CELL * 4; K = S / 120; C = np.zeros((S, S, 3)); A = np.zeros((S, S)); H = np.zeros((S, S)); r = np.random.default_rng(seed); ink = ['#a3271f', '#1f4f86', '#c98a1c', '#2f6f42', '#6c2f6b', '#b8501f']
    edge = lambda d: smooth(0.12, -0.12, d)  # cm outside the outline
    box = lambda x, y, w, h: np.maximum(np.abs(x) - w / 2, np.abs(y) - h / 2)
    for kind, count in what.items():
        for _ in range(count):
            size = dict(leaf=6, bag=21, news=23, packet=13, cup=8, ball=5, sachet=5, cap=3, butt=4, straw=11)[kind]; n = int(size * K); m = (n + 8) / S; cx, cy = (np.clip(r.normal(0.5, 0.2, 2), m, 1 - m) * S).astype(int); t = r.uniform(0, 2 * np.pi); gy, gx = np.mgrid[-n:n, -n:n] / K; x = gx * np.cos(t) + gy * np.sin(t); y = gy * np.cos(t) - gx * np.sin(t)
            q = int(r.integers(1, 1 << 20)); wob = lambda c, k=0: noise(2 * n, 2 * n, c, c, 4, 0.5, seed=q + k) - 0.5
            def crease(k, deep):  # flat facets with a light and a dark side, and the folds between them
                d1, d2, who = cells(2 * n, 2 * n, k, k, q); f = smooth(0.0, 0.16, d2 - d1); return (1 - deep) + deep * (0.45 + 1.1 * who) * (0.72 + 0.28 * f), who * 0.7 + 0.3 * f
            pick = lambda: rgb(ink[r.integers(0, len(ink))]); h = 0.35
            if kind == 'leaf':
                L, w = r.uniform(2.2, 3.6), r.uniform(0.8, 1.3); px = x + y * y * r.uniform(-0.08, 0.08); d = np.abs(px) - w * np.cos(np.clip(y / L, -1, 1) * np.pi / 2) ** 0.8; d = np.where(np.abs(y) > L, 1, d); a = np.maximum(edge(d), edge(np.maximum(np.abs(px) - 0.1, np.maximum(-y, y - L * 1.4)))); c = mix(rgb(['#6b5227', '#8a6a2f', '#4f3d20', '#5d6a2c', '#77542a'][r.integers(0, 5)]) * r.uniform(0.6, 1), rgb('#2f2413'), (np.abs(px) < 0.1)[..., None] * 0.7)
            elif kind == 'bag':  # a thin carrier bag, flat on the ground with its two handles
                h = smooth(0.0, 0.16, np.abs(wob(3, 3))) * 0.6 + smooth(0.0, 0.2, np.abs(wob(6, 4))) * 0.4; f = 0.5 + 0.55 * h; px, py = x + wob(3) * 5, y + wob(3, 1) * 5; d = np.maximum(box(px, py, 22, 27), -box(px, py + 12, 8, 13)); a = edge(d) * (0.6 + 0.25 * f); c = mix(rgb(['#b9c3c4', '#3f6f8f', '#8f3b35'][r.integers(0, 3)]), rgb('#dfe3df'), 0.25) * f[..., None]
            elif kind == 'news':  # half a page of a newspaper: headline, a grey photo and columns
                f, h = crease(4, 0.3); W, L = 28, 20; d = box(x, y, W, L) + wob(5) * 3.4; a = edge(d); ry = y % 0.9; words = noise(2 * n, 2 * n, 60, 60, 2, 0.5, seed=q + 5) > 0.34; col = np.abs((x + 14) % 7 - 3.5) < 3; text = (ry < 0.46) & words & col & (y > -4); head = (np.abs(y + 7) < 1) & (np.abs(x) < 11.5) & (noise(2 * n, 2 * n, 34, 34, 1, 0.5, seed=q + 6) > 0.3); photo = (np.abs(x - 7) < 6) & (np.abs(y - 1) < 4.4)
                c = rgb('#b3ab97') * np.ones(x.shape + (3,)); c = mix(c, rgb('#55514a'), text[..., None] * 0.55); c = mix(c, rgb('#25231f'), head[..., None] * 0.85); c = np.where(photo[..., None], mix(rgb('#3c3a36'), rgb('#99948a'), np.clip(wob(4, 7) * 2 + 0.5, 0, 1)[..., None]), c) * (f * (1 - 0.3 * smooth(0.35, 0, np.abs(x + wob(3, 2)))))[..., None]
            elif kind == 'packet':  # a bag of crisps: pressed seams, a bright band, a badge, torn open so that the foil shows
                f, h = crease(6, 0.6); W, L = r.uniform(10, 13), r.uniform(14, 18); px, py = x + wob(3) * 2.6, y + wob(3, 1) * 2.6; d = box(px, py, W, L) + 0.25 * np.abs((px * 1.6) % 2 - 1) * (np.abs(py) > L / 2 - 0.6); a = edge(d); base = pick(); band = np.abs(py + np.sin(px * 0.5) * 1.3 - 2.4) < 2; c = np.where(band[..., None], rgb('#d8cfae'), base); badge = np.hypot(px / 1.5, py + 2.6) < 2.1; c = np.where(badge[..., None], rgb('#e2d9bd'), c); c = np.where((np.hypot(px / 1.5, py + 2.6) < 1.5)[..., None], pick(), c)
                seam = np.abs(py) > L / 2 - 1.1; c = np.where(seam[..., None], c * (0.75 + 0.35 * (np.sin(px * 9) > 0))[..., None], c); torn = py > L / 2 - 3.2 + wob(6, 3) * 5; c = np.where(torn[..., None], rgb('#a9aaa6'), c) * (f * 1.05)[..., None]
            elif kind == 'cup':  # a paper cup that somebody stepped on
                f, h = crease(4, 0.4); k = np.clip((y + 4.5) / 9, 0, 1); px = x + wob(3) * 1.3; d = np.maximum(np.abs(px) - mix(2.7, 3.9, k), np.abs(y) - 4.5); mouth = np.hypot(px / 3.9, (y - 4.3) / 1.1); a = np.maximum(edge(d), edge((mouth - 1) * 1.2)); c = rgb('#cfc8b6') * np.ones(x.shape + (3,)); c = np.where((np.abs(y + np.sin(px * 1.4) * 0.5 + 0.4) < 1.3)[..., None], pick(), c); c = np.where((mouth < 1)[..., None], rgb('#dcd5c4'), c); c = np.where((mouth < 0.78)[..., None], rgb('#3b2413'), c) * f[..., None]
            elif kind == 'ball':  # a sheet of paper, crumpled up
                f, h = crease(5, 0.75); rr = np.hypot(x, y) / r.uniform(2.6, 3.8) + wob(4) * 0.55; a = edge((rr - 1) * 3); h = h * 0.7 + np.clip(1 - rr, 0, 1); c = rgb(['#c9c2b0', '#b5a98d', '#c4c6c0'][r.integers(0, 3)]) * (f * smooth(1.25, 0.2, rr) * 1.1)[..., None]
            elif kind == 'sachet':  # a strip of small foil sachets, as every kiosk sells them
                f, h = crease(4, 0.45); d = box(x + wob(3) * 0.8, y, 3.2, 5.6); a = edge(d); c = np.where((np.abs(y) > 2.2)[..., None], rgb('#b4b2aa') * (0.7 + 0.4 * (np.sin(x * 11) > 0))[..., None], pick()); c = np.where((np.hypot(x, y) < 1)[..., None], rgb('#d9c27a'), c) * f[..., None]
            elif kind == 'cap': rr = np.hypot(x, y) + 0.08 * np.cos(np.arctan2(y, x) * 21); a = edge(rr - 1.45); c = mix(pick(), rgb('#8d8a84'), smooth(1.0, 1.3, rr)[..., None]); h = 0.5 + 0.5 * smooth(1.45, 1.0, rr)
            elif kind == 'butt': a = edge(box(x, y, 0.8, 4.2)); c = np.where((y > 0.6)[..., None], rgb('#a8723a'), rgb('#cdc8bb')); c = np.where((y < -1.7)[..., None], rgb('#2a2724'), c)
            else: a = edge(box(x + 0.02 * y * y, y, 0.6, 19)); c = np.where((np.sin(y * 2.4 + x) > 0)[..., None], rgb('#b33a30'), rgb('#d5d0c4'))
            dirt = np.clip(0.55 + wob(3, 9) * 1.5, 0, 1) * 0.5; c = np.clip(mix(c * r.uniform(0.66, 0.9), rgb('#4b3f2e') * np.ones(x.shape + (3,)), dirt[..., None]), 0, 1); s = (slice(cy - n, cy + n), slice(cx - n, cx + n)); sh = np.roll(nd.gaussian_filter(a, 4), (3, 4), (0, 1)) * 0.6 * (1 - a)
            for al, co in ((sh, rgb('#050403')), (a, c)): o = al + A[s] * (1 - al); C[s] = np.where(o[..., None] > 1e-4, (co * al[..., None] + C[s] * (A[s] * (1 - al))[..., None]) / np.maximum(o, 1e-4)[..., None], 0); A[s] = o
            H[s] = mix(H[s], (0.3 + np.asarray(h) * 0.7) * (0.35 if kind in ('leaf', 'butt', 'straw') else 0.9), a)
    down = lambda q: q.reshape(CELL, 4, CELL, 4, -1).mean((1, 3)); a = down(A)[..., 0]; return down(C * A[..., None]) / np.maximum(a, 1e-4)[..., None], a, down(H)[..., 0]


CELL = 256
def decals():
    """8 by 8 cells of things that lie on streets and walls. The cell numbers are used by client/src/world/decals.ts."""
    N = CELL * 8; C = np.zeros((N, N, 4)); Hm = np.zeros((N, N)); yy, xx = np.mgrid[0:CELL, 0:CELL]; u = (xx + 0.5) / CELL * 2 - 1; v = (yy + 0.5) / CELL * 2 - 1; rad = np.hypot(u, v)
    def put(i, col, a, h=None, w=1, hh=1):
        y, x = (i // 8) * CELL, (i % 8) * CELL; s = (slice(y, y + CELL * hh), slice(x, x + CELL * w)); C[s] = np.dstack([np.broadcast_to(col, a.shape + (3,)), np.clip(a, 0, 1)]); Hm[s] = 0 if h is None else h
    ns = lambda s, c=4, o=6, g=0.55: noise(CELL, CELL, c, c, o, g, seed=s)
    fade = smooth(1.0, 0.8, np.maximum(np.abs(u), np.abs(v)))
    # 0, 1: cast-iron manhole covers in a concrete collar; 2: slotted drain cover; 3: iron grating
    for i in (0, 1):
        g = ns(100 + i, 8); disc = smooth(0.74, 0.72, rad); collar = smooth(0.97, 0.94, rad + (g - 0.5) * 0.04)
        if i == 0: knob = smooth(0.35, 0.65, np.sin(u * 34) * np.sin(v * 34) * 0.5 + 0.5)
        else: ang = np.arctan2(v, u); knob = np.maximum(smooth(0.5, 0.8, np.sin(rad * 46) * 0.5 + 0.5) * smooth(0.55, 0.6, rad), smooth(0.45, 0.75, np.sin(ang * 14) * 0.5 + 0.5) * smooth(0.56, 0.52, rad) * smooth(0.14, 0.2, rad))
        ring = smooth(0.025, 0.012, np.abs(rad - 0.735)); hole = sum(smooth(0.05, 0.035, np.hypot(u - a, v)) for a in (-0.45, 0.45))
        iron = mix(rgb('#2a2724'), rgb('#6b625a'), (knob * (0.4 + 0.6 * g))[..., None]); iron = mix(iron, rgb('#5a3320'), (smooth(0.5, 0.75, ns(110 + i, 5)) * 0.6)[..., None]); conc = mix(rgb('#6f6b64'), rgb('#9a958b'), g[..., None])
        c = mix(conc, iron, disc[..., None]); dark = np.clip(ring + hole * disc, 0, 1); c = c * (1 - 0.85 * dark)[..., None]; put(i, c, collar, disc * knob * 0.5 - dark * 0.8 + collar * 0.3 + g * 0.12)
    g = ns(120, 8); slab = smooth(0.97, 0.94, np.maximum(np.abs(u), np.abs(v)) + (g - 0.5) * 0.05); slots = sum(smooth(0.05, 0.03, np.abs(v - a)) * smooth(0.6, 0.55, np.abs(u)) for a in (-0.5, -0.17, 0.17, 0.5)); c = mix(rgb('#69655d'), rgb('#a29d92'), g[..., None]) * (1 - 0.9 * np.clip(slots, 0, 1))[..., None]; put(2, c, slab, slab * 0.5 - np.clip(slots, 0, 1) + g * 0.2)
    bars = smooth(0.35, 0.6, np.abs(np.sin(u * 24))); frame = smooth(0.8, 0.84, np.maximum(np.abs(u), np.abs(v))); cross = smooth(0.05, 0.03, np.abs(np.abs(v) - 0.33)); solid = np.clip(bars + frame + cross, 0, 1); g = ns(121, 6); c = mix(rgb('#050505'), mix(rgb('#4a433d'), rgb('#6a3d26'), g[..., None]), solid[..., None]); put(3, c, smooth(0.95, 0.93, np.maximum(np.abs(u), np.abs(v))), solid * 0.9)
    # 4 to 7: cracks, some filled with dirt
    for i in range(4):
        d1, d2, _ = cells(CELL, CELL, 2 + i % 2, 2 + i // 2, 130 + i); w = ns(140 + i, 5); line = nd.map_coordinates(d2 - d1, [np.clip(yy + (w - 0.5) * 46, 0, CELL - 1), np.clip(xx + (ns(150 + i, 5) - 0.5) * 46, 0, CELL - 1)], order=1); keep = smooth(0.35, 0.6, ns(160 + i, 3, 3)); a = smooth(0.034, 0.006, line) * keep * smooth(1, 0.6, rad); put(4 + i, rgb('#0d0b09'), a * 0.92, -a)
    # 8, 9: oil; 10: dried puddle with a pale rim; 11: paan spit; 12, 13: runs of dirt below ledges; 14: rust run; 15: damp patch
    for i in (8, 9): g = ns(170 + i, 3); s = smooth(0.95, 0.35, rad + (g - 0.5) * 1.5); put(i, mix(rgb('#0a0907'), rgb('#1b1712'), g[..., None]), s * (0.45 + 0.5 * ns(180 + i, 6)) * fade)
    g = ns(190, 3); s = rad + (g - 0.5) * 0.9; put(10, mix(rgb('#5d5140'), rgb('#8a7c66'), smooth(0.5, 0.68, s)[..., None]), smooth(0.8, 0.62, s) * (0.25 + 0.75 * smooth(0.45, 0.66, s)) * 0.75 * fade)
    a = np.zeros((CELL, CELL)); r = np.random.default_rng(191)
    for q in range(90): x, y = r.normal(0, 0.24, 2); y = y * 1.2 + abs(x) * 0.3; z = r.uniform(0.01, 0.055) * (1 if q > 12 else 2.4); a = np.maximum(a, smooth(z, z * 0.55, np.hypot((u - x), (v - y) * r.uniform(0.4, 1))))
    for q in range(9): x = r.normal(0, 0.18); a = np.maximum(a, smooth(0.018, 0.008, np.abs(u - x - 0.02 * np.sin(v * 9))) * smooth(-0.05, 0.05, v) * smooth(r.uniform(0.3, 0.9), 0.1, v))
    put(11, mix(rgb('#5a130c'), rgb('#82281a'), ns(192, 6)[..., None]), a * 0.85 * fade)
    for i, (hexa, k) in enumerate([('#12130f', 0.9), ('#1b1a16', 0.75), ('#4c2412', 0.8)]):
        col = noise(CELL, CELL, 2, 22, 4, 0.6, seed=200 + i); wide = noise(CELL, CELL, 1, 5, 4, seed=210 + i); run = (v + 1) / 2; a = smooth(0.45, 0.75, col * 0.55 + wide * 0.65 - run * 0.42) * smooth(1, 0.75, np.abs(u)) * smooth(0, 0.05, run) * smooth(1, 0.55, run)
        if i == 2: a *= smooth(0.75, 0.2, np.abs(u))
        put(12 + i, rgb(hexa), a * k)
    g = ns(220, 3); up = (1 - v) / 2; a = smooth(0.1, 0.55, (1 - up) * 1.15 - (1 - g) * 0.75) * smooth(1, 0.75, np.abs(u)); put(15, mix(rgb('#20231a'), rgb('#3c4028'), ns(221, 7)[..., None]), a * 0.8)
    # 16 to 19: plaster fallen off, showing bricks
    for i in range(4):
        g = ns(230 + i, 3, 6, 0.6); s = rad * (1.0 if i % 2 else 1.15) + (g - 0.5) * 1.35; hole = smooth(0.72, 0.68, s); lip = smooth(0.8, 0.72, s); by, bx = yy // 21, 0; off = (by % 2) * 25; fx = ((xx + off) % 50) / 50.0; fy = (yy % 21) / 21.0; m = np.maximum(smooth(0.06, 0.02, np.minimum(fx, 1 - fx)), smooth(0.12, 0.05, np.minimum(fy, 1 - fy))); idn = np.random.default_rng(240 + i).random((20, 12))[by, ((xx + off) // 50)]
        br = mix(rgb('#7d3a26'), rgb('#a55b3e'), idn[..., None]) * (0.72 + 0.5 * ns(250 + i, 12))[..., None]; br = mix(br, rgb('#8f887c'), np.clip(m + smooth(0.62, 0.8, ns(260 + i, 6)) * 0.8, 0, 1)[..., None]); edge = np.clip(lip - hole, 0, 1); c = mix(br * (0.55 + 0.45 * smooth(0.7, 0.5, s))[..., None], rgb('#a8a296'), edge[..., None]); put(16 + i, c, lip * fade, lip * 0.0 - hole * (1.1 + 0.35 * m) + ns(270 + i, 10) * 0.2 * hole)
    # 20, 21: fallen leaves; 22, 23: what people drop
    pal = ['#6b5227', '#8a6a2f', '#4f3d20', '#5d6a2c', '#77542a']
    for i in range(2):
        im = Image.new('RGBA', (CELL * 2, CELL * 2)); r = np.random.default_rng(280 + i)
        for q in range([85, 46][i]):
            t = Image.new('RGBA', (96, 96)); d = ImageDraw.Draw(t); x, y = np.clip(r.normal(0.5, 0.17, 2), 0.1, 0.9) * CELL * 2; c = pal[r.integers(0, 5)]; w = r.uniform(5, 9); L = r.uniform(12, 22); d.polygon([(48, 48 - L), (48 + w, 48 - L * 0.2), (48 + w * 0.6, 48 + L * 0.5), (48, 48 + L), (48 - w * 0.6, 48 + L * 0.5), (48 - w, 48 - L * 0.2)], fill=c); d.line([(48, 48 - L), (48, 48 + L * 1.4)], fill='#2f2413', width=1)
            t = t.rotate(r.uniform(0, 360), Image.BICUBIC); a = np.asarray(t).astype(float); a[..., :3] *= r.uniform(0.55, 1.0); t = Image.fromarray(a.astype(np.uint8), 'RGBA'); sh = Image.new('RGBA', (96, 96), (5, 4, 3, 0)); sh.putalpha(t.split()[3].filter(ImageFilter.GaussianBlur(3)).point(lambda p: int(p * 0.55))); im.alpha_composite(sh, (int(x) - 45, int(y) - 44)) if 45 < x < CELL * 2 - 52 and 45 < y < CELL * 2 - 52 else None; im.alpha_composite(t, (int(x) - 48, int(y) - 48)) if 48 < x < CELL * 2 - 49 and 48 < y < CELL * 2 - 49 else None
        a = np.asarray(im.resize((CELL, CELL), Image.LANCZOS)) / 255.0; put(20 + i, a[..., :3], a[..., 3], a[..., 3] * 0.35)
    put(22, *litter(282, dict(leaf=15, bag=1, news=1, packet=3, cup=2, ball=2, sachet=6, cap=3, butt=8))); put(23, *litter(287, dict(leaf=11, packet=2, news=1, cup=1, ball=2, sachet=4, straw=1, cap=2, butt=6)))
    # 24: soft edge for contact shadows, dark at the top; 25: soft round shadow; 26: gravel and dust along kerbs; 27: tyre marks
    run = (v + 1) / 2; put(24, rgb('#050403'), np.clip(1 - run * 1.04, 0, 1) ** 2.1 * 0.8); put(25, rgb('#050403'), smooth(1, 0.05, rad) ** 1.4 * 0.85)
    d1, _, who = cells(CELL, CELL, 34, 34, 300); peb = smooth(0.42, 0.3, d1) * (who > 0.72); g = ns(301, 4); a = smooth(0.35, 0.75, g + (1 - np.abs(v)) * 0.35 - 0.1); c = mix(rgb('#6d5f4a'), rgb('#9c9079'), who[..., None]); put(26, np.where(peb[..., None] > 0.4, c, rgb('#6b5a43')), (a * 0.42 + peb * smooth(0.3, 0.6, a)) * smooth(1, 0.55, np.abs(v)) * smooth(1, 0.9, np.abs(u)), peb * 0.8)
    a = (smooth(0.17, 0.12, np.abs(np.abs(v) - 0.55)) * (0.35 + 0.65 * noise(CELL, CELL, 24, 3, 4, seed=302))) * smooth(1, 0.5, np.abs(u)); put(27, rgb('#0b0a09'), a * 0.6)
    # 28 to 31: old patches of tar with a sealed edge
    for i in range(4): g = ns(310 + i, 4); s = np.maximum(np.abs(u) * (1 + 0.1 * i), np.abs(v)) + (g - 0.5) * 0.28; a = smooth(0.86, 0.82, s); rim = smooth(0.12, 0.02, np.abs(s - 0.78)); f = noise(CELL, CELL, 64, 64, 2, seed=320 + i); c = mix(rgb('#191817'), rgb('#3b3936'), (f * 0.8 + 0.2 * g)[..., None]); c = mix(c, rgb('#0c0b0b'), rim[..., None] * 0.7); put(28 + i, c, a * 0.88, a * 0.4 + f * 0.25)
    # cells 32 and up are drawn by the game itself: posters and painted notices
    a = C[..., 3]; solid = a > 0.04
    for i in range(32):  # spread colour under the transparent parts of each cell
        y, x = (i // 8) * CELL, (i % 8) * CELL; s = (slice(y, y + CELL), slice(x, x + CELL)); m = solid[s]
        if m.any() and not m.all(): idx = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); C[s][..., :3] = C[s][..., :3][idx[0], idx[1]]
    save('decals_diff.webp', C[:N // 2], 86)
    nor = np.zeros((N // 2, N, 3)) + [0.5, 0.5, 1.0]
    for i in range(32): y, x = (i // 8) * CELL, (i % 8) * CELL; s = (slice(y, y + CELL), slice(x, x + CELL)); nor[s] = normal(nd.gaussian_filter(Hm[s], 0.7), 3.2) if np.ptp(Hm[s]) else nor[s]
    save('decals_nor.webp', nor, 84)


if __name__ == '__main__':
    want = sys.argv[1:] or ['bark', 'leaves', 'frond', 'decals']
    for w in want: {'bark': bark, 'leaves': leaves, 'frond': frond, 'decals': decals}[w]()
