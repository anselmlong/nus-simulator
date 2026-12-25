#!/usr/bin/env python3
"""List footway / steps / covered / cycleway ways in public/data/world.json that fold back on themselves:
antiparallel segments (within 4 segments of each other) lying side by side, closer than the width the way is
drawn at (footpath ribbons floor at 2.2 m unless the way is a switchback), overlapping >= 1.5 m along their length.
Those draw as stacked / z-fighting ribbons or tread slabs; give them a road_overrides.json ids.<way>.switchback
{legWidth} (the OSM leg-centreline spacing) or a centre override. Closed ways (areas) are listed but flagged.

Usage: python3 scripts/audit_switchbacks.py   (run after scripts/enrich_world.py)
"""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KINDS = ("footway", "steps", "covered", "cycleway")


def overlap(p, q, a, b):
    dx, dy = q[0] - p[0], q[1] - p[1]
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    ta = (a[0] - p[0]) * ux + (a[1] - p[1]) * uy
    tb = (b[0] - p[0]) * ux + (b[1] - p[1]) * uy
    ov = min(L, max(ta, tb)) - max(0.0, min(ta, tb))
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    return ov, abs((mx - p[0]) * uy - (my - p[1]) * ux)


def main() -> None:
    world = json.loads((ROOT / "public" / "data" / "world.json").read_text())
    n_hit = 0
    for r in world["roads"]:
        if r["kind"] not in KINDS or len(r["pts"]) < 3:
            continue
        pts = r["pts"]
        drawn = r["width"] if r.get("switchback") else max(r["width"], 2.2)
        legs = []
        for i in range(len(pts) - 1):
            for j in range(i + 1, min(len(pts) - 1, i + 5)):
                p, q, a, b = pts[i], pts[i + 1], pts[j], pts[j + 1]
                l1, l2 = math.dist(p, q), math.dist(a, b)
                if l1 < 1.0 or l2 < 1.0:
                    continue
                c = ((q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1])) / (l1 * l2)
                if c > -0.9:
                    continue
                ov, perp = overlap(p, q, a, b)
                if ov >= 1.5 and perp < drawn * 0.98:
                    legs.append(f"segs {i}/{j} {perp:.2f} m apart, {ov:.1f} m side by side")
        if legs:
            n_hit += 1
            closed = math.dist(pts[0], pts[-1]) < 0.5
            flags = " ".join(f for f in ("switchback" if r.get("switchback") else "", "closed" if closed else "") if f)
            print(f"{r['id']} {r['kind']} w={r['width']} at ({pts[0][0]:.0f}, {pts[0][1]:.0f}) {flags}: " + "; ".join(legs))
    print(f"{n_hit} folded ways")


if __name__ == "__main__":
    main()
