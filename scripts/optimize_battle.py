"""Turns the battle pictures into smaller WebP files. Usage: python scripts/optimize_battle.py [--replace]

Without --replace the .webp stays next to the .png. With --replace the .png is deleted once converted
(whoever made the originals keeps them).
Sizes: bosses 768 px (shown at about 300-400 px), team 512 px, group 1024 px wide, backdrops 1600 px wide.
"""
import sys, glob, os
from PIL import Image

REPLACE = "--replace" in sys.argv
GROUPS = [  # (pattern, largest width, quality, has transparency)
    ("assets/bosses/golem/*.png", 768, 86, True),
    ("assets/bosses/dragon/*.png", 768, 86, True),
    ("assets/vale/vale_*.png", 512, 86, True),
    ("assets/loki/loki_*.png", 512, 86, True),
    ("assets/haru/haru_*.png", 512, 86, True),
    ("assets/team/team_*.png", 1024, 86, True),
    ("assets/bosses/scenes/*.png", 1600, 80, False),
]
before = after = 0
for pattern, width, quality, transparent in GROUPS:
    for path in sorted(glob.glob(pattern)):
        picture = Image.open(path).convert("RGBA" if transparent else "RGB")
        if picture.width > width:
            picture = picture.resize((width, round(picture.height * width / picture.width)), Image.LANCZOS)
        target = os.path.splitext(path)[0] + ".webp"
        picture.save(target, "WEBP", quality=quality, method=6, alpha_quality=100)
        before += os.path.getsize(path)
        after += os.path.getsize(target)
        print(f"{path:52s} {os.path.getsize(path)//1024:5d} KB -> {os.path.getsize(target)//1024:4d} KB  {picture.size}")
        if REPLACE:
            os.remove(path)
print(f"TOTAL {before/1048576:.1f} MB -> {after/1048576:.1f} MB")
