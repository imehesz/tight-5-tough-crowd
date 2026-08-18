#!/usr/bin/env python3
"""Turn raw Higgsfield output in art_raw/ into game-ready files in public/assets/art/.

Trims dead margins, crops the generated cards' letterbox border, and downscales
to sane in-game sizes so the browser isn't decoding 1k textures for a 60px icon.
Safe to re-run; it always rebuilds from art_raw/.
"""
import pathlib, sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "art_raw"
OUT = ROOT / "public/assets/art"
OUT.mkdir(parents=True, exist_ok=True)


def trim_alpha(im, thresh=8):
    """Crop away fully/near transparent margins."""
    a = im.getchannel("A")
    bbox = a.point(lambda v: 255 if v > thresh else 0).getbbox()
    return im.crop(bbox) if bbox else im


def trim_border_color(im, tol=26):
    """Crop a uniform solid border (the dark matte the model puts around cards)."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    bg = px[2, 2]

    def row_uniform(y):
        return all(sum(abs(c - b) for c, b in zip(px[x, y], bg)) < tol for x in range(0, w, max(1, w // 80)))

    def col_uniform(x):
        return all(sum(abs(c - b) for c, b in zip(px[x, y], bg)) < tol for y in range(0, h, max(1, h // 80)))

    top = 0
    while top < h - 1 and row_uniform(top): top += 1
    bot = h - 1
    while bot > top and row_uniform(bot): bot -= 1
    left = 0
    while left < w - 1 and col_uniform(left): left += 1
    right = w - 1
    while right > left and col_uniform(right): right -= 1

    if right - left < w * 0.4 or bot - top < h * 0.4:
        return im  # refuse a crop that ate the image
    return im.crop((left, top, right + 1, bot + 1))


def punch_frame_window(im, thresh=42):
    """The generated frame has a SOLID slate panel in the middle. The game draws
    the portrait and rules text underneath the frame, so that panel has to become
    a transparent window. Flood filling from the centre keeps the thin inner
    bevel intact -- a plain rectangular cut would eat it."""
    from PIL import ImageDraw
    rgb = im.convert("RGB")
    w, h = rgb.size
    marker = (255, 0, 255)
    ImageDraw.floodfill(rgb, (w // 2, h // 2), marker, thresh=thresh)

    px_rgb = rgb.load()
    out = im.copy()
    px_out = out.load()
    cut = 0
    for y in range(h):
        for x in range(w):
            if px_rgb[x, y] == marker:
                r, g, b, a = px_out[x, y]
                px_out[x, y] = (r, g, b, 0)
                cut += 1
    frac = cut / (w * h)
    if frac < 0.15 or frac > 0.80:
        raise SystemExit(f"frame window cut looks wrong ({frac:.1%} of the image) -- check the frame art")
    print(f"  frame window: {frac:.1%} of the frame made transparent")
    return out


def key_green(im):
    """Knock out the chroma-key green backdrop the logo is generated on.

    Asking the model for a transparent background yields a painted checkerboard,
    so the logo is generated on flat green and keyed here instead. Also despills
    the green fringe left around the edges.
    """
    px = im.load()
    w, h = im.size
    cut = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if g > 90 and g > r * 1.55 and g > b * 1.55:      # clearly backdrop
                px[x, y] = (r, g, b, 0)
                cut += 1
            elif g > 60 and g > r * 1.15 and g > b * 1.15:    # green fringe
                keep = max(r, b)
                px[x, y] = (r, keep, b, a)

    frac = cut / (w * h)
    if frac < 0.10 or frac > 0.92:
        raise SystemExit(f"green key looks wrong ({frac:.1%} removed) -- check the logo art")
    print(f"  keyed out {frac:.1%} of the logo as background")
    return im


def fit(im, w, h):
    return im.resize((w, h), Image.LANCZOS)


def save(im, name, jpeg=False):
    """Photographic art ships as JPEG -- the venue plates are 1.4MB as PNG and
    ~140KB as JPEG, and none of them need an alpha channel."""
    if jpeg:
        p = OUT / f"{name}.jpg"
        im.convert("RGB").save(p, quality=82, optimize=True, progressive=True)
    else:
        p = OUT / f"{name}.png"
        im.save(p, optimize=True)
    print(f"  -> {p.relative_to(ROOT)}  {im.size[0]}x{im.size[1]}  {p.stat().st_size // 1024}KB")


def load(name):
    for cand in (RAW / f"{name}.png",):
        if cand.exists():
            return Image.open(cand).convert("RGBA")
    return None


jobs = []

# The frame's exact geometry is baked into src/ui/theme.js FRAME -- resize only,
# never crop it, or the panel fractions stop lining up.
def widen(im, w):
    return im.resize((w, max(1, round(w * im.size[1] / im.size[0]))), Image.LANCZOS)

jobs.append(("card_frame", "frame_test1", lambda im: fit(punch_frame_window(im), 340, 507), False))
jobs.append(("card_back", "card_back", lambda im: fit(trim_border_color(im), 340, 507), False))

for b in ["comedian", "upgrade", "downgrade", "action", "bomb"]:
    jobs.append((f"badge_{b}", f"badge_{b}", lambda im: fit(trim_alpha(im), 160, 160), False))

jobs.append(("bomb_burst", "bomb_burst", lambda im: fit(trim_alpha(im), 400, 400), False))
jobs.append(("logo", "logo", lambda im: widen(trim_alpha(key_green(im)), 560), False))
jobs.append(("board_bg", "board_bg", lambda im: fit(im, 1280, 720), True))

for v in ["rain-dogs", "comedy-zone", "voo-swar", "bonkers", "fbhq", "shanty-town", "waffle-house", "comedy-school"]:
    jobs.append((f"venue_{v}", f"venue_{v}", lambda im: fit(im, 1280, 720), True))

missing = []
for out_name, raw_name, fn, as_jpeg in jobs:
    im = load(raw_name)
    if im is None:
        missing.append(raw_name)
        continue
    print(f"{raw_name} -> {out_name}")
    save(fn(im), out_name, as_jpeg)

if missing:
    print("\nMISSING (not yet generated):", ", ".join(missing), file=sys.stderr)
