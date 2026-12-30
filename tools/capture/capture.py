#!/usr/bin/env python3
"""Capture fixed camera spots and render stats from a served build (old or new).

  python3 tools/capture/capture.py http://localhost:4977 OUT_DIR [--only id,id] [--size 800x450] [--dpr 1]

Spots come from tools/capture/spots.json and every campus/<area>/spots.json: [{"id", "pos", "look", "photo"?}].

Writes OUT_DIR/<spot>.jpg and OUT_DIR/stats.json, and exits 1 on a page error, console error, or
missing spot. A machine-wide lock keeps to one software-rendered browser at a time.
The build must expose window.__nus = { ready, settled(), setCamera(pos, look), stats() }.
The pre-rebuild client is driven through its own __nusSim / __nusCam handles.
"""
import argparse, fcntl, json, pathlib, sys, time
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
ap = argparse.ArgumentParser()
ap.add_argument("url"); ap.add_argument("out")
ap.add_argument("--only"); ap.add_argument("--spots", help="a spot list to use instead"); ap.add_argument("--size", default="800x450"); ap.add_argument("--dpr", type=float, default=1)
a = ap.parse_args()
spots = [s for f in ([a.spots] if a.spots else [HERE / "spots.json", *sorted(HERE.parents[1].glob("campus/*/spots.json"))]) for s in json.load(open(f))]
if a.only:
    want = a.only.split(",")
    spots = [s for s in spots if s["id"] in want]
    if len(spots) != len(want): sys.exit(f"unknown spot in {want}")
out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
W, H = map(int, a.size.split("x"))
NO_WS = "window.WebSocket=class{constructor(){this.readyState=3}send(){}close(){}addEventListener(){}removeEventListener(){}};"
# Software rendering is slow, so draws to the screen are skipped while tiles are still arriving. Shadow maps still draw.
SKIP_DRAWS = """{const P=WebGL2RenderingContext.prototype,bind=P.bindFramebuffer;let screen=true;
 P.bindFramebuffer=function(t,f){if(t!==this.READ_FRAMEBUFFER)screen=f===null;return bind.call(this,t,f)};
 for(const k of['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=P[k];
  P[k]=function(...a){if(!(window.__skipDraws&&screen))f.apply(this,a)}}}"""
OLD_STATS = """()=>{const r=__nusSim.renderer.info;return{calls:r.render.calls,triangles:r.render.triangles,
 geometries:r.memory.geometries,textures:r.memory.textures,programs:r.programs.length}}"""

lock = open("/tmp/nus-capture.lock", "w"); fcntl.flock(lock, fcntl.LOCK_EX)
errors, result = [], {}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"])
    c = b.new_context(viewport={"width": W, "height": H}, device_scale_factor=a.dpr); c.add_init_script(NO_WS); c.add_init_script(SKIP_DRAWS)
    g = c.new_page(); cdp = c.new_cdp_session(g); cdp.send("Network.enable")
    net = {"bytes": 0}; cdp.on("Network.loadingFinished", lambda e: net.__setitem__("bytes", net["bytes"] + e["encodedDataLength"]))
    g.on("pageerror", lambda e: errors.append(f"pageerror {e}"))
    g.on("console", lambda m: errors.append(f"console {m.text}") if m.type == "error" else None)
    t0 = time.time(); g.goto(a.url, wait_until="commit")
    g.wait_for_function("window.__nusSim || (window.__nus && window.__nus.ready)", timeout=300000)
    load = time.time() - t0; old = g.evaluate("!!window.__nusSim")
    if old: g.evaluate("__nusSim.play()")
    g.add_style_tag(content="#ui-root,#boot,[data-ui]{visibility:hidden!important}")
    for s in spots:
        try:
            if old:
                g.evaluate("([p,l])=>{window.__nusCam={pos:p,look:l}}", [s["pos"], s["look"]])
                f = g.evaluate("__nusSim.renderer.info.render.frame")
                g.wait_for_function("f=>__nusSim.renderer.info.render.frame>f+1", arg=f, timeout=120000)
                st = g.evaluate(OLD_STATS)
            else:
                for skip in (True, False):
                    g.evaluate("([p,l,k])=>{window.__skipDraws=k;__nus.setCamera(p,l)}", [s["pos"], s["look"], skip])
                    g.wait_for_timeout(100)
                    g.wait_for_function("__nus.settled()", timeout=120000)
                st = g.evaluate("__nus.stats()")
            st["heapMB"] = round(g.evaluate("performance.memory.usedJSHeapSize/1e6"), 1)
            st["netKB"] = round(net["bytes"] / 1000)
            g.screenshot(path=str(out / f"{s['id']}.jpg"), type="jpeg", quality=82, timeout=120000)
            result[s["id"]] = st; print(s["id"], json.dumps(st), flush=True)
        except Exception as e:
            errors.append(f"spot {s['id']}: {e}")
    b.close()
json.dump({"url": a.url, "size": a.size, "loadSeconds": round(load, 1), "spots": result, "errors": errors}, open(out / "stats.json", "w"), indent=1)
print(f"captured {len(result)}/{len(spots)}  load {load:.1f}s  errors {len(errors)}")
for e in errors[:20]: print("ERROR", e[:400])
sys.exit(1 if errors or len(result) != len(spots) else 0)
