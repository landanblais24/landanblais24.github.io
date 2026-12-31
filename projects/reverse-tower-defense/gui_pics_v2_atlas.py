# Packs the gui_pics_v2.py pictures into gui_icons_v2_6.png (same places as the old sheet 6).
import os, random, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
SKY = {"MapMossgateMeadows": ((46, 132, 240), (196, 238, 255)), "MapSunscarDunes": ((232, 104, 74), (255, 222, 140)), "MapRimefallPass": ((58, 70, 190), (170, 226, 255))}
sheet = Image.new("RGBA", (1024, 1024))
random.seed(5)
def pop(im, c=1.25):
    a = im.getchannel("A")
    im = ImageEnhance.Contrast(ImageEnhance.Color(im.convert("RGB")).enhance(c)).enhance(1.05)
    im.putalpha(a)
    return im
def edge(im, w):
    fat = im.getchannel("A").point(lambda v: 255 if v > 110 else 0).filter(ImageFilter.MaxFilter(w)).filter(ImageFilter.GaussianBlur(2)).point(lambda v: max(0, min(255, (v - 60) * 3)))
    o = Image.new("RGBA", im.size, (24, 14, 54, 0))
    o.putalpha(fat)
    o.alpha_composite(im)
    return o
for n, at in {"MapMossgateMeadows": (0, 0), "MapSunscarDunes": (512, 0), "MapRimefallPass": (0, 384)}.items():
    a, b = SKY[n]
    sky = Image.new("RGBA", (1024, 768))
    d = ImageDraw.Draw(sky)
    for r in range(768):
        d.line([(0, r), (1024, r)], fill=tuple(int(a[k] + (b[k] - a[k]) * r / 768) for k in range(3)) + (255,))
    for _ in range(9):                                               # puffy clouds with a shaded belly
        cx, cy, s = random.randint(0, 1024), random.randint(60, 740), random.randint(30, 62)
        for dy, col in ((s * 0.18, tuple(int(v * 0.86) for v in b)), (0, (255, 255, 255))):
            cl = Image.new("RGBA", sky.size, (*col, 0))
            c = ImageDraw.Draw(cl)
            for k in range(-2, 3):
                r = s * (1.05 - abs(k) * 0.26)
                c.ellipse([cx + k * s * 0.85 - r, cy - r * 0.75 + dy, cx + k * s * 0.85 + r, cy + r * 0.6 + dy], fill=(*col, 215))
            sky.alpha_composite(cl.filter(ImageFilter.GaussianBlur(3)))
    sky.alpha_composite(edge(pop(Image.open(f"{src}/{n}.png").convert("RGBA")), 5))
    sheet.paste(sky.resize((512, 384), Image.LANCZOS), at)
sheet.paste(edge(pop(Image.open(f"{src}/VictoryBanner.png").convert("RGBA")), 7).resize((512, 256), Image.LANCZOS), (512, 384))
sheet.save(f"{here}/gui_icons_v2_6.png")
