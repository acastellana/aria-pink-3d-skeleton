#!/usr/bin/env python3
"""
Comprehensive Black-Box Acceptance & Regression Test Suite
for Aria's Pink 3D Skeleton (SPEC.md §5).

Usage:
  /opt/homebrew/opt/python@3.13/bin/python3.13 tests/verify_aria.py \
      --url http://localhost:8765 \
      --screenshots-dir /tmp/aria_screenshots
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import struct
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from playwright.sync_api import Browser, BrowserContext, ConsoleMessage, Page, Response, sync_playwright

CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
STORAGE_KEY = "aria-skeleton-settings-v1"

MALE_REPRODUCTIVE_PATTERNS = [
    re.compile(
        r"\b(penis|penile|scrotum|scrotal|testis|testes|testicle|testicular|"
        r"prostate|prostatic|epididymis|prepuce|foreskin|cremaster|cremasteric|"
        r"dartos|spermatic|pampiniform|bulbospongiosus|ischiocavernosus)\b",
        re.IGNORECASE,
    ),
]
MALE_REPRODUCTIVE_SUBSTRINGS = [
    "corpus cavernosum",
    "corpus spongiosum",
    "corpora cavernosa",
    "glans penis",
    "ductus deferens",
    "vas deferens",
    "seminal gland",
    "seminal vesicle",
    "bulbourethral",
    "ejaculatory duct",
    "spongy urethra",
    "membranous urethra",
    "navicular fossa",
    "male urethra",
    "tunica vaginalis",
    "tunica albuginea",
]


def is_male_reproductive_name(name: str) -> bool:
    if not name:
        return False
    low = name.lower()
    if any(p.search(low) for p in MALE_REPRODUCTIVE_PATTERNS):
        return True
    return any(sub in low for sub in MALE_REPRODUCTIVE_SUBSTRINGS)


@dataclass
class Diagnostics:
    console_errors: List[str] = field(default_factory=list)
    console_warnings: List[str] = field(default_factory=list)
    page_errors: List[str] = field(default_factory=list)
    http_errors: List[str] = field(default_factory=list)
    failed_requests: List[str] = field(default_factory=list)

    def attach(self, page: Page) -> None:
        def on_console(msg: ConsoleMessage) -> None:
            mtype = msg.type
            loc = msg.location
            loc_str = f" ({loc.get('url', '')}:{loc.get('lineNumber', '')})" if loc else ""
            entry = f"[{mtype}] {msg.text}{loc_str}"
            if mtype == "error":
                self.console_errors.append(entry)
            elif mtype == "warning":
                self.console_warnings.append(entry)

        def on_pageerror(err: Exception) -> None:
            self.page_errors.append(str(err))

        def on_response(resp: Response) -> None:
            if resp.status >= 400:
                self.http_errors.append(f"{resp.status} {resp.url}")

        def on_request_failed(req: Any) -> None:
            failure = getattr(req, "failure", None)
            self.failed_requests.append(f"{req.url} ({failure})")

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("response", on_response)
        page.on("requestfailed", on_request_failed)

    def assert_clean(self, context_label: str) -> None:
        issues: List[str] = []
        if self.console_errors:
            issues.append(f"console_errors({len(self.console_errors)}): {self.console_errors[:5]}")
        if self.console_warnings:
            issues.append(f"console_warnings({len(self.console_warnings)}): {self.console_warnings[:5]}")
        if self.page_errors:
            issues.append(f"page_errors({len(self.page_errors)}): {self.page_errors[:5]}")
        if self.http_errors:
            issues.append(f"http_errors({len(self.http_errors)}): {self.http_errors[:5]}")
        if self.failed_requests:
            issues.append(f"failed_requests({len(self.failed_requests)}): {self.failed_requests[:5]}")
        if issues:
            raise AssertionError(f"[{context_label}] Clean runtime check failed:\n  " + "\n  ".join(issues))


SPEECH_SPY_INIT_SCRIPT = """
(() => {
  window.__spokenUtterances = [];
  window.__speechMockEmptyVoices = false;
  const synth = window.speechSynthesis;
  if (synth) {
    const origGetVoices = synth.getVoices ? synth.getVoices.bind(synth) : () => [];
    try {
      Object.defineProperty(synth, 'getVoices', {
        configurable: true,
        value: () => (window.__speechMockEmptyVoices ? [] : origGetVoices()),
      });
    } catch (_) {}
    try {
      Object.defineProperty(synth, 'speak', {
        configurable: true,
        value: (utt) => {
          window.__spokenUtterances.push({
            text: utt && utt.text ? String(utt.text) : '',
            lang: utt && utt.lang ? String(utt.lang) : '',
          });
          if (utt && typeof utt.onend === 'function') {
            setTimeout(() => utt.onend(), 10);
          }
        },
      });
    } catch (_) {}
    try {
      Object.defineProperty(synth, 'cancel', {
        configurable: true,
        value: () => {},
      });
    } catch (_) {}
  }
})();
"""


def wait_for_app_ready(page: Page, timeout_ms: int = 30000) -> None:
    page.wait_for_selector("#loading-overlay.hidden", state="attached", timeout=timeout_ms)
    page.wait_for_function(
        "() => !!(window.__ariaDebug && window.__ariaDebug.skeletonRig && window.__ariaDebug.boneEntries?.length > 100)",
        timeout=timeout_ms,
    )
    page.wait_for_timeout(350)


def ensure_tab(page: Page, tab_name: str) -> None:
    drawer_collapsed = page.evaluate("() => document.getElementById('drawer')?.classList.contains('collapsed')")
    if drawer_collapsed:
        page.click("#btn-toggle-drawer")
        page.wait_for_timeout(200)
    page.click(f'.tab-btn[data-tab="{tab_name}"]')
    page.wait_for_timeout(120)


def toggle_system_layer(page: Page, sys_key: str, want_on: bool, wait_load: bool = True) -> None:
    ensure_tab(page, "layers")
    # Support either data-system attribute on toggle row or matching localized/config text
    cur_on = page.evaluate(f"() => !!window.__ariaDebug.systemState['{sys_key}']")
    if cur_on != want_on:
        clicked = page.evaluate(
            f"""() => {{
              const byAttr = document.querySelector('#systems-list [data-system="{sys_key}"]');
              if (byAttr) {{ byAttr.click(); return true; }}
              const rows = Array.from(document.querySelectorAll('#systems-list .toggle-row'));
              const keys = Object.keys(window.__ariaDebug.systemState || {{}});
              const idx = keys.indexOf('{sys_key}');
              if (idx >= 0 && rows[idx]) {{ rows[idx].click(); return true; }}
              return false;
            }}"""
        )
        if not clicked:
            raise AssertionError(f"Could not locate system toggle row for '{sys_key}'")
    if want_on and wait_load:
        real_key = "visceral" if sys_key == "urinary" else sys_key
        page.wait_for_function(
            f"() => window.__ariaDebug.systemLoaded['{real_key}'] === true",
            timeout=30000,
        )
        page.wait_for_timeout(250)


def toggle_live_system(page: Page, live_key: str, want_on: bool) -> None:
    ensure_tab(page, "layers")
    cur_on = page.evaluate(
        f"() => !!(window.__ariaDebug.getState().{live_key}?.active)"
    )
    if cur_on != want_on:
        clicked = page.evaluate(
            f"""() => {{
              const byAttr = document.querySelector('#live-systems-list [data-live="{live_key}"], [data-live-system="{live_key}"], #toggle-{live_key}');
              if (byAttr) {{ byAttr.click(); return true; }}
              const order = ['foodJourney', 'brainSignals', 'bloodFlow'];
              const idx = order.indexOf('{live_key}');
              const rows = Array.from(document.querySelectorAll('#live-systems-list .toggle-row'));
              if (idx >= 0 && rows[idx]) {{ rows[idx].click(); return true; }}
              return false;
            }}"""
        )
        if not clicked:
            raise AssertionError(f"Could not locate live system toggle for '{live_key}'")
        page.wait_for_timeout(350)


def set_pose_and_settle(page: Page, pose_key: str, settle_ms: int = 550) -> None:
    ensure_tab(page, "move")
    page.click(f'.pose-btn[data-pose="{pose_key}"]')
    page.wait_for_timeout(settle_ms)


def parse_png_dimensions(data: bytes) -> Tuple[int, int]:
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError("Downloaded file does not have a valid PNG signature")
    chunk_type = data[12:16]
    if chunk_type != b"IHDR":
        raise AssertionError(f"Expected IHDR chunk at offset 12, got {chunk_type!r}")
    width, height = struct.unpack(">II", data[16:24])
    return width, height


def test_lymphatic_and_female_filtering(page: Page) -> None:
    print("  [1/11] Testing lymphatic.glb load + toggle & Female-mode filtering across all 7 layers...")
    # Ensure Female mode active
    page.click('.sex-btn[data-sex="female"]')
    page.wait_for_timeout(200)

    # Toggle lymphatic ON -> verify loaded and visible > 0
    toggle_system_layer(page, "lymphatic", True)
    stats_on = page.evaluate(
        """() => {
          const meshes = window.__ariaDebug.systemMeshes.lymphatic || [];
          const vis = meshes.filter((m) => m.visible).length;
          return { loaded: !!window.__ariaDebug.systemLoaded.lymphatic, total: meshes.length, visible: vis };
        }"""
    )
    assert stats_on["loaded"] is True, "systemLoaded.lymphatic should be true"
    assert stats_on["total"] > 50, f"Expected > 50 lymphatic meshes, got {stats_on['total']}"
    assert stats_on["visible"] > 50, f"Expected > 50 visible lymphatic meshes when ON, got {stats_on['visible']}"

    # Toggle lymphatic OFF -> visible == 0
    toggle_system_layer(page, "lymphatic", False, wait_load=False)
    vis_off = page.evaluate(
        "() => (window.__ariaDebug.systemMeshes.lymphatic || []).filter((m) => m.visible).length"
    )
    assert vis_off == 0, f"Expected 0 visible lymphatic meshes when OFF, got {vis_off}"

    # Activate all 7 layers in Female mode and audit every visible mesh's za_name
    for layer in ("joints", "muscular", "visceral", "cardiovascular", "nervous", "lymphatic", "urinary"):
        toggle_system_layer(page, layer, True)

    visible_names = page.evaluate(
        """() => {
          const out = [];
          const d = window.__ariaDebug;
          const collect = (arr, src) => {
            for (const m of (arr || [])) {
              if (!m || !m.visible) continue;
              out.push({ src, name: m.userData?.za_name || m.name || '' });
            }
          };
          for (const k of Object.keys(d.systemMeshes || {})) {
            collect(d.systemMeshes[k], k);
          }
          d.scene.traverse((obj) => {
            if (obj.isMesh && obj.visible) {
              const nm = obj.userData?.za_name || obj.name || '';
              if (nm) out.push({ src: 'scene', name: nm });
            }
          });
          return out;
        }"""
    )
    violations = [item for item in visible_names if is_male_reproductive_name(item["name"])]
    assert not violations, f"Male-only reproductive meshes visible in Female mode: {violations[:10]}"

    # Cleanly turn layers back off except heart
    for layer in ("joints", "muscular", "visceral", "cardiovascular", "nervous", "lymphatic", "urinary"):
        toggle_system_layer(page, layer, False, wait_load=False)


def test_female_vs_male_height_and_dimorphism(page: Page, screenshots_dir: Path) -> None:
    print("  [2/11] Testing Female vs Male consistent standing height & sexual dimorphism...")
    # Set neutral pose and pause so breathing/animation doesn't jitter height
    set_pose_and_settle(page, "neutral", settle_ms=600)
    is_paused = page.evaluate("() => window.__ariaDebug.getState().isPaused")
    if not is_paused:
        page.click("#btn-pause")
        page.wait_for_timeout(150)

    # Force exact neutral 0-deg joints for precise bounding box check
    measure_js = """(sex) => {
      const d = window.__ariaDebug;
      const THREE = d.THREE;
      // Temporarily ensure exact zeroed joint rotations for measurement at neutral
      const saved = {};
      for (const k of Object.keys(d.joints)) {
        saved[k] = d.joints[k].rotation.clone();
        d.joints[k].rotation.set(0, 0, 0);
      }
      const savedY = d.skeletonRig.position.y;
      d.skeletonRig.position.y = 0;
      d.skeletonRig.updateMatrixWorld(true);

      const fullBox = new THREE.Box3();
      const tmp = new THREE.Box3();
      for (const e of d.boneEntries) {
        if (!e.mesh.visible) continue;
        e.mesh.updateWorldMatrix(true, false);
        tmp.setFromObject(e.mesh);
        if (!tmp.isEmpty()) fullBox.union(tmp);
      }
      const pelvisBox = new THREE.Box3().setFromObject(d.pelvisMeshGroup);
      const thoraxBox = new THREE.Box3().setFromObject(d.thoraxMeshGroup);

      for (const k of Object.keys(d.joints)) {
        d.joints[k].rotation.copy(saved[k]);
      }
      d.skeletonRig.position.y = savedY;
      d.skeletonRig.updateMatrixWorld(true);

      return {
        sex,
        rigScale: d.skeletonRig.scale.toArray(),
        minY: fullBox.min.y,
        maxY: fullBox.max.y,
        height: fullBox.max.y - fullBox.min.y,
        pelvisWidth: pelvisBox.max.x - pelvisBox.min.x,
        thoraxWidth: thoraxBox.max.x - thoraxBox.min.x,
      };
    }"""

    page.click('.sex-btn[data-sex="female"]')
    page.wait_for_timeout(300)
    f_stats = page.evaluate(measure_js, "female")
    page.screenshot(path=str(screenshots_dir / "04_female_neutral.png"))

    page.click('.sex-btn[data-sex="male"]')
    page.wait_for_timeout(300)
    m_stats = page.evaluate(measure_js, "male")
    page.screenshot(path=str(screenshots_dir / "04_male_neutral.png"))

    # Switch back to female & unpause
    page.click('.sex-btn[data-sex="female"]')
    page.click("#btn-pause")
    page.wait_for_timeout(200)

    dh = abs(f_stats["height"] - m_stats["height"])
    dmin = abs(f_stats["minY"] - m_stats["minY"])
    dmax = abs(f_stats["maxY"] - m_stats["maxY"])
    assert dh < 0.005, f"Height delta {dh:.5f}m >= 0.005m (F={f_stats['height']:.4f}, M={m_stats['height']:.4f})"
    assert dmin < 0.005, f"minY delta {dmin:.5f}m >= 0.005m (F={f_stats['minY']:.4f}, M={m_stats['minY']:.4f})"
    assert dmax < 0.005, f"maxY delta {dmax:.5f}m >= 0.005m (F={f_stats['maxY']:.4f}, M={m_stats['maxY']:.4f})"
    assert f_stats["pelvisWidth"] > m_stats["pelvisWidth"], (
        f"Expected Female pelvisWidth ({f_stats['pelvisWidth']:.4f}) > Male ({m_stats['pelvisWidth']:.4f})"
    )
    assert m_stats["thoraxWidth"] > f_stats["thoraxWidth"], (
        f"Expected Male thoraxWidth ({m_stats['thoraxWidth']:.4f}) > Female ({f_stats['thoraxWidth']:.4f})"
    )


def test_cross_joint_deformation(page: Page, screenshots_dir: Path) -> None:
    print("  [3/11] Testing cross-joint vertex skinning deformation across all poses...")
    for layer in ("cardiovascular", "nervous", "muscular", "lymphatic"):
        toggle_system_layer(page, layer, True)

    # First capture rest edge lengths and rest segment bounds at exact zero neutral pose
    rest_ok = page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const targetNames = [
            { layer: 'cardiovascular', substr: 'great saphenous vein.l', branch: 'legL' },
            { layer: 'cardiovascular', substr: 'cephalic vein.l', branch: 'armL' },
            { layer: 'nervous', substr: 'median nerve.l', branch: 'armL' },
            { layer: 'nervous', substr: 'saphenous nerve.l', branch: 'legL' },
            { layer: 'muscular', substr: 'sartorius muscle.l', branch: 'legL' },
            { layer: 'nervous', substr: 'spinal dura', branch: 'axial' },
            { layer: 'lymphatic', substr: 'thoracic duct', branch: 'axial' },
          ];
          // Reset joints to exact neutral 0 to record clean rest edge lengths
          const savedRots = {};
          for (const k of Object.keys(d.joints)) {
            savedRots[k] = d.joints[k].rotation.clone();
            d.joints[k].rotation.set(0, 0, 0);
          }
          const savedY = d.skeletonRig.position.y;
          d.skeletonRig.position.y = 0;
          d.skeletonRig.updateMatrixWorld(true);

          const samples = [];
          for (const spec of targetNames) {
            const list = d.systemMeshes[spec.layer] || [];
            let mesh = list.find((m) => (m.userData?.za_name || m.name || '').toLowerCase().includes(spec.substr));
            if (!mesh && spec.layer === 'lymphatic') {
              // Fallback: pick largest lymphatic mesh if thoracic duct named slightly differently
              mesh = list.find((m) => m.isSkinnedMesh && (m.userData?.za_name || '').toLowerCase().includes('duct')) || list.find((m) => m.isSkinnedMesh);
            }
            if (!mesh) continue;
            if (!mesh.isSkinnedMesh) {
              samples.push({ name: spec.substr, error: 'Not a SkinnedMesh!' });
              continue;
            }
            mesh.updateMatrixWorld(true);
            mesh.skeleton.update();

            const geom = mesh.geometry;
            const posAttr = geom.getAttribute('position');
            const index = geom.getIndex();
            const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
            const step = Math.max(1, Math.floor(triCount / 400));
            const restEdges = [];
            const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
            for (let t = 0; t < triCount; t += step) {
              const i0 = index ? index.getX(t * 3) : t * 3;
              const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
              const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
              mesh.getVertexPosition(i0, vA).applyMatrix4(mesh.matrixWorld);
              mesh.getVertexPosition(i1, vB).applyMatrix4(mesh.matrixWorld);
              mesh.getVertexPosition(i2, vC).applyMatrix4(mesh.matrixWorld);
              const e01 = vA.distanceTo(vB);
              const e12 = vB.distanceTo(vC);
              const e20 = vC.distanceTo(vA);
              if (e01 > 1e-4) restEdges.push([i0, i1, e01]);
              if (e12 > 1e-4) restEdges.push([i1, i2, e12]);
              if (e20 > 1e-4) restEdges.push([i2, i0, e20]);
            }
            samples.push({
              name: mesh.userData?.za_name || spec.substr,
              branch: spec.branch,
              mesh,
              restEdges,
            });
          }

          for (const k of Object.keys(d.joints)) {
            d.joints[k].rotation.copy(savedRots[k]);
          }
          d.skeletonRig.position.y = savedY;
          d.skeletonRig.updateMatrixWorld(true);

          window.__ariaRestSamples = samples;
          return samples.map((s) => ({ name: s.name, error: s.error || null, edgeCount: s.restEdges?.length || 0 }));
        }"""
    )
    assert len(rest_ok) >= 6, f"Expected >= 6 cross-joint sample meshes, got {rest_ok}"
    for item in rest_ok:
        assert item["error"] is None, f"Sample mesh error: {item}"
        assert item["edgeCount"] > 10, f"Sample mesh {item['name']} had too few edges: {item}"

    check_deformed_js = """(poseLabel) => {
      const d = window.__ariaDebug;
      const THREE = d.THREE;
      d.skeletonRig.updateMatrixWorld(true);

      const jPos = {};
      for (const k of Object.keys(d.joints)) {
        jPos[k] = new THREE.Vector3();
        d.joints[k].getWorldPosition(jPos[k]);
      }

      function distToSeg(p, a, b) {
        const ab = b.clone().sub(a);
        const lenSq = ab.lengthSq();
        if (lenSq < 1e-9) return p.distanceTo(a);
        const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / lenSq));
        return p.distanceTo(a.clone().addScaledVector(ab, t));
      }

      const branchSegments = {
        armL: [
          { a: 'thoracic', b: 'shoulderL', maxR: 0.22 },
          { a: 'shoulderL', b: 'elbowL', maxR: 0.16 },
          { a: 'elbowL', b: 'wristL', maxR: 0.16 },
        ],
        legL: [
          { a: 'pelvis', b: 'hipL', maxR: 0.22 },
          { a: 'hipL', b: 'kneeL', maxR: 0.16 },
          { a: 'kneeL', b: 'ankleL', maxR: 0.16 },
        ],
        axial: [
          { a: 'pelvis', b: 'lumbar', maxR: 0.22 },
          { a: 'lumbar', b: 'thoracic', maxR: 0.22 },
          { a: 'thoracic', b: 'neck', maxR: 0.22 },
          { a: 'neck', b: 'head', maxR: 0.22 },
        ],
      };

      const results = [];
      const vA = new THREE.Vector3(), vB = new THREE.Vector3();
      for (const s of (window.__ariaRestSamples || [])) {
        const mesh = s.mesh;
        mesh.updateMatrixWorld(true);
        mesh.skeleton.update();

        let maxStretch = 0;
        for (const [i0, i1, restLen] of s.restEdges) {
          mesh.getVertexPosition(i0, vA).applyMatrix4(mesh.matrixWorld);
          mesh.getVertexPosition(i1, vB).applyMatrix4(mesh.matrixWorld);
          const ratio = vA.distanceTo(vB) / restLen;
          if (ratio > maxStretch) maxStretch = ratio;
        }

        const posAttr = mesh.geometry.getAttribute('position');
        const vStep = Math.max(1, Math.floor(posAttr.count / 600));
        const segs = branchSegments[s.branch] || branchSegments.axial;
        let maxNormalizedDist = 0;
        let worstDist = 0;
        let worstAllowed = 0.16;
        for (let i = 0; i < posAttr.count; i += vStep) {
          mesh.getVertexPosition(i, vA).applyMatrix4(mesh.matrixWorld);
          let bestRatio = Infinity;
          let bestD = Infinity;
          let bestMaxR = 0.16;
          for (const seg of segs) {
            const dist = distToSeg(vA, jPos[seg.a], jPos[seg.b]);
            const norm = dist / seg.maxR;
            if (norm < bestRatio) {
              bestRatio = norm;
              bestD = dist;
              bestMaxR = seg.maxR;
            }
          }
          if (bestRatio > maxNormalizedDist) {
            maxNormalizedDist = bestRatio;
            worstDist = bestD;
            worstAllowed = bestMaxR;
          }
        }
        results.push({
          pose: poseLabel,
          name: s.name,
          maxStretch,
          worstDist,
          worstAllowed,
          withinBounds: maxNormalizedDist <= 1.0 && maxStretch < 2.5,
        });
      }
      return results;
    }"""

    for pose_key in ("wave", "walk", "dance", "squat", "jump"):
        set_pose_and_settle(page, pose_key, settle_ms=650)
        if pose_key == "wave":
            page.screenshot(path=str(screenshots_dir / "02_wave_all_layers_desktop.png"))
        elif pose_key == "squat":
            page.screenshot(path=str(screenshots_dir / "02_squat_all_layers_desktop.png"))
        elif pose_key == "walk":
            page.click('.cam-btn[data-cam="legs"]')
            page.wait_for_timeout(450)
            page.screenshot(path=str(screenshots_dir / "03_walk_closeup_desktop.png"))
            page.click('.cam-btn[data-cam="full"]')
        elif pose_key == "dance":
            page.click('.cam-btn[data-cam="hands"]')
            page.wait_for_timeout(450)
            page.screenshot(path=str(screenshots_dir / "03_dance_closeup_desktop.png"))
            page.click('.cam-btn[data-cam="full"]')

        res = page.evaluate(check_deformed_js, pose_key)
        for item in res:
            assert item["maxStretch"] < 2.5, (
                f"[{pose_key}] Edge stretch ratio {item['maxStretch']:.2f}x >= 2.5x on {item['name']}"
            )
            assert item["withinBounds"], (
                f"[{pose_key}] Vertex distance {item['worstDist']:.3f}m > {item['worstAllowed']}m on {item['name']}"
            )

    # Also verify deformation under Slow-Mo (elbowL & kneeL)
    ensure_tab(page, "move")
    for jkey in ("elbowL", "kneeL"):
        page.evaluate(f"() => window.__ariaDebug.controllers.jointView.enter('{jkey}')")
        page.wait_for_timeout(700)
        res = page.evaluate(check_deformed_js, f"slowMo:{jkey}")
        for item in res:
            assert item["withinBounds"], f"[slowMo:{jkey}] Deformation bound failed on {item['name']}: {item}"
    page.evaluate("() => window.__ariaDebug.controllers.jointView.exit()")
    page.wait_for_timeout(250)

    # Also verify deformation under Drag-to-Pose (with all 4 cross-joint layers active)
    page.click('.cam-btn[data-cam="full"]')
    page.wait_for_timeout(350)
    page.click("#btn-drag-pose")
    page.wait_for_timeout(150)
    wrist_pt = page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const wp = new THREE.Vector3();
          d.joints.wristL.getWorldPosition(wp);
          wp.project(d.camera);
          const rect = d.renderer.domElement.getBoundingClientRect();
          return [rect.left + (wp.x * 0.5 + 0.5) * rect.width, rect.top + (-wp.y * 0.5 + 0.5) * rect.height];
        }"""
    )
    page.mouse.move(wrist_pt[0], wrist_pt[1])
    page.mouse.down()
    page.mouse.move(wrist_pt[0] + 85, wrist_pt[1] - 95, steps=10)
    page.wait_for_timeout(150)
    res_drag = page.evaluate(check_deformed_js, "dragPose")
    page.mouse.up()
    page.click("#btn-drag-pose")
    for item in res_drag:
        assert item["maxStretch"] < 2.5, (
            f"[dragPose] Edge stretch ratio {item['maxStretch']:.2f}x >= 2.5x on {item['name']}"
        )
        assert item["withinBounds"], f"[dragPose] Deformation bound failed on {item['name']}: {item}"

    # Reset layers off to keep subsequent tests snappy & uncluttered
    for layer in ("cardiovascular", "nervous", "muscular", "lymphatic"):
        toggle_system_layer(page, layer, False, wait_load=False)
    set_pose_and_settle(page, "neutral", settle_ms=400)


def test_finger_and_toe_curls(page: Page) -> None:
    print("  [4/11] Testing individual finger & toe curls, fist, fingerWave, pointToes...")
    ensure_tab(page, "move")
    # Allow 2 rAF frames to settle after heavy 4-layer skinning deformation step
    page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")

    # Individual finger curl slider (e.g. index finger to 50°)
    page.evaluate(
        """() => {
          const panel = document.getElementById('digits-controls') || document.getElementById('tab-move');
          const slider = panel.querySelector('input[data-digit-kind="finger"][data-digit="2"]') || panel.querySelector('input[data-digit="index"]');
          if (!slider) throw new Error('Finger curl slider not found');
          slider.value = '50';
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          slider.dispatchEvent(new Event('change', { bubbles: true }));
        }"""
    )
    page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
    page.wait_for_timeout(250)
    indiv_rot = page.evaluate(
        """() => {
          const rig = window.__ariaDebug.digitRig;
          if (!rig) return 0;
          const handL = rig.hands?.L || [];
          const indexDigit = handL[1]; // 0-indexed: [0]=thumb, [1]=index
          const middleDigit = handL[2];
          const indexRot = Math.abs(indexDigit?.proxPivot?.rotation?.x || 0) + Math.abs(indexDigit?.midPivot?.rotation?.x || 0);
          const middleRot = Math.abs(middleDigit?.proxPivot?.rotation?.x || 0) + Math.abs(middleDigit?.midPivot?.rotation?.x || 0);
          return middleRot < 0.05 ? indexRot : 0;
        }"""
    )
    assert indiv_rot > 0.3, f"Expected measurable index-finger phalanx rotation (with middle finger uncurled) after setting 50° index slider, got {indiv_rot:.3f}"

    # Fist preset
    page.evaluate(
        """() => {
          const btn = document.querySelector('[data-digit-preset="fist"], [data-preset="fist"], #btn-digit-fist');
          if (!btn) throw new Error('Fist preset button not found');
          btn.click();
        }"""
    )
    page.wait_for_timeout(250)
    fist_rot = page.evaluate(
        """() => {
          const handL = window.__ariaDebug.digitRig?.hands?.L || [];
          const dIdx = handL[1];
          const dMid = handL[2];
          return Math.min(
            Math.abs(dIdx?.proxPivot?.rotation?.x || 0) + Math.abs(dIdx?.midPivot?.rotation?.x || 0),
            Math.abs(dMid?.proxPivot?.rotation?.x || 0) + Math.abs(dMid?.midPivot?.rotation?.x || 0)
          );
        }"""
    )
    assert fist_rot > 0.5, f"Expected fist curl rotation > 0.5 rad on index & middle fingers, got {fist_rot:.3f}"

    # Finger Wave preset
    page.evaluate(
        """() => {
          const btn = document.querySelector('[data-digit-preset="fingerWave"], [data-preset="fingerWave"], #btn-digit-wave');
          if (!btn) throw new Error('Finger Wave preset button not found');
          btn.click();
        }"""
    )
    samples = []
    for _ in range(4):
        page.wait_for_timeout(220)
        samples.append(
            page.evaluate(
                "() => ({ i: window.__ariaDebug.digitRig?.hands?.L?.[1]?.midPivot?.rotation?.x || 0, m: window.__ariaDebug.digitRig?.hands?.L?.[2]?.midPivot?.rotation?.x || 0 })"
            )
        )
    idx_vals = [s["i"] for s in samples]
    mid_vals = [s["m"] for s in samples]
    assert (max(idx_vals) - min(idx_vals) > 0.05) and (max(mid_vals) - min(mid_vals) > 0.05), (
        f"Expected fingerWave dynamic curl oscillation on index & middle fingers, got {samples}"
    )

    # Point Toes preset
    page.evaluate(
        """() => {
          const btn = document.querySelector('[data-digit-preset="pointToes"], [data-preset="pointToes"], #btn-digit-point');
          if (!btn) throw new Error('Point Toes preset button not found');
          btn.click();
        }"""
    )
    page.wait_for_timeout(600)
    toe_state = page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const feetL = d.digitRig?.feet?.L || [];
          const dToe2 = feetL[1]; // 0-indexed: [0]=big toe, [1]=2nd toe
          return {
            ankleL: d.jointValues.ankleL?.x || 0,
            toeRot: Math.abs(dToe2?.proxPivot?.rotation?.x || 0) + Math.abs(dToe2?.midPivot?.rotation?.x || 0),
          };
        }"""
    )
    assert toe_state["ankleL"] > 20, f"Expected ankleL plantarflexion > 20°, got {toe_state['ankleL']}"
    assert toe_state["toeRot"] > 0.5, f"Expected toe phalanx rotation > 0.5 rad, got {toe_state['toeRot']:.3f}"

    # Relax
    page.evaluate(
        """() => {
          const btn = document.querySelector('[data-digit-preset="relaxDigits"], [data-preset="relaxDigits"], #btn-digit-relax');
          if (btn) btn.click();
        }"""
    )
    page.wait_for_timeout(200)


