#!/usr/bin/env python3
"""
Offline enrichment pass for NUS Simulator.

Reads the pristine OSM-derived world (scripts/data/world_osm_base.json.gz, produced by
build_world.py) and writes data/world.json with:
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
BUILDING_HEIGHTS = ROOT / "scripts" / "data" / "building_heights.json"
OPEN_ROOFS = ROOT / "scripts" / "data" / "open_roofs.json"
DTM = ROOT / "scripts" / "data" / "dtm.json"
DEFAULTS = ROOT / "scripts" / "data" / "facade_defaults.json"
AREA_OVERRIDES = ROOT / "scripts" / "data" / "area_overrides.json"
ISB_NETWORK = ROOT / "scripts" / "data" / "isb_network.json"
ROAD_OVERRIDES = ROOT / "scripts" / "data" / "road_overrides.json"
CANTEEN_OVERRIDES = ROOT / "scripts" / "data" / "canteen_overrides.json"
ROAD_NODES = ROOT / "scripts" / "data" / "road_nodes.json"
OSM_STEPS = ROOT / "scripts" / "data" / "osm_steps.json"
OSM_ROADS = ROOT / "scripts" / "data" / "osm_roads.json"
GROUND_PATCHES = ROOT / "scripts" / "data" / "ground_patches.json"
GUTTER_GRATINGS = ROOT / "scripts" / "data" / "gutter_gratings.json"
KERB_RETURNS = ROOT / "scripts" / "data" / "kerb_returns.json"
MEDIANS = ROOT / "scripts" / "data" / "medians.json"
OUT_DIR = ROOT / "data"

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


def enrich_shrubs(world: dict, rng: random.Random) -> None:
    """Manicured planter shrubs & hedges lining footpaths, covered linkways and building edges."""
    R = Raster(world["bounds"])
    pim, pd = R.new()
    for r in world["roads"]:
        pts = [R.px(*p) for p in r["pts"]]
        if len(pts) >= 2:
            pd.line(pts, fill=255, width=max(1, int(round((r["width"] + 0.6) / RES))))
    for b in world["buildings"]:
        pd.polygon([R.px(*p) for p in b["poly"]], fill=255)
    for lu in world["landuse"]:
        if lu["kind"] in ("parking", "pitch", "tennis", "basketball", "track", "pool", "water", "plaza"):
            poly = [R.px(*p) for p in lu["poly"]]
            if len(poly) >= 3:
                pd.polygon(poly, fill=255)
    paved = np.array(pim) > 0
    tree_occ = {(int(t[0] // 2), int(t[1] // 2)) for t in world["trees"]}
    out: list[float] = []
    seen: set[tuple[int, int]] = set()

    def place(x, z, size, kind):
        i, j = R.ij(x, z)
        if paved[i, j]:
            return
        k = (int(x // 1.6), int(z // 1.6))
        if k in seen or (int(x // 2), int(z // 2)) in tree_occ:
            return
        seen.add(k)
        out.extend([round(x, 1), round(z, 1), round(size, 2), kind])

    def run_along(pts, off, step, p_on, kind_fn, size_fn):
        on = rng.random() < p_on
        for a, b in zip(pts, pts[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dz)
            if L < 0.5:
                continue
            nx, nz = -dz / L, dx / L
            t = 0.0
            while t < L:
                if rng.random() < 0.08:  # toggle hedge runs on/off -> continuous segments
                    on = rng.random() < p_on
                if on:
                    bx, bz = a[0] + dx * t / L, a[1] + dz * t / L
                    for side in (-1, 1):
                        if rng.random() < 0.85:
                            place(bx + nx * off * side, bz + nz * off * side, size_fn(), kind_fn())
                t += step

    for r in world["roads"]:
        if r["kind"] in ("footway", "covered"):
            run_along(r["pts"], r["width"] * 0.5 + 0.9, 1.7, 0.45 if r["kind"] == "footway" else 0.55,
                      lambda: 1 if rng.random() < 0.7 else 0, lambda: rng.uniform(0.55, 0.85))
        elif r["kind"] in ("campus", "secondary"):
            run_along(r["pts"], r["width"] * 0.5 + 1.6, 2.0, 0.3,
                      lambda: 2 if rng.random() < 0.5 else 0, lambda: rng.uniform(0.6, 1.1))
    for b in world["buildings"]:
        if b.get("style") not in ("academic", "hall", "utown", "rc", "canteen", "glass") or not b.get("name"):
            continue
        poly = b["poly"]
        ring = poly + [poly[0]]
        # ensure we offset outward: use signed area
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ring, ring[1:])) * 0.5
        sign = 1 if area < 0 else -1
        on = rng.random() < 0.5
        for a, c in zip(ring, ring[1:]):
            dx, dz = c[0] - a[0], c[1] - a[1]
            L = math.hypot(dx, dz)
            if L < 2:
                continue
            nx, nz = -dz / L * sign, dx / L * sign
            t = 1.0
            while t < L - 1.0:
                if rng.random() < 0.1:
                    on = rng.random() < 0.5
                if on:
                    o = 1.6
                    place(a[0] + dx * t / L + nx * o, a[1] + dz * t / L + nz * o, rng.uniform(0.6, 1.0),
                          0 if rng.random() < 0.6 else 2)
                t += 1.8
    # Drop planting along ways a hand-built landmark draws itself (road_overrides.json "landmark"),
    # filtered afterwards so the random stream (and every other shrub) stays as it was
    lm = [r for r in world["roads"] if r.get("landmark")]
    if lm:
        def near_lm(x, z):
            for r in lm:
                lim = r["width"] * 0.5 + 2.6
                for a, c in zip(r["pts"], r["pts"][1:]):
                    dx, dz = c[0] - a[0], c[1] - a[1]
                    l2 = dx * dx + dz * dz or 1e-9
                    t = max(0.0, min(1.0, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
                    if math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < lim:
                        return True
            return False
        kept = []
        for i in range(0, len(out), 4):
            if not near_lm(out[i], out[i + 1]):
                kept.extend(out[i:i + 4])
        print(f"[shrubs] {(len(out) - len(kept)) // 4} dropped along landmark ways")
        out = kept
    # Drop planting inside walkways a landmark paves (road_overrides.json "shrubClear" polygons)
    clear = json.loads(ROAD_OVERRIDES.read_text()).get("shrubClear", []) if ROAD_OVERRIDES.exists() else []
    if clear:
        def in_poly(x, z, poly):
            c = False
            for (x1, z1), (x2, z2) in zip(poly, poly[1:] + poly[:1]):
                if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
                    c = not c
            return c
        kept = []
        for i in range(0, len(out), 4):
            if not any(in_poly(out[i], out[i + 1], c["poly"]) for c in clear):
                kept.extend(out[i:i + 4])
        print(f"[shrubs] {(len(out) - len(kept)) // 4} dropped in shrubClear zones")
        out = kept
    world["shrubs"] = out
    print(f"[shrubs] {len(out) // 4}")


NON_NUS = re.compile(r"(Shopee|Fusionopolis|Church|Masjid|Condo|Mansions|Villa|Parkview|Citadines|Thales|DSO|GSK|DNV|"
                     r"Rochester|Min Jiang|Ayer Rajah|Singtel|SingTel|Power Station|Pillbox|Salvation|Jamiyah|"
                     r"Chatsworth|Dover Court|Haven|Nursing|Chin-Kon|Legendary|Hui Oriental|Les Bouchons|Chingu|"
                     r"Da Paolo|Mr\. Bean|Ghim Moh|JTC|Train Pod|Symbiosis|Science Park|Ascent|Capricorn|Gemini|"
                     r"Crimson|Canopy|Innovillage|Wilmer|Heritage View|Boarding House|NUS High|Royal Palm|Connexis|"
                     r"Temasek Life|Tropical Technologies|Center for Protective|Integrated Simulation|Train|"
                     r"Asia-Europe|Asia-Pacific Economic|ESSEC|OCS|Investigation|Director|Department of|i4\.0|Shell|"
                     r"Aldersgate|Singapore Wind|Singapore Synchrotron|NUHS|NUH|Khoo Teck Puat|Medical Centre|Node|"
                     r"Ridge View Annex|Service Block|Communal Hall|Dining Hall)", re.I)
SKIP = re.compile(r"^(Link|link|Blk|Block|Canteen$|[A-Za-z]$|\d+$|Library$|Adminstration|Main Building|Greenhouse|"
                  r"Spectator|Supper|FC5|Hockey|Swimming Pool|Former|T6 to K|Central Water|Sheares Block [B-F])")


def enrich_signs(world: dict) -> None:
    """NUS wayfinding pylons: one per NUS building name, at the facade nearest a road, facing it."""
    areas = world["areas"]
    roads = [r for r in world["roads"] if r["kind"] in ("campus", "service", "secondary", "footway", "covered")]
    seg = []
    for r in roads:
        for a, b in zip(r["pts"], r["pts"][1:]):
            seg.append((a[0], a[1], b[0], b[1], r["width"]))
    segs = np.array(seg, dtype=np.float64)

    def nearest_road(x, z):
        ax, az, bx, bz = segs[:, 0], segs[:, 1], segs[:, 2], segs[:, 3]
        dx, dz = bx - ax, bz - az
        l2 = np.maximum(dx * dx + dz * dz, 1e-6)
        t = np.clip(((x - ax) * dx + (z - az) * dz) / l2, 0, 1)
        px, pz = ax + t * dx, az + t * dz
        d = np.hypot(px - x, pz - z)
        i = int(np.argmin(d))
        return px[i], pz[i], d[i], segs[i, 4]

    best: dict[str, tuple] = {}
    for b in world["buildings"]:
        name = b.get("name")
        if not name or NON_NUS.search(name) or SKIP.match(name):
            continue
        if b.get("style") in ("generic", "transit") and not re.match(r"^(AS|COM|E\d|EA|EW|S\d|SDE|MD|BIZ|LT|T\d|W\d)", name):
            continue
        if not any(math.hypot(b["cx"] - a["x"], b["cz"] - a["z"]) < a["radius"] + 60 for a in areas):
            continue
        # building vertex nearest to its nearest road
        cand = None
        for p in b["poly"]:
            rx, rz, d, w = nearest_road(p[0], p[1])
            if cand is None or d < cand[2]:
                cand = (rx, rz, d, w, p)
        rx, rz, d, w, p = cand
        if d > 45:
            continue
        # place sign 40% of the way from facade to road edge, facing the road
        vx, vz = rx - p[0], rz - p[1]
        L = max(math.hypot(vx, vz), 1e-3)
        off = min(max(2.2, (L - w * 0.5) * 0.45), 6.0)
        sx, sz = p[0] + vx / L * off, p[1] + vz / L * off
        rot = math.atan2(vx, vz)
        area = abs(sum(q[0] * r_[1] - r_[0] * q[1] for q, r_ in zip(b["poly"], b["poly"][1:] + b["poly"][:1]))) * 0.5
        key = name
        if key not in best or area > best[key][3]:
            best[key] = (round(sx, 2), round(sz, 2), round(rot, 3), area)
    world["signs"] = [{"name": k, "x": v[0], "z": v[1], "rot": v[2]} for k, v in sorted(best.items())]
    print(f"[signs] {len(world['signs'])}")


def hexok(v) -> bool:
    return isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v) is not None


def fix_implausible_heights(world: dict) -> None:
    """Some OSM-derived heights are absolute elevations, not building heights (e.g. S1: 47.6 m for 3 storeys)."""
    n = 0
    for b in world["buildings"]:
        lv = b.get("levels") or 0
        if lv <= 0 or b.get("landmark"):
            continue
        per = b["height"] / lv
        if per > 6.5 or (per < 2.6 and lv < 20):
            b["height"] = round(lv * 3.9 + 1.2, 1)
            n += 1
    print(f"[buildings] fixed {n} implausible heights")


def load_building_heights() -> dict:
    return json.loads(BUILDING_HEIGHTS.read_text()) if BUILDING_HEIGHTS.exists() else {}


def apply_dtm(world: dict) -> None:
    """scripts/data/dtm.json (scripts/build_dtm.py): bare-earth ground instead of build_world.py's surface model."""
    d = json.loads(DTM.read_text())
    world["origin"]["elevBase"] = d["elevBase"]
    world["dtm"] = {k: d[k] for k in ("cols", "rows", "minX", "maxX", "minZ", "maxZ", "elevs")}
    print(f"[dtm] ground from {DTM.name}")


def apply_building_heights(world: dict) -> None:
    """scripts/data/building_heights.json: sourced storeys / heights for buildings whose OSM height tag
    is a sea-level elevation, whose storeys build_world.py caps at 30, or that are shorter than their
    own room numbers. Runs before the researched overrides, which win."""
    spec = load_building_heights().get("buildings", {})
    n = 0
    for b in world["buildings"]:
        h = spec.get(b["id"])
        if h:
            b["levels"], b["height"] = h["levels"], h["height"]
            n += 1
    print(f"[buildings] {n} sourced heights")


def apply_open_roofs(world: dict) -> None:
    """scripts/data/open_roofs.json: OSM building=roof ways, drawn as a canopy on posts you can walk under."""
    ids = set(json.loads(OPEN_ROOFS.read_text())["ids"])
    roofs = [b for b in world["buildings"] if b["id"] in ids]
    for b in roofs:
        b["openRoof"] = True
    print(f"[buildings] {len(roofs)} open roofs")


def apply_building_parts(world: dict) -> None:
    """OSM outlines fully covered by their building:part ways aren't drawn: the parts carry the real
    massing, and the outline would fill it in as one solid block. The parts take over its look."""
    by_id = {b["id"]: b for b in world["buildings"]}
    n = 0
    for oid, part_ids in load_building_heights().get("partsOnly", {}).items():
        outline = by_id.get(oid)
        parts = [by_id[p] for p in part_ids if p in by_id]
        if not outline or outline.get("landmark") or len(parts) != len(part_ids):
            print(f"[buildings] parts of {oid} changed, outline kept")
            continue
        for p in parts:
            for k in ("wall", "accent", "facade", "roofColour", "wallColour"):
                if k in outline and k not in p:
                    p[k] = outline[k]
        outline["partsOnly"] = True
        outline["levels"] = max(p["levels"] for p in parts)
        outline["height"] = max(p["height"] for p in parts)
        n += 1
    print(f"[buildings] {n} outlines drawn as their parts")


def apply_added_buildings(world: dict) -> None:
    """building_overrides.json "add": sourced building masses the base OSM pull misses (OSM ways with no
    building tag, e.g. a food court mapped as amenity only). Lat/lon nodes, projected like build_world.py."""
    adds = json.loads(OVERRIDES.read_text()).get("add", []) if OVERRIDES.exists() else []
    have = {b["id"] for b in world["buildings"]}
    k_lat, k_lon = 111320.0, 111320.0 * math.cos(math.radians(world["origin"]["lat"]))
    for a in adds:
        if a["id"] in have:
            print(f"[buildings] add {a['id']} already in the base, skipped")
            continue
        poly = [[round((lon - world["origin"]["lon"]) * k_lon, 2), round(-(lat - world["origin"]["lat"]) * k_lat, 2)]
                for lat, lon in a["latlon"]]
        b = {"id": a["id"], "poly": poly, "height": a["height"], "levels": a["levels"], "roof": "flat",
             "style": a.get("style", "generic"), "cx": round(sum(p[0] for p in poly) / len(poly), 2),
             "cz": round(sum(p[1] for p in poly) / len(poly), 2)}
        if a.get("name"):
            b["name"] = a["name"]
        world["buildings"].append(b)
    if adds:
        print(f"[buildings] {len(adds)} added from building_overrides.json")


def apply_building_overrides(world: dict) -> None:
    research = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    defaults = json.loads(DEFAULTS.read_text()) if DEFAULTS.exists() else {}
    # Priority: researched exact > hand default exact > researched prefix pattern > hand prefix pattern.
    # Field-level merge so research can supply e.g. levels while defaults supply colours.
    per: dict = {}
    for src in (defaults.get("buildings", {}), research.get("buildings", {})):
        for k, v in src.items():
            per.setdefault(k, {}).update({kk: vv for kk, vv in v.items() if vv is not None})
    # Building-id keyed overrides disambiguate generic OSM names ("Block A" exists in several halls)
    ids: dict = {}
    for src_ in (defaults.get("ids", {}), research.get("ids", {})):
        for k, v in src_.items():
            ids.setdefault(k, {}).update({kk: vv for kk, vv in v.items() if vv is not None})
    patterns = sorted(research.get("patterns", []), key=lambda p: -len(p.get("namePrefix", ""))) + sorted(
        defaults.get("patterns", []), key=lambda p: -len(p.get("namePrefix", "")))
    hit = pat_hit = 0
    for b in world["buildings"]:
        name = b.get("name")
        by_id = ids.get(b["id"])
        if not name and not by_id:
            continue
        ov = None
        if by_id or (name and name in per):
            # id entry layers over the name entry (field-level), never replaces it wholesale
            ov = {**per.get(name or "", {}), **(by_id or {})}
        src = None
        if ov:
            src = ov
            hit += 1
        else:
            for p in patterns:
                pre = p.get("namePrefix", "")
                if pre and name and re.match(re.escape(pre) + r"(\d|\b|$)", name):
                    src = p
                    pat_hit += 1
                    break
        if not src:
            continue
        if isinstance(src.get("levels"), int) and 1 <= src["levels"] <= 60:
            if not b.get("landmark") or b["levels"] != src["levels"]:
                b["levels"] = src["levels"]
                b["height"] = round(src["levels"] * 3.9 + 1.2, 1)
        if isinstance(src.get("slopeExtraLevels"), int):
            b["slopeLevels"] = src["slopeExtraLevels"]
        for k_src, k_dst in (("wall", "wall"), ("accent", "accent"), ("roofColour", "roofColour")):
            if hexok(src.get(k_src)):
                b[k_dst] = src[k_src].upper()
        if src.get("facade"):
            b["facade"] = src["facade"]
        if src.get("roof") in ("flat", "hip", "gable", "curved", "sawtooth"):
            b["roof"] = "gable" if src["roof"] == "sawtooth" else src["roof"]
        if isinstance(src.get("pilotis"), bool):
            b["pilotis"] = src["pilotis"]
        if by_id and isinstance(by_id.get("polyPatch"), dict):
            patch_poly(b, by_id["polyPatch"])
    print(f"[buildings] {hit} exact overrides, {pat_hit} pattern defaults")
    # ids.<id>.remove: OSM ways tagged building=* that are not separate building masses (e.g.
    # the indoor bleachers under the Central Library), sourced in the override entry
    gone = {k for k, v in ids.items() if v.get("remove") is True}
    if gone:
        before = len(world["buildings"])
        world["buildings"] = [b for b in world["buildings"] if b["id"] not in gone]
        print(f"[buildings] removed {before - len(world['buildings'])} non-building ways: {sorted(gone)}")


