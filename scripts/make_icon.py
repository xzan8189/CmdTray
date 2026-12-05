# scripts/make_icon.py — genera icon-src.png 1024x1024 per CmdTray
from PIL import Image, ImageDraw, ImageFont

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
# rettangolo scuro arrotondato
d.rounded_rectangle([32, 32, S - 32, S - 32], radius=180, fill=(24, 26, 32, 255))
# accento blu in basso (richiamo del pill)
d.rounded_rectangle([32, S - 220, S - 32, S - 32], radius=90, fill=(59, 130, 246, 255))
# glyph ">_" in monospace
font = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 380)
d.text((S // 2, S // 2 - 60), ">_", font=font, fill=(238, 238, 238, 255), anchor="mm")
img.save("icon-src.png")
print("ok icon-src.png")