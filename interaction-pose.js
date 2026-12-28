import * as THREE from 'three';

const DEG = Math.PI / 180;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function clamp01(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function wrapDeg180(deg) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}

/**
 * Slow-Mo "How It Bends" Joint View controller with 3D Range-of-Motion arc arrow.
 */
export function createJointViewController({
  scene,
  camera,
  controls,
  joints,
  jointMeta,
  targetJointValues,
  jointValues,
  setCamGoal,
  getUI,
  getLang,
  onExit,
}) {
  let activeJoint = null;
  let slowTime = 0;
  let romIndicatorGroup = null;
  let romMarker = null;
  let romDirSign = -1;
  let romRadius = 0.1;
  let wiredHudExit = false;

  const DISTAL_UP_JOINTS = new Set(['pelvis', 'lumbar', 'thoracic', 'neck', 'head']);

  function getJointViewParams(jointKey) {
    if (jointKey === 'jaw') return { dist: 0.38, radius: 0.065 };
    if (
      jointKey === 'wristL' ||
      jointKey === 'wristR' ||
      jointKey === 'ankleL' ||
      jointKey === 'ankleR' ||
      jointKey === 'neck' ||
      jointKey === 'head'
    ) {
      return { dist: 0.48, radius: 0.085 };
    }
    if (jointKey === 'elbowL' || jointKey === 'elbowR' || jointKey === 'kneeL' || jointKey === 'kneeR') {
      return { dist: 0.56, radius: 0.105 };
    }
    return { dist: 0.72, radius: 0.12 };
  }

  function pointOnRomArc(thetaRad) {
    return new THREE.Vector3(0, romDirSign * Math.cos(thetaRad), romDirSign * Math.sin(thetaRad)).multiplyScalar(
      romRadius
    );
  }

  function disposeRomIndicator() {
    if (!romIndicatorGroup) return;
    romIndicatorGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    romIndicatorGroup.parent?.remove(romIndicatorGroup);
    romIndicatorGroup = null;
    romMarker = null;
  }

  function buildRomIndicator(jointKey) {
    disposeRomIndicator();
    const pivot = joints[jointKey];
    const meta = jointMeta[jointKey];
    const ax0 = meta?.axes?.[0];
    if (!pivot || !ax0) return;

    const { radius } = getJointViewParams(jointKey);
    romRadius = radius;
    romDirSign = DISTAL_UP_JOINTS.has(jointKey) ? 1 : -1;

    romIndicatorGroup = new THREE.Group();
    romIndicatorGroup.name = `romIndicator_${jointKey}`;
    romIndicatorGroup.position.copy(pivot.position);

    const parent = pivot.parent || scene;
    parent.add(romIndicatorGroup);

    const minRad = ax0.min * DEG;
    const maxRad = ax0.max * DEG;
    const steps = 32;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const theta = minRad + ((maxRad - minRad) * i) / steps;
      pts.push(pointOnRomArc(theta));
    }

    const arcCurve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(arcCurve, 32, 0.0045, 10, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: '#ff3f8e',
      emissive: '#ff2e88',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    const arcMesh = new THREE.Mesh(tubeGeo, tubeMat);
    arcMesh.renderOrder = 10;
    romIndicatorGroup.add(arcMesh);

    // Cone arrowheads at minDeg and maxDeg
    const coneGeo = new THREE.ConeGeometry(0.011, 0.026, 12);
    const coneMat = new THREE.MeshStandardMaterial({
      color: '#ff5ca8',
      emissive: '#ec2e8a',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const upVec = new THREE.Vector3(0, 1, 0);

    const tangentAt = (theta) =>
      new THREE.Vector3(0, -romDirSign * Math.sin(theta), romDirSign * Math.cos(theta)).normalize();

    const maxCone = new THREE.Mesh(coneGeo, coneMat);
    maxCone.position.copy(pointOnRomArc(maxRad));
    maxCone.quaternion.setFromUnitVectors(upVec, tangentAt(maxRad));
    maxCone.renderOrder = 10;
    romIndicatorGroup.add(maxCone);

    const minCone = new THREE.Mesh(coneGeo.clone(), coneMat.clone());
    minCone.position.copy(pointOnRomArc(minRad));
    minCone.quaternion.setFromUnitVectors(upVec, tangentAt(minRad).negate());
    minCone.renderOrder = 10;
    romIndicatorGroup.add(minCone);

    // Live animated angle marker sphere
    const markerGeo = new THREE.SphereGeometry(0.014, 16, 16);
    const markerMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 1.0,
      roughness: 0.15,
      depthTest: false,
    });
    romMarker = new THREE.Mesh(markerGeo, markerMat);
    romMarker.renderOrder = 11;
    const curDeg = jointValues[jointKey]?.[ax0.key] ?? 0;
    romMarker.position.copy(pointOnRomArc(curDeg * DEG));
    romIndicatorGroup.add(romMarker);
  }

  function ensureHudDom(hud) {
    if (!hud) return null;
    // Support pre-rendered M1 child elements in index.html, otherwise construct clean fallback structure
    let nameEl = hud.querySelector('#joint-view-title, #joint-view-name, .joint-view-name, .joint-view-title');
    let typeEl = hud.querySelector('#joint-view-type, .joint-view-type, .joint-type-tag');
    let angleEl = hud.querySelector('#joint-view-angle, .joint-view-angle, .val-readout');
    let tipEl = hud.querySelector('#joint-view-tip, .joint-view-tip');
    let hintEl = hud.querySelector('#joint-view-hint, .hud-sub-hint');
    let exitBtn = hud.querySelector('#btn-joint-view-exit, #joint-view-exit, .joint-view-exit, .close-btn');
    let badgeEl = hud.querySelector('#joint-view-badge, .joint-view-badge');

    if (!nameEl || !angleEl || !exitBtn) {
      hud.innerHTML = `
        <div class="hud-card-top">
          <span class="region-badge" id="joint-view-badge">💫 How It Bends</span>
          <button class="close-btn" id="btn-joint-view-exit" aria-label="Exit">×</button>
        </div>
        <div id="joint-view-title"></div>
        <div class="joint-view-meta">
          <span class="joint-type-tag" id="joint-view-type"></span>
          <span class="stat-pill" id="joint-view-angle">0°</span>
        </div>
        <div id="joint-view-tip"></div>
        <div id="joint-view-hint" class="hud-sub-hint"></div>
      `;
      nameEl = hud.querySelector('#joint-view-title');
      typeEl = hud.querySelector('#joint-view-type');
      angleEl = hud.querySelector('#joint-view-angle');
      tipEl = hud.querySelector('#joint-view-tip');
      hintEl = hud.querySelector('#joint-view-hint');
      exitBtn = hud.querySelector('#btn-joint-view-exit');
      badgeEl = hud.querySelector('#joint-view-badge');
      wiredHudExit = false;
    }

    if (exitBtn && !wiredHudExit) {
      exitBtn.addEventListener('click', () => exit());
      wiredHudExit = true;
    }

    return { nameEl, typeEl, angleEl, tipEl, hintEl, exitBtn, badgeEl };
  }

  function refreshTranslations() {
    if (!activeJoint) return;
    const hud = document.getElementById('joint-view-hud');
    if (!hud) return;
    const els = ensureHudDom(hud);
    if (!els) return;

    const u = (typeof getUI === 'function' ? getUI() : null) || {};
    const meta = jointMeta[activeJoint];
    const jm = u.jointsMeta?.[activeJoint];
    const jLabel = jm ? jm[0] : meta?.label || activeJoint;
    const jType = jm ? jm[1] : meta?.type || '';
    const jTip = u.jointTips?.[activeJoint] || jm?.[3] || meta?.tip || '';
    const badgeLabel = u.jointView?.howItBends || u.jointView?.title || 'How It Bends';
    const hintLabel = u.jointView?.hint || '';
    const exitLabel = u.jointView?.exit || u.close || 'Exit';

    if (els.badgeEl) els.badgeEl.textContent = `💫 ${badgeLabel}`;
    if (els.nameEl) els.nameEl.textContent = `${meta?.emoji || '✨'} ${jLabel}`;
    if (els.typeEl) els.typeEl.textContent = jType;
    if (els.tipEl) els.tipEl.textContent = jTip;
    if (els.hintEl) els.hintEl.textContent = hintLabel;
    if (els.exitBtn) {
      els.exitBtn.textContent = '×';
      els.exitBtn.setAttribute('aria-label', exitLabel);
      els.exitBtn.title = exitLabel;
    }
  }

  function updateAngleReadout() {
    if (!activeJoint) return;
    const hud = document.getElementById('joint-view-hud');
    if (!hud) return;
    const els = ensureHudDom(hud);
    const ax0 = jointMeta[activeJoint]?.axes?.[0];
    if (!els?.angleEl || !ax0) return;
    const deg = Math.round(jointValues[activeJoint]?.[ax0.key] ?? 0);
    els.angleEl.textContent = `${deg}°`;
  }

  function enter(jointKey) {
    if (!jointKey || !joints[jointKey] || !jointMeta[jointKey]) return false;

    const ax0 = jointMeta[jointKey].axes?.[0];
    activeJoint = jointKey;

    if (ax0) {
      const curDeg = jointValues[jointKey]?.[ax0.key] ?? 0;
      const span = ax0.max - ax0.min || 1;
      const norm = clamp01((curDeg - ax0.min) / span);
      slowTime = Math.asin(clamp(norm * 2 - 1, -1, 1)) / 1.6;
    } else {
      slowTime = 0;
    }

    buildRomIndicator(jointKey);

    const wp = new THREE.Vector3();
    joints[jointKey].updateWorldMatrix(true, false);
    joints[jointKey].getWorldPosition(wp);
    const { dist } = getJointViewParams(jointKey);
    const sideSign = jointKey.endsWith('R') ? -1 : 1;
    const offset = new THREE.Vector3(sideSign * 0.68, 0.18, 0.72).normalize().multiplyScalar(dist);
    setCamGoal?.(wp.clone().add(offset), wp);

    const hud = document.getElementById('joint-view-hud');
    if (hud) {
      hud.classList.remove('hidden');
      refreshTranslations();
      updateAngleReadout();
    }

    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      const drawer = document.getElementById('drawer');
      if (drawer && !drawer.classList.contains('collapsed')) {
        drawer.classList.add('collapsed');
        document.getElementById('btn-toggle-drawer')?.classList.remove('active');
      }
    }

    return true;
  }

  function update(dt) {
    if (!activeJoint) return;
    const meta = jointMeta[activeJoint];
    const ax0 = meta?.axes?.[0];
    if (!ax0) return;

    slowTime += dt;
    const s = Math.sin(slowTime * 1.6) * 0.5 + 0.5;
    const targetDeg = ax0.min + (ax0.max - ax0.min) * s;

    if (targetJointValues[activeJoint]) {
      targetJointValues[activeJoint][ax0.key] = targetDeg;
      for (let i = 1; i < meta.axes.length; i++) {
        const secKey = meta.axes[i].key;
        if (activeJoint === 'shoulderL' && secKey === 'z') targetJointValues[activeJoint][secKey] = 12;
        else if (activeJoint === 'shoulderR' && secKey === 'z') targetJointValues[activeJoint][secKey] = -12;
        else targetJointValues[activeJoint][secKey] = 0;
      }
    }

    if (romMarker) {
      const liveDeg = jointValues[activeJoint]?.[ax0.key] ?? targetDeg;
      romMarker.position.copy(pointOnRomArc(liveDeg * DEG));
    }
    updateAngleReadout();
  }

  function exit() {
    if (!activeJoint) return;
    const prev = activeJoint;
    activeJoint = null;
    disposeRomIndicator();
    const hud = document.getElementById('joint-view-hud');
    if (hud) hud.classList.add('hidden');
    onExit?.(prev);
  }

  return {
    enter,
    exit,
    isActive: () => activeJoint !== null,
    getActiveJoint: () => activeJoint,
    getRomIndicator: () => romIndicatorGroup,
    update,
    refreshTranslations,
  };
}

