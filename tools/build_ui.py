#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
تجميع واجهة Quiet Reader من الأجزاء + نسخ مكتبات PDF المحلية.
الاستخدام:  python3 tools/build_ui.py
"""
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "src-ui")
# مجلد node_modules الذي يحوي pdfjs-dist و pdf-lib (يُستخدم فقط عند غياب vendor الجاهز).
# الترتيب: متغير بيئة QR_VENDOR_DIR ← tools/vendor بجانب المشروع ← مسارات قديمة.
def _find_vendor():
    candidates = [
        os.environ.get("QR_VENDOR_DIR"),
        os.path.join(ROOT, "tools", "vendor", "node_modules"),
        os.environ.get("HOME") and os.path.join(os.environ["HOME"], "my-project", "work", "vendor", "node_modules"),
        "/home/z/my-project/work/vendor/node_modules",
    ]
    for c in candidates:
        if c and os.path.isdir(c):
            return c
    return candidates[-1]
VENDOR = _find_vendor()
UI = os.path.join(ROOT, "ui")

PARTS = [
    "p01-head.html",
    "p02-css2.html",
    "p03-body.html",
    "p03b-sample.html",
]

JS_PARTS = [
    "p04-core-a.js",
    "p04b-render.js",
    "p05-core-b.js",
    "p06-core-c.js",
    "p07-wiring.js",
    "p08-ink.js",
    "p08-pdf.js",
    "p08b-workspace.js",
    "p08c-editor.js",
    "p08d-words.js",
    "p08e-tree.js",
    "p09-init.js",
]


def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def main():
    if not os.path.isfile(os.path.join(UI, "vendor", "markdown", "engine.js")):
        raise SystemExit("Build tools/markdown with npm ci and npm run build first")
    html_parts = [read(os.path.join(SRC, p)) for p in PARTS]
    js = "\n".join(read(os.path.join(SRC, p)) for p in JS_PARTS)

    doc = "\n".join(html_parts)
    doc = doc.replace("</style>", read(os.path.join(SRC, "quiet.css")) + "\n</style>")
    doc = doc.replace(
        "<!--JS:VENDOR-->",
        '<script src="vendor/pdf-lib.min.js"></script>',
    )
    doc = doc.replace(
        "<!--JS:CORE-->",
        "<script>\n" + js + "\n</script>",
    )
    doc = doc.replace("<!--JS:PDF-->", "")
    if "</body>" not in doc:
        doc = doc.rstrip() + "\n</body>\n</html>\n"

    os.makedirs(UI, exist_ok=True)
    out_html = os.path.join(UI, "index.html")
    with open(out_html, "w", encoding="utf-8") as f:
        f.write(doc)
    print("wrote", out_html, len(doc), "bytes")

    # ---------- vendor ----------
    vendor_dir = os.path.join(UI, "vendor")
    pdf_dir = os.path.join(vendor_dir, "pdf")
    for d in (vendor_dir, pdf_dir):
        os.makedirs(d, exist_ok=True)

    pdfjs = os.path.join(VENDOR, "pdfjs-dist")  # v3.11.174 (legacy UMD — الأكثر استقرارًا)
    pdf3_dir = os.path.join(vendor_dir, "pdf3")

    pdf3_ready = all([
        os.path.exists(os.path.join(pdf3_dir, "pdf.min.js")),
        os.path.exists(os.path.join(pdf3_dir, "pdf.worker.min.js")),
        os.path.isdir(os.path.join(pdf3_dir, "cmaps")),
        os.path.isdir(os.path.join(pdf3_dir, "standard_fonts")),
        os.path.exists(os.path.join(vendor_dir, "pdf-lib.min.js"))
    ])
    if not pdf3_ready:
        os.makedirs(pdf3_dir, exist_ok=True)
        shutil.copy(os.path.join(pdfjs, "legacy", "build", "pdf.min.js"), pdf3_dir)
        shutil.copy(os.path.join(pdfjs, "legacy", "build", "pdf.worker.min.js"), pdf3_dir)
        shutil.copy(os.path.join(VENDOR, "pdf-lib", "dist", "pdf-lib.min.js"), os.path.join(vendor_dir, "pdf-lib.min.js"))

        # cmaps + standard_fonts (نسخة نظيفة كاملة)
        cm3 = os.path.join(pdf3_dir, "cmaps")
        sf3 = os.path.join(pdf3_dir, "standard_fonts")
        if os.path.isdir(cm3):
            shutil.rmtree(cm3)
        if os.path.isdir(sf3):
            shutil.rmtree(sf3)
        shutil.copytree(os.path.join(pdfjs, "cmaps"), cm3)
        shutil.copytree(os.path.join(pdfjs, "standard_fonts"), sf3)
        print("pdf3 vendor refreshed")
    else:
        print("pdf3 vendor already present — skipping copy")

    total = 0
    for r, _d, files in os.walk(UI):
        for fn in files:
            total += os.path.getsize(os.path.join(r, fn))
    print("ui/ total size: %.1f MB" % (total / 1e6))


if __name__ == "__main__":
    sys.exit(main())
