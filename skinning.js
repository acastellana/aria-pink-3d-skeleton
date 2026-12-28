import * as THREE from 'three';

const DEG = Math.PI / 180;

const SKIN_JOINT_KEYS = [
  'pelvis',
  'lumbar',
  'thoracic',
  'neck',
  'head',
  'jaw',
  'shoulderL',
  'elbowL',
  'wristL',
  'shoulderR',
  'elbowR',
  'wristR',
  'hipL',
  'kneeL',
  'ankleL',
  'hipR',
  'kneeR',
  'ankleR',
];

function clamp01(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function smoothstep01(t) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function smoothstep(edge0, edge1, x) {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  return smoothstep01((x - edge0) / span);
}

function findZaName(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData && cur.userData.za_name) return cur.userData.za_name;
    cur = cur.parent;
  }
  return obj?.name || '';
}

/**
 * Builds one shared THREE.Skeleton across all 18 anatomical joint pivots in neutral bind pose.
 */
export function buildSkinningSkeleton(skeletonRig, joints) {
  // Snapshot current transforms so bind pose is strictly neutral
  const savedRigPos = skeletonRig ? skeletonRig.position.clone() : null;
  const savedRigRot = skeletonRig ? skeletonRig.rotation.clone() : null;
  const savedRigScale = skeletonRig ? skeletonRig.scale.clone() : null;
  const savedJointRots = {};
  const savedJointScales = {};

  Object.keys(joints).forEach((k) => {
    const j = joints[k];
    if (!j) return;
    savedJointRots[k] = j.rotation.clone();
    savedJointScales[k] = j.scale.clone();
    j.rotation.set(0, 0, 0);
    j.scale.set(1, 1, 1);
  });

  if (skeletonRig) {
    skeletonRig.position.set(0, 0, 0);
    skeletonRig.rotation.set(0, 0, 0);
    skeletonRig.scale.set(1, 1, 1);
    skeletonRig.updateMatrixWorld(true);
  }

  const bones = [];
  const boneMap = {};
  const boneIndex = {};
  const restPositions = {};

  SKIN_JOINT_KEYS.forEach((key) => {
    const pivot = joints[key];
    const bone = new THREE.Bone();
    bone.name = `skin_${key}`;
    bone.position.set(0, 0, 0);
    bone.rotation.set(0, 0, 0);
    bone.scale.set(1, 1, 1);
    if (pivot) {
      pivot.add(bone);
    } else if (skeletonRig) {
      skeletonRig.add(bone);
    }
    boneIndex[key] = bones.length;
    bones.push(bone);
    boneMap[key] = bone;
  });

  if (skeletonRig) {
    skeletonRig.updateMatrixWorld(true);
  }

  SKIN_JOINT_KEYS.forEach((key) => {
    const wp = new THREE.Vector3();
    boneMap[key].getWorldPosition(wp);
    restPositions[key] = wp;
  });

  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  // Restore pre-bind transforms
  Object.keys(joints).forEach((k) => {
    const j = joints[k];
    if (!j) return;
    if (savedJointRots[k]) j.rotation.copy(savedJointRots[k]);
    if (savedJointScales[k]) j.scale.copy(savedJointScales[k]);
  });
  if (skeletonRig) {
    if (savedRigPos) skeletonRig.position.copy(savedRigPos);
    if (savedRigRot) skeletonRig.rotation.copy(savedRigRot);
    if (savedRigScale) skeletonRig.scale.copy(savedRigScale);
    skeletonRig.updateMatrixWorld(true);
  }

  return { skeleton, bones, boneMap, boneIndex, restPositions, skeletonRig };
}

/**
 * Classifies an anatomical mesh into one of:
 * 'jaw' | 'armL' | 'armR' | 'legL' | 'legR' | 'axial'
 */
