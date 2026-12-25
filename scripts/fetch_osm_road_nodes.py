#!/usr/bin/env python3
"""Audit the base world's road / footway simplification against the current OSM geometry and write the corner
nodes it lost to scripts/data/road_nodes.json (applied by enrich_world.py apply_road_nodes).

build_world.py keeps an interior node only if it is >= 1.5 m from the previous KEPT node. That spacing test
drops real corners on short ways (a 1.4 m dogleg leg, a kerb kink, a stair landing). This script re-fetches
every base way's nodes (OSM API 0.6 /ways + /nodes), re-runs that same spacing test and checks it reproduces the
base polyline exactly (ways edited in OSM since the base was built are skipped and counted, never merged). It then
runs a deviation test on each run of dropped nodes between two kept nodes (Douglas-Peucker, tolerance TOL):
a dropped node that sits more than TOL off the simplified line is put back, with its exact OSM coordinates.
Only ways that gain a node are written (their full corrected polyline).

Rebuilding world_osm_base.json.gz with a deviation simplifier instead would reshuffle the canopy rng stream, so
the corners go back in through enrich_world.py, which keeps the base polyline for planting.

Source: OSM API 0.6 (ODbL, (c) OpenStreetMap contributors).
Usage: python3 scripts/fetch_osm_road_nodes.py
"""
from __future__ import annotations

import datetime as dt
import gzip
import json
import math
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_world import latlon_to_xz  # noqa: E402  (same projection + 2 dp rounding as the base)

BASE = ROOT / "scripts" / "data" / "world_osm_base.json.gz"
OUT = ROOT / "scripts" / "data" / "road_nodes.json"
SPACING = 1.5  # build_world.py section 2 `simp`
TOL = 0.5  # m off the simplified line before a dropped node counts as a real corner
UA = {"User-Agent": "nus-simulator-build/1.0"}


def get(url: str) -> bytes:
    for attempt in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
        except Exception as e:
            if attempt == 3:
                raise
            print(f"[nodes] retry {url[:80]}... ({e})")
            time.sleep(3 * (attempt + 1))
    return b""


def spacing_simplify(pts: list) -> list[int]:
    keep = [0]
    for i in range(1, len(pts) - 1):
        a = pts[keep[-1]]
        if math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]) >= SPACING:
            keep.append(i)
    keep.append(len(pts) - 1)
    return keep


def seg_dist(p, a, b) -> float:
    dx, dz = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dz * dz
    if L2 < 1e-12:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)


def restore(pts: list, i: int, j: int, out: set[int]) -> None:
    """Douglas-Peucker on the dropped run strictly between kept nodes i and j."""
    if j - i < 2:
        return
    k, dmax = -1, TOL
    for m in range(i + 1, j):
        d = seg_dist(pts[m], pts[i], pts[j])
        if d > dmax:
            k, dmax = m, d
    if k < 0:
        return
    out.add(k)
    restore(pts, i, k, out)
    restore(pts, k, j, out)


def main() -> None:
    with gzip.open(BASE, "rt") as f:
        roads = json.load(f)["roads"]
    base = {r["id"][1:]: r["pts"] for r in roads}
    ids = list(base)
    way_nodes: dict[str, list[str]] = {}
    for i in range(0, len(ids), 150):
        root = ET.fromstring(get("https://api.openstreetmap.org/api/0.6/ways?ways=" + ",".join(ids[i : i + 150])))
        for w in root.findall("way"):
            way_nodes[w.get("id")] = [nd.get("ref") for nd in w.findall("nd")]
        print(f"[nodes] ways {min(i + 150, len(ids))}/{len(ids)}")
    need = sorted({n for ns in way_nodes.values() for n in ns})
    coords: dict[str, tuple] = {}
    for i in range(0, len(need), 400):
        root = ET.fromstring(get("https://api.openstreetmap.org/api/0.6/nodes?nodes=" + ",".join(need[i : i + 400])))
        for n in root.findall("node"):
            if n.get("lat") is not None:
                coords[n.get("id")] = latlon_to_xz(float(n.get("lat")), float(n.get("lon")))
        if (i // 400) % 10 == 0:
            print(f"[nodes] nodes {min(i + 400, len(need))}/{len(need)}")

    out: dict[str, dict] = {}
    changed = missing = 0
    worst: list[tuple] = []
    for wid, bpts in base.items():
        ns = way_nodes.get(wid)
        if not ns or any(n not in coords for n in ns):
            missing += 1
            continue
        pts = [coords[n] for n in ns]
        # build_world.py drops nodes outside the fetched tiles before simplifying; only whole-way matches count
        keep = spacing_simplify(pts)
        simp = [list(pts[k]) for k in keep]
        if simp != [list(map(float, p)) for p in bpts]:
            changed += 1
            continue
        add: set[int] = set()
        for a, b in zip(keep, keep[1:]):
            restore(pts, a, b, add)
        if not add:
            continue
        new_keep = sorted(set(keep) | add)
        dev = max(seg_dist(pts[m], pts[a], pts[b]) for a, b in zip(keep, keep[1:]) for m in range(a + 1, b))
        worst.append((dev, wid, len(add)))
        out[f"w{wid}"] = {"pts": [list(pts[k]) for k in new_keep], "added": len(add), "maxDev": round(dev, 2)}
    worst.sort(reverse=True)
    print(f"[nodes] {len(out)} ways regain {sum(v['added'] for v in out.values())} corner nodes "
          f"(> {TOL} m off the 1.5 m-spaced line); {changed} ways edited in OSM since the base (skipped), "
          f"{missing} missing / deleted")
    for dev, wid, n in worst[:15]:
        print(f"   w{wid}: +{n} nodes, max {dev:.2f} m off")
    OUT.write_text(json.dumps({
        "_source": "OSM API 0.6 /ways + /nodes, (c) OpenStreetMap contributors, ODbL",
        "_fetched": dt.date.today().isoformat(),
        "_note": (f"Written by scripts/fetch_osm_road_nodes.py: OSM nodes build_world.py's 1.5 m spacing simplifier "
                  f"dropped that sit > {TOL} m off the simplified line, put back by enrich_world.py "
                  f"apply_road_nodes. Only ways whose current OSM geometry still simplifies to the base polyline."),
        "_skipped": {"editedSinceBase": changed, "missing": missing},
        "ids": out,
    }, indent=1) + "\n")
    print(f"[nodes] wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
