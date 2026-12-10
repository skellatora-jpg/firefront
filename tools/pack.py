#!/usr/bin/env python3
"""Pack Blender frame renders into WebP sprite sheets (8 cols x 3 rows, 21 frames).
usage: pack.py <frames_dir> <out_dir> [target_ppm]"""
import json, os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
PPM = float(sys.argv[3]) if len(sys.argv) > 3 else 48
COLS = 8
os.makedirs(out, exist_ok=True)
meta_in = json.load(open(os.path.join(src, 'meta_units.json')))
meta_out = {}
outmeta = os.path.join(out, 'meta.json')
if os.path.exists(outmeta):
    meta_out = json.load(open(outmeta))
for key, m in meta_in.items():
    n = m['n']
    paths = [os.path.join(src, f'{key}_{i:02d}.png') for i in range(n)]
    if not all(os.path.exists(p) for p in paths):
        continue
    frames = [Image.open(p).convert('RGBA') for p in paths]
    # union bbox of alpha across all frames -> consistent anchor
    box = None
    for im in frames:
        b = im.getchannel('A').point(lambda a: 255 if a > 6 else 0).getbbox()
        if not b: continue
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    if box is None: continue
    pad = 2
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(m['fw'], box[2] + pad), min(m['fh'], box[3] + pad))
    k = PPM / m['ppm']
    cw, ch = box[2] - box[0], box[3] - box[1]
    fw, fh = max(1, round(cw * k)), max(1, round(ch * k))
    rows = (n + COLS - 1) // COLS
    sheet = Image.new('RGBA', (fw * COLS, fh * rows), (0, 0, 0, 0))
    for i, im in enumerate(frames):
        f = im.crop(box).resize((fw, fh), Image.LANCZOS)
        sheet.paste(f, ((i % COLS) * fw, (i // COLS) * fh))
    sheet.save(os.path.join(out, key + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=90)
    meta_out[key] = {'fw': fw, 'fh': fh, 'ox': round((m['ox'] - box[0]) * k, 2), 'oy': round((m['oy'] - box[1]) * k, 2), 'ppm': PPM, 'n': n, 'cols': COLS}
    print('packed', key, fw, fh)
json.dump(meta_out, open(outmeta, 'w'))
# also emit JS so the page can load meta without fetch
with open(os.path.join(out, 'meta.js'), 'w') as f:
    f.write('const SPRITE_META = ' + json.dumps(meta_out) + ';\n')
