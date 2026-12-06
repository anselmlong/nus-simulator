#!/usr/bin/env python3
"""
Builds public/data/world.json.gz for NUS Simulator from real OpenStreetMap data
(NUS Kent Ridge + UTown) and real Copernicus/SRTM elevation via Open-Meteo.
"""
import gzip
import heapq
import json
import math
import os
import random
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "scripts" / "cache"
OUT_DIR = ROOT / "public" / "data"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Coordinate origin: Heart of NUS Kent Ridge (near Central Library / University Hall)
ORIGIN_LAT = 1.2966
ORIGIN_LON = 103.7764
METERS_PER_DEG_LAT = 111320.0
METERS_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))

# Bounding box covering full Kent Ridge + UTown + PGPR + KR MRT + Engineering + SDE + Biz + COM
MIN_LAT, MAX_LAT = 1.2882, 1.3092
MIN_LON, MAX_LON = 103.7678, 103.7878


def latlon_to_xz(lat: float, lon: float) -> tuple[float, float]:
    x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON
    z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT
    return round(x, 2), round(z, 2)


def xz_to_latlon(x: float, z: float) -> tuple[float, float]:
    lat = ORIGIN_LAT - z / METERS_PER_DEG_LAT
    lon = ORIGIN_LON + x / METERS_PER_DEG_LON
    return lat, lon


def fetch_osm_tiles() -> tuple[dict, dict, dict]:
    """Fetch OSM XML in a 3x3 grid from api.openstreetmap.org/api/0.6/map with local caching."""
    nx, ny = 3, 3
    dlon = (MAX_LON - MIN_LON) / nx
    dlat = (MAX_LAT - MIN_LAT) / ny

    nodes: dict[str, tuple[float, float, dict]] = {}
    ways: dict[str, tuple[list[str], dict]] = {}
    relations: dict[str, tuple[list[tuple[str, str, str]], dict]] = {}

    headers = {"User-Agent": "nus-simulator-builder/1.0 (https://nus.anselmlong.com)"}

    for ix in range(nx):
        for iy in range(ny):
            lo0 = MIN_LON + ix * dlon
            lo1 = MIN_LON + (ix + 1) * dlon
            la0 = MIN_LAT + iy * dlat
            la1 = MIN_LAT + (iy + 1) * dlat
            tile_file = CACHE_DIR / f"osm_{ix}_{iy}.xml"
            if not tile_file.exists() or tile_file.stat().st_size < 1000:
                url = f"https://api.openstreetmap.org/api/0.6/map?bbox={lo0:.6f},{la0:.6f},{lo1:.6f},{la1:.6f}"
                print(f"[OSM] Fetching tile ({ix},{iy}): {url}", flush=True)
                for attempt in range(3):
                    try:
                        req = urllib.request.Request(url, headers=headers)
                        with urllib.request.urlopen(req, timeout=45) as resp:
                            data = resp.read()
                        tile_file.write_bytes(data)
                        break
                    except Exception as e:
                        print(f"  retry {attempt+1} after error: {e}", flush=True)
                        time.sleep(2 + attempt * 2)
                else:
                    raise RuntimeError(f"Failed to fetch OSM tile ({ix},{iy})")
                time.sleep(0.4)
            else:
                print(f"[OSM] Using cached tile ({ix},{iy})", flush=True)

            root = ET.parse(tile_file).getroot()
            for el in root:
                tag = el.tag
                if tag == "node":
                    nid = el.attrib["id"]
                    if nid not in nodes:
                        tags = {t.attrib["k"]: t.attrib["v"] for t in el.findall("tag")}
                        nodes[nid] = (float(el.attrib["lat"]), float(el.attrib["lon"]), tags)
                elif tag == "way":
                    wid = el.attrib["id"]
                    if wid not in ways:
                        nds = [nd.attrib["ref"] for nd in el.findall("nd")]
                        tags = {t.attrib["k"]: t.attrib["v"] for t in el.findall("tag")}
                        ways[wid] = (nds, tags)
                elif tag == "relation":
                    rid = el.attrib["id"]
                    if rid not in relations:
                        members = [
                            (m.attrib["type"], m.attrib["ref"], m.attrib.get("role", ""))
                            for m in el.findall("member")
                        ]
                        tags = {t.attrib["k"]: t.attrib["v"] for t in el.findall("tag")}
                        relations[rid] = (members, tags)

    print(f"[OSM] Loaded {len(nodes)} nodes, {len(ways)} ways, {len(relations)} relations", flush=True)
    return nodes, ways, relations


import struct
import zlib


