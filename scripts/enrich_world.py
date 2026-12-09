#!/usr/bin/env python3
"""
Offline enrichment pass for NUS Simulator.

Reads the pristine OSM-derived world (scripts/data/world_osm_base.json.gz, produced by
build_world.py) and writes public/data/world.json(.gz) with:
  * a far denser, more realistic tropical canopy (roadside rain trees, forested ridge,
    woodland on undeveloped slopes) placed with raster clearance masks
  * per-building ground-truth overrides (storeys, facade colours/pattern, roof) from
    scripts/data/building_overrides.json, plus name-prefix pattern defaults

Idempotent: always starts from the base snapshot. No network access needed.
"""
import gzip
import json
import math
import random
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "scripts" / "data" / "world_osm_base.json.gz"
OVERRIDES = ROOT / "scripts" / "data" / "building_overrides.json"
DEFAULTS = ROOT / "scripts" / "data" / "facade_defaults.json"
OUT_DIR = ROOT / "public" / "data"

RES = 2.0  # metres per mask pixel
MAX_TREES = 17000


def load_base() -> dict:
    with gzip.open(BASE, "rt") as f:
        return json.load(f)


class Raster:
    def __init__(self, bounds: dict):
        self.x0 = bounds["minX"]
        self.z0 = bounds["minZ"]
        self.w = int(math.ceil((bounds["maxX"] - self.x0) / RES)) + 1
        self.h = int(math.ceil((bounds["maxZ"] - self.z0) / RES)) + 1

    def px(self, x: float, z: float) -> tuple[float, float]:
        return ((x - self.x0) / RES, (z - self.z0) / RES)

    def new(self) -> tuple[Image.Image, ImageDraw.ImageDraw]:
        im = Image.new("L", (self.w, self.h), 0)
        return im, ImageDraw.Draw(im)

    def ij(self, x: float, z: float) -> tuple[int, int]:
        i = int((z - self.z0) / RES)
        j = int((x - self.x0) / RES)
        return min(max(i, 0), self.h - 1), min(max(j, 0), self.w - 1)


def build_masks(world: dict, R: Raster):
    # Buildings
    bim, bd = R.new()
    for b in world["buildings"]:
        bd.polygon([R.px(*p) for p in b["poly"]], fill=255)
    bmask = np.array(bim) > 0

    # Roads (paved width) — expressways & primaries get a wider verge clearance
    rim, rd = R.new()
    for r in world["roads"]:
        pts = [R.px(*p) for p in r["pts"]]
        if len(pts) < 2:
            continue
        pad = {"expressway": 6.0, "primary": 3.0, "secondary": 2.5}.get(r["kind"], 1.2)
        wpx = max(1, int(round((r["width"] + pad * 2) / RES)))
        rd.line(pts, fill=255, width=wpx)
    rmask = np.array(rim) > 0

    # Hard landuse where trees never grow
    lim, ld = R.new()
    forest_im, fd = R.new()
    hard = {"parking", "pitch", "tennis", "basketball", "track", "pool", "water", "plaza"}
    for lu in world["landuse"]:
        poly = [R.px(*p) for p in lu["poly"]]
        if len(poly) < 3:
            continue
        if lu["kind"] in hard or lu.get("name") in ("Town Green", "UTown Town Green", "Cendana Green"):
            ld.polygon(poly, fill=255)
        elif lu["kind"] == "forest":
            fd.polygon(poly, fill=255)
    lmask = np.array(lim) > 0
    fmask = np.array(forest_im) > 0
    return bmask, rmask, lmask, fmask


def slope_map(world: dict, R: Raster) -> np.ndarray:
    d = world["dtm"]
    cols, rows = d["cols"], d["rows"]
    e = np.array(d["elevs"], dtype=np.float32).reshape(rows, cols)
    dx = (d["maxX"] - d["minX"]) / (cols - 1)
    dz = (d["maxZ"] - d["minZ"]) / (rows - 1)
    gz, gx = np.gradient(e, dz, dx)
    s = np.hypot(gx, gz)
    # resample onto mask raster
    zi = (np.arange(R.h) * RES + R.z0 - d["minZ"]) / dz
    xj = (np.arange(R.w) * RES + R.x0 - d["minX"]) / dx
    ZZ, XX = np.meshgrid(zi, xj, indexing="ij")
    return ndimage.map_coordinates(s, [ZZ, XX], order=1, mode="nearest")


