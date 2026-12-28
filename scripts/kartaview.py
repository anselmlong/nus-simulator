#!/usr/bin/env python3
"""Street-level photos from KartaView (CC BY-SA 4.0, api.kartaview.org; most NUS-area drives are 2022-23
360-degree panoramas, 13000 x 6500 equirectangular, heading at the image centre).

  python3 scripts/kartaview.py near X Z [RADIUS]          list photos near world point (x east, z south, metres)
  python3 scripts/kartaview.py band PHOTO_ID OUT.jpg       save the road band of a panorama (just below the horizon,
                                                           full 360 degrees, 2000 x 223) or a 1400 px copy of a flat photo
  python3 scripts/kartaview.py full PHOTO_ID OUT.jpg       save the whole image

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
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
