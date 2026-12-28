#!/usr/bin/env python3
"""
Gate 2 Regression Tests for Reproducible Bugs Found During Independent Review:
  1. Cross-joint thoraco-humeral & axilla soft-tissue triangle stretch (< 2.5x)
     on muscular/cardiovascular meshes across Wave, Dance, Squat, and Jump.
  2. Slow-Mo "How It Bends" HUD (#joint-view-hud) EN/CA/ES/RU localization
     (badge, hint) and circular close button (.close-btn) text-fit.
  3. Floating 3D Bone Pins (#pins-layer) clearance below wrapped #top-bar on
     mobile (390x844) and zero pairwise pin bounding-box overlap on desktop.

Usage:
  /opt/homebrew/opt/python@3.13/bin/python3.13 tests/test_gate2_regressions.py
"""

from __future__ import annotations

import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
WEB_ROOT = str(Path(__file__).resolve().parent.parent)


def start_threaded_server():
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=WEB_ROOT, **kwargs)

        def log_message(self, format, *args):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def wait_ready(page) -> None:
    page.wait_for_selector("#loading-overlay.hidden", state="attached", timeout=30000)
    page.wait_for_function(
        "() => !!(window.__ariaDebug && window.__ariaDebug.boneEntries?.length > 100)",
        timeout=30000,
    )
    page.wait_for_timeout(300)


def check_cross_joint_stretch(page) -> list[str]:
    failures = []
    page.click('.tab-btn[data-tab="layers"]')
    for layer in ("muscular", "cardiovascular", "nervous", "lymphatic"):
        page.click(f'#systems-list [data-system="{layer}"]')
        page.wait_for_function(
            f"() => window.__ariaDebug.systemLoaded['{layer}'] === true",
            timeout=30000,
        )

    for pose in ("wave", "dance", "squat", "jump"):
        page.click('.tab-btn[data-tab="move"]')
        page.click(f'.pose-btn[data-pose="{pose}"]')
        page.wait_for_timeout(650)
        bad = page.evaluate(
            """() => {
              const d = window.__ariaDebug;
              const THREE = d.THREE;
              d.skeletonRig.updateMatrixWorld(true);
              const vA = new THREE.Vector3(), vB = new THREE.Vector3();
              const rA = new THREE.Vector3(), rB = new THREE.Vector3();
              const hits = [];
              for (const layer of ['muscular', 'cardiovascular', 'nervous', 'lymphatic']) {
                for (const mesh of (d.systemMeshes[layer] || [])) {
                  if (!mesh.isSkinnedMesh || !mesh.visible) continue;
                  mesh.updateMatrixWorld(true);
                  mesh.skeleton.update();
                  const posAttr = mesh.geometry.getAttribute('position');
                  const index = mesh.geometry.getIndex();
                  const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
                  const step = Math.max(1, Math.floor(triCount / 200));
                  let maxRatio = 0;
                  for (let t = 0; t < triCount; t += step) {
                    const i0 = index ? index.getX(t * 3) : t * 3;
                    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
                    rA.fromBufferAttribute(posAttr, i0);
                    rB.fromBufferAttribute(posAttr, i1);
                    const rest = rA.distanceTo(rB);
                    if (rest > 0.002) {
                      mesh.getVertexPosition(i0, vA).applyMatrix4(mesh.matrixWorld);
                      mesh.getVertexPosition(i1, vB).applyMatrix4(mesh.matrixWorld);
                      const ratio = vA.distanceTo(vB) / rest;
                      if (ratio > maxRatio) maxRatio = ratio;
                    }
                  }
                  if (maxRatio >= 2.5) {
                    hits.push({ layer, name: mesh.userData?.za_name || mesh.name, maxRatio: Number(maxRatio.toFixed(2)) });
                  }
                }
              }
              hits.sort((a, b) => b.maxRatio - a.maxRatio);
              return hits;
            }"""
        )
        if bad:
            failures.append(f"[{pose}] {len(bad)} SkinnedMeshes >= 2.5x stretch; top 5: {json.dumps(bad[:5])}")

        if pose == "dance":
            detached = page.evaluate(
                """() => {
                  const d = window.__ariaDebug;
                  const THREE = d.THREE;
                  d.skeletonRig.updateMatrixWorld(true);
                  const jPos = {};
                  for (const k of Object.keys(d.joints)) {
                    jPos[k] = new THREE.Vector3();
                    d.joints[k].getWorldPosition(jPos[k]);
                  }
                  const distToSeg = (p, a, b) => {
                    const ab = b.clone().sub(a);
                    const l2 = ab.lengthSq();
                    if (l2 < 1e-9) return p.distanceTo(a);
                    const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / l2));
                    return p.distanceTo(a.clone().addScaledVector(ab, t));
                  };
                  const segs = [
                    ['shoulderL', 'elbowL'], ['elbowL', 'wristL'],
                    ['shoulderR', 'elbowR'], ['elbowR', 'wristR'],
                  ];
                  const v = new THREE.Vector3();
                  const hits = [];
                  for (const m of (d.systemMeshes.muscular || [])) {
                    const nm = (m.userData?.za_name || '').toLowerCase();
                    if (!m.visible || !nm.includes('pronator teres')) continue;
                    m.updateMatrixWorld(true);
                    m.skeleton.update();
                    const pos = m.geometry.getAttribute('position');
                    let maxD = 0;
                    for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 60))) {
                      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
                      let best = Infinity;
                      for (const [a, b] of segs) best = Math.min(best, distToSeg(v, jPos[a], jPos[b]));
                      if (best > maxD) maxD = best;
                    }
                    if (maxD > 0.14) hits.push({ name: m.userData?.za_name, maxDist: Number(maxD.toFixed(3)) });
                  }
                  return hits;
                }"""
            )
            if detached:
                failures.append(f"[dance] Detached forearm pronator teres floating away from arm segments: {json.dumps(detached)}")
    return failures