def enrich_trees(world: dict, rng: random.Random) -> None:
    R = Raster(world["bounds"])
    bmask, rmask, lmask, fmask = build_masks(world, R)
    # Distance (m) from nearest building footprint
    bdist = ndimage.distance_transform_edt(~bmask) * RES
    rdist = ndimage.distance_transform_edt(~rmask) * RES
    slope = slope_map(world, R)
    blocked = bmask | rmask | lmask
    blocked = ndimage.binary_dilation(bmask, iterations=2) | rmask | lmask

    occ: dict[tuple[int, int], list[tuple[float, float, float]]] = {}
    CELL = 8.0
    out: list[list[float]] = []

    def free(x: float, z: float, rad: float, min_gap: float) -> bool:
        i, j = R.ij(x, z)
        if blocked[i, j]:
            return False
        cx, cz = int(x // CELL), int(z // CELL)
        for ddx in (-1, 0, 1):
            for ddz in (-1, 0, 1):
                for (ox, oz, orad) in occ.get((cx + ddx, cz + ddz), ()):
                    if (ox - x) ** 2 + (oz - z) ** 2 < (min_gap * (rad + orad) * 0.5) ** 2:
                        return False
        return True

    def add(x, z, rad, sp, min_gap=1.35) -> bool:
        if len(out) >= MAX_TREES:
            return False
        if not (R.x0 + 12 < x < R.x0 + R.w * RES - 12 and R.z0 + 12 < z < R.z0 + R.h * RES - 12):
            return False
        if not free(x, z, rad, min_gap):
            return False
        occ.setdefault((int(x // CELL), int(z // CELL)), []).append((x, z, rad))
        out.append([round(x, 1), round(z, 1), round(rad, 1), sp])
        return True

    # 1. Keep original OSM / hand-placed trees first (they are real-surveyed where tagged)
    for t in world["trees"]:
        x, z, r, sp = t
        if not free(x, z, r, 1.0):
            continue
        occ.setdefault((int(x // CELL), int(z // CELL)), []).append((x, z, r))
        out.append(t)
    n_orig = len(out)

    def pick_species(kind: str) -> tuple[int, float]:
        if kind == "avenue":
            sp = rng.choices([0, 2, 1, 4], weights=[62, 18, 12, 8])[0]
        elif kind == "forest":
            sp = rng.choices([2, 0, 1, 4, 3], weights=[52, 30, 6, 6, 6])[0]
        else:
            sp = rng.choices([0, 2, 1, 3, 4], weights=[38, 34, 12, 8, 8])[0]
        rad = {0: rng.uniform(4.6, 7.4), 1: rng.uniform(2.6, 4.0), 2: rng.uniform(3.2, 5.8),
               3: rng.uniform(2.2, 3.4), 4: rng.uniform(2.4, 3.8)}[sp]
        return sp, rad

    # 2. Avenue trees: Singapore rain-tree / angsana lined roads (both verges)
    for r in world["roads"]:
        if r["kind"] not in ("campus", "secondary", "primary", "service"):
            continue
        spacing = 13.0 if r["kind"] != "service" else 19.0
        prob = 0.88 if r["kind"] != "service" else 0.45
        off = r["width"] * 0.5 + (4.2 if r["kind"] != "service" else 3.2)
        pts = r["pts"]
        carry = rng.uniform(0, spacing)
        for a, b in zip(pts, pts[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dz)
            if L < 1e-3:
                continue
            nx, nz = -dz / L, dx / L
            t = carry
            while t < L:
                bx, bz = a[0] + dx * t / L, a[1] + dz * t / L
                for side in (-1, 1):
                    if rng.random() < prob:
                        sp, rad = pick_species("avenue")
                        o = off + rad * 0.35 + rng.uniform(-0.6, 0.8)
                        add(bx + nx * o * side, bz + nz * o * side, rad, sp, 1.15)
                t += spacing * rng.uniform(0.85, 1.15)
            carry = t - L
    n_avenue = len(out)

    # 3. Forest polygons + undeveloped green land: Poisson-ish dart throwing with
    #    acceptance driven by forest mask, distance from buildings, and hill slope.
    area = R.w * R.h * RES * RES
    darts = int(area / 22)
    for _ in range(darts):
        if len(out) >= MAX_TREES:
            break
        x = R.x0 + rng.random() * R.w * RES
        z = R.z0 + rng.random() * R.h * RES
        i, j = R.ij(x, z)
        if blocked[i, j]:
            continue
        bd, rdd, sl = bdist[i, j], rdist[i, j], slope[i, j]
        if fmask[i, j]:
            p = 0.9
            kind = "forest"
        else:
            # NUS keeps strips of secondary woodland on ridges and between faculties
            p = 0.04
            if bd > 14:
                p = 0.16
            if bd > 28:
                p = 0.42
            if bd > 45:
                p = 0.62
            p += min(0.3, sl * 1.4)  # steep slopes are wooded, not lawns
            if rdd < 6:
                p *= 0.5
            kind = "forest" if p > 0.5 else "green"
        if rng.random() > p:
            continue
        sp, rad = pick_species(kind)
        add(x, z, rad, sp, 1.05 if kind == "forest" else 1.5)

    world["trees"] = out
    print(f"[trees] original kept {n_orig}, +avenue {n_avenue - n_orig}, +woodland {len(out) - n_avenue} => {len(out)}")


def hexok(v) -> bool:
    return isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v) is not None


def apply_building_overrides(world: dict) -> None:
    research = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    defaults = json.loads(DEFAULTS.read_text()) if DEFAULTS.exists() else {}
    # Priority: researched exact > hand default exact > researched prefix pattern > hand prefix pattern.
    # Field-level merge so research can supply e.g. levels while defaults supply colours.
    per: dict = {}
    for src in (defaults.get("buildings", {}), research.get("buildings", {})):
        for k, v in src.items():
            per.setdefault(k, {}).update({kk: vv for kk, vv in v.items() if vv is not None})
    patterns = sorted(research.get("patterns", []), key=lambda p: -len(p.get("namePrefix", ""))) + sorted(
        defaults.get("patterns", []), key=lambda p: -len(p.get("namePrefix", "")))
    hit = pat_hit = 0
    for b in world["buildings"]:
        name = b.get("name")
        if not name:
            continue
        ov = per.get(name)
        src = None
        if ov:
            src = ov
            hit += 1
        else:
            for p in patterns:
                pre = p.get("namePrefix", "")
                if pre and re.match(re.escape(pre) + r"(\d|\b|$)", name):
                    src = p
                    pat_hit += 1
                    break
        if not src:
            continue
        if isinstance(src.get("levels"), int) and 1 <= src["levels"] <= 60 and not b.get("landmark"):
            b["levels"] = src["levels"]
            b["height"] = round(src["levels"] * 3.9 + 1.2, 1)
        if isinstance(src.get("slopeExtraLevels"), int):
            b["slopeLevels"] = src["slopeExtraLevels"]
        for k_src, k_dst in (("wall", "wall"), ("accent", "accent"), ("roofColour", "roofColour")):
            if hexok(src.get(k_src)):
                b[k_dst] = src[k_src].upper()
        if src.get("facade"):
            b["facade"] = src["facade"]
        if src.get("roof") in ("flat", "hip", "gable", "curved", "sawtooth") and not b.get("landmark"):
            b["roof"] = "gable" if src["roof"] == "sawtooth" else src["roof"]
        if isinstance(src.get("pilotis"), bool):
            b["pilotis"] = src["pilotis"]
    print(f"[buildings] {hit} exact overrides, {pat_hit} pattern defaults")


def main():
    world = load_base()
    rng = random.Random(20261209)
    apply_building_overrides(world)
    enrich_trees(world, rng)
    world["v"] = 2
    js = json.dumps(world, separators=(",", ":"))
    (OUT_DIR / "world.json").write_text(js)
    with gzip.open(OUT_DIR / "world.json.gz", "wt", compresslevel=9) as f:
        f.write(js)
    print(f"[out] world.json {len(js)/1e6:.2f} MB")


if __name__ == "__main__":
    main()