function classifyBranch(rawName, geomBox) {
  const n = (rawName || '').toLowerCase();
  const c = geomBox.getCenter(new THREE.Vector3());

  const isLeftName = n.includes('.l') || n.includes('left ') || /\bleft\b/.test(n);
  const isRightName = n.includes('.r') || n.includes('right ') || /\bright\b/.test(n);
  const side = isLeftName && !isRightName ? 'L' : isRightName && !isLeftName ? 'R' : c.x >= 0 ? 'L' : 'R';

  // 1. Jaw structures
  if (
    n.includes('mandib') ||
    n.includes('lower jaw') ||
    n.includes('lower incisor') ||
    n.includes('lower canine') ||
    n.includes('lower premolar') ||
    n.includes('lower molar') ||
    n.includes('mylohyoid') ||
    n.includes('geniohyoid') ||
    n.includes('genioglossus')
  ) {
    return 'jaw';
  }

  // 2. Thoraco-humeral / scapulo-humeral / axilla muscles & fascia (broad torso/spine origins + humeral insertion)
  if (
    n.includes('latissimus') ||
    n.includes('pectoral') ||
    n.includes('subscapular') ||
    n.includes('infraspinatus') ||
    n.includes('teres major') ||
    n.includes('teres minor') ||
    n.includes('supraspinatus') ||
    n.includes('serratus anterior')
  ) {
    return side === 'L' ? 'axillaL' : 'axillaR';
  }

  // 3. Explicit upper-limb structures (guarding against brachiocephalic / median sacral / forehead supratrochlear)
  const isCephalicArm = n.includes('cephalic') && !n.includes('brachiocephalic') && !n.includes('encephal');
  const isMedianArm = n.includes('median nerve') || n.includes('median cubital') || n.includes('median antebrachial');
  const isSupratrochlearArm = n.includes('supratrochlear') && c.y < 1.48;
  if (
    n.includes('humer') ||
    n.includes('biceps brachii') ||
    n.includes('triceps brachii') ||
    n.includes('coracobrachial') ||
    n.includes('brachialis') ||
    n.includes('brachioradial') ||
    n.includes('deltoid') ||
    n.includes('axillary') ||
    n.includes('brachial') ||
    n.includes('radial ') ||
    n.includes('radius') ||
    n.includes('ulnar') ||
    n.includes('ulna') ||
    isMedianArm ||
    isCephalicArm ||
    n.includes('basilic') ||
    n.includes('cubital') ||
    isSupratrochlearArm ||
    n.includes('hand') ||
    n.includes('palm') ||
    n.includes('finger') ||
    n.includes('thumb') ||
    n.includes('carpal') ||
    n.includes('metacarp') ||
    n.includes('thenar') ||
    n.includes('hypothenar') ||
    n.includes('rotator cuff') ||
    n.includes('pronator') ||
    n.includes('supinator') ||
    n.includes('flexor carpi') ||
    n.includes('extensor carpi') ||
    n.includes('forearm') ||
    n.includes('elbow') ||
    n.includes('wrist') ||
    n.includes('musculocutaneous') ||
    (n.includes('phalanx of') && n.includes('hand')) ||
    (n.includes('interosse') && (n.includes('hand') || c.y > 0.65)) ||
    (n.includes('lumbrical') && (n.includes('hand') || c.y > 0.65))
  ) {
    return side === 'L' ? 'armL' : 'armR';
  }

  // 3. Explicit lower-limb structures
  const isAdductorLeg = n.includes('adductor') && !n.includes('pollicis') && c.y < 1.05;
  const isObturatorLeg = n.includes('obturator') && c.y < 0.92;
  if (
    n.includes('femur') ||
    n.includes('femoral') ||
    n.includes('thigh') ||
    n.includes('quadriceps') ||
    n.includes('vastus') ||
    n.includes('rectus femoris') ||
    n.includes('hamstring') ||
    n.includes('biceps femoris') ||
    n.includes('semitendin') ||
    n.includes('semimembran') ||
    n.includes('sartorius') ||
    n.includes('gracilis') ||
    isAdductorLeg ||
    n.includes('pectineus') ||
    n.includes('glute') ||
    n.includes('piriformis') ||
    n.includes('iliotibial') ||
    n.includes('fascia lata') ||
    n.includes('tensor fasciae') ||
    n.includes('crural') ||
    n.includes('popliteal') ||
    n.includes('saphenous') ||
    n.includes('sciatic') ||
    n.includes('tibial') ||
    n.includes('tibia') ||
    n.includes('fibular') ||
    n.includes('fibula') ||
    n.includes('peroneal') ||
    n.includes('gastrocnem') ||
    n.includes('soleus') ||
    n.includes('achilles') ||
    n.includes('patell') ||
    n.includes('foot') ||
    n.includes('toe') ||
    n.includes('tarsal') ||
    n.includes('metatars') ||
    n.includes('calcane') ||
    n.includes('talus') ||
    n.includes('plantar') ||
    n.includes('inguinal') ||
    n.includes('trochanter') ||
    n.includes('hallucis') ||
    isObturatorLeg ||
    (n.includes('phalanx of') && n.includes('foot'))
  ) {
    return side === 'L' ? 'legL' : 'legR';
  }

  // 4. Explicit axial / head / neck / torso / visceral guard before spatial fallback
  const isExplicitAxial =
    n.includes('brain') ||
    n.includes('cerebr') ||
    n.includes('cerebell') ||
    n.includes('skull') ||
    n.includes('crani') ||
    n.includes('facial') ||
    n.includes('optic') ||
    n.includes('nasal') ||
    n.includes('tongue') ||
    n.includes('pharyn') ||
    n.includes('laryn') ||
    n.includes('trachea') ||
    n.includes('esophag') ||
    n.includes('oesophag') ||
    n.includes('aorta') ||
    n.includes('vena cava') ||
    n.includes('spinal') ||
    n.includes('dura') ||
    n.includes('stern') ||
    n.includes('rib') ||
    n.includes('costal') ||
    n.includes('intercostal') ||
    n.includes('diaphragm') ||
    n.includes('abdom') ||
    n.includes('thorac') ||
    n.includes('vertebra') ||
    n.includes('sacr') ||
    n.includes('coccyx') ||
    n.includes('pelv') ||
    n.includes('rectum') ||
    n.includes('bladder') ||
    n.includes('uterus') ||
    n.includes('prostate') ||
    n.includes('lung') ||
    n.includes('heart') ||
    n.includes('liver') ||
    n.includes('stomach') ||
    n.includes('kidney') ||
    n.includes('spleen') ||
    n.includes('colon') ||
    n.includes('intestin');

  if (!isExplicitAxial) {
    // Own-geometry lateral arm spatial fallback (|x| > 0.185 avoids hip/trochanter at y ~ 0.83, |x| ~ 0.15)
    if (Math.abs(c.x) > 0.185 && c.y >= 0.65 && c.y <= 1.48) {
      return c.x >= 0 ? 'armL' : 'armR';
    }
    // Own-geometry lower-limb spatial fallback (avoiding narrow midline perineal structures)
    if (c.y < 0.74 || (c.y < 0.90 && Math.abs(c.x) >= 0.045)) {
      return side === 'L' ? 'legL' : 'legR';
    }
  }

  return 'axial';
}

