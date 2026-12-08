"""Find the translatable pieces of a LastSoft page.

A piece is the inner HTML of a "leaf block": an element such as <p>, <h2>, <li>, <a> or <button>
that holds text and no other block. Translating whole blocks, inline tags included, lets the Arabic
follow its own word order. Attributes people read (alt, title, aria-label, placeholder, and the
description and title meta tags) are pieces too. <script>, <style>, <code> and <pre> are skipped.

segments(src) -> list of (start, end, kind, text): source offsets of each piece, so a build can
replace them in place and leave every other byte of the page as it was.
"""
from html.parser import HTMLParser
import re

BLOCK = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "td", "th", "dt", "dd", "figcaption",
         "caption", "label", "summary", "button", "a", "title", "blockquote", "legend", "option", "span", "div", "small", "em", "strong", "b", "i"}
# Containers that may hold a leaf block. "span", "div" and the inline tags are pieces only when they
# hold no other piece.
SKIP = {"script", "style", "code", "pre", "svg", "kbd", "noscript", "template", "textarea"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
ATTRS = {"alt", "title", "aria-label", "placeholder", "data-label", "data-rule"}
META = {"description", "og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description", "twitter:image:alt"}
INLINE = {"a", "strong", "em", "b", "i", "small", "span", "br", "abbr", "sup", "sub", "mark", "q", "s", "u", "time", "img", "wbr"}


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def has_words(s):
    t = re.sub(r"<[^>]+>", "", s)
    t = re.sub(r"&[a-z#0-9]+;", " ", t)
    return re.search(r"[A-Za-z]{2,}", t) is not None


class P(HTMLParser):
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src = src
        self.lines = [0]
        for m in re.finditer("\n", src):
            self.lines.append(m.end())
        self.stack = []   # [tag, inner_start, has_block_child, skip, has_code]
        self.out = []

    def off(self):
        l, c = self.getpos()
        return self.lines[l - 1] + c

    def handle_starttag(self, tag, attrs):
        start = self.off()
        text = self.get_starttag_text()
        end = start + len(text)
        skip = tag in SKIP or any(s[3] for s in self.stack)
        if not skip:
            for name, val in attrs:
                if val and (name in ATTRS or (tag == "meta" and name == "content" and
                        (dict(attrs).get("name") in META or dict(attrs).get("property") in META))):
                    if has_words(val):
                        # find the attribute value inside the tag text
                        m = re.search(r'\b' + re.escape(name) + r'\s*=\s*("([^"]*)"|\'([^\']*)\')', text)
                        if m:
                            g = 2 if m.group(2) is not None else 3
                            self.out.append((start + m.start(g), start + m.end(g), "attr", val))
        if tag in VOID:
            return
        for s in self.stack:
            # <code> and <kbd> sit inside a sentence: the sentence stays one piece
            if (tag not in INLINE or tag in ("a",)) and tag not in ("code", "kbd"):
                s[2] = True if tag not in INLINE else s[2]
            if tag in SKIP:
                s[4] = True
        self.stack.append([tag, end, False, skip, False])

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        # pop to the matching tag
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                break
        else:
            return
        pos = self.off()
        while len(self.stack) > i:
            t, s0, has_block, skip, has_code = self.stack.pop()
            if t != tag:
                continue
            if skip or has_block or t not in BLOCK:
                continue
            # an inline element inside a block that becomes a piece is not a piece itself
            if t in INLINE and any(x[0] in BLOCK and not x[3] for x in self.stack) and self._parent_takes(t):
                continue
            inner = self.src[s0:pos]
            if has_words(inner):
                self.out.append((s0, pos, "html", inner))
            for x in self.stack:
                x[2] = True

    def _parent_takes(self, t):
        # the nearest block ancestor will take this element as part of its own inner HTML when
        # that ancestor holds no other block
        for x in reversed(self.stack):
            if x[0] in BLOCK and x[0] not in INLINE:
                return not x[2]
            if x[0] in BLOCK and x[0] in INLINE:
                continue
        return False


def segments(src):
    p = P(src)
    p.feed(src)
    p.close()
    out = sorted(p.out)
    # drop pieces nested inside an earlier piece
    res = []
    for s in out:
        if res and s[0] >= res[-1][0] and s[1] <= res[-1][1] and res[-1][2] == "html":
            continue
        res.append(s)
    return res


if __name__ == "__main__":
    import sys
    for f in sys.argv[1:]:
        src = open(f, encoding="utf-8").read()
        segs = segments(src)
        print(f, len(segs), sum(len(s[3]) for s in segs))
