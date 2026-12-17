#!/usr/bin/env python3
"""Scan the game's DTM for flyover humps on roads and record them in
scripts/data/ground_patches.json under "_humpAudit" (input for 'grade' cuttings).

The DTM (AWS Terrarium = SRTM) is a surface model: it holds bridge decks, buildings and tree
canopy, so a road passing under a flyover gets draped over a hump (see the "aye-sbv-cutting"
patch). For every crossing where a bridge=yes way passes over an expressway / primary /
secondary way that is not itself a bridge or tunnel, this samples the under-road's bilinear DTM
profile (following joined ways of the same kind) from SPAN m before to SPAN m after the crossing
and reports "excess" = the largest height above the straight line between the two profile ends
within +-30 m of the crossing. Crossings with excess > MIN_EXCESS are listed, plus "humpAt" =
where the under-road's local crest lies relative to the crossing (a flyover hump is centred on
the deck; a broad crest offset from it is landform or canopy).

It also lists the steepest short humps on expressways that no bridge crosses ("unexplained").
Verdicts go in "_humpReview" by hand. Run after enrich_world.py has written
public/data/world.json:  python3 scripts/audit_road_humps.py
"""
from __future__ import annotations

import collections
import datetime as dt
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORLD = ROOT / "public" / "data" / "world.json"
PATCHES = ROOT / "scripts" / "data" / "ground_patches.json"
SPAN = 90.0
MIN_EXCESS = 1.5
UNDER_KINDS = {"expressway", "primary", "secondary"}


def dtm_sampler(d: dict):
    cols, rows, e = d["cols"], d["rows"], d["elevs"]
    sx = (d["maxX"] - d["minX"]) or 1.0
    sz = (d["maxZ"] - d["minZ"]) or 1.0

    def h(x: float, z: float) -> float:
        u = min(max((x - d["minX"]) / sx, 0.0), 1.0) * (cols - 1)
        v = min(max((z - d["minZ"]) / sz, 0.0), 1.0) * (rows - 1)
        c0, r0 = int(u), int(v)
        c1, r1 = min(c0 + 1, cols - 1), min(r0 + 1, rows - 1)
        tx, tz = u - c0, v - r0
        a = e[r0 * cols + c0] + (e[r0 * cols + c1] - e[r0 * cols + c0]) * tx
        b = e[r1 * cols + c0] + (e[r1 * cols + c1] - e[r1 * cols + c0]) * tx
        return a + (b - a) * tz

    return h


def seg_cross(p, q, a, b):
    def cr(o, s, t):
        return (s[0] - o[0]) * (t[1] - o[1]) - (s[1] - o[1]) * (t[0] - o[0])

    d1, d2, d3, d4 = cr(a, b, p), cr(a, b, q), cr(p, q, a), cr(p, q, b)
    if d1 * d2 < 0 and d3 * d4 < 0:
        t = d1 / (d1 - d2)
        return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    return None


def key(p):
    return (round(p[0], 1), round(p[1], 1))


def extend(road: dict, ends: dict) -> list:
    """road's polyline extended by joined ways of the same kind (no tunnels) up to SPAN m each way."""
    pts = list(road["pts"])
    for at_end in (False, True):
        seen, run = {road["id"]}, 0.0
        while run < SPAN:
            tip = pts[-1] if at_end else pts[0]
            nxt = [n for n in ends[key(tip)] if n["id"] not in seen and n["kind"] == road["kind"] and not n.get("tunnel")]
            if not nxt:
                break
            n = nxt[0]
            seen.add(n["id"])
            np_ = n["pts"] if key(n["pts"][0]) == key(tip) else n["pts"][::-1]
            run += sum(math.dist(np_[i], np_[i + 1]) for i in range(len(np_) - 1))
            pts = pts + np_[1:] if at_end else np_[::-1][:-1] + pts
    return pts


def profile_excess(pts: list, cx: float, cz: float, h):
    acc = [0.0]
    for i in range(len(pts) - 1):
        acc.append(acc[-1] + math.dist(pts[i], pts[i + 1]))
    best = (math.inf, 0.0)
    for i in range(len(pts) - 1):
        (x0, z0), (x1, z1) = pts[i], pts[i + 1]
        l2 = (x1 - x0) ** 2 + (z1 - z0) ** 2
        t = 0.0 if l2 == 0 else max(0.0, min(1.0, ((cx - x0) * (x1 - x0) + (cz - z0) * (z1 - z0)) / l2))
        dd = math.hypot(x0 + t * (x1 - x0) - cx, z0 + t * (z1 - z0) - cz)
        if dd < best[0]:
            best = (dd, acc[i] + t * math.sqrt(l2))
    sc = best[1]
    if sc < 40 or acc[-1] - sc < 40:
        return None

    def at(s):
        s = max(0.0, min(acc[-1], s))
        for i in range(len(pts) - 1):
            if acc[i + 1] >= s:
                t = (s - acc[i]) / max(1e-9, acc[i + 1] - acc[i])
                return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)
        return pts[-1]

    lo, hi = max(0.0, sc - SPAN), min(acc[-1], sc + SPAN)
    ha, hb = h(*at(lo)), h(*at(hi))
    base = lambda s: ha + (hb - ha) * (s - lo) / (hi - lo)  # noqa: E731
    excess = max(h(*at(sc + k)) - base(sc + k) for k in range(-30, 31, 5))
    crest = max(range(int(lo - sc), int(hi - sc) + 1, 5), key=lambda k: h(*at(sc + k)) - base(sc + k))
    return {
        "excess": round(excess, 1),
        "humpAt": crest,
        "ends": [round(ha, 1), round(hb, 1)],
        "atCrossing": round(h(cx, cz), 1),
        "profileM": [round(lo - sc), round(hi - sc)],
    }