function computeArmWeights(v, side, P, bi, out) {
  const sKey = side === 'L' ? 'shoulderL' : 'shoulderR';
  const eKey = side === 'L' ? 'elbowL' : 'elbowR';
  const wKey = side === 'L' ? 'wristL' : 'wristR';
  const Ps = P[sKey];
  const Pe = P[eKey];
  const Pw = P[wKey];

  // C1-continuous 2D axilla transition (thoracic <-> shoulder) with smooth latGate (zero hard step!)
  const uLat = clamp01((Math.abs(v.x) - (Math.abs(Ps.x) - 0.12)) / 0.15);
  const uDrop = clamp01((Ps.y + 0.03 - v.y) / 0.16);
  const latGate = smoothstep(0.05, 0.14, Math.abs(v.x));
  const tArm = Math.max(uLat, uDrop * latGate);
  const wArm = smoothstep01(tArm);
  const wThor = 1 - wArm;

  // shoulder <-> elbow
  const dirUa = Pe.clone().sub(Ps).normalize();
  const projEl = v.clone().sub(Pe).dot(dirUa);
  const tEl = smoothstep(-0.06, 0.06, projEl);

  // elbow <-> wrist
  const dirFa = Pw.clone().sub(Pe).normalize();
  const projWr = v.clone().sub(Pw).dot(dirFa);
  const tWr = smoothstep(-0.04, 0.04, projWr);

  out.push([bi.thoracic, wThor]);
  out.push([bi[sKey], wArm * (1 - tEl)]);
  out.push([bi[eKey], wArm * tEl * (1 - tWr)]);
  out.push([bi[wKey], wArm * tEl * tWr]);
}

function computeAxillaWeights(v, side, P, bi, out) {
  const sKey = side === 'L' ? 'shoulderL' : 'shoulderR';
  const Ps = P[sKey];

  // Base axial spine weights (keeps broad ribcage / lumbar / pelvic origins anchored!)
  const tLum = smoothstep(P.lumbar.y - 0.06, P.lumbar.y + 0.06, v.y);
  const tTho = smoothstep(P.thoracic.y - 0.07, P.thoracic.y + 0.07, v.y);
  const tNck = smoothstep(P.neck.y - 0.055, P.neck.y + 0.055, v.y);
  const tHd = smoothstep(P.head.y - 0.045, P.head.y + 0.045, v.y);

  let rem = 1.0;
  const wPel = rem * (1 - tLum);
  rem *= tLum;
  const wLum = rem * (1 - tTho);
  rem *= tTho;
  const wTho = rem * (1 - tNck);
  rem *= tNck;
  const wNck = rem * (1 - tHd);
  rem *= tHd;
  const wHd = rem;

  // Smooth humeral-insertion blend ONLY near the axilla / upper humerus (no uDrop below Ps.y - 0.16)
  const wShoulder =
    smoothstep(0.105, 0.235, Math.abs(v.x)) * smoothstep(Ps.y - 0.16, Ps.y + 0.02, v.y);
  const axScale = 1 - wShoulder;

  if (wPel * axScale > 1e-5) out.push([bi.pelvis, wPel * axScale]);
  if (wLum * axScale > 1e-5) out.push([bi.lumbar, wLum * axScale]);
  if (wTho * axScale > 1e-5) out.push([bi.thoracic, wTho * axScale]);
  if (wNck * axScale > 1e-5) out.push([bi.neck, wNck * axScale]);
  if (wHd * axScale > 1e-5) out.push([bi.head, wHd * axScale]);
  if (wShoulder > 1e-5) out.push([bi[sKey], wShoulder]);
}

