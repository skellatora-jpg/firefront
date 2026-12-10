import json, sys
from PIL import Image, ImageDraw
L = json.load(open(sys.argv[1])); out = sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 6
ims = [Image.open(p) for p, _ in L]; w, h = ims[0].size; rows = (len(ims) + cols - 1) // cols
M = Image.new('RGB', (w * cols, h * rows), 'white'); d = ImageDraw.Draw(M)
for i, (im, (_, s)) in enumerate(zip(ims, L)):
    x, y = i % cols * w, i // cols * h; M.paste(im.convert('RGB'), (x, y)); d.text((x + 4, y + 4), s, fill='black')
M.save(out)