def check_slowmo_hud_i18n_and_close_btn(page) -> list[str]:
    failures = []
    page.click('.tab-btn[data-tab="move"]')
    page.click('.joint-card[data-joint="elbowL"] .joint-inspect-btn')
    page.wait_for_selector("#joint-view-hud:not(.hidden)", timeout=5000)

    en_vals = {}
    for lang in ("en", "ca", "es", "ru"):
        page.click(f'.lang-btn[data-lang="{lang}"]')
        page.wait_for_timeout(150)
        hud = page.evaluate(
            """() => {
              const card = document.getElementById('joint-view-hud');
              const badge = card?.querySelector('#joint-view-badge')?.textContent?.trim() || '';
              const hint = card?.querySelector('#joint-view-hint')?.textContent?.trim() || '';
              const btn = card?.querySelector('#btn-joint-view-exit, #joint-view-exit, .close-btn');
              const r = btn ? btn.getBoundingClientRect() : null;
              return {
                badge,
                hint,
                btnText: btn?.textContent?.trim() || '',
                btnScrollH: btn ? btn.scrollHeight : 0,
                btnClientH: btn ? btn.clientHeight : 0,
                btnW: r ? r.width : 0,
                btnH: r ? r.height : 0,
              };
            }"""
        )
        if lang == "en":
            en_vals = hud
        else:
            if hud["badge"] == en_vals["badge"]:
                failures.append(f"[slowMo/{lang}] badge untranslated: {hud['badge']!r}")
            if hud["hint"] == en_vals["hint"]:
                failures.append(f"[slowMo/{lang}] #joint-view-hint untranslated: {hud['hint']!r}")
        if hud["btnScrollH"] > hud["btnClientH"] + 2 or len(hud["btnText"]) > 2 and hud["btnW"] <= 32:
            failures.append(
                f"[slowMo/{lang}] close button overflow: text={hud['btnText']!r} size={hud['btnW']}x{hud['btnH']} scrollH={hud['btnScrollH']}"
            )

    page.click('.lang-btn[data-lang="en"]')
    page.evaluate("() => window.__ariaDebug.controllers.jointView.exit()")
    return failures


def check_pins_clearance_and_overlap(browser, url: str) -> list[str]:
    failures = []

    # Desktop overlap check
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    page.goto(url, wait_until="domcontentloaded", timeout=30000)
    wait_ready(page)
    page.click("#btn-pins")
    page.wait_for_timeout(250)
    overlaps = page.evaluate(
        """() => {
          const pins = Array.from(document.querySelectorAll('#pins-layer .bone-pin'))
            .filter(el => el.style.display !== 'none')
            .map(el => ({ text: el.textContent.trim(), rect: el.getBoundingClientRect() }));
          const hits = [];
          for (let i = 0; i < pins.length; i++) {
            for (let j = i + 1; j < pins.length; j++) {
              const a = pins[i].rect, b = pins[j].rect;
              const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
              const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
              if (ix > 4 && iy > 4) hits.push([pins[i].text, pins[j].text]);
            }
          }
          return hits;
        }"""
    )
    if overlaps:
        failures.append(f"[pins/desktop] Overlapping pin pairs: {overlaps}")
    ctx.close()

    # Mobile top-bar clearance check
    mctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = mctx.new_page()
    mp.goto(url, wait_until="domcontentloaded", timeout=30000)
    wait_ready(mp)
    mp.click("#btn-pins")
    mp.wait_for_timeout(250)
    clipped = mp.evaluate(
        """() => {
          const topH = document.getElementById('top-bar')?.getBoundingClientRect().bottom || 0;
          return Array.from(document.querySelectorAll('#pins-layer .bone-pin'))
            .filter(el => el.style.display !== 'none')
            .map(el => ({ text: el.textContent.trim(), top: el.getBoundingClientRect().top, topH }))
            .filter(p => p.top < p.topH - 2);
        }"""
    )
    if clipped:
        failures.append(f"[pins/mobile] Pins positioned under #top-bar: {clipped}")
    mctx.close()
    return failures


def main() -> int:
    srv, url = start_threaded_server()
    all_failures: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME_PATH, headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        wait_ready(page)

        all_failures.extend(check_slowmo_hud_i18n_and_close_btn(page))
        all_failures.extend(check_cross_joint_stretch(page))
        ctx.close()
        all_failures.extend(check_pins_clearance_and_overlap(browser, url))
        browser.close()

    if all_failures:
        print("GATE 2 REGRESSION FAILURES:")
        for f in all_failures:
            print(" -", f)
        return 1
    print("ALL GATE 2 REGRESSION CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
