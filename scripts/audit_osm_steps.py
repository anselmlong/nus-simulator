#!/usr/bin/env python3
"""Audit OSM highway=steps tags against the game's DTM and record the mismatches in
scripts/data/osm_steps.json under "_audit" (input for local terrain shaping per flight).

For every outdoor steps way (not a bridge / tunnel / landmark / escalator / OSM indoor or underground way, and not mostly inside a
building footprint, the same rules as bake/streets/stairs.ts) this takes the game's ground at both ends and compares the
end-to-end rise along the way's node order with the OSM tags. "Ground" is the baked Terrain (bicubic DTM + ground
patches + road / path levelling + campus/ module grades), read by running `node tools/steps-ground.ts`, so flights a
ground patch already shapes drop off the lists. The raw bilinear 96 x 96 DTM is kept per entry for reference ("dtm"),
and is used for the checks only if node fails (--dtm forces it):

- "opposite": incline is tagged and the DTM rises > 0.3 m the other way.
- "flat": incline or step_count is tagged but the ground rise is < 0.3 m (no treads get built).
- "countMismatch": step_count is tagged and the ground rise gives a riser outside 0.05-0.25 m (the
  stair builder then ignores step_count).

Each entry lists the way id, length, DTM ends / rise, tags, and "osmRise" = step_count x 0.15 m
(a typical outdoor riser; low confidence) where step_count is tagged. The DTM is ~23 m per cell,
so it is the likelier side to be wrong on short flights; incline is what a mapper saw on site.

Run after scripts/fetch_osm_steps.py (which rewrites the file without "_audit") and after
enrich_world.py has written data/world.json:  python3 scripts/audit_osm_steps.py [--dtm]
"""
from __future__ import annotations

import datetime as dt
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORLD = ROOT / "data" / "world.json"
STEPS = ROOT / "scripts" / "data" / "osm_steps.json"
FLAT = 0.3
RISER = 0.15
MIN_RR, MAX_RR = 0.05, 0.25


def dtm_sampler(d: dict):
    cols, rows = d["cols"], d["rows"]
    e = d["elevs"]
    sx = (d["maxX"] - d["minX"]) or 1.0
    sz = (d["maxZ"] - d["minZ"]) or 1.0

    def h(x: float, z: float) -> float:
        u = min(1.0, max(0.0, (x - d["minX"]) / sx))
        v = min(1.0, max(0.0, (z - d["minZ"]) / sz))
        fx, fz = u * (cols - 1), v * (rows - 1)
        c0, r0 = int(fx), int(fz)
        c1, r1 = min(c0 + 1, cols - 1), min(r0 + 1, rows - 1)
        tx, tz = fx - c0, fz - r0
        h00, h10 = e[r0 * cols + c0], e[r0 * cols + c1]
        h01, h11 = e[r1 * cols + c0], e[r1 * cols + c1]
        a = h00 + (h10 - h00) * tx
        b = h01 + (h11 - h01) * tx
        return a + (b - a) * tz

    return h


def pip(x: float, z: float, poly: list) -> bool:
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            inside = not inside
        j = i
    return inside


def game_ground() -> dict | None:
    """End heights of every steps way on the baked Terrain, from tools/steps-ground.ts (None if node fails)."""
    with tempfile.TemporaryDirectory() as d:
        out = Path(d) / "ends.json"
        try:
            subprocess.run(["node", str(ROOT / "tools" / "steps-ground.ts"), str(out)], cwd=ROOT, check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return json.loads(out.read_text())
        except (OSError, subprocess.CalledProcessError, ValueError) as e:
            print(f"[steps-audit] node tools/steps-ground.ts failed ({e}); using the raw DTM", file=sys.stderr)
            return None


def main() -> None:
    world = json.loads(WORLD.read_text())
    data = json.loads(STEPS.read_text())
    h = dtm_sampler(world["dtm"])
    ground = None if "--dtm" in sys.argv[1:] else game_ground()
    fps = []
    for b in world["buildings"]:
        if b["height"] >= 2.5 and len(b["poly"]) >= 3:
            xs = [p[0] for p in b["poly"]]
            zs = [p[1] for p in b["poly"]]
            fps.append((min(xs), max(xs), min(zs), max(zs), b["poly"]))

    def indoor(x: float, z: float) -> bool:
        return any(a <= x <= b and c <= z <= d and pip(x, z, p) for a, b, c, d, p in fps)

    def at(pts: list, f: float) -> tuple[float, float]:
        segs = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
        s = f * sum(segs)
        i = 0
        while i < len(segs) - 1 and s > segs[i]:
            s -= segs[i]
            i += 1
        t = s / segs[i] if segs[i] else 0.0
        return pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t

    out: dict[str, list] = {"opposite": [], "flat": [], "countMismatch": []}
    n_out = 0
    for r in world["roads"]:
        if r["kind"] != "steps" or r.get("bridge") or r.get("tunnel") or r.get("landmark") or r.get("conveying"):
            continue
        if r.get("indoor") or r.get("underground"):
            continue
        pts = r["pts"]
        if len(pts) < 2:
            continue
        length = sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
        if length < 1 or sum(indoor(*at(pts, f)) for f in (0.25, 0.5, 0.75)) >= 2:
            continue
        n_out += 1
        inc, sc = r.get("incline"), r.get("stepCount")
        if not inc and not sc:
            continue
        h0, h1 = h(*pts[0]), h(*pts[-1])
        rec = {
            "id": r["id"],
            "len": round(length, 1),
            "dtm": [round(h0, 2), round(h1, 2)],
            "dtmRise": round(h1 - h0, 2),
        }
        if ground and r["id"] in ground:
            h0, h1 = ground[r["id"]]
            rec["ground"] = [h0, h1]
            rec["groundRise"] = round(h1 - h0, 2)
        rise = h1 - h0  # along node order, on the game's ground (raw DTM if node failed)
        if inc:
            rec["incline"] = inc
        if sc:
            rec["stepCount"] = sc
            rec["osmRise"] = round(sc * RISER, 2)
        if abs(rise) < FLAT:
            out["flat"].append(rec)
        elif inc and (rise > 0) != (inc == "up"):
            out["opposite"].append(rec)
        if sc and abs(rise) >= FLAT and not (MIN_RR <= abs(rise) / sc <= MAX_RR):
            out["countMismatch"].append(rec)
    for k in out:
        out[k].sort(key=lambda e: e["id"])
    data["_audit"] = {
        "_note": "Written by scripts/audit_osm_steps.py: outdoor steps ways whose OSM incline / step_count "
        "disagree with the game's ground (baked Terrain incl. ground patches, 'ground' / 'groundRise'; the raw "
        "96 x 96 DTM is in 'dtm' / 'dtmRise'), rise along node order in m. osmRise = step_count x 0.15 m "
        "(low confidence).",
        "_generated": dt.date.today().isoformat(),
        "heights": "game ground" if ground else "raw DTM",
        "outdoorWays": n_out,
        **out,
    }
    STEPS.write_text(json.dumps(data, indent=1) + "\n")
    print(
        f"[steps-audit] {n_out} outdoor ways: {len(out['opposite'])} opposite, {len(out['flat'])} flat, "
        f"{len(out['countMismatch'])} step_count mismatch -> {STEPS.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