def patch_poly(b: dict, patch: dict) -> None:
    """Replace a run of consecutive footprint vertices ("replace", matched within 0.3 m, in
    order) with new ones ("with"): for sourced corrections of OSM footprint details."""
    poly, rep, new = b["poly"], patch.get("replace") or [], patch.get("with") or []
    n = len(poly)
    near = lambda p, q: abs(p[0] - q[0]) < 0.3 and abs(p[1] - q[1]) < 0.3
    for i in range(n):
        if all(near(poly[(i + k) % n], rep[k]) for k in range(len(rep))):
            idx = {(i + k) % n for k in range(len(rep))}
            out = []
            for j in range(n):
                if j == i:
                    out.extend([list(p) for p in new])
                elif j not in idx:
                    out.append(poly[j])
            b["poly"] = out
            print(f"[buildings] footprint patch on {b['id']}: {len(rep)} -> {len(new)} vertices")
            return
    print(f"[buildings] WARNING footprint patch on {b['id']} did not match")


def apply_road_nodes(world: dict) -> None:
    """scripts/data/road_nodes.json (scripts/fetch_osm_road_nodes.py): corner nodes build_world.py's 1.5 m spacing
    simplifier dropped although they sit > 0.5 m off the simplified line (short dogleg legs, kinks). Each entry is the
    way's full polyline with those OSM nodes put back; it is applied only while the base polyline is a subsequence of
    it (base unchanged since the audit), and not on ways road_overrides.json redraws ("pts" / "centre"). The base
    polyline stays on r["_osmPts"] for planting (main(): rng stream unchanged)."""
    if not ROAD_NODES.exists():
        return
    ids = json.loads(ROAD_NODES.read_text()).get("ids", {})
    ovr = json.loads(ROAD_OVERRIDES.read_text()).get("ids", {}) if ROAD_OVERRIDES.exists() else {}
    hit = added = stale = 0
    for r in world["roads"]:
        src = ids.get(r["id"])
        if not src or "pts" in ovr.get(r["id"], {}) or "centre" in ovr.get(r["id"], {}):
            continue
        new_pts = [[float(a), float(b)] for a, b in src["pts"]]
        it = iter(new_pts)
        if not all(any(q == list(p) for q in it) for p in r["pts"]) or new_pts[0] != list(r["pts"][0]) \
                or new_pts[-1] != list(r["pts"][-1]):
            stale += 1
            continue
        r.setdefault("_osmPts", r["pts"])
        added += len(new_pts) - len(r["pts"])
        r["pts"] = new_pts
        hit += 1
    print(f"[roads] {added} dropped OSM corner nodes restored on {hit} ways" + (f" ({stale} stale entries skipped)" if stale else ""))


def apply_road_overrides(world: dict) -> None:
    """scripts/data/road_overrides.json ids.<way id>: "landmark": true marks a way a hand-built
    landmark draws itself (src/landmarks/*), so the generic linkway/canopy builder skips it;
    "maxheight": metres is OSM's signed height limit on a road under a bridge (src/engine/bridges.ts);
    "deckLevel": metres is the least height of a bridge deck that lies on a modelled structure (the Create Way underpass);
    "bridge": true carries a way on a deck though OSM gives it only a level (a level-1 link off a footbridge);
    "underground": true takes a basement car park aisle (OSM layer < 0) off the surface;
    "liftEnd": [x, z] (one of the way's end nodes) is an OSM highway=elevator there: bake/streets/decks.ts holds the
    deck level to that end instead of landing it on the ground;
    "pts": [[x, z], ...] replaces the way's polyline where imagery shows a different curve than the OSM nodes (a
    digitising kink, a node off the kerb). The replacement must keep the end nodes and every node the way shares
    with another way (junctions, crossings), so topology is unchanged; the OSM polyline is kept on r["_osmPts"]
    for planting (rng stream unchanged)."""
    if not ROAD_OVERRIDES.exists():
        return
    ids = json.loads(ROAD_OVERRIDES.read_text()).get("ids", {})
    use: dict[tuple, int] = {}
    for r in world["roads"]:
        for p in r["pts"]:
            use[(p[0], p[1])] = use.get((p[0], p[1]), 0) + 1
    hit = 0
    for r in world["roads"]:
        src = ids.get(r["id"])
        if not src:
            continue
        if isinstance(src.get("pts"), list):
            new_pts = [[float(a), float(b)] for a, b in src["pts"]]
            keep = {(p[0], p[1]) for p in new_pts}
            must = [p for i, p in enumerate(r["pts"]) if i in (0, len(r["pts"]) - 1) or use[(p[0], p[1])] > 1]
            missing = [p for p in must if (p[0], p[1]) not in keep]
            if missing or new_pts[0] != list(r["pts"][0]) or new_pts[-1] != list(r["pts"][-1]):
                raise SystemExit(f"road_overrides {r['id']}.pts drops shared / end nodes {missing}")
            r["_osmPts"] = r["pts"]
            r["pts"] = new_pts
        if src.get("landmark") is True:
            r["landmark"] = True
        if isinstance(src.get("maxheight"), (int, float)) and 2 <= src["maxheight"] <= 12:
            r["maxheight"] = src["maxheight"]
        if "deckLevel" in src:
            r["deckLevel"] = src["deckLevel"]
        if src.get("bridge") is True:
            r["bridge"] = True
        if src.get("underground") is True:
            r["underground"] = True
        if isinstance(src.get("liftEnd"), list):
            q = [float(src["liftEnd"][0]), float(src["liftEnd"][1])]
            if q not in (list(r["pts"][0]), list(r["pts"][-1])):
                raise SystemExit(f"road_overrides {r['id']}.liftEnd {q} is not an end node")
            r["liftEnd"] = q
        hit += 1
    print(f"[roads] {hit} overrides")


PASSAGES = ROOT / "scripts" / "data" / "passages.json"
PASSAGE_CLEAR = 4.5  # m, the height limit signed at most campus passages; a guess where OSM has no maxheight


def apply_passages(world: dict) -> None:
    """Roads at grade that run through or under a building: OSM tunnel=building_passage or covered=yes
    (scripts/data/passages.json), plus the tunnel=yes ways that road_overrides.json "passages" lists with a photo.
    They get "passage": headroom in metres instead of "tunnel", so the baker paves them and opens the building.
    road_overrides.json passages.<way>: {"clear": m, "source": ...} adds or corrects one, {"skip": why} leaves it, and {"built": true} says that the building's module already draws the
    opening, so the road is only paved."""
    osm = json.loads(PASSAGES.read_text())["ways"]
    ours = json.loads(ROAD_OVERRIDES.read_text()).get("passages", {})
    n = 0
    for r in world["roads"]:
        if r["kind"] not in ("expressway", "primary", "secondary", "campus", "service") or r.get("bridge"):
            continue
        tags, own = osm.get(r["id"], {}), ours.get(r["id"])
        if own and own.get("skip"):
            continue
        if not own and not (tags.get("tunnel") == "building_passage" or (not tags.get("tunnel") and tags.get("covered"))):
            continue
        try:
            signed = float(tags.get("maxheight", ""))
        except ValueError:
            signed = 0
        if not (own or {}).get("built"):
            r["passage"] = (own or {}).get("clear") or (signed + 0.2 if signed else PASSAGE_CLEAR)
        r.pop("tunnel", None)
        n += 1
    missing = set(ours) - {r["id"] for r in world["roads"]}
    if missing:
        raise SystemExit(f"road_overrides passages: not in the world: {sorted(missing)}")
    print(f"[roads] {n} passages through or under buildings")


def apply_road_merges(world: dict) -> None:
    """road_overrides.json "nodeMerges" + ids.<way>.drop / .kind: imagery-checked clean-ups of OSM ways that map one
    structure twice (two near-parallel covered ways side by side, a junction split into two nodes ~1 m apart).
    Each nodeMerges entry moves every listed node ("from", exact base coords) to "at" on every way, so the ways
    meet at one shared node; ids.<way>.drop removes a way that duplicates another after the merge; ids.<way>.kind
    re-classes a way (a "covered" way whose roof imagery doesn't show becomes a plain "footway", width 2.6 m);
    ids.<way>.endAt [x, z] (a node of the way after the merges) drops the way's tail past that node;
    ids.<way>.centre [[x, z], ...] replaces a way OSM traced as a looped outline (a dogleg stair drawn as a U whose
    two legs are its side-by-side flights) by one centreline whose width covers both legs (or, with switchback, by
    the legs' own path); allowed only when every outline node a remaining way shares is one of the centre's two end
    nodes, so topology is unchanged.
    Runs after planting so the canopy's rng stream is unchanged."""
    if not ROAD_OVERRIDES.exists():
        return
    data = json.loads(ROAD_OVERRIDES.read_text())
    ids = data.get("ids", {})
    moves: dict[tuple, list] = {}
    for m in data.get("nodeMerges", []):
        for p in m["from"]:
            moves[(float(p[0]), float(p[1]))] = [float(m["at"][0]), float(m["at"][1])]
    moved = dropped = rekind = 0
    out = []
    for r in world["roads"]:
        src = ids.get(r["id"], {})
        if src.get("drop") is True:
            dropped += 1
            continue
        if any((p[0], p[1]) in moves for p in r["pts"]):
            pts = []
            for p in r["pts"]:
                q = moves.get((p[0], p[1]))
                moved += q is not None
                q = q or p
                if not pts or pts[-1] != q:
                    pts.append(q)
            if len(pts) < 2:
                raise SystemExit(f"road_overrides nodeMerges collapse {r['id']}")
            r["pts"] = pts
        end_at = src.get("endAt")
        if isinstance(end_at, list):
            k = next((i for i, p in enumerate(r["pts"]) if p == [float(end_at[0]), float(end_at[1])]), -1)
            if k < 1:
                raise SystemExit(f"road_overrides {r['id']}.endAt {end_at} is not one of its nodes")
            r["pts"] = r["pts"][: k + 1]
            moved += 1
        # ids.<way>.outdoor (steps): photos show the flight in the open beside a building whose OSM footprint takes
        # it in; the stair builder draws it anyway. ids.<way>.covered false: photos show no roof over OSM covered=yes.
        if src.get("outdoor") is True and r["kind"] == "steps":
            r["outdoor"] = True
            rekind += 1
        if src.get("covered") is False and r.get("covered"):
            r.pop("covered")
            rekind += 1
        if src.get("kind") == "footway" and r["kind"] == "covered":
            r["kind"], r["width"] = "footway", 2.6
            rekind += 1
        out.append(r)
    seen = moved + dropped + rekind
    if moves and moved < len(moves):
        print(f"[roads] WARNING nodeMerges: {moved} node moves for {len(moves)} listed nodes")
    world["roads"] = out
    for r in out:
        centre = ids.get(r["id"], {}).get("centre")
        if isinstance(centre, list) and len(centre) >= 2:
            # an outline node another way shares must survive as one of the centre's two end nodes
            ends = {(float(centre[0][0]), float(centre[0][1])), (float(centre[-1][0]), float(centre[-1][1]))}
            mine = {(p[0], p[1]) for p in r["pts"]} - ends
            shared = [o["id"] for o in out if o is not r
                      and any((p[0], p[1]) in mine for p in o["pts"])]
            if shared:
                raise SystemExit(f"road_overrides {r['id']}.centre: outline nodes shared with {shared}")
            r["pts"] = [[float(a), float(b)] for a, b in centre]
            if isinstance(ids[r["id"]].get("width"), (int, float)):
                r["width"] = float(ids[r["id"]]["width"])
            seen = rekind = rekind + 1
    if seen:
        print(f"[roads] merges: {moved} nodes moved, {dropped} duplicate ways dropped, {rekind} re-classed / re-drawn")
    # ids.<way>.switchback {legWidth, roof?}: a way OSM traces as the centreline of a switchback / dogleg whose legs
    # lie closer together than the way's default width (they drew as stacked, overlapping ribbons / treads). Each leg
    # is narrowed to legWidth (the leg centreline spacing from the OSM geometry, so neighbouring legs abut); the
    # stair builder then climbs it by arc length instead of by the DTM (legs side by side share one DTM height).
    # roof {pts, width} (covered ways / covered steps) draws one roof over all the legs instead of one per leg (on
    # steps: level bays clearing the highest tread across the roof's whole width, campus.ts).
    n_sb = 0
    for r in out:
        sb = ids.get(r["id"], {}).get("switchback")
        if not isinstance(sb, dict):
            continue
        lw = sb.get("legWidth")
        if not isinstance(lw, (int, float)) or not 0.8 <= lw <= 3.0:
            raise SystemExit(f"road_overrides {r['id']}.switchback.legWidth must be 0.8-3.0 m")
        r["width"] = float(lw)
        r["switchback"] = True
        roof = sb.get("roof")
        if roof is not None:
            roofed = r["kind"] == "covered" or (r["kind"] == "steps" and r.get("covered"))
            if not roofed or not isinstance(roof.get("pts"), list) or len(roof["pts"]) < 2:
                raise SystemExit(f"road_overrides {r['id']}.switchback.roof: covered ways / steps only, pts >= 2")
            r["roofPts"] = [[float(a), float(b)] for a, b in roof["pts"]]
            r["roofWidth"] = float(roof["width"])
        n_sb += 1
    if n_sb:
        print(f"[roads] {n_sb} switchback / dogleg ways narrowed to their leg width")


# Lane widths: LTA circular LTA/DBC/D45.002.001 (2 Jul 2018, CORENET "Revised road cross-section details of
# safeguarded roads"): kerb-side lane 3.5 m, inner lanes 3.2 m (was 3.7 / 3.5 m). The 0.5 m edge strips on each
# side of trunks (West Coast Highway) are a guess (low confidence).
KERB_LANE = 3.5
INNER_LANE = 3.2
EDGE_STRIPS = 1.0
# Expressways (OSM motorway / motorway_link: the AYE and its ramps) predate the 2018 circular and follow LTA Civil
# Design Criteria for Road and Rail Transit Systems E/GD/09/106/A1 (Feb 2010, ch. 10): table 10.15 gives 3.7 m for
# every expressway lane (kerb and other), cl. 10.5.2 at least 3.7 m per lane on a ramp or loop, and table 10.17 the
# paved shoulders: expressway (at grade or on structure) 2.75 m next to the slow lane (left) and 0.9 m next to the
# fast lane (right); ramp & loop 2.0 m / 0.6 m. Medium confidence: design criteria, not a survey of the AYE.
EXPRESSWAY_LANE = 3.7
SHOULDER = {"motorway": (2.75, 0.9), "motorway_link": (2.0, 0.6)}
EXPRESSWAY_HW = ("motorway", "motorway_link", "trunk", "trunk_link")
# Urban (non-expressway) carriageways, same circular, Annex A ch. 8 tables 8.4 / 8.5: the carriageway runs kerb to
# kerb (no edge strip / shoulder column; drains sit in the sidetable, SDRE14/3 KER1-13 show no channel), and the
# typology widths are 2 x 3.5 m edge lanes + 3.2 m inner lanes per carriageway (one-way 2 lanes 7.0 m, divided
# 4 / 6 / 8 lanes 7.0 / 10.2 / 13.4 m per side, undivided 4-lane industrial 13.4 m), except undivided 2-lane
# two-way roads, which keep the old 3.7 m lanes (7.4 m local access; "not applicable to undivided 2-ways roads").
# Single-lane roads: the 1-lane service road carriageway, 6.1 m (table 8.4 S/N A). Confidence medium (typology
# widths, not surveyed per road).
URBAN_TWO_LANE_TWO_WAY = 7.4
URBAN_ONE_LANE = 6.1
# Single-lane one-way carriageways that are not links keep the 3.5 m lane + 1 m guessed strips (4.5 m, low
# confidence): 6.1 m is a service road with room to pass, and no source gives most of these roads' widths.
# Kent Ridge Crescent is the exception: OSM tags width=6 on three of its lanes=1 one-way ways (w399017462,
# w738258069, w743352287), and Esri World Imagery z19 (~0.3 m/px) spot checks of the visible stretches (by the
# CLB / Ventus, (-411, -61), (-454, 19), (-335, -161)) read 5-7 m between the kerbs / edge lines, so its single-
# lane one-way ways take the LTA 1-lane carriageway, 6.1 m (medium-low confidence: canopy hides most of the road).
# 2026-12-18, same z19 imagery with perpendicular 1 m-ruler crops (OSM-to-imagery offset ~1-3 m, read kerb to kerb):
# Ayer Rajah Crescent ~6-6.5 m at (1258, -72), a zebra ~9 m long at (1207, 102); College Avenue East ~6.5 m at
# (-236, -913); College Link ~6.5 m at (-184, -786); Portsdown Road ~6-7 m at (1204, -496) / (1239, -483); Create
# Way ~5.5-6 m at (-317, -769) / (-374, -802); Lower Kent Ridge Road ~5-6 m at (608, -63) plus OSM width=6 on its
# w664251194. All read wider than 4.5 m, none much under 6 m, so they take 6.1 m too (medium-low confidence: one or
# two clear spots per road). Rochester Park, Dover Close East, Sandwich Road, Ghim Moh Link and the short Heng Mui
# Keng Terrace / Kent Ridge Drive pieces are under canopy or unreadable. Science Park Road and Pasir Panjang Road
# lanes=1 ways read as multi-lane carriageways: their lane counts are corrected in road_overrides.json ("lanes").
# Science Park Drive w482090269 / w539778153 and Vista Exchange Green w581579794 (the last secondary / tertiary
# lanes=1 one-way ways) were checked the same way and stay 1 lane (road_overrides.json records the reading).
# 2026-12-30, KartaView 2023-03-09 panoramas read with scripts/kartaview.py ruler (camera ~2.2 m +- 0.2, so +-10%):
# Sandwich Road w241588661 (332 m) reads 4.4-4.7 m kerb to kerb, 4.0-4.2 m between the outer edges of its double
# yellow lines, at 1872615241, 1872615529, 1872615657, 1872616281 (straight stretches; it flares at both junctions),
# so the 4.5 m fallback is kept there as a reading, not a guess (low-medium confidence). The other named lanes=1
# one-way pieces photographed that day are junction or porch arms inside wider paving (Folkestone Road w241588946,
# the fork at (-3, -1190): >= 6 m of asphalt in 1872617417 / 1872617353; Kent Ridge Drive w142084664: ~5 m between
# the white edge line and the junction hatching in 1872821785; Heng Mui Keng Terrace w540527321-4: the paved drop-off
# loop round w121886001, 1872818329 / 1872818441), so no single carriageway width applies; they keep 4.5 m.
ONE_LANE_ONEWAY_BY_NAME = {name: URBAN_ONE_LANE for name in (
    "Kent Ridge Crescent", "Ayer Rajah Crescent", "College Avenue East", "College Link", "Portsdown Road",
    "Create Way", "Lower Kent Ridge Road")}
