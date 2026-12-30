#!/usr/bin/env python3
"""Drive the real NUS campus app across desktop (1280x800) and mobile touch (390x844).

  python3 tools/tour.py http://localhost:4977 OUT_DIR [--only id,id] [--desktop-only | --mobile-only]

For every area in the app's manifest:
  - Jumps to the area through the UI (#places-btn -> #place-list)
  - Walks routes along real footpaths from data/world.json using real keyboard or touch input
  - Switches to Fly via the UI, flies over the area (keys on desktop, stick/pinch on mobile), lands back in Walk
  - Fails on page/console errors, falling below ground, being stuck, or never settling
  - Saves one shot per area and viewport: OUT_DIR/desktop/<id>.jpg and OUT_DIR/mobile/<id>.jpg
"""
import argparse
import fcntl
import json
import math
import pathlib
import sys
import time
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parents[1]
NO_WS = (
    "window.WebSocket=class{constructor(){this.readyState=3}"
    "send(){}close(){}addEventListener(){}removeEventListener(){}};"
)
LAUNCH_ARGS = [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--enable-precise-memory-info",
]


def load_footpaths():
    world = json.load(open(REPO / "data" / "world.json"))
    paths = []
    for r in world["roads"]:
        if r["kind"] not in ("footway", "covered", "cycleway"):
            continue
        if r.get("tunnel") or r.get("underground") or r.get("indoor"):
            continue
        pts = r["pts"]
        if len(pts) >= 2:
            paths.append(pts)
    return paths


def pick_route_bearings(pos, paths, count=2):
    """Find up to `count` real footpath directions near `pos` (returns yaw radians matching Controls.forward)."""
    px, pz = pos[0], pos[2]
    scored = []
    for pts in paths:
        for i in range(len(pts) - 1):
            ax, az = pts[i]
            bx, bz = pts[i + 1]
            dx, dz = bx - ax, bz - az
            seg_len = math.hypot(dx, dz)
            if seg_len < 4.0:
                continue
            t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (seg_len * seg_len)))
            cx, cz = ax + t * dx, az + t * dz
            d = math.hypot(px - cx, pz - cz)
            if d < 25.0:
                # Choose direction along the segment with more remaining length.
                if t < 0.5:
                    vx, vz = dx, dz
                else:
                    vx, vz = -dx, -dz
                yaw = math.atan2(vx, -vz)
                scored.append((d, -seg_len, yaw))
    scored.sort()
    chosen = []
    for _, _, yaw in scored:
        if all(abs(((yaw - y + math.pi) % (2 * math.pi)) - math.pi) > 0.6 for y in chosen):
            chosen.append(yaw)
            if len(chosen) >= count:
                break
    return chosen


def wait_settled(page, timeout=120000):
    try:
        page.wait_for_function("window.__nus && window.__nus.settled()", timeout=timeout)
    except Exception as exc:
        try:
            diag = page.evaluate("({ready: window.__nus?.ready, state: window.__nus?.state?.(), stats: window.__nus?.stats?.()})")
            raise RuntimeError(f"{exc} diag={json.dumps(diag)}") from exc
        except RuntimeError:
            raise
        except Exception:
            raise exc


def check_ground(state, label):
    g = state["ground"]
    if g is None:
        return None
    if state["mode"] == "walk" and state["feet"] < g - 0.5:
        return f"{label}: fell below ground (feet={state['feet']:.2f}, ground={g:.2f})"
    if state["mode"] == "fly" and state["pos"][1] < g + 0.5:
        return f"{label}: flew below ground (y={state['pos'][1]:.2f}, ground={g:.2f})"
    return None


def jump_via_ui(page, area_id, is_mobile=False):
    btn = page.locator("#places-btn")
    if is_mobile:
        btn.tap()
    else:
        btn.click()
    item = page.locator(f'button.place-item[data-area="{area_id}"]')
    item.scroll_into_view_if_needed()
    if is_mobile:
        item.tap()
    else:
        item.click()
    wait_settled(page)


