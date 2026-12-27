#!/usr/bin/env python3
"""Clip OSM car-park polygons that run past their own aisles and bays (landuse_overrides.json "clip": "aisles").

OSM often draws an amenity=parking area as a coarse outline around the lot and the bank, verge or woodland
next to it, and the parking shader paints asphalt and bays over the whole polygon. For every override entry
marked "clip": "aisles" this script keeps only the part of the polygon that lies within
  - a mapped highway=service + service=parking_aisle way's carriageway plus one 5.0 m bay row on each side
    (LTA 4.8 m lot + 0.2 m kerb; which side really has bays is not mapped, so both sides are kept),
  - any other service way's carriageway (driveways through the lot),
  - mapped amenity=parking_space areas (+0.3 m) and nodes (3 m radius),
and writes the result as the entry's "polys" (one ring per piece, simplified to 0.3 m), which
enrich_world.py apply_landuse_overrides swaps in for the OSM ring.

Inputs: the base world (scripts/data/world_osm_base.json.gz) for the original rings, data/world.json for the
carriageway widths, and the OSM API 0.6 map tiles cached by build_world.py (scripts/cache/, fetched when
missing; (c) OpenStreetMap contributors, ODbL) for aisles and bays.

Usage: uv run --with shapely python3 scripts/clip_parking.py   (then npm run data)
"""
from __future__ import annotations

import gzip
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_world  # noqa: E402

OVERRIDES = ROOT / "scripts" / "data" / "landuse_overrides.json"
BASE = ROOT / "scripts" / "data" / "world_osm_base.json.gz"
WORLD = ROOT / "data" / "world.json"
ROADS = ROOT / "scripts" / "data" / "osm_roads.json"
BAY = 5.0


def find(polys: list[dict], ov: dict) -> dict | None:
    hits = [lu for lu in polys if lu["kind"] == ov["kind"]
            and (ov.get("name") is None or lu.get("name") == ov["name"])
            and ("at" not in ov or any(math.dist(p, ov["at"]) < 0.5 for p in lu["poly"]))]
    return hits[0] if len(hits) == 1 else None


def main() -> None:
    spec = json.loads(OVERRIDES.read_text())
    todo = [ov for ov in spec["overrides"] if ov.get("clip") == "aisles"]
    with gzip.open(BASE, "rt") as f:
        base = json.load(f)
    world = json.loads(WORLD.read_text())
    service = json.loads(ROADS.read_text())["ways"]
    nodes, ways, _ = build_world.fetch_osm_tiles()
    xz = {k: build_world.latlon_to_xz(v[0], v[1]) for k, v in nodes.items()}
    spaces = []
    for nds, t in ways.values():
        if t.get("amenity") == "parking_space" and len(nds) >= 4 and all(n in xz for n in nds):
            spaces.append(Polygon([xz[n] for n in nds]).buffer(0).buffer(0.3))
    spaces += [Point(xz[k]).buffer(3.0) for k, v in nodes.items() if v[2].get("amenity") == "parking_space"]
    lanes = []
    for r in world["roads"]:
        if r["kind"] != "service" or len(r["pts"]) < 2:
            continue
        aisle = service.get(r["id"], {}).get("service") == "parking_aisle"
        line = LineString(r["pts"])
        lanes.append(line.buffer(r["width"] / 2 + BAY, cap_style="flat") if aisle else line.buffer(r["width"] / 2))
    for ov in todo:
        lu = find(base["landuse"], ov)
        if lu is None:
            print(f"[clip] WARN {ov.get('name') or ov.get('at')}: no unique polygon")
            continue
        ring = Polygon(lu["poly"]).buffer(0)
        near = ring.buffer(12)
        keep = unary_union([g for g in lanes + spaces if g.intersects(near)])
        cut = ring.intersection(keep)
        parts = [g for g in (cut.geoms if isinstance(cut, MultiPolygon) else [cut])
                 if isinstance(g, Polygon) and g.area >= 20]
        ov["polys"] = [[[round(x, 2), round(z, 2)] for x, z in list(g.simplify(0.3).exterior.coords)[:-1]]
                       for g in parts]
        print(f"[clip] {ov.get('name') or ov.get('osm')}: {ring.area:.0f} -> {sum(g.area for g in parts):.0f} m2"
              f" in {len(parts)} piece(s)")
    out = ['{', f' "_comment": {json.dumps(spec["_comment"])},', ' "overrides": [']
    for i, ov in enumerate(spec["overrides"]):
        body = ",\n".join(f"   {json.dumps(k)}: {json.dumps(v)}" for k, v in ov.items())
        out.append("  {\n" + body + "\n  }" + ("," if i < len(spec["overrides"]) - 1 else ""))
    OVERRIDES.write_text("\n".join(out + [" ]", "}"]) + "\n")


if __name__ == "__main__":
    main()
