"""Fabrique « Ruban », la police des titres de l'application.

Chaque lettre est posée comme du ruban de crosse : des bandes droites, coupées un peu
de travers, qui se chevauchent. Dessin original, propre à ce projet.

    pip install fonttools brotli
    python tools/build-font.py
"""

import math
import os
import random

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000
T = 142  # largeur du ruban
H = 700  # hauteur des capitales
OUT = os.path.join(os.path.dirname(__file__), "../apps/web/src/assets/fonts/ruban.woff2")

# Coordonnées de l'axe des bandes : x en centièmes, y de 0 (bas) à 10 (haut).
# Une lettre = (largeur, [bandes]) ; une bande = suite de points.
C = 1.9  # coins coupés
G = {
    "A": (3.9, [[(0, 0), (1.55, 10)], [(3.9, 0), (2.35, 10)], [(0.6, 3), (3.3, 3)]]),
    "B": (3.3, [[(0, 0), (0, 10)], [(0, 10), (2.5, 10)], [(2.5, 10), (3.1, 8.2)], [(3.1, 8.2), (2.3, 5.4)], [(0, 5.3), (2.4, 5.3)], [(2.3, 5.3), (3.3, 2.9)], [(3.3, 2.9), (2.6, 0)], [(0, 0), (2.7, 0)]]),
    "C": (3.3, [[(3.3, 10), (1.0, 10)], [(1.1, 10), (0, 7.8)], [(0, 8), (0, 2)], [(0, 2.2), (1.1, 0)], [(1.0, 0), (3.3, 0)]]),
    "D": (3.5, [[(0, 0), (0, 10)], [(0, 10), (2.3, 10)], [(2.2, 10), (3.5, 7.4)], [(3.5, 7.6), (3.5, 2.4)], [(3.5, 2.6), (2.2, 0)], [(2.3, 0), (0, 0)]]),
    "E": (2.9, [[(0, 0), (0, 10)], [(0, 10), (2.9, 10)], [(0, 5.1), (2.5, 5.1)], [(0, 0), (2.9, 0)]]),
    "F": (2.8, [[(0, 0), (0, 10)], [(0, 10), (2.8, 10)], [(0, 4.9), (2.4, 4.9)]]),
    "G": (3.5, [[(3.4, 10), (1.0, 10)], [(1.1, 10), (0, 7.8)], [(0, 8), (0, 2)], [(0, 2.2), (1.1, 0)], [(1.0, 0), (3.5, 0)], [(3.5, 0), (3.5, 4.7)], [(3.6, 4.7), (2.0, 4.7)]]),
    "H": (3.5, [[(0, 0), (0, 10)], [(3.5, 0), (3.5, 10)], [(0, 5), (3.5, 5)]]),
    "I": (0, [[(0, 0), (0, 10)]]),
    "J": (2.6, [[(2.6, 10), (2.6, 1.9)], [(2.6, 2.1), (1.6, 0)], [(1.7, 0), (0, 0.2)]]),
    "K": (3.4, [[(0, 0), (0, 10)], [(3.3, 10), (0.3, 4.3)], [(1.3, 5.8), (3.4, 0)]]),
    "L": (2.7, [[(0, 0), (0, 10)], [(0, 0), (2.7, 0)]]),
    "M": (4.7, [[(0, 0), (0, 10)], [(0.1, 10), (2.35, 3.4)], [(4.6, 10), (2.35, 3.4)], [(4.7, 0), (4.7, 10)]]),
    "N": (3.7, [[(0, 0), (0, 10)], [(0.1, 10), (3.6, 0)], [(3.7, 0), (3.7, 10)]]),
    "O": (3.7, [[(1.0, 10), (2.7, 10)], [(2.6, 10), (3.7, 7.7)], [(3.7, 8), (3.7, 2)], [(3.7, 2.3), (2.6, 0)], [(2.7, 0), (1.0, 0)], [(1.1, 0), (0, 2.3)], [(0, 2), (0, 8)], [(0, 7.7), (1.1, 10)]]),
    "P": (3.2, [[(0, 0), (0, 10)], [(0, 10), (2.4, 10)], [(2.3, 10), (3.2, 7.3)], [(3.2, 7.4), (2.3, 4.3)], [(2.4, 4.3), (0, 4.3)]]),
    "R": (3.4, [[(0, 0), (0, 10)], [(0, 10), (2.4, 10)], [(2.3, 10), (3.2, 7.4)], [(3.2, 7.5), (2.3, 4.6)], [(2.4, 4.6), (0, 4.6)], [(1.5, 4.6), (3.4, 0)]]),
    "S": (3.2, [[(3.1, 10), (0.9, 10)], [(1.0, 10), (0, 7.6)], [(0, 7.8), (0.9, 5.4)], [(0.7, 5.3), (2.5, 4.9)], [(2.4, 5), (3.2, 2.5)], [(3.2, 2.7), (2.3, 0)], [(2.4, 0), (0, 0)]]),
    "T": (3.5, [[(0, 10), (3.5, 10)], [(1.75, 0), (1.75, 10)]]),
    "U": (3.5, [[(0, 10), (0, 2)], [(0, 2.3), (1.1, 0)], [(1.0, 0), (2.5, 0)], [(2.4, 0), (3.5, 2.3)], [(3.5, 2), (3.5, 10)]]),
    "V": (3.9, [[(0, 10), (1.65, 0)], [(3.9, 10), (2.25, 0)]]),
    "W": (5.4, [[(0, 10), (1.25, 0)], [(2.7, 7.6), (1.45, 0)], [(2.7, 7.6), (3.95, 0)], [(5.4, 10), (4.15, 0)]]),
    "X": (3.7, [[(0, 0), (3.7, 10)], [(0, 10), (3.7, 0)]]),
    "Y": (3.8, [[(0, 10), (1.9, 4.6)], [(3.8, 10), (1.9, 4.6)], [(1.9, 0), (1.9, 5)]]),
    "Z": (3.4, [[(0, 10), (3.4, 10)], [(3.2, 10), (0.2, 0)], [(0, 0), (3.4, 0)]]),
    "one": (1.5, [[(1.5, 0), (1.5, 10)], [(0, 7.8), (1.4, 10)]]),
    "two": (3.2, [[(0, 10), (2.3, 10)], [(2.2, 10), (3.1, 7.4)], [(3.1, 7.6), (0.1, 0)], [(0, 0), (3.2, 0)]]),
    "three": (3.1, [[(0, 10), (3.0, 10)], [(2.9, 10), (1.4, 5.8)], [(1.2, 5.8), (2.4, 5.6)], [(2.3, 5.7), (3.1, 2.8)], [(3.1, 3), (2.2, 0)], [(2.3, 0), (0, 0)]]),
    "four": (3.6, [[(2.1, 10), (0, 2.7)], [(0, 2.7), (3.6, 2.7)], [(2.7, 0), (2.7, 6)]]),
    "five": (3.1, [[(3.0, 10), (0.2, 10)], [(0.2, 10), (0, 5.7)], [(0, 5.8), (2.2, 5.8)], [(2.1, 5.8), (3.1, 3)], [(3.1, 3.2), (2.2, 0)], [(2.3, 0), (0, 0)]]),
    "six": (3.4, [[(2.6, 10), (0, 3.6)], [(0, 3.8), (1.0, 0)], [(0.9, 0), (2.5, 0)], [(2.4, 0), (3.4, 2.9)], [(3.4, 2.7), (2.4, 5.4)], [(2.5, 5.4), (0.7, 5.4)]]),
    "seven": (3.3, [[(0, 10), (3.3, 10)], [(3.2, 10), (1.0, 0)]]),
    "eight": (3.3, [[(0.8, 10), (2.5, 10)], [(2.5, 10), (3.1, 7.6)], [(3.1, 7.7), (0.1, 2.6)], [(0.1, 2.7), (0.8, 0)], [(0.7, 0), (2.6, 0)], [(2.5, 0), (3.2, 2.7)], [(3.2, 2.6), (0.2, 7.7)], [(0.2, 7.6), (0.8, 10)]]),
    "nine": (3.4, [[(0.8, 0), (3.4, 6.4)], [(3.4, 6.2), (2.4, 10)], [(2.5, 10), (0.9, 10)], [(1.0, 10), (0, 7.1)], [(0, 7.3), (1.0, 4.6)], [(0.9, 4.6), (2.7, 4.6)]]),
    "period": (0, [[(0, -0.2), (0, 0.3)]]),
    "comma": (0.4, [[(0.4, 0.4), (0, -1.6)]]),
    "colon": (0, [[(0, 1), (0, 1.5)], [(0, 6.2), (0, 6.7)]]),
    "exclam": (0, [[(0, 3.6), (0, 10)], [(0, -0.2), (0, 0.3)]]),
    "question": (2.9, [[(0, 10), (2.1, 10)], [(2.0, 10), (2.9, 7.5)], [(2.9, 7.6), (1.4, 4.9)], [(1.4, 5.2), (1.4, 3.6)], [(1.4, -0.2), (1.4, 0.3)]]),
    "hyphen": (1.7, [[(0, 4.4), (1.7, 4.4)]]),
    "plus": (2.8, [[(0, 4.6), (2.8, 4.6)], [(1.4, 2), (1.4, 7.2)]]),
    "slash": (2.4, [[(0, -0.5), (2.4, 10.5)]]),
    "quotesingle": (0, [[(0, 8), (0, 10.3)]]),
    "quoteright": (0.4, [[(0.4, 10.3), (0, 8)]]),
    "periodcentered": (0, [[(0, 4.4), (0, 4.9)]]),
    "multiply": (2.4, [[(0, 2.2), (2.4, 6.8)], [(0, 6.8), (2.4, 2.2)]]),
}
G["zero"] = G["O"]
G["Q"] = (3.7, G["O"][1] + [[(2.1, 2.6), (4.0, -1.0)]])
G["endash"] = (2.8, [[(0, 4.4), (2.8, 4.4)]])
G["ellipsis"] = (4.0, [[(x, -0.2), (x, 0.3)] for x in (0, 2, 4)])