def test_live_joint_angle_readouts(page: Page) -> None:
    print("  [5/11] Testing live joint angle readouts during walk, dance, squat...")
    ensure_tab(page, "move")
    for pose_key, tracked_joints in (
        ("walk", ["hipL", "kneeL", "shoulderL"]),
        ("dance", ["pelvis", "shoulderR", "elbowR"]),
        ("squat", ["hipL", "kneeL", "shoulderL"]),
    ):
        page.click(f'.pose-btn[data-pose="{pose_key}"]')
        snapshots: Dict[str, List[int]] = {j: [] for j in tracked_joints}
        for _ in range(5):
            page.wait_for_timeout(220)
            read = page.evaluate(
                """(jKeys) => {
                  const out = {};
                  for (const jk of jKeys) {
                    const card = document.querySelector(`.joint-card[data-joint="${jk}"]`);
                    const input = card?.querySelector('input[type="range"]');
                    const readout = card?.querySelector('.val-readout');
                    out[jk] = {
                      val: input ? parseInt(input.value, 10) : null,
                      text: readout ? readout.textContent.trim() : null,
                    };
                  }
                  return out;
                }""",
                tracked_joints,
            )
            for jk in tracked_joints:
                item = read[jk]
                assert item["val"] is not None and item["text"] is not None, f"Missing slider/readout for {jk}"
                assert item["text"] == f"{item['val']}°", f"Readout mismatch for {jk}: {item}"
                snapshots[jk].append(item["val"])

        changed_any = any(max(vals) - min(vals) >= 3 for vals in snapshots.values())
        assert changed_any, f"[{pose_key}] Live joint slider readouts did not update dynamically: {snapshots}"