# OSM width tags under 4 m on a laned carriageway are read as a lane width, not kerb to kerb: KRC w738258071
# (width=3) measures >= 8 m kerb to kerb on the z19 imagery at (-335, -161); its 3 m siblings w479363928,
# w652155962, w652155966 sit under canopy (low confidence). Those ways fall back to the lanes typology.
MIN_TAGGED_CARRIAGEWAY = 4.0


def tagged_width(tags: dict) -> float | None:
    w = tags.get("width")
    if not isinstance(w, (int, float)):
        return None
    if tags.get("lanes") and w < MIN_TAGGED_CARRIAGEWAY:
        return None
    return round(float(w), 1)


def osm_road_width(tags: dict, name: str | None = None) -> float | None:
    if tagged_width(tags):
        return tagged_width(tags)
    hw = tags.get("highway", "")
    lanes = tags.get("lanes")
    if not lanes:
        if hw.endswith("_link"):
            lanes = 1  # untagged slip roads: one lane (all lanes-tagged loops here are 1-2)
        else:
            return None
    two_way = tags.get("oneway") not in ("yes", "-1")
    if hw not in EXPRESSWAY_HW:
        if lanes == 1:
            if hw.endswith("_link") or two_way:
                return URBAN_ONE_LANE
            return ONE_LANE_ONEWAY_BY_NAME.get(name or "", KERB_LANE + EDGE_STRIPS)
        if two_way and lanes == 2:
            return URBAN_TWO_LANE_TWO_WAY
        return round(2 * KERB_LANE + INNER_LANE * (lanes - 2), 1)
    if hw in SHOULDER:
        return round(EXPRESSWAY_LANE * lanes + sum(SHOULDER[hw]), 2)
    w = KERB_LANE + INNER_LANE * (lanes - 1)
    if two_way and lanes >= 2:
        w = 2 * KERB_LANE + INNER_LANE * (lanes - 2)  # two-way: a kerb lane on each side
    w += EDGE_STRIPS
    if lanes == 1 and (hw.endswith("_link") or two_way):
        w = max(w, 5.5)  # single-lane loops / two-way lanes leave room to pass (low confidence)
    return round(w, 1)


# World road kinds sized from OSM lanes (build_world.py ROAD_WIDTH flat widths are the fallback for ways
# without lanes / width tags): expressway 20, primary 13, secondary 10.5, campus 8 m.
LANED_KINDS = ("expressway", "primary", "secondary", "campus")


def apply_osm_roads(world: dict) -> None:
    """scripts/data/osm_roads.json (scripts/fetch_osm_roads.py): size driveable ways (motorway / trunk / primary /
    secondary / tertiary / residential and their links) from OSM lanes / width instead of the flat kind widths
    (build_world.py ROAD_WIDTH). "lanes" (+ "twoWay") lets the road shader paint each way's own lane layout;
    two-way ways with an uneven split take it from lanes:forward / lanes:backward ("lanesLeft")."""
    if not OSM_ROADS.exists():
        return
    ways = json.loads(OSM_ROADS.read_text()).get("ways", {})
    # road_overrides.json ids.<way>.lanes: an imagery-read lane count where the OSM lanes tag is contradicted
    # (each entry carries its source / confidence)
    lane_fix = {k: v["lanes"] for k, v in (json.loads(ROAD_OVERRIDES.read_text()).get("ids", {})
                if ROAD_OVERRIDES.exists() else {}).items() if isinstance(v.get("lanes"), int) and 1 <= v["lanes"] <= 6}
    hit = {k: 0 for k in LANED_KINDS}
    fixed = split = 0
    for r in world["roads"]:
        tags = ways.get(r["id"])
        if r["kind"] not in LANED_KINDS or not tags:
            continue
        if r["id"] in lane_fix:
            tags = {**tags, "lanes": lane_fix[r["id"]]}
            fixed += 1
        w = osm_road_width(tags, r.get("name"))
        if not w:
            continue
        r["width"] = w
        lanes = tags.get("lanes")
        if lanes and not tagged_width(tags):
            if tags.get("oneway") in ("yes", "-1"):
                r["lanes"] = lanes
                if tags.get("highway") in SHOULDER:
                    # lane width and the left (slow-lane) shoulder for the shader; the right one is what is left
                    r["laneWidth"] = EXPRESSWAY_LANE
                    r["shoulderLeft"] = SHOULDER[tags["highway"]][0]
            else:
                # two-way: OSM lanes:forward / lanes:backward say which side has the extra lane(s). Forward
                # lanes run on the left of the way's node order (Singapore drives on the left), i.e. the
                # ribbon's u = 0 side ("lanesLeft"). Odd totals without a forward / backward split keep the
                # generic centre-line paint.
                fwd, bwd = tags.get("lanesFwd"), tags.get("lanesBwd")
                if fwd and bwd and fwd + bwd == lanes and lanes > 1:
                    r["lanes"] = lanes
                    r["twoWay"] = True
                    if fwd != bwd:
                        r["lanesLeft"] = fwd
                        split += 1
                elif lanes % 2 == 0 or lanes == 1:
                    r["lanes"] = lanes
                    r["twoWay"] = True
        hit[r["kind"]] += 1
    print("[roads] sized from OSM lanes: " + ", ".join(f"{v} {k}" for k, v in hit.items())
          + f" ({fixed} lane counts from road_overrides.json, {split} two-way ways with an uneven lane split)")
    # road_overrides.json ids.<way>.centreLine: [[from_m, to_m, "F"], ...] runs (metres along the way's node order)
    # where z19 imagery shows a continuous LTA type F centre line instead of the broken type E. Only ways whose
    # centre line the shader draws (two-way laned, or un-laned) take it.
    runs = {k: v["centreLine"] for k, v in (json.loads(ROAD_OVERRIDES.read_text()).get("ids", {})
            if ROAD_OVERRIDES.exists() else {}).items() if isinstance(v.get("centreLine"), list)}
    n_cl = 0
    for r in world["roads"]:
        cl = runs.get(r["id"])
        if not cl or r["kind"] not in LANED_KINDS or (r.get("lanes") and not r.get("twoWay")):
            continue
        r["centreLineRuns"] = [[float(a), float(b)] for a, b, kind in cl if kind == "F" and b > a]
        n_cl += 1
    print(f"[roads] {n_cl} ways with continuous (type F) centre-line runs from road_overrides.json")


def apply_service_lanes(world: dict) -> None:
    """road_overrides.json "serviceLanes": OSM service ways (lanes=2) that street photos show with a painted centre
    line. apply_osm_roads leaves service ways un-laned (most campus service lanes=2 ways are unpainted car-park and
    yard lanes); each listed way gets lanes 2 / twoWay so markings.ts paints its centre line, continuous ("F", one
    run over the whole way) or broken ("E"). Widths are left alone (no kerb-to-kerb reading yet)."""
    rules = json.loads(ROAD_OVERRIDES.read_text()).get("serviceLanes", {}).get("marked", []) if ROAD_OVERRIDES.exists() else []
    centre = {w: rule["centre"] for rule in rules for w in rule["ways"]}
    n = 0
    for r in world["roads"]:
        kind = centre.get(r["id"])
        if not kind or r["kind"] != "service":
            continue
        r["lanes"], r["twoWay"] = 2, True
        if kind == "F":
            length = sum(math.dist(a, b) for a, b in zip(r["pts"], r["pts"][1:]))
            r["centreLineRuns"] = [[0.0, round(length + 1, 1)]]
        n += 1
    missing = set(centre) - {r["id"] for r in world["roads"] if r["kind"] == "service"}
    if missing:
        raise SystemExit(f"road_overrides serviceLanes: not service ways in the world: {sorted(missing)}")
    print(f"[roads] {n} service ways with a photographed centre line (road_overrides.json serviceLanes)")


def apply_link_fillets(world: dict) -> None:
    """Slip lanes' curved kerbs (kerb_returns.json linkFillet): OSM *_link ways are coarse polylines (5-8 nodes,
    6-15 m apart, 10-23 deg turns per node at the slip-lane corners), so their ribbons show faceted kerbs. Each
    interior vertex turning more than minTurnDeg is replaced by a circular arc tangent to its two OSM segments,
    tangent length = half the shorter neighbouring segment (so neighbouring arcs meet at the segment midpoints with
    a common tangent: a G1 curve that stays on the OSM segments there) and at most maxTangent m; the first / last
    segment keeps endStraight m straight at the junction node so arm directions, kerb returns and island noses are
    unchanged. Vertices shared with another way (junctions, merges), bridges, tunnels and landmark ways keep their
    OSM shape. No radius is imposed: it follows from the OSM node geometry (RT-COP V1.2 Figs 8.19-8.22 label
    R 15-30 m slip lanes; the resulting outer-edge radii are printed for comparison)."""
    kr = json.loads(KERB_RETURNS.read_text()).get("linkFillet")
    if not kr or not OSM_ROADS.exists():
        return
    min_turn = math.radians(float(kr["minTurnDeg"]))
    t_max, end_straight, step = float(kr["maxTangent"]), float(kr["endStraight"]), math.radians(float(kr["arcStepDeg"]))
    tags = json.loads(OSM_ROADS.read_text()).get("ways", {})
    use: dict[tuple, int] = {}
    for r in world["roads"]:
        for p in r["pts"]:
            k = (p[0], p[1])
            use[k] = use.get(k, 0) + 1
    n_ways = n_vtx = 0
    radii: list[tuple[float, str]] = []
    for r in world["roads"]:
        if not str(tags.get(r["id"], {}).get("highway", "")).endswith("_link"):
            continue
        if r.get("bridge") or r.get("tunnel") or r.get("landmark") or len(r["pts"]) < 3:
            continue
        pts = r["pts"]
        seg = [math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)]
        out = [list(pts[0])]
        hit = False
        for i in range(1, len(pts) - 1):
            p0, p1, p2 = pts[i - 1], pts[i], pts[i + 1]
            ux, uz = (p1[0] - p0[0]) / (seg[i - 1] or 1), (p1[1] - p0[1]) / (seg[i - 1] or 1)
            vx, vz = (p2[0] - p1[0]) / (seg[i] or 1), (p2[1] - p1[1]) / (seg[i] or 1)
            turn = math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)
            if abs(turn) < min_turn or use.get((p1[0], p1[1]), 0) > 1:
                out.append(list(p1))
                continue
            la = seg[i - 1] - end_straight if i - 1 == 0 else seg[i - 1] * 0.5
            lb = seg[i] - end_straight if i + 1 == len(pts) - 1 else seg[i] * 0.5
            t = min(la, lb, seg[i - 1] * 0.5 if i - 1 > 0 else la, seg[i] * 0.5 if i + 1 < len(pts) - 1 else lb, t_max)
            if t < 0.5:
                out.append(list(p1))
                continue
            rad = t / math.tan(abs(turn) / 2)
            ax, az = p1[0] - ux * t, p1[1] - uz * t  # tangent point on the incoming segment
            sgn = 1.0 if turn > 0 else -1.0
            ox, oz = ax - uz * rad * sgn, az + ux * rad * sgn  # arc centre (left normal for a positive turn)
            a0 = math.atan2(az - oz, ax - ox)
            n = max(2, int(math.ceil(abs(turn) / step)))
            for k in range(n + 1):
                a = a0 + turn * k / n
                q = [round(ox + math.cos(a) * rad, 2), round(oz + math.sin(a) * rad, 2)]
                if k == 0 and math.hypot(q[0] - out[-1][0], q[1] - out[-1][1]) < 0.05:
                    continue  # the previous arc already ends at this segment midpoint (it differs by rounding only)
                out.append(q)
            radii.append((rad + max(r["width"], 3.6) * 0.5, r["id"]))
            hit = True
            n_vtx += 1
        out.append(list(pts[-1]))
        if hit:
            r.setdefault("_osmPts", pts)  # planting keeps the OSM polyline (main(): rng stream unchanged); dropped before writing
            r["pts"] = out
            n_ways += 1
    rs = sorted(x for x, _ in radii)
    if rs:
        print(f"[roads] {n_vtx} faceted *_link vertices on {n_ways} ways filleted into tangent arcs (outer-edge kerb "
              f"radius median {rs[len(rs) // 2]:.0f} m, range {rs[0]:.0f}-{rs[-1]:.0f} m)")


YELLOW_INSET = 0.575  # m from the kerb face to the middle of the LTA type I pair (lines at 0.45 / 0.70 m)
YELLOW_GAP_MAX = 30.0  # m: cap for very shallow merges
REACH_TOL = 0.3  # m: a kerb-return arm counts as straight while its centreline stays this close to its heading ray
REACH_MIN_R = 1.0  # m: smallest return kept where a bending / short arm limits the radius (else the corner stays square)



def kerb_radius_lookup(kr: dict):
    """Per-corner turning kerb radius overrides (kerb_returns.json overrides[]: {corner: [x, z] of the square kerb
    corner, radius, ...}). Returns f(cx, cz, default) -> radius of the nearest override within overrideMatch m of
    the square corner (where the two kerb faces meet), else default."""
    ovs = [(float(o["corner"][0]), float(o["corner"][1]), float(o["radius"])) for o in kr.get("overrides", [])]
    tol = float(kr.get("overrideMatch", 2.5))
    used: set = set()

    def f(cx: float, cz: float, default: float) -> float:
        best, bd = None, tol
        for k, (ox, oz, rr) in enumerate(ovs):
            dd = math.hypot(cx - ox, cz - oz)
            if dd <= bd:
                best, bd = k, dd
        if best is None:
            return default
        used.add(best)
        return ovs[best][2]

    f.used = used  # type: ignore[attr-defined]
    f.n = len(ovs)  # type: ignore[attr-defined]
    return f

def apply_yellow_line_survey(world: dict) -> None:
    """road_overrides.json "yellowLines": street-level photo checks of which campus-class ways carry the double
    yellow kerb lines. Campus-class ways (OSM highway=residential) get them by default; a "none" entry lists road
    names and / or way ids whose photos show no yellow lines (most show a white edge line instead), and its
    "except" way ids keep them where a photo of that way does show them. Sets roads[].yellowLines = False, read by
    bake/streets/markings.ts and bridges.ts. yellowGaps are still written for these ways: they double as the junction
    mouths apply_gutter_gratings keeps clear."""
    if not ROAD_OVERRIDES.exists():
        return
    rules = json.loads(ROAD_OVERRIDES.read_text()).get("yellowLines", {}).get("none", [])
    names = {n for e in rules for n in e.get("names", [])}
    ids = {i for e in rules for i in e.get("ways", [])}
    keep = {i for e in rules for i in e.get("except", [])}
    off = 0
    for r in world["roads"]:
        if r["kind"] != "campus" or r["id"] in keep:
            continue
        if r.get("name") in names or r["id"] in ids:
            r["yellowLines"] = False
            off += 1
    print(f"[roads] double yellow lines dropped on {off} campus ways ({len(names)} roads, {len(ids)} ways by id; "
          f"{len(keep)} kept by photo)")