def aim_yaw_drag(page, target_yaw, is_mobile=False):
    """Turn camera smoothly toward target_yaw via real drag/touch input."""
    st = page.evaluate("__nus.state()")
    diff = ((target_yaw - st["yaw"] + math.pi) % (2 * math.pi)) - math.pi
    if abs(diff) < 0.08:
        return
    vp = page.viewport_size
    # Controls maps yaw -= dx * k, k = (2.6 if touch else 2.4) / max(300, height)
    k = (2.6 if is_mobile else 2.4) / max(300, vp["height"])
    dx = max(-vp["width"] * 0.35, min(vp["width"] * 0.35, -diff / k))
    sx = vp["width"] * (0.75 if is_mobile else 0.5)
    sy = vp["height"] * 0.5
    if is_mobile:
        page.evaluate(
            """([sx, sy, dx]) => {
              const c = document.querySelector('canvas');
              const emit = (t, x, y) => c.dispatchEvent(new PointerEvent(t, {
                bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch',
                isPrimary: true, clientX: x, clientY: y
              }));
              emit('pointerdown', sx, sy);
              for (let i = 1; i <= 5; i++) emit('pointermove', sx + dx * (i / 5), sy);
              emit('pointerup', sx + dx, sy);
            }""",
            [sx, sy, dx],
        )
    else:
        page.mouse.move(sx, sy)
        page.mouse.down()
        page.mouse.move(sx + dx, sy, steps=5)
        page.mouse.up()
    page.wait_for_timeout(120)


def walk_desktop_leg(page, sprint=False, target_m=2.0, max_s=25.0):
    s0 = page.evaluate("__nus.state()")
    p0 = s0["pos"]
    r0 = s0["renders"]
    if sprint:
        page.keyboard.down("ShiftLeft")
    page.keyboard.down("KeyW")
    moved = 0.0
    err = None
    t0 = time.time()
    try:
        while time.time() - t0 < max_s:
            page.wait_for_timeout(250)
            st = page.evaluate("__nus.state()")
            err = check_ground(st, "desktop walk")
            if err:
                break
            moved = math.hypot(st["pos"][0] - p0[0], st["pos"][2] - p0[2])
            if moved >= target_m or (st["renders"] - r0 >= 14 and moved >= 1.0):
                break
    finally:
        page.keyboard.up("KeyW")
        if sprint:
            page.keyboard.up("ShiftLeft")
    wait_settled(page)
    return moved, err


def walk_mobile_leg(page, target_m=1.8, max_s=20.0):
    s0 = page.evaluate("__nus.state()")
    p0 = s0["pos"]
    r0 = s0["renders"]
    vp = page.viewport_size
    ox, oy = vp["width"] * 0.25, vp["height"] * 0.72
    page.evaluate(
        """([ox, oy]) => {
          const c = document.querySelector('canvas');
          c.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch',
            isPrimary: true, clientX: ox, clientY: oy
          }));
          c.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch',
            isPrimary: true, clientX: ox, clientY: oy - 42
          }));
        }""",
        [ox, oy],
    )
    stick_visible = page.evaluate("document.querySelector('#stick').classList.contains('active')")
    moved = 0.0
    err = None
    if not stick_visible:
        err = "mobile stick did not become visible while touched"
    t0 = time.time()
    try:
        while not err and time.time() - t0 < max_s:
            page.wait_for_timeout(250)
            st = page.evaluate("__nus.state()")
            err = check_ground(st, "mobile walk")
            if err:
                break
            moved = math.hypot(st["pos"][0] - p0[0], st["pos"][2] - p0[2])
            if moved >= target_m or (st["renders"] - r0 >= 14 and moved >= 1.0):
                break
    finally:
        page.evaluate(
            """([ox, oy]) => {
              const c = document.querySelector('canvas');
              c.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch',
                isPrimary: true, clientX: ox, clientY: oy - 42
              }));
            }""",
            [ox, oy],
        )
    stick_hidden = page.evaluate("!document.querySelector('#stick').classList.contains('active')")
    if not stick_hidden and not err:
        err = "mobile stick stayed visible after touch release"
    wait_settled(page)
    return moved, err


def pinch_fly_mobile(page):
    s0 = page.evaluate("__nus.state()")
    p0 = s0["pos"]
    vp = page.viewport_size
    cx, cy = vp["width"] * 0.5, vp["height"] * 0.5
    page.evaluate(
        """([cx, cy]) => {
          const c = document.querySelector('canvas');
          const emit = (t, id, x, y) => c.dispatchEvent(new PointerEvent(t, {
            bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch',
            isPrimary: id === 31, clientX: x, clientY: y
          }));
          emit('pointerdown', 31, cx - 35, cy);
          emit('pointerdown', 32, cx + 35, cy);
          for (let i = 1; i <= 5; i++) {
            emit('pointermove', 31, cx - 35 - i * 16, cy);
            emit('pointermove', 32, cx + 35 + i * 16, cy);
          }
          emit('pointerup', 31, cx - 115, cy);
          emit('pointerup', 32, cx + 115, cy);
        }""",
        [cx, cy],
    )
    wait_settled(page)
    s1 = page.evaluate("__nus.state()")
    return math.hypot(s1["pos"][0] - p0[0], s1["pos"][1] - p0[1], s1["pos"][2] - p0[2])


