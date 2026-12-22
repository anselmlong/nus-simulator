#!/usr/bin/env python3
"""Rebuild scripts/data/dtm.json: the bare-earth ground grid that enrich_world.py puts in world.json.

build_world.py's grid is SRTM-based, a surface model: it holds buildings and trees as hills (54 m of "ground"
under the one-north towers, which stand on 14 m). This one starts from GEDTM30 v1.2 (a bare-earth model) and
bends it onto the 20 m contours of SLA's National Map Line, kriging the difference between the two.

Held-out contours come out within 2.8 m (standard deviation). The bus and car roads are then graded: neither
source sees the cuttings and embankments that keep a road drivable where two contours nearly touch.

  uv run --with rasterio --with numpy --with scipy python scripts/build_dtm.py
"""
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds
from scipy.sparse import csr_matrix, identity
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "data" / "dtm.json"
WORLD = ROOT.parent / "public" / "data" / "world.json"
NML_CACHE = ROOT / "cache" / "national_map_line.geojson"
GEDTM = "https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif"
NATIONAL_MAP_LINE = "https://api-open.data.gov.sg/v1/public/api/datasets/d_10480c0b59e65663dfae1028ff4aa8bb/poll-download"
UA = {"User-Agent": "campus-terrain-build/1.0"}
WEST, SOUTH, EAST, NORTH = 103.765, 1.282, 103.79, 1.312

LAT0, LON0 = 1.2966, 103.7764
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT0))
CONTOUR_STEP = 10.0  # m between samples along a contour
RANGE = 80.0  # m, correlation length of the correction
SILL, NUGGET = 5.0**2, 1.5**2
NEIGHBOURS = 60
ROAD_KINDS = ("primary", "secondary", "campus")
MAX_GRADE = 0.10
# Ground read off 360-degree photos against a nearby road, where a building hides a step the sources smooth over.
SPOTS = [  # x, z, m
    # Central Library: the open CL Forum is level with its forecourt, 0.45 m above Kent Ridge Crescent (Street View,
    # Jul 2024, from (-448, 6)), and with the lawn at the lifts on its garden side (user panorama, Nov 2012).
    (-399, -6, 33.8),
    (-403, 4, 33.7),
    (-406, 13, 33.7),
    (-411, 24, 33.8),
    (-347, 24, 33.7),
    (-351, 37, 33.7),
]


def load_gedtm():
    with rasterio.open("/vsicurl/" + GEDTM) as src:
        win = from_bounds(WEST, SOUTH, EAST, NORTH, src.transform).round_offsets().round_lengths()
        a, t = src.read(1, window=win).astype(float), src.window_transform(win)

    def at(x, z):
        u = (LON0 + x / M_LON - t.c) / t.a - 0.5
        v = (LAT0 - z / M_LAT - t.f) / t.e - 0.5
        i, j = int(math.floor(u)), int(math.floor(v))
        p, q = u - i, v - j
        return (a[j, i] * (1 - p) + a[j, i + 1] * p) * (1 - q) + (a[j + 1, i] * (1 - p) + a[j + 1, i + 1] * p) * q

    return at


def read_features(path):
    """One feature at a time: the file is pretty-printed, and parsing it whole takes gigabytes."""
    buf = []
    with open(path) as f:
        for line in f:
            if line.rstrip() == "\t\t{":
                buf = []
            buf.append(line)
            if line.rstrip().rstrip(",") == "\t\t}":
                yield json.loads("".join(buf).rstrip().rstrip(","))


def load_contours():
    if not NML_CACHE.exists():
        with urllib.request.urlopen(urllib.request.Request(NATIONAL_MAP_LINE, headers=UA), timeout=60) as r:
            url = json.load(r)["data"]["url"]
        NML_CACHE.parent.mkdir(exist_ok=True)
        part = NML_CACHE.with_suffix(".part")
        urllib.request.urlretrieve(url, part)  # ~320 MB
        part.rename(NML_CACHE)
    xz, elev = [], []
    for f in read_features(NML_CACHE):
        if "Contour" not in str(f["properties"].get("FOLDERPATH")):
            continue
        g = f["geometry"]
        for line in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
            last = None
            for lon, lat, *_ in line:
                if not (WEST + 0.001 < lon < EAST - 0.0008 and SOUTH + 0.0015 < lat < NORTH - 0.001):
                    continue
                p = ((lon - LON0) * M_LON, -(lat - LAT0) * M_LAT)
                if last is None or math.dist(p, last) > CONTOUR_STEP:
                    xz.append(p)
                    elev.append(float(f["properties"]["NAME"]))
                    last = p
    return np.array(xz), np.array(elev)