function computeLegWeights(v, side, P, bi, out) {
  const hKey = side === 'L' ? 'hipL' : 'hipR';
  const kKey = side === 'L' ? 'kneeL' : 'kneeR';
  const aKey = side === 'L' ? 'ankleL' : 'ankleR';
  const Ph = P[hKey];
  const Pk = P[kKey];
  const Pa = P[aKey];

  // pelvis <-> hip (smooth single-ramp transition with gentle medial pelvic-bowl guard)
  const dirTh = Pk.clone().sub(Ph).normalize();
  const projHip = v.clone().sub(Ph).dot(dirTh);
  const medialShift = Math.max(0, 0.05 - Math.abs(v.x)) * smoothstep(Ph.y - 0.06, Ph.y + 0.02, v.y);
  const tHip = smoothstep(-0.105, 0.105, projHip - medialShift * 1.1);

  // hip <-> knee
  const projKn = v.clone().sub(Pk).dot(dirTh);
  const tKn = smoothstep(-0.065, 0.065, projKn);

  // knee <-> ankle (including forward foot vertices below ankle.y + 0.02)
  const dirShn = Pa.clone().sub(Pk).normalize();
  const projAn = v.clone().sub(Pa).dot(dirShn);
  const tAnProj = smoothstep(-0.045, 0.045, projAn);
  const uFootY = smoothstep(Pa.y + 0.035, Pa.y - 0.015, v.y);
  const uFootZ = smoothstep(Pa.z + 0.03, Pa.z + 0.09, v.z);
  const tAn = Math.max(tAnProj, uFootY * uFootZ);

  out.push([bi.pelvis, 1 - tHip]);
  out.push([bi[hKey], tHip * (1 - tKn)]);
  out.push([bi[kKey], tHip * tKn * (1 - tAn)]);
  out.push([bi[aKey], tHip * tKn * tAn]);
}

function computeAxialWeights(v, P, bi, out) {
  const tLum = smoothstep(P.lumbar.y - 0.06, P.lumbar.y + 0.06, v.y);
  const tTho = smoothstep(P.thoracic.y - 0.07, P.thoracic.y + 0.07, v.y);
  const tNck = smoothstep(P.neck.y - 0.055, P.neck.y + 0.055, v.y);
  const tHd = smoothstep(P.head.y - 0.045, P.head.y + 0.045, v.y);

  let rem = 1.0;
  const wPel = rem * (1 - tLum);
  rem *= tLum;
  const wLum = rem * (1 - tTho);
  rem *= tTho;
  const wTho = rem * (1 - tNck);
  rem *= tNck;
  const wNck = rem * (1 - tHd);
  rem *= tHd;
  const wHd = rem;

  // Smooth lateral shoulder blend only if an axial mesh extends past ribcage onto the arm (|x| > 0.185)
  if (v.y < 1.46 && v.y > 1.15 && Math.abs(v.x) > 0.185) {
    const latBlend =
      smoothstep(0.185, 0.245, Math.abs(v.x)) *
      smoothstep(1.47, 1.38, v.y) *
      smoothstep(1.15, 1.26, v.y);
    if (latBlend > 1e-4) {
      const sKey = v.x >= 0 ? 'shoulderL' : 'shoulderR';
      const axScale = 1 - latBlend;
      if (wPel * axScale > 1e-5) out.push([bi.pelvis, wPel * axScale]);
      if (wLum * axScale > 1e-5) out.push([bi.lumbar, wLum * axScale]);
      if (wTho * axScale > 1e-5) out.push([bi.thoracic, wTho * axScale]);
      if (wNck * axScale > 1e-5) out.push([bi.neck, wNck * axScale]);
      if (wHd * axScale > 1e-5) out.push([bi.head, wHd * axScale]);
      out.push([bi[sKey], latBlend]);
      return;
    }
  }

  out.push([bi.pelvis, wPel]);
  out.push([bi.lumbar, wLum]);
  out.push([bi.thoracic, wTho]);
  out.push([bi.neck, wNck]);
  out.push([bi.head, wHd]);
}

