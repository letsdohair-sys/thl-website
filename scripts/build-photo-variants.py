#!/usr/bin/env python3
"""Keep the gallery's responsive images in sync with its photos.

Two jobs, in this order:

1. Build WebP variants for every photo gallery.html references, at the
   widths the grid actually renders (it shows each tile between 165 and
   447 CSS px, so the 1100px originals are far larger than any screen
   needs).
2. Rewrite each <img> in the gallery pages as a <picture> whose srcset is
   derived from that img's own src.

Step 2 is the reason this is safe to run on every push. The img src is
the single source of truth, so a figure block copied and re-pointed at a
different photo gets its srcset corrected rather than left showing the
photo it was copied from. Running it twice changes nothing.

Originals are never modified; they stay as the fallback for browsers
without WebP support.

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
PAGES = ["gallery.html", "balayage-smyrna.html", "precision-cut-smyrna.html"]

# Pillow moved these onto Image.Resampling; the old alias still works but
# pinning to neither keeps this running on whatever CI installs.
RESAMPLE = getattr(Image, "Resampling", Image).LANCZOS

# two columns below 720px, three above, and the container caps a tile at 447px
SIZES = "(max-width: 720px) 50vw, (max-width: 1400px) 33vw, 447px"

PICTURE = re.compile(r"<picture>\s*<source[^>]*>\s*(<img[^>]*>)\s*</picture>")
PHOTO_IMG = re.compile(r'<img src="assets/photos/([^"/]+)\.jpg"((?:[^>]*?))>')


def build_variants(stems):
    os.makedirs(OUT_DIR, exist_ok=True)
    made = 0
    for stem in stems:
        src = f"assets/photos/{stem}.jpg"
        if not os.path.exists(src):
            print(f"  ! {src} is referenced but missing")
            continue
        with Image.open(src) as im:
            im = im.convert("RGB")
            for width, quality in WIDTHS.items():
                if im.width < width:
                    continue
                dst = os.path.join(OUT_DIR, f"{stem}-{width}.webp")
                if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
                    continue
                out = im.copy()
                out.thumbnail((width, width * 4), RESAMPLE)
                out.save(dst, "WEBP", quality=quality, method=6)
                made += 1
    return made


def sync_markup(html):
    # start from plain <img> tags, so a stale srcset cannot survive
    html = PICTURE.sub(lambda m: m.group(1), html)

    def wrap(m):
        stem, attrs = m.group(1), m.group(2)
        srcset = ", ".join(
            f"{OUT_DIR}/{stem}-{w}.webp {w}w"
            for w in WIDTHS
            if os.path.exists(os.path.join(OUT_DIR, f"{stem}-{w}.webp"))
        )
        img = f'<img src="assets/photos/{stem}.jpg"{attrs}>'
        if not srcset:
            return img
        return f'<picture><source type="image/webp" srcset="{srcset}" sizes="{SIZES}">{img}</picture>'

    return PHOTO_IMG.sub(wrap, html)


def main():
    if not os.path.isdir("assets/photos") or not any(os.path.exists(p) for p in PAGES):
        sys.exit("Run this from the repository root.")

    pages = [p for p in PAGES if os.path.exists(p)]
    stems = []
    for page in pages:
        plain = PICTURE.sub(lambda m: m.group(1), open(page, encoding="utf-8").read())
        for stem, _ in PHOTO_IMG.findall(plain):
            if stem not in stems:
                stems.append(stem)
    print(f"{len(stems)} photos referenced by {', '.join(pages)}")

    made = build_variants(stems)
    print(f"{made} variant(s) written" if made else "variants already up to date")

    for page in pages:
        before = open(page, encoding="utf-8").read()
        after = sync_markup(before)
        if after != before:
            open(page, "w", encoding="utf-8").write(after)
            print(f"{page} markup updated")
        else:
            print(f"{page} markup already correct")


if __name__ == "__main__":
    main()