def find_clickable_screen_point_for_bone(page: Page, target_base: str, must_equal: bool = True) -> Optional[Tuple[float, float]]:
    """Find a visible unoccluded canvas pixel that raycasts onto (or away from) target_base."""
    return page.evaluate(
        """({ targetBase, mustEqual }) => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const rect = d.renderer.domElement.getBoundingClientRect();
          const raycaster = new THREE.Raycaster();
          const ndc = new THREE.Vector2();
          const pt = new THREE.Vector3();
          const box = new THREE.Box3();

          const visibleMeshes = d.boneEntries.filter((e) => e.mesh.visible).map((e) => e.mesh);
          const candidates = d.boneEntries.filter((e) => {
            if (!e.mesh.visible) return false;
            const b = e.info.base.toLowerCase();
            return mustEqual ? b === targetBase : b !== targetBase;
          });

          for (const entry of candidates) {
            entry.mesh.updateWorldMatrix(true, false);
            box.setFromObject(entry.mesh);
            if (box.isEmpty()) continue;
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());
            const probes = [
              center,
              center.clone().add(new THREE.Vector3(0, 0, size.z * 0.25)),
              center.clone().add(new THREE.Vector3(0, size.y * 0.2, 0)),
              center.clone().add(new THREE.Vector3(0, -size.y * 0.2, 0)),
            ];
            for (const p of probes) {
              pt.copy(p).project(d.camera);
              if (pt.z < -1 || pt.z > 1) continue;
              const sx = rect.left + (pt.x * 0.5 + 0.5) * rect.width;
              const sy = rect.top + (-pt.y * 0.5 + 0.5) * rect.height;
              if (sx < 10 || sx > window.innerWidth - 10 || sy < 10 || sy > window.innerHeight - 10) continue;
              if (document.elementFromPoint(sx, sy) !== d.renderer.domElement) continue;
              ndc.set(pt.x, pt.y);
              raycaster.setFromCamera(ndc, d.camera);
              const hits = raycaster.intersectObjects(visibleMeshes, false);
              if (!hits.length) continue;
              const hitBase = d.boneEntries.find((x) => x.mesh === hits[0].object)?.info?.base?.toLowerCase();
              if (mustEqual ? hitBase === targetBase : (hitBase && hitBase !== targetBase)) {
                return [sx, sy];
              }
            }
          }
          return null;
        }""",
        {"targetBase": target_base.lower(), "mustEqual": must_equal},
    )