function flipGeometryWinding(geom) {
  if (geom.index) {
    const idx = geom.index;
    const arr = idx.array;
    for (let i = 0; i + 2 < idx.count; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  } else {
    const pos = geom.getAttribute('position');
    if (pos) {
      const count = pos.count;
      const attrs = Object.values(geom.attributes);
      for (let a = 0; a < attrs.length; a++) {
        const attr = attrs[a];
        const arr = attr.array;
        const itemSize = attr.itemSize;
        for (let i = 0; i + 2 < count; i += 3) {
          const base1 = (i + 1) * itemSize;
          const base2 = (i + 2) * itemSize;
          for (let k = 0; k < itemSize; k++) {
            const tmp = arr[base1 + k];
            arr[base1 + k] = arr[base2 + k];
            arr[base2 + k] = tmp;
          }
        }
        attr.needsUpdate = true;
      }
    }
  }
  geom.computeVertexNormals();
}

/**
 * Converts a raw static GLTF mesh (in neutral world pose) into a smooth-weighted
 * THREE.SkinnedMesh bound to the shared skinCtx.skeleton.
 */
export function convertMeshToSkinned(mesh, skinCtx, branchOverride) {
  mesh.updateWorldMatrix(true, false);

  const geom = mesh.geometry.clone();
  const matWorld = mesh.matrixWorld;
  const det = matWorld.determinant();

  geom.applyMatrix4(matWorld);
  if (det < 0) {
    flipGeometryWinding(geom);
  } else if (!geom.getAttribute('normal')) {
    geom.computeVertexNormals();
  }
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  const rawName = findZaName(mesh);
  const branch = branchOverride || classifyBranch(rawName, geom.boundingBox);

  const posAttr = geom.getAttribute('position');
  const vCount = posAttr ? posAttr.count : 0;
  const skinIndices = new Uint16Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);

  const P = skinCtx.restPositions;
  const bi = skinCtx.boneIndex;
  const v = new THREE.Vector3();
  const pairs = [];

  for (let i = 0; i < vCount; i++) {
    v.fromBufferAttribute(posAttr, i);
    pairs.length = 0;

    if (branch === 'jaw') {
      pairs.push([bi.jaw, 1.0]);
    } else if (branch === 'axillaL') {
      computeAxillaWeights(v, 'L', P, bi, pairs);
    } else if (branch === 'axillaR') {
      computeAxillaWeights(v, 'R', P, bi, pairs);
    } else if (branch === 'armL') {
      computeArmWeights(v, 'L', P, bi, pairs);
    } else if (branch === 'armR') {
      computeArmWeights(v, 'R', P, bi, pairs);
    } else if (branch === 'legL') {
      computeLegWeights(v, 'L', P, bi, pairs);
    } else if (branch === 'legR') {
      computeLegWeights(v, 'R', P, bi, pairs);
    } else {
      computeAxialWeights(v, P, bi, pairs);
    }

    // Merge duplicate bone indices if any (e.g. axial+arm thoracic overlap)
    let merged = pairs;
    if (pairs.length > 4) {
      const map = new Map();
      for (let p = 0; p < pairs.length; p++) {
        const [idx, w] = pairs[p];
        if (w > 1e-5) map.set(idx, (map.get(idx) || 0) + w);
      }
      merged = Array.from(map.entries());
      merged.sort((a, b) => b[1] - a[1]);
    }

    let sum = 0;
    let written = 0;
    const base = i * 4;
    for (let k = 0; k < merged.length && written < 4; k++) {
      const w = Math.max(0, merged[k][1]);
      if (w > 1e-5) {
        skinIndices[base + written] = merged[k][0];
        skinWeights[base + written] = w;
        sum += w;
        written++;
      }
    }

    if (sum > 1e-6) {
      const inv = 1 / sum;
      for (let k = 0; k < written; k++) {
        skinWeights[base + k] *= inv;
      }
    } else {
      skinIndices[base] = bi.thoracic;
      skinWeights[base] = 1.0;
    }
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name;
  skinnedMesh.userData = { ...(mesh.userData || {}) };
  if (rawName && !skinnedMesh.userData.za_name) {
    skinnedMesh.userData.za_name = rawName;
  }
  skinnedMesh.castShadow = mesh.castShadow;
  skinnedMesh.receiveShadow = mesh.receiveShadow;
  skinnedMesh.visible = mesh.visible;
  skinnedMesh.frustumCulled = false;
  skinnedMesh.bindMode = THREE.AttachedBindMode;
  skinnedMesh.bind(skinCtx.skeleton, new THREE.Matrix4());

  return skinnedMesh;
}

// ---- Digit Rig (Fingers & Toes) ----

const DIGIT_ORDINALS = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
};

