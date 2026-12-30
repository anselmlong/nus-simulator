#!/usr/bin/env python3
"""Street-level photos from KartaView (CC BY-SA 4.0, api.kartaview.org; most NUS-area drives are 2022-23
360-degree panoramas, 13000 x 6500 equirectangular, heading at the image centre).

  python3 scripts/kartaview.py near X Z [RADIUS]          list photos near world point (x east, z south, metres)
  python3 scripts/kartaview.py band PHOTO_ID OUT.jpg       save the road band of a panorama (just below the horizon,
                                                           full 360 degrees, 2000 x 223) or a 1400 px copy of a flat photo
  python3 scripts/kartaview.py full PHOTO_ID OUT.jpg       save the whole image
  python3 scripts/kartaview.py ruler PHOTO_ID OUT.jpg [H] [YAW] [back]
                                                           forward (or back) 150-degree view of a panorama with ground
                                                           lines drawn parallel to the heading (+ YAW deg) at 1-5 m
                                                           lateral offsets (white 1, red 2, orange 3, magenta 4, blue 5,
                                                           thin lines at the halves) for a camera H m above the road
                                                           (default 2.2): read kerb-to-kerb widths off the lines.
  python3 scripts/kartaview.py plan PHOTO_ID OUT.jpg [H] [YAW] [AHEAD] [SIDE]
                                                           top-down ground plan of a panorama (camera at the centre,
                                                           heading + YAW up, AHEAD m ahead and behind, default 30,
                                                           SIDE m either side, default 10, 20 px/m) with a 1 m grid
                                                           (5 m lines brighter): read lengths of road markings along
                                                           the road. Flat-road assumption; past ~15 m the scale and
                                                           the smearing of raised objects get poor.

Camera height: the 2023-03-09 drive (sequence 8326889, 2560 x 1440 source, vFoV 84 deg, roof-mounted, hood in view)
reads H ~2.2 m +- 0.2 (one lamp-post triangulation from GPS spacing gave 2.45 m, a sign post 1.8 m, and Clementi Road's
kerb lane read as 3.5-3.7 m gives 2.1-2.2 m), so widths read with the ruler are +-10% (low-medium confidence). The
horizon is taken at the image's centre row; check it against the vanishing point of a straight road. Other drives
(other sequences / cameras) need their own height check before their widths are used.

The storageN.openstreetcam.org hosts in the API's file urls are unreachable; the cdn.kartaview.org urls
(imageProcUrl) work. Cite photos as "KartaView <id> (<shot date>)". Read the photos; don't copy them into the repo.
"""
import io
import json
import math
import sys
import urllib.request

ORIGIN_LAT, ORIGIN_LON = 1.2966, 103.7764  # scripts/build_world.py
M_LAT = 111320.0
M_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))
API = "https://api.kartaview.org/2.0/photo/"


def to_latlon(x: float, z: float) -> tuple[float, float]:
    return ORIGIN_LAT - z / M_LAT, ORIGIN_LON + x / M_LON


def to_xz(lat: float, lon: float) -> tuple[float, float]:
    return (lon - ORIGIN_LON) * M_LON, -(lat - ORIGIN_LAT) * M_LAT


def get_json(url: str) -> dict:
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "campus-map-fetch/1.0"}), timeout=60))


def near(x: float, z: float, radius: float = 30, n: int = 50) -> list[dict]:
    lat, lon = to_latlon(x, z)
    data = get_json(f"{API}?lat={lat:.6f}&lng={lon:.6f}&radius={radius:g}&itemsPerPage={n}")["result"]["data"]
    out = []
    for p in data:
        px, pz = to_xz(float(p["lat"]), float(p["lng"]))
        out.append({"id": p["id"], "x": round(px, 1), "z": round(pz, 1), "heading": p.get("heading"),
                    "date": (p.get("shotDate") or p.get("dateAdded") or "")[:10], "projection": p.get("projection"),
                    "osmWay": p.get("wayId"), "url": p.get("imageProcUrl")})
    return out


def image(photo_id: str):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    p = get_json(f"{API}{photo_id}")["result"]["data"]
    raw = urllib.request.urlopen(urllib.request.Request(p["imageProcUrl"], headers={"User-Agent": "campus-map-fetch/1.0"}), timeout=120).read()
    return Image.open(io.BytesIO(raw)), p


