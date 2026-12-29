#!/usr/bin/env python3
"""Public bus services at the ISB stops that have an LTA bus stop code (isb_network.json stops[].ltaCode).

  python3 scripts/fetch_lta_services.py

Reads github.com/cheeaun/sgbusdata (data/v1/services.json, built from LTA DataMall BusRoutes) and writes each
coded stop's boarding services to isb_network.json stops[].publicServices: every service whose route calls at the
stop anywhere but its last stop (so a terminal lists the services that start there, not the ones that only end).
The pole plates in bake/streets/busstops.ts (ltaSign) print them.
"""

import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NETWORK = ROOT / "scripts" / "data" / "isb_network.json"
URL = "https://raw.githubusercontent.com/cheeaun/sgbusdata/main/data/v1/services.json"


def order(svc: str) -> tuple:
    """Plain numbers first (95, 96, 151), then lettered short workings (95B, 96A)."""
    m = re.match(r"(\d+)(\D*)", svc)
    return (1 if m.group(2) else 0, int(m.group(1)), m.group(2))


def main() -> None:
    req = urllib.request.Request(URL, headers={"User-Agent": "campus-map-fetch/1.0"})
    services = json.load(urllib.request.urlopen(req, timeout=60))
    net = json.loads(NETWORK.read_text())
    for s in net["stops"]:
        code = s.get("ltaCode")
        if not code:
            continue
        boarding = {n for n, sv in services.items() for r in sv["routes"] if code in r[:-1]}
        s["publicServices"] = sorted(boarding, key=order)
        print(code, s["id"], " ".join(s["publicServices"]))
    NETWORK.write_text(json.dumps(net, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
