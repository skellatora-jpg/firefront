import sys, math, os
import numpy as np
from PIL import Image, ImageFilter
DL = '/tmp/claude-0/s/570087963266/scratchpad/story/dl/'
W, H = 1600, 900
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
U, V = xx / W, yy / H

def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], np.float32) / 255

def noise(seed, scale, oct=5):
    r = np.random.RandomState(seed); out = np.zeros((H, W), np.float32); amp = 1; tot = 0
    for o in range(oct):
        gw, gh = max(2, int(scale * 2**o * W / H)), max(2, int(scale * 2**o))
        g = Image.fromarray((r.rand(gh, gw) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
        out += np.array(g, np.float32) / 255 * amp; tot += amp; amp *= 0.5
    return out / tot

def ss(e0, e1, x): t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def gradient(stops):
    img = np.zeros((H, W, 3), np.float32); ys = [s[0] for s in stops]
    for c in range(3): img[..., c] = np.interp(V, ys, [hexc(s[1])[c] for s in stops])
    return img

def ridge(seed, base, amp, rough=6):
    r = np.random.RandomState(seed); pts = r.rand(rough + 3)
    xs = np.linspace(0, 1, len(pts)); line = np.interp(np.linspace(0, 1, W), xs, pts)
    n = r.rand(W // 8 + 2); fine = np.interp(np.linspace(0, 1, W), np.linspace(0, 1, len(n)), n)
    return (base - amp * (line * 0.8 + fine * 0.2)) * H

def spires(seed, count, ymin, ymax, wmin, wmax):
    r = np.random.RandomState(seed); m = np.zeros((H, W), bool)
    for _ in range(count):
        x = r.randint(0, W); w = r.randint(wmin, wmax); top = int((ymax - (ymax - ymin) * r.rand() ** 1.8) * H)
        m[top:, max(0, x - w // 2):x + w // 2] = True
        # broken battlements / side towers
        if r.rand() < 0.5:
            sw = max(4, w // 2); st = top + int(r.uniform(0.05, 0.15) * H); sx = x + (w // 2 + sw // 2) * (1 if r.rand() < 0.5 else -1)
            m[st:, max(0, sx - sw // 2):sx + sw // 2] = True
        if r.rand() < 0.35:
            continue
        tip = int(w * r.uniform(0.6, 3.0))
        for k in range(tip):
            hw = int((w // 2) * (1 - k / tip)); yk = top - k
            if yk >= 0: m[yk, max(0, x - hw):x + hw + 1] = True
    return m

def background(spec):
    p = spec
    img = gradient(p['sky'])
    if p.get('clouds'):
        c = p['clouds']; n = noise(c.get('seed', 1), c.get('scale', 3))
        mask = ss(c.get('thr', 0.5), c.get('thr', 0.5) + 0.12, n) * (1 - ss(c.get('ylim', 0.7) - 0.15, c.get('ylim', 0.7), V))
        mask = np.round(mask * 3) / 3  # cel bands
        col = hexc(c['color']); img = img * (1 - mask[..., None] * c.get('a', 0.6)) + col * mask[..., None] * c.get('a', 0.6)
        sh = np.round(ss(c.get('thr', 0.5) + 0.1, c.get('thr', 0.5) + 0.25, n) * 2) / 2 * (1 - ss(c.get('ylim', 0.7) - 0.15, c.get('ylim', 0.7), V))
        img = img * (1 - sh[..., None] * 0.25) + hexc(c.get('hi', c['color'])) * sh[..., None] * 0.25
    for g in p.get('glows', []):
        cx, cy, rx, ry = g['at']; ang = g.get('rot', 0)
        dx, dy = U - cx, (V - cy)
        ca, sa = math.cos(ang), math.sin(ang); u2 = (dx * ca + dy * sa) / rx; v2 = (-dx * sa + dy * ca) / ry
        d = np.sqrt(u2 * u2 + v2 * v2); k = np.exp(-d * d * 2.2) * g.get('a', 1)
        img = img + hexc(g['color']) * k[..., None]
    if p.get('stars'):
        r = np.random.RandomState(7); s = r.rand(H, W) > 0.9985; img[s] = np.maximum(img[s], 0.85)
    for L in p.get('layers', []):
        m = np.zeros((H, W), bool)
        if 'ridge' in L: rl = ridge(L['seed'], *L['ridge']); m |= yy >= rl[None, :]
        if 'spires' in L: m |= spires(L['seed'] + 99, *L['spires'])
        col = hexc(L['color']); img[m] = img[m] * (1 - L.get('a', 1)) + col * L.get('a', 1)
        if L.get('fog'):
            f = hexc(L['fog']); fy = ss(L['fogy'][0], L['fogy'][1], V) * (1 - ss(L['fogy'][1], L['fogy'][2], V))
            img = img * (1 - fy[..., None] * L.get('foga', 0.4)) + f * fy[..., None] * L.get('foga', 0.4)
    if p.get('particles'):
        q = p['particles']; r = np.random.RandomState(q.get('seed', 3)); col = hexc(q['color'])
        pim = Image.new('L', (W, H), 0); from PIL import ImageDraw; d = ImageDraw.Draw(pim)
        for _ in range(q.get('n', 300)):
            x, y = r.rand() * W, r.rand() * H * q.get('ymax', 1); s = r.uniform(*q.get('size', (1, 3)))
            if q.get('streak'): d.line([x, y, x + q['streak'][0], y + q['streak'][1]], fill=int(255 * r.uniform(0.3, 0.9)), width=1)
            else: d.ellipse([x - s, y - s, x + s, y + s], fill=int(255 * r.uniform(0.4, 1)))
        pa = np.array(pim.filter(ImageFilter.GaussianBlur(q.get('blur', 0.6))), np.float32)[..., None] / 255 * q.get('a', 0.8)
        img = img * (1 - pa) + col * pa
    return np.clip(img, 0, 1)

def load_layer(src, lo=4, hi=40, box=None, feather=0, kill_gray=True):
    im = np.array(Image.open(DL + src + '.png').convert('RGBA')).astype(np.float32)
    rgb, a = im[..., :3] / 255, im[..., 3]
    al = np.clip((a - lo) / (hi - lo), 0, 1)
    if kill_gray:
        lum = rgb.mean(2) * 255; sat = (rgb.max(2) - rgb.min(2)) * 255
        al[(np.abs(lum - 127) < 3) & (sat < 3)] = 0
    if box:
        x0, y0, x1, y1 = box; m = np.zeros_like(al); m[y0:y1, x0:x1] = 1
        if feather: m = np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(feather)), np.float32) / 255
        al = al * m
    return rgb, al

def place(canvas, rgb, al, scale=1.0, cx=0.5, cy=0.5, flip=False, grade=None, gk=0.0, dim=1.0, blur=0):
    h0, w0 = al.shape; s = scale * W / w0; nw, nh = int(w0 * s), int(h0 * s)
    rim = Image.fromarray((np.dstack([rgb, al]) * 255).astype(np.uint8), 'RGBA').resize((nw, nh), Image.LANCZOS)
    if flip: rim = rim.transpose(Image.FLIP_LEFT_RIGHT)
    if blur: rim = rim.filter(ImageFilter.GaussianBlur(blur))
    L = np.array(rim, np.float32) / 255; lr, la = L[..., :3] * dim, L[..., 3:]
    if grade is not None: lr = lr * (1 - gk) + lr * hexc(grade) * 1.6 * gk
    x0 = int(cx * W - nw / 2); y0 = int(cy * H - nh / 2)
    sx0, sy0 = max(0, -x0), max(0, -y0); dx0, dy0 = max(0, x0), max(0, y0)
    ww, hh = min(nw - sx0, W - dx0), min(nh - sy0, H - dy0)
    if ww <= 0 or hh <= 0: return canvas
    seg = canvas[dy0:dy0 + hh, dx0:dx0 + ww]; A = la[sy0:sy0 + hh, sx0:sx0 + ww]
    canvas[dy0:dy0 + hh, dx0:dx0 + ww] = seg * (1 - A) + lr[sy0:sy0 + hh, sx0:sx0 + ww] * A
    return canvas

def from_image(path, crop=None, blur=0, dim=1.0, tint=None, tk=0):
    im = Image.open(path).convert('RGB')
    if crop: x0, y0, x1, y1 = crop; im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
    im = im.resize((W, H), Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    a = np.array(im, np.float32) / 255 * dim
    if tint: a = a * (1 - tk) + a * hexc(tint) * 1.6 * tk
    return np.clip(a, 0, 1)

def vignette(img, k=0.55):
    d = np.sqrt(((U - 0.5) * 1.2) ** 2 + ((V - 0.5) * 1.0) ** 2); v = 1 - k * ss(0.35, 0.85, d)
    return img * v[..., None]

def save(img, out):
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out, 'WEBP', quality=80, method=6)