ACC = {
    "acute": lambda c: [[(c - 0.5, 12.1), (c + 0.8, 13.7)]],
    "grave": lambda c: [[(c + 0.5, 12.1), (c - 0.8, 13.7)]],
    "circ": lambda c: [[(c - 1.2, 12.1), (c, 13.6)], [(c + 1.2, 12.1), (c, 13.6)]],
    "uml": lambda c: [[(c - 1.1, 12.6), (c - 1.1, 13.1)], [(c + 1.1, 12.6), (c + 1.1, 13.1)]],
    "cedilla": lambda c: [[(c, -0.3), (c + 0.5, -2.2)], [(c + 0.6, -2.5), (c - 0.7, -2.5)]],
}
COMPOSED = {
    "É": ("E", "acute"), "È": ("E", "grave"), "Ê": ("E", "circ"), "Ë": ("E", "uml"),
    "À": ("A", "grave"), "Â": ("A", "circ"), "Ç": ("C", "cedilla"), "Î": ("I", "circ"),
    "Ï": ("I", "uml"), "Ô": ("O", "circ"), "Ù": ("U", "grave"), "Û": ("U", "circ"),
    "Ü": ("U", "uml"), "Ö": ("O", "uml"), "Á": ("A", "acute"), "Ä": ("A", "uml"),
}  # fmt: skip

