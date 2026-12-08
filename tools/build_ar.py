"""Build the Arabic pages of the Last AI site.

    python3 tools/build_ar.py            # writes ar/ from the English pages and tools/ar.json
    python3 tools/build_ar.py --missing  # lists the English pieces that have no Arabic yet

The English pages stay the source. tools/ar_segments.py cuts each page into pieces (the inner HTML
of a heading, paragraph, list item, link or button, and the attributes people read). tools/ar.json
maps each piece, with its white space collapsed, to its Arabic. The build swaps the pieces in place,
turns the page right-to-left, points asset paths one folder up and the language button back to
English. A piece with no Arabic stops the build, so a new English sentence cannot go out untranslated.
"""
import html
import json
import os
import posixpath
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from ar_segments import norm, segments  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://omarbarood.is-a.dev/LastSoft/"
PAGES = ["index.html", "downloads.html", "docs/index.html", "docs/lastai.html", "docs/engine.html",
         "docs/harness.html", "docs/model-downloader.html", "docs/vision.html"]
# Text the piece finder cannot reach (a link that shares its block with other blocks): plain swaps
EXTRA = [
    ("The buttons below need JavaScript to resolve the release files. Without\n        it, use <a href=\"https://github.com/TheSyrianDev/LastAI/releases\">the\n        release page</a> instead.",
     "تحتاج الأزرار أدناه إلى JavaScript لتجد ملفات الإصدار. ومن دونه، استخدم <a href=\"https://github.com/TheSyrianDev/LastAI/releases\">صفحة الإصدار</a>."),
    ("Download the AppImage", "نزّل ملف AppImage"),
    ("Download for Omarchy", "نزّل لـ Omarchy"),
]
AR_FONTS = "family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@500;600;700&"


def pretty(p):
    """index.html -> '', docs/index.html -> 'docs/'"""
    return p[: -len("index.html")] if p.endswith("index.html") else p


def is_page(target, url):
    return target.endswith(".html") or url.endswith("/") or url in (".", "./", "..", "../") or \
        os.path.isdir(os.path.join(ROOT, target))


def fix_url(page, url):
    if re.match(r"^([a-z][a-z0-9+.-]*:|//|/|#|\$\{)", url, re.I) or not url:
        return url
    path = re.split(r"[?#]", url, maxsplit=1)[0]
    target = posixpath.normpath(posixpath.join(posixpath.dirname(page), path)) if path else page
    return url if is_page(target, url) else "../" + url


def build(page, ar, missing):
    src = open(os.path.join(ROOT, page), encoding="utf-8").read()
    out = src
    for start, end, kind, text in reversed(segments(src)):
        key = norm(text)
        if key not in ar:
            missing.append((page, key))
            continue
        val = ar[key]
        if kind == "attr":
            val = html.escape(html.unescape(val), quote=True) if "&" in val or '"' in val else val
        out = out[:start] + val + out[end:]

    for en, ar_text in EXTRA:
        out = out.replace(en, ar_text)
    out = out.replace('<html lang="en">', '<html lang="ar" dir="rtl">', 1)
    # asset paths: the Arabic page sits one folder deeper; links to other pages stay inside ar/
    out = re.sub(r'\b(href|src|poster)="([^"]*)"',
                 lambda m: f'{m.group(1)}="{fix_url(page, m.group(2))}"', out)
    out = re.sub(r'\bsrcset="([^"]*)"', lambda m: 'srcset="' + ", ".join(
        " ".join([fix_url(page, part.split()[0])] + part.split()[1:]) for part in m.group(1).split(",")) + '"', out)
    out = out.replace("family=Instrument+Sans", AR_FONTS + "family=Instrument+Sans")
    out = re.sub(r'<meta property="og:url" content="[^"]*">',
                 f'<meta property="og:url" content="{BASE}ar/{pretty(page)}">\n<meta property="og:locale" content="ar_SY">', out)
    out = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{BASE}ar/{pretty(page)}">', out)
    depth = page.count("/") + 1
    en_href = "../" * depth + (pretty(page) or "")
    out = re.sub(r'<a class="theme-btn lang-btn"[^>]*>[^<]*</a>',
                 f'<a class="theme-btn lang-btn" href="{en_href}" hreflang="en" lang="en" data-lang-switch="en" aria-label="English">EN</a>', out)
    dest = os.path.join(ROOT, "ar", page)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, "w", encoding="utf-8").write(out)
    return dest


def main():
    ar = json.load(open(os.path.join(ROOT, "tools", "ar.json"), encoding="utf-8"))
    ar = {norm(k): v for k, v in ar.items()}
    missing = []
    if "--missing" in sys.argv:
        seen = set()
        for page in PAGES:
            for _, _, _, text in segments(open(os.path.join(ROOT, page), encoding="utf-8").read()):
                k = norm(text)
                if k not in ar and k not in seen:
                    seen.add(k)
                    print(json.dumps(k, ensure_ascii=False))
        return
    written = [build(page, ar, missing) for page in PAGES]
    if missing:
        for page, key in missing:
            print(f"no Arabic in tools/ar.json for ({page}): {key[:120]}", file=sys.stderr)
        sys.exit(1)
    for w in written:
        print("wrote", os.path.relpath(w, ROOT))


if __name__ == "__main__":
    main()