def ruler(im, h: float = 2.2, yaw: float = 0.0, back: bool = False):
    """Equirectangular panorama -> 150 x 48 degree crop around the heading (+ yaw, or behind) with ground lines at
    lateral offsets 1-5 m for a camera h m above a flat road (horizon at the centre row)."""
    from PIL import Image, ImageDraw
    W, H = im.size
    c0 = yaw + (180 if back else 0)
    ry = lambda e: (0.5 - e / 180) * H
    x0 = int((((c0 - 75) / 360 + 0.5) % 1) * W)
    w = int(150 * W / 360)
    y0, y1 = int(ry(6)), int(ry(-42))
    crop = Image.new("RGB", (w, y1 - y0))
    if x0 + w <= W:
        crop.paste(im.crop((x0, y0, x0 + w, y1)), (0, 0))
    else:
        crop.paste(im.crop((x0, y0, W, y1)), (0, 0))
        crop.paste(im.crop((0, y0, x0 + w - W, y1)), (W - x0, 0))
    d = ImageDraw.Draw(crop)
    d.line((0, ry(0) - y0, w, ry(0) - y0), fill=(0, 255, 255), width=4)
    cols = {1: (255, 255, 255), 2: (255, 0, 0), 3: (255, 150, 0), 4: (255, 0, 255), 5: (0, 120, 255)}
    for D in (1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5):
        for sgn in (-1, 1):
            pts = []
            for f10 in range(2, 400):
                f = f10 / 10.0
                dep = math.degrees(math.atan(h / math.hypot(f, D)))
                if dep <= 42:
                    pts.append(((math.degrees(math.atan2(sgn * D, f)) + 75) * W / 360, ry(-dep) - y0))
            whole = D == int(D)
            if len(pts) > 1:
                d.line(pts, fill=cols[int(D)] if whole else (180, 255, 180), width=5 if whole else 2)
    return crop.resize((crop.width * 3 // 10, crop.height * 3 // 10))


def plan(im, h: float = 2.2, yaw: float = 0.0, ahead: float = 30.0, side: float = 10.0, ppm: int = 20):
    """Equirectangular panorama -> top-down view of the ground plane (flat road at h m below the camera)."""
    import numpy as np
    from PIL import Image, ImageDraw
    a = np.asarray(im.convert("RGB"))
    H, W = a.shape[:2]
    ys = np.arange(int(2 * ahead * ppm)) / ppm - ahead      # forward metres, top row = +ahead
    xs = np.arange(int(2 * side * ppm)) / ppm - side        # lateral metres, right positive
    L, F = np.meshgrid(xs, -ys)
    az = np.degrees(np.arctan2(L, F)) + yaw
    dep = np.degrees(np.arctan2(h, np.hypot(F, L)))
    cx = (((az / 360 + 0.5) % 1) * W).astype(int).clip(0, W - 1)
    cy = ((0.5 + dep / 180) * H).astype(int).clip(0, H - 1)
    out = Image.fromarray(a[cy, cx])
    d = ImageDraw.Draw(out)
    for m in range(-int(ahead), int(ahead) + 1):
        y = (ahead - m) * ppm
        d.line((0, y, out.width, y), fill=(0, 255, 255) if m % 5 == 0 else (0, 110, 110), width=2 if m % 5 == 0 else 1)
    for m in range(-int(side), int(side) + 1):
        x = (m + side) * ppm
        d.line((x, 0, x, out.height), fill=(255, 0, 255) if m % 5 == 0 else (110, 0, 110), width=2 if m % 5 == 0 else 1)
    return out


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "near":
        r = float(sys.argv[4]) if len(sys.argv) > 4 else 30
        for p in near(float(sys.argv[2]), float(sys.argv[3]), r):
            print(json.dumps({k: v for k, v in p.items() if k != "url"}))
    elif cmd in ("band", "full"):
        im, p = image(sys.argv[2])
        if cmd == "band":
            if p.get("projection") == "SPHERE":
                im = im.crop((0, im.height // 2, im.width, int(im.height * 0.723))).resize((2000, 223))
            else:
                im.thumbnail((1400, 1400))
        im.convert("RGB").save(sys.argv[3], quality=88)
        print(sys.argv[3], (p.get("shotDate") or "")[:10], p.get("projection"))
    elif cmd == "ruler":
        im, p = image(sys.argv[2])
        h = float(sys.argv[4]) if len(sys.argv) > 4 else 2.2
        yaw = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
        ruler(im.convert("RGB"), h, yaw, len(sys.argv) > 6 and sys.argv[6] == "back").save(sys.argv[3], quality=88)
        print(sys.argv[3], (p.get("shotDate") or "")[:10], p.get("projection"), f"h={h} yaw={yaw}")
    elif cmd == "plan":
        im, p = image(sys.argv[2])
        f = [float(v) for v in sys.argv[4:8]]
        h, yaw, ahead, side = f + [2.2, 0.0, 30.0, 10.0][len(f):]
        plan(im, h, yaw, ahead, side).save(sys.argv[3], quality=88)
        print(sys.argv[3], (p.get("shotDate") or "")[:10], p.get("projection"), f"h={h} yaw={yaw}")
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