def apply_yellow_line_gaps(world: dict) -> None:
    """Break the double yellow kerb lines of campus-class ways at junction mouths.

    LTA SDRE14/8/RMS3 sets type I lines 400 mm off the kerb line, so they follow the kerb and turn into a side road
    with it; nothing is painted across a mouth. For each junction node (>= 3 driveable arms, shared OSM node) and
    each campus arm side, the line stops where its inset (YELLOW_INSET) meets the neighbouring arm's inset line on
    that side (its kerb face if that arm is not campus-class, as only campus ways carry yellow lines). Where the
    corner gets a turning kerb radius (kerb_returns.json: imagery-measured, low confidence) the line instead runs to
    the return's tangent point and follows the arc (drawn by src/engine/terrain.ts from world.kerbReturns =
    flat [Ox, Oz, R, nAx, nAz, nBx, nBz, clsA, clsB] per corner: arc centre, radius, unit vectors from the centre to
    the two tangent points, road class of each arm). Arms of the same way / same named road (a bend or a carriageway split)
    don't break each other, nor do neighbours >= 150 deg apart (straight through). Driveways and parking aisles
    break the lines too (low confidence: whether the real lines run across dropped-kerb driveway crossings is
    unchecked; z19 imagery doesn't resolve 100 mm lines). Writes roads[].yellowGaps = [[side, from_m, to_m]]
    (side 0 = left of the node order (u = 0), 1 = right), read by src/engine/terrain.ts."""
    kinds = {"expressway", "primary", "secondary", "campus", "service"}
    roads = [r for r in world["roads"] if r["kind"] in kinds and not r.get("tunnel") and len(r["pts"]) >= 2]
    kr = json.loads(KERB_RETURNS.read_text())
    k_rad, k_drive = float(kr["radius"]), float(kr["drivewayRadius"])
    k_min = math.radians(float(kr["minAngleDeg"]))
    k_tmax = float(kr["maxTangent"])
    k_pub = float(kr["publicAccessRadius"])
    k_over = kerb_radius_lookup(kr)
    osm_tags = json.loads(OSM_ROADS.read_text()).get("ways", {}) if OSM_ROADS.exists() else {}
    drive_ids = {r["id"] for r in roads
                 if r["kind"] == "service" and osm_tags.get(r["id"], {}).get("service") in set(kr["drivewayServices"])}
    cls_code = {"service": 0, "campus": 1, "secondary": 2, "primary": 2, "expressway": 3}
    returns: list[float] = []
    seen: set = set()
    n_ret = n_short = n_square = 0
    cum: dict[str, list[float]] = {}
    at: dict[tuple, list] = {}
    for r in roads:
        pts = r["pts"]
        d = [0.0]
        for i in range(1, len(pts)):
            d.append(d[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
        cum[r["id"]] = d
        for i, p in enumerate(pts):
            at.setdefault((p[0], p[1]), []).append((r, i))

    def arm_dir(pts, i, step):
        # direction leaving node i along the way (step +1 / -1), from the first vertex >= 3 m away (or the last)
        x0, z0 = pts[i]
        j = i + step
        while 0 <= j + step < len(pts) and math.hypot(pts[j][0] - x0, pts[j][1] - z0) < 3.0:
            j += step
        dx, dz = pts[j][0] - x0, pts[j][1] - z0
        n = math.hypot(dx, dz) or 1.0
        return dx / n, dz / n

    def straight_reach(arm, limit):
        """How far (m, from the node, along the arm's heading) the arm's centreline stays straight: within
        REACH_TOL m of the ray node + t * (dx, dz). Past the way's end node it follows whichever drivable way there
        continues closest to the ray (OSM splits ways at junctions and tag changes); it stops at a dead end or where
        the line bends off the ray. Corners whose tangent point would fall beyond this get a smaller radius (a kerb
        return is tangent to straight kerbs only; past a bend or the asphalt's end the arc would overhang the verge)."""
        x0, z0 = arm["r"]["pts"][arm["i"]]
        dx, dz = arm["dx"], arm["dz"]
        r, i, step = arm["r"], arm["i"], arm["step"]
        px_, pz_ = x0, z0
        visited = {id(r)}
        reach = 0.0

        def offset(q):
            return abs((q[0] - x0) * -dz + (q[1] - z0) * dx)

        while reach < limit:
            j = i + step
            if not (0 <= j < len(r["pts"])):
                best = None
                for rr, ii in at.get((px_, pz_), ()):
                    if id(rr) in visited:
                        continue
                    for st in (1, -1):
                        if 0 <= ii + st < len(rr["pts"]):
                            q = rr["pts"][ii + st]
                            if (q[0] - x0) * dx + (q[1] - z0) * dz > reach + 0.01 and (best is None or offset(q) < best[0]):
                                best = (offset(q), rr, ii, st)
                if best is None:
                    return reach  # dead end
                _, r, i, step = best
                visited.add(id(r))
                continue
            q = r["pts"][j]
            along = (q[0] - x0) * dx + (q[1] - z0) * dz
            off = offset(q)
            if off > REACH_TOL or along <= reach - 0.01:
                # bends off the ray between the last vertex and this one: interpolate where the offset hits REACH_TOL
                pa = (px_ - x0) * dx + (pz_ - z0) * dz
                po = offset((px_, pz_))
                if off > po and along > pa:
                    return pa + (along - pa) * (REACH_TOL - po) / (off - po)
                return reach
            reach, px_, pz_, i = along, q[0], q[1], j
        return reach

    def add_return(x, z, a, b, side, delta, det, nax, naz, nbx, nbz, rad):
        """Circular return of radius rad tangent to the kerb faces of arms a and b (corner on a's `side`).
        Returns the distance along a from the node to the tangent point, or None if the corner stays square.
        Where an arm bends or ends before the tangent point (straight_reach), the radius shrinks so the tangent point
        stays on its straight kerb, down to REACH_MIN_R m; below that the corner stays square."""
        nonlocal n_ret, n_short, n_square
        ra, rb = a["r"], b["r"]
        ka, kb = a["h"], b["h"]
        rkx, rkz = nbx * kb - nax * ka, nbz * kb - naz * ka
        tc = (rkx * -b["dz"] + b["dx"] * rkz) / det  # along a: where the two kerb faces meet (square corner)
        cx, cz = x + nax * ka + a["dx"] * tc, z + naz * ka + a["dz"] * tc
        rad = k_over(cx, cz, rad)  # measured corner (kerb_returns.json overrides)
        tl = rad / math.tan(delta / 2) if delta > 1e-3 else 1e9
        if not (delta >= k_min and tl <= k_tmax and not ra.get("bridge") and not rb.get("bridge")
                and not ra.get("landmark") and not rb.get("landmark")):
            return None
        tcb = (cx - x) * b["dx"] + (cz - z) * b["dz"]  # along b to the square corner
        room = min(straight_reach(a, tc + tl + 1) - tc, straight_reach(b, tcb + tl + 1) - tcb)
        if room < tl:
            key0 = (x, z, frozenset([(ra["id"], a["i"], a["step"]), (rb["id"], b["i"], b["step"])]))
            fresh = key0 not in seen
            rad = room * math.tan(delta / 2) if room > 0 else 0.0
            if rad < REACH_MIN_R:
                n_square += fresh
                seen.add(key0)
                return None
            rad = round(rad, 2)
            tl = rad / math.tan(delta / 2)
            n_short += fresh
        key = (x, z, frozenset([(ra["id"], a["i"], a["step"]), (rb["id"], b["i"], b["step"])]))
        if key not in seen:
            seen.add(key)
            bx_, bz_ = a["dx"] + b["dx"], a["dz"] + b["dz"]
            bl = math.hypot(bx_, bz_) or 1.0
            oc = rad / math.sin(delta / 2)
            ox, oz = cx + bx_ / bl * oc, cz + bz_ / bl * oc
            t1x, t1z = cx + a["dx"] * tl, cz + a["dz"] * tl
            t2x, t2z = cx + b["dx"] * tl, cz + b["dz"] * tl
            returns.extend([round(ox, 3), round(oz, 3), rad,
                            round((t1x - ox) / rad, 4), round((t1z - oz) / rad, 4),
                            round((t2x - ox) / rad, 4), round((t2z - oz) / rad, 4),
                            cls_code[ra["kind"]], cls_code[rb["kind"]]])
            n_ret += 1
        return tc + tl

    n_pub = 0
    pub_kinds = {"primary", "secondary"}
    pub_links = {"primary_link", "secondary_link", "tertiary_link", "trunk_link", "motorway_link"}

    def public_returns(x, z, arms):
        """Accesses onto public roads (kerb_returns.json publicAccessRadius, LTA RT-COP Table 4.1): a service way
        (driveway, car-park access, bus terminal road) meeting a single named public through road gets a return on
        both kerb corners. Junctions of two public roads, slip roads / links and expressway ramps stay square (their
        radii, islands and tapers are unmeasured); on a one-way carriageway half a corner gets a return only on the
        half's outer kerb (outer_kerb: left of travel), never on its median face, so an access road that runs on
        across the half towards a median opening keeps its outer corners only."""
        nonlocal n_pub
        pub = [a for a in arms if a["r"]["kind"] in pub_kinds]
        acc = [a for a in arms if a["r"]["kind"] == "service"]
        if not pub or not acc or any(a["r"]["kind"] == "expressway" for a in arms):
            return
        if any(osm_tags.get(a["r"]["id"], {}).get("highway") in pub_links for a in arms):
            return
        names = {a["r"].get("name") for a in pub}
        if len(names) != 1 or None in names or len(pub) != 2:
            return
        if any(a["r"].get("name") in names for a in acc):
            return
        for a in pub:
            for side in (1, -1):
                b = arms[(arms.index(a) + side) % len(arms)]
                if b["r"]["kind"] != "service" or b["r"].get("tunnel") or not outer_kerb(a, side):
                    continue
                delta = (b["ang"] - a["ang"]) * side % (2 * math.pi)
                if delta >= math.radians(150):
                    continue
                nax, naz = -a["dz"] * side, a["dx"] * side
                nbx, nbz = b["dz"] * side, -b["dx"] * side
                det = -a["dx"] * b["dz"] + a["dz"] * b["dx"]
                if abs(det) < 1e-3:
                    continue
                if add_return(x, z, a, b, side, delta, det, nax, naz, nbx, nbz, k_pub) is not None:
                    n_pub += 1

    n_pj = 0
    k_pj = float(kr["publicJunctionRadius"])
    k_pj_slip = float(kr["publicJunctionSlipSearch"])
    k_nose = kr["publicJunctionIslandNose"]  # LTA SDRE14/9/TMM2 nosing: {R, X, Y} in m
    k_nR, k_nX, k_nY = float(k_nose["R"]), float(k_nose["X"]), float(k_nose["Y"])
    n_nose = 0
    tapers: list[float] = []
    link_pts = [(p[0], p[1]) for r in roads if osm_tags.get(r["id"], {}).get("highway") in pub_links for p in r["pts"]]
    # slip roads the world bounds clip away (kerb_returns.json offWorldSlips: OSM node positions, world metres) still
    # make their corner a channelising island
    link_pts += [(float(p[0]), float(p[1])) for s_ in kr.get("offWorldSlips", []) for p in s_["pts"]]

    def outer_kerb(arm, s):
        """True if arm's kerb face on side s (+1 right of the arm leaving the node) is an outer kerb, not the
        median face of a one-way carriageway half. Singapore drives on the left, so a one-way half's median is on
        the right of travel and its outer kerb on the left; two-way roads have outer kerbs both sides."""
        ow = osm_tags.get(arm["r"]["id"], {}).get("oneway")
        if ow not in ("yes", "-1"):
            return True
        outbound = (arm["step"] > 0) == (ow == "yes")
        return s == (-1 if outbound else 1)

    def island_nose(x, z, a, b, det, nax, naz, nbx, nbz):
        """Slip-lane channelising island apex per LTA SDRE14/9/TMM2 'Nosing at channelising island' (two-way
        traffic / diverging: R 600, X 600, Y 3600 mm): the island kerb is set back X from both carriageway edge
        lines at the nose and tapers back onto each edge line Y from the nose; the nose is a circle of radius R
        tangent to the two tapered faces. The square corner C (where the two main carriageway kerbs meet) stands in
        for the nose position. Each tapered face is the line from P = C + d * Y (on the kerb, d along the arm away
        from the node) to C + n_in * X (n_in into the island). Written as an ordinary kerb return on the tapered
        faces (world.kerbReturns) plus the two taper ends (world.kerbReturnTapers = flat [returnIndex, slope, PAx,
        PAz, PBx, PBz]; slope = set-back per metre of face) so terrain.ts also fills the thin asphalt wedges between each taper and the old kerb line."""
        ka, kb = a["h"], b["h"]
        rkx, rkz = nbx * kb - nax * ka, nbz * kb - naz * ka
        tc = (rkx * -b["dz"] + b["dx"] * rkz) / det
        cx, cz = x + nax * ka + a["dx"] * tc, z + naz * ka + a["dz"] * tc
        if a["r"].get("bridge") or b["r"].get("bridge") or a["r"].get("landmark") or b["r"].get("landmark"):
            return False
        faces = []
        for arm, (nx, nz) in ((a, (nax, naz)), (b, (nbx, nbz))):
            px_, pz_ = cx + arm["dx"] * k_nY, cz + arm["dz"] * k_nY  # taper end on the kerb line
            qx_, qz_ = cx + nx * k_nX, cz + nz * k_nX  # set back X into the island at the nose (n: road -> kerb)
            fx, fz = px_ - qx_, pz_ - qz_
            fl = math.hypot(fx, fz)
            fx, fz = fx / fl, fz / fl
            # unit normal of the tapered face pointing back into the road (against n)
            mx, mz = -fz, fx
            if mx * nx + mz * nz > 0:
                mx, mz = -mx, -mz
            faces.append((qx_, qz_, fx, fz, mx, mz, px_, pz_))
        (qax, qaz, fax, faz, max_, maz, pax, paz), (qbx, qbz, fbx, fbz, mbx, mbz, pbx, pbz) = faces
        # apex C' of the two tapered faces: qa + s * fa = qb + t * fb
        dd = fax * -fbz + faz * fbx
        if abs(dd) < 1e-3:
            return False
        s_ = ((qbx - qax) * -fbz + (qbz - qaz) * fbx) / dd
        apx, apz = qax + fax * s_, qaz + faz * s_
        cosd = max(-1.0, min(1.0, fax * fbx + faz * fbz))
        delta = math.acos(cosd)  # angle between the faces at the apex (both point away from it)
        if delta < k_min:
            return False
        rad = k_nR
        tl = rad / math.tan(delta / 2)
        if tl > min(k_nY, k_tmax):
            return False
        key = ("nose", round(cx, 2), round(cz, 2))
        if key in seen:
            return False
        seen.add(key)
        bx_, bz_ = fax + fbx, faz + fbz
        bl = math.hypot(bx_, bz_) or 1.0
        oc = rad / math.sin(delta / 2)
        ox, oz = apx + bx_ / bl * oc, apz + bz_ / bl * oc
        idx = len(returns) // 9
        returns.extend([round(ox, 3), round(oz, 3), rad,
                        round(max_, 4), round(maz, 4), round(mbx, 4), round(mbz, 4),
                        cls_code[a["r"]["kind"]], cls_code[b["r"]["kind"]]])
        # slope of the set-back: kerb-to-face distance per metre of face, towards the nose
        slope = k_nX / max(math.hypot(pax - apx, paz - apz), 0.1)
        tapers.extend([idx, round(slope, 4), round(pax, 3), round(paz, 3), round(pbx, 3), round(pbz, 3)])
        return True

    def public_junction_returns(x, z, arms):
        """Junctions of two named public roads (primary / secondary incl. tertiary; kerb_returns.json
        publicJunctionRadius, low confidence). Only corners where both kerb faces are outer kerbs get a return
        (dual-carriageway crosses split into 4 nodes, so this keeps returns off the medians and leaves each cross
        with its outer corners only); corners with a slip road (*_link way) inside the corner's sector within
        publicJunctionSlipSearch m are the slip lane's triangular island: its apex (the square corner of the two main
        carriageways) gets the LTA SDRE14/9/TMM2 nosing instead (island_nose, kerb_returns.json publicJunctionIslandNose)."""
        nonlocal n_pj, n_nose
        if not all(a["r"]["kind"] in pub_kinds for a in arms):
            return
        if any(osm_tags.get(a["r"]["id"], {}).get("highway") in pub_links for a in arms):
            return
        names = {a["r"].get("name") for a in arms}
        if len(names) < 2 or None in names:
            return
        for k, a in enumerate(arms):
            b = arms[(k + 1) % len(arms)]
            if a["r"].get("name") == b["r"].get("name") or a["r"].get("tunnel") or b["r"].get("tunnel"):
                continue
            delta = (b["ang"] - a["ang"]) % (2 * math.pi)
            if delta >= math.radians(150) or not (outer_kerb(a, 1) and outer_kerb(b, -1)):
                continue
            slip = False
            for px_, pz_ in link_pts:
                dd = math.hypot(px_ - x, pz_ - z)
                if 3.0 < dd < k_pj_slip and 0 < (math.atan2(pz_ - z, px_ - x) - a["ang"]) % (2 * math.pi) < delta:
                    slip = True
                    break
            nax, naz = -a["dz"], a["dx"]
            nbx, nbz = b["dz"], -b["dx"]
            det = -a["dx"] * b["dz"] + a["dz"] * b["dx"]
            if abs(det) < 1e-3:
                continue
            if slip:
                if island_nose(x, z, a, b, det, nax, naz, nbx, nbz):
                    n_nose += 1
            elif add_return(x, z, a, b, 1, delta, det, nax, naz, nbx, nbz, k_pj) is not None:
                n_pj += 1

    gaps: dict[str, list] = {}
    n_nodes = 0
    for (x, z), hits in at.items():
        arms = []
        for r, i in hits:
            for step in (1, -1):
                if 0 <= i + step < len(r["pts"]):
                    dx, dz = arm_dir(r["pts"], i, step)
                    arms.append({"r": r, "i": i, "step": step, "dx": dx, "dz": dz,
                                 "ang": math.atan2(dz, dx), "h": max(r["width"], 3.6) * 0.5})
        if len(arms) < 3:
            continue
        arms.sort(key=lambda a: a["ang"])
        public_returns(x, z, arms)
        public_junction_returns(x, z, arms)
        if not any(a["r"]["kind"] == "campus" for a in arms):
            continue
        hit_any = False
        for k, a in enumerate(arms):
            if a["r"]["kind"] != "campus":
                continue
            for side in (1, -1):  # +1: the arm's right (next larger angle; x east, z south), -1: its left
                b = arms[(k + side) % len(arms)]
                if b is a:
                    continue
                delta = (b["ang"] - a["ang"]) * side % (2 * math.pi)
                if delta >= math.radians(150):
                    continue
                ra, rb = a["r"], b["r"]
                if ra is rb or (ra.get("name") and ra.get("name") == rb.get("name") and ra["kind"] == rb["kind"]):
                    continue
                ha = a["h"] - YELLOW_INSET
                hb = b["h"] - (YELLOW_INSET if rb["kind"] == "campus" else 0.0)
                # a's inset line on this side: J + na * ha + t * da; b's facing inset line: J + nb * hb + u * db
                nax, naz = -a["dz"] * side, a["dx"] * side
                nbx, nbz = b["dz"] * side, -b["dx"] * side
                rx, rz = nbx * hb - nax * ha, nbz * hb - naz * ha
                det = -a["dx"] * b["dz"] + a["dz"] * b["dx"]
                if abs(det) < 1e-3:
                    continue
                t = (rx * -b["dz"] + b["dx"] * rz) / det
                # turning kerb radius: circular return tangent to both kerb faces (kerb_returns.json)
                delta = (b["ang"] - a["ang"]) * side % (2 * math.pi)
                rad = k_drive if (ra["id"] in drive_ids or rb["id"] in drive_ids) else k_rad
                tt = add_return(x, z, a, b, side, delta, det, nax, naz, nbx, nbz, rad)
                if tt is not None:
                    t = max(t, tt)  # the line runs to the return's tangent point, then follows the arc
                t = min(max(t, 0.0), YELLOW_GAP_MAX)
                if t < 0.3:
                    continue
                d0 = cum[ra["id"]][a["i"]]
                road_side = 1 if side * a["step"] > 0 else 0
                lo, hi = (d0, d0 + t) if a["step"] > 0 else (d0 - t, d0)
                gaps.setdefault(ra["id"], []).append([road_side, round(lo, 2), round(hi, 2)])
                hit_any = True
        n_nodes += hit_any
    n_gaps = 0
    for r in roads:
        g = gaps.get(r["id"])
        if not g:
            continue
        merged: list = []
        for side, lo, hi in sorted(g):
            if merged and merged[-1][0] == side and lo <= merged[-1][2]:
                merged[-1][2] = max(merged[-1][2], hi)
            else:
                merged.append([side, lo, hi])
        r["yellowGaps"] = merged
        n_gaps += len(merged)
    world["kerbReturns"] = returns
    world["kerbReturnTapers"] = tapers
    print(f"[roads] {n_gaps} double-yellow kerb-line breaks at {n_nodes} junction mouths on {len(gaps)} campus ways; "
          f"{n_ret} turning kerb returns (R {k_rad:g} m, driveways {k_drive:g} m; {n_pub} at accesses onto public "
          f"roads, R {k_pub:g} m; {n_pj} at public x public junction corners, R {k_pj:g} m; {n_short} shrunk and {n_square} left square where an arm bends / ends before the tangent point; {n_nose} slip-lane island noses, TMM2 R {k_nR:g} / X {k_nX:g} / Y {k_nY:g} m); {len(k_over.used)}/{k_over.n} measured-corner radius overrides applied")


# LTA SDRE14/11/BUS1 rev C (Apr 2019) "Bus stop without bus bay": a 3000 mm wide yellow-outlined box along the kerb,
# length L (single bus bay L = 18 m, double 32 m, triple 46 m in the drawing's table) plus a 600 mm yellow end bar
# beyond each end of L, the outer edge a ~100 mm yellow line. The shelter's centre sits ~0.67 L from the upstream end
# of L (scaled off the drawing), the bus-stop pole just past the downstream end.
# BUS1 also draws a 200 mm yellow band on the footpath 125 mm from the kerb line along the stop; it is deliberately
# NOT painted: the only NUS kerbside stop photo (AS 5, references/isb-stops/ref_01.jpg, 2024) shows the box hatching
# on the road but a plain grey concrete kerb and red brick paving at the shelter, with no yellow band.
# Per-stop survey (isb_network.json stops[].busBox, KartaView 2022-23 panoramas, 2026-12-30): style "outline" = the
# plain BUS1 box (yellow end bars and outer line, no hatching; seen at Opp TCOMS, Information Technology, Ventus and
# Raffles Hall), "hatchEnd" = AS 5's variant (the last `hatch` m of the box, downstream, hatched in 45 deg stripes
# behind an inner bar, no outer line seen; `shelterAt` m from the box's upstream outer end to the shelter centre),
# "bay" = the stop sits in an indented concrete lay-by with a dashed white edge line (LTA bus bay, not BUS1), so no box
# is painted (the lay-by itself is not modelled yet). Unsurveyed stops get the plain BUS1 box (the drawing has no
# hatching; the old all-hatched default generalised one photo).
BUS_BOX_L = 18.0
BUS_BOX_END = 0.6
BUS_BOX_SHELTER_AT = 0.67
BUS_BOX_MAX_GAP = 8.0  # m from the carriageway edge: further stops sit in bays / loops (COM 3, University Town)
BUS_BOX_KINDS = ("campus", "secondary", "primary")


def apply_bus_stop_boxes(world: dict) -> None:
    """Paint the LTA bus-stop box (SDRE14/11/BUS1, see BUS_BOX_*) on the kerb lane at each kerbside ISB stop.

    The stop's shelter point is projected on the nearest campus / secondary / primary way (bridges and tunnels
    skipped); stops more than BUS_BOX_MAX_GAP m off its edge, or on service roads (terminals, bays, car-park loops),
    get none. Side = the kerb the stop is on; direction of travel = with the node order on the left kerb (Singapore
    drives on the left) or on a one-way way, against it on the right kerb. Always a single box (L = 18 m; how many
    buses each stop is sized for is unsourced, low confidence). The double yellow kerb lines break over the box on
    that side. Writes roads[].busBoxes = [[side, from_m, to_m, hatch_from_m?, hatch_to_m?]]: the whole box incl. end
    bars in that way's metres, which may run past the way's ends when the box continues onto the next way (read by
    bake/streets/markings.ts, which clips); side + 2 = no outer yellow line; the optional pair is the hatched stretch
    (per-stop busBox survey, see BUS_BOX_L)."""
    roads = [r for r in world["roads"] if r["kind"] in BUS_BOX_KINDS and not r.get("tunnel") and not r.get("bridge")
             and len(r["pts"]) >= 2]
    total = {r["id"]: sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(r["pts"], r["pts"][1:])) for r in roads}
    ends: dict[tuple, list] = {}
    for r in world["roads"]:
        if r["kind"] in ("expressway", "primary", "secondary", "campus", "service") and len(r["pts"]) >= 2:
            for k in (0, -1):
                ends.setdefault(tuple(r["pts"][k]), []).append(r)
    mids = set()
    for r in world["roads"]:
        if r["kind"] in ("expressway", "primary", "secondary", "campus", "service"):
            for p in r["pts"][1:-1]:
                mids.add(tuple(p))
    in_scope = {r["id"] for r in roads}

    def add_gap(r: dict, side: int, lo: float, hi: float) -> None:
        g = sorted(r.get("yellowGaps", []) + [[side, round(lo, 2), round(hi, 2)]])
        merged: list = []
        for sd, a, b in g:
            if merged and merged[-1][0] == sd and a <= merged[-1][2]:
                merged[-1][2] = max(merged[-1][2], b)
            else:
                merged.append([sd, a, b])
        r["yellowGaps"] = merged

    def place_box(r: dict, side: int, lo: float, hi: float, hops: int, prev: dict | None = None,
                  hatch: tuple | None = None, edge: bool = True) -> None:
        # lo / hi: the whole box in r's metres, may run past either end of r; the part past an end continues on the
        # next way through a plain 2-way node (no junction), with its coordinates mapped to that way's direction.
        # hatch: (h0, h1) hatched stretch in the same metres (mapped alongside); edge: draw the outer yellow line.
        tot = total[r["id"]]
        if hi <= 0.05 or lo >= tot - 0.05:
            return
        r.setdefault("busBoxes", []).append([side | (0 if edge else 2), round(lo, 2), round(hi, 2)]
                                            + ([round(hatch[0], 2), round(hatch[1], 2)] if hatch else []))
        add_gap(r, side, max(lo, 0.0), min(hi, tot))
        if hops <= 0:
            return
        for at_start, over in ((True, lo < 0), (False, hi > tot)):
            if not over:
                continue
            node = tuple(r["pts"][0] if at_start else r["pts"][-1])
            nb = [q for q in ends.get(node, []) if q is not r]
            if len(nb) != 1 or node in mids or nb[0]["id"] not in in_scope or nb[0] is prev:
                continue
            q = nb[0]
            tq = total[q["id"]]
            q_end = tuple(q["pts"][-1]) == node
            def mv(f):  # map a box-relative stretch (a, b) through the same transform as the box
                return None if hatch is None else tuple(sorted(f(v) for v in hatch))
            if at_start and q_end:      # q -> r, same direction
                place_box(q, side, tq + lo, tq + hi, hops - 1, r, mv(lambda v: tq + v), edge)
            elif at_start:              # q starts here, reversed
                place_box(q, 1 - side, -hi, -lo, hops - 1, r, mv(lambda v: -v), edge)
            elif not q_end:             # r -> q, same direction
                place_box(q, side, lo - tot, hi - tot, hops - 1, r, mv(lambda v: v - tot), edge)
            else:                       # q ends here, reversed
                place_box(q, 1 - side, tq + tot - hi, tq + tot - lo, hops - 1, r, mv(lambda v: tq + tot - v), edge)

    survey = {s["id"]: s["busBox"] for s in json.loads(ISB_NETWORK.read_text())["stops"] if s.get("busBox")}
    n = n_bay = 0
    styles: dict[str, int] = {}
    for s in world["busStops"]:
        spec = survey.get(s["id"], {})
        if spec.get("style") == "bay":
            n_bay += 1
            continue
        x, z = s.get("shelterX", s["x"]), s.get("shelterZ", s["z"])
        best = None
        for r in roads:
            pts, hw = r["pts"], max(r["width"], 3.6) / 2
            acc = 0.0
            for (ax, az), (bx, bz) in zip(pts, pts[1:]):
                dx, dz = bx - ax, bz - az
                ln = math.hypot(dx, dz)
                if ln < 1e-6:
                    continue
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (ln * ln)))
                cx, cz = ax + t * dx, az + t * dz
                gap = math.hypot(x - cx, z - cz) - hw
                if best is None or gap < best[0]:
                    # right-hand normal (-tz, tx): positive -> u = 1 side
                    right = (x - cx) * (-dz / ln) + (z - cz) * (dx / ln) > 0
                    best = (gap, r, acc + t * ln, 1 if right else 0)
                acc += ln
        if best is None or best[0] > BUS_BOX_MAX_GAP:
            continue
        gap, r, d, side = best
        oneway = bool(r.get("lanes")) and not r.get("twoWay")
        fwd = oneway or side == 0
        whole = BUS_BOX_L + 2 * BUS_BOX_END
        up = spec.get("shelterAt", BUS_BOX_SHELTER_AT * BUS_BOX_L + BUS_BOX_END)
        down = whole - up
        lo, hi = (d - up, d + down) if fwd else (d - down, d + up)
        hatch = None
        if spec.get("style") == "hatchEnd":  # the downstream `hatch` m, inner bar included
            hatch = (hi - spec["hatch"], hi) if fwd else (lo, lo + spec["hatch"])
        place_box(r, side, lo, hi, 2, hatch=hatch, edge=spec.get("edge", True))
        styles[spec.get("style", "default")] = styles.get(spec.get("style", "default"), 0) + 1
        n += 1
    # Extra boxes read off imagery (isb_network.json stops[].extraBusBoxes [{from, to, sideTowards?, source}]: world
    # x, z of the box's two ends incl. end bars), e.g. a second bay upstream at a terminal. Painted on the nearest
    # in-scope way to the box's midpoint, on the side of it the point sideTowards lies (default: the midpoint; set it
    # where the imagery sits a few metres off the OSM centreline); ends are projected onto that way's line (past its ends too, so
    # place_box carries the overhang onto the next way through a plain node and clips it at a junction).
    net = json.loads(ISB_NETWORK.read_text())
    n_extra = 0

    def along(r: dict, x: float, z: float) -> float:
        pts, best_d, best_m, acc = r["pts"], None, 0.0, 0.0
        last = len(pts) - 2
        for i, ((ax, az), (bx, bz)) in enumerate(zip(pts, pts[1:])):
            dx, dz = bx - ax, bz - az
            ln = math.hypot(dx, dz)
            if ln < 1e-6:
                continue
            t = ((x - ax) * dx + (z - az) * dz) / (ln * ln)
            tc = max(0.0 if i > 0 else -1e9, min(1.0 if i < last else 1e9, t))
            dd = math.hypot(x - (ax + tc * dx), z - (az + tc * dz))
            if best_d is None or dd < best_d:
                best_d, best_m = dd, acc + tc * ln
            acc += ln
        return best_m

    for s in net["stops"]:
        for eb in s.get("extraBusBoxes", []):
            (fx, fz), (tx, tz) = eb["from"], eb["to"]
            mx, mz = (fx + tx) / 2, (fz + tz) / 2
            best = None
            for r in roads:
                hw = max(r["width"], 3.6) / 2
                for (ax, az), (bx, bz) in zip(r["pts"], r["pts"][1:]):
                    dx, dz = bx - ax, bz - az
                    ln = math.hypot(dx, dz)
                    if ln < 1e-6:
                        continue
                    t = max(0.0, min(1.0, ((mx - ax) * dx + (mz - az) * dz) / (ln * ln)))
                    cx, cz = ax + t * dx, az + t * dz
                    gap = math.hypot(mx - cx, mz - cz) - hw
                    if best is None or gap < best[0]:
                        sx, sz = eb.get("sideTowards", (mx, mz))
                        right = (sx - cx) * (-dz / ln) + (sz - cz) * (dx / ln) > 0
                        best = (gap, r, 1 if right else 0)
            if best is None or best[0] > BUS_BOX_MAX_GAP:
                print(f"[isb] WARN extra bus box for {s['id']} is {best and round(best[0], 1)} m off any road, skipped")
                continue
            _, r, side = best
            a, b = sorted((along(r, fx, fz), along(r, tx, tz)))
            place_box(r, side, a, b, 2)
            n_extra += 1
    n += n_extra
    multi = [r["id"] for r in roads if len([b for b in r.get("busBoxes", []) if b[0] & 1 == 0]) > 1
             or len([b for b in r.get("busBoxes", []) if b[0] & 1 == 1]) > 1]
    print(f"[isb] {n} LTA bus-stop boxes ({n_extra} from imagery; styles {styles}; {n_bay} bay stops left unpainted) "
          f"on {sum(1 for r in roads if r.get('busBoxes'))} ways"
          + (f" (WARN >1 box on one side: {multi})" if multi else ""))