def decode_png_rgb(data: bytes) -> tuple[int, int, bytes]:
    """Minimal pure-Python decoder for 8-bit RGB/RGBA PNGs (handles all 5 PNG filter types)."""
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    pos = 8
    width = height = bit_depth = color_type = 0
    idat = bytearray()
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    assert bit_depth == 8 and color_type in (2, 6), f"Unsupported PNG format {bit_depth}/{color_type}"
    bpp = 3 if color_type == 2 else 4
    raw = zlib.decompress(bytes(idat))
    stride = width * bpp
    out = bytearray(height * width * 3)
    prev = bytearray(stride)
    idx = 0
    for y in range(height):
        flt = raw[idx]
        idx += 1
        cur = bytearray(raw[idx:idx + stride])
        idx += stride
        if flt == 1:  # Sub
            for i in range(bpp, stride):
                cur[i] = (cur[i] + cur[i - bpp]) & 255
        elif flt == 2:  # Up
            for i in range(stride):
                cur[i] = (cur[i] + prev[i]) & 255
        elif flt == 3:  # Average
            for i in range(stride):
                a = cur[i - bpp] if i >= bpp else 0
                b = prev[i]
                cur[i] = (cur[i] + ((a + b) >> 1)) & 255
        elif flt == 4:  # Paeth
            for i in range(stride):
                a = cur[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                cur[i] = (cur[i] + pr) & 255
        prev = cur
        row_out = y * width * 3
        if bpp == 3:
            out[row_out:row_out + width * 3] = cur
        else:
            for x in range(width):
                out[row_out + x * 3] = cur[x * 4]
                out[row_out + x * 3 + 1] = cur[x * 4 + 1]
                out[row_out + x * 3 + 2] = cur[x * 4 + 2]
    return width, height, bytes(out)


def latlon_to_tile_px(lat: float, lon: float, zoom: int) -> tuple[int, int, float, float]:
    n = 2 ** zoom
    fx = (lon + 180.0) / 360.0 * n
    fy = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    tx, ty = int(fx), int(fy)
    return tx, ty, (fx - tx) * 256.0, (fy - ty) * 256.0


def fetch_dtm() -> dict:
    """Fetch a 96x96 elevation grid over NUS Kent Ridge from AWS Terrarium DEM tiles (zoom 14)."""
    cache_file = CACHE_DIR / "dtm_96.json"
    min_x, max_z = latlon_to_xz(MIN_LAT, MIN_LON)
    max_x, min_z = latlon_to_xz(MAX_LAT, MAX_LON)
    cols, rows = 96, 96

    if cache_file.exists():
        print("[DTM] Using cached elevation grid", flush=True)
        return json.loads(cache_file.read_text())

    zoom = 14
    tile_cache: dict[tuple[int, int], tuple[int, int, bytes]] = {}

    def get_tile(tx: int, ty: int):
        if (tx, ty) not in tile_cache:
            tfile = CACHE_DIR / f"terrarium_{zoom}_{tx}_{ty}.png"
            if not tfile.exists():
                url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{tx}/{ty}.png"
                print(f"[DTM] Fetching {url}", flush=True)
                with urllib.request.urlopen(url, timeout=20) as resp:
                    tfile.write_bytes(resp.read())
            tile_cache[(tx, ty)] = decode_png_rgb(tfile.read_bytes())
        return tile_cache[(tx, ty)]

    grid = [[0.0] * cols for _ in range(rows)]
    for r in range(rows):
        z = min_z + (max_z - min_z) * r / (rows - 1)
        for c in range(cols):
            x = min_x + (max_x - min_x) * c / (cols - 1)
            lat, lon = xz_to_latlon(x, z)
            tx, ty, px, py = latlon_to_tile_px(lat, lon, zoom)
            w, h, rgb = get_tile(tx, ty)
            ix = max(0, min(w - 1, int(px)))
            iy = max(0, min(h - 1, int(py)))
            off = (iy * w + ix) * 3
            R, G, B = rgb[off], rgb[off + 1], rgb[off + 2]
            elev = (R * 256.0 + G + B / 256.0) - 32768.0
            grid[r][c] = max(0.0, elev)

    # Smooth 2 passes gently so slopes are walkable/bikeable while keeping Kent Ridge's real 50m hill relief
    for _ in range(2):
        nxt = [[0.0] * cols for _ in range(rows)]
        for r in range(rows):
            for c in range(cols):
                acc, wsum = 0.0, 0.0
                for dr in (-1, 0, 1):
                    for dc in (-1, 0, 1):
                        rr = max(0, min(rows - 1, r + dr))
                        cc = max(0, min(cols - 1, c + dc))
                        w = 4.0 if (dr == 0 and dc == 0) else (2.0 if (dr == 0 or dc == 0) else 1.0)
                        acc += grid[rr][cc] * w
                        wsum += w
                nxt[r][c] = acc / wsum
        grid = nxt

    flat = [v for row in grid for v in row]
    elev_base = min(flat)
    rel = [round(v - elev_base, 2) for v in flat]

    dtm = {
        "cols": cols,
        "rows": rows,
        "minX": round(min_x, 2),
        "maxX": round(max_x, 2),
        "minZ": round(min_z, 2),
        "maxZ": round(max_z, 2),
        "elevBase": round(elev_base, 2),
        "elevs": rel,
    }
    cache_file.write_text(json.dumps(dtm))
    print(f"[DTM] Real Kent Ridge range: {elev_base:.1f}m .. {max(flat):.1f}m (relief {max(rel):.1f}m)", flush=True)
    return dtm


def poly_area(pts: list[tuple[float, float]]) -> float:
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return 0.5 * a


def poly_centroid(pts: list[tuple[float, float]]) -> tuple[float, float]:
    if not pts:
        return 0.0, 0.0
    sx = sum(p[0] for p in pts)
    sz = sum(p[1] for p in pts)
    return round(sx / len(pts), 2), round(sz / len(pts), 2)


def point_in_poly(x: float, z: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > z) != (zj > z)) and (x < (xj - xi) * (z - zi) / ((zj - zi) or 1e-9) + xi):
            inside = not inside
        j = i
    return inside


def simplify_ring(pts: list[tuple[float, float]], eps: float = 0.35) -> list[tuple[float, float]]:
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) <= 4:
        return pts
    out = [pts[0]]
    for i in range(1, len(pts)):
        prev = out[-1]
        cur = pts[i]
        if math.hypot(cur[0] - prev[0], cur[1] - prev[1]) >= eps:
            out.append(cur)
    if len(out) > 2 and math.hypot(out[-1][0] - out[0][0], out[-1][1] - out[0][1]) < eps:
        out.pop()
    return out if len(out) >= 3 else pts


def stitch_ways(way_ids: list[str], ways: dict, nodes: dict) -> list[list[tuple[float, float]]]:
    """Assemble OSM relation member ways into closed polygon rings."""
    chains: list[list[str]] = []
    for wid in way_ids:
        if wid not in ways:
            continue
        nds = list(ways[wid][0])
        if len(nds) >= 2:
            chains.append(nds)

    rings: list[list[str]] = []
    while chains:
        cur = chains.pop(0)
        changed = True
        while changed and cur[0] != cur[-1]:
            changed = False
            for i, c in enumerate(chains):
                if c[0] == cur[-1]:
                    cur.extend(c[1:])
                    chains.pop(i)
                    changed = True
                    break
                elif c[-1] == cur[-1]:
                    cur.extend(reversed(c[:-1]))
                    chains.pop(i)
                    changed = True
                    break
                elif c[-1] == cur[0]:
                    cur = c[:-1] + cur
                    chains.pop(i)
                    changed = True
                    break
                elif c[0] == cur[0]:
                    cur = list(reversed(c[1:])) + cur
                    chains.pop(i)
                    changed = True
                    break
        if len(cur) >= 3:
            rings.append(cur)

    result = []
    for r in rings:
        pts = []
        for nid in r:
            if nid in nodes:
                pts.append(latlon_to_xz(nodes[nid][0], nodes[nid][1]))
        pts = simplify_ring(pts)
        if len(pts) >= 3 and abs(poly_area(pts)) >= 10.0:
            result.append(pts)
    return result


def parse_float(val: str | None) -> float | None:
    if not val:
        return None
    s = val.strip().lower().replace("m", "").replace(",", ".").strip()
    try:
        return float(s.split()[0])
    except Exception:
        return None