function getEntriesWorldBox(entries) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  entries.forEach((e) => {
    e.mesh.updateWorldMatrix(true, false);
    tmp.setFromObject(e.mesh);
    if (!tmp.isEmpty()) box.union(tmp);
  });
  return box;
}

function getBoxExtentsAlongDir(box, dir) {
  const min = box.min;
  const max = box.max;
  let minProj = Infinity;
  let maxProj = -Infinity;
  const pt = new THREE.Vector3();
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        pt.set(ix ? max.x : min.x, iy ? max.y : min.y, iz ? max.z : min.z);
        const d = pt.dot(dir);
        if (d < minProj) minProj = d;
        if (d > maxProj) maxProj = d;
      }
    }
  }
  return { minProj, maxProj };
}

function computeJointMidpoint(proxBox, distBox) {
  const c1 = proxBox.getCenter(new THREE.Vector3());
  const c2 = distBox.getCenter(new THREE.Vector3());
  const dir = c2.clone().sub(c1);
  if (dir.lengthSq() < 1e-8) return c1.clone().lerp(c2, 0.5);
  dir.normalize();
  const e1 = getBoxExtentsAlongDir(proxBox, dir);
  const e2 = getBoxExtentsAlongDir(distBox, dir);
  const p1 = c1.clone().addScaledVector(dir, e1.maxProj - c1.dot(dir));
  const p2 = c2.clone().addScaledVector(dir, e2.minProj - c2.dot(dir));
  return p1.add(p2).multiplyScalar(0.5);
}

function attachEntriesToPivot(entries, pivot) {
  if (!entries || !entries.length) return;
  const pivotQuat = new THREE.Quaternion();
  pivot.updateWorldMatrix(true, false);
  pivot.getWorldQuaternion(pivotQuat);
  const invPivotQuat = pivotQuat.clone().invert();

  entries.forEach((entry) => {
    const oldParent = entry.mesh.parent;
    const oldParentQuat = new THREE.Quaternion();
    if (oldParent) {
      oldParent.updateWorldMatrix(true, false);
      oldParent.getWorldQuaternion(oldParentQuat);
    }
    const worldExplode = entry.explodeDir ? entry.explodeDir.clone().applyQuaternion(oldParentQuat) : new THREE.Vector3();

    pivot.attach(entry.mesh);
    entry.origLocalPos = entry.mesh.position.clone();
    entry.explodeDir = worldExplode.applyQuaternion(invPivotQuat);
  });
}

/**
 * Builds articulated hierarchical pivot frames for all 10 fingers and 10 toes.
 */
