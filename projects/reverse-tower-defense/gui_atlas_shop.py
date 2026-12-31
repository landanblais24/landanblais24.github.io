# Packs the gui_icons_shop.py pictures into sheets 7 and 8, plus a white Glow that the menus
# tint. Run: py gui_atlas_shop.py <folder with the pictures>
import math, os, sys
from PIL import Image
src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
glow = Image.new("RGBA", (256, 256))
for y in range(256):
    for x in range(256):
        dx, dy = (x - 127.5) / 127.5, (y - 127.5) / 127.5
        r = math.hypot(dx, dy)
        f = max(0, 1 - r)
        glow.putpixel((x, y), (255, 255, 255, int(255 * f ** 1.6)))
names = sorted(f[:-4] for f in os.listdir(src) if f.endswith(".png"))
pics = [(n, Image.open(f"{src}/{n}.png")) for n in names] + [("Glow", glow)]
for page in range(0, len(pics), 16):
    sheet = Image.new("RGBA", (1024, 1024))
    for i, (n, im) in enumerate(pics[page:page + 16]):
        x, y = i % 4 * 256, i // 4 * 256
        sheet.paste(im, (x, y))
        print(f"\t{n} = {{ {page // 16 + 7}, {x}, {y}, 256, 256 }},")
    sheet.save(f"{here}/gui_icons_{page // 16 + 7}.png")
