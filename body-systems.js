import * as THREE from 'three';

const DIGESTIVE_WAYPOINT_SPECS = [
  { id: 'esophagus-top', stage: 'esophagus', match: ['oesophagus', 'esophagus'], joint: 'neck', yFrac: 0.86 },
  { id: 'esophagus-mid', stage: 'esophagus', match: ['oesophagus', 'esophagus'], joint: 'thoracic', yFrac: 0.34 },
  { id: 'stomach', stage: 'stomach', match: ['stomach'], joint: 'lumbar', yFrac: 0.5 },
  { id: 'duodenum', stage: 'intestines', match: ['duodenum'], joint: 'lumbar', yFrac: 0.5 },
  { id: 'jejunum', stage: 'intestines', match: ['jejunum'], joint: 'lumbar', yFrac: 0.5 },
  { id: 'ascending-colon', stage: 'intestines', match: ['ascending colon'], joint: 'lumbar', yFrac: 0.5 },
  { id: 'transverse-colon', stage: 'intestines', match: ['transverse colon'], joint: 'lumbar', yFrac: 0.5 },
  { id: 'descending-colon', stage: 'intestines', match: ['descending colon'], joint: 'lumbar', yFrac: 0.5 },
  { id: 'sigmoid-colon', stage: 'intestines', match: ['sigmoid colon'], joint: 'pelvis', yFrac: 0.45 },
];

// Fallback anatomical local offsets (relative to their anchor joint) if visceral.glb is not yet parsed
const DIGESTIVE_FALLBACK_OFFSETS = {
  'esophagus-top': new THREE.Vector3(0.0, 0.04, 0.025),
  'esophagus-mid': new THREE.Vector3(0.005, 0.17, 0.025),
  stomach: new THREE.Vector3(0.045, 0.21, 0.055),
  duodenum: new THREE.Vector3(-0.02, 0.16, 0.045),
  jejunum: new THREE.Vector3(0.01, 0.08, 0.065),
  'ascending-colon': new THREE.Vector3(-0.075, 0.07, 0.045),
  'transverse-colon': new THREE.Vector3(0.0, 0.13, 0.075),
  'descending-colon': new THREE.Vector3(0.075, 0.07, 0.035),
  'sigmoid-colon': new THREE.Vector3(0.015, 0.01, 0.03),
};

function getOwnMeshWorldBox(mesh) {
  const box = new THREE.Box3();
  if (!mesh?.geometry) return box;
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  if (!mesh.geometry.boundingBox || mesh.geometry.boundingBox.isEmpty()) return box;
  mesh.updateWorldMatrix(true, false);
  box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  return box;
}

function getMeshRawName(item) {
  if (!item) return '';
  if (item.rawName) return String(item.rawName);
  const mesh = item.isMesh ? item : item.mesh;
  if (!mesh) return '';
  return String(mesh.userData?.za_name || mesh.name || '');
}

function resolveMeshObj(item) {
  if (!item) return null;
  return item.isMesh ? item : item.mesh || null;
}

/**
 * Food Journey: Live joint-anchored digestive path using real visceral.glb organ positions
 * with glowing food bolus, trailing nutrient sparkles, and centered stomachPivot pulse.
 */
