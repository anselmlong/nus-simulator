#!/usr/bin/env python3
"""Pull the current OSM tags of every highway=steps way in the base world and write the ones the
stair builder uses to scripts/data/osm_steps.json (applied by enrich_world.py).

Kept per way: incline (normalised to "up"/"down" along the way's node order, which the base
world keeps: its simplification always keeps the first and last node), step_count, handrail,
conveying (escalators), covered, indoor (indoor=yes) and underground (every level < 0 or
tunnel=yes: drawn nowhere on the surface). Source: OSM API 0.6 /ways (ODbL, (c) OpenStreetMap contributors).

Usage: python3 scripts/fetch_osm_steps.py
Then re-run scripts/audit_osm_steps.py: this rewrites the file without its "_audit" section.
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
OUT = ROOT / "scripts" / "data" / "osm_steps.json"
KEEP = ("incline", "step_count", "handrail", "conveying", "covered", "indoor", "level", "tunnel")


def norm_incline(v: str | None) -> str | None:
    if not v:
        return None
    v = v.strip().lower()
    if v in ("up", "down"):
        return v
    # numeric inclines ("12%", "-8%", "5°"): sign gives the direction
    try:
        n = float(v.rstrip("%°"))
    except ValueError:
        return None
    return "up" if n > 0 else "down" if n < 0 else None


def is_underground(tags: dict) -> bool:
    """Every OSM level below 0 (e.g. "-1;-3", an MRT station flight) or tunnel=yes. layer < 0 alone is
    not enough: it is relative (a flight under a bridge is layer=-1 on the surface)."""
    if tags.get("tunnel") == "yes":
        return True
    lv = tags.get("level", "").replace(",", ";")
    vals = []
    for part in lv.split(";"):
        try:
            vals.append(float(part))
        except ValueError:
            return False
    return bool(vals) and all(v < 0 for v in vals)


def main() -> None:
    with gzip.open(BASE, "rt") as f:
        world = json.load(f)
    ids = [r["id"][1:] for r in world["roads"] if r["kind"] == "steps"]
    ways: dict[str, dict] = {}
    for i in range(0, len(ids), 100):
        url = "https://api.openstreetmap.org/api/0.6/ways?ways=" + ",".join(ids[i : i + 100])
        req = urllib.request.Request(url, headers={"User-Agent": "nus-simulator-build/1.0"})
        root = ET.fromstring(urllib.request.urlopen(req, timeout=60).read())
        for w in root.findall("way"):
            tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
            rec: dict = {}
            inc = norm_incline(tags.get("incline"))
            if inc:
                rec["incline"] = inc
            sc = tags.get("step_count", "").strip()
            if sc.isdigit() and int(sc) > 0:
                rec["stepCount"] = int(sc)
            if tags.get("handrail") in ("yes", "no"):
                rec["handrail"] = tags["handrail"] == "yes"
            elif any(tags.get(k) == "yes" for k in ("handrail:left", "handrail:right", "handrail:center")):
                rec["handrail"] = True
            if tags.get("conveying") in ("yes", "forward", "backward", "reversible"):
                rec["conveying"] = True
            if tags.get("covered") in ("yes", "roof", "arcade"):
                rec["covered"] = True
            if tags.get("indoor") in ("yes", "corridor", "room", "area"):
                rec["indoor"] = True
            if is_underground(tags):
                rec["underground"] = True
            if rec:
                ways["w" + w.get("id")] = rec
        time.sleep(1)
    out = {
        "_source": "OSM API 0.6 /ways, (c) OpenStreetMap contributors, ODbL",
        "_fetched": dt.date.today().isoformat(),
        "_note": "incline is along the way's node order (OSM convention). Written by scripts/fetch_osm_steps.py.",
        "ways": dict(sorted(ways.items())),
    }
    OUT.write_text(json.dumps(out, indent=1) + "\n")
    print(f"[steps] {len(ids)} steps ways, {len(ways)} with tags -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