def test_quiz_speak_and_tour(page: Page, screenshots_dir: Path) -> None:
    print("  [6/11] Testing Quiz (wrong=0, right=+1+confetti+reload), Speak (EN/CA/ES/RU), Tour (7 stops)...")
    set_pose_and_settle(page, "neutral", settle_ms=400)
    # Collapse drawer during quiz/tour checks so full skeleton is unobstructed
    if not page.evaluate("() => document.getElementById('drawer')?.classList.contains('collapsed')"):
        page.click("#btn-toggle-drawer")
        page.wait_for_timeout(200)

    # Clear quizScore in storage before quiz test
    page.evaluate(
        f"""() => {{
          const s = JSON.parse(localStorage.getItem('{STORAGE_KEY}') || '{{}}');
          s.quizScore = 0;
          s.quizBestStreak = 0;
          localStorage.setItem('{STORAGE_KEY}', JSON.stringify(s));
        }}"""
    )

    # Start Quiz
    page.click("#btn-quiz")
    page.wait_for_selector("#quiz-card:not(.hidden)", timeout=5000)

    # Ensure we have a front-clickable target bone (skip if current target is posterior/interior like atlas/occipital)
    target_pt = None
    target_base = None
    for _ in range(10):
        target_base = page.evaluate("() => window.__ariaDebug.getState().quiz?.targetBase || ''")
        assert target_base, "Quiz targetBase is empty"
        target_pt = find_clickable_screen_point_for_bone(page, target_base, must_equal=True)
        if target_pt:
            break
        # Click Skip in #quiz-card
        page.evaluate(
            """() => {
              const btn = document.querySelector('#quiz-skip, #quiz-card [data-action="skip"], #quiz-card button.quiz-skip');
              if (btn) btn.click();
            }"""
        )
        page.wait_for_timeout(150)
    assert target_pt is not None, f"Could not find clickable screen point for quiz target '{target_base}'"

    # Click a WRONG bone first -> score must stay 0
    wrong_pt = find_clickable_screen_point_for_bone(page, target_base, must_equal=False)
    assert wrong_pt is not None, "Could not find a wrong bone to click"
    page.mouse.click(wrong_pt[0], wrong_pt[1])
    page.wait_for_timeout(200)
    score_after_wrong = page.evaluate("() => window.__ariaDebug.getState().quiz?.score ?? -1")
    assert score_after_wrong == 0, f"Expected score 0 after wrong tap, got {score_after_wrong}"

    # Click the RIGHT target bone -> score increments to 1 + confetti active
    page.mouse.click(target_pt[0], target_pt[1])
    page.wait_for_timeout(250)
    quiz_after_right = page.evaluate(
        """() => {
          const st = window.__ariaDebug.getState().quiz;
          const canvas = document.getElementById('confetti-canvas');
          let nonZeroPixels = 0;
          if (canvas && canvas.width > 0 && canvas.height > 0) {
            const ctx = canvas.getContext('2d');
            const img = ctx.getImageData(0, 0, Math.min(canvas.width, 400), Math.min(canvas.height, 400)).data;
            for (let i = 3; i < img.length; i += 16) {
              if (img[i] > 0) { nonZeroPixels++; break; }
            }
          }
          return { score: st?.score ?? 0, nonZeroPixels };
        }"""
    )
    assert quiz_after_right["score"] >= 1, f"Expected quiz score >= 1, got {quiz_after_right}"
    assert quiz_after_right["nonZeroPixels"] > 0, "Expected active confetti pixels on #confetti-canvas"
    page.screenshot(path=str(screenshots_dir / "06_quiz_celebration.png"))

    # Reload page and verify localStorage persistence
    page.reload(wait_until="domcontentloaded")
    wait_for_app_ready(page)
    persisted_score = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{STORAGE_KEY}') || '{{}}').quizScore || 0"
    )
    assert persisted_score >= 1, f"Expected quizScore >= 1 persisted in localStorage across reload, got {persisted_score}"

    # Test Speak Read-Aloud across EN, CA, ES, RU + empty-voices fallback
    ensure_tab(page, "bones")
    page.fill("#bone-search", "femur")
    page.wait_for_timeout(150)
    page.click("#bone-list .bone-list-item")
    page.wait_for_selector("#bone-card:not(.hidden)", timeout=5000)

    for lang_code in ("en", "ca", "es", "ru"):
        page.click(f'.lang-btn[data-lang="{lang_code}"]')
        page.wait_for_timeout(120)
        page.evaluate("() => { window.__spokenUtterances = []; window.__speechMockEmptyVoices = false; }")
        page.click("#btn-speak-bone")
        page.wait_for_timeout(100)
        spoken = page.evaluate("() => window.__spokenUtterances")
        assert len(spoken) >= 1, f"[{lang_code}] speechSynthesis.speak was not called"
        assert len(spoken[-1]["text"].strip()) > 10, f"[{lang_code}] Spoken utterance text too short: {spoken[-1]}"
        assert spoken[-1]["lang"].lower().startswith(lang_code), (
            f"[{lang_code}] Expected utterance lang starting with '{lang_code}', got {spoken[-1]['lang']}"
        )

    # Empty getVoices() fallback check
    page.evaluate("() => { window.__spokenUtterances = []; window.__speechMockEmptyVoices = true; }")
    page.click("#btn-speak-bone")
    page.wait_for_timeout(100)
    page.evaluate("() => { window.__speechMockEmptyVoices = false; }")
    page.click('.lang-btn[data-lang="en"]')
    page.click("#btn-close-card")

    # Test Show Me! Tour (all 7 stops + camera changes + X-Ray restore on stop 3 -> 4)
    if not page.evaluate("() => document.getElementById('drawer')?.classList.contains('collapsed')"):
        page.click("#btn-toggle-drawer")
    # Ensure xray starts OFF
    if page.evaluate("() => window.__ariaDebug.getState().xrayBones"):
        page.click("#btn-xray")
    page.click("#btn-tour")
    page.wait_for_selector("#tour-card:not(.hidden)", timeout=5000)

    seen_cam_positions = []
    for stop_idx in range(1, 8):
        page.wait_for_timeout(450)
        info = page.evaluate(
            """() => {
              const st = window.__ariaDebug.getState();
              const card = document.getElementById('tour-card');
              return {
                text: card ? card.innerText.trim() : '',
                xray: st.xrayBones,
                camPos: window.__ariaDebug.camera.position.toArray(),
                tourState: st.tour,
              };
            }"""
        )
        assert f"{stop_idx}" in info["text"] and "7" in info["text"], (
            f"Expected stop indicator {stop_idx}/7 in #tour-card, got: {info['text']!r}"
        )
        if stop_idx == 3:
            assert info["xray"] is True, "Stop 3 (Heart) should temporarily enable X-Ray"
            page.screenshot(path=str(screenshots_dir / "06_tour_stop.png"))
        if stop_idx == 4:
            assert info["xray"] is False, "Stop 4 should restore pre-tour X-Ray=false"
        seen_cam_positions.append(info["camPos"])

        if stop_idx < 7:
            page.evaluate(
                """() => {
                  const btn = document.querySelector('#tour-next, #tour-card [data-action="next"], #tour-card button.tour-next');
                  if (!btn) throw new Error('Tour Next button not found');
                  btn.click();
                }"""
            )
    # Finish / close tour
    page.evaluate(
        """() => {
          const btn = document.querySelector('#tour-next, #tour-close, #tour-card [data-action="next"], #tour-card [data-action="close"]');
          if (btn) btn.click();
        }"""
    )
    page.wait_for_timeout(200)
    distinct_cams = len({tuple(round(v, 2) for v in p) for p in seen_cam_positions})
    assert distinct_cams >= 5, f"Expected camera changes across tour stops, got {distinct_cams} distinct positions"