def classify_building(name: str, tags: dict, cx: float, cz: float) -> tuple[str, float, int, str]:
    """Return (style, height_m, levels, roof)."""
    nl = (name or "").lower()
    btype = (tags.get("building") or "").lower()
    amenity = (tags.get("amenity") or "").lower()

    # Determine style
    style = "academic"
    if any(k in nl for k in ("utown", "stephen riady", "education resource", "town plaza", "create")):
        style = "utown"
    elif any(k in nl for k in ("tembusu", "cinnamon", "capt", "college of alice", "rc4", "residential college", "utown residence")):
        style = "rc"
    elif any(k in nl for k in ("hall", "pgpr", "prince george", "raffles", "eusoff", "temasek", "kent ridge hall", "sheares", "king edward", "ridge view", "rvrc", "kent vale")):
        style = "hall"
    elif any(k in nl for k in ("sde4", "sde 4", "com3", "com 3", "i3", "i4", "innovation", "md1", "md6", "tahira", "biz1", "moctar", "mochtar", "shaw foundation")):
        style = "glass"
    elif any(k in nl for k in ("deck", "techno edge", "frontier", "fine food", "flavours", "terrace", "canteen", "food")) or amenity in ("food_court", "cafe", "restaurant"):
        style = "canteen"
    elif any(k in nl for k in ("sports", "swimming", "gym", "stadium", "recreation", "mpsh")):
        style = "sports"
    elif any(k in nl for k in ("mrt", "bus", "station")) or tags.get("railway") == "station":
        style = "transit"
    elif btype in ("residential", "apartments", "dormitory", "house"):
        style = "hall" if cz > -800 and cx > -900 else "generic"
    elif btype in ("roof", "shed", "kiosk", "shelter"):
        style = "generic"
    elif cz < -620:  # North of AYE -> UTown area
        style = "utown" if cx > -550 and cx < 150 else "generic"

    # Determine height & levels
    h = parse_float(tags.get("height"))
    lv = parse_float(tags.get("building:levels"))
    if lv is not None:
        levels = max(1, min(30, int(round(lv))))
    else:
        if "create" in nl:
            levels = 16
        elif any(k in nl for k in ("utown residence", "tembusu", "capt", "rc4", "cinnamon", "pgpr")):
            levels = 12
        elif "university hall" in nl:
            levels = 6
        elif "central library" in nl:
            levels = 6
        elif "sde4" in nl or "sde 4" in nl:
            levels = 6
        elif "com3" in nl or "com 3" in nl:
            levels = 5
        elif "com1" in nl or "com2" in nl:
            levels = 4
        elif style == "canteen":
            levels = 2
        elif style == "sports":
            levels = 3
        elif style == "hall":
            levels = 5
        elif style == "utown":
            levels = 4
        elif style == "glass":
            levels = 6
        elif btype in ("roof", "shelter", "kiosk"):
            levels = 1
        else:
            levels = 4

    if h is None:
        floor_h = 3.5 if style in ("hall", "rc", "generic") else 4.0
        h = round(levels * floor_h, 1)
    else:
        h = round(max(3.0, min(110.0, h)), 1)
        if lv is None:
            levels = max(1, int(round(h / 3.8)))

    roof = "flat"
    rshape = (tags.get("roof:shape") or "").lower()
    if rshape in ("hipped", "hip"):
        roof = "hip"
    elif rshape in ("gabled", "gable"):
        roof = "gable"
    elif rshape in ("dome", "round"):
        roof = "dome"
    elif "cultural centre" in nl or "ucc" in nl:
        roof = "curved"
    elif style == "hall" and levels <= 5:
        roof = "hip"

    return style, h, levels, roof


def detect_landmark(name: str, cx: float, cz: float) -> str | None:
    nl = (name or "").lower()
    if "stephen riady" in nl:
        return "utown-src"
    if "education resource" in nl or nl == "erc":
        return "utown-erc"
    if "town plaza" in nl:
        return "utown-plaza"
    if "create tower" in nl or (nl == "create" and cz < -700):
        return "utown-create"
    if "central library" in nl:
        return "clb"
    if "com3" in nl or "com 3" in nl:
        return "com3"
    if "com1" in nl or "com 1" in nl:
        return "com1"
    if "sde4" in nl or "sde 4" in nl:
        return "sde4"
    if "university cultural centre" in nl:
        return "ucc"
    if "university hall" in nl:
        return "uhall"
    if "yusof ishak house" in nl:
        return "yih"
    if "university sports centre" in nl:
        return "usc"
    if "kent ridge" in nl and "mrt" in nl:
        return "kr-mrt"
    return None


# Canonical NUS POIs, Canteens, Areas, and ISB Bus Route Waypoints (in real lat/lon!)
NUS_CANTEENS = [
    {
        "id": "the-deck",
        "name": "The Deck",
        "area": "FASS",
        "tagline": "FASS legendary yong tau foo, western & mala",
        "lat": 1.29472,
        "lon": 103.77250,
        "radius": 24,
    },
    {
        "id": "techno-edge",
        "name": "Techno Edge",
        "area": "Engineering",
        "tagline": "Engineering fuel: chicken rice, ban mian & kopi",
        "lat": 1.29805,
        "lon": 103.77170,
        "radius": 24,
    },
    {
        "id": "frontier",
        "name": "Frontier",
        "area": "Science",
        "tagline": "Science canteen: Uncle Penyet & air-con sanctuary",
        "lat": 1.29642,
        "lon": 103.78042,
        "radius": 24,
    },
    {
        "id": "fine-food",
        "name": "Fine Food",
        "area": "UTown Town Plaza",
        "tagline": "UTown supper HQ: Taiwanese, Thai & late-night vibes",
        "lat": 1.30405,
        "lon": 103.77355,
        "radius": 24,
    },
    {
        "id": "flavours",
        "name": "Flavours @ UTown",
        "area": "Stephen Riady Centre",
        "tagline": "SRC food court: mala xiang guo & Korean hotplate",
        "lat": 1.30495,
        "lon": 103.77265,
        "radius": 24,
    },
    {
        "id": "the-terrace",
        "name": "The Terrace",
        "area": "COM2 / Computing",
        "tagline": "SoC lakeside-vibe bites between CS2040S labs",
        "lat": 1.29435,
        "lon": 103.77430,
        "radius": 22,
    },
]