export function buildDigitRig(boneEntries, rawToEntries, joints) {
  // Save & neutral-reset wrist/ankle/parent joints temporarily so attachment frames align exactly
  const savedRots = {};
  Object.keys(joints).forEach((k) => {
    if (!joints[k]) return;
    savedRots[k] = joints[k].rotation.clone();
    joints[k].rotation.set(0, 0, 0);
  });
  const anyJoint = Object.values(joints)[0];
  if (anyJoint) {
    let root = anyJoint;
    while (root.parent && root.parent.type !== 'Scene') root = root.parent;
    root.updateMatrixWorld(true);
  }

  const phalanxGroups = {
    hand: { L: { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} }, R: { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} } },
    foot: { L: { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} }, R: { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} } },
  };
  const metaBoxes = {
    hand: { L: {}, R: {} },
    foot: { L: {}, R: {} },
  };

  const phalRe = /^(proximal|middle|distal) phalanx of (first|second|third|fourth|fifth) finger of (hand|foot)\.(l|r)$/i;
  const metaRe = /^(first|second|third|fourth|fifth) (metacarpal|metatarsal) bone\.(l|r)$/i;

  rawToEntries.forEach((entries, rawName) => {
    const trimmed = rawName.trim();
    const pm = phalRe.exec(trimmed);
    if (pm) {
      const seg = pm[1].toLowerCase();
      const digit = DIGIT_ORDINALS[pm[2].toLowerCase()];
      const region = pm[3].toLowerCase();
      const side = pm[4].toUpperCase();
      if (digit && phalanxGroups[region]?.[side]?.[digit]) {
        phalanxGroups[region][side][digit][seg] = entries;
      }
      return;
    }
    const mm = metaRe.exec(trimmed);
    if (mm) {
      const digit = DIGIT_ORDINALS[mm[1].toLowerCase()];
      const region = mm[2].toLowerCase() === 'metacarpal' ? 'hand' : 'foot';
      const side = mm[3].toUpperCase();
      if (digit) {
        metaBoxes[region][side][digit] = getEntriesWorldBox(entries);
      }
    }
  });

  const rig = {
    hands: { L: [], R: [] },
    feet: { L: [], R: [] },
    all: [],
  };

  ['hand', 'foot'].forEach((region) => {
    ['L', 'R'].forEach((side) => {
      const parentJoint = region === 'hand' ? (side === 'L' ? joints.wristL : joints.wristR) : (side === 'L' ? joints.ankleL : joints.ankleR);
      if (!parentJoint) return;

      // Reference palm normal for hands using 2nd and 5th metacarpal centers
      let handPalmNormal = new THREE.Vector3(0, 0.35, 1).normalize();
      let m5Center = null;
      if (region === 'hand') {
        const m2Box = metaBoxes.hand[side][2];
        const m5Box = metaBoxes.hand[side][5];
        const m3Box = metaBoxes.hand[side][3];
        const p3Entries = phalanxGroups.hand[side][3]?.distal || phalanxGroups.hand[side][3]?.proximal;
        if (m2Box && m5Box && p3Entries) {
          const m2c = m2Box.getCenter(new THREE.Vector3());
          m5Center = m5Box.getCenter(new THREE.Vector3());
          const m3c = (m3Box || m2Box).getCenter(new THREE.Vector3());
          const p3c = getEntriesWorldBox(p3Entries).getCenter(new THREE.Vector3());
          const across = m2c.clone().sub(m5Center);
          const shaft3 = p3c.clone().sub(m3c);
          const n = new THREE.Vector3().crossVectors(across, shaft3);
          if (n.lengthSq() > 1e-8) {
            n.normalize();
            if (n.z < 0) n.negate(); // anatomical pose palms face +Z anteriorly
            handPalmNormal = n;
          }
        }
      }

      for (let d = 1; d <= 5; d++) {
        const segs = phalanxGroups[region][side][d];
        const proxEntries = segs.proximal;
        const midEntries = segs.middle;
        const distEntries = segs.distal;
        if (!proxEntries && !midEntries && !distEntries) continue;

        const proxBox = proxEntries ? getEntriesWorldBox(proxEntries) : null;
        const midBox = midEntries ? getEntriesWorldBox(midEntries) : null;
        const distBox = distEntries ? getEntriesWorldBox(distEntries) : null;
        const metaBox = metaBoxes[region][side][d] || null;

        const proxCenter = proxBox ? proxBox.getCenter(new THREE.Vector3()) : null;
        const midCenter = midBox ? midBox.getCenter(new THREE.Vector3()) : null;
        const distCenter = distBox ? distBox.getCenter(new THREE.Vector3()) : (midCenter || proxCenter);

        const pMcp = metaBox && proxBox
          ? computeJointMidpoint(metaBox, proxBox)
          : proxCenter
            ? proxCenter.clone()
            : distCenter.clone();

        const pPip = proxBox && (midBox || distBox)
          ? computeJointMidpoint(proxBox, midBox || distBox)
          : (midBox ? midCenter.clone() : distCenter.clone());

        const pDip = midBox && distBox
          ? computeJointMidpoint(midBox, distBox)
          : null;

        const vShaft = distCenter.clone().sub(pMcp);
        if (vShaft.lengthSq() < 1e-8) vShaft.set(0, region === 'hand' ? -1 : 0, region === 'hand' ? 0 : 1);
        vShaft.normalize();

        let vIn;
        if (region === 'foot') {
          // Toes curl plantarward (-Y)
          vIn = new THREE.Vector3(0, -1, 0);
        } else if (d === 1 && m5Center) {
          // Thumb opposition: curl across palm toward 5th metacarpal base + slight anterior palm component
          vIn = m5Center.clone().sub(pMcp).normalize().addScaledVector(handPalmNormal, 0.45).normalize();
        } else {
          vIn = handPalmNormal.clone();
        }

        // Orthogonalize vIn against vShaft (local +Y = vShaft, local +Z = vIn, local +X = hingeAxis = Y x Z)
        vIn.addScaledVector(vShaft, -vIn.dot(vShaft));
        if (vIn.lengthSq() < 1e-6) {
          vIn.set(0, 0, region === 'hand' ? 1 : -1);
          vIn.addScaledVector(vShaft, -vIn.dot(vShaft));
        }
        vIn.normalize();

        const hingeAxis = new THREE.Vector3().crossVectors(vShaft, vIn).normalize();
        const orthoZ = new THREE.Vector3().crossVectors(hingeAxis, vShaft).normalize();

        const basisMat = new THREE.Matrix4().makeBasis(hingeAxis, vShaft, orthoZ);
        const frameQuat = new THREE.Quaternion().setFromRotationMatrix(basisMat);

        const baseFrame = new THREE.Group();
        baseFrame.name = `digitBase_${region}_${side}_${d}`;
        baseFrame.position.copy(pMcp);
        baseFrame.quaternion.copy(frameQuat);
        parentJoint.attach(baseFrame);

        const proxPivot = new THREE.Group();
        proxPivot.name = `digitProx_${region}_${side}_${d}`;
        baseFrame.add(proxPivot);
        attachEntriesToPivot(proxEntries, proxPivot);

        let midFrame = null;
        let midPivot = null;
        if (midEntries) {
          midFrame = new THREE.Group();
          midFrame.name = `digitMidFrame_${region}_${side}_${d}`;
          midFrame.position.copy(pPip);
          midFrame.quaternion.copy(frameQuat);
          proxPivot.attach(midFrame);

          midPivot = new THREE.Group();
          midPivot.name = `digitMid_${region}_${side}_${d}`;
          midFrame.add(midPivot);
          attachEntriesToPivot(midEntries, midPivot);
        }

        let distFrame = null;
        let distPivot = null;
        if (distEntries) {
          const distParent = midPivot || proxPivot;
          distFrame = new THREE.Group();
          distFrame.name = `digitDistFrame_${region}_${side}_${d}`;
          distFrame.position.copy(pDip || pPip);
          distFrame.quaternion.copy(frameQuat);
          distParent.attach(distFrame);

          distPivot = new THREE.Group();
          distPivot.name = `digitDist_${region}_${side}_${d}`;
          distFrame.add(distPivot);
          attachEntriesToPivot(distEntries, distPivot);
        }

        const digitCtrl = {
          region,
          side,
          digit: d,
          baseFrame,
          proxPivot,
          midFrame,
          midPivot,
          distFrame,
          distPivot,
          pMcp: pMcp.clone(),
          pPip: pPip ? pPip.clone() : null,
          pDip: pDip ? pDip.clone() : null,
          hingeAxis: hingeAxis.clone(),
        };

        if (region === 'hand') rig.hands[side][d - 1] = digitCtrl;
        else rig.feet[side][d - 1] = digitCtrl;
        rig.all.push(digitCtrl);
      }
    });
  });

  // Restore joint rotations
  Object.keys(joints).forEach((k) => {
    if (joints[k] && savedRots[k]) joints[k].rotation.copy(savedRots[k]);
  });
  if (anyJoint) {
    let root = anyJoint;
    while (root.parent && root.parent.type !== 'Scene') root = root.parent;
    root.updateMatrixWorld(true);
  }

  return rig;
}