export function createFoodJourneyController({ scene, joints, getVisceralMeshes, getStomachPivot } = {}) {
  let enabled = false;
  let stomachPivotRef = null;
  let builtFromRealOrgans = false;
  let currentStage = 'esophagus';
  let currentProgress = 0;
  const currentWorldPos = new THREE.Vector3(0, 1.2, 0.05);

  const rootGroup = new THREE.Group();
  rootGroup.name = 'foodJourneyGroup';
  rootGroup.visible = false;
  if (scene) scene.add(rootGroup);

  // Subtle glowing guide path so kids can trace the digestive tract
  const pathSampleCount = 56;
  const pathPositions = new Float32Array((pathSampleCount + 1) * 3);
  const pathGeo = new THREE.BufferGeometry();
  pathGeo.setAttribute('position', new THREE.BufferAttribute(pathPositions, 3));
  const pathMat = new THREE.LineBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const pathLine = new THREE.Line(pathGeo, pathMat);
  pathLine.frustumCulled = false;
  rootGroup.add(pathLine);

  // Glowing food bolus + translucent aura
  const bolusGroup = new THREE.Group();
  const bolusMat = new THREE.MeshPhysicalMaterial({
    color: '#ff6b9d',
    emissive: '#fbbf24',
    emissiveIntensity: 0.95,
    roughness: 0.18,
    clearcoat: 1.0,
  });
  const bolusMesh = new THREE.Mesh(new THREE.SphereGeometry(0.019, 18, 18), bolusMat);
  const bolusAuraMat = new THREE.MeshBasicMaterial({
    color: '#fde047',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bolusAura = new THREE.Mesh(new THREE.SphereGeometry(0.031, 16, 16), bolusAuraMat);
  bolusGroup.add(bolusMesh, bolusAura);
  rootGroup.add(bolusGroup);

  // 4 trailing nutrient sparkles
  const trailColors = ['#fde047', '#4ade80', '#38bdf8', '#f472b6'];
  const trailGeo = new THREE.SphereGeometry(0.011, 12, 12);
  const trailMeshes = trailColors.map((hex, i) => {
    const m = new THREE.Mesh(
      trailGeo,
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.85 - i * 0.14,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    m.scale.setScalar(0.95 - i * 0.14);
    rootGroup.add(m);
    return m;
  });

  // Anchored waypoints: { id, stage, jointKey, localOffset: Vector3 }
  let anchors = DIGESTIVE_WAYPOINT_SPECS.map((spec) => ({
    id: spec.id,
    stage: spec.stage,
    jointKey: spec.joint,
    localOffset: DIGESTIVE_FALLBACK_OFFSETS[spec.id].clone(),
  }));

  const curvePoints = anchors.map(() => new THREE.Vector3());
  const curve = new THREE.CatmullRomCurve3(curvePoints, false, 'catmullrom', 0.45);
  const tmpVec = new THREE.Vector3();

  function resolveStomachPivot() {
    if (stomachPivotRef) return stomachPivotRef;
    return typeof getStomachPivot === 'function' ? getStomachPivot() : null;
  }

  function buildWaypointsFromMeshes(rawList) {
    if (!Array.isArray(rawList) || rawList.length === 0 || !joints) return false;

    const organBoxes = new Map();
    for (const item of rawList) {
      const mesh = resolveMeshObj(item);
      if (!mesh) continue;
      const lower = getMeshRawName(item).toLowerCase();
      if (!lower) continue;
      for (const spec of DIGESTIVE_WAYPOINT_SPECS) {
        if (spec.match.some((m) => lower.includes(m))) {
          const box = getOwnMeshWorldBox(mesh);
          if (!box.isEmpty()) {
            const key = spec.match[0];
            if (!organBoxes.has(key)) organBoxes.set(key, box.clone());
            else organBoxes.get(key).union(box);
          }
        }
      }
    }

    if (organBoxes.size === 0) return false;

    // Convert world-space organ centers into each anchor joint's local coordinate frame
    Object.values(joints).forEach((j) => j?.updateWorldMatrix?.(true, false));

    let matchedCount = 0;
    anchors = DIGESTIVE_WAYPOINT_SPECS.map((spec) => {
      const box = organBoxes.get(spec.match[0]);
      const jointObj = joints[spec.joint] || joints.lumbar || joints.thoracic;
      if (!box || !jointObj) {
        return {
          id: spec.id,
          stage: spec.stage,
          jointKey: spec.joint,
          localOffset: DIGESTIVE_FALLBACK_OFFSETS[spec.id].clone(),
        };
      }
      matchedCount++;
      const center = box.getCenter(new THREE.Vector3());
      const worldPt = new THREE.Vector3(
        center.x,
        box.min.y + (box.max.y - box.min.y) * spec.yFrac,
        center.z
      );
      jointObj.updateWorldMatrix(true, false);
      const localOffset = jointObj.worldToLocal(worldPt.clone());
      return {
        id: spec.id,
        stage: spec.stage,
        jointKey: spec.joint,
        localOffset,
      };
    });

    builtFromRealOrgans = matchedCount >= 3;
    return builtFromRealOrgans;
  }

  function updateWorldCurve() {
    if (!joints) return;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const jointObj = joints[a.jointKey] || joints.lumbar || joints.thoracic;
      if (jointObj) {
        jointObj.updateWorldMatrix(true, false);
        curvePoints[i].copy(a.localOffset).applyMatrix4(jointObj.matrixWorld);
      }
    }
    const posAttr = pathGeo.getAttribute('position');
    for (let i = 0; i <= pathSampleCount; i++) {
      const u = i / pathSampleCount;
      curve.getPointAt(u, tmpVec);
      posAttr.setXYZ(i, tmpVec.x, tmpVec.y, tmpVec.z);
    }
    posAttr.needsUpdate = true;
  }

  function resetStomachScale() {
    const sp = resolveStomachPivot();
    if (sp) sp.scale.set(1, 1, 1);
  }

  function onVisceralLoaded(meshes, stomachPivotArg) {
    if (stomachPivotArg) stomachPivotRef = stomachPivotArg;
    const list = meshes || (typeof getVisceralMeshes === 'function' ? getVisceralMeshes() : []);
    buildWaypointsFromMeshes(list);
    if (enabled) updateWorldCurve();
  }

  function setEnabled(bool) {
    enabled = Boolean(bool);
    rootGroup.visible = enabled;
    if (enabled) {
      if (!builtFromRealOrgans && typeof getVisceralMeshes === 'function') {
        const list = getVisceralMeshes();
        if (list && list.length) buildWaypointsFromMeshes(list);
      }
      updateWorldCurve();
    } else {
      resetStomachScale();
    }
  }

  function isEnabled() {
    return enabled;
  }

  function update(dt, animTime = 0) {
    if (!enabled) return;

    if (!builtFromRealOrgans && typeof getVisceralMeshes === 'function') {
      const list = getVisceralMeshes();
      if (list && list.length) buildWaypointsFromMeshes(list);
    }

    updateWorldCurve();

    // ~10s smooth cycle
    const t = Number.isFinite(animTime) ? animTime : 0;
    const progress = ((t * 0.1) % 1 + 1) % 1;
    currentProgress = progress;

    if (progress < 0.18) currentStage = 'esophagus';
    else if (progress < 0.36) currentStage = 'stomach';
    else currentStage = 'intestines';

    curve.getPointAt(progress, currentWorldPos);
    bolusGroup.position.copy(currentWorldPos);

    // Subtle color shift by digestive stage
    if (currentStage === 'esophagus') {
      bolusMat.color.set('#fb7185');
      bolusMat.emissive.set('#f43f5e');
    } else if (currentStage === 'stomach') {
      bolusMat.color.set('#fde047');
      bolusMat.emissive.set('#f59e0b');
    } else {
      bolusMat.color.set('#4ade80');
      bolusMat.emissive.set('#10b981');
    }
    const bolusPulse = 1 + Math.sin(t * 7.5) * 0.12;
    bolusMesh.scale.setScalar(bolusPulse);
    bolusAura.scale.setScalar(1 + Math.sin(t * 5.0) * 0.18);

    // Trailing nutrient sparkles
    for (let i = 0; i < trailMeshes.length; i++) {
      const u = ((progress - (i + 1) * 0.022) % 1 + 1) % 1;
      curve.getPointAt(u, tmpVec);
      // Slight gentle spiral wobble around curve
      const angle = t * 5 + i * 1.7;
      tmpVec.x += Math.cos(angle) * 0.005;
      tmpVec.z += Math.sin(angle) * 0.005;
      trailMeshes[i].position.copy(tmpVec);
    }

    // Pulse centered stomachPivot.scale during stomach phase
    const sp = resolveStomachPivot();
    if (sp) {
      if (currentStage === 'stomach') {
        const localU = (progress - 0.18) / 0.18;
        const swell = Math.sin(localU * Math.PI);
        const sx = 1 + swell * 0.095;
        const sy = 1 + swell * 0.06;
        sp.scale.set(sx, sy, sx);
      } else {
        sp.scale.set(1, 1, 1);
      }
    }
  }

  function getState() {
    return {
      active: enabled,
      stage: currentStage,
      progress: currentProgress,
      worldPos: {
        x: Number(currentWorldPos.x.toFixed(4)),
        y: Number(currentWorldPos.y.toFixed(4)),
        z: Number(currentWorldPos.z.toFixed(4)),
      },
    };
  }

  return {
    setEnabled,
    isEnabled,
    onVisceralLoaded,
    update,
    getState,
  };
}

/**
 * Brain Signals: Glowing rainbow sparkles racing from Brain (head) -> Spinal Cord -> Limb!
 */
export function createBrainSignalsController({ scene, joints } = {}) {
  let enabled = false;
  let lastTargetLimb = 'handR';
  let prevPose = null;
  let poseTimer = 0;
  let cycleIdx = 0;

  const LIMB_KEYS = ['handR', 'handL', 'footL', 'footR'];
  const RAINBOW = ['#ff5ca8', '#fde047', '#38bdf8', '#a855f7', '#4ade80'];

  const LIMB_ROUTES = {
    handL: ['head', 'neck', 'thoracic', 'shoulderL', 'elbowL', 'wristL'],
    handR: ['head', 'neck', 'thoracic', 'shoulderR', 'elbowR', 'wristR'],
    footL: ['head', 'neck', 'thoracic', 'lumbar', 'pelvis', 'hipL', 'kneeL', 'ankleL'],
    footR: ['head', 'neck', 'thoracic', 'lumbar', 'pelvis', 'hipR', 'kneeR', 'ankleR'],
  };

  const rootGroup = new THREE.Group();
  rootGroup.name = 'brainSignalsGroup';
  rootGroup.visible = false;
  if (scene) scene.add(rootGroup);

  const poolSize = 24;
  const sparkleGeo = new THREE.SphereGeometry(0.014, 12, 12);
  const auraGeo = new THREE.SphereGeometry(0.025, 10, 10);
  const pool = [];

  for (let i = 0; i < poolSize; i++) {
    const col = RAINBOW[i % RAINBOW.length];
    const holder = new THREE.Group();
    const core = new THREE.Mesh(
      sparkleGeo,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    const aura = new THREE.Mesh(
      auraGeo,
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    holder.add(core, aura);
    holder.visible = false;
    rootGroup.add(holder);

    pool.push({
      mesh: holder,
      coreMat: core.material,
      auraMat: aura.material,
      active: false,
      limbKey: 'handR',
      progress: 0,
      speed: 1.4,
      delay: 0,
    });
  }

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const routePts = Array.from({ length: 8 }, () => new THREE.Vector3());

  function sampleRouteWorldPos(limbKey, u, out) {
    const route = LIMB_ROUTES[limbKey] || LIMB_ROUTES.handR;
    if (!joints) return out.set(0, 1.5, 0);

    let count = 0;
    for (let i = 0; i < route.length; i++) {
      const k = route[i];
      const j = joints[k];
      if (!j) continue;
      j.updateWorldMatrix(true, false);
      routePts[count].set(0, k === 'head' ? 0.08 : 0, k === 'head' ? -0.01 : 0).applyMatrix4(j.matrixWorld);
      count++;
    }
    if (count === 0) return out.set(0, 1.5, 0);
    if (count === 1) return out.copy(routePts[0]);

    const clamped = Math.max(0, Math.min(1, u));
    const scaled = clamped * (count - 1);
    const segIdx = Math.min(count - 2, Math.floor(scaled));
    const segT = scaled - segIdx;
    tmpA.copy(routePts[segIdx]);
    tmpB.copy(routePts[segIdx + 1]);
    return out.lerpVectors(tmpA, tmpB, segT);
  }

  function spawnSparkle(limbKey, delay = 0, speed = 1.35) {
    const slot = pool.find((p) => !p.active) || pool[0];
    slot.active = true;
    slot.limbKey = LIMB_ROUTES[limbKey] ? limbKey : 'handR';
    slot.progress = 0;
    slot.delay = delay;
    slot.speed = speed;
    slot.mesh.visible = enabled && delay <= 0;
    if (enabled && delay <= 0) {
      sampleRouteWorldPos(slot.limbKey, 0, slot.mesh.position);
    }
  }

  function triggerPulse(limbKey) {
    const resolved = LIMB_ROUTES[limbKey] ? limbKey : LIMB_KEYS[cycleIdx++ % LIMB_KEYS.length];
    lastTargetLimb = resolved;
    // Launch a 3-sparkle rainbow wave racing down the nerves
    for (let i = 0; i < 3; i++) {
      spawnSparkle(resolved, i * 0.075, 1.45 - i * 0.08);
    }
  }

  function chooseLimbForPose(activePose) {
    if (activePose === 'wave') return 'handR';
    if (activePose === 'cheese') return cycleIdx++ % 2 === 0 ? 'handR' : 'handL';
    if (activePose === 'walk' || activePose === 'dance' || activePose === 'squat' || activePose === 'jump') {
      return LIMB_KEYS[cycleIdx++ % LIMB_KEYS.length];
    }
    return LIMB_KEYS[cycleIdx++ % LIMB_KEYS.length];
  }

  function setEnabled(bool) {
    enabled = Boolean(bool);
    rootGroup.visible = enabled;
    if (enabled) {
      triggerPulse(lastTargetLimb || 'handR');
    } else {
      for (const p of pool) {
        p.active = false;
        p.mesh.visible = false;
      }
    }
  }

  function isEnabled() {
    return enabled;
  }

  function update(dt, animTime = 0, activePose = null) {
    if (!enabled) return;

    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0.016));

    // Lead pulse whenever pose switches
    if (activePose !== prevPose) {
      prevPose = activePose;
      poseTimer = 0;
      const limb = chooseLimbForPose(activePose);
      triggerPulse(limb);
    }

    // Rhythmic nerve firing during motion or idle observation
    poseTimer += safeDt;
    const interval = activePose && activePose !== 'neutral' && activePose !== 'breathe' ? 0.55 : 0.95;
    if (poseTimer >= interval) {
      poseTimer = 0;
      triggerPulse(chooseLimbForPose(activePose));
    }

    for (const p of pool) {
      if (!p.active) continue;
      if (p.delay > 0) {
        p.delay -= safeDt;
        p.mesh.visible = false;
        continue;
      }
      p.progress += safeDt * p.speed;
      if (p.progress >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      sampleRouteWorldPos(p.limbKey, p.progress, p.mesh.position);
      const env = Math.sin(p.progress * Math.PI);
      const s = 0.65 + env * 0.7;
      p.mesh.scale.setScalar(s);
      p.coreMat.opacity = 0.4 + env * 0.6;
      p.auraMat.opacity = 0.18 + env * 0.38;
    }
  }

  function getState() {
    let activePulses = 0;
    for (const p of pool) {
      if (p.active) activePulses++;
    }
    return {
      active: enabled,
      activePulses,
      lastTargetLimb,
    };
  }

  return {
    setEnabled,
    isEnabled,
    triggerPulse,
    update,
    getState,
  };
}

/**
 * Blood Flow Pulses: 48 arterial hot-pink cells flowing from Heart -> Head/Hands/Feet,
 * and 48 venous purple cells returning to Heart, surging with heartBpm.
 */
export function createBloodFlowController({ scene, joints, getHeartPivot } = {}) {
  let enabled = false;
  const arterialCount = 48;
  const venousCount = 48;

  const rootGroup = new THREE.Group();
  rootGroup.name = 'bloodFlowGroup';
  rootGroup.visible = false;
  if (scene) scene.add(rootGroup);

  const cellGeo = new THREE.SphereGeometry(0.0105, 10, 10);
  const arterialMat = new THREE.MeshStandardMaterial({
    color: '#ff2e88',
    emissive: '#ff2e88',
    emissiveIntensity: 0.78,
    roughness: 0.25,
  });
  const venousMat = new THREE.MeshStandardMaterial({
    color: '#a855f7',
    emissive: '#9333ea',
    emissiveIntensity: 0.72,
    roughness: 0.28,
  });

  const arterialMesh = new THREE.InstancedMesh(cellGeo, arterialMat, arterialCount);
  arterialMesh.name = 'arterialBloodCells';
  arterialMesh.frustumCulled = false;

  const venousMesh = new THREE.InstancedMesh(cellGeo, venousMat, venousCount);
  venousMesh.name = 'venousBloodCells';
  venousMesh.frustumCulled = false;

  rootGroup.add(arterialMesh, venousMesh);

  // 5 vascular branches summing to 48 cells per direction
  const BRANCHES = [
    { key: 'head', joints: ['neck', 'head'], count: 8, offset: new THREE.Vector3(0.012, 0.04, 0.01) },
    { key: 'handL', joints: ['shoulderL', 'elbowL', 'wristL'], count: 10, offset: new THREE.Vector3(0, 0, 0.012) },
    { key: 'handR', joints: ['shoulderR', 'elbowR', 'wristR'], count: 10, offset: new THREE.Vector3(0, 0, 0.012) },
    { key: 'footL', joints: ['lumbar', 'pelvis', 'hipL', 'kneeL', 'ankleL'], count: 10, offset: new THREE.Vector3(0.008, 0, 0.01) },
    { key: 'footR', joints: ['lumbar', 'pelvis', 'hipR', 'kneeR', 'ankleR'], count: 10, offset: new THREE.Vector3(-0.008, 0, 0.01) },
  ];

  const arterialCells = [];
  const venousCells = [];

  BRANCHES.forEach((branch, bIdx) => {
    for (let i = 0; i < branch.count; i++) {
      arterialCells.push({
        branchIdx: bIdx,
        u: i / branch.count,
        speed: 0.34 + (i % 3) * 0.025,
      });
      venousCells.push({
        branchIdx: bIdx,
        u: (i + 0.5) / branch.count,
        speed: 0.30 + (i % 3) * 0.022,
      });
    }
  });

  const dummyMatrix = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const heartWorld = new THREE.Vector3(0.02, 1.29, 0.03);
  const branchPointCache = BRANCHES.map((b) =>
    Array.from({ length: b.joints.length + 1 }, () => new THREE.Vector3())
  );

  function refreshBranchWorldPoints() {
    const hp = typeof getHeartPivot === 'function' ? getHeartPivot() : null;
    if (hp) {
      hp.updateWorldMatrix(true, false);
      heartWorld.setFromMatrixPosition(hp.matrixWorld);
    } else if (joints?.thoracic) {
      joints.thoracic.updateWorldMatrix(true, false);
      heartWorld.set(0.02, 0.16, 0.04).applyMatrix4(joints.thoracic.matrixWorld);
    }

    for (let bIdx = 0; bIdx < BRANCHES.length; bIdx++) {
      const branch = BRANCHES[bIdx];
      const pts = branchPointCache[bIdx];
      pts[0].copy(heartWorld);
      for (let jIdx = 0; jIdx < branch.joints.length; jIdx++) {
        const jName = branch.joints[jIdx];
        const jObj = joints?.[jName];
        if (jObj) {
          jObj.updateWorldMatrix(true, false);
          pts[jIdx + 1]
            .set(0, jName === 'head' ? 0.07 : 0, 0)
            .applyMatrix4(jObj.matrixWorld);
        } else {
          pts[jIdx + 1].copy(pts[jIdx]);
        }
      }
    }
  }

  function samplePolyline(pts, u, offset, outPos, outTan) {
    const n = pts.length;
    if (n < 2) {
      outPos.copy(pts[0]).add(offset);
      outTan.set(0, 1, 0);
      return;
    }
    const clamped = Math.max(0, Math.min(1, u));
    const scaled = clamped * (n - 1);
    const idx = Math.min(n - 2, Math.floor(scaled));
    const segT = scaled - idx;
    outPos.lerpVectors(pts[idx], pts[idx + 1], segT).addScaledVector(offset, Math.sin(clamped * Math.PI));
    outTan.subVectors(pts[idx + 1], pts[idx]);
    if (outTan.lengthSq() < 1e-6) outTan.set(0, 1, 0);
    else outTan.normalize();
  }

  function setEnabled(bool) {
    enabled = Boolean(bool);
    rootGroup.visible = enabled;
    if (enabled) {
      update(0.016, 0, 72);
    }
  }

  function isEnabled() {
    return enabled;
  }

  function update(dt, elapsed = 0, heartBpm = 72) {
    if (!enabled) return;

    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0.016));
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;
    const bpm = Math.max(40, Math.min(180, Number.isFinite(heartBpm) ? heartBpm : 72));
    const period = 60 / bpm;
    const phase = ((safeElapsed % period) / period + 1) % 1;

    // Systolic lub-dub surge factor
    let surge = 0;
    if (phase < 0.16) surge = Math.sin((phase / 0.16) * Math.PI);
    else if (phase > 0.22 && phase < 0.38) surge = Math.sin(((phase - 0.22) / 0.16) * Math.PI) * 0.55;

    const bpmFactor = bpm / 72;
    const speedBoost = bpmFactor * (1 + surge * 1.15);

    refreshBranchWorldPoints();

    // Arterial cells: outward 0 -> 1
    for (let i = 0; i < arterialCount; i++) {
      const cell = arterialCells[i];
      cell.u = (cell.u + safeDt * cell.speed * speedBoost) % 1;
      const pts = branchPointCache[cell.branchIdx];
      const offset = BRANCHES[cell.branchIdx].offset;
      samplePolyline(pts, cell.u, offset, dummyPos, tangent);
      dummyQuat.setFromUnitVectors(upVec, tangent);
      const pulseScale = 0.85 + surge * 0.38;
      dummyScale.set(pulseScale * 0.85, pulseScale * 1.35, pulseScale * 0.85);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      arterialMesh.setMatrixAt(i, dummyMatrix);
    }
    arterialMesh.instanceMatrix.needsUpdate = true;

    // Venous cells: inward 1 -> 0 (offset slightly negatively to separate veins from arteries)
    for (let i = 0; i < venousCount; i++) {
      const cell = venousCells[i];
      cell.u = (cell.u + safeDt * cell.speed * bpmFactor * (1 + surge * 0.45)) % 1;
      const pathU = 1 - cell.u;
      const pts = branchPointCache[cell.branchIdx];
      const offset = BRANCHES[cell.branchIdx].offset;
      samplePolyline(pts, pathU, tmpOffsetNegate(offset), dummyPos, tangent);
      tangent.negate();
      dummyQuat.setFromUnitVectors(upVec, tangent);
      const pulseScale = 0.88 + surge * 0.15;
      dummyScale.set(pulseScale * 0.85, pulseScale * 1.25, pulseScale * 0.85);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      venousMesh.setMatrixAt(i, dummyMatrix);
    }
    venousMesh.instanceMatrix.needsUpdate = true;
  }

  const negVec = new THREE.Vector3();
  function tmpOffsetNegate(v) {
    return negVec.set(-v.x, v.y, -v.z);
  }

  function getState() {
    return {
      active: enabled,
      arterialCount,
      venousCount,
    };
  }

  return {
    setEnabled,
    isEnabled,
    update,
    getState,
  };
}
