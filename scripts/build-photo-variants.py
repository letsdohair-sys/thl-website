#!/usr/bin/env python3
"""Generate responsive WebP variants for the gallery photos.

The gallery grid renders each photo at 165-447 CSS px depending on the
viewport, so the 1100px originals are far larger than any screen needs.
This writes a WebP at each width the layout actually asks for, into
assets/photos/webp/. The originals stay untouched and remain the
fallback for browsers without WebP support.

Run from the repository root:  python3 scripts/build-photo-variants.py
"""
import os
import re
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow is required:  pip install Pillow")

# width -> WebP quality. The large tier carries real detail, so it is
# encoded a little harder; below q=74 the saving flattens out.
WIDTHS = {400: 82, 600: 82, 1000: 74}
OUT_DIR = os.path.join("assets", "photos", "webp")


def gallery_sources(page="gallery.html"):
    html = open(page, encoding="utf-8").read()
    seen, out = set(), []
    for src in re.findall(r'(?:src|srcset)="(assets/photos/[^"\s]+\.jpg)"', html):
        if src not in seen:
            seen.add(src)
            out.append(src)
    return out


def main():
    if not os.path.isdir("assets/photos"):
        sys.exit("Run this from the repository root.")
    os.makedirs(OUT_DIR, exist_ok=True)

    sources = gallery_sources()
    print(f"{len(sources)} gallery photos")
    before = after = 0

    for src in sources:
        stem = os.path.splitext(os.path.basename(src))[0]
        before += os.path.getsize(src)
        with Image.open(src) as im:
            im = im.convert("RGB")
            for w, quality in WIDTHS.items():
                if im.width < w:
                    continue
                dst = os.path.join(OUT_DIR, f"{stem}-{w}.webp")
                resized = im.copy()
                resized.thumbnail((w, w * 4), Image.LANCZOS)
                resized.save(dst, "WEBP", quality=quality, method=6)
                after += os.path.getsize(dst)
        print(f"  {stem}")

    print(f"\noriginals {before / 1024:.0f} KB -> variants {after / 1024:.0f} KB total")
    print("a phone loads the 400 or 600px set, never the originals")


if __name__ == "__main__":
    main()