/**
 * Drag-to-Pose 2-bone analytical IK controller with capture-phase pointer priority over OrbitControls
 * and full mouse + single-finger touch/tablet support.
 */
export function createDragPoseController({
  renderer,
  camera,
  controls,
  joints,
  jointMeta,
  targetJointValues,
  jointValues,
  getBoneEntryFromObject,
  onLimbGrab,
  onAnglesChanged,
}) {
  let enabled = false;
  let isDraggingLimb = false;
  let activeLimb = null;
  let dragPointerId = null;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const camDir = new THREE.Vector3();
  const intersectPt = new THREE.Vector3();
  const grabOffset = new THREE.Vector3();

  const LIMB_SPECS = [
    { limbKey: 'handL', endJoint: 'wristL', midJoint: 'elbowL', rootJoint: 'shoulderL', isArm: true, sideSign: 1 },
    { limbKey: 'handR', endJoint: 'wristR', midJoint: 'elbowR', rootJoint: 'shoulderR', isArm: true, sideSign: -1 },
    { limbKey: 'footL', endJoint: 'ankleL', midJoint: 'kneeL', rootJoint: 'hipL', isArm: false, sideSign: 1 },
    { limbKey: 'footR', endJoint: 'ankleR', midJoint: 'kneeR', rootJoint: 'hipR', isArm: false, sideSign: -1 },
  ];
  const LIMB_BY_KEY = Object.fromEntries(LIMB_SPECS.map((s) => [s.limbKey, s]));

  // Build 4 glowing translucent grab handles attached to wristL, wristR, ankleL, ankleR
  const dragHandles = [];
  const handleByLimb = {};

  LIMB_SPECS.forEach((spec) => {
    const parentJoint = joints[spec.endJoint];
    if (!parentJoint) return;

    const geo = new THREE.SphereGeometry(0.052, 18, 18);
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#ff5ca8',
      emissive: '#ff2e88',
      emissiveIntensity: 0.55,
      roughness: 0.2,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const sphere = new THREE.Mesh(geo, mat);
    sphere.name = `dragHandle_${spec.limbKey}`;
    sphere.userData.isDragHandle = true;
    sphere.userData.limbKey = spec.limbKey;
    sphere.visible = false;
    sphere.renderOrder = 8;

    const ringGeo = new THREE.TorusGeometry(0.064, 0.0045, 10, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.userData.isDragHandleChild = true;
    sphere.add(ring);

    parentJoint.add(sphere);
    dragHandles.push(sphere);
    handleByLimb[spec.limbKey] = sphere;
  });

  function setHandleHighlight(limbKey, active) {
    const h = handleByLimb[limbKey];
    if (!h) return;
    h.scale.setScalar(active ? 1.24 : 1.0);
    h.material.opacity = active ? 0.72 : 0.42;
    h.material.emissiveIntensity = active ? 1.15 : 0.55;
  }

  function updatePointer(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / (rect.width || 1)) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / (rect.height || 1)) * 2 + 1;
  }

  function isGrabbableDistalBone(obj, limbSpec) {
    if (!obj || !obj.isMesh || !obj.visible) return false;
    if (obj.userData?.isDragHandle || obj.userData?.isDragHandleChild || obj.userData?.jointKey) return false;
    if (typeof getBoneEntryFromObject === 'function') {
      const entry = getBoneEntryFromObject(obj);
      if (!entry) return false;
      const r = entry.info.region;
      const b = entry.info.base.toLowerCase();
      if (limbSpec.isArm) {
        return r === 'hand' || (r === 'arm' && (b === 'radius' || b === 'ulna'));
      }
      return r === 'foot' || (r === 'leg' && (b === 'tibia' || b === 'fibula' || b === 'patella'));
    }
    return true;
  }

  function findHitLimb(e) {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    // 1. Check grab handles first
    const visibleHandles = dragHandles.filter((h) => h.visible);
    if (visibleHandles.length > 0) {
      visibleHandles.forEach((h) => h.updateWorldMatrix(true, false));
      const handleHits = raycaster.intersectObjects(visibleHandles, false);
      if (handleHits.length > 0) {
        const hit = handleHits[0];
        const limbKey = hit.object.userData.limbKey;
        if (limbKey) return { limbKey, point: hit.point.clone() };
      }
    }

    // 2. Check distal limb bone meshes (hand/forearm or foot/shin)
    const candidatePairs = [];
    LIMB_SPECS.forEach((spec) => {
      const roots = [joints[spec.endJoint], joints[spec.midJoint]].filter(Boolean);
      roots.forEach((j) => {
        j.traverse((obj) => {
          if (isGrabbableDistalBone(obj, spec)) {
            candidatePairs.push({ obj, limbKey: spec.limbKey });
          }
        });
      });
    });

    if (candidatePairs.length > 0) {
      const objs = candidatePairs.map((p) => p.obj);
      const hits = raycaster.intersectObjects(objs, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const found = candidatePairs.find((p) => p.obj === hitObj);
        if (found) return { limbKey: found.limbKey, point: hits[0].point.clone() };
      }
    }

    return null;
  }

  function getAxisLimits(jointKey) {
    const map = {};
    const axes = jointMeta[jointKey]?.axes || [];
    axes.forEach((a) => {
      map[a.key] = { min: a.min, max: a.max };
    });
    return map;
  }

  function clampEulerToLimits(euler, limits) {
    const xDeg = euler.x / DEG;
    const yDeg = euler.y / DEG;
    const zDeg = euler.z / DEG;

    const scoreBranch = (dx, dy, dz) => {
      let penalty = 0;
      const check = (val, lim) => {
        if (!lim) return 0;
        if (val < lim.min) return lim.min - val;
        if (val > lim.max) return val - lim.max;
        return 0;
      };
      penalty += check(dx, limits.x);
      penalty += check(dy, limits.y);
      penalty += check(dz, limits.z);
      return penalty;
    };

    const altX = wrapDeg180(xDeg + 180);
    const altY = wrapDeg180(180 - yDeg);
    const altZ = wrapDeg180(zDeg + 180);

    const p1 = scoreBranch(xDeg, yDeg, zDeg);
    const p2 = scoreBranch(altX, altY, altZ);
    const [bx, by, bz] = p2 + 1e-4 < p1 ? [altX, altY, altZ] : [xDeg, yDeg, zDeg];

    return {
      x: limits.x ? clamp(bx, limits.x.min, limits.x.max) : 0,
      y: limits.y ? clamp(by, limits.y.min, limits.y.max) : 0,
      z: limits.z ? clamp(bz, limits.z.min, limits.z.max) : 0,
    };
  }

  function solveLimbIK(limbKey, targetWorld) {
    const spec = LIMB_BY_KEY[limbKey];
    if (!spec) return;
    const rootJoint = joints[spec.rootJoint];
    const midJoint = joints[spec.midJoint];
    const endJoint = joints[spec.endJoint];
    if (!rootJoint || !midJoint || !endJoint || !rootJoint.parent) return;

    rootJoint.parent.updateWorldMatrix(true, false);
    const targetInParent = rootJoint.parent.worldToLocal(targetWorld.clone());

    const v1 = midJoint.position.clone();
    const v2 = endJoint.position.clone();
    const L1 = v1.length();
    const L2 = v2.length();
    if (L1 < 1e-4 || L2 < 1e-4) return;

    const D = targetInParent.clone().sub(rootJoint.position);
    const rawLen = D.length();
    if (rawLen < 1e-5) return;
    const d = clamp(rawLen, Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.004);
    const DDir = D.clone().divideScalar(rawLen);

    const cosInt = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
    const bendRad = Math.max(0, Math.PI - Math.acos(cosInt));

    const midLimits = getAxisLimits(spec.midJoint);
    const midRawDeg = spec.isArm ? -bendRad / DEG : bendRad / DEG;
    const midXDeg = midLimits.x ? clamp(midRawDeg, midLimits.x.min, midLimits.x.max) : midRawDeg;
    const midYDeg = targetJointValues[spec.midJoint]?.y ?? 0;

    const qMid = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(midXDeg * DEG, midYDeg * DEG, 0, midJoint.rotation.order)
    );
    const endInRoot = v1.clone().add(v2.clone().applyQuaternion(qMid));
    const endLen = endInRoot.length();
    if (endLen < 1e-5) return;
    const dirEnd = endInRoot.clone().divideScalar(endLen);

    let poleLocal = v1.clone().addScaledVector(dirEnd, -v1.dot(dirEnd));
    if (poleLocal.lengthSq() < 1e-6) {
      poleLocal.set(0, 0, spec.isArm ? -1 : 1);
    }
    poleLocal.normalize();

    const polePref = spec.isArm
      ? new THREE.Vector3(spec.sideSign * 0.35, -0.15, -1.0).normalize()
      : new THREE.Vector3(spec.sideSign * 0.15, 0.0, 1.0).normalize();

    let poleTarget = polePref.clone().addScaledVector(DDir, -polePref.dot(DDir));
    if (poleTarget.lengthSq() < 1e-5) {
      const fb = new THREE.Vector3(spec.sideSign, -1, 0);
      poleTarget = fb.addScaledVector(DDir, -fb.dot(DDir));
    }
    poleTarget.normalize();

    const srcX = new THREE.Vector3().crossVectors(dirEnd, poleLocal).normalize();
    const srcZ = new THREE.Vector3().crossVectors(srcX, dirEnd).normalize();
    const dstX = new THREE.Vector3().crossVectors(DDir, poleTarget).normalize();
    const dstZ = new THREE.Vector3().crossVectors(dstX, DDir).normalize();

    const mSrc = new THREE.Matrix4().makeBasis(srcX, dirEnd, srcZ);
    const mDst = new THREE.Matrix4().makeBasis(dstX, DDir, dstZ);
    const mRot = mDst.multiply(mSrc.transpose());
    const qRoot = new THREE.Quaternion().setFromRotationMatrix(mRot);

    const euler = new THREE.Euler().setFromQuaternion(qRoot, rootJoint.rotation.order);
    const rootLimits = getAxisLimits(spec.rootJoint);
    const rootDeg = clampEulerToLimits(euler, rootLimits);

    // Apply immediately to both targetJointValues and jointValues + live pivots
    if (targetJointValues[spec.rootJoint]) {
      Object.assign(targetJointValues[spec.rootJoint], rootDeg);
    }
    if (jointValues[spec.rootJoint]) {
      Object.assign(jointValues[spec.rootJoint], rootDeg);
    }
    rootJoint.rotation.set(rootDeg.x * DEG, rootDeg.y * DEG, rootDeg.z * DEG);

    if (targetJointValues[spec.midJoint]) {
      targetJointValues[spec.midJoint].x = midXDeg;
    }
    if (jointValues[spec.midJoint]) {
      jointValues[spec.midJoint].x = midXDeg;
    }
    midJoint.rotation.set(midXDeg * DEG, (jointValues[spec.midJoint]?.y ?? 0) * DEG, 0);
  }

  function handlePointerDown(e) {
    if (!enabled) return false;
    if (e.pointerType === 'mouse' && e.button !== 0) return false;

    const hit = findHitLimb(e);
    if (!hit) return false;

    e.stopPropagation();
    if (e.cancelable) e.preventDefault();

    isDraggingLimb = true;
    activeLimb = hit.limbKey;
    dragPointerId = e.pointerId !== undefined ? e.pointerId : null;
    if (controls) controls.enabled = false;

    try {
      if (dragPointerId !== null) renderer.domElement.setPointerCapture?.(dragPointerId);
    } catch {
      // Ignore synthetic event capture errors
    }

    camera.getWorldDirection(camDir);
    dragPlane.setFromNormalAndCoplanarPoint(camDir, hit.point);

    const spec = LIMB_BY_KEY[activeLimb];
    const endJoint = joints[spec.endJoint];
    const endWorld = new THREE.Vector3();
    if (endJoint) {
      endJoint.updateWorldMatrix(true, false);
      endJoint.getWorldPosition(endWorld);
      grabOffset.copy(endWorld).sub(hit.point);
    } else {
      grabOffset.set(0, 0, 0);
    }

    setHandleHighlight(activeLimb, true);
    onLimbGrab?.(activeLimb);
    return true;
  }

  function handlePointerMove(e) {
    if (!isDraggingLimb || !activeLimb) return false;
    if (dragPointerId !== null && e.pointerId !== undefined && e.pointerId !== dragPointerId) return false;

    if (e.cancelable) e.preventDefault();
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
      const targetWorld = intersectPt.clone().add(grabOffset);
      solveLimbIK(activeLimb, targetWorld);
      onAnglesChanged?.(activeLimb);
    }
    return true;
  }

  function handlePointerUp(e) {
    if (!isDraggingLimb) return false;
    if (e && dragPointerId !== null && e.pointerId !== undefined && e.pointerId !== dragPointerId) return false;

    const prevLimb = activeLimb;
    const prevId = dragPointerId;
    isDraggingLimb = false;
    activeLimb = null;
    dragPointerId = null;

    if (prevLimb) setHandleHighlight(prevLimb, false);
    if (controls) controls.enabled = true;

    if (prevId !== null) {
      try {
        renderer.domElement.releasePointerCapture?.(prevId);
      } catch {
        // Ignore if not captured
      }
    }
    return true;
  }

  function setEnabled(bool) {
    enabled = !!bool;
    dragHandles.forEach((h) => {
      h.visible = enabled;
    });
    if (!enabled && isDraggingLimb) {
      handlePointerUp();
    }
  }

  const onWindowPointerUp = (e) => handlePointerUp(e);
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    isDragging: () => isDraggingLimb,
    getActiveLimb: () => activeLimb,
    getGrabHandles: () => dragHandles,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    dispose: () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerup', onWindowPointerUp);
        window.removeEventListener('pointercancel', onWindowPointerUp);
      }
      dragHandles.forEach((h) => {
        h.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) obj.material.dispose();
        });
        h.parent?.remove(h);
      });
    },
  };
}