def cell_weights(g):
    """(x, z) -> the four grid points around it and their bilinear weights."""
    cw = (g["maxX"] - g["minX"]) / (g["cols"] - 1)
    ch = (g["maxZ"] - g["minZ"]) / (g["rows"] - 1)

    def corners(x, z):
        u, v = (x - g["minX"]) / cw, (z - g["minZ"]) / ch
        i, j = int(min(max(u, 0), g["cols"] - 2)), int(min(max(v, 0), g["rows"] - 2))
        p, q, k = u - i, v - j, j * g["cols"] + i
        return ((k, (1 - p) * (1 - q)), (k + 1, p * (1 - q)), (k + g["cols"], (1 - p) * q), (k + g["cols"] + 1, p * q))

    return corners


def fit_spots(grid, spots, g):
    """Least change to the grid that puts the ground at each spot height."""
    corners, h = cell_weights(g), np.array(grid)
    W = np.zeros((len(spots), len(h)))
    for i, (x, z, _) in enumerate(spots):
        for k, w in corners(x, z):
            W[i, k] = w
    miss = np.array([y for *_, y in spots]) - W @ h
    move = W.T @ np.linalg.solve(W @ W.T + 0.02 * np.eye(len(spots)), miss)
    print(f"[dtm] {len(spots)} spot heights, off by up to {np.abs(miss).max():.1f} -> {np.abs(miss - W @ move).max():.1f} m, "
          f"ground moved up to {np.abs(move).max():.1f} m")
    return h + move


def grade_roads(grid, roads, g):
    """Least change to the grid that keeps the roads within MAX_GRADE along their length."""
    corners = cell_weights(g)
    r, c, val, limit = [], [], [], []
    for road in roads:
        if road.get("bridge") or road.get("tunnel"):
            continue
        for a, b in zip(road["pts"], road["pts"][1:]):
            run = math.dist(a, b)
            n = max(1, round(run / 8))
            pts = [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
            for s, e in zip(pts, pts[1:]):
                if not all(g["minX"] <= x <= g["maxX"] and g["minZ"] <= z <= g["maxZ"] for x, z in (s, e)) or run < 1:
                    continue
                for sign, at in ((1, e), (-1, s)):
                    for k, w in corners(*at):
                        r.append(len(limit)), c.append(k), val.append(sign * w * n / run)
                limit.append(MAX_GRADE)
    D = csr_matrix((val, (r, c)), shape=(len(limit), len(grid)))
    limit, h0 = np.array(limit), np.array(grid)
    h, push = h0.copy(), np.zeros(len(limit))
    solve = splu((identity(len(grid)) + 400 * D.T @ D).tocsc()).solve
    for _ in range(300):  # method of multipliers on |D h| <= limit
        want = np.clip(D @ h + push, -limit, limit)
        h = solve(h0 + 400 * D.T @ (want - push))
        push += D @ h - want
    print(f"[dtm] {len(limit)} road samples, steepest {np.abs(D @ h0).max():.2f} -> {np.abs(D @ h).max():.2f}, "
          f"ground moved up to {np.abs(h - h0).max():.1f} m, {(np.abs(h - h0) > 1).sum()} of {len(h)} points over 1 m")
    return np.maximum(h, 0.0)


def main():
    world = json.loads(WORLD.read_text())
    old = world["dtm"]
    base = load_gedtm()
    xz, elev = load_contours()
    diff = elev - np.array([base(*p) for p in xz])
    mid = float(np.median(diff))
    tree = cKDTree(xz)

    def ground(x, z):
        d, i = tree.query((x, z), k=NEIGHBOURS)
        p = xz[i]
        gap = np.hypot(p[:, None, 0] - p[None, :, 0], p[:, None, 1] - p[None, :, 1])
        cov = SILL * np.exp(-gap / RANGE) + np.eye(NEIGHBOURS) * NUGGET
        return max(0.0, base(x, z) + mid + SILL * np.exp(-d / RANGE) @ np.linalg.solve(cov, diff[i] - mid))

    xs = np.linspace(old["minX"], old["maxX"], old["cols"])
    zs = np.linspace(old["minZ"], old["maxZ"], old["rows"])
    grid = [ground(x, z) for z in zs for x in xs]
    roads = [r for r in world["roads"] if r["kind"] in ROAD_KINDS] + world["busRoutes"]  # bus loops are service roads
    grid = fit_spots(grade_roads(grid, roads, old), SPOTS, old).tolist()
    low = round(min(grid), 2)
    OUT.write_text(
        json.dumps(
            {
                "source": "GEDTM30 v1.2 (OpenGeoHub, CC BY 4.0, doi.org/10.5281/zenodo.18887460), fitted to the contours of "
                "National Map Line (Singapore Land Authority, data.gov.sg, Singapore Open Data Licence). See scripts/build_dtm.py",
                "elevBase": low,
                **{k: old[k] for k in ("cols", "rows", "minX", "maxX", "minZ", "maxZ")},
                "elevs": [round(e - low, 2) for e in grid],
            },
            separators=(",", ":"),
        )
        + "\n"
    )
    print(f"[dtm] {len(xz)} contour samples, ground {low} .. {max(grid):.1f} m")


if __name__ == "__main__":
    main()
