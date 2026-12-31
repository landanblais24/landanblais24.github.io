# Finishes the gui_icons_v2.py pictures (dark outline, a little more colour) and packs them into
# 1024x1024 sheets gui_icons_v2_<n>.png. Run: py gui_atlas_v2.py <folder> <first sheet number>
import os, sys
from PIL import Image, ImageChops, ImageEnhance, ImageFilter
src, first, here = sys.argv[1], int(sys.argv[2]), os.path.dirname(os.path.abspath(__file__))
names = sorted(f[:-4] for f in os.listdir(src) if f.endswith(".png"))
rows = []
for page in range(0, len(names), 16):
    sheet = Image.new("RGBA", (1024, 1024))
    for i, n in enumerate(names[page:page + 16]):
        im = Image.open(f"{src}/{n}.png").convert("RGBA")
        a = im.getchannel("A")
        im = ImageEnhance.Contrast(ImageEnhance.Color(im.convert("RGB")).enhance(1.3)).enhance(1.06)
        im.putalpha(a)
        solid = a.point(lambda v: 255 if v > 110 else 0).filter(ImageFilter.MedianFilter(5))
        fat = solid.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3)).point(lambda v: max(0, min(255, (v - 60) * 3)))
        out = Image.new("RGBA", im.size, (24, 14, 54, 0))
        out.putalpha(fat)
        im.putalpha(ImageChops.darker(a, fat))                          # no loose specks outside the shape
        out.alpha_composite(im)
        x, y = i % 4 * 256, i // 4 * 256
        sheet.paste(out.resize((256, 256), Image.LANCZOS), (x, y))
        rows.append(f"\t{n} = {{ {first + page // 16}, {x}, {y}, 256, 256 }},")
    sheet.save(f"{here}/gui_icons_v2_{page // 16 + 1}.png")
open(f"{here}/gui_icons_v2_table.txt", "w").write("\n".join(rows))
print(len(rows), "icons")