def main() -> None:
    world = json.loads(WORLD.read_text())
    h = dtm_sampler(world["dtm"])
    roads = world["roads"]
    ends = collections.defaultdict(list)
    for r in roads:
        ends[key(r["pts"][0])].append(r)
        ends[key(r["pts"][-1])].append(r)
    bridges = [r for r in roads if r.get("bridge")]
    under = [r for r in roads if r["kind"] in UNDER_KINDS and not r.get("bridge") and not r.get("tunnel")]

    crossings, done, near_bridge = [], set(), []
    for b in bridges:
        for u in under:
            for i in range(len(u["pts"]) - 1):
                for j in range(len(b["pts"]) - 1):
                    x = seg_cross(u["pts"][i], u["pts"][i + 1], b["pts"][j], b["pts"][j + 1])
                    if not x or (b["id"], u["id"]) in done:
                        continue
                    done.add((b["id"], u["id"]))
                    near_bridge.append(x)
                    p = profile_excess(extend(u, ends), x[0], x[1], h)
                    if p and p["excess"] > MIN_EXCESS:
                        crossings.append({
                            "bridge": b["id"], "bridgeKind": b["kind"], "bridgeName": b.get("name"),
                            "under": u["id"], "underKind": u["kind"], "underName": u.get("name"),
                            "at": [round(x[0], 1), round(x[1], 1)], **p,
                        })
    crossings.sort(key=lambda c: -c["excess"])

    # expressway humps that no bridge crossing lies near
    unexplained = []
    for u in under:
        if u["kind"] != "expressway":
            continue
        pts = extend(u, ends)
        for (x, z) in u["pts"]:
            if any(math.hypot(x - bx, z - bz) < 120 for bx, bz in near_bridge):
                continue
            p = profile_excess(pts, x, z, h)
            if p and p["excess"] > 2.0 and abs(p["humpAt"]) <= 30:
                unexplained.append({"way": u["id"], "name": u.get("name"), "at": [round(x, 1), round(z, 1)], **p})
    unexplained.sort(key=lambda c: -c["excess"])
    seen_at, uniq = [], []
    for c in unexplained:
        if all(math.dist(c["at"], s) > 60 for s in seen_at):
            seen_at.append(c["at"])
            uniq.append(c)

    data = json.loads(PATCHES.read_text())
    data["_humpAudit"] = {
        "_note": "written by scripts/audit_road_humps.py; excess = DTM height above the straight profile "
        f"over +-{SPAN:.0f} m of the under-road, humpAt = crest offset from the crossing (m along the road)",
        "date": dt.date.today().isoformat(),
        "crossings": [
            f"{c['excess']} m: {c['bridge']} ({c['bridgeKind']}{' ' + c['bridgeName'] if c['bridgeName'] else ''}) over "
            f"{c['under']} ({c['underKind']}{' ' + c['underName'] if c['underName'] else ''}) at ({c['at'][0]}, {c['at'][1]}), "
            f"crest {c['humpAt']:+d} m, DTM ends {c['ends'][0]} / {c['ends'][1]}, at crossing {c['atCrossing']}"
            for c in crossings
        ],
        "unexplained": [
            f"{c['excess']} m: {c['way']} ({c['name'] or 'unnamed expressway'}) at ({c['at'][0]}, {c['at'][1]}), "
            f"crest {c['humpAt']:+d} m, DTM ends {c['ends'][0]} / {c['ends'][1]}, at node {c['atCrossing']}"
            for c in uniq[:12]
        ],
    }
    PATCHES.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    for c in crossings:
        print(f"{c['excess']:5.1f} m  {c['bridge']} ({c['bridgeKind']}) over {c['under']} {c['underName'] or ''} "
              f"at {c['at']} crest {c['humpAt']:+d} m")
    print("unexplained:")
    for c in uniq[:12]:
        print(f"{c['excess']:5.1f} m  {c['way']} {c['name'] or ''} at {c['at']} crest {c['humpAt']:+d} m")


if __name__ == "__main__":
    main()
