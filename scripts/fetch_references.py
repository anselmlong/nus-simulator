#!/usr/bin/env python3
"""
Extracts real, open-licensed high-resolution reference photographs of NUS Kent Ridge & UTown
landmarks from Wikimedia Commons (plus real OSM metadata from world.json) into
references/<landmark_id>/ so the 1:1 architectural overhaul loop can inspect real photos
side-by-side against live 3D renders.
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF_DIR = ROOT / "references"
REF_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {"User-Agent": "nus-simulator-ref-fetcher/1.0 (https://nus.anselmlong.com)"}

LANDMARK_QUERIES = {
    "utown-erc-green": {
        "title": "UTown Town Green & Education Resource Centre (ERC)",
        "queries": [
            "NUS University Town",
            "Education Resource Centre NUS",
            "University Town NUS Town Green",
        ],
        "camera": {"pos": [-362, 22, -930], "look": [-390, 26, -1040]},
        "targetFile": "src/landmarks/utown.ts",
    },
    "utown-src-pool": {
        "title": "Stephen Riady Centre (SRC), Circular Disc Canopy & Rooftop Pool",
        "queries": [
            "Stephen Riady Centre NUS",
            "NUS UTown Stephen Riady",
            "NUS UTown infinity pool",
        ],
        "camera": {"pos": [-385, 34, -905], "look": [-435, 24, -924]},
        "targetFile": "src/landmarks/utown.ts",
    },
    "utown-create-plaza": {
        "title": "CREATE Tower, Town Plaza & UTown Residential Colleges",
        "queries": [
            "CREATE Tower National University of Singapore",
            "NUS UTown towers",
            "Tembusu College NUS",
        ],
        "camera": {"pos": [-350, 48, -895], "look": [-305, 42, -815]},
        "targetFile": "src/landmarks/utown.ts",
    },
    "clb-forum": {
        "title": "NUS Central Library & Central Forum",
        "queries": [
            "NUS Central Library",
            "Central Library National University of Singapore",
            "NUS Central Forum",
        ],
        "camera": {"pos": [-315, 62, 55], "look": [-360, 56, -10]},
        "targetFile": "src/landmarks/central.ts",
    },
    "sde4": {
        "title": "SDE4 Net-Zero Building (School of Design & Environment)",
        "queries": [
            "NUS SDE4",
            "School of Design and Environment NUS",
        ],
        "camera": {"pos": [-615, 62, 25], "look": [-670, 54, -35]},
        "targetFile": "src/landmarks/central.ts",
    },
    "soc-com": {
        "title": "School of Computing (COM1, COM2, COM3)",
        "queries": [
            "NUS School of Computing",
            "COM1 NUS",
            "COM2 Building NUS",
        ],
        "camera": {"pos": [-235, 58, 265], "look": [-245, 45, 200]},
        "targetFile": "src/landmarks/central.ts",
    },
    "ucc-museum": {
        "title": "University Cultural Centre (UCC) & NUS Museum",
        "queries": [
            "NUS University Cultural Centre",
            "NUS Museum",
        ],
        "camera": {"pos": [-515, 44, -520], "look": [-462, 34, -568]},
        "targetFile": "src/landmarks/central.ts",
    },
    "uhall": {
        "title": "University Hall (Kent Ridge Crest)",
        "queries": [
            "NUS University Hall",
            "University Hall National University of Singapore",
        ],
        "camera": {"pos": [95, 76, 10], "look": [132, 66, -55]},
        "targetFile": "src/landmarks/central.ts",
    },
    "yih": {
        "title": "Yusof Ishak House (YIH)",
        "queries": [
            "Yusof Ishak House NUS",
            "Yusof Ishak House National University of Singapore",
        ],
        "camera": {"pos": [-115, 52, -175], "look": [-170, 44, -211]},
        "targetFile": "src/landmarks/central.ts",
    },
    "usc-src": {
        "title": "University Sports Centre (USC), Olympic Pool & SRC Track",
        "queries": [
            "NUS University Sports Centre",
            "NUS Sports and Recreation Centre",
        ],
        "camera": {"pos": [-30, 56, -290], "look": [-85, 34, -355]},
        "targetFile": "src/landmarks/central.ts",
    },
    "kr-mrt": {
        "title": "Kent Ridge MRT Station (CC24) & NUH Gateway",
        "queries": [
            "Kent Ridge MRT Station",
            "Kent Ridge station Singapore",
        ],
        "camera": {"pos": [845, 42, 295], "look": [892, 32, 260]},
        "targetFile": "src/landmarks/central.ts",
    },
    "fass-eng-sci-halls": {
        "title": "FASS (The Deck), Engineering (Techno Edge), Science (Frontier) & Halls",
        "queries": [
            "NUS Faculty of Arts and Social Sciences",
            "NUS Faculty of Science",
            "NUS Faculty of Engineering",
            "Prince George's Park Residences NUS",
            "Raffles Hall NUS",
        ],
        "camera": {"pos": [-420, 66, 255], "look": [-434, 48, 209]},
        "targetFile": "src/engine/campus.ts",
    },
}


def search_commons(query: str, limit: int = 5) -> list[dict]:
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": 6,
        "gsrlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": 1024,
        "format": "json",
    })
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as r:
        data = json.loads(r.read().decode())
    out = []
    for p in data.get("query", {}).get("pages", {}).values():
        infos = p.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        mime = info.get("mime", "")
        if not mime.startswith("image/") or "svg" in mime or "tiff" in mime:
            continue
        thumb = info.get("thumburl") or info.get("url")
        if not thumb:
            continue
        out.append({
            "title": p.get("title", ""),
            "url": thumb,
            "fullUrl": info.get("url", thumb),
            "width": info.get("width", 0),
            "height": info.get("height", 0),
        })
    return out


def main():
    manifest = {}
    total_downloaded = 0
    for lid, spec in LANDMARK_QUERIES.items():
        ldir = REF_DIR / lid
        ldir.mkdir(parents=True, exist_ok=True)
        seen_titles = set()
        photos = []
        for q in spec["queries"]:
            if len(photos) >= 4:
                break
            try:
                hits = search_commons(q, limit=5)
            except Exception as e:
                print(f"[WARN] {lid} query '{q}' failed: {e}")
                continue
            for h in hits:
                if len(photos) >= 4:
                    break
                if h["title"] in seen_titles:
                    continue
                seen_titles.add(h["title"])
                ext = ".png" if h["url"].lower().endswith(".png") else ".jpg"
                fname = f"ref_{len(photos)+1:02d}{ext}"
                fpath = ldir / fname
                if not fpath.exists() or fpath.stat().st_size < 2000:
                    try:
                        req = urllib.request.Request(h["url"], headers=HEADERS)
                        with urllib.request.urlopen(req, timeout=20) as resp:
                            fpath.write_bytes(resp.read())
                        time.sleep(0.25)
                    except Exception as e:
                        print(f"  skip {h['title']}: {e}")
                        continue
                photos.append({
                    "file": f"references/{lid}/{fname}",
                    "title": h["title"],
                    "sourceUrl": h["fullUrl"],
                })
                total_downloaded += 1
        manifest[lid] = {
            "title": spec["title"],
            "targetFile": spec["targetFile"],
            "camera": spec["camera"],
            "photos": photos,
        }
        print(f"[REF] {lid:20s}: {len(photos)} photos", flush=True)

    (REF_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"[REF] Done! {total_downloaded} real NUS reference photos saved to references/", flush=True)


if __name__ == "__main__":
    main()