def run_pass(browser, url, out_dir, paths, only, is_mobile):
    label = "mobile" if is_mobile else "desktop"
    shot_dir = out_dir / label
    shot_dir.mkdir(parents=True, exist_ok=True)
    ctx_opts = (
        {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True, "device_scale_factor": 1}
        if is_mobile
        else {"viewport": {"width": 1280, "height": 800}, "device_scale_factor": 1}
    )
    ctx = browser.new_context(**ctx_opts)
    ctx.add_init_script(NO_WS)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(f"{label} pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"{label} console.error: {m.text}") if m.type == "error" else None)

    t0 = time.time()
    page.goto(url, wait_until="commit")
    page.wait_for_function("window.__nus && window.__nus.ready", timeout=180000)
    wait_settled(page, timeout=120000)
    load_s = round(time.time() - t0, 1)

    areas = page.evaluate("window.__nus.areas")
    if only:
        areas = [a for a in areas if a["id"] in only]
        if len(areas) != len(only):
            errors.append(f"{label}: unknown area in {only}")

    summary = {"loadSeconds": load_s, "areas": {}, "checks": {}}

    # Verify idle stops rendering on first settled screen.
    r0 = page.evaluate("__nus.state().renders")
    page.wait_for_timeout(600)
    r1 = page.evaluate("__nus.state().renders")
    summary["checks"]["idleStopped"] = r1 == r0
    if r1 != r0:
        errors.append(f"{label}: kept rendering while idle ({r0} -> {r1})")

    for a in areas:
        aid = a["id"]
        try:
            jump_via_ui(page, aid, is_mobile=is_mobile)
            st = page.evaluate("__nus.state()")
            url_ok = f"area={aid}" in page.url
            if not url_ok:
                errors.append(f"{label} {aid}: URL missing area={aid} ({page.url})")
            gerr = check_ground(st, f"{label} {aid} arrival")
            if gerr:
                errors.append(gerr)

            page.wait_for_timeout(150)
            page.screenshot(path=str(shot_dir / f"{aid}.jpg"), type="jpeg", quality=82, timeout=120000)
            info = {"mode": st["mode"], "arrival": [round(v, 1) for v in st["pos"]], "legs": []}

            if a["mode"] == "walk":
                bearings = pick_route_bearings(a["pos"], paths, count=2)
                if not bearings:
                    bearings = [st["yaw"]]
                for idx, yaw in enumerate(bearings):
                    aim_yaw_drag(page, yaw, is_mobile=is_mobile)
                    if is_mobile:
                        moved, werr = walk_mobile_leg(page)
                    else:
                        moved, werr = walk_desktop_leg(page, sprint=(idx == 1))
                    info["legs"].append(round(moved, 2))
                    if werr:
                        errors.append(f"{label} {aid} leg{idx}: {werr}")
                    if moved < 0.8:
                        errors.append(f"{label} {aid} leg{idx}: walker stuck (moved {moved:.2f} m)")

                # Fly over the area and land back cleanly.
                if is_mobile:
                    page.locator("#menu-btn").tap()
                    page.locator("#mode-fly").tap()
                else:
                    page.locator("#mode-fly").click()
                wait_settled(page)
                st_fly = page.evaluate("__nus.state()")
                if st_fly["mode"] != "fly":
                    errors.append(f"{label} {aid}: Fly button did not switch to fly")
                if is_mobile:
                    pinch_d = pinch_fly_mobile(page)
                    info["flyPinchM"] = round(pinch_d, 2)
                    if pinch_d < 0.5:
                        errors.append(f"{label} {aid}: mobile fly pinch did not move ({pinch_d:.2f} m)")
                else:
                    p_fly0 = st_fly["pos"]
                    page.keyboard.down("Space")
                    page.keyboard.down("KeyW")
                    t_fly = time.time()
                    try:
                        while time.time() - t_fly < 8.0:
                            page.wait_for_timeout(250)
                            st_f = page.evaluate("__nus.state()")
                            if math.hypot(st_f["pos"][0] - p_fly0[0], st_f["pos"][2] - p_fly0[2]) >= 1.5:
                                break
                    finally:
                        page.keyboard.up("KeyW")
                        page.keyboard.up("Space")
                    wait_settled(page)
                st_fly2 = page.evaluate("__nus.state()")
                ferr = check_ground(st_fly2, f"{label} {aid} fly")
                if ferr:
                    errors.append(ferr)
                info["flyY"] = round(st_fly2["pos"][1], 1)

                # Switch back to Walk and verify safe landing.
                if is_mobile:
                    page.locator("#menu-btn").tap()
                    page.locator("#mode-walk").tap()
                else:
                    page.locator("#mode-walk").click()
                wait_settled(page)
                st_land = page.evaluate("__nus.state()")
                lerr = check_ground(st_land, f"{label} {aid} land")
                if lerr:
                    errors.append(lerr)
            else:
                # Overview area (fly mode): move briefly forward and verify.
                if is_mobile:
                    pinch_d = pinch_fly_mobile(page)
                    info["flyPinchM"] = round(pinch_d, 2)
                    if pinch_d < 1.0:
                        errors.append(f"{label} {aid}: overview fly pinch did not move ({pinch_d:.2f} m)")
                else:
                    p0 = st["pos"]
                    page.keyboard.down("KeyW")
                    t_fly = time.time()
                    d = 0.0
                    try:
                        while time.time() - t_fly < 15.0:
                            page.wait_for_timeout(250)
                            st2 = page.evaluate("__nus.state()")
                            d = math.hypot(st2["pos"][0] - p0[0], st2["pos"][2] - p0[2])
                            if d >= 2.0:
                                break
                    finally:
                        page.keyboard.up("KeyW")
                    wait_settled(page)
                    info["flyM"] = round(d, 2)
                    if d < 1.0:
                        errors.append(f"{label} {aid}: overview fly did not move ({d:.2f} m)")

            summary["areas"][aid] = info
            print(f"{label:7s} {aid:18s} {json.dumps(info)}", flush=True)
        except Exception as exc:
            errors.append(f"{label} {aid}: {exc}")
            print(f"{label:7s} {aid:18s} ERROR {exc}", flush=True)

    # Desktop-only: test WebGL context loss recovery preserves camera without errors.
    if not is_mobile:
        try:
            before = page.evaluate("__nus.state()")
            lost_ok = page.evaluate(
                """() => {
                  const gl = document.querySelector('canvas').getContext('webgl2');
                  const ext = gl && gl.getExtension('WEBGL_lose_context');
                  if (!ext) return false;
                  ext.loseContext();
                  setTimeout(() => ext.restoreContext(), 150);
                  return true;
                }"""
            )
            if lost_ok:
                page.wait_for_timeout(400)
                wait_settled(page, timeout=60000)
                after = page.evaluate("__nus.state()")
                drift = math.hypot(after["pos"][0] - before["pos"][0], after["pos"][2] - before["pos"][2])
                summary["checks"]["contextRestoreDriftM"] = round(drift, 3)
                if drift > 0.5:
                    errors.append(f"desktop context restore drifted {drift:.2f} m")
        except Exception as exc:
            errors.append(f"desktop context restore check: {exc}")

    ctx.close()
    return summary, errors


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("out")
    ap.add_argument("--only")
    ap.add_argument("--desktop-only", action="store_true")
    ap.add_argument("--mobile-only", action="store_true")
    args = ap.parse_args()

    only = args.only.split(",") if args.only else None
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    paths = load_footpaths()

    lock = open("/tmp/nus-capture.lock", "w")
    fcntl.flock(lock, fcntl.LOCK_EX)

    all_errors = []
    report = {"url": args.url}
    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH_ARGS)
        if not args.mobile_only:
            s, e = run_pass(browser, args.url, out, paths, only, is_mobile=False)
            report["desktop"] = s
            all_errors.extend(e)
        if not args.desktop_only:
            s, e = run_pass(browser, args.url, out, paths, only, is_mobile=True)
            report["mobile"] = s
            all_errors.extend(e)
        browser.close()

    report["errors"] = all_errors
    json.dump(report, open(out / "tour.json", "w"), indent=1)
    print(f"tour done: errors={len(all_errors)}")
    for e in all_errors[:30]:
        print("ERROR", e)
    sys.exit(1 if all_errors else 0)


if __name__ == "__main__":
    main()