SX = 100  # une unité de largeur
SY = (H - T) / 10


def strips(pen, lines, rng):
    """Une bande par segment, bouts coupés de travers."""
    def slanted(line):
        (ax, ay), (bx, by) = line
        return abs(ax - bx) > 0.35 and abs(ay - by) > 0.6

    def reach(line, end):
        """Un bout libre dépasse ; à un coin coupé, il s'arrête net pour éviter les pointes."""
        others = [o for o in lines if o is not line]
        near = [o for o in others for p in o if math.hypot((p[0] - end[0]) * SX, (p[1] - end[1]) * SY) < 45]
        return 0.42 if near and (slanted(line) or any(slanted(o) for o in near)) else 1

    for line in lines:
        (x0, y0), (x1, y1) = line
        a = (x0 * SX + 130, y0 * SY + T / 2)
        b = (x1 * SX + 130, y1 * SY + T / 2)
        length = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        ux, uy = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        nx, ny = -uy, ux
        h = T / 2
        r0, r1 = h * reach(line, line[0]), h * reach(line, line[1])
        # Les bouts dépassent d'une demi-largeur ; la coupe penche au hasard, mais toujours pareil.
        e0, e1 = rng.uniform(-13, 13), rng.uniform(-13, 13)
        pts = [
            (a[0] - ux * (r0 + e0) + nx * h, a[1] - uy * (r0 + e0) + ny * h),
            (b[0] + ux * (r1 + e1) + nx * h, b[1] + uy * (r1 + e1) + ny * h),
            (b[0] + ux * (r1 - e1) - nx * h, b[1] + uy * (r1 - e1) - ny * h),
            (a[0] - ux * (r0 - e0) - nx * h, a[1] - uy * (r0 - e0) - ny * h),
        ]
        pen.moveTo(tuple(round(v) for v in pts[0]))
        for p in pts[1:]:
            pen.lineTo(tuple(round(v) for v in p))
        pen.closePath()


