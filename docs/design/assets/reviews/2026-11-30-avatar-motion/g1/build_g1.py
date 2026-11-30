"""Build native sprites and contact sheets from 16 independent RGBA masters.

Usage: python build_g1.py DIRECTORY_WITH_AVATAR_MASTERS
Masters use avatar-<class>-<desktop|phone>.png. Requires Pillow.
"""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
ASSETS = OUT.parents[5] / "web/public/pixel-ui/v1"
CLASSES = ("warrior", "mage", "ranger", "rogue", "physician", "bard", "alchemist", "cartographer")
SIZES = {"desktop": (128, 160, 149, 64, 156), "phone": (104, 128, 119, 52, 125)}
NEAREST = Image.Resampling.NEAREST


def sprite(path, platform, reduce=True):
    width, height, body, center, baseline = SIZES[platform]
    original = Image.open(path).convert("RGBA")
    mask = original.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    box = mask.getbbox()
    if not box or mask.getextrema() != (0, 255):
        raise ValueError(f"Expected a transparent cutout: {path}")
    original.putalpha(mask)
    art = original.crop(box)
    art = art.resize((round(art.width * body / art.height), body), NEAREST)
    mask = art.getchannel("A")
    feet = baseline_center(mask)
    x, y = center - feet, baseline + 1 - mask.getbbox()[3]
    if reduce:
        if path.name == "avatar-warrior-desktop.png":
            soften_warrior_highlights(art, x, y)
        opaque = [pixel[:3] for pixel in art.getdata() if pixel[3]]
        strip = Image.new("RGB", (len(opaque), 1))
        strip.putdata(opaque)
        limit = 31 if platform == "desktop" else 27
        palette = strip.quantize(colors=limit, method=Image.Quantize.MAXCOVERAGE)
        art = art.convert("RGB").quantize(palette=palette,
                                         dither=Image.Dither.NONE).convert("RGBA")
        art.putalpha(mask)
    frame = Image.new("RGBA", (width, height))
    frame.alpha_composite(art, (x, y))
    if reduce:
        verify(frame, platform, path)
    return frame


def soften_warrior_highlights(art, left, top):
    # The generated master puts cross-shaped glints on five armor plates.
    for center_x, center_y in ((66, 32), (45, 72), (68, 85), (50, 120), (83, 120)):
        x, y = center_x - left, center_y - top
        for py in range(y - 4, y + 5):
            for px in range(x - 4, x + 5):
                r, g, b, a = art.getpixel((px, py))
                if a and min(r, g, b) >= 220:
                    art.putpixel((px, py), (168, 168, 183, a))


def baseline_center(mask):
    bottom = mask.getbbox()[3]
    left, _, right, _ = mask.crop((0, bottom - 4, mask.width, bottom)).getbbox()
    return (left + right) // 2


def verify(frame, platform, path):
    width, height, body, center, baseline = SIZES[platform]
    mask = frame.getchannel("A")
    x1, y1, x2, y2 = mask.getbbox()
    assert set(mask.getdata()) == {0, 255}, path
    assert y2 - y1 == body and y2 == baseline + 1, path
    assert baseline_center(mask) == center, path
    assert x1 > 0 and y1 > 0 and x2 < width and y2 < height, path
    assert len(frame.getcolors(32) or []) in range(2, 33), path


def comparison(originals, frames):
    groups = [(scale, 86 + 3 * 140 * scale) for scale in (1, 4)]
    sheet = Image.new("RGB", (sum(width for _, width in groups), 8 * 670 + 30), "#181c24")
    draw = ImageDraw.Draw(sheet)
    offset = 0
    for scale, width in groups:
        draw.text((offset + 10, 8), f"{scale}x", fill="white")
        for row, name in enumerate(CLASSES):
            top = 25 + row * 670
            draw.text((offset + 10, top + 12), name, fill="white")
            panels = [originals[name, "desktop"], frames[name, "desktop"], frames[name, "phone"]]
            labels = ["Original 149", "Desktop", "Phone"]
            for column, (im, label) in enumerate(zip(panels, labels)):
                left = offset + 82 + column * 140 * scale
                draw.text((left, top + 3), label, fill="white")
                panel = im.resize((im.width * scale, im.height * scale), NEAREST)
                sheet.paste(panel, (left, top + 20 + (160 - im.height) * scale), panel)
        offset += width
    sheet.save(OUT / "compare.png")


def scenes(frames):
    home = ASSETS / "scenes/home"
    layout = json.loads((home / "layout.json").read_text(encoding="utf-8"))
    for platform, (_, _, _, cx, cy) in SIZES.items():
        bg = Image.open(home / f"{platform}-architecture.png").convert("RGBA")
        columns = 2
        w, h = bg.size
        assert bg.size == (layout[platform]["width"], layout[platform]["height"])
        grid = Image.new("RGBA", (w * columns, h * 4))
        for index, name in enumerate(CLASSES):
            scene = bg.copy()
            gx, gy = layout[platform]["avatarSlots"][name]["ground"]
            scene.alpha_composite(frames[name, platform], (gx - cx, gy - cy))
            grid.paste(scene, ((index % columns) * w, (index // columns) * h))
        grid.save(OUT / f"scene-{platform}.png")
        grid.resize((grid.width * 2, grid.height * 2), NEAREST).save(
            OUT / f"scene-{platform}-2x.png")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("masters", type=Path)
    args = parser.parse_args()
    frames, originals = {}, {}
    for name in CLASSES:
        for platform in SIZES:
            filename = f"avatar-{name}-{platform}.png"
            frame = frames[name, platform] = sprite(args.masters / filename, platform)
            frame.save(OUT / filename)
            if platform == "desktop":
                originals[name, platform] = sprite(ASSETS / "avatars" / f"{name}-full.png",
                                                    platform, reduce=False)
            print(filename, len(frame.getcolors(32)) - 1, "opaque colors")
    comparison(originals, frames)
    scenes(frames)


if __name__ == "__main__":
    main()
