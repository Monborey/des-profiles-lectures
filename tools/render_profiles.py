"""Turn each company-profile PDF listed in config.json into an HTML slide deck.

Output: build/decks/<id>/index.html + slides/NN.jpg  (private, git-ignored;
build.mjs then encrypts or publishes it).

Usage:  .venv/bin/python tools/render_profiles.py [item-id ...]
"""
import html
import json
import shutil
import sys
from pathlib import Path

import fitz  # PyMuPDF

ROOT = Path(__file__).resolve().parent.parent
WIDTH = 1920       # rendered slide width in px
QUALITY = 82       # JPEG quality


def render(item):
    pdf = ROOT / item["pdf"]
    out = ROOT / item["source"]
    if out.exists():
        shutil.rmtree(out)
    (out / "slides").mkdir(parents=True)

    doc = fitz.open(pdf)
    slides = []
    for i, page in enumerate(doc, 1):
        zoom = WIDTH / page.rect.width
        pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
        name = f"slides/{i:02d}.jpg"
        (out / name).write_bytes(pix.tobytes("jpeg", jpg_quality=QUALITY))
        text = " ".join(page.get_text().split())
        slides.append({"src": name, "text": text})
    ratio = f"{doc[0].rect.width:.0f} / {doc[0].rect.height:.0f}"

    tpl = (ROOT / "site" / "deck-template.html").read_text(encoding="utf-8")
    sections = "\n".join(
        f'<section class="slide" data-n="{n}"><img alt="Slide {n}" data-src="{s["src"]}">'
        f'<div class="sr">{html.escape(s["text"])}</div></section>'
        for n, s in enumerate(slides, 1)
    )
    page = (tpl.replace("{{TITLE}}", html.escape(item["title"]))
               .replace("{{RATIO}}", ratio)
               .replace("{{SLIDES}}", sections))
    (out / "index.html").write_text(page, encoding="utf-8")
    size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    print(f"  {item['id']}: {len(slides)} slides, {size/1e6:.1f} MB -> {out.relative_to(ROOT)}")


def main():
    cfg = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    for item in cfg["items"]:
        if "pdf" in item and (not only or item["id"] in only):
            render(item)


if __name__ == "__main__":
    main()
