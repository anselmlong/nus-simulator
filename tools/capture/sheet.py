#!/usr/bin/env python3
"""Contact sheet: sheet.py OUT.jpg DIR[,DIR...] [spot ids...]. One row per spot, one column per directory."""
import pathlib, sys
from PIL import Image, ImageDraw
out, dirs, ids = sys.argv[1], [pathlib.Path(d) for d in sys.argv[2].split(",")], sys.argv[3:]
ids = ids or sorted(p.stem for p in dirs[0].glob("*.jpg"))
W, H, cols = 400, 225, 4 if len(dirs) == 1 else len(dirs)
cells = [(d / f"{i}.jpg", i) for i in ids for d in dirs]
rows = -(-len(cells) // cols)
s = Image.new("RGB", (W * cols, H * rows)); dr = ImageDraw.Draw(s)
for n, (p, i) in enumerate(cells):
    x, y = n % cols * W, n // cols * H
    if p.exists(): s.paste(Image.open(p).convert("RGB").resize((W, H)), (x, y))
    dr.rectangle((x, y, x + 8 * len(i), y + 13), fill="black"); dr.text((x + 2, y + 1), i, fill="white")
s.save(out, quality=80)