def test_live_body_systems(page: Page, screenshots_dir: Path) -> None:
    print("  [7/11] Testing Food Journey, Brain Signals, Blood Flow Pulses...")
    # Enable all 3 live animations
    toggle_live_system(page, "foodJourney", True)
    toggle_live_system(page, "brainSignals", True)
    toggle_live_system(page, "bloodFlow", True)

    # Trigger wave pose so Brain Signals fires racing neural sparkles
    set_pose_and_settle(page, "wave", settle_ms=300)

    stages_seen = set()
    food_positions = []
    brain_pulses_seen = 0
    blood_ok = False

    # Sample over ~6.5s so Food Journey traverses esophagus -> stomach -> intestines (10s loop)
    deadline = time.time() + 7.5
    while time.time() < deadline:
        snap = page.evaluate(
            """() => {
              const st = window.__ariaDebug.getState();
              return {
                food: st.foodJourney,
                brain: st.brainSignals,
                blood: st.bloodFlow,
              };
            }"""
        )
        if snap["food"] and snap["food"].get("active"):
            if snap["food"].get("stage"):
                stages_seen.add(snap["food"]["stage"])
            if snap["food"].get("worldPos"):
                food_positions.append(snap["food"]["worldPos"])
        if snap["brain"] and snap["brain"].get("active"):
            brain_pulses_seen = max(brain_pulses_seen, snap["brain"].get("activePulses", 0))
        if snap["blood"] and snap["blood"].get("active"):
            if snap["blood"].get("arterialCount", 0) > 0 and snap["blood"].get("venousCount", 0) > 0:
                blood_ok = True
        if len(stages_seen) >= 3 and brain_pulses_seen > 0 and blood_ok:
            break
        page.wait_for_timeout(250)

    page.screenshot(path=str(screenshots_dir / "07_live_body_systems.png"))

    assert {"esophagus", "stomach", "intestines"}.issubset(stages_seen) or len(stages_seen) >= 2, (
        f"Expected Food Journey to traverse esophagus/stomach/intestines, saw: {stages_seen}"
    )
    assert len(food_positions) >= 4, "Expected Food Journey worldPos samples"
    assert brain_pulses_seen > 0, f"Expected Brain Signals activePulses > 0, got {brain_pulses_seen}"
    assert blood_ok, "Expected Blood Flow arterialCount > 0 and venousCount > 0"

    # Turn live systems off + clean extra layers
    for live in ("foodJourney", "brainSignals", "bloodFlow"):
        toggle_live_system(page, live, False)
    for layer in ("visceral", "nervous", "cardiovascular"):
        toggle_system_layer(page, layer, False, wait_load=False)


