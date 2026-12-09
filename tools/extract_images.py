"""Extract embedded photos/logos from each profile PDF -> build/img/<id>/pNN_KK.jpg|png + manifest.json
(private, git-ignored). Used by the hand-designed HTML profiles."""
import io, json, sys
from pathlib import Path
import fitz
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MAXW = 1600

def run(item):
    out = ROOT / "build" / "img" / item["id"]; out.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(ROOT / item["pdf"]); seen = {}; man = []
    for pno, page in enumerate(doc, 1):
        infos = sorted(page.get_image_info(xrefs=True), key=lambda i: (round(i["bbox"][1] / 40), i["bbox"][0]))
        k = 0
        for inf in infos:
            x = inf["xref"]
            if not x: continue
            bb = [round(v) for v in inf["bbox"]]
            if x in seen:
                man.append({"page": pno, "file": seen[x], "bbox": bb, "dup": True}); continue
            pix = fitz.Pixmap(doc, x)
            if pix.n - pix.alpha >= 4: pix = fitz.Pixmap(fitz.csRGB, pix)
            smask = doc.extract_image(x).get("smask")
            img = Image.open(io.BytesIO(pix.tobytes("png")))
            if smask:
                m = Image.open(io.BytesIO(fitz.Pixmap(doc, smask).tobytes("png"))).convert("L")
                if m.size == img.size: img = img.convert("RGBA"); img.putalpha(m)
            if img.width < 40 or img.height < 40: continue
            if img.width > MAXW: img = img.resize((MAXW, round(img.height * MAXW / img.width)), Image.LANCZOS)
            k += 1
            alpha = img.mode in ("RGBA", "LA", "P") and img.convert("RGBA").getextrema()[3][0] < 250
            name = f"p{pno:02d}_{k:02d}." + ("png" if alpha else "jpg")
            if alpha: img.convert("RGBA").save(out / name, optimize=True)
            else: img.convert("RGB").save(out / name, quality=82, optimize=True, progressive=True)
            seen[x] = name
            man.append({"page": pno, "file": name, "bbox": bb, "w": img.width, "h": img.height})
    (out / "manifest.json").write_text(json.dumps(man, indent=1))
    size = sum(f.stat().st_size for f in out.iterdir())
    print(f"{item['id']}: {len(seen)} unique images, {size/1e6:.1f} MB")

cfg = json.loads((ROOT / "config.json").read_text())
for it in cfg["items"]:
    if "pdf" in it and (len(sys.argv) < 2 or it["id"] in sys.argv[1:]): run(it)

# --- page-region renders: clipped QR codes and high-res charts/certificates (rendered exactly as shown in the PDF)
CLIPS = {
    "des-services": [(25, (601, 315, 838, 552), "qr_telegram.png", 4),
                     (25, (289, 315, 526, 552), "qr_facebook.png", 4),
                     (25, (914, 315, 1151, 552), "qr_website.png", 4),
                     (5, (8, 165, 1432, 735), "org_all.png", 3),
                     (6, (430, 140, 1010, 798), "org_service.png", 3)],
    "des-x-m3":     [(29, (594, 313, 846, 561), "qr_telegram.png", 4),
                     (5, (8, 165, 1432, 735), "org_all.png", 3)],
    "m3-trading":   [(15, (396, 242, 630, 476), "qr_telegram.png", 5),
                     (15, (647, 243, 882, 477), "qr_location.png", 5),
                     (5, (29, 116, 610, 509), "cert_incorporation.jpg", 4),
                     (5, (642, 104, 936, 520), "cert_tax.jpg", 4)],
}
for it in cfg["items"]:
    if it["id"] not in CLIPS or (len(sys.argv) >= 2 and it["id"] not in sys.argv[1:]): continue
    doc = fitz.open(ROOT / it["pdf"])
    for pno, rect, name, zoom in CLIPS[it["id"]]:
        pix = doc[pno - 1].get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=fitz.Rect(rect), alpha=False)
        dst = ROOT / "build" / "img" / it["id"] / name
        if name.endswith(".jpg"): dst.write_bytes(pix.tobytes("jpeg", jpg_quality=85))
        else: pix.save(dst)
        print("  clip", it["id"], name, pix.width, "x", pix.height)