SHELTER_PAD_LEN = 8.2  # pad length along the kerb where no shelter roof is mapped (bake/streets/busstops.ts)


def offset_line(pts: list, cum: list, lo: float, hi: float, off: float) -> list:
    """Sample polyline pts (cumulative stations cum) from station lo to hi and offset each sample by off along
    the local right-hand normal (-tz, tx); interior vertices use the averaged normal."""
    stations = [lo] + [c for c in cum if lo < c < hi] + [hi]
    out = []
    for sd in stations:
        k = max(0, min(len(pts) - 2, next((i for i in range(len(cum) - 1) if cum[i + 1] >= sd), len(pts) - 2)))
        (ax, az), (bx, bz) = pts[k], pts[k + 1]
        ln = max(cum[k + 1] - cum[k], 1e-6)
        t = (sd - cum[k]) / ln
        tx, tz = (bx - ax) / ln, (bz - az) / ln
        if k + 1 < len(pts) - 1 and abs(sd - cum[k + 1]) < 1e-6:  # interior vertex: average the two normals
            (cx, cz) = pts[k + 2]
            l2 = max(math.hypot(cx - bx, cz - bz), 1e-6)
            tx, tz = tx + (cx - bx) / l2, tz + (cz - bz) / l2
            n = math.hypot(tx, tz)
            tx, tz = tx / n, tz / n
        px, pz = ax + t * (bx - ax), az + t * (bz - az)
        out.append([round(px - tz * off, 2), round(pz + tx * off, 2)])
    return out


def apply_kerbside_footpaths(world: dict) -> None:
    """Paved footpath strip along the kerb at kerbside ISB stops whose photo shows one (isb_network.json
    stops[].kerbside.footpath {width, surface, source}). OSM maps no footway on that kerb (AS 5: the nearest,
    w1322594925, runs on the far side of Kent Ridge Drive), so the strip is added as a footway road offset from the
    nearest campus / secondary / primary way's edge onto the stop's side, over the bus-stop box's extent
    (BUS_BOX_*, clipped to that way), or over a sourced extent: footpath.along {ways: kerb ways chained end to end,
    ends: two [x, z] points projected onto the chain, each with a trim in metres inward}. shelter_kerb_offset already
    set the pad back behind it.
    surface 'brick' -> terrain.ts draws red brick pavers with grey concrete edging."""
    net = json.loads(ISB_NETWORK.read_text())
    spec = {s["id"]: s["kerbside"]["footpath"] for s in net["stops"]
            if isinstance(s.get("kerbside"), dict) and s["kerbside"].get("footpath")}
    if not spec:
        return
    roads = [r for r in world["roads"] if r["kind"] in BUS_BOX_KINDS and not r.get("tunnel") and not r.get("bridge")
             and len(r["pts"]) >= 2]
    added = 0
    for st in world["busStops"]:
        fp = spec.get(st["id"])
        if not fp:
            continue
        x, z = st["x"], st["z"]
        best = None
        for r in roads:
            acc = 0.0
            for (ax, az), (bx, bz) in zip(r["pts"], r["pts"][1:]):
                dx, dz = bx - ax, bz - az
                ln = math.hypot(dx, dz)
                if ln < 1e-6:
                    continue
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (ln * ln)))
                d = math.hypot(x - ax - t * dx, z - az - t * dz) - r["width"] / 2
                if best is None or d < best[0]:
                    right = (x - ax - t * dx) * (-dz / ln) + (z - az - t * dz) * (dx / ln) > 0
                    best = (d, r, acc + t * ln, 1 if right else 0)
                acc += ln
        if best is None or best[0] > BUS_BOX_MAX_GAP:
            print(f"[isb] WARN no kerb way for the {st['id']} footpath")
            continue
        _, r, d, side = best
        w = float(fp["width"])
        along = fp.get("along")
        if along:
            # sourced extent: chain the named kerb ways end to end, run between the two "ends" (projected onto the chain)
            byid = {q["id"]: q for q in world["roads"]}
            pts = [list(p) for p in byid[along["ways"][0]]["pts"]]
            for wid in along["ways"][1:]:
                nxt = byid[wid]["pts"]
                if math.dist(pts[-1], nxt[0]) > 0.5:
                    raise ValueError(f"[isb] {st['id']} footpath ways do not chain at {wid}")
                pts += [list(p) for p in nxt[1:]]
            cum = [0.0]
            for a, b in zip(pts, pts[1:]):
                cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))

            def station(px: float, pz: float) -> tuple[float, float, bool]:
                bst = (math.inf, 0.0, False)
                for k, ((ax, az), (bx, bz)) in enumerate(zip(pts, pts[1:])):
                    dx, dz = bx - ax, bz - az
                    ln = math.hypot(dx, dz) or 1e-6
                    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (ln * ln)))
                    dd = math.hypot(px - ax - t * dx, pz - az - t * dz)
                    if dd < bst[0]:
                        rt = (px - ax - t * dx) * (-dz / ln) + (pz - az - t * dz) * (dx / ln) > 0
                        bst = (dd, cum[k] + t * ln, rt)
                return bst[1], bst[0], bst[2]

            _, _, right = station(x, z)
            side = 1 if right else 0
            (s0, _, _), (s1, _, _) = (station(*e["at"]) for e in along["ends"])
            t0, t1 = (float(e.get("trim", 0.0)) for e in along["ends"])
            lo, hi = (s0 + t0, s1 - t1) if s0 <= s1 else (s1 + t1, s0 - t0)
            half_w = byid[along["ways"][0]]["width"] / 2
        else:
            oneway = bool(r.get("lanes")) and not r.get("twoWay")
            fwd = oneway or side == 0
            up = BUS_BOX_SHELTER_AT * BUS_BOX_L + BUS_BOX_END
            down = (1 - BUS_BOX_SHELTER_AT) * BUS_BOX_L + BUS_BOX_END
            lo, hi = (d - up, d + down) if fwd else (d - down, d + up)
            pts = r["pts"]
            cum = [0.0]
            for a, b in zip(pts, pts[1:]):
                cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
            half_w = r["width"] / 2
        sgn = 1 if side == 1 else -1  # right-hand normal (-tz, tx) is side 1
        lo, hi = max(lo, 0.0), min(hi, cum[-1])
        out = offset_line(pts, cum, lo, hi, (half_w + w / 2) * sgn)
        world["roads"].append({"id": f"isb-footpath-{st['id']}", "kind": "footway", "pts": out, "width": w,
                               "surface": fp.get("surface", "concrete")})
        dr = fp.get("drains")
        if dr:
            # stations along the kerb chain, measured from the shelter pad's downstream end (bus travel = chain
            # direction when the stop is on the chain's left, side 0: Singapore drives on the left)
            down = 1.0 if side == 0 else -1.0
            sx, sz = st.get("shelterX", x), st.get("shelterZ", z)
            best_s = (math.inf, 0.0)
            for k, ((ax, az), (bx, bz)) in enumerate(zip(pts, pts[1:])):
                dx, dz = bx - ax, bz - az
                ln = math.hypot(dx, dz) or 1e-6
                t = max(0.0, min(1.0, ((sx - ax) * dx + (sz - az) * dz) / (ln * ln)))
                dd = math.hypot(sx - ax - t * dx, sz - az - t * dz)
                if dd < best_s[0]:
                    best_s = (dd, cum[k] + t * ln)
            s_end = best_s[1] + down * st.get("shelter", {}).get("l", SHELTER_PAD_LEN) / 2
            ud = dr.get("uDrain")
            if ud:  # open concrete U-drain behind the footpath strip, between it and the bank
                dw = float(ud["width"])
                if ud.get("extent") == "footpath":
                    # the whole strip, broken by the shelter pad and by "skip" crossings ({at: [x, z], len})
                    pad = st.get("shelter", {}).get("l", SHELTER_PAD_LEN)
                    cuts = [tuple(sorted((s_end, s_end - down * pad)))]
                    for sk in ud.get("skip", []):
                        c = station(*sk["at"])[0]
                        cuts.append((c - float(sk["len"]) / 2, c + float(sk["len"]) / 2))
                    spans, cur = [], lo
                    for c0, c1 in sorted(cuts):
                        if c0 > cur:
                            spans.append((cur, min(c0, hi)))
                        cur = max(cur, c1)
                    if cur < hi:
                        spans.append((cur, hi))
                    spans = [(a, b) for a, b in spans if b - a > 0.5]
                else:
                    spans = [tuple(sorted((s_end + down * float(ud["from"]), s_end + down * float(ud["to"]))))]
                st["uDrain"] = {"runs": [offset_line(pts, cum, max(a, 0.0), min(b, cum[-1]), (half_w + w + dw / 2) * sgn)
                                         for a, b in spans], "w": dw}
            gr = dr.get("gratings")
            if gr:  # steel gully gratings in the carriageway gutter against the kerb
                gw, gl = float(gr["width"]), float(gr["length"])
                out_g = []
                for at in gr["at"]:
                    c = s_end + down * float(at)
                    seg = offset_line(pts, cum, max(c - gl / 2, 0.0), min(c + gl / 2, cum[-1]),
                                      (half_w - gw / 2 - 0.05) * sgn)
                    (ax, az), (bx, bz) = seg[0], seg[-1]
                    out_g.append([round((ax + bx) / 2, 2), round((az + bz) / 2, 2),
                                  round(math.atan2(bx - ax, bz - az), 4)])
                st["gratings"] = {"at": out_g, "l": gl, "w": gw}
                if gr.get("bars"):
                    st["gratings"]["bars"] = gr["bars"]
            cv = dr.get("cover")
            if cv:  # inspection-chamber cover set in the footpath strip behind the kerb
                cl, cw = float(cv["length"]), float(cv["width"])
                c = s_end + down * float(cv["at"])
                seg = offset_line(pts, cum, max(c - cl / 2, 0.0), min(c + cl / 2, cum[-1]),
                                  (half_w + float(cv["off"])) * sgn)
                (ax, az), (bx, bz) = seg[0], seg[-1]
                ks = offset_line(pts, cum, max(c - cl / 2, 0.0), min(c + cl / 2, cum[-1]), half_w * sgn)
                (kax, kaz), (kbx, kbz) = ks[0], ks[-1]
                # seam: m from the downstream edge; the drawn frame runs with the chain, so flip it for side 1
                seam = float(cv.get("seam", cl / 2))
                st["cover"] = {"x": round((ax + bx) / 2, 2), "z": round((az + bz) / 2, 2),
                               "yaw": round(math.atan2(bx - ax, bz - az), 4), "l": cl, "w": cw,
                               "seam": round(cl / 2 - seam if down > 0 else seam - cl / 2, 3),
                               "kerb": [round((kax + kbx) / 2, 2), round((kaz + kbz) / 2, 2)]}
        added += 1
    print(f"[isb] {added} kerbside stop footpaths")