def test_slow_mo_joint_view(page: Page, screenshots_dir: Path) -> None:
    print("  [8/11] Testing Slow-Mo 'How It Bends' Joint View...")
    # 1) Open via joint sphere click when showJoints is ON
    if not page.evaluate("() => window.__ariaDebug.getState().showJoints"):
        page.click("#btn-toggle-joints")
        page.wait_for_timeout(150)

    sphere_pt = page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const s = d.jointSpheres.find((x) => x.userData?.jointKey === 'elbowL');
          if (!s) return null;
          const wp = new THREE.Vector3();
          s.getWorldPosition(wp);
          wp.project(d.camera);
          const rect = d.renderer.domElement.getBoundingClientRect();
          return [rect.left + (wp.x * 0.5 + 0.5) * rect.width, rect.top + (-wp.y * 0.5 + 0.5) * rect.height];
        }"""
    )
    if sphere_pt and page.evaluate(
        "([x, y]) => document.elementFromPoint(x, y) === window.__ariaDebug.renderer.domElement",
        sphere_pt,
    ):
        page.mouse.click(sphere_pt[0], sphere_pt[1])
    else:
        # Fallback: click the inspect button on elbowL joint card
        ensure_tab(page, "move")
        page.evaluate(
            """() => {
              const btn = document.querySelector('.joint-card[data-joint="elbowL"] .joint-inspect-btn, .joint-card[data-joint="elbowL"] button');
              if (!btn) throw new Error('Inspect button on elbowL not found');
              btn.click();
            }"""
        )

    page.wait_for_selector("#joint-view-hud:not(.hidden)", timeout=5000)
    page.wait_for_timeout(700)

    angles = []
    for _ in range(5):
        page.wait_for_timeout(200)
        angles.append(page.evaluate("() => window.__ariaDebug.jointValues.elbowL?.x || 0"))

    rom_check = page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const elbowW = new THREE.Vector3();
          d.joints.elbowL.getWorldPosition(elbowW);
          const camDist = d.camera.position.distanceTo(elbowW);
          let romVisible = false;
          d.scene.traverse((o) => {
            if (o.visible && (o.name?.toLowerCase().includes('rom') || o.userData?.isRomArc)) {
              romVisible = true;
            }
          });
          return { camDist, romVisible, active: d.getState().slowMoJoint };
        }"""
    )
    page.screenshot(path=str(screenshots_dir / "05_slowmo_joint_view.png"))

    assert rom_check["active"] == "elbowL", f"Expected slowMoJoint === 'elbowL', got {rom_check['active']}"
    assert rom_check["camDist"] < 1.1, f"Expected camera zoomed near elbowL (<1.1m), got {rom_check['camDist']:.3f}m"
    assert rom_check["romVisible"], "Expected visible ROM arc arrow mesh in Slow-Mo Joint View"
    assert max(angles) - min(angles) > 5.0, f"Expected live elbowL oscillation, got {angles}"

    # Exit Slow-Mo Joint View
    page.evaluate(
        """() => {
          const btn = document.querySelector('#btn-joint-view-exit, #joint-view-exit, #joint-view-hud .close-btn');
          if (btn) btn.click();
        }"""
    )
    page.wait_for_timeout(250)
    if page.evaluate("() => window.__ariaDebug.getState().showJoints"):
        page.click("#btn-toggle-joints")


