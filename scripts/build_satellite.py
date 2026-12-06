#!/usr/bin/env python3
"""
Fetches real Esri World Imagery zoom-18 satellite orthophoto tiles (~0.55m/px)
covering NUS Kent Ridge + UTown and reprojects them with exact 1:1 GPS alignment
into a 4x4 grid of 1024x1024 crisp terrain textures in public/data/sat/tile_{r}_{c}.jpg
(4096x4096 total resolution across the 2.3x2.4 km campus!).
"""
import concurrent.futures
import json
import math
import urllib.request
from pathlib import Path
from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "scripts" / "cache" / "sat_z18"
OUT_DIR = ROOT / "public" / "data" / "sat"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)

WORLD_JSON = ROOT / "public" / "data" / "world.json"
ZOOM = 18
GRID_N = 4
TILE_OUT = 1024  # 4 x 1024 = 4096 x 4096 crisp satellite orthophoto


def latlon_to_merc_px(lat: float, lon: float, z: int) -> tuple[float, float]:
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n * 256.0
    lat_r = math.radians(lat)
    y = (1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0 * n * 256.0
    return x, y


def fetch_tile(args: tuple[int, int]) -> tuple[int, int, Path]:
    tx, ty = args
    p = CACHE_DIR / f"{ZOOM}_{tx}_{ty}.jpg"
    if p.exists() and p.stat().st_size > 500:
        return tx, ty, p
    url = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{ZOOM}/{ty}/{tx}"
    req = urllib.request.Request(url, headers={"User-Agent": "nus-simulator/1.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                p.write_bytes(r.read())
            return tx, ty, p
        except Exception:
            if attempt == 2:
                raise
    return tx, ty, p


def main():
    world = json.loads(WORLD_JSON.read_text())
    origin_lat = world["origin"]["lat"]
    origin_lon = world["origin"]["lon"]
    b = world["bounds"]
    min_x, max_x, min_z, max_z = b["minX"], b["maxX"], b["minZ"], b["maxZ"]

    m_per_deg_lat = 111320.0
    m_per_deg_lon = 111320.0 * math.cos(math.radians(origin_lat))

    # World corners in lat/lon (note: minZ = northernmost maxLat, maxZ = southernmost minLat)
    max_lat = origin_lat - min_z / m_per_deg_lat
    min_lat = origin_lat - max_z / m_per_deg_lat
    min_lon = origin_lon + min_x / m_per_deg_lon
    max_lon = origin_lon + max_x / m_per_deg_lon

    px0, py0 = latlon_to_merc_px(max_lat, min_lon, ZOOM)
    px1, py1 = latlon_to_merc_px(min_lat, max_lon, ZOOM)

    tx0, tx1 = int(px0 // 256), int(px1 // 256)
    ty0, ty1 = int(py0 // 256), int(py1 // 256)

    coords = [(tx, ty) for ty in range(ty0, ty1 + 1) for tx in range(tx0, tx1 + 1)]
    print(f"[SAT] Fetching {len(coords)} Esri World Imagery z{ZOOM} tiles ({tx1-tx0+1}x{ty1-ty0+1})...", flush=True)

    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(fetch_tile, coords))

    mosaic_w = (tx1 - tx0 + 1) * 256
    mosaic_h = (ty1 - ty0 + 1) * 256
    mosaic = Image.new("RGB", (mosaic_w, mosaic_h))
    for tx, ty, p in results:
        im = Image.open(p).convert("RGB")
        mosaic.paste(im, ((tx - tx0) * 256, (ty - ty0) * 256))

    # Crop exact world bounds (sub-pixel aligned to our world.bounds!)
    crop_left = px0 - tx0 * 256.0
    crop_top = py0 - ty0 * 256.0
    crop_right = px1 - tx0 * 256.0
    crop_bottom = py1 - ty0 * 256.0
    cropped = mosaic.crop((
        int(round(crop_left)),
        int(round(crop_top)),
        int(round(crop_right)),
        int(round(crop_bottom)),
    ))

    # Resize cleanly with Lanczos to exact 4096x4096 and gently enhance sunlit clarity/vibrancy
    full_size = GRID_N * TILE_OUT
    full = cropped.resize((full_size, full_size), Image.Resampling.LANCZOS)
    full = ImageEnhance.Contrast(full).enhance(1.06)
    full = ImageEnhance.Color(full).enhance(1.12)
    full = ImageEnhance.Brightness(full).enhance(1.05)

    total_bytes = 0
    for r in range(GRID_N):
        for c in range(GRID_N):
            box = (c * TILE_OUT, r * TILE_OUT, (c + 1) * TILE_OUT, (r + 1) * TILE_OUT)
            sub = full.crop(box)
            out_path = OUT_DIR / f"tile_{r}_{c}.jpg"
            sub.save(out_path, "JPEG", quality=84, optimize=True, progressive=True)
            total_bytes += out_path.stat().st_size

    # Also save a crisp preview overview for our inspection
    full.resize((1200, 1200), Image.Resampling.LANCZOS).save(ROOT / "scripts" / "cache" / "sat_overview.jpg", "JPEG", quality=85)
    print(f"[SAT] Saved {GRID_N*GRID_N} tiles ({TILE_OUT}x{TILE_OUT} each, total {total_bytes/1024/1024:.2f} MB)", flush=True)


if __name__ == "__main__":
    main()