LANDUSE_OVERRIDES = ROOT / "scripts" / "data" / "landuse_overrides.json"
PLAZA_LEVELS = ROOT / "scripts" / "data" / "plaza_levels.json"


def dtm_sampler(world: dict):
    """Bilinear sample of the coarse 96 x 96 DTM (world["dtm"]), the same grid src/engine/terrain.ts starts from."""
    d = world["dtm"]
    cols, rows = d["cols"], d["rows"]
    e = d["elevs"]
    sx = (cols - 1) / (d["maxX"] - d["minX"])
    sz = (rows - 1) / (d["maxZ"] - d["minZ"])

    def h(x: float, z: float) -> float:
        fx = min(max((x - d["minX"]) * sx, 0.0), cols - 1.001)
        fz = min(max((z - d["minZ"]) * sz, 0.0), rows - 1.001)
        j, i = int(fx), int(fz)
        tx, tz = fx - j, fz - i
        a, b = e[i * cols + j], e[i * cols + j + 1]
        c, dd = e[(i + 1) * cols + j], e[(i + 1) * cols + j + 1]
        return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + dd * tx) * tz

    return h


def apply_gutter_gratings(world: dict) -> None:
    """Steel gully gratings (LTA SDRE14/2/DRA5 drop-inlet chambers) in the carriageway gutter along both kerbs of
    campus-class and public primary / secondary ways (publicKinds, at publicPitch; mouths culled by public_mouth) (scripts/data/gutter_gratings.json: size, pitches and sources). Stations run at the straight
    pitch along each way from endMargin, tighten to densePitch (PUB COP cl. 9.8.1: "for curves and bends ... every
    3m") where the way turns more than bendDeg over bendWindow m, and on the "blind" kerb opposite a T-junction whose
    side road slopes down to the junction (PUB COP cl. 9.8.2 + Drawing No. 3 note 4: every 3.0 m over at least 3 x the
    side carriageway width; slope from the coarse DTM, low confidence). Each side skips its yellowGaps (junction
    mouths) +/- gapMargin and anything within 10 m of a photo-placed bus-stop grating (AS 5). Writes
    world.gutterGratings = {l, w, at: flat [x, z, yaw, ...]} with yaw the way's heading (grating length along the
    kerb), read by src/engine/campus.ts (one instanced mesh)."""
    spec = json.loads(GUTTER_GRATINGS.read_text())
    pitch, gl, gw = float(spec["pitch"]), float(spec["length"]), float(spec["width"])
    dense = float(spec["densePitch"])
    m_end, m_gap = float(spec["endMargin"]), float(spec["gapMargin"])
    kerb_gap = float(spec.get("kerbGap", 0.0))
    bend_deg, bend_win = float(spec["bendDeg"]), float(spec["bendWindow"])
    t_rise, t_kinds = float(spec["tJunctionRise"]), set(spec["tJunctionSideKinds"])
    kinds = set(spec["kinds"])
    # public roads (primary / secondary): PUB COP cl. 9.8.1 applies "along all road carriageways"; no NUS photo shows
    # their straight pitch, so they get the code's 6 m maximum (publicPitch) and their mouths are culled by geometry
    # (no yellowGaps there: only campus ways carry yellow lines)
    pub_kinds = set(spec.get("publicKinds", []))
    pub_pitch = float(spec.get("publicPitch", pitch))
    k_pub_rad = float(json.loads(KERB_RETURNS.read_text())["publicAccessRadius"])
    all_kinds = kinds | pub_kinds
    photo = [(g[0], g[1]) for st in world["busStops"] if st.get("gratings") for g in st["gratings"]["at"]]
    dtm = dtm_sampler(world)

    def chain(pts):
        cum = [0.0]
        for i in range(1, len(pts)):
            cum.append(cum[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
        return cum

    def at_d(pts, cum, d):
        i = 1
        while i < len(pts) - 1 and cum[i] < d:
            i += 1
        seg = (cum[i] - cum[i - 1]) or 1.0
        t = min(max((d - cum[i - 1]) / seg, 0.0), 1.0)
        dx, dz = (pts[i][0] - pts[i - 1][0]) / seg, (pts[i][1] - pts[i - 1][1]) / seg
        return pts[i - 1][0] + dx * seg * t, pts[i - 1][1] + dz * seg * t, dx, dz

    def arm_point(pts, i, step, dist):
        # point `dist` m from vertex i along the way in direction step (clamped to the way's end)
        x, z = pts[i]
        left = dist
        j = i
        while 0 <= j + step < len(pts):
            nx, nz = pts[j + step]
            L = math.hypot(nx - x, nz - z)
            if L >= left:
                return x + (nx - x) * left / L, z + (nz - z) * left / L
            left -= L
            x, z = nx, nz
            j += step
        return x, z

    # dense spans per campus way and side: [side, lo, hi]
    dense_spans: dict[str, list] = {}
    drive = {"expressway", "primary", "secondary", "campus", "service"}
    roads = [r for r in world["roads"] if r["kind"] in drive and not r.get("tunnel") and len(r["pts"]) >= 2]
    cums = {r["id"]: chain(r["pts"]) for r in roads}

    # bends: heading change over a window centred on each metre
    n_bend = 0
    for r in roads:
        if r["kind"] not in all_kinds or r.get("bridge") or r.get("landmark"):
            continue
        pts, cum = r["pts"], cums[r["id"]]
        total = cum[-1]
        if total < bend_win:
            continue
        lo = None
        d = bend_win / 2
        while d <= total - bend_win / 2 + 1e-6:
            _, _, ax, az = at_d(pts, cum, d - bend_win / 2 + 0.01)
            _, _, bx, bz = at_d(pts, cum, d + bend_win / 2 - 0.01)
            turn = math.degrees(math.acos(max(-1.0, min(1.0, ax * bx + az * bz))))
            if turn > bend_deg and lo is None:
                lo = d - bend_win / 2
            elif turn <= bend_deg and lo is not None:
                for side in (0, 1):
                    dense_spans.setdefault(r["id"], []).append([side, lo, d + bend_win / 2])
                n_bend += 1
                lo = None
            d += 1.0
        if lo is not None:
            for side in (0, 1):
                dense_spans.setdefault(r["id"], []).append([side, lo, total])
            n_bend += 1

    # T-junctions: a through road (two arms >= 150 deg apart, same way or same name) + a side arm rising away
    at: dict[tuple, list] = {}
    for r in roads:
        for i, p in enumerate(r["pts"]):
            at.setdefault((p[0], p[1]), []).append((r, i))
    n_t = 0
    for (x, z), hits in at.items():
        arms = []
        for r, i in hits:
            for step in (1, -1):
                if 0 <= i + step < len(r["pts"]):
                    px, pz = arm_point(r["pts"], i, step, 3.0)
                    L = math.hypot(px - x, pz - z) or 1.0
                    arms.append((r, i, step, (px - x) / L, (pz - z) / L))
        if len(arms) != 3:
            continue
        for si in range(3):
            side_arm = arms[si]
            m1, m2 = [arms[j] for j in range(3) if j != si]
            ra, rb, rc = m1[0], m2[0], side_arm[0]
            if ra["kind"] not in all_kinds and rb["kind"] not in all_kinds:
                continue
            if m1[3] * m2[3] + m1[4] * m2[4] > math.cos(math.radians(150)):
                continue
            same = ra is rb or (ra.get("name") and ra.get("name") == rb.get("name"))
            if not same or rc is ra or rc is rb or rc["kind"] not in t_kinds:
                continue
            if rc.get("name") and rc.get("name") in (ra.get("name"), rb.get("name")):
                continue  # a carriageway split / merge of the same road, not a side road
                continue
            wc = rc["width"]
            fx, fz = arm_point(rc["pts"], side_arm[1], side_arm[2], max(3.0 * wc, 15.0))
            if dtm(fx, fz) - dtm(x, z) < t_rise:
                continue  # the side road does not slope down to the junction
            cx, cz = side_arm[3], side_arm[4]
            for r, i, step, dx, dz in (m1, m2):
                if r["kind"] not in all_kinds:
                    continue
                # node-order direction of r at the node, and its side-0 normal (dz, -dx)
                ox, oz = (dx, dz) if step > 0 else (-dx, -dz)
                blind = 1 if (oz * cx - ox * cz) > 0 else 0
                d0 = cums[r["id"]][i]
                half = 1.5 * wc
                lo, hi = (d0, d0 + half) if step > 0 else (d0 - half, d0)
                dense_spans.setdefault(r["id"], []).append([blind, lo, hi])
            n_t += 1
            break

    # driveway / car-park mouths: LTA RT-COP V1.2 (Fig. 7.19 + the frontage-plan checklist) puts a drop-inlet chamber
    # on both sides at the tangent point of the turning kerb radii: each inlet sits on the main kerb at the tangent
    # point of the drawn return (kerb_returns.json drivewayRadius; R / tan(angle / 2) past the square corner).
    svc = set(spec.get("drivewayServices", []))
    # the radius is the one drawn (kerb_returns.json drivewayRadius), so the inlet sits on the drawn tangent point
    kr_spec = json.loads(KERB_RETURNS.read_text())
    k_rad = float(kr_spec["drivewayRadius"])
    k_over = kerb_radius_lookup(kr_spec)
    d_clear = float(spec.get("drivewayClear", 2.0))
    osm_tags = json.loads(OSM_ROADS.read_text()).get("ways", {}) if OSM_ROADS.exists() else {}
    drive_ids = {r["id"] for r in roads if r["kind"] == "service" and osm_tags.get(r["id"], {}).get("service") in svc}
    # plain service roads (no OSM service=* tag) carry only the mouth inlets, no regular stations: one photo
    # (references/temasek-hall/ref_01.jpg) shows a kerbed gutter on a hall service loop but no grating in the ~4 m of
    # gutter in frame, so the straight pitch there is unsourced (gutter_gratings.json drivewayMainServiceKinds).
    mk = set(spec.get("drivewayMainServiceKinds", []))
    mouth_only = {r["id"] for r in roads if r["kind"] in mk and r["kind"] not in kinds
                  and osm_tags.get(r["id"], {}).get("service") is None}
    inlets: dict[str, list] = {}  # main way id -> [side, d]
    n_mouth = 0
    for (x, z), hits in at.items():
        mains = [(r, i) for r, i in hits if (r["kind"] in all_kinds or r["id"] in mouth_only)
                 and not r.get("bridge") and not r.get("landmark")]
        pub_here = any(r["kind"] in pub_kinds for r, _ in mains)
        dws = [(r, i) for r, i in hits if r["id"] in drive_ids
               or (pub_here and r["kind"] == "service" and not r.get("bridge") and not r.get("tunnel"))]
        if not dws or not mains:
            continue
        for rd, j in dws:
            for dstep in (1, -1):
                if not 0 <= j + dstep < len(rd["pts"]):
                    continue
                px, pz = arm_point(rd["pts"], j, dstep, 3.0)
                L = math.hypot(px - x, pz - z) or 1.0
                bx, bz = (px - x) / L, (pz - z) / L
                hb = max(rd["width"], 3.0) * 0.5
                hit = False
                for r, i in mains:
                    if rd["id"] not in drive_ids and r["kind"] not in pub_kinds:
                        continue  # plain service accesses count only on public roads
                    ha = r["width"] * 0.5
                    d0, tot = cums[r["id"]][i], cums[r["id"]][-1]
                    for step in (1, -1):
                        if not 0 <= i + step < len(r["pts"]):
                            continue
                        qx, qz = arm_point(r["pts"], i, step, 3.0)
                        M = math.hypot(qx - x, qz - z) or 1.0
                        ax, az = (qx - x) / M, (qz - z) / M
                        cos_t = ax * bx + az * bz
                        sin_t = abs(ax * bz - az * bx)
                        if sin_t < math.sin(math.radians(25)) or cos_t < math.cos(math.radians(155)):
                            continue  # the driveway runs (nearly) along this arm: no mouth on it
                        # side of r (node order) the driveway leaves on: side 0 = left of node order, normal (dz, -dx)
                        ox, oz = (ax, az) if step > 0 else (-ax, -az)
                        side = 0 if (oz * bx - ox * bz) > 0 else 1
                        t = (hb + ha * cos_t) / sin_t  # main kerb meets the driveway's kerb face
                        # square kerb corner (main kerb face x driveway kerb face) for a measured-radius override
                        px_, pz_ = (bx - cos_t * ax) / sin_t, (bz - cos_t * az) / sin_t
                        rad = k_over(x + ax * t + px_ * ha, z + az * t + pz_ * ha,
                                     k_pub_rad if r["kind"] in pub_kinds else k_rad)
                        tl = rad / math.tan(math.acos(max(-1.0, min(1.0, cos_t))) / 2)  # tangent length
                        d = d0 + step * (max(t, 0.0) + tl)
                        if m_end <= d <= tot - m_end:
                            inlets.setdefault(r["id"], []).append([side, d, -step])
                            hit = True
                n_mouth += hit
    out: list[float] = []
    n_inlet = 0
    n_dense = 0
    n_svc = n_open = 0

    def seg_dist(px, pz, a, b):
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = dx * dx + dz * dz
        t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - a[0]) * dx + (pz - a[1]) * dz) / L))
        return math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz)

    boxes = [(o, (min(p[0] for p in o["pts"]), min(p[1] for p in o["pts"]),
                  max(p[0] for p in o["pts"]), max(p[1] for p in o["pts"]))) for o in roads]
    # car parks: the parking shader paints asphalt over the whole OSM polygon, so a service road running through
    # one has no kerb there
    lots = [(lu["poly"], (min(p[0] for p in lu["poly"]), min(p[1] for p in lu["poly"]),
                          max(p[0] for p in lu["poly"]), max(p[1] for p in lu["poly"])))
            for lu in world["landuse"] if lu["kind"] == "parking"]

    def in_poly(x, z, poly):
        c = False
        for i in range(len(poly)):
            (x1, z1), (x2, z2) = poly[i], poly[i - 1]
            if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
                c = not c
        return c

    # turning kerb returns (world.kerbReturns: centre, R, unit vectors to both tangent points): a public-road station
    # on the radius between a tangent point and the square corner is in the mouth
    kr_flat = world.get("kerbReturns", [])
    rets = []
    for k in range(0, len(kr_flat), 9):
        ox, oz, rad, ax, az, bx, bz = kr_flat[k:k + 7]
        vx, vz = ax + bx, az + bz
        vl = math.hypot(vx, vz) or 1.0
        vx, vz = vx / vl, vz / vl  # from the centre toward the square corner
        delta = math.pi - math.acos(max(-1.0, min(1.0, ax * bx + az * bz)))
        tl = rad / math.tan(delta / 2) if delta > 1e-3 else 0.0
        for nx, nz in ((ax, az), (bx, bz)):
            wx, wz = vx - (vx * nx + vz * nz) * nx, vz - (vx * nx + vz * nz) * nz
            wl = math.hypot(wx, wz) or 1.0
            rets.append((ox + nx * rad, oz + nz * rad, nx, nz, wx / wl, wz / wl, tl))
    n_pub = n_pub_cut = 0

    def public_mouth(r, pts, cum, d, sg):
        """True if the grating at d (side sg) would sit in a junction / access mouth: the ground 0.8 m past the kerb
        line at either end of the grating (+ gapMargin) or at its middle is another drivable way's asphalt or a car
        park, or it lies on a turning kerb return's radius (between its tangent point and the square corner)."""
        half = r["width"] / 2
        tot = cum[-1]
        for dd in (d - gl / 2 - m_gap, d, d + gl / 2 + m_gap):
            cx, cz, dx, dz = at_d(pts, cum, min(max(dd, 0.0), tot))
            kx, kz = cx + dz * (half + 0.8) * sg, cz - dx * (half + 0.8) * sg
            if any(o is not r and seg_dist(kx, kz, a, b) < o["width"] / 2
                   for o, (x0, z0, x1, z1) in boxes if x0 - 20 < kx < x1 + 20 and z0 - 20 < kz < z1 + 20
                   for a, b in zip(o["pts"], o["pts"][1:])) or any(
                    x0 < kx < x1 and z0 < kz < z1 and in_poly(kx, kz, poly) for poly, (x0, z0, x1, z1) in lots):
                return True
            px, pz = cx + dz * half * sg, cz - dx * half * sg  # on the kerb line
            for tx, tz, nx, nz, wx, wz, tl in rets:
                ex, ez = px - tx, pz - tz
                if abs(ex) > tl + 3 or abs(ez) > tl + 3:
                    continue
                if abs(ex * nx + ez * nz) < 1.0 and -m_gap < ex * wx + ez * wz < tl + 1.0:
                    return True
        return False

    for r in world["roads"]:
        if r["id"] in mouth_only and not r.get("bridge") and not r.get("landmark"):
            pts, cum = r["pts"], cums[r["id"]]
            off = r["width"] / 2 - gw / 2 - kerb_gap
            for side, d, _ in inlets.get(r["id"], []):
                sg = 1.0 if side == 0 else -1.0
                cx, cz, dx, dz = at_d(pts, cum, d)
                x, z = cx + dz * off * sg, cz - dx * off * sg
                if any(math.hypot(x - px, z - pz) < 10.0 for px, pz in photo):
                    continue
                # no kerb here if another carriageway's asphalt carries on just past the kerb line
                ko = off + gw / 2 + 0.8
                kx, kz = cx + dz * ko * sg, cz - dx * ko * sg
                if any(o is not r and seg_dist(kx, kz, a, b) < o["width"] / 2
                       for o, (x0, z0, x1, z1) in boxes if x0 - 20 < kx < x1 + 20 and z0 - 20 < kz < z1 + 20
                       for a, b in zip(o["pts"], o["pts"][1:])) or any(
                        x0 < kx < x1 and z0 < kz < z1 and in_poly(kx, kz, poly) for poly, (x0, z0, x1, z1) in lots):
                    n_open += 1
                    continue
                out += [round(x, 2), round(z, 2), round(math.atan2(dx, dz), 3)]
                n_svc += 1
            continue
        if r["kind"] not in all_kinds or r.get("tunnel") or r.get("bridge") or r.get("landmark") or len(r["pts"]) < 2:
            continue
        public = r["kind"] in pub_kinds
        pitch = pub_pitch if public else float(spec["pitch"])
        pts = r["pts"]
        cum = cums.get(r["id"]) or chain(pts)
        total = cum[-1]
        if total < 2 * m_end + gl:
            continue
        off = r["width"] / 2 - gw / 2 - kerb_gap
        gaps = r.get("yellowGaps") or []
        n = int((total - 2 * m_end) // pitch) + 1
        start = (total - (n - 1) * pitch) / 2  # centre the run between the margins
        base = [start + k * pitch for k in range(n)]
        for side in (0, 1):
            spans = []
            for sd, lo, hi in sorted(dense_spans.get(r["id"], [])):
                if sd != side:
                    continue
                lo, hi = max(lo, m_end), min(hi, total - m_end)
                if hi <= lo:
                    continue
                if spans and lo <= spans[-1][1]:
                    spans[-1][1] = max(spans[-1][1], hi)
                else:
                    spans.append([lo, hi])
            ds = []
            for lo, hi in spans:
                k = int((hi - lo) // dense) + 1
                s0 = lo + ((hi - lo) - (k - 1) * dense) / 2
                ds += [s0 + j * dense for j in range(k)]
            n_dense += len(ds)
            stations = sorted(ds + [d for d in base
                                    if not any(lo - dense / 2 < d < hi + dense / 2 for lo, hi in spans)])
            mine = [(round(d, 2), tw) for sd, d, tw in inlets.get(r["id"], []) if sd == side]
            tp = sorted({d for d, _ in mine})
            if tp:
                # no regular station on the kerb radius itself (between the inlet and the mouth) or within d_clear of it
                stations = sorted([d for d in stations
                                   if not any(-d_clear < (d - q) * tw < k_rad + 1.0 for q, tw in mine)] + tp)
            sg = 1.0 if side == 0 else -1.0  # u = 0 is left of the node order: normal (dz, -dx)
            for d in stations:
                if d not in tp and any(g[0] == side and g[1] - m_gap <= d <= g[2] + m_gap for g in gaps):
                    continue
                if public and d not in tp and public_mouth(r, pts, cum, d, sg):
                    n_pub_cut += 1
                    continue
                cx, cz, dx, dz = at_d(pts, cum, d)
                x, z = cx + dz * off * sg, cz - dx * off * sg
                if any(math.hypot(x - px, z - pz) < 10.0 for px, pz in photo):
                    continue
                out += [round(x, 2), round(z, 2), round(math.atan2(dx, dz), 3)]
                n_inlet += d in tp
                n_pub += public
    world["gutterGratings"] = {"l": gl, "w": gw, "at": out}
    print(f"[roads] {len(out) // 3} gutter gratings on campus + public kerbs ({n_pub} on public roads at {pub_pitch:g} m, "
          f"{n_pub_cut} public stations culled in mouths; {n_bend} bends, {n_t} falling T-junctions "
          f"at {dense:g} m: {n_dense} dense stations before gap / photo culls; {n_inlet} driveway tangent-point inlets "
          f"at {n_mouth} driveway / car-park mouths, {n_svc} of them on plain service roads, {n_open} dropped where asphalt (a carriageway or car park) runs on past the kerb)")


def apply_landuse_overrides(world: dict) -> None:
    """Re-cut OSM landuse polygons that are mapped coarser than the ground they cover (landuse_overrides.json):
    an override matched by kind + name (and / or "at", a vertex of the OSM ring) either swaps single vertices
    ("replace": old vertex -> list of vertices) or replaces the whole ring with one or more rings ("polys",
    written for "clip": "aisles" car parks by scripts/clip_parking.py)."""
    spec = json.loads(LANDUSE_OVERRIDES.read_text())["overrides"]
    done = 0
    for ov in spec:
        label = ov.get("name") or ov.get("osm") or ov.get("at")
        hits = [lu for lu in world["landuse"] if lu["kind"] == ov["kind"]
                and ("name" not in ov or lu.get("name") == ov["name"])
                and ("at" not in ov or any(math.dist(p, ov["at"]) < 0.5 for p in lu["poly"]))]
        if len(hits) != 1:
            print(f"[landuse] WARN {label}: {len(hits)} polygons match")
            continue
        if "polys" in ov:
            if not ov["polys"]:
                print(f"[landuse] WARN {label}: no rings (run scripts/clip_parking.py)")
                continue
            k = world["landuse"].index(hits[0])
            world["landuse"][k:k + 1] = [{**hits[0], "poly": [list(p) for p in ring]} for ring in ov["polys"]]
            done += 1
            continue
        poly = hits[0]["poly"]
        for rep in ov.get("replace", []):
            k = next((i for i, p in enumerate(poly) if math.dist(p, rep["old"]) < 0.5), None)
            if k is None:
                print(f"[landuse] WARN {label}: vertex {rep['old']} not found")
                continue
            poly[k:k + 1] = [list(p) for p in rep["new"]]
        done += 1
    print(f"[landuse] {done} polygon overrides")


def apply_plaza_levels(world: dict) -> None:
    """Mark OSM plazas that bake/terrain.ts grades level (plaza_levels.json): landuse.level = bank width in metres.
    Matched by "at", a vertex of the OSM ring within 0.5 m; every other plaza drapes on the terrain."""
    spec = json.loads(PLAZA_LEVELS.read_text())["plazas"]
    done = 0
    for ov in spec:
        hits = [lu for lu in world["landuse"] if lu["kind"] == "plaza"
                and any(math.dist(p, ov["at"]) < 0.5 for p in lu["poly"])]
        if len(hits) != 1:
            print(f"[plaza] WARN {ov.get('name') or ov['at']}: {len(hits)} polygons match")
            continue
        hits[0]["level"] = ov["bank"]
        done += 1
    print(f"[plaza] {done} plazas graded level")


def apply_osm_steps(world: dict) -> None:
    """scripts/data/osm_steps.json (scripts/fetch_osm_steps.py): OSM step_count / incline /
    handrail / conveying / covered / indoor / underground tags on highway=steps ways, for the stair builder
    (src/engine/stairs.ts)."""
    if not OSM_STEPS.exists():
        return
    ways = json.loads(OSM_STEPS.read_text()).get("ways", {})
    hit = 0
    for r in world["roads"]:
        src = ways.get(r["id"]) if r["kind"] == "steps" else None
        if not src:
            continue
        for k in ("incline", "stepCount", "handrail", "conveying", "covered", "indoor", "underground"):
            if k in src:
                r[k] = src[k]
        hit += 1
    print(f"[steps] OSM tags on {hit} steps ways")


def apply_canteen_overrides(world: dict) -> None:
    """Move Canteen Hop markers (world.canteens x/z) to the sourced/built hall doors."""
    if not CANTEEN_OVERRIDES.exists():
        return
    spec = json.loads(CANTEEN_OVERRIDES.read_text())
    hit = 0
    for c in world["canteens"]:
        o = spec.get(c["id"])
        if isinstance(o, dict) and "x" in o and "z" in o:
            c["x"], c["z"] = round(float(o["x"]), 2), round(float(o["z"]), 2)
            hit += 1
    print(f"[canteens] {hit} marker overrides")


def apply_area_overrides(world: dict) -> None:
    """Re-place zone labels from member buildings (OSM hall areas / name prefixes) instead of guessed lat/lon."""
    if not AREA_OVERRIDES.exists():
        return
    spec = json.loads(AREA_OVERRIDES.read_text())
    ids = json.loads(OVERRIDES.read_text()).get("ids", {}) if OVERRIDES.exists() else {}
    walk = [r for r in world["roads"] if r["kind"] in ("campus", "service", "footway", "covered", "residential")]
    areas = world["areas"]
    for a in spec.get("areas", []):
        m = a.get("members", {})
        halls = set(m.get("halls", []))
        prefixes = tuple(m.get("namePrefixes", []))
        names = set(m.get("names", []))
        pts = [(b["cx"], b["cz"]) for b in world["buildings"]
               if (ids.get(b["id"], {}).get("hall") in halls) or (b.get("name") in names)
               or (prefixes and (b.get("name") or "").startswith(prefixes))]
        missing = names - {b.get("name") for b in world["buildings"]}
        if missing:
            print(f"[areas] {a['id']}: no building named {sorted(missing)}")
        if not pts:
            print(f"[areas] {a['id']}: no member buildings, skipped")
            continue
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        radius = max(90, round(max(math.hypot(x - cx, z - cz) for x, z in pts) + a.get("radiusPad", 40)))
        # teleport to the nearest walkable path point so players don't land on a roof
        best = None
        for r in walk:
            for x, z in r["pts"]:
                d = math.hypot(x - cx, z - cz)
                if best is None or d < best[0]:
                    best = (d, x, z)
        tp = [round(best[1], 2), round(best[2], 2)] if best and best[0] < 80 else [round(cx, 2), round(cz, 2)]
        new = {"id": a["id"], "name": a["name"], "subtitle": a["subtitle"], "x": round(cx, 2), "z": round(cz, 2),
               "radius": radius, "priority": a.get("priority", 9), "teleport": tp}
        drop = {a["id"], a.get("replaces")}
        idx = next((i for i, o in enumerate(areas) if o["id"] in drop), None)
        areas[:] = [o for o in areas if o["id"] not in drop]
        areas.insert(idx if idx is not None else len(areas) - 1, new)
        print(f"[areas] {a['id']}: {len(pts)} buildings -> ({cx:.0f}, {cz:.0f}) r={radius}")


HDB_ACCENTS = ["#B7C9A8", "#E3B5A4", "#A9C2D6", "#E6D29A", "#C9B6D8", "#9FC7BF", "#D8A98F", "#BCCBDD"]


# Half depth of the shelter's concrete pad (src/living/buses.ts padGeo 8.2 x 3.1 m, centred on the stop).
SHELTER_PAD_HALF = 1.55


def shelter_kerb_offset(x: float, z: float, drive: list, kerbside: bool = False,
                        setback: float = 0.0) -> tuple[float, float] | None:
    """Push a shelter back off the carriageway when the stop point is on the pavement but closer to the
    road edge than the pad's half depth (otherwise the pad covers the kerb and its yellow lines).

    Only for stops whose point clears the nearest drivable road edge (gap >= 0): with no OSM bus_bay
    tag and straight kerbs on imagery (e.g. Kent Ridge Stn Exit A/NUH, LTA 18331, z19 Esri 2026-12-18)
    they are kerbside stops, so the pad's front edge is set on the road edge. Stops whose point lies
    inside a carriageway (terminals, possible bays) are left as they are, unless the stop is sourced
    as kerbside (isb_network.json "kerbside": a photo shows the shelter on the pavement at the kerb),
    in which case the pad is set back onto the pavement the same way (the point itself stays the
    boarding point on the carriageway). setback: extra metres between the road edge and the pad's front edge
    (a sourced kerbside footpath in front of the shelter, see apply_kerbside_footpaths). Returns the shifted pad
    centre, or None when no shift is needed.
    """
    best = (math.inf, 0.0, 0.0)
    for r in drive:
        pts, hw = r["pts"], r["width"] / 2
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            dx, dz = bx - ax, bz - az
            l2 = dx * dx + dz * dz
            t = 0.0 if l2 == 0 else max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
            cx, cz = ax + t * dx, az + t * dz
            d = math.hypot(x - cx, z - cz)
            if d - hw < best[0]:
                best = (d - hw, (x - cx) / d if d else 0.0, (z - cz) / d if d else 0.0)
    gap, ux, uz = best
    if (gap < 0 and not kerbside) or gap >= SHELTER_PAD_HALF + setback or (ux == 0.0 and uz == 0.0):
        return None
    push = SHELTER_PAD_HALF + setback - gap
    return round(x + ux * push, 2), round(z + uz * push, 2)


def clear_bus_stop_planting(world: dict) -> None:
    """Drop trees / shrubs that grow through an ISB stop shelter (the mapped roof, or an 8.2 x 3.1 m pad) or on a
    kerbside stop footpath (apply_kerbside_footpaths). Filtered after placement so every other tree and shrub keeps its position."""
    pads = []
    for s in world["busStops"]:
        px, pz = s.get("shelterX", s["x"]), s.get("shelterZ", s["z"])
        roof = s.get("shelter", {})
        # A longer shelter is a row of the same discs along its roof.
        reach = max(0.0, (roof.get("l", SHELTER_PAD_LEN) - SHELTER_PAD_LEN) / 2)
        n = math.ceil(reach / 2)
        pads += [(px + roof["dir"][0] * reach * k / n, pz + roof["dir"][1] * reach * k / n) for k in range(-n, n + 1)] if n else [(px, pz)]

    strips = [(r["pts"], r["width"] / 2) for r in world["roads"] if r["id"].startswith("isb-footpath-")]

    def on_strip(x: float, z: float, pad: float) -> bool:
        for pts, hw in strips:
            for (ax, az), (bx, bz) in zip(pts, pts[1:]):
                dx, dz = bx - ax, bz - az
                l2 = dx * dx + dz * dz or 1.0
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
                if math.hypot(x - ax - t * dx, z - az - t * dz) < hw + pad:
                    return True
        return False

    def near(x: float, z: float, r: float) -> bool:
        return (any((x - px) ** 2 + (z - pz) ** 2 < r * r for px, pz in pads)
                or on_strip(x, z, r - 4.0))  # trees 1.0 m, shrubs 0.8 m clear of a kerbside footpath strip

    trees = [t for t in world["trees"] if not near(t[0], t[1], 5.0)]
    sh = world["shrubs"]
    kept = []
    for i in range(0, len(sh), 4):
        if not near(sh[i], sh[i + 1], 4.8):
            kept.extend(sh[i:i + 4])
    print(f"[isb] cleared {len(world['trees']) - len(trees)} trees, {(len(sh) - len(kept)) // 4} shrubs at stop shelters")
    world["trees"], world["shrubs"] = trees, kept


def apply_medians(world: dict) -> None:
    """Planting on the medians between paired one-way carriageways (medians.json, read off street panoramas). The
    strip between two opposite carriageways of one run is found by cross-sections: every metre along each way, the
    nearest point on another of the run's ways heading the other way (cos < -0.8, within 40 m) gives the kerb-to-kerb
    gap. 'grass' drops the generic planter shrubs standing in the strip, 'hedge' replaces them with clipped rows
    (and optional trees on the centre line), 'row' adds one loose row on the centre line. Runs after planting, so
    every other tree and shrub keeps its position. Points within 0.4 m of another drive way's edge (a crossing road)
    get no planting."""
    if not MEDIANS.exists():
        return
    cfg = json.loads(MEDIANS.read_text())
    min_gap = cfg.get("minGap", 0.8)
    roads = {r["id"]: r for r in world["roads"]}
    drive = [r for r in world["roads"] if r["kind"] in ("expressway", "primary", "secondary", "campus", "service")
             and not (r.get("bridge") or r.get("tunnel") or r.get("underground"))]

    def nearest(p, pts):
        best = (1e9, None, None)
        for a, b in zip(pts, pts[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]
            l2 = dx * dx + dz * dz
            if l2 < 1e-9:
                continue
            t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
            q = (a[0] + dx * t, a[1] + dz * t)
            d = math.hypot(p[0] - q[0], p[1] - q[1])
            if d < best[0]:
                best = (d, q, (dx, dz))
        return best

    def on_road(x, z, box):
        for r in drive:
            for a, b in zip(r["pts"], r["pts"][1:]):
                if max(a[0], b[0]) < box[0] - 20 or min(a[0], b[0]) > box[2] + 20 or \
                        max(a[1], b[1]) < box[1] - 20 or min(a[1], b[1]) > box[3] + 20:
                    continue
                dx, dz = b[0] - a[0], b[1] - a[1]
                l2 = dx * dx + dz * dz or 1e-9
                t = max(0.0, min(1.0, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
                if math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < r["width"] / 2 + 0.4:
                    return True
        return False

    for m in cfg["medians"]:
        box, ways = m["box"], [w for w in m["ways"] if w in roads]
        inb = lambda x, z: box[0] <= x <= box[2] and box[1] <= z <= box[3]
        cuts = []  # (kerb A, kerb B, gap): one cross-section of the strip
        for wid in ways:
            ra = roads[wid]
            for a, b in zip(ra["pts"], ra["pts"][1:]):
                dx, dz = b[0] - a[0], b[1] - a[1]
                L = math.hypot(dx, dz)
                if L < 1e-6:
                    continue
                n = max(1, int(L))
                for k in range(n):
                    p = (a[0] + dx * (k + 0.5) / n, a[1] + dz * (k + 0.5) / n)
                    if not inb(*p):
                        continue
                    best = None
                    for oid in ways:
                        if oid == wid:
                            continue
                        d, q, t = nearest(p, roads[oid]["pts"])
                        if q is None or d > 40:
                            continue
                        if (dx * t[0] + dz * t[1]) / (L * math.hypot(*t)) > -0.8:
                            continue
                        if best is None or d < best[0]:
                            best = (d, q, roads[oid]["width"])
                    if best is None:
                        continue
                    d, q, wb = best
                    gap = d - ra["width"] / 2 - wb / 2
                    if gap < min_gap:
                        continue
                    ux, uz = (q[0] - p[0]) / d, (q[1] - p[1]) / d
                    e0 = (p[0] + ux * ra["width"] / 2, p[1] + uz * ra["width"] / 2)
                    cuts.append((e0, (e0[0] + ux * gap, e0[1] + uz * gap), gap))

        def in_strip(x, z, pad=0.0):
            for e0, e1, gap in cuts:
                if abs(x - e0[0]) > gap + 2 or abs(z - e0[1]) > gap + 2:
                    continue
                ux, uz = (e1[0] - e0[0]) / gap, (e1[1] - e0[1]) / gap
                along = (x - e0[0]) * ux + (z - e0[1]) * uz
                if -pad <= along <= gap + pad and abs(-(x - e0[0]) * uz + (z - e0[1]) * ux) <= 0.8:
                    return True
            return False

        sh = world["shrubs"]
        kept = []
        for i in range(0, len(sh), 4):
            if m["planting"] in ("grass", "hedge") and in_strip(sh[i], sh[i + 1]):
                continue
            kept.extend(sh[i:i + 4])
        dropped = (len(sh) - len(kept)) // 4
        added, trees_added = 0, 0
        placed: dict[tuple[int, int], list[tuple[float, float]]] = {}

        def put(x, z, spacing):
            c = (int(x // 2), int(z // 2))
            for gx in (c[0] - 1, c[0], c[0] + 1):
                for gz in (c[1] - 1, c[1], c[1] + 1):
                    if any(math.hypot(x - ox, z - oz) < spacing for ox, oz in placed.get((gx, gz), ())):
                        return False
            if on_road(x, z, box):
                return False
            placed.setdefault(c, []).append((x, z))
            return True

        if m["planting"] in ("hedge", "row"):
            for e0, e1, gap in cuts:
                ux, uz = (e1[0] - e0[0]) / gap, (e1[1] - e0[1]) / gap
                if m["planting"] == "row" or gap < 2.8:
                    offs = [gap / 2]
                else:
                    rows = int((gap - 1.4) // 1.4) + 1
                    offs = [0.7 + (gap - 1.4) * k / (rows - 1) for k in range(rows)]
                for o in offs:
                    x, z = e0[0] + ux * o, e0[1] + uz * o
                    # Closer along a row than between rows (1.4 m), so the bake links each row along the road.
                    if put(x, z, 0.9 if m["planting"] == "hedge" else 1.3):
                        size = 0.8 if m["planting"] == "hedge" else 1.0
                        kept.extend([round(x, 1), round(z, 1), size, 1 if m["planting"] == "hedge" else 0])
                        added += 1
        tr = m.get("trees")
        if tr:
            spots: list[tuple[float, float]] = []
            for e0, e1, gap in cuts:
                if gap < tr.get("minTreeGap", 2.5):
                    continue
                x, z = (e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2
                if all(math.hypot(x - a, z - b) >= tr["spacing"] for a, b in spots) and \
                        all(math.hypot(x - t[0], z - t[1]) >= tr["spacing"] * 0.5 for t in world["trees"]
                            if abs(t[0] - x) < tr["spacing"] and abs(t[1] - z) < tr["spacing"]) and \
                        not on_road(x, z, box):
                    spots.append((x, z))
            for x, z in spots:
                world["trees"].append([round(x, 1), round(z, 1), tr["radius"], tr["species"]])
            trees_added = len(spots)
        world["shrubs"] = kept
        print(f"[medians] {m['name']}: {len(cuts)} cuts, -{dropped} shrubs, +{added} shrubs, +{trees_added} trees")


def clear_kerb_return_planting(world: dict) -> None:
    """Drop trees / shrubs standing on the asphalt corner fills of the turning kerb returns (world.kerbReturns: the
    area between the circular return and the square kerb corner, drawn as road by bake/streets/outline.ts kerbFills).
    Planting runs before the returns exist and only clears the straight ribbons, so ~2 m2 of each filled corner could
    keep a hedge block or a tree trunk. A tree is dropped if its trunk is within 0.5 m of the fill, a shrub if any of
    its block (half its size) is. Filtered after placement so every other tree and shrub keeps its position."""
    k = world.get("kerbReturns", [])
    fills = []
    for i in range(0, len(k) - 8, 9):
        ox, oz, rad, ax, az, bx, bz = k[i:i + 7]
        det = ax * bz - az * bx
        if abs(det) < 0.05:
            continue
        c = 1 + ax * bx + az * bz
        px_, pz_ = ox + (ax + bx) * rad / c, oz + (az + bz) * rad / c
        reach = math.hypot(px_ - ox, pz_ - oz) + 1.0
        fills.append((ox, oz, rad, ax, az, bx, bz, det, reach))
    cell: dict[tuple[int, int], list] = {}
    for f in fills:
        for gx in range(int((f[0] - f[8]) // 10), int((f[0] + f[8]) // 10) + 1):
            for gz in range(int((f[1] - f[8]) // 10), int((f[1] + f[8]) // 10) + 1):
                cell.setdefault((gx, gz), []).append(f)

    def on_fill(x: float, z: float, m: float) -> bool:
        for ox, oz, rad, ax, az, bx, bz, det, _ in cell.get((int(x // 10), int(z // 10)), ()):
            dx, dz = x - ox, z - oz
            # inside the corner's sector (between the two tangent rays, widened by m), outside the arc, inside both kerb lines
            if (dx * bz - dz * bx) / det < -m or (ax * dz - az * dx) / det < -m:
                continue
            if math.hypot(dx, dz) > rad - m and dx * ax + dz * az < rad + m and dx * bx + dz * bz < rad + m:
                return True
        return False

    trees = [t for t in world["trees"] if not on_fill(t[0], t[1], 0.5)]
    sh = world["shrubs"]
    kept = []
    for i in range(0, len(sh), 4):
        if not on_fill(sh[i], sh[i + 1], sh[i + 2] * 0.5):
            kept.extend(sh[i:i + 4])
    print(f"[roads] cleared {len(world['trees']) - len(trees)} trees, {(len(sh) - len(kept)) // 4} shrubs on "
          f"{len(fills)} kerb-return corner fills")
    world["trees"], world["shrubs"] = trees, kept


def apply_isb_network(world: dict) -> None:
    """Replace the hand-made ISB stops/routes with the sourced network in isb_network.json.

    Stops come from LTA bus-stop codes / OSM nodes; each route's stop sequence is routed over
    the drivable OSM road graph (same graph + A* as build_world.py). Paired one-way services
    (R1 Kent Vale -> PGP, R2 back) are joined into one closed world route so buses can
    cycle; every stop marker carries the service ('svc') it belongs to.
    """
    import sys
    sys.path.insert(0, str(ROOT / "scripts"))
    from build_world import build_road_graph, latlon_to_xz, shortest_path

    net = json.loads(ISB_NETWORK.read_text())
    stops = {s["id"]: s for s in net["stops"]}
    serving: dict[str, list[str]] = {sid: [] for sid in stops}
    for r in net["routes"]:
        for sid in r["stops"]:
            if r["id"] not in serving[sid]:
                serving[sid].append(r["id"])

    drive = [r for r in world["roads"] if r["kind"] in ("primary", "secondary", "campus", "service")]
    g_coords, g_adj = build_road_graph(drive)
    xy = np.array(g_coords)

    bus_stops = []
    node_of: dict[str, int] = {}
    for sid, s in stops.items():
        if not serving[sid]:
            continue
        x, z = latlon_to_xz(s["lat"], s["lon"])
        d2 = (xy[:, 0] - x) ** 2 + (xy[:, 1] - z) ** 2
        node_of[sid] = int(np.argmin(d2))
        if d2[node_of[sid]] > 40.0 ** 2:
            print(f"[isb] WARN stop {sid} is {math.sqrt(d2[node_of[sid]]):.0f} m from a drivable road")
        stop = {"id": sid, "name": s["name"], "x": x, "z": z, "routes": serving[sid]}
        kerbside = s.get("kerbside")
        foot = kerbside.get("footpath") if isinstance(kerbside, dict) else None
        shelter = shelter_kerb_offset(x, z, drive, kerbside=bool(kerbside),
                                      setback=float(foot["width"]) if foot else 0.0)
        roof = s.get("shelter", {})  # the mapped shelter roof: where it stands, which way it runs and its size
        shelter = roof.get("at", shelter)
        if shelter:
            stop["shelterX"], stop["shelterZ"] = shelter
        if roof:
            a = math.radians(roof["dir"])
            stop["shelter"] = {"dir": [round(math.cos(a), 4), round(math.sin(a), 4)]}
            if "length" in roof:
                stop["shelter"].update(l=roof["length"], w=roof["width"])
        planter = kerbside.get("planter") if isinstance(kerbside, dict) else None
        if planter:  # raised planter / low retaining wall behind the pad (photo, low confidence) -> buses.ts
            stop["planter"] = {"h": float(planter["height"]), "d": float(planter["depth"])}
        if s.get("code"):
            stop["code"] = s["code"]
        if s.get("ltaCode"):
            stop["ltaCode"] = s["ltaCode"]
        if s.get("publicServices"):  # LTA DataMall via sgbusdata (scripts/fetch_lta_services.py) -> pole plates
            stop["publicServices"] = s["publicServices"]
        if s.get("ltaName"):
            stop["ltaName"] = s["ltaName"]
        bus_stops.append(stop)

    def route_legs(seq: list[str], svc: str, pts: list, markers: list) -> None:
        for i in range(len(seq) - 1):
            s0, s1 = seq[i], seq[i + 1]
            markers.append({"stopId": s0, "name": stops[s0]["name"], "ptIdx": max(0, len(pts) - 1) if pts else 0, "svc": svc})
            seg = shortest_path(g_coords, g_adj, node_of[s0], node_of[s1])
            for k, idx in enumerate(seg):
                if k == 0 and pts:
                    continue
                px, pz = g_coords[idx]
                pts.append([round(px, 1), round(pz, 1)])

    by_id = {r["id"]: r for r in net["routes"]}
    done: set[str] = set()
    bus_routes = []
    for r in net["routes"]:
        if r["id"] in done:
            continue
        pts: list = []
        markers: list = []
        if r.get("loop", True):
            route_legs(r["stops"] + [r["stops"][0]], r["id"], pts, markers)
            rid, name = r["id"], r["name"]
        else:
            back = by_id[r["pair"]]
            assert r["stops"][-1] == back["stops"][0] and back["stops"][-1] == r["stops"][0], r["id"]
            route_legs(r["stops"], r["id"], pts, markers)
            route_legs(back["stops"], back["id"], pts, markers)
            done.add(back["id"])
            rid, name = r["id"], f"{r['id']} / {back['id']} · " + r["name"].split("· ", 1)[1].replace("→", "⇄")
        done.add(r["id"])
        bus_routes.append({"id": rid, "name": name, "color": r["color"], "pts": pts, "stops": markers})
        km = sum(math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) for i in range(1, len(pts))) / 1000
        print(f"[isb] {name}: {len(markers)} stops, {km:.2f} km")

    world["busStops"] = bus_stops
    world["busRoutes"] = bus_routes


def style_offcampus_residential(world: dict, rng: random.Random) -> None:
    """Unnamed / residential high-rises around campus read as HDB or condo blocks, not offices."""
    n = 0
    for b in world["buildings"]:
        if b.get("wall") or b.get("facade") or b.get("landmark"):
            continue
        name = b.get("name") or ""
        if b.get("style") not in ("generic", "hall") or b.get("levels", 0) < 9:
            continue
        if name and not re.search(r"(Blk|Block|Residence|Condo|Mansions|Parkview|Villa|Court)", name):
            continue
        h = int(hashlib_md5(b["id"])[:6], 16)
        b["wall"] = "#EEECE6" if h % 3 else "#F2EFE7"
        b["accent"] = HDB_ACCENTS[h % len(HDB_ACCENTS)]
        b["facade"] = "punched_windows"
        n += 1
    print(f"[buildings] {n} off-campus residential towers styled")


def apply_ground_patches(world: dict) -> None:
    """scripts/data/ground_patches.json: local ground shaping under steps flights the coarse DTM
    smooths away. Each patch is resolved to the way's low end a and high end b (OSM incline, else
    node order = up) for src/engine/terrain.ts. "mode": "grade" patches are cuttings between two
    explicit points instead (e.g. the AYE under the South Buona Vista Road flyover)."""
    if not GROUND_PATCHES.exists():
        return
    spec = json.loads(GROUND_PATCHES.read_text()).get("patches", [])
    roads = {r["id"]: r for r in world["roads"]}
    out = []
    for p in spec:
        if p.get("mode") == "grade" and p.get("ways"):
            # a grade along road ways joined end to end (a ramp): ground within side of the polyline
            # is set to the straight grade by arc length between the DTM heights at its two ends
            # (cut only, or cut + fill with "fill": true)
            path = None
            for wid in p["ways"]:
                r = roads.get(wid)
                if not r or len(r["pts"]) < 2:
                    print(f"[ground] {p['id']}: way {wid} not found, patch skipped")
                    path = None
                    break
                pts = [list(q) for q in r["pts"]]
                if path is None:
                    nxt = roads.get(p["ways"][1]) if len(p["ways"]) > 1 else None
                    if nxt and min(math.dist(pts[0], nxt["pts"][0]), math.dist(pts[0], nxt["pts"][-1])) < 1.0:
                        pts.reverse()
                    path = pts
                    continue
                if math.dist(path[-1], pts[-1]) < 1.0:
                    pts.reverse()
                if math.dist(path[-1], pts[0]) >= 1.0:
                    print(f"[ground] {p['id']}: way {wid} does not join the previous one, patch skipped")
                    path = None
                    break
                path += pts[1:]
            if not path:
                continue
            o = {
                "id": p["id"],
                "mode": "grade",
                "a": [round(path[0][0], 2), round(path[0][1], 2)],
                "b": [round(path[-1][0], 2), round(path[-1][1], 2)],
                "path": [[round(q[0], 2), round(q[1], 2)] for q in path],
                "rise": 0,
                "anchor": "low",
                "plateau": p.get("plateau", 0.0),
                "falloff": p.get("falloff", 20.0),
                "side": p["side"],
                "sideFalloff": p.get("sideFalloff", 15.0),
                "confidence": p.get("confidence", "low"),
            }
            if p.get("fill"):
                o["fill"] = True
            if p.get("deckWays"):
                # vehicle bridge ways on this ramp whose deck may follow the shaped ground below the
                # unshaped DTM (src/engine/bridges.ts; normally a road deck keeps at least the DTM)
                o["decks"] = [w for w in p["deckWays"] if w in p["ways"]]
            out.append(o)
            continue
        if p.get("mode") == "grade":
            # a cutting between two explicit points (not tied to one way): ground inside the box is
            # lowered to the straight grade between the DTM heights at a and b (src/engine/terrain.ts)
            out.append({
                "id": p["id"],
                "mode": "grade",
                "a": [round(p["a"][0], 2), round(p["a"][1], 2)],
                "b": [round(p["b"][0], 2), round(p["b"][1], 2)],
                "rise": 0,
                "anchor": "low",
                "plateau": p.get("plateau", 0.0),
                "falloff": p.get("falloff", 20.0),
                "side": p["side"],
                "sideFalloff": p.get("sideFalloff", 15.0),
                "confidence": p.get("confidence", "low"),
            })
            continue
        r = roads.get(p["way"])
        if not r or len(r["pts"]) < 2:
            print(f"[ground] way {p['way']} not found, skipped")
            continue
        a, b = r["pts"][0], r["pts"][-1]
        if r.get("incline") == "down":
            a, b = b, a
        half = max(r.get("width", 2.2), 2.2) / 2
        out.append({
            "id": p["way"],
            "a": [round(a[0], 2), round(a[1], 2)],
            "b": [round(b[0], 2), round(b[1], 2)],
            "rise": p["rise"],
            "anchor": p.get("anchor", "mid"),
            "plateau": p.get("plateau", 2.0),
            "falloff": p.get("falloff", 8.0),
            "side": max(p.get("side", half + 1.0), half),
            "sideFalloff": p.get("sideFalloff", 6.0),
            "confidence": p.get("confidence", "low"),
        })
    world["groundPatches"] = out
    print(f"[ground] {len(out)} ground patches")


def hashlib_md5(s: str) -> str:
    import hashlib
    return hashlib.md5(s.encode()).hexdigest()


def main():
    world = load_base()
    rng = random.Random(20261209)
    apply_dtm(world)
    fix_implausible_heights(world)
    apply_building_heights(world)
    apply_added_buildings(world)
    apply_building_overrides(world)
    apply_open_roofs(world)
    apply_building_parts(world)
    style_offcampus_residential(world, rng)
    apply_road_nodes(world)
    apply_road_overrides(world)
    apply_osm_roads(world)
    apply_service_lanes(world)
    apply_link_fillets(world)
    apply_yellow_line_survey(world)
    apply_yellow_line_gaps(world)
    apply_osm_steps(world)
    apply_ground_patches(world)
    apply_area_overrides(world)
    apply_canteen_overrides(world)
    apply_isb_network(world)
    apply_bus_stop_boxes(world)
    # Planting runs on the raw OSM polylines so the filleted links (apply_link_fillets, <= ~1.9 m off the OSM
    # segments on expressway ramps, <= 0.35 m on primary / secondary slip lanes, inside the tree / hedge road clearances) don't reshuffle
    # the whole canopy's rng stream.
    curved = [(r, r.pop("_osmPts")) for r in world["roads"] if "_osmPts" in r]
    for r, osm in curved:
        r["pts"], r["_osmPts"] = osm, r["pts"]
    enrich_trees(world, rng)
    enrich_shrubs(world, rng)
    for r, _ in curved:
        r["pts"] = r.pop("_osmPts")
    apply_road_merges(world)  # after planting: rng stream unchanged
    apply_gutter_gratings(world)
    apply_kerbside_footpaths(world)  # after planting: no hedge runs along it, rng stream unchanged
    apply_landuse_overrides(world)  # after planting too: rng stream unchanged
    apply_plaza_levels(world)
    clear_bus_stop_planting(world)
    clear_kerb_return_planting(world)
    apply_medians(world)  # after planting too: rng stream unchanged
    apply_passages(world)
    enrich_signs(world)
    world["v"] = 2
    js = json.dumps(world, separators=(",", ":"))
    (OUT_DIR / "world.json").write_text(js)
    print(f"[out] world.json {len(js)/1e6:.2f} MB")


if __name__ == "__main__":
    main()