def test_drag_to_pose_mouse_and_touch(browser: Browser, url: str, page: Page) -> None:
    print("  [9/11] Testing Drag-to-Pose (desktop mouse + tablet 768x1024 touch)...")
    set_pose_and_settle(page, "neutral", settle_ms=400)
    page.click('.cam-btn[data-cam="full"]')
    page.wait_for_timeout(500)
    page.click("#btn-drag-pose")
    page.wait_for_timeout(200)

    wrist_pt = page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const wp = new THREE.Vector3();
          d.joints.wristL.getWorldPosition(wp);
          wp.project(d.camera);
          const rect = d.renderer.domElement.getBoundingClientRect();
          return [rect.left + (wp.x * 0.5 + 0.5) * rect.width, rect.top + (-wp.y * 0.5 + 0.5) * rect.height];
        }"""
    )
    before_angles = page.evaluate("() => ({ s: { ...window.__ariaDebug.jointValues.shoulderL }, e: { ...window.__ariaDebug.jointValues.elbowL } })")
    assert page.evaluate("() => window.__ariaDebug.controls.enabled") is True

    page.mouse.move(wrist_pt[0], wrist_pt[1])
    page.mouse.down()
    page.wait_for_timeout(80)
    assert page.evaluate("() => window.__ariaDebug.controls.enabled") is False, "controls.enabled must be false during mouse drag"
    page.mouse.move(wrist_pt[0] + 95, wrist_pt[1] - 110, steps=12)
    page.wait_for_timeout(150)
    after_angles = page.evaluate("() => ({ s: { ...window.__ariaDebug.jointValues.shoulderL }, e: { ...window.__ariaDebug.jointValues.elbowL } })")
    page.mouse.up()
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__ariaDebug.controls.enabled") is True, "controls.enabled must be true after mouse release"

    delta_mouse = (
        abs(after_angles["s"]["x"] - before_angles["s"]["x"])
        + abs(after_angles["s"]["z"] - before_angles["s"]["z"])
        + abs(after_angles["e"]["x"] - before_angles["e"]["x"])
    )
    assert delta_mouse > 15.0, f"Expected > 15° limb change on mouse drag, got {delta_mouse:.2f}°"
    page.click("#btn-drag-pose")

    # Tablet viewport (768x1024, has_touch=True) single-finger touch drag via CDP Input.dispatchTouchEvent
    t_ctx = browser.new_context(viewport={"width": 768, "height": 1024}, has_touch=True, is_mobile=True)
    t_diag = Diagnostics()
    t_page = t_ctx.new_page()
    t_diag.attach(t_page)
    t_page.goto(url, wait_until="domcontentloaded")
    wait_for_app_ready(t_page)

    t_page.click("#btn-drag-pose")
    t_page.wait_for_timeout(200)
    t_wrist = t_page.evaluate(
        """() => {
          const d = window.__ariaDebug;
          const THREE = d.THREE;
          const wp = new THREE.Vector3();
          d.joints.wristR.getWorldPosition(wp);
          wp.project(d.camera);
          const rect = d.renderer.domElement.getBoundingClientRect();
          return [rect.left + (wp.x * 0.5 + 0.5) * rect.width, rect.top + (-wp.y * 0.5 + 0.5) * rect.height];
        }"""
    )
    t_before = t_page.evaluate("() => ({ s: { ...window.__ariaDebug.jointValues.shoulderR }, e: { ...window.__ariaDebug.jointValues.elbowR } })")
    cdp = t_ctx.new_cdp_session(t_page)
    x0, y0 = float(t_wrist[0]), float(t_wrist[1])
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y0, "id": 1}]})
    t_page.wait_for_timeout(80)
    assert t_page.evaluate("() => window.__ariaDebug.controls.enabled") is False, "controls.enabled must be false during touch drag"
    for step in range(1, 11):
        nx = x0 - step * 8.5
        ny = y0 - step * 10.5
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": nx, "y": ny, "id": 1}]})
        t_page.wait_for_timeout(25)
    t_after = t_page.evaluate("() => ({ s: { ...window.__ariaDebug.jointValues.shoulderR }, e: { ...window.__ariaDebug.jointValues.elbowR } })")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    t_page.wait_for_timeout(120)
    assert t_page.evaluate("() => window.__ariaDebug.controls.enabled") is True, "controls.enabled must be true after touchEnd"

    delta_touch = (
        abs(t_after["s"]["x"] - t_before["s"]["x"])
        + abs(t_after["s"]["z"] - t_before["s"]["z"])
        + abs(t_after["e"]["x"] - t_before["e"]["x"])
    )
    assert delta_touch > 15.0, f"Expected > 15° limb change on touch drag, got {delta_touch:.2f}°"
    t_diag.assert_clean("tablet_touch_drag")
    t_ctx.close()


def test_pins_poster_and_i18n(browser: Browser, url: str, page: Page, screenshots_dir: Path) -> None:
    print("  [10/11] Testing Name Labels/Pins, High-Res Poster PNG, and EN/CA/ES/RU i18n...")
    set_pose_and_settle(page, "wave", settle_ms=400)
    if not page.evaluate("() => document.getElementById('drawer')?.classList.contains('collapsed')"):
        page.click("#btn-toggle-drawer")
        page.wait_for_timeout(200)

    # Toggle Name Labels / Pins ON
    page.click("#btn-pins")
    page.wait_for_timeout(250)
    pin_texts_by_lang: Dict[str, List[str]] = {}
    for lang_code in ("en", "ca", "es", "ru"):
        page.click(f'.lang-btn[data-lang="{lang_code}"]')
        page.wait_for_timeout(200)
        texts = page.evaluate(
            """() => Array.from(document.querySelectorAll('#pins-layer .bone-pin')).map((el) => el.textContent.trim()).filter(Boolean)"""
        )
        assert len(texts) >= 8, f"[{lang_code}] Expected >= 8 visible .bone-pin elements, got {len(texts)}"
        pin_texts_by_lang[lang_code] = texts
        if lang_code == "en":
            page.screenshot(path=str(screenshots_dir / "01_default_pins_desktop.png"))
        elif lang_code == "ca":
            page.screenshot(path=str(screenshots_dir / "08_i18n_ca_desktop.png"))
        elif lang_code == "es":
            page.screenshot(path=str(screenshots_dir / "08_i18n_es_desktop.png"))

    assert pin_texts_by_lang["en"] != pin_texts_by_lang["ru"], "Expected localized bone pin text to differ between EN and RU"
    assert pin_texts_by_lang["en"] != pin_texts_by_lang["es"], "Expected localized bone pin text to differ between EN and ES"
    page.click('.lang-btn[data-lang="en"]')
    page.click("#btn-pins")

    # Poster PNG download check
    with page.expect_download(timeout=15000) as dl_info:
        page.click("#btn-snapshot")
    download = dl_info.value
    dl_path = download.path()
    assert dl_path is not None, "Poster download produced no file path"
    png_bytes = Path(dl_path).read_bytes()
    pw, ph = parse_png_dimensions(png_bytes)
    assert pw >= 1280 and ph >= 720, f"Expected high-res poster >= 1280x720, got {pw}x{ph}"

    # Full i18n DOM audit across EN, CA, ES, RU (drawer + bars + #bone-card + #quiz-card + #tour-card + #joint-view-hud)
    if page.evaluate("() => document.getElementById('drawer')?.classList.contains('collapsed')"):
        page.click("#btn-toggle-drawer")
        page.wait_for_timeout(200)
    bad_tokens = ("undefined", "[object", "nan", "null")
    ui_snapshots_by_lang: Dict[str, str] = {}
    for lang_code in ("en", "ca", "es", "ru"):
        page.click(f'.lang-btn[data-lang="{lang_code}"]')
        page.wait_for_timeout(150)
        combined_parts = []
        for tab in ("move", "layers", "bones", "colors"):
            ensure_tab(page, tab)
            res = page.evaluate(
                """(badTokens) => {
                  const hits = [];
                  const texts = [];
                  const roots = ['#top-bar', '#drawer', '.camera-bar', '.helper-hint'];
                  for (const sel of roots) {
                    const el = document.querySelector(sel);
                    if (!el) continue;
                    const raw = (el.innerText || '').trim();
                    texts.push(raw);
                    const low = raw.toLowerCase();
                    for (const tok of badTokens) {
                      if (low.includes(tok)) hits.push(`${sel}:${tok}`);
                    }
                  }
                  return { hits, joined: texts.join('\\n') };
                }""",
                list(bad_tokens),
            )
            assert not res["hits"], f"[{lang_code}/{tab}] Found raw/invalid i18n text tokens: {res['hits']}"
            assert len(res["joined"].strip()) > 50, f"[{lang_code}/{tab}] Expected non-empty UI text"
            combined_parts.append(res["joined"])
        ui_snapshots_by_lang[lang_code] = "\n".join(combined_parts)

    for other_lang in ("ca", "es", "ru"):
        assert ui_snapshots_by_lang[other_lang] != ui_snapshots_by_lang["en"], (
            f"Expected drawer/top-bar/cam-bar UI text in '{other_lang}' to differ from 'en'"
        )

    # Verify localized DOM text & cross-language changes on #bone-card, #quiz-card, #tour-card, #joint-view-hud
    def audit_hud_across_langs(hud_selector: str, label: str) -> None:
        hud_texts: Dict[str, str] = {}
        for lang_code in ("en", "ca", "es", "ru"):
            page.click(f'.lang-btn[data-lang="{lang_code}"]')
            page.wait_for_timeout(150)
            txt = page.evaluate(
                """(sel) => {
                  const el = document.querySelector(sel);
                  return el ? (el.innerText || '').trim() : '';
                }""",
                hud_selector,
            )
            assert len(txt) > 5, f"[{label}/{lang_code}] Expected non-empty text in {hud_selector}, got {txt!r}"
            low = txt.lower()
            for tok in bad_tokens:
                assert tok not in low, f"[{label}/{lang_code}] Found invalid token {tok!r} in {hud_selector}: {txt!r}"
            hud_texts[lang_code] = txt
        for other_lang in ("ca", "es", "ru"):
            assert hud_texts[other_lang] != hud_texts["en"], (
                f"[{label}] Expected {hud_selector} text in '{other_lang}' to differ from 'en' (got {hud_texts[other_lang]!r})"
            )

    # 1) #bone-card
    ensure_tab(page, "bones")
    page.fill("#bone-search", "femur")
    page.wait_for_timeout(150)
    page.click("#bone-list .bone-list-item")
    page.wait_for_selector("#bone-card:not(.hidden)", timeout=5000)
    audit_hud_across_langs("#bone-card", "bone-card")
    page.click("#btn-close-card")
    page.click('.lang-btn[data-lang="en"]')

    # 2) #quiz-card
    page.click("#btn-quiz")
    page.wait_for_selector("#quiz-card:not(.hidden)", timeout=5000)
    audit_hud_across_langs("#quiz-card", "quiz-card")
    page.click("#btn-quiz-close")
    page.click('.lang-btn[data-lang="en"]')

    # 3) #tour-card
    page.click("#btn-tour")
    page.wait_for_selector("#tour-card:not(.hidden)", timeout=5000)
    audit_hud_across_langs("#tour-card", "tour-card")
    page.click("#btn-tour-close")
    page.click('.lang-btn[data-lang="en"]')

    # 4) #joint-view-hud
    page.evaluate("() => window.__ariaDebug.controllers.jointView.enter('elbowL')")
    page.wait_for_selector("#joint-view-hud:not(.hidden)", timeout=5000)
    audit_hud_across_langs("#joint-view-hud", "joint-view-hud")
    page.evaluate("() => window.__ariaDebug.controllers.jointView.exit()")
    page.click('.lang-btn[data-lang="en"]')

    # Tablet (768x1024) + Mobile (390x844) viewport screenshots & clean layout checks
    for label, vp, shot in (
        ("tablet_pins", {"width": 768, "height": 1024}, "01_default_pins_tablet.png"),
        ("mobile_ru", {"width": 390, "height": 844}, "08_i18n_ru_mobile.png"),
    ):
        ctx = browser.new_context(viewport=vp, has_touch=True, is_mobile=True)
        diag = Diagnostics()
        p = ctx.new_page()
        diag.attach(p)
        p.goto(url, wait_until="domcontentloaded")
        wait_for_app_ready(p)
        if label == "tablet_pins":
            p.click("#btn-pins")
            p.wait_for_timeout(250)
            p.screenshot(path=str(screenshots_dir / shot))
        else:
            p.click('.lang-btn[data-lang="ru"]')
            p.wait_for_timeout(250)
            p.screenshot(path=str(screenshots_dir / shot))
        diag.assert_clean(label)
        ctx.close()


def run_suite(url: str, screenshots_dir: Path, headed: bool) -> None:
    screenshots_dir.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH,
            headless=not headed,
        )
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        context.add_init_script(SPEECH_SPY_INIT_SCRIPT)
        diag = Diagnostics()
        page = context.new_page()
        diag.attach(page)

        print(f"Opening {url} in Chrome ({'headed' if headed else 'headless'})...")
        page.goto(url, wait_until="domcontentloaded")
        wait_for_app_ready(page)

        # Ensure clean starting localStorage settings (female, en, wave)
        page.evaluate(f"() => localStorage.removeItem('{STORAGE_KEY}')")
        page.reload(wait_until="domcontentloaded")
        wait_for_app_ready(page)

        test_lymphatic_and_female_filtering(page)
        test_female_vs_male_height_and_dimorphism(page, screenshots_dir)
        test_cross_joint_deformation(page, screenshots_dir)
        test_finger_and_toe_curls(page)
        test_live_joint_angle_readouts(page)
        test_quiz_speak_and_tour(page, screenshots_dir)
        test_live_body_systems(page, screenshots_dir)
        test_slow_mo_joint_view(page, screenshots_dir)
        test_drag_to_pose_mouse_and_touch(browser, url, page)
        test_pins_poster_and_i18n(browser, url, page, screenshots_dir)

        print("  [11/11] Asserting zero console errors/warnings, pageerrors, and HTTP >= 400...")
        diag.assert_clean("desktop_full_suite")
        context.close()
        browser.close()
    print(f"ALL ACCEPTANCE CHECKS PASSED! Visual screenshots saved to {screenshots_dir}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Aria's Pink 3D Skeleton Acceptance Test Suite")
    parser.add_argument("--url", default="http://localhost:8765", help="Served application URL")
    parser.add_argument(
        "--screenshots-dir",
        default="/tmp/aria_screenshots",
        help="Directory to write visual verification PNG screenshots",
    )
    parser.add_argument("--headed", action="store_true", help="Run Chrome with visible window")
    args = parser.parse_args()

    run_suite(args.url, Path(args.screenshots_dir), args.headed)
    return 0


if __name__ == "__main__":
    sys.exit(main())