/**
 * Applies individual finger (0..90 deg) and toe (-15..65 deg) curls plus optional sequential fingerWave animation.
 */
export function applyDigitCurls(digitRig, digitState, animTime = 0) {
  if (!digitRig || !digitState) return;
  const waveActive = !!digitState.fingerWaveActive;
  const waveSide = digitState.handSide || 'both';

  ['L', 'R'].forEach((side) => {
    const fingersArr = side === 'L' ? digitState.fingersL : digitState.fingersR;
    const handList = digitRig.hands?.[side] || [];
    const applyWaveHere = waveActive && (waveSide === 'both' || waveSide === side);

    for (let i = 0; i < 5; i++) {
      const ctrl = handList[i];
      if (!ctrl) continue;
      let deg = Array.isArray(fingersArr) ? Number(fingersArr[i]) || 0 : 0;
      if (applyWaveHere) {
        deg = (Math.sin(animTime * 4.2 - i * 0.75) * 0.5 + 0.5) * 78;
      }
      deg = Math.max(-10, Math.min(95, deg));
      ctrl.proxPivot.rotation.x = deg * 0.78 * DEG;
      if (ctrl.midPivot) ctrl.midPivot.rotation.x = deg * 1.0 * DEG;
      if (ctrl.distPivot) ctrl.distPivot.rotation.x = deg * 0.65 * DEG;
    }

    const toesArr = side === 'L' ? digitState.toesL : digitState.toesR;
    const footList = digitRig.feet?.[side] || [];
    for (let i = 0; i < 5; i++) {
      const ctrl = footList[i];
      if (!ctrl) continue;
      const deg = Math.max(-20, Math.min(70, Array.isArray(toesArr) ? Number(toesArr[i]) || 0 : 0));
      ctrl.proxPivot.rotation.x = deg * 0.78 * DEG;
      if (ctrl.midPivot) ctrl.midPivot.rotation.x = deg * 1.0 * DEG;
      if (ctrl.distPivot) ctrl.distPivot.rotation.x = deg * 0.65 * DEG;
    }
  });
}