NUS_AREAS = [
    {
        "id": "utown",
        "name": "University Town",
        "subtitle": "Town Green · Opened 2011",
        "lat": 1.3045,
        "lon": 103.7731,
        "radius": 230,
        "priority": 10,
        "flyover_offset": [135, 68, 130],
    },
    {
        "id": "clb",
        "name": "Central Library & Forum",
        "subtitle": "The heart of Kent Ridge · Est. 1981",
        "lat": 1.2966,
        "lon": 103.7733,
        "radius": 135,
        "priority": 12,
        "flyover_offset": [-105, 58, 110],
    },
    {
        "id": "soc",
        "name": "School of Computing",
        "subtitle": "COM1 · COM2 · COM3 · Computing Drive",
        "lat": 1.2949,
        "lon": 103.7740,
        "radius": 135,
        "priority": 12,
        "flyover_offset": [110, 56, 95],
    },
    {
        "id": "sde",
        "name": "Design & Engineering (SDE)",
        "subtitle": "SDE4 Net-Zero Building · Architecture & Design",
        "lat": 1.2974,
        "lon": 103.7707,
        "radius": 125,
        "priority": 11,
        "flyover_offset": [-110, 52, 85],
    },
    {
        "id": "engineering",
        "name": "Faculty of Engineering",
        "subtitle": "EA · E1–E6 · Techno Edge",
        "lat": 1.2998,
        "lon": 103.7714,
        "radius": 180,
        "priority": 9,
    },
    {
        "id": "fass",
        "name": "Faculty of Arts & Social Sciences",
        "subtitle": "AS1–AS8 · The Deck · Arts Link",
        "lat": 1.2951,
        "lon": 103.7715,
        "radius": 140,
        "priority": 10,
    },
    {
        "id": "biz",
        "name": "NUS Business School",
        "subtitle": "Mochtar Riady Building · BIZ1 & BIZ2",
        "lat": 1.2929,
        "lon": 103.7742,
        "radius": 145,
        "priority": 10,
    },
    {
        "id": "science",
        "name": "Faculty of Science",
        "subtitle": "S1–S17 · Frontier · Science Drive",
        "lat": 1.2966,
        "lon": 103.7803,
        "radius": 185,
        "priority": 10,
        "flyover_offset": [120, 62, 110],
    },
    {
        "id": "uhall",
        "name": "University Hall",
        "subtitle": "Administration & Kent Ridge Crest",
        "lat": 1.2973,
        "lon": 103.7777,
        "radius": 110,
        "priority": 11,
        "flyover_offset": [-90, 54, 95],
    },
    {
        "id": "yih",
        "name": "Yusof Ishak House",
        "subtitle": "Student life hub along Lower Kent Ridge",
        "lat": 1.2987,
        "lon": 103.7749,
        "radius": 105,
        "priority": 11,
    },
    {
        "id": "ucc",
        "name": "University Cultural Centre",
        "subtitle": "NUS Museum & Commencement Hall",
        "lat": 1.3016,
        "lon": 103.7717,
        "radius": 125,
        "priority": 11,
        "flyover_offset": [-105, 52, 85],
    },
    {
        "id": "src-usc",
        "name": "University Sports Centre",
        "subtitle": "SRC Track · Olympic Pool · Climb Wall",
        "lat": 1.3000,
        "lon": 103.7758,
        "radius": 150,
        "priority": 10,
    },
    {
        "id": "kr-mrt",
        "name": "Kent Ridge MRT & NUH",
        "subtitle": "Circle Line CC24 · Gateway to Campus",
        "lat": 1.2935,
        "lon": 103.7845,
        "radius": 165,
        "priority": 10,
    },
    {
        "id": "pgpr",
        "name": "Prince George's Park Residences",
        "subtitle": "PGPR · Mind the wild boars at dusk",
        "lat": 1.2910,
        "lon": 103.7807,
        "radius": 185,
        "priority": 10,
    },
    {
        "id": "halls-west",
        "name": "Sheares & Kent Ridge Hall",
        "subtitle": "Heng Mui Keng Ridge",
        "lat": 1.2914,
        "lon": 103.7748,
        "radius": 140,
        "priority": 9,
    },
    {
        "id": "halls-north",
        "name": "Raffles, Eusoff & Temasek Halls",
        "subtitle": "Kent Ridge Crescent",
        "lat": 1.2995,
        "lon": 103.7700,
        "radius": 135,
        "priority": 8,
    },
    {
        "id": "rc-north",
        "name": "UTown Residential Colleges",
        "subtitle": "Tembusu · CAPT · RC4 · Cinnamon",
        "lat": 1.3066,
        "lon": 103.7736,
        "radius": 160,
        "priority": 11,
    },
    {
        "id": "rvrc",
        "name": "Ridge View Residential College",
        "subtitle": "Nestled along the Kent Ridge slope",
        "lat": 1.2983,
        "lon": 103.7768,
        "radius": 95,
        "priority": 10,
    },
    {
        "id": "aye-bridge",
        "name": "College Link Bridge",
        "subtitle": "Crossing the AYE to University Town",
        "lat": 1.3025,
        "lon": 103.7727,
        "radius": 80,
        "priority": 13,
    },
    {
        "id": "kent-ridge-campus",
        "name": "NUS Kent Ridge Campus",
        "subtitle": "National University of Singapore · Est. 1905",
        "lat": 1.2966,
        "lon": 103.7764,
        "radius": 2000,
        "priority": 1,
    },
]

# Real NUS ISB Stops & Loops (will be routed cleanly along the OSM campus road graph!)
ISB_STOPS = [
    {"id": "utown", "name": "University Town", "code": "UTOWN", "lat": 1.30363, "lon": 103.77455, "routes": ["D1", "D2"]},
    {"id": "museum", "name": "Museum", "code": "MUSEUM", "lat": 1.30106, "lon": 103.77368, "routes": ["A2", "D1", "D2"]},
    {"id": "yih", "name": "Yusof Ishak House", "code": "YIH", "lat": 1.29892, "lon": 103.77416, "routes": ["A1", "A2", "D1", "D2"]},
    {"id": "clb", "name": "Central Library", "code": "CLB", "lat": 1.29656, "lon": 103.77246, "routes": ["A1", "D1"]},
    {"id": "it", "name": "Information Technology", "code": "IT", "lat": 1.29724, "lon": 103.77272, "routes": ["A2", "D1"]},
    {"id": "lt13", "name": "LT 13 (FASS)", "code": "LT13", "lat": 1.29457, "lon": 103.77068, "routes": ["A1", "D1"]},
    {"id": "as5", "name": "AS 5", "code": "AS5", "lat": 1.29356, "lon": 103.77138, "routes": ["A1", "D1"]},
    {"id": "biz2", "name": "BIZ 2", "code": "BIZ2", "lat": 1.29332, "lon": 103.77512, "routes": ["A1", "D1"]},
    {"id": "com3", "name": "COM 3", "code": "COM3", "lat": 1.29446, "lon": 103.77522, "routes": ["D1", "D2"]},
    {"id": "pgpr", "name": "Prince George's Park", "code": "PGPR", "lat": 1.29182, "lon": 103.78042, "routes": ["A1", "A2", "D2"]},
    {"id": "krmrt", "name": "Kent Ridge MRT", "code": "KR-MRT", "lat": 1.29486, "lon": 103.78440, "routes": ["A1", "A2", "D2"]},
    {"id": "lt27", "name": "LT 27 (Science)", "code": "LT27", "lat": 1.29737, "lon": 103.78094, "routes": ["A1", "A2", "D2"]},
    {"id": "uhall", "name": "University Hall", "code": "UHALL", "lat": 1.29742, "lon": 103.77807, "routes": ["A1", "A2", "D2"]},
    {"id": "krbt", "name": "Kent Ridge Bus Terminal", "code": "KRBT", "lat": 1.29427, "lon": 103.76992, "routes": ["A1", "A2"]},
    {"id": "ea", "name": "EA (Engineering)", "code": "EA", "lat": 1.30058, "lon": 103.77012, "routes": ["A2"]},
]

