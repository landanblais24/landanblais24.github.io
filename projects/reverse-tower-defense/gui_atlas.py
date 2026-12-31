# Packs the pictures from gui_icons.py into 1024x1024 sheets and writes the lookup table for
# ReplicatedStorage.Shared.Config.Icons. Run: py gui_atlas.py <folder with the pictures>
import os, random, sys
from PIL import Image, ImageDraw, ImageFilter
src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
SKY = {"MapMossgateMeadows": ((86, 168, 240), (206, 238, 255)), "MapSunscarDunes": ((240, 150, 84), (255, 226, 160)), "MapRimefallPass": ((60, 110, 210), (190, 228, 255))}
names = sorted(f[:-4] for f in os.listdir(src) if f.endswith(".png"))
small = [n for n in names if not n.startswith("Map") and n != "VictoryBanner"]
table = []
for page in range(0, len(small), 16):
    sheet = Image.new("RGBA", (1024, 1024))
    for i, n in enumerate(small[page:page + 16]):
        x, y = i % 4 * 256, i // 4 * 256
        sheet.paste(Image.open(f"{src}/{n}.png"), (x, y))
        table.append(f"\t{n} = {{ {page // 16 + 1}, {x}, {y}, 256, 256 }},")
    sheet.save(f"{here}/gui_icons_{page // 16 + 1}.png")
page = (len(small) + 15) // 16 + 1
sheet = Image.new("RGBA", (1024, 1024))
random.seed(5)
for n, (x, y) in {"MapMossgateMeadows": (0, 0), "MapSunscarDunes": (512, 0), "MapRimefallPass": (0, 384)}.items():
    a, b = SKY[n]
    sky = Image.new("RGBA", (512, 384))
    d = ImageDraw.Draw(sky)
    for r in range(384):
        d.line([(0, r), (512, r)], fill=tuple(int(a[k] + (b[k] - a[k]) * r / 384) for k in range(3)) + (255,))
    cl = Image.new("RGBA", sky.size, (255, 255, 255, 0))
    c = ImageDraw.Draw(cl)
    for _ in range(9):
        cx, cy, s = random.randint(0, 512), random.randint(40, 380), random.randint(16, 34)
        for k in range(5):
            c.ellipse([cx + (k - 2) * s - s, cy - s * 0.6 + abs(k - 2) * 5, cx + (k - 2) * s + s, cy + s * 0.6], fill=(255, 255, 255, 120))
    sky.alpha_composite(cl.filter(ImageFilter.GaussianBlur(5)))
    sky.alpha_composite(Image.open(f"{src}/{n}.png").convert("RGBA"))
    sheet.paste(sky, (x, y))
    table.append(f"\t{n} = {{ {page}, {x}, {y}, 512, 384 }},")
v = Image.open(f"{src}/VictoryBanner.png").crop((0, 0, 1024, 512)).resize((512, 256), Image.LANCZOS)
sheet.paste(v, (512, 384))
table.append(f"\tVictoryBanner = {{ {page}, 512, 384, 512, 256 }},")
sheet.save(f"{here}/gui_icons_{page}.png")
open(f"{here}/gui_icons_table.txt", "w").write("\n".join(table))
print(page, "sheets", len(table), "icons")
