#!/usr/bin/env python3
"""Pull the current OSM tags of every driveable way in the base world (expressway / primary / secondary /
campus / service kinds) and write the ones the world builder can use to scripts/data/osm_roads.json
(applied by enrich_world.py apply_osm_roads).

Kept per way: highway, lanes, lanes:forward / lanes:backward (as lanesFwd / lanesBwd, two-way ways), width
(metres, when tagged), oneway ("yes" / "-1"), layer, service (driveway / parking_aisle / alley ..., service ways). Source: OSM API 0.6
/ways (ODbL, (c) OpenStreetMap contributors).

Usage: python3 scripts/fetch_osm_roads.py
"""
from __future__ import annotations

import datetime as dt
import gzip
import json
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "scripts" / "data" / "world_osm_base.json.gz"
OUT = ROOT / "scripts" / "data" / "osm_roads.json"
KINDS = {"expressway", "primary", "secondary", "campus", "service"}


def num(v: str | None) -> float | None:
    if not v:
        return None
    try:
        return float(v.strip().rstrip("m").strip())
    except ValueError:
        return None


def main() -> None:
    with gzip.open(BASE, "rt") as f:
        world = json.load(f)
    ids = [r["id"][1:] for r in world["roads"] if r["kind"] in KINDS]
    ways: dict[str, dict] = {}
    for i in range(0, len(ids), 100):
        url = "https://api.openstreetmap.org/api/0.6/ways?ways=" + ",".join(ids[i : i + 100])
        req = urllib.request.Request(url, headers={"User-Agent": "nus-simulator-build/1.0"})
        try:
            body = urllib.request.urlopen(req, timeout=60).read()
        except Exception as e:  # a deleted way 404s the whole batch: fall back to one by one
            print(f"[roads] batch {i} failed ({e}); fetching singly")
            body = b"<osm>"
            for wid in ids[i : i + 100]:
                try:
                    one = urllib.request.urlopen(urllib.request.Request(
                        f"https://api.openstreetmap.org/api/0.6/way/{wid}",
                        headers={"User-Agent": "nus-simulator-build/1.0"}), timeout=60).read()
                    body += ET.tostring(ET.fromstring(one).find("way"))
                except Exception:
                    pass
            body += b"</osm>"
        root = ET.fromstring(body)
        for w in root.findall("way"):
            tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
            rec: dict = {}
            if tags.get("highway"):
                rec["highway"] = tags["highway"]
            ln = tags.get("lanes", "").strip()
            if ln.isdigit() and 0 < int(ln) <= 8:
                rec["lanes"] = int(ln)
            for key, out_key in (("lanes:forward", "lanesFwd"), ("lanes:backward", "lanesBwd")):
                v = tags.get(key, "").strip()
                if v.isdigit() and 0 < int(v) <= 8:
                    rec[out_key] = int(v)
            wd = num(tags.get("width"))
            if wd and 2 <= wd <= 40:
                rec["width"] = wd
            if tags.get("oneway") in ("yes", "-1"):
                rec["oneway"] = tags["oneway"]
            if tags.get("service"):
                rec["service"] = tags["service"]
            ly = tags.get("layer", "").strip()
            if ly.lstrip("-").isdigit() and ly != "0":
                rec["layer"] = int(ly)
            if rec:
                ways["w" + w.get("id")] = rec
        time.sleep(1)
    out = {
        "_source": "OSM API 0.6 /ways, (c) OpenStreetMap contributors, ODbL",
        "_fetched": dt.date.today().isoformat(),
        "_note": "Driveable ways only. Written by scripts/fetch_osm_roads.py; enrich_world.py sizes expressway-kind "
        "ways from lanes / width.",
        "ways": dict(sorted(ways.items())),
    }
    OUT.write_text(json.dumps(out, indent=0, separators=(",", ":")) + "\n")
    print(f"[roads] {len(ids)} driveable ways, {len(ways)} with tags -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
