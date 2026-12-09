"""Copy only the images each designed profile uses, resized/compressed, into profiles/<deck>/img/,
and copy the shared engine into profiles/<deck>/_shared/.

In the HTML, write image paths as  img/<set>/<file>  where <set> is one of:
  des -> build/img/des-services   m3 -> build/img/m3-trading   dxm -> build/img/des-x-m3
Run tools/extract_images.py first.   Usage: .venv/bin/python tools/collect_profile_images.py
"""
import re, shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SETS = {"des": "des-services", "m3": "m3-trading", "dxm": "des-x-m3"}
BIG = ("org_", "cert_")          # keep zoomable detail

def has_alpha(im):
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        return im.convert("RGBA").getextrema()[3][0] < 250
    return False


for deck in sorted((ROOT / "profiles").iterdir()):
    html = deck / "index.html"
    if deck.name.startswith("_") or not html.exists():
        continue
    text = html.read_text(encoding="utf-8")
    refs = sorted(set(re.findall(r'img/(des|m3|dxm)/([\w\-]+)\.(jpg|png|webp)', text)))
    out = deck / "img"
    shutil.rmtree(out, ignore_errors=True)
    total, missing, fixed, n = 0, [], 0, 0
    for s, stem, ext in refs:
        srcs = sorted((ROOT / "build" / "img" / SETS[s]).glob(stem + ".*"))
        srcs = [x for x in srcs if x.suffix in (".jpg", ".png")]
        if not srcs:
            missing.append(f"{s}/{stem}.{ext}"); continue
        im = Image.open(srcs[0])
        big = stem.startswith(BIG)
        maxw = 4000 if big else (700 if stem.startswith("qr_") else 1100)
        if im.width > maxw:
            im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
        if stem.startswith("qr_"):                      # crisp 2-colour PNG
            new_ext = "png"; dst = out / s / f"{stem}.png"; dst.parent.mkdir(parents=True, exist_ok=True)
            im.convert("L").point(lambda v: 255 if v > 140 else 0).convert("1").save(dst, optimize=True)
        else:                                            # WebP keeps transparency, ~3x smaller
            new_ext = "webp"; dst = out / s / f"{stem}.webp"; dst.parent.mkdir(parents=True, exist_ok=True)
            im = im.convert("RGBA") if has_alpha(im) else im.convert("RGB")
            im.save(dst, "WEBP", quality=88 if big else 74, method=6)
        if new_ext != ext:
            text = text.replace(f"img/{s}/{stem}.{ext}", f"img/{s}/{stem}.{new_ext}"); fixed += 1
        total += dst.stat().st_size; n += 1
    if fixed:
        html.write_text(text, encoding="utf-8")
    shutil.rmtree(deck / "_shared", ignore_errors=True)
    shutil.copytree(ROOT / "profiles" / "_shared", deck / "_shared")
    print(f"{deck.name}: {n} images, {total/1e6:.1f} MB, {fixed} extension fixes" + (f"  MISSING: {missing}" if missing else ""))