ISB_ROUTE_DEFS = [
    {
        "id": "D1",
        "name": "D1 · COM3 ↔ UTown",
        "color": "#EF7C00",
        "stop_seq": ["com3", "biz2", "as5", "lt13", "clb", "yih", "museum", "utown", "yih", "it", "clb", "biz2", "com3"],
    },
    {
        "id": "D2",
        "name": "D2 · COM3 ↔ KR MRT ↔ UTown",
        "color": "#8B5CF6",
        "stop_seq": ["com3", "pgpr", "krmrt", "lt27", "uhall", "museum", "utown", "museum", "uhall", "lt27", "krmrt", "pgpr", "com3"],
    },
    {
        "id": "A1",
        "name": "A1 · Clockwise Campus Loop",
        "color": "#E11D48",
        "stop_seq": ["krbt", "lt13", "as5", "biz2", "pgpr", "krmrt", "lt27", "uhall", "yih", "clb", "krbt"],
    },
    {
        "id": "A2",
        "name": "A2 · Anti-Clockwise Loop",
        "color": "#0D9488",
        "stop_seq": ["krbt", "clb", "it", "yih", "museum", "uhall", "lt27", "krmrt", "pgpr", "biz2", "krbt"],
    },
]


def build_road_graph(drive_roads: list[dict]) -> tuple[list[tuple[float, float]], list[list[tuple[int, float]]]]:
    """Quantize road vertices into a graph for snapping ISB routes cleanly onto real roads."""
    key_to_idx: dict[tuple[int, int], int] = {}
    coords: list[tuple[float, float]] = []
    adj: list[list[tuple[int, float]]] = []

    def get_node(x: float, z: float) -> int:
        k = (int(round(x / 3.0)), int(round(z / 3.0)))
        idx = key_to_idx.get(k)
        if idx is None:
            idx = len(coords)
            key_to_idx[k] = idx
            coords.append((x, z))
            adj.append([])
        return idx

    for r in drive_roads:
        if r["kind"] in ("expressway",):
            continue
        pts = r["pts"]
        # Subdivide long segments so snapping is accurate
        dense = []
        for i in range(len(pts) - 1):
            x0, z0 = pts[i]
            x1, z1 = pts[i + 1]
            d = math.hypot(x1 - x0, z1 - z0)
            steps = max(1, int(d / 18.0))
            for s in range(steps):
                t = s / steps
                dense.append((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t))
        dense.append(pts[-1])

        for i in range(len(dense) - 1):
            u = get_node(dense[i][0], dense[i][1])
            v = get_node(dense[i + 1][0], dense[i + 1][1])
            if u != v:
                w = math.hypot(coords[u][0] - coords[v][0], coords[u][1] - coords[v][1])
                # Slight preference for campus/secondary roads over service alleys
                mult = 1.0 if r["kind"] in ("campus", "secondary", "primary") else 1.45
                adj[u].append((v, w * mult))
                adj[v].append((u, w * mult))

    # Connect nearby road endpoints within 14m to bridge minor OSM gaps
    n = len(coords)
    buckets: dict[tuple[int, int], list[int]] = defaultdict(list)
    for i, (x, z) in enumerate(coords):
        buckets[(int(x // 16), int(z // 16))].append(i)
    for i, (x, z) in enumerate(coords):
        bx, bz = int(x // 16), int(z // 16)
        existing = {v for v, _ in adj[i]}
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for j in buckets.get((bx + dx, bz + dz), ()):
                    if j <= i or j in existing:
                        continue
                    d = math.hypot(x - coords[j][0], z - coords[j][1])
                    if d < 14.0:
                        adj[i].append((j, d * 1.8))
                        adj[j].append((i, d * 1.8))
                        existing.add(j)

    return coords, adj


def shortest_path(coords, adj, start_idx: int, end_idx: int) -> list[int]:
    if start_idx == end_idx:
        return [start_idx]
    dist = {start_idx: 0.0}
    prev: dict[int, int] = {}
    ex, ez = coords[end_idx]
    pq = [(math.hypot(coords[start_idx][0] - ex, coords[start_idx][1] - ez), 0.0, start_idx)]
    while pq:
        _, g, u = heapq.heappop(pq)
        if u == end_idx:
            path = []
            cur = u
            while cur in prev:
                path.append(cur)
                cur = prev[cur]
            path.append(start_idx)
            path.reverse()
            return path
        if g > dist.get(u, 1e18):
            continue
        for v, w in adj[u]:
            ng = g + w
            if ng < dist.get(v, 1e18):
                dist[v] = ng
                prev[v] = u
                h = math.hypot(coords[v][0] - ex, coords[v][1] - ez)
                heapq.heappush(pq, (ng + h, ng, v))
    return [start_idx, end_idx]


def build_world():
    nodes, ways, relations = fetch_osm_tiles()
    dtm = fetch_dtm()

    min_x, max_x = dtm["minX"], dtm["maxX"]
    min_z, max_z = dtm["minZ"], dtm["maxZ"]

    def in_bounds(x: float, z: float, pad: float = 40.0) -> bool:
        return (min_x - pad) <= x <= (max_x + pad) and (min_z - pad) <= z <= (max_z + pad)

    # 1. Buildings (from multipolygon relations first, then standalone ways)
    buildings = []
    used_building_ways: set[str] = set()

    for rid, (members, tags) in relations.items():
        if "building" not in tags and "building:part" not in tags:
            continue
        if tags.get("type") != "multipolygon":
            continue
        outer_wids = [ref for mtype, ref, role in members if mtype == "way" and role in ("outer", "")]
        inner_wids = [ref for mtype, ref, role in members if mtype == "way" and role == "inner"]
        used_building_ways.update(outer_wids)
        used_building_ways.update(inner_wids)

        outers = stitch_ways(outer_wids, ways, nodes)
        inners = stitch_ways(inner_wids, ways, nodes)
        name = tags.get("name") or tags.get("addr:housename") or ""
        for idx, poly in enumerate(outers):
            cx, cz = poly_centroid(poly)
            if not in_bounds(cx, cz, 20.0):
                continue
            holes = [h for h in inners if point_in_poly(h[0][0], h[0][1], poly)]
            style, h, levels, roof = classify_building(name, tags, cx, cz)
            lm = detect_landmark(name, cx, cz)
            b = {
                "id": f"r{rid}_{idx}",
                "poly": [[p[0], p[1]] for p in poly],
                "height": h,
                "levels": levels,
                "roof": roof,
                "style": style,
                "cx": cx,
                "cz": cz,
            }
            if name:
                b["name"] = name
            if holes:
                b["holes"] = [[[p[0], p[1]] for p in hl] for hl in holes]
            min_h = parse_float(tags.get("min_height"))
            if min_h and min_h > 0.5:
                b["minHeight"] = round(min_h, 1)
            if lm:
                b["landmark"] = lm
            if tags.get("roof:colour"):
                b["roofColour"] = tags["roof:colour"]
            if tags.get("building:colour"):
                b["wallColour"] = tags["building:colour"]
            if tags.get("roof:material"):
                b["roofMaterial"] = tags["roof:material"]
            buildings.append(b)

    for wid, (nds, tags) in ways.items():
        if wid in used_building_ways:
            continue
        if "building" not in tags and "building:part" not in tags:
            continue
        if len(nds) < 4:
            continue
        pts = [latlon_to_xz(nodes[nid][0], nodes[nid][1]) for nid in nds if nid in nodes]
        pts = simplify_ring(pts)
        if len(pts) < 3 or abs(poly_area(pts)) < 14.0:
            continue
        cx, cz = poly_centroid(pts)
        if not in_bounds(cx, cz, 20.0):
            continue
        name = tags.get("name") or tags.get("addr:housename") or ""
        style, h, levels, roof = classify_building(name, tags, cx, cz)
        lm = detect_landmark(name, cx, cz)
        b = {
            "id": f"w{wid}",
            "poly": [[p[0], p[1]] for p in pts],
            "height": h,
            "levels": levels,
            "roof": roof,
            "style": style,
            "cx": cx,
            "cz": cz,
        }
        if name:
            b["name"] = name
        min_h = parse_float(tags.get("min_height"))
        if min_h and min_h > 0.5:
            b["minHeight"] = round(min_h, 1)
        if lm:
            b["landmark"] = lm
        if tags.get("roof:colour"):
            b["roofColour"] = tags["roof:colour"]
        if tags.get("building:colour"):
            b["wallColour"] = tags["building:colour"]
        if tags.get("roof:material"):
            b["roofMaterial"] = tags["roof:material"]
        buildings.append(b)

    # 2. Roads, footpaths, covered walkways, steps
    roads = []
    ROAD_WIDTH = {
        "expressway": 20.0,
        "primary": 13.0,
        "secondary": 10.5,
        "campus": 8.0,
        "service": 5.2,
        "cycleway": 3.0,
        "covered": 3.4,
        "footway": 2.6,
        "steps": 2.8,
    }
    for wid, (nds, tags) in ways.items():
        hw = tags.get("highway")
        if not hw:
            continue
        if hw in ("motorway", "motorway_link", "trunk", "trunk_link"):
            kind = "expressway"
        elif hw in ("primary", "primary_link"):
            kind = "primary"
        elif hw in ("secondary", "secondary_link", "tertiary", "tertiary_link"):
            kind = "secondary"
        elif hw in ("unclassified", "residential", "living_street"):
            kind = "campus"
        elif hw in ("service", "track"):
            kind = "service"
        elif hw == "steps":
            kind = "steps"
        elif hw == "cycleway":
            kind = "cycleway"
        elif hw in ("footway", "path", "pedestrian"):
            kind = "covered" if tags.get("covered") in ("yes", "roof", "arcade") else "footway"
        else:
            continue

        pts = [latlon_to_xz(nodes[nid][0], nodes[nid][1]) for nid in nds if nid in nodes]
        if len(pts) < 2:
            continue
        if not any(in_bounds(p[0], p[1], 10.0) for p in pts):
            continue
        # Simplify consecutive close points
        simp = [pts[0]]
        for p in pts[1:-1]:
            if math.hypot(p[0] - simp[-1][0], p[1] - simp[-1][1]) >= 1.5:
                simp.append(p)
        simp.append(pts[-1])
        if len(simp) < 2:
            continue

        r = {
            "id": f"w{wid}",
            "kind": kind,
            "pts": [[p[0], p[1]] for p in simp],
            "width": ROAD_WIDTH[kind],
        }
        if tags.get("name"):
            r["name"] = tags["name"]
        if tags.get("bridge") in ("yes", "viaduct", "covered"):
            r["bridge"] = True
        if tags.get("tunnel") in ("yes", "building_passage"):
            r["tunnel"] = True
        roads.append(r)

    # 3. Landuse: grass, forest, parks, sports pitches/tennis/basketball, tracks, water, pools, plazas, parking
    landuse = []

    def classify_landuse(tags: dict) -> str | None:
        lu = tags.get("landuse", "")
        le = tags.get("leisure", "")
        nat = tags.get("natural", "")
        am = tags.get("amenity", "")
        sp = tags.get("sport", "")
        sf = tags.get("surface", "")
        if le == "swimming_pool" or sp == "swimming":
            return "pool"
        if nat == "water" or lu in ("reservoir", "basin"):
            return "water"
        if le == "track":
            return "track"
        if le in ("pitch", "stadium", "sports_centre", "playground"):
            if "tennis" in sp:
                return "tennis"
            if "basketball" in sp or "netball" in sp or "volleyball" in sp:
                return "basketball"
            return "pitch"
        if nat in ("wood", "scrub") or lu == "forest":
            return "forest"
        if le in ("park", "garden", "common", "recreation_ground") or lu in ("grass", "meadow", "village_green", "recreation_ground") or nat == "grassland":
            return "grass"
        if (tags.get("highway") == "pedestrian" and (tags.get("area") == "yes" or tags.get("type") == "multipolygon")) or sf in ("paving_stones", "concrete", "paved"):
            if am == "parking" or lu == "parking":
                return "parking"
            if "highway" in tags and tags.get("area") != "yes" and tags.get("type") != "multipolygon":
                return None
            return "plaza"
        if am == "parking" or lu == "parking":
            return "parking"
        return None

    used_lu_ways: set[str] = set()
    # 3a. Multipolygon landuse relations (real SRC/UTown running tracks with inner field holes, pedestrian plazas, forests, carparks)
    for rid, (members, tags) in relations.items():
        if "building" in tags or "building:part" in tags:
            continue
        if tags.get("type") != "multipolygon":
            continue
        kind = classify_landuse(tags)
        if not kind:
            continue
        outer_wids = [ref for mtype, ref, role in members if mtype == "way" and role in ("outer", "")]
        inner_wids = [ref for mtype, ref, role in members if mtype == "way" and role == "inner"]
        used_lu_ways.update(outer_wids)
        used_lu_ways.update(inner_wids)
        outers = stitch_ways(outer_wids, ways, nodes)
        inners = stitch_ways(inner_wids, ways, nodes)
        for poly in outers:
            if abs(poly_area(poly)) < 20.0:
                continue
            cx, cz = poly_centroid(poly)
            if not in_bounds(cx, cz, 50.0):
                continue
            holes = [h for h in inners if point_in_poly(h[0][0], h[0][1], poly)]
            item = {"kind": kind, "poly": [[p[0], p[1]] for p in poly]}
            if holes:
                item["holes"] = [[[p[0], p[1]] for p in hl] for hl in holes]
            if tags.get("name"):
                item["name"] = tags["name"]
            landuse.append(item)

    # 3b. Standalone closed landuse ways
    for wid, (nds, tags) in ways.items():
        if wid in used_lu_ways or "building" in tags or len(nds) < 4 or nds[0] != nds[-1]:
            continue
        kind = classify_landuse(tags)
        if not kind:
            continue
        pts = [latlon_to_xz(nodes[nid][0], nodes[nid][1]) for nid in nds if nid in nodes]
        pts = simplify_ring(pts, eps=0.6)
        if len(pts) < 3 or abs(poly_area(pts)) < 20.0:
            continue
        cx, cz = poly_centroid(pts)
        if not in_bounds(cx, cz, 50.0):
            continue
        item = {"kind": kind, "poly": [[p[0], p[1]] for p in pts]}
        if tags.get("name"):
            item["name"] = tags["name"]
        landuse.append(item)

    # Ensure UTown Town Green is explicitly present & crisp even if tagged differently in OSM
    tg_cx, tg_cz = latlon_to_xz(1.30465, 103.77315)
    landuse.append({
        "kind": "grass",
        "name": "UTown Town Green",
        "poly": [
            [round(tg_cx - 56, 2), round(tg_cz - 46, 2)],
            [round(tg_cx + 52, 2), round(tg_cz - 40, 2)],
            [round(tg_cx + 46, 2), round(tg_cz + 52, 2)],
            [round(tg_cx - 58, 2), round(tg_cz + 46, 2)],
        ],
    })

    # 4. Trees: real OSM trees + procedural tropical canopy in forests/parks/campus verges
    rng = random.Random(202605)
    # Build quick spatial index of building bboxes to keep trees outside buildings
    b_boxes = []
    for b in buildings:
        xs = [p[0] for p in b["poly"]]
        zs = [p[1] for p in b["poly"]]
        b_boxes.append((min(xs) - 2.5, max(xs) + 2.5, min(zs) - 2.5, max(zs) + 2.5, b["poly"]))

    b_grid: dict[tuple[int, int], list[int]] = defaultdict(list)
    for idx, (x0, x1, z0, z1, _) in enumerate(b_boxes):
        for gx in range(int(x0 // 40), int(x1 // 40) + 1):
            for gz in range(int(z0 // 40), int(z1 // 40) + 1):
                b_grid[(gx, gz)].append(idx)

    # Road segments grid to keep trees off roads
    r_grid: dict[tuple[int, int], list[tuple[float, float, float, float, float]]] = defaultdict(list)
    for r in roads:
        pad = r["width"] * 0.65 + 2.5
        pts = r["pts"]
        for i in range(len(pts) - 1):
            x0, z0 = pts[i]
            x1, z1 = pts[i + 1]
            for gx in range(int((min(x0, x1) - pad) // 40), int((max(x0, x1) + pad) // 40) + 1):
                for gz in range(int((min(z0, z1) - pad) // 40), int((max(z0, z1) + pad) // 40) + 1):
                    r_grid[(gx, gz)].append((x0, z0, x1, z1, pad))

    def dist_seg(px, pz, x0, z0, x1, z1) -> float:
        dx, dz = x1 - x0, z1 - z0
        l2 = dx * dx + dz * dz
        if l2 < 1e-6:
            return math.hypot(px - x0, pz - z0)
        t = max(0.0, min(1.0, ((px - x0) * dx + (pz - z0) * dz) / l2))
        return math.hypot(px - (x0 + t * dx), pz - (z0 + t * dz))

    def is_clear_for_tree(x: float, z: float) -> bool:
        if not (min_x + 15 <= x <= max_x - 15 and min_z + 15 <= z <= max_z - 15):
            return False
        # Keep UTown Town Green open lawn
        if abs(x - tg_cx) < 55 and abs(z - tg_cz) < 48:
            return False
        gx, gz = int(x // 40), int(z // 40)
        for idx in b_grid.get((gx, gz), ()):
            x0, x1, z0, z1, poly = b_boxes[idx]
            if x0 <= x <= x1 and z0 <= z <= z1:
                return False
        for x0, z0, x1, z1, pad in r_grid.get((gx, gz), ()):
            if dist_seg(x, z, x0, z0, x1, z1) < pad:
                return False
        return True

    trees: list[list[float]] = []
    tree_cell: set[tuple[int, int]] = set()

    def try_add_tree(x: float, z: float, rad: float, species: int):
        ck = (int(x // 7), int(z // 7))
        if ck in tree_cell:
            return
        if not is_clear_for_tree(x, z):
            return
        tree_cell.add(ck)
        trees.append([round(x, 1), round(z, 1), round(rad, 1), species])

    # Real OSM trees
    for nid, (lat, lon, tags) in nodes.items():
        if tags.get("natural") == "tree":
            x, z = latlon_to_xz(lat, lon)
            sp_tag = (tags.get("species") or tags.get("leaf_type") or "").lower()
            species = 1 if "palm" in sp_tag else (0 if rng.random() < 0.45 else 2)
            rad = rng.uniform(3.2, 6.2) if species != 1 else rng.uniform(2.5, 4.0)
            try_add_tree(x, z, rad, species)

    # Fill OSM forest & park polygons with lush Singapore tropical canopy
    for lu in landuse:
        if lu["kind"] not in ("forest", "grass"):
            continue
        if lu.get("name") == "UTown Town Green":
            continue
        poly = [(p[0], p[1]) for p in lu["poly"]]
        area = abs(poly_area(poly))
        if area < 150:
            continue
        xs = [p[0] for p in poly]
        zs = [p[1] for p in poly]
        x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
        density = 1 / 190.0 if lu["kind"] == "forest" else 1 / 900.0
        target = min(450, int(area * density))
        for _ in range(target * 2):
            if len(trees) >= 4800:
                break
            tx = rng.uniform(x0, x1)
            tz = rng.uniform(z0, z1)
            if point_in_poly(tx, tz, poly):
                sp = rng.choices([0, 1, 2, 3, 4], weights=[40, 18, 30, 8, 4])[0]
                rad = rng.uniform(4.0, 7.5) if sp == 0 else (rng.uniform(2.4, 3.8) if sp == 1 else rng.uniform(3.0, 5.5))
                try_add_tree(tx, tz, rad, sp)

    # Scatter iconic roadside rain trees & palms along campus avenues
    for r in roads:
        if r["kind"] not in ("campus", "secondary", "primary"):
            continue
        pts = r["pts"]
        off = r["width"] * 0.5 + 4.8
        for i in range(len(pts) - 1):
            x0, z0 = pts[i]
            x1, z1 = pts[i + 1]
            d = math.hypot(x1 - x0, z1 - z0)
            if d < 18:
                continue
            nx, nz = -(z1 - z0) / d, (x1 - x0) / d
            steps = int(d // 22)
            for s in range(steps):
                t = (s + 0.5) / max(1, steps)
                bx = x0 + (x1 - x0) * t
                bz = z0 + (z1 - z0) * t
                for side in (-1, 1):
                    if rng.random() < 0.65:
                        sp = 0 if rng.random() < 0.55 else (1 if rng.random() < 0.55 else 4)
                        rad = rng.uniform(4.2, 6.8) if sp == 0 else rng.uniform(2.6, 4.2)
                        try_add_tree(bx + nx * off * side, bz + nz * off * side, rad, sp)

    # Fill remaining green campus/ridge slopes with lush tropical canopy (skipping built & road areas)
    for _ in range(3800):
        if len(trees) >= 2600:
            break
        tx = rng.uniform(min_x + 25, max_x - 25)
        tz = rng.uniform(min_z + 25, max_z - 25)
        sp = rng.choices([0, 1, 2, 3, 4], weights=[42, 16, 28, 8, 6])[0]
        rad = rng.uniform(4.2, 7.6) if sp == 0 else (rng.uniform(2.5, 4.0) if sp == 1 else rng.uniform(3.2, 5.8))
        try_add_tree(tx, tz, rad, sp)

    # 5. Bus stops & real road-routed ISB loops (A1, A2, D1, D2)
    bus_stops = []
    stop_xz: dict[str, tuple[float, float]] = {}
    for st in ISB_STOPS:
        x, z = latlon_to_xz(st["lat"], st["lon"])
        stop_xz[st["id"]] = (x, z)
        bus_stops.append({
            "id": st["id"],
            "name": st["name"],
            "code": st["code"],
            "x": x,
            "z": z,
            "routes": st["routes"],
        })

    drive_roads = [r for r in roads if r["kind"] in ("primary", "secondary", "campus", "service")]
    g_coords, g_adj = build_road_graph(drive_roads)

    def nearest_road_node(x: float, z: float) -> int:
        best_i, best_d = 0, 1e18
        for i, (cx, cz) in enumerate(g_coords):
            d = (cx - x) ** 2 + (cz - z) ** 2
            if d < best_d:
                best_d = d
                best_i = i
        return best_i

    stop_nodes = {sid: nearest_road_node(x, z) for sid, (x, z) in stop_xz.items()}
    stop_name_map = {st["id"]: st["name"] for st in ISB_STOPS}

    bus_routes = []
    for rdef in ISB_ROUTE_DEFS:
        seq = rdef["stop_seq"]
        full_pts: list[list[float]] = []
        stop_markers = []
        for i in range(len(seq) - 1):
            s0, s1 = seq[i], seq[i + 1]
            seg = shortest_path(g_coords, g_adj, stop_nodes[s0], stop_nodes[s1])
            stop_markers.append({
                "stopId": s0,
                "name": stop_name_map[s0],
                "ptIdx": len(full_pts),
            })
            for k, idx in enumerate(seg):
                if k == 0 and full_pts:
                    continue
                px, pz = g_coords[idx]
                full_pts.append([round(px, 1), round(pz, 1)])
        bus_routes.append({
            "id": rdef["id"],
            "name": rdef["name"],
            "color": rdef["color"],
            "pts": full_pts,
            "stops": stop_markers,
        })

    # 6. Canteens & Areas
    canteens = []
    for c in NUS_CANTEENS:
        x, z = latlon_to_xz(c["lat"], c["lon"])
        canteens.append({
            "id": c["id"],
            "name": c["name"],
            "area": c["area"],
            "tagline": c["tagline"],
            "x": x,
            "z": z,
            "radius": c["radius"],
        })

    def sample_dtm(x: float, z: float) -> float:
        u = max(0.0, min(1.0, (x - min_x) / (max_x - min_x))) * (dtm["cols"] - 1)
        v = max(0.0, min(1.0, (z - min_z) / (max_z - min_z))) * (dtm["rows"] - 1)
        c0 = min(dtm["cols"] - 2, int(u))
        r0 = min(dtm["rows"] - 2, int(v))
        fx, fz = u - c0, v - r0
        el = dtm["elevs"]
        cols = dtm["cols"]
        h00 = el[r0 * cols + c0]
        h10 = el[r0 * cols + c0 + 1]
        h01 = el[(r0 + 1) * cols + c0]
        h11 = el[(r0 + 1) * cols + c0 + 1]
        return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz

    areas = []
    for a in NUS_AREAS:
        x, z = latlon_to_xz(a["lat"], a["lon"])
        gy = sample_dtm(x, z)
        item = {
            "id": a["id"],
            "name": a["name"],
            "subtitle": a["subtitle"],
            "x": x,
            "z": z,
            "radius": a["radius"],
            "priority": a["priority"],
            "teleport": [x, z],
        }
        if "flyover_offset" in a:
            ox, oy, oz = a["flyover_offset"]
            item["flyover"] = {
                "pos": [round(x + ox, 1), round(gy + oy, 1), round(z + oz, 1)],
                "look": [round(x, 1), round(gy + 12, 1), round(z, 1)],
            }
        areas.append(item)

    world = {
        "v": 1,
        "origin": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON, "elevBase": dtm["elevBase"]},
        "bounds": {"minX": min_x, "maxX": max_x, "minZ": min_z, "maxZ": max_z},
        "dtm": {
            "cols": dtm["cols"],
            "rows": dtm["rows"],
            "minX": dtm["minX"],
            "maxX": dtm["maxX"],
            "minZ": dtm["minZ"],
            "maxZ": dtm["maxZ"],
            "elevs": dtm["elevs"],
        },
        "buildings": buildings,
        "roads": roads,
        "landuse": landuse,
        "trees": trees,
        "busStops": bus_stops,
        "busRoutes": bus_routes,
        "canteens": canteens,
        "areas": areas,
    }

    raw = json.dumps(world, separators=(",", ":")).encode("utf-8")
    out_gz = OUT_DIR / "world.json.gz"
    out_json = OUT_DIR / "world.json"
    with gzip.open(out_gz, "wb", compresslevel=9) as f:
        f.write(raw)
    out_json.write_bytes(raw)

    print(
        f"[WORLD] Built {len(buildings)} buildings, {len(roads)} roads, {len(landuse)} landuse, "
        f"{len(trees)} trees, {len(bus_stops)} stops, {len(bus_routes)} ISB routes, {len(canteens)} canteens",
        flush=True,
    )
    print(f"[WORLD] Raw: {len(raw)/1024:.1f} KB, Gzipped: {out_gz.stat().st_size/1024:.1f} KB", flush=True)
    # Print detected landmarks for verification
    lms = [(b["landmark"], b.get("name"), b["cx"], b["cz"], b["height"]) for b in buildings if b.get("landmark")]
    print(f"[WORLD] Detected {len(lms)} landmark buildings:", lms[:20], flush=True)


if __name__ == "__main__":
    build_world()