def main():
    from fontTools.agl import AGL2UV

    glyphs, metrics, cmap = {}, {}, {}

    def add(name, width, lines, codes):
        pen = TTGlyphPen(None)
        strips(pen, lines, random.Random(name))
        glyphs[name] = pen.glyph()
        metrics[name] = (round(width * SX + 260 - 8), 0)
        for c in codes:
            cmap[c] = name

    add(".notdef", 3, [[(0, 0), (0, 10)], [(3, 0), (3, 10)]], [])
    add("space", 0.2, [], [0x20, 0xA0, 0x202F])
    for name, (w, lines) in G.items():
        code = AGL2UV[name]
        # Minuscules = capitales : c'est une écriture de vestiaire, tout en grand.
        # Le tiret insécable (« fais‑tu ») a le même dessin.
        codes = [code] + ([0x2011] if name == "hyphen" else []) + ([ord(name.lower())] if len(name) == 1 else [])
        add(name, w, lines, codes)
    for ch, (base, acc) in COMPOSED.items():
        w, lines = G[base]
        add(f"uni{ord(ch):04X}", w, lines + ACC[acc](w / 2), [ord(ch), ord(ch.lower())])
    oe_w, oe = 5.6, [[(1.0, 10), (5.6, 10)], [(1.1, 10), (0, 7.7)], [(0, 8), (0, 2)], [(0, 2.3), (1.1, 0)], [(1.0, 0), (5.6, 0)], [(2.9, 0), (2.9, 10)], [(2.9, 5.1), (5.2, 5.1)]]
    add("OE", oe_w, oe, [0x152, 0x153])

    order = [".notdef", "space"] + [n for n in glyphs if n not in (".notdef", "space")]
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    for name in order:
        g = glyf[name]
        if g.numberOfContours > 0:
            g.flags[0] |= 0x40  # contours qui se chevauchent
    fb.setupHorizontalMetrics({n: (metrics[n][0], getattr(glyf[n], "xMin", 0) or 0) for n in order})
    fb.setupHorizontalHeader(ascent=930, descent=-190)
    fb.setupNameTable({"familyName": "Ruban", "styleName": "Regular"})
    fb.setupOS2(sTypoAscender=930, sTypoDescender=-190, usWinAscent=1000, usWinDescent=220, sCapHeight=H, sxHeight=H)
    fb.setupPost()
    fb.font.flavor = "woff2"
    fb.save(OUT)
    print(OUT, os.path.getsize(OUT), "octets,", len(order), "glyphes")


if __name__ == "__main__":
    main()
