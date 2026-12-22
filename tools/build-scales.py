"""Dessine les écailles de serpent de l'application (motif répétable, original).

    python tools/build-scales.py   # écrit apps/web/src/assets/scales.svg
"""

import math
import os
import random

W, H = 144, 96
CW, CH = 12, 8  # une écaille
OUT = os.path.join(os.path.dirname(__file__), "../apps/web/src/assets/scales.svg")


def main():
    rng = random.Random(34)
    cols, rows = W // CW, H // CH
    d = []
    for r in range(rows):
        for c in range(cols):
            cx = c * CW + (CW / 2 if r % 2 else 0) + rng.uniform(-1.6, 1.6)
            cy = r * CH + rng.uniform(-1.1, 1.1)
            k = rng.uniform(0.62, 1.02)
            pts = []
            for i in range(6):
                a = math.pi / 3 * i + rng.uniform(-0.25, 0.25)
                pts.append((math.cos(a) * CW * 0.52 * k, math.sin(a) * CH * 0.62 * k))
            # Les écailles du bord sont répétées de l'autre côté : le motif se raccorde.
            for ox in (0, W) if cx < CW else (0, -W) if cx > W - CW else (0,):
                for oy in (0, H) if cy < CH else (0, -H) if cy > H - CH else (0,):
                    d.append("M" + "L".join(f"{cx + ox + x:.1f} {cy + oy + y:.1f}" for x, y in pts) + "z")
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
        f'<path fill="#101c47" stroke="#101c47" stroke-width="1" stroke-linejoin="round" d="{"".join(d)}"/></svg>\n'
    )
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(svg)


if __name__ == "__main__":
    main()
