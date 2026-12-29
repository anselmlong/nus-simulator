#!/usr/bin/env python3
"""Which driveable OSM ways run through or under a building: writes scripts/data/passages.json, applied by enrich_world.py
apply_passages. Kept per way: tunnel, covered, layer and maxheight. Source: Overpass API ((c) OpenStreetMap contributors,
ODbL).

Usage: python3 scripts/fetch_osm_passages.py
"""
from __future__ import annotations

import datetime as dt
import gzip
import json
import urllib.parse
import urllib.request
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"
KINDS = {"expressway", "primary", "secondary", "campus", "service"}
KEYS = ("tunnel", "covered", "layer", "maxheight")
QUERY = '[out:json][timeout:120];way["highway"][~"^(tunnel|covered)$"~"."](1.28814,103.76780,1.30929,103.78781);out tags;'


def main() -> None:
    with gzip.open(DATA / "world_osm_base.json.gz", "rt") as f:
        ours = {r["id"] for r in json.load(f)["roads"] if r["kind"] in KINDS}
    req = urllib.request.Request("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": QUERY}).encode(),
                                 headers={"User-Agent": "campus-map-fetch/1.0"})
    found = json.load(urllib.request.urlopen(req, timeout=180))["elements"]
    ways = {f"w{e['id']}": {k: e["tags"][k] for k in KEYS if k in e["tags"]} for e in found}
    ways = {k: v for k, v in sorted(ways.items()) if k in ours and {v.get("tunnel"), v.get("covered")} - {None, "no"}}
    out = {"_source": "Overpass API, (c) OpenStreetMap contributors, ODbL", "_fetched": dt.date.today().isoformat(),
           "_note": "Written by scripts/fetch_osm_passages.py. road_overrides.json passages adds to it and corrects it.", "ways": ways}
    (DATA / "passages.json").write_text(json.dumps(out, indent=1) + "\n")
    print(f"[passages] {len(ways)} ways")


if __name__ == "__main__":
    main()
