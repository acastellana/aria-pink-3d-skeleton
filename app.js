import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { classifyBone, DIGIT_META, JOINT_META, PALETTES, PART_TOGGLES, POSES, REGION_LABELS } from './bone-data.js';
import { LANGS, localizedBoneFact, localizedBoneName, localizedDigitName, UI } from './i18n.js';
import { applyDigitCurls, buildDigitRig, buildSkinningSkeleton, convertMeshToSkinned } from './skinning.js';
import { createDragPoseController, createJointViewController } from './interaction-pose.js';
import { createBloodFlowController, createBrainSignalsController, createFoodJourneyController } from './body-systems.js';
import { capturePosterPng, createPinsController, createQuizController, createTourController, speakText } from './learning-modes.js';

const DEG = Math.PI / 180;

// ---- Scene Setup ----
const viewport = document.getElementById('viewport');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.02, 40);
camera.position.set(0.32, 1.08, 3.35);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 0.90, 0);
controls.minDistance = 0.2;
controls.maxDistance = 6.5;
controls.maxPolarAngle = Math.PI * 0.92;
controls.update();

// ---- Sculptural Studio Lighting (soft rose-ivory key + cool lavender fill) ----
const hemiLight = new THREE.HemisphereLight('#fff8fc', '#e2c7ea', 1.05);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight('#fff5f0', 1.85);
keyLight.position.set(2.5, 3.8, 3.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 12;
keyLight.shadow.camera.left = -1.6;
keyLight.shadow.camera.right = 1.6;
keyLight.shadow.camera.top = 2.4;
keyLight.shadow.camera.bottom = -0.5;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.015;
scene.add(keyLight);

const roseRim = new THREE.DirectionalLight('#ff9ac2', 0.72);
roseRim.position.set(-2.6, 2.2, -1.8);
scene.add(roseRim);

const coolRim = new THREE.DirectionalLight('#b9c8ff', 0.65);
coolRim.position.set(2.4, 1.4, -2.2);
scene.add(coolRim);

const softFill = new THREE.PointLight('#ffeaf4', 0.55, 8);
softFill.position.set(-0.6, 1.1, 2.4);
scene.add(softFill);

// ---- Procedural Organic Bone Micro-Texture (bump + roughness) ----
function createBoneTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  // Subtle organic longitudinal grain & pores
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 2 + Math.random() * 14;
    const v = 104 + Math.floor(Math.random() * 52);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.16)`;
    ctx.lineWidth = 0.8 + Math.random() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 1.8, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}
const boneBumpTex = createBoneTexture();

// ---- Glowing Frosted Pink Pedestal ----
const pedestalGroup = new THREE.Group();
const pedMat = new THREE.MeshPhysicalMaterial({
  color: '#e8a4c5',
  roughness: 0.36,
  metalness: 0.06,
  clearcoat: 0.45,
  transparent: true,
  opacity: 0.68,
});
const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.055, 64), pedMat);
pedBase.position.y = -0.028;
pedBase.receiveShadow = true;
pedestalGroup.add(pedBase);

const ringMat = new THREE.MeshBasicMaterial({ color: '#e57ab0', transparent: true, opacity: 0.62 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.01, 16, 80), ringMat);
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.003;
pedestalGroup.add(ring);

const innerRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.46, 0.005, 12, 64),
  new THREE.MeshBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.48 })
);
innerRing.rotation.x = Math.PI / 2;
innerRing.position.y = 0.004;
pedestalGroup.add(innerRing);
scene.add(pedestalGroup);

// ---- Subtle Floating Sparkle Particles ----
const sparkleCount = 70;
const sparklePos = new Float32Array(sparkleCount * 3);
const sparkleColors = new Float32Array(sparkleCount * 3);
const sparkleSpeed = new Float32Array(sparkleCount);
const sparkleSwatch = [
  new THREE.Color('#ff85c0'),
  new THREE.Color('#ffc2dc'),
  new THREE.Color('#c084fc'),
  new THREE.Color('#fde68a'),
  new THREE.Color('#f9a8d4'),
];
for (let i = 0; i < sparkleCount; i++) {
  const angle = Math.random() * Math.PI * 2;
  const r = 0.8 + Math.random() * 2.1;
  sparklePos[i * 3] = Math.cos(angle) * r;
  sparklePos[i * 3 + 1] = Math.random() * 2.5;
  sparklePos[i * 3 + 2] = Math.sin(angle) * r;
  sparkleSpeed[i] = 0.04 + Math.random() * 0.1;
  const c = sparkleSwatch[i % sparkleSwatch.length];
  sparkleColors[i * 3] = c.r;
  sparkleColors[i * 3 + 1] = c.g;
  sparkleColors[i * 3 + 2] = c.b;
}
const sparkleGeo = new THREE.BufferGeometry();
sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePos, 3));
sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleColors, 3));
const sparkleMat = new THREE.PointsMaterial({
  size: 0.04,
  vertexColors: true,
  transparent: true,
  opacity: 0.58,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const sparkles = new THREE.Points(sparkleGeo, sparkleMat);
scene.add(sparkles);

// ---- Persistent Settings (localStorage) ----
const STORAGE_KEY = 'aria-skeleton-settings-v1';
function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
const saved = loadSettings();

// ---- App State ----
let currentLang = saved.currentLang && UI[saved.currentLang] ? saved.currentLang : 'en';
let bodySex = saved.bodySex === 'male' || saved.bodySex === 'female' ? saved.bodySex : 'female'; // 'female' | 'male'
let currentPalette = saved.currentPalette && PALETTES[saved.currentPalette] ? saved.currentPalette : 'cottonCandy';
let currentFinish = saved.currentFinish === 'porcelain' || saved.currentFinish === 'organic' ? saved.currentFinish : 'organic'; // 'organic' | 'porcelain'
let activePose = saved.activePose !== undefined ? saved.activePose : 'wave';
let isPaused = !!saved.isPaused;
let motionSpeed = typeof saved.motionSpeed === 'number' && Number.isFinite(saved.motionSpeed) ? saved.motionSpeed : 1.0;
let heartBpm = typeof saved.heartBpm === 'number' && Number.isFinite(saved.heartBpm) ? saved.heartBpm : 72;
let showHeart = saved.showHeart !== undefined ? saved.showHeart : true;
let xrayBones = !!saved.xrayBones;
let animTime = 0;
let showJoints = !!saved.showJoints;
let isExploded = !!saved.isExploded;
let explodeAmount = 0;
let quizScore = Number(saved.quizScore) || 0;
let quizBestStreak = Number(saved.quizBestStreak) || 0;

// Visibility filters (NOSE & LARYNX HIDDEN BY DEFAULT!)
const partVisibility = {};
PART_TOGGLES.forEach((p) => {
  partVisibility[p.key] = saved.partVisibility && saved.partVisibility[p.key] !== undefined ? saved.partVisibility[p.key] : p.defaultOn;
});
const regionVisibility = {};
Object.keys(REGION_LABELS).forEach((k) => {
  regionVisibility[k] = saved.regionVisibility && saved.regionVisibility[k] !== undefined ? saved.regionVisibility[k] : true;
});
const hiddenBones = new Set(Array.isArray(saved.hiddenBones) ? saved.hiddenBones : []);

// Extra body-system GLB layers (lazy-loaded & re-parented or skinned to live moving joints!)
const SYSTEM_CONFIG = {
  joints: { file: './joints.glb', emoji: '🔗', color: '#e9d5ff', opacity: 0.72, transparent: true },
  muscular: { file: './muscular.glb', emoji: '💪', color: '#e07a9a', opacity: 0.42, transparent: true },
  visceral: { file: './visceral.glb', emoji: '🫀', color: '#f08cae', opacity: 0.88, transparent: true },
  cardiovascular: { file: './cardiovascular.glb', emoji: '❤️', color: '#e11d74', opacity: 0.9, transparent: false },
  nervous: { file: './nervous.glb', emoji: '🧠', color: '#f5d07a', opacity: 0.92, transparent: false },
  lymphatic: { file: './lymphatic.glb', emoji: '🛡️', color: '#34d399', opacity: 0.9, transparent: false },
  urinary: { file: './visceral.glb', emoji: '💧', color: '#fde047', opacity: 0.95, transparent: false, virtual: true },
};
const SKINNED_LAYERS = new Set(['cardiovascular', 'nervous', 'muscular', 'lymphatic']);
const systemMeshes = { joints: [], muscular: [], visceral: [], cardiovascular: [], nervous: [], lymphatic: [] };
const systemLoaded = { joints: false, muscular: false, visceral: false, cardiovascular: false, nervous: false, lymphatic: false };
const systemState = Object.assign(
  { joints: false, muscular: false, visceral: false, cardiovascular: false, nervous: false, lymphatic: false, urinary: false },
  saved.systemState || {}
);
const systemLoading = {};

const liveSystemsState = Object.assign(
  { foodJourney: false, brainSignals: false, bloodFlow: false },
  saved.liveSystems || {}
);

const digitState = {
  handSide: 'both',
  fingersL: [0, 0, 0, 0, 0],
  fingersR: [0, 0, 0, 0, 0],
  toesL: [0, 0, 0, 0, 0],
  toesR: [0, 0, 0, 0, 0],
  fingerWaveActive: false,
};

// Educational urinary system ("pipi") animation objects
const urinaryMeshes = [];
let bladderPivot = null;
let pipiStreamGroup = null;
let pipiStartMale = null;
let pipiStartFemale = null;
const pipiDrops = [];
const ureterDrops = []; // droplets traveling kidney -> bladder

// Beating heart, breathing lung & stomach pivots
let heartPivot = null;
const heartMeshes = [];
const heartLight = new THREE.PointLight('#ff2e88', 0, 1.2);
const lungPivots = [];
let stomachPivot = null;

function saveSettings() {
  try {
    const drawer = document.getElementById('drawer');
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        currentLang,
        bodySex,
        currentPalette,
        currentFinish,
        activePose,
        isPaused,
        motionSpeed,
        heartBpm,
        showHeart,
        xrayBones,
        showJoints,
        isExploded,
        partVisibility,
        regionVisibility,
        hiddenBones: Array.from(hiddenBones),
        systemState,
        liveSystems: liveSystemsState,
        quizScore,
        quizBestStreak,
        drawerCollapsed: drawer ? drawer.classList.contains('collapsed') : false,
      })
    );
  } catch {
    // ignore quota errors
  }
}

// Saved normalization transform so extra body systems align identically with skeleton!
const normTransform = { scale: 1, pos: new THREE.Vector3(), rotY: 0 };

const boneEntries = [];
const meshToEntry = new Map();
const rawToEntries = new Map();
const uniqueBoneEntries = [];
let visibleRaycastMeshes = [];

const joints = {};
let pelvisMeshGroup = null;
let thoraxMeshGroup = null;
const jointSpheres = [];
const jointValues = {};
const targetJointValues = {};
const jointSliders = {};
let jointSliderEntries = [];
let inlineSliderEntries = [];

let skeletonRig = null;
let skinCtx = null;
let digitRig = null;
let dragPose = null;
let selectedEntry = null;
let hoveredEntry = null;
let camGoalPos = null;
let camGoalTarget = null;

const CAMERA_PRESETS = {
  full: { pos: [0.32, 1.08, 3.35], target: [0, 0.90, 0] },
  skull: { pos: [0.22, 1.62, 0.72], target: [0, 1.56, 0.02] },
  thorax: { pos: [0.28, 1.28, 1.18], target: [0, 1.24, 0] },
  hands: { pos: [0.75, 1.05, 1.55], target: [0, 0.98, 0.02] },
  pelvis: { pos: [0.25, 0.94, 1.12], target: [0, 0.88, 0] },
  legs: { pos: [0.42, 0.56, 1.9], target: [0, 0.45, 0] },
};

Object.keys(JOINT_META).forEach((k) => {
  jointValues[k] = { x: 0, y: 0, z: 0 };
  targetJointValues[k] = { x: 0, y: 0, z: 0 };
});

function tUI() {
  return UI[currentLang] || UI.en;
}

// ---- Visibility Logic ----
function isBoneVisible(entry) {
  if (hiddenBones.has(entry.info.raw)) return false;
  if (entry.info.subGroup && partVisibility[entry.info.subGroup] === false) return false;
  if (regionVisibility[entry.info.region] === false) return false;
  return true;
}

function applyBoneVisibility() {
  visibleRaycastMeshes = [];
  boneEntries.forEach((e) => {
    const vis = isBoneVisible(e);
    e.mesh.visible = vis;
    if (vis) visibleRaycastMeshes.push(e.mesh);
  });
  if (selectedEntry && !isBoneVisible(selectedEntry)) {
    selectBone(null);
  }
}

// ---- Palette & Material Finish ----
function applyFinishAndPalette() {
  const pal = PALETTES[currentPalette];
  document.body.style.background = `linear-gradient(155deg, ${pal.bgTop} 0%, ${pal.bgMid} 50%, ${pal.bgBot} 100%)`;
  pedMat.color.set(pal.pedestal);
  ringMat.color.set(pal.pedestal);

  const isOrganic = currentFinish === 'organic';
  boneEntries.forEach((entry) => {
    const col = pal.colorFor(entry.info, entry.idx);
    entry.baseColor.set(col);
    entry.material.color.copy(entry.baseColor);

    const isTooth = entry.info.region === 'teeth';
    const isCart = entry.info.region === 'cartilage';
    if (isTooth) {
      entry.material.roughness = 0.2;
      entry.material.clearcoat = 0.72;
      entry.material.bumpScale = 0.0005;
    } else if (isOrganic) {
      entry.material.roughness = isCart ? 0.56 : 0.52;
      entry.material.clearcoat = isCart ? 0.12 : 0.18;
      entry.material.clearcoatRoughness = 0.45;
      entry.material.bumpScale = isCart ? 0.0012 : 0.0028;
    } else {
      entry.material.roughness = isCart ? 0.4 : 0.3;
      entry.material.clearcoat = 0.58;
      entry.material.clearcoatRoughness = 0.22;
      entry.material.bumpScale = 0.0008;
    }
    const nextTransparent = xrayBones ? true : isCart;
    const nextDepthWrite = xrayBones ? false : true;
    const needsMatUpdate =
      entry.material.transparent !== nextTransparent || entry.material.depthWrite !== nextDepthWrite;
    entry.material.transparent = nextTransparent;
    entry.material.depthWrite = nextDepthWrite;
    if (xrayBones) {
      entry.material.opacity = isTooth ? 0.55 : isCart ? 0.16 : 0.26;
    } else {
      entry.material.opacity = isCart ? 0.9 : 1.0;
    }
    if (needsMatUpdate) entry.material.needsUpdate = true;
  });

  if (selectedEntry) setEntryVisual(selectedEntry, 'selected');
  renderBoneList(document.getElementById('bone-search').value);
  document.querySelectorAll('.palette-btn[data-palette]').forEach((b) => {
    b.classList.toggle('active', b.dataset.palette === currentPalette);
  });
  document.querySelectorAll('#finish-grid .palette-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.finish === currentFinish);
  });
}

function getWorldBoxOf(filterFn) {
  const box = new THREE.Box3();
  const temp = new THREE.Box3();
  let found = false;
  boneEntries.forEach((e) => {
    if (filterFn(e.info)) {
      e.mesh.updateWorldMatrix(true, false);
      temp.setFromObject(e.mesh);
      if (!temp.isEmpty()) {
        box.union(temp);
        found = true;
      }
    }
  });
  return found ? box : null;
}

function makeJointSphere(color, radius = 0.024) {
  const g = new THREE.SphereGeometry(radius, 20, 20);
  const m = new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0.85,
  });
  const s = new THREE.Mesh(g, m);
  s.visible = showJoints;
  return s;
}

// ---- Build Multi-Segment Anatomical Rig (3-segment Spine + Pelvis + Limbs!) ----
function buildAnatomicalRig(rootModel) {
  rootModel.updateMatrixWorld(true);

  const fullBox = new THREE.Box3().setFromObject(rootModel);
  const size = fullBox.getSize(new THREE.Vector3());
  const center = fullBox.getCenter(new THREE.Vector3());

  const targetHeight = 1.72;
  const scale = targetHeight / (size.y || 1);
  rootModel.scale.setScalar(scale);
  rootModel.position.set(-center.x * scale, -fullBox.min.y * scale, -center.z * scale);
  rootModel.updateMatrixWorld(true);

  const frontBox = getWorldBoxOf((i) => {
    const b = i.base.toLowerCase();
    return b === 'nasal bone' || b === 'maxilla' || b === 'body of sternum';
  });
  const backBox = getWorldBoxOf((i) => {
    const b = i.base.toLowerCase();
    return b === 'occipital bone' || b === 'sacrum';
  });
  let rotY = 0;
  if (frontBox && backBox) {
    if (frontBox.getCenter(new THREE.Vector3()).z < backBox.getCenter(new THREE.Vector3()).z) {
      rotY = Math.PI;
      rootModel.rotation.y += rotY;
      rootModel.updateMatrixWorld(true);
    }
  }

  const postBox = new THREE.Box3().setFromObject(rootModel);
  const postCenter = postBox.getCenter(new THREE.Vector3());
  rootModel.position.x -= postCenter.x;
  rootModel.position.z -= postCenter.z;
  rootModel.position.y -= postBox.min.y;
  rootModel.updateMatrixWorld(true);

  // Save exact normalization transform for all extra body-system GLB layers!
  normTransform.scale = scale;
  normTransform.pos.copy(rootModel.position);
  normTransform.rotY = rotY;

  skeletonRig = new THREE.Group();
  skeletonRig.name = 'skeletonRig';
  scene.add(skeletonRig);

  const createPivot = (name, worldPos, parent, sphereRadius = 0.023) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.copy(worldPos);
    parent.add(g);
    g.updateWorldMatrix(true, false);
    if (parent !== skeletonRig) {
      parent.worldToLocal(g.position);
    }
    const sphere = makeJointSphere(JOINT_META[name]?.color || '#ff5ca8', sphereRadius);
    sphere.userData.jointKey = name;
    g.add(sphere);
    jointSpheres.push(sphere);
    joints[name] = g;
    return g;
  };

  // Compute exact pivot coordinates from real Z-Anatomy bounding boxes
  const sacrumBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'sacrum');
  const l5Box = getWorldBoxOf((i) => i.base.toLowerCase() === 'vertebra l5');
  const t12Box = getWorldBoxOf((i) => i.base.toLowerCase() === 'vertebra t12');
  const c7Box = getWorldBoxOf((i) => i.base.toLowerCase() === 'vertebra c7');
  const atlasBox = getWorldBoxOf((i) => i.base.toLowerCase().includes('atlas'));
  const jawBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'mandible');

  const pelvisPos = sacrumBox
    ? sacrumBox.getCenter(new THREE.Vector3())
    : new THREE.Vector3(0, 0.90, 0);

  const lumbarPos = l5Box
    ? new THREE.Vector3(l5Box.getCenter(new THREE.Vector3()).x, l5Box.min.y, l5Box.getCenter(new THREE.Vector3()).z)
    : new THREE.Vector3(0, 0.96, 0);

  const thoracicPos = t12Box
    ? new THREE.Vector3(t12Box.getCenter(new THREE.Vector3()).x, t12Box.min.y, t12Box.getCenter(new THREE.Vector3()).z)
    : new THREE.Vector3(0, 1.12, 0);

  const neckPos = c7Box
    ? new THREE.Vector3(c7Box.getCenter(new THREE.Vector3()).x, c7Box.min.y, c7Box.getCenter(new THREE.Vector3()).z)
    : new THREE.Vector3(0, 1.39, 0);

  const headPos = atlasBox
    ? new THREE.Vector3(atlasBox.getCenter(new THREE.Vector3()).x, atlasBox.max.y, atlasBox.getCenter(new THREE.Vector3()).z)
    : new THREE.Vector3(0, 1.50, 0);

  const jawPos = jawBox
    ? new THREE.Vector3(
        jawBox.getCenter(new THREE.Vector3()).x,
        jawBox.min.y + (jawBox.max.y - jawBox.min.y) * 0.82,
        jawBox.min.z + (jawBox.max.z - jawBox.min.z) * 0.22
      )
    : new THREE.Vector3(0, 1.54, 0.01);

  const makeArmChain = (side) => {
    const humBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'humerus' && i.side === side);
    const ulnaBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'ulna' && i.side === side);
    const radBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'radius' && i.side === side);
    const sign = side === 'Left' ? 1 : -1;

    let shoulderPos = new THREE.Vector3(0.19 * sign, 1.38, -0.01);
    if (humBox) {
      const hc = humBox.getCenter(new THREE.Vector3());
      const hs = humBox.getSize(new THREE.Vector3());
      shoulderPos = new THREE.Vector3(hc.x - Math.sign(hc.x || sign) * hs.x * 0.16, humBox.max.y - hs.y * 0.07, hc.z);
    }

    let elbowPos = new THREE.Vector3(0.22 * sign, 1.07, -0.01);
    if (humBox) {
      const hc = humBox.getCenter(new THREE.Vector3());
      elbowPos = new THREE.Vector3(hc.x, humBox.min.y + 0.015, hc.z);
    }

    let wristPos = new THREE.Vector3(0.25 * sign, 0.82, 0.0);
    if (ulnaBox || radBox) {
      const b = new THREE.Box3();
      if (ulnaBox) b.union(ulnaBox);
      if (radBox) b.union(radBox);
      wristPos = new THREE.Vector3(b.getCenter(new THREE.Vector3()).x, b.min.y + 0.01, b.getCenter(new THREE.Vector3()).z);
    }
    return { shoulderPos, elbowPos, wristPos };
  };

  const makeLegChain = (side) => {
    const femBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'femur' && i.side === side);
    const tibBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'tibia' && i.side === side);
    const talBox = getWorldBoxOf((i) => i.base.toLowerCase() === 'talus' && i.side === side);
    const sign = side === 'Left' ? 1 : -1;

    let hipPos = new THREE.Vector3(0.1 * sign, 0.88, 0);
    if (femBox) {
      const fc = femBox.getCenter(new THREE.Vector3());
      const fs = femBox.getSize(new THREE.Vector3());
      hipPos = new THREE.Vector3(fc.x - Math.sign(fc.x || sign) * fs.x * 0.15, femBox.max.y - fs.y * 0.055, fc.z);
    }

    let kneePos = new THREE.Vector3(0.095 * sign, 0.46, 0.01);
    if (femBox && tibBox) {
      const kc = tibBox.getCenter(new THREE.Vector3());
      kneePos = new THREE.Vector3(kc.x, (femBox.min.y + tibBox.max.y) * 0.5, kc.z);
    }

    let anklePos = new THREE.Vector3(0.095 * sign, 0.08, -0.01);
    if (talBox) {
      const tc = talBox.getCenter(new THREE.Vector3());
      anklePos = new THREE.Vector3(tc.x, talBox.max.y - 0.01, tc.z);
    }
    return { hipPos, kneePos, anklePos };
  };

  // True anatomical hierarchy!
  const pelvisPivot = createPivot('pelvis', pelvisPos, skeletonRig, 0.03);
  pelvisMeshGroup = new THREE.Group();
  pelvisMeshGroup.name = 'pelvisMeshGroup';
  pelvisPivot.add(pelvisMeshGroup);
  const lumbarPivot = createPivot('lumbar', lumbarPos, pelvisPivot, 0.026);
  const thoracicPivot = createPivot('thoracic', thoracicPos, lumbarPivot, 0.026);
  thoraxMeshGroup = new THREE.Group();
  thoraxMeshGroup.name = 'thoraxMeshGroup';
  thoracicPivot.add(thoraxMeshGroup);
  const neckPivot = createPivot('neck', neckPos, thoracicPivot, 0.022);
  const headPivot = createPivot('head', headPos, neckPivot, 0.024);
  const jawPivot = createPivot('jaw', jawPos, headPivot, 0.014);

  const leftArm = makeArmChain('Left');
  const rightArm = makeArmChain('Right');
  const shoulderL = createPivot('shoulderL', leftArm.shoulderPos, thoracicPivot, 0.028);
  const elbowL = createPivot('elbowL', leftArm.elbowPos, shoulderL, 0.022);
  const wristL = createPivot('wristL', leftArm.wristPos, elbowL, 0.017);

  const shoulderR = createPivot('shoulderR', rightArm.shoulderPos, thoracicPivot, 0.028);
  const elbowR = createPivot('elbowR', rightArm.elbowPos, shoulderR, 0.022);
  const wristR = createPivot('wristR', rightArm.wristPos, elbowR, 0.017);

  const leftLeg = makeLegChain('Left');
  const rightLeg = makeLegChain('Right');
  const hipL = createPivot('hipL', leftLeg.hipPos, pelvisPivot, 0.032);
  const kneeL = createPivot('kneeL', leftLeg.kneePos, hipL, 0.026);
  const ankleL = createPivot('ankleL', leftLeg.anklePos, kneeL, 0.02);

  const hipR = createPivot('hipR', rightLeg.hipPos, pelvisPivot, 0.032);
  const kneeR = createPivot('kneeR', rightLeg.kneePos, hipR, 0.026);
  const ankleR = createPivot('ankleR', rightLeg.anklePos, kneeR, 0.02);

  // Natural biomechanical Euler orders
  pelvisPivot.rotation.order = 'YXZ';
  lumbarPivot.rotation.order = 'YXZ';
  thoracicPivot.rotation.order = 'YXZ';
  neckPivot.rotation.order = 'YXZ';
  headPivot.rotation.order = 'YXZ';
  shoulderL.rotation.order = 'ZYX';
  shoulderR.rotation.order = 'ZYX';
  hipL.rotation.order = 'ZYX';
  hipR.rotation.order = 'ZYX';
  elbowL.rotation.order = 'XYZ';
  elbowR.rotation.order = 'XYZ';

  skeletonRig.updateMatrixWorld(true);

  const rigCenterWorld = new THREE.Vector3(0, 0.96, 0);
  const rawWorldCenters = new Map();
  rawToEntries.forEach((entries, raw) => {
    const unionBox = new THREE.Box3();
    const tmp = new THREE.Box3();
    entries.forEach((e) => {
      e.mesh.updateWorldMatrix(true, false);
      tmp.setFromObject(e.mesh);
      unionBox.union(tmp);
    });
    rawWorldCenters.set(raw, unionBox.getCenter(new THREE.Vector3()));
  });

  boneEntries.forEach((entry) => {
    const { mesh, info } = entry;
    const b = info.base.toLowerCase();
    const s = info.side === 'Left' ? 'L' : info.side === 'Right' ? 'R' : '';

    let targetParent = pelvisPivot;
    if (info.region === 'pelvis' || b === 'sacrum' || b === 'coccyx') {
      targetParent = pelvisMeshGroup || pelvisPivot;
    } else if (info.region === 'leg') {
      targetParent = b === 'femur' ? (s === 'L' ? hipL : hipR) : (s === 'L' ? kneeL : kneeR);
    } else if (info.region === 'foot') {
      targetParent = s === 'L' ? ankleL : ankleR;
    } else if (info.region === 'arm') {
      targetParent = b === 'humerus' ? (s === 'L' ? shoulderL : shoulderR) : (s === 'L' ? elbowL : elbowR);
    } else if (info.region === 'hand') {
      targetParent = s === 'L' ? wristL : wristR;
    } else if (b === 'mandible' || (info.region === 'teeth' && b.startsWith('lower'))) {
      targetParent = jawPivot;
    } else if (
      info.region === 'skull' ||
      info.region === 'ear' ||
      info.region === 'teeth' ||
      info.subGroup === 'nose'
    ) {
      targetParent = b === 'hyoid bone' ? neckPivot : headPivot;
    } else if (info.subGroup === 'larynx' || b.includes('vertebra c') || b.includes('atlas') || b.includes('axis')) {
      targetParent = neckPivot;
    } else if (b.includes('vertebra l')) {
      targetParent = lumbarPivot;
    } else if (
      info.region === 'thorax' ||
      info.region === 'shoulder' ||
      b === 'clavicle' ||
      b === 'scapula' ||
      info.subGroup === 'ribCartilage' ||
      b.includes('vertebra t')
    ) {
      targetParent = thoraxMeshGroup || thoracicPivot;
    } else {
      targetParent = thoracicPivot;
    }

    const meshCenter = rawWorldCenters.get(info.raw) || new THREE.Vector3();
    const dir = meshCenter.clone().sub(rigCenterWorld);
    if (dir.lengthSq() < 0.0001) dir.set(0, 1, 0);
    dir.normalize();

    targetParent.attach(mesh);
    entry.origLocalPos = mesh.position.clone();
    const parentQuat = new THREE.Quaternion();
    targetParent.getWorldQuaternion(parentQuat);
    entry.explodeDir = dir.applyQuaternion(parentQuat.invert()).multiplyScalar(0.14);
  });

  rootModel.parent?.remove(rootModel);
}

// ---- Loaders ----
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./node_modules/three/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const loadingOverlay = document.getElementById('loading-overlay');
const loadingFill = document.getElementById('loading-fill');
const loadingText = document.getElementById('loading-text');
const loadingTitle = document.getElementById('loading-title');
if (loadingTitle) loadingTitle.textContent = tUI().title;
if (loadingText) loadingText.textContent = tUI().loading;
document.documentElement.lang = currentLang;

function findZaName(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData && cur.userData.za_name) return cur.userData.za_name;
    cur = cur.parent;
  }
  return obj.name || '';
}

function isHeartName(rawName) {
  const n = rawName.toLowerCase();
  return (
    n.includes('ventricle') ||
    n.includes('atrium') ||
    n.includes('coronary') ||
    n.includes('heart') ||
    n.includes('papillary muscle')
  );
}

function isMaleReproductiveName(rawName) {
  const n = rawName.toLowerCase();
  return (
    /\b(penis|penile|scrotum|scrotal|testis|testes|testicle|testicular|prostate|prostatic|epididymis|prepuce|foreskin|cremaster|cremasteric|dartos|spermatic|pampiniform|bulbospongiosus|ischiocavernosus)\b/.test(n) ||
    n.includes('corpus cavernosum') ||
    n.includes('corpus spongiosum') ||
    n.includes('corpora cavernosa') ||
    n.includes('glans penis') ||
    n.includes('ductus deferens') ||
    n.includes('vas deferens') ||
    n.includes('seminal gland') ||
    n.includes('seminal vesicle') ||
    n.includes('bulbourethral') ||
    n.includes('ejaculatory duct') ||
    n.includes('spongy urethra') ||
    n.includes('membranous urethra') ||
    n.includes('navicular fossa') ||
    n.includes('male urethra') ||
    n.includes('tunica vaginalis') ||
    n.includes('tunica albuginea')
  );
}

function isHiddenForSex(obj) {
  if (bodySex !== 'female') return false;
  return !!(obj.userData?.isMaleReproductive || obj.userData?.isUrethra);
}

function classifyExtraPivot(rawName, worldPos) {
  const n = rawName.toLowerCase();
  const isLeft = n.includes('.l') || n.includes('left ');
  const isRight = n.includes('.r') || n.includes('right ');
  const s = isLeft ? 'L' : isRight ? 'R' : worldPos.x >= 0 ? 'L' : 'R';

  // Hands & Wrists (before head so substrings never collide!)
  if (
    n.includes('hand') || n.includes('palm') || n.includes('finger') || n.includes('thumb') ||
    n.includes('carpal') || n.includes('metacarp') || (n.includes('phalanx of') && n.includes('hand')) ||
    (n.includes('interosse') && n.includes('hand')) || (n.includes('lumbrical') && n.includes('hand')) ||
    n.includes('thenar') || n.includes('hypothenar') || n.includes('palmar')
  ) return s === 'L' ? joints.wristL : joints.wristR;

  // Forearms & Elbows (checked before head so "forearm" never collides with "ear"!)
  if (
    n.includes('forearm') || n.includes('ulna') || n.includes('radius') || n.includes('radioulnar') ||
    n.includes('pronator') || n.includes('supinator') || n.includes('brachioradial') ||
    n.includes('flexor carpi') || n.includes('extensor carpi') || n.includes('elbow') ||
    n.includes('radial ') || n.includes('ulnar ') || n.includes('wrist')
  ) return s === 'L' ? joints.elbowL : joints.elbowR;

  // Upper Arms & Shoulders
  if (
    n.includes('humer') || n.includes('biceps brachii') || n.includes('triceps brachii') ||
    n.includes('coracobrachial') || n.includes('brachialis') || n.includes('deltoid') ||
    n.includes('rotator') || n.includes('glenohumeral') || n.includes('axillary')
  ) return s === 'L' ? joints.shoulderL : joints.shoulderR;

  // Lower jaw / mandible structures follow jaw pivot
  if (
    n.includes('mandib') || n.includes('lower jaw') ||
    n.includes('lower incisor') || n.includes('lower canine') || n.includes('lower premolar') || n.includes('lower molar') ||
    n.includes('mylohyoid') || n.includes('geniohyoid') || n.includes('genioglossus')
  ) return joints.jaw;

  // Head / Brain / Face / Eye / Ear (word-boundary regex for ear!)
  if (
    n.includes('brain') || n.includes('cerebr') || n.includes('cerebell') || n.includes('thalam') ||
    n.includes('skull') || n.includes('crani') ||
    n.includes('tongue') || n.includes('eye') || n.includes('optic') || n.includes('orbit') ||
    n.includes('nose') || n.includes('nasal') || /\bear\b|\binner ear\b|\bouter ear\b/.test(n) || n.includes('auric') ||
    n.includes('tempor') || n.includes('frontalis') || n.includes('occipit') || n.includes('zygomat') ||
    n.includes('orbicular') || n.includes('masseter') || n.includes('buccinator') || n.includes('facial') ||
    n.includes('pituitar') || n.includes('hippocamp') || n.includes('amygdal') || n.includes('corpus callosum')
  ) return joints.head;

  // Feet & Ankles
  if (
    n.includes('foot') || n.includes('toe') || n.includes('tarsal') || n.includes('metatars') ||
    n.includes('calcane') || n.includes('talus') || n.includes('talofibul') || n.includes('tibiotal') ||
    n.includes('plantar') || n.includes('achilles') || n.includes('navicular') || n.includes('cuboid') ||
    n.includes('cuneiform') || n.includes('hallucis')
  ) return s === 'L' ? joints.ankleL : joints.ankleR;

  // Lower Legs & Knees
  if (
    n.includes('tibia') || n.includes('fibula') || n.includes('knee') || n.includes('meniscus') ||
    n.includes('cruciate') || n.includes('patell') || n.includes('gastrocnem') || n.includes('soleus') ||
    n.includes('peroneal') || n.includes('fibularis') || n.includes('poplite') || n.includes('tibiofib')
  ) return s === 'L' ? joints.kneeL : joints.kneeR;

  // Thighs & Hips
  if (
    n.includes('femur') || n.includes('femoral') || n.includes('thigh') || n.includes('quadriceps') ||
    n.includes('vastus') || n.includes('rectus femoris') || n.includes('hamstring') ||
    n.includes('biceps femoris') || n.includes('semitendin') || n.includes('semimembran') ||
    n.includes('sartorius') || n.includes('gracilis') || n.includes('adductor') || n.includes('pectineus') ||
    n.includes('iliofemoral') || n.includes('ischiofemoral') || n.includes('pubofemoral') || n.includes('acetabul')
  ) return s === 'L' ? joints.hipL : joints.hipR;

  // Heart, Lungs, Thorax
  if (
    isHeartName(n) || n.includes('lung') || n.includes('bronch') || n.includes('trachea') ||
    n.includes('rib') || n.includes('costal') || n.includes('stern') || n.includes('pectoral') ||
    n.includes('intercostal') || n.includes('thorac') || n.includes('aorta') || n.includes('vena cava') ||
    n.includes('pulmonary') || n.includes('diaphragm') || n.includes('esophag') || n.includes('clavic') ||
    n.includes('scapul') || n.includes('serratus') || n.includes('rhomboid') || n.includes('latissimus')
  ) return joints.thoracic;

  // Neck
  if (n.includes('neck') || n.includes('cervic') || n.includes('larynx') || n.includes('thyroid') || n.includes('sternocleido') || n.includes('scalene') || n.includes('hyoid')) {
    return joints.neck;
  }

  // Pelvis / Abdomen / Lumbar
  if (n.includes('glute') || n.includes('pelv') || n.includes('sacr') || n.includes('coccyx') || n.includes('bladder') || n.includes('rectum') || n.includes('prostate') || n.includes('uterus') || n.includes('sacroiliac') || n.includes('piriformis')) {
    return joints.pelvis;
  }
  if (n.includes('lumbar') || n.includes('psoas') || n.includes('iliacus') || n.includes('abdom') || n.includes('stomach') || n.includes('liver') || n.includes('spleen') || n.includes('pancreas') || n.includes('kidney') || n.includes('ureter') || n.includes('colon') || n.includes('intestin') || n.includes('duoden') || n.includes('gallbladder')) {
    return joints.lumbar;
  }

  // Smart spatial fallback based on actual world Y height & lateral distance!
  if (worldPos.y > 1.44) return joints.head;
  if (worldPos.y > 1.33 && Math.abs(worldPos.x) < 0.14) return joints.neck;
  if (Math.abs(worldPos.x) > 0.19 && worldPos.y > 0.65 && worldPos.y < 1.42) {
    if (worldPos.y > 1.07) return s === 'L' ? joints.shoulderL : joints.shoulderR;
    if (worldPos.y > 0.82) return s === 'L' ? joints.elbowL : joints.elbowR;
    return s === 'L' ? joints.wristL : joints.wristR;
  }
  if (worldPos.y > 1.09) return joints.thoracic;
  if (worldPos.y > 0.92) return joints.lumbar;
  if (worldPos.y > 0.78) return joints.pelvis;
  if (worldPos.y > 0.45) return s === 'L' ? joints.hipL : joints.hipR;
  if (worldPos.y > 0.10) return s === 'L' ? joints.kneeL : joints.kneeR;
  return s === 'L' ? joints.ankleL : joints.ankleR;
}

function isUrinaryName(n) {
  return (
    n.includes('kidney') ||
    n.includes('renal pelvis') ||
    n.includes('ureter') ||
    n.includes('urinary bladder') ||
    n.includes('urethra')
  );
}

function getOwnMeshWorldBox(mesh, out = new THREE.Box3()) {
  out.makeEmpty();
  if (!mesh?.geometry) return out;
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  if (mesh.geometry.boundingBox && !mesh.geometry.boundingBox.isEmpty()) {
    mesh.updateWorldMatrix(true, false);
    out.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  }
  return out;
}

function attachAlignedLayer(key, gltfScene) {
  const cfg = SYSTEM_CONFIG[key];

  // Temporarily reset skeletonRig + ALL joints (rotation, position AND scale!) to exact neutral frame
  // so every organ/brain/muscle/vessel/nerve/ligament aligns with 0.0mm error regardless of Female/Male scale!
  const savedRots = {};
  const savedScales = {};
  Object.keys(joints).forEach((k) => {
    savedRots[k] = joints[k].rotation.clone();
    savedScales[k] = joints[k].scale.clone();
    joints[k].rotation.set(0, 0, 0);
    joints[k].scale.set(1, 1, 1);
  });
  const savedRigScale = skeletonRig.scale.clone();
  const savedRigPos = skeletonRig.position.clone();
  const savedRigRotY = skeletonRig.rotation.y;
  const savedPelvisMeshScale = pelvisMeshGroup ? pelvisMeshGroup.scale.clone() : null;
  const savedThoraxMeshScale = thoraxMeshGroup ? thoraxMeshGroup.scale.clone() : null;
  if (pelvisMeshGroup) pelvisMeshGroup.scale.set(1, 1, 1);
  if (thoraxMeshGroup) thoraxMeshGroup.scale.set(1, 1, 1);
  skeletonRig.scale.set(1, 1, 1);
  skeletonRig.position.set(0, 0, 0);
  skeletonRig.rotation.y = 0;
  skeletonRig.updateMatrixWorld(true);

  gltfScene.scale.setScalar(normTransform.scale);
  gltfScene.position.copy(normTransform.pos);
  gltfScene.rotation.y = normTransform.rotY;
  scene.add(gltfScene);
  gltfScene.updateMatrixWorld(true);

  const collectedMeshes = [];
  const tempHeartMeshes = [];
  const tempLeftLung = [];
  const tempRightLung = [];
  const tempBladder = [];
  const tempStomach = [];
  let urethraBox = null;
  const ureterBoxes = [];
  const tmpOwnBox = new THREE.Box3();

  gltfScene.traverse((obj) => {
    if (!obj.isMesh) return;
    const rawName = findZaName(obj);
    const n = rawName.toLowerCase();
    const isHeart = key === 'cardiovascular' && isHeartName(n);
    const isLeftLung = key === 'visceral' && n.includes('left lung') && n.includes('lobe');
    const isRightLung = key === 'visceral' && n.includes('right lung') && n.includes('lobe');
    const isUrinary = key === 'visceral' && isUrinaryName(n);
    const isBladder = key === 'visceral' && n.includes('urinary bladder');
    const isStomach = key === 'visceral' && n.includes('stomach');
    const isUrethra = key === 'visceral' && n.includes('urethra');
    const isUreter = key === 'visceral' && n.includes('ureter');
    const isMaleReproductive = isMaleReproductiveName(rawName);
    obj.userData.za_name = rawName;
    obj.userData.isMaleReproductive = isMaleReproductive;
    obj.userData.isUrethra = isUrethra;

    // Rich, beautiful distinct anatomical colors per organ/system
    let col = cfg.color;
    let rough = key === 'muscular' ? 0.62 : 0.42;
    let emissive = '#000000';
    let emissiveInt = 0;
    if (isHeart) {
      col = n.includes('coronary') ? '#ff9ec2' : '#ff2e7a';
      emissive = '#ff1f70';
      emissiveInt = 0.25;
      rough = 0.28;
    } else if (isLeftLung || isRightLung) {
      col = '#ffb3c9';
      rough = 0.45;
    } else if (isUrinary) {
      if (n.includes('kidney')) col = '#c85a82';
      else if (n.includes('bladder')) col = '#facc15';
      else col = '#fde047';
      emissive = n.includes('bladder') || isUreter || isUrethra ? '#f59e0b' : '#000000';
      emissiveInt = n.includes('bladder') || isUreter || isUrethra ? 0.2 : 0;
      rough = 0.32;
    } else if (key === 'visceral') {
      if (n.includes('liver')) col = '#c95c7c';
      else if (n.includes('stomach')) col = '#f497b6';
      else if (n.includes('intestin') || n.includes('colon')) col = '#f5a9bc';
      else if (n.includes('spleen')) col = '#a8559e';
    } else if (key === 'cardiovascular') {
      col = n.includes('vein') || n.includes('vena') ? '#a78bfa' : '#ec2e72';
    } else if (key === 'lymphatic') {
      if (n.includes('spleen')) {
        col = '#a855f7';
        emissive = '#7e22ce';
        emissiveInt = 0.12;
        rough = 0.36;
      } else if (n.includes('thymus') || n.includes('tonsil')) {
        col = '#f472b6';
        emissive = '#db2777';
        emissiveInt = 0.1;
        rough = 0.38;
      } else {
        col = '#34d399';
        emissive = '#059669';
        emissiveInt = 0.14;
        rough = 0.34;
      }
    }

    obj.material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(col),
      emissive: new THREE.Color(emissive),
      emissiveIntensity: emissiveInt,
      roughness: rough,
      metalness: 0.02,
      clearcoat: isHeart || isUrinary ? 0.55 : key === 'visceral' ? 0.3 : 0.12,
      transparent: isHeart || isUrinary ? false : cfg.transparent,
      opacity: isHeart || isUrinary ? 1.0 : cfg.opacity,
      depthWrite: isHeart || isUrinary ? true : !cfg.transparent || cfg.opacity > 0.78,
    });
    obj.castShadow = isHeart || !cfg.transparent;
    obj.receiveShadow = true;
    collectedMeshes.push({ mesh: obj, rawName, isHeart, isLeftLung, isRightLung, isUrinary, isBladder, isStomach });
    if (isHeart) tempHeartMeshes.push(obj);
    if (isLeftLung) tempLeftLung.push(obj);
    if (isRightLung) tempRightLung.push(obj);
    if (isBladder) tempBladder.push(obj);
    if (isStomach) tempStomach.push(obj);
    if (isUrethra) {
      getOwnMeshWorldBox(obj, tmpOwnBox);
      if (!tmpOwnBox.isEmpty()) urethraBox = (urethraBox || new THREE.Box3()).union(tmpOwnBox);
    }
    if (isUreter) {
      getOwnMeshWorldBox(obj, tmpOwnBox);
      if (!tmpOwnBox.isEmpty()) ureterBoxes.push(tmpOwnBox.clone());
    }
  });

  // Build centered heartPivot inside thoracicPivot for true beating animation!
  if (tempHeartMeshes.length > 0 && !heartPivot) {
    const hBox = new THREE.Box3();
    const tmp = new THREE.Box3();
    tempHeartMeshes.forEach((m) => {
      getOwnMeshWorldBox(m, tmp);
      if (!tmp.isEmpty()) hBox.union(tmp);
    });
    const hCenter = hBox.getCenter(new THREE.Vector3());
    heartPivot = new THREE.Group();
    heartPivot.name = 'heartPivot';
    heartPivot.position.copy(hCenter);
    joints.thoracic.add(heartPivot);
    joints.thoracic.updateWorldMatrix(true, false);
    joints.thoracic.worldToLocal(heartPivot.position);
    heartPivot.add(heartLight);
    heartLight.position.set(0, 0, 0.05);
  }

  // Build left/right lung pivots for realistic breathing expand/contract!
  const makeLungPivot = (meshes, name) => {
    if (!meshes.length) return;
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    meshes.forEach((m) => {
      getOwnMeshWorldBox(m, tmp);
      if (!tmp.isEmpty()) box.union(tmp);
    });
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.copy(box.getCenter(new THREE.Vector3()));
    joints.thoracic.add(pivot);
    joints.thoracic.updateWorldMatrix(true, false);
    joints.thoracic.worldToLocal(pivot.position);
    meshes.forEach((m) => pivot.attach(m));
    lungPivots.push(pivot);
  };
  if (tempLeftLung.length) makeLungPivot(tempLeftLung, 'leftLungPivot');
  if (tempRightLung.length) makeLungPivot(tempRightLung, 'rightLungPivot');

  // Build centered stomachPivot inside lumbarPivot for Food Journey pulse!
  if (tempStomach.length && !stomachPivot) {
    const sBox = new THREE.Box3();
    const tmp = new THREE.Box3();
    tempStomach.forEach((m) => {
      getOwnMeshWorldBox(m, tmp);
      if (!tmp.isEmpty()) sBox.union(tmp);
    });
    if (!sBox.isEmpty()) {
      stomachPivot = new THREE.Group();
      stomachPivot.name = 'stomachPivot';
      stomachPivot.position.copy(sBox.getCenter(new THREE.Vector3()));
      joints.lumbar.add(stomachPivot);
      joints.lumbar.updateWorldMatrix(true, false);
      joints.lumbar.worldToLocal(stomachPivot.position);
      tempStomach.forEach((m) => stomachPivot.attach(m));
    }
  }

  // Build bladderPivot + animated educational pipi stream!
  if (tempBladder.length && !bladderPivot) {
    const bBox = new THREE.Box3();
    const tmp = new THREE.Box3();
    tempBladder.forEach((m) => {
      getOwnMeshWorldBox(m, tmp);
      if (!tmp.isEmpty()) bBox.union(tmp);
    });
    bladderPivot = new THREE.Group();
    bladderPivot.name = 'bladderPivot';
    bladderPivot.position.copy(bBox.getCenter(new THREE.Vector3()));
    joints.pelvis.add(bladderPivot);
    joints.pelvis.updateWorldMatrix(true, false);
    joints.pelvis.worldToLocal(bladderPivot.position);
    tempBladder.forEach((m) => bladderPivot.attach(m));

    // Educational animated golden-yellow droplet stream from urethra (male) or cleanly below bladder (female)
    pipiStreamGroup = new THREE.Group();
    const bCenter = bBox.getCenter(new THREE.Vector3());
    const femaleWorld = new THREE.Vector3(bCenter.x, bBox.min.y - 0.032, bCenter.z + 0.008);
    const maleWorld = urethraBox
      ? new THREE.Vector3(urethraBox.getCenter(new THREE.Vector3()).x, urethraBox.min.y, urethraBox.getCenter(new THREE.Vector3()).z)
      : femaleWorld.clone();

    joints.pelvis.add(pipiStreamGroup);
    joints.pelvis.updateWorldMatrix(true, false);
    pipiStartMale = joints.pelvis.worldToLocal(maleWorld.clone());
    pipiStartFemale = joints.pelvis.worldToLocal(femaleWorld.clone());
    pipiStreamGroup.position.copy(bodySex === 'female' ? pipiStartFemale : pipiStartMale);

    const dropGeo = new THREE.SphereGeometry(0.011, 12, 12);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 0.45,
      roughness: 0.12,
      clearcoat: 1,
      transparent: true,
      opacity: 0.92,
    });
    for (let i = 0; i < 16; i++) {
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.userData.phase = i / 16;
      pipiStreamGroup.add(d);
      pipiDrops.push(d);
    }

    // Also add tiny droplets flowing DOWN each ureter from kidney -> bladder!
    const ureterDropGeo = new THREE.SphereGeometry(0.0085, 10, 10);
    ureterBoxes.slice(0, 2).forEach((ub) => {
      const topW = new THREE.Vector3(ub.getCenter(new THREE.Vector3()).x, ub.max.y, ub.getCenter(new THREE.Vector3()).z);
      const botW = new THREE.Vector3(ub.getCenter(new THREE.Vector3()).x, ub.min.y, ub.getCenter(new THREE.Vector3()).z);
      for (let i = 0; i < 4; i++) {
        const d = new THREE.Mesh(ureterDropGeo, dropMat);
        const startLocal = topW.clone();
        const endLocal = botW.clone();
        joints.lumbar.worldToLocal(startLocal);
        joints.lumbar.worldToLocal(endLocal);
        d.userData = { start: startLocal, end: endLocal, phase: i / 4 };
        joints.lumbar.add(d);
        ureterDrops.push(d);
      }
    });
  }

  // Skin cross-joint layers (cardiovascular, nervous, muscular, lymphatic) or re-parent rigid organs!
  const useSkinning = SKINNED_LAYERS.has(key) && !!skinCtx;
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();
  collectedMeshes.forEach(({ mesh, rawName, isHeart, isLeftLung, isRightLung, isUrinary, isBladder, isStomach }) => {
    if (isHeart && heartPivot) {
      heartPivot.attach(mesh);
      mesh.visible = (showHeart || systemState.cardiovascular) && !isHiddenForSex(mesh);
      heartMeshes.push(mesh);
      return;
    }
    if (isBladder) {
      mesh.visible = (systemState.visceral || systemState.urinary) && !isHiddenForSex(mesh);
      urinaryMeshes.push(mesh);
      return;
    }
    if (isLeftLung || isRightLung) {
      mesh.visible = systemState.visceral && !isHiddenForSex(mesh);
      systemMeshes[key].push(mesh);
      return;
    }
    if (isStomach && stomachPivot) {
      mesh.visible = systemState[key] && !isHiddenForSex(mesh);
      systemMeshes[key].push(mesh);
      return;
    }
    if (useSkinning) {
      const skinned = convertMeshToSkinned(mesh, skinCtx);
      skinned.visible = systemState[key] && !isHiddenForSex(skinned);
      skeletonRig.add(skinned);
      systemMeshes[key].push(skinned);
      return;
    }
    getOwnMeshWorldBox(mesh, tmpBox);
    if (tmpBox.isEmpty()) tmpBox.setFromObject(mesh);
    tmpBox.getCenter(tmpCenter);
    const targetPivot = classifyExtraPivot(rawName, tmpCenter) || joints.thoracic;
    targetPivot.attach(mesh);
    if (isUrinary) {
      mesh.visible = (systemState.visceral || systemState.urinary) && !isHiddenForSex(mesh);
      urinaryMeshes.push(mesh);
    } else {
      mesh.visible = systemState[key] && !isHiddenForSex(mesh);
      systemMeshes[key].push(mesh);
    }
  });

  // Remove empty glTF container
  scene.remove(gltfScene);

  // Restore live joint rotations, scales & skeleton transform!
  Object.keys(joints).forEach((k) => {
    if (savedRots[k]) joints[k].rotation.copy(savedRots[k]);
    if (savedScales[k]) joints[k].scale.copy(savedScales[k]);
  });
  if (pelvisMeshGroup && savedPelvisMeshScale) pelvisMeshGroup.scale.copy(savedPelvisMeshScale);
  if (thoraxMeshGroup && savedThoraxMeshScale) thoraxMeshGroup.scale.copy(savedThoraxMeshScale);
  skeletonRig.scale.copy(savedRigScale);
  skeletonRig.position.copy(savedRigPos);
  skeletonRig.rotation.y = savedRigRotY;
  skeletonRig.updateMatrixWorld(true);

  systemLoaded[key] = true;
  if (key === 'visceral') {
    foodJourney.onVisceralLoaded(systemMeshes.visceral, stomachPivot);
  }
}

function updateLayerVisibility(key) {
  if (key === 'cardiovascular') {
    heartMeshes.forEach((m) => (m.visible = (showHeart || systemState.cardiovascular) && !isHiddenForSex(m)));
    heartLight.intensity = showHeart || systemState.cardiovascular ? 0.85 : 0;
  }
  if (key === 'visceral' || key === 'urinary') {
    const showUrinary = systemState.visceral || systemState.urinary;
    urinaryMeshes.forEach((m) => (m.visible = showUrinary && !isHiddenForSex(m)));
    if (pipiStreamGroup) {
      pipiStreamGroup.visible = systemState.urinary;
      const targetStart = bodySex === 'female' ? pipiStartFemale : pipiStartMale;
      if (targetStart) pipiStreamGroup.position.copy(targetStart);
    }
    ureterDrops.forEach((d) => (d.visible = systemState.urinary));
    if (!systemState.urinary && bladderPivot) {
      bladderPivot.scale.set(1, 1, 1);
    }
  }
  if (key !== 'urinary') {
    (systemMeshes[key] || []).forEach((m) => (m.visible = systemState[key] && !isHiddenForSex(m)));
  }
  lungPivots.forEach((p) => (p.visible = systemState.visceral));
}

function ensureSystemLoaded(key) {
  const realKey = SYSTEM_CONFIG[key]?.virtual ? 'visceral' : key;
  if (systemLoaded[realKey] || systemLoading[realKey]) {
    if (systemLoaded[realKey]) updateLayerVisibility(key);
    return;
  }
  const cfg = SYSTEM_CONFIG[realKey];
  if (!cfg) return;
  systemLoading[realKey] = true;
  buildLayersTab();
  gltfLoader.load(
    cfg.file,
    (gltf) => {
      attachAlignedLayer(realKey, gltf.scene);
      updateLayerVisibility(realKey);
      updateLayerVisibility('urinary');
      systemLoading[realKey] = false;
      buildLayersTab();
    },
    undefined,
    (err) => {
      console.error('Failed loading layer', realKey, err);
      systemLoading[realKey] = false;
      systemState[key] = false;
      saveSettings();
      buildLayersTab();
    }
  );
}

function toggleExtraSystem(key) {
  systemState[key] = !systemState[key];
  saveSettings();
  const realKey = SYSTEM_CONFIG[key]?.virtual ? 'visceral' : key;
  if (systemLoaded[realKey]) {
    updateLayerVisibility(key);
    buildLayersTab();
    return;
  }
  if (systemState[key]) ensureSystemLoaded(key);
  else buildLayersTab();
}

// ---- Feature Controllers ----
const foodJourney = createFoodJourneyController({
  scene,
  joints,
  getVisceralMeshes: () => systemMeshes.visceral,
  getStomachPivot: () => stomachPivot,
});

const brainSignals = createBrainSignalsController({
  scene,
  joints,
});

const bloodFlow = createBloodFlowController({
  scene,
  joints,
  getHeartPivot: () => heartPivot,
});

const jointView = createJointViewController({
  scene,
  camera,
  controls,
  joints,
  jointMeta: JOINT_META,
  targetJointValues,
  jointValues,
  setCamGoal: (pos, target) => {
    camGoalPos = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos.clone();
    camGoalTarget = Array.isArray(target) ? new THREE.Vector3(...target) : target.clone();
  },
  getUI: tUI,
  getLang: () => currentLang,
});

const quiz = createQuizController({
  uniqueBoneEntries,
  isBoneVisible,
  selectBone: (entry, focus) => selectBone(entry, focus),
  highlightBone: (entry, kind) => {
    if (!entry) return;
    const grp = rawToEntries.get(entry.info.raw) || [entry];
    const hex = kind === 'correct' ? '#f59e0b' : '#fb7185';
    grp.forEach((e) => {
      e.material.emissive.set(hex);
      e.material.emissiveIntensity = 0.65;
    });
    setTimeout(() => {
      grp.forEach((e) => {
        if (selectedEntry === e) {
          setEntryVisual(e, 'selected');
        } else {
          e.material.emissive.set('#000000');
          e.material.emissiveIntensity = 0;
        }
      });
    }, 900);
  },
  getLang: () => currentLang,
  getUI: tUI,
  localizedBoneName,
  localizedBoneFact,
  loadScore: () => loadSettings(),
  saveScore: ({ quizScore: qs, quizBestStreak: qbs }) => {
    quizScore = qs;
    quizBestStreak = qbs;
    saveSettings();
  },
  onSpeak: (text, lang) => speakText(text, lang),
});

const tour = createTourController({
  uniqueBoneEntries,
  getLang: () => currentLang,
  getUI: tUI,
  localizedBoneName,
  setCamGoal: (pos, target) => {
    camGoalPos = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos.clone();
    camGoalTarget = Array.isArray(target) ? new THREE.Vector3(...target) : target.clone();
  },
  selectBone: (entry, focus) => selectBone(entry, focus),
  clearSelection: () => selectBone(null),
  ensureHeartVisible: () => {
    showHeart = true;
    document.getElementById('btn-heart')?.classList.add('active');
    if (!systemLoaded.cardiovascular) {
      ensureSystemLoaded('cardiovascular');
    } else {
      updateLayerVisibility('cardiovascular');
    }
    saveSettings();
  },
  getXray: () => xrayBones,
  setXray: (val) => {
    xrayBones = !!val;
    document.getElementById('btn-xray')?.classList.toggle('active', xrayBones);
    applyFinishAndPalette();
    saveSettings();
  },
  onSpeak: (text, lang) => speakText(text, lang),
});

const pins = createPinsController({
  containerEl: document.getElementById('pins-layer'),
  uniqueBoneEntries,
  isBoneVisible,
  camera,
  getLang: () => currentLang,
  localizedBoneName,
  onPinClick: (entry) => {
    if (quiz.isActive()) {
      quiz.handleBoneTap(entry);
    } else {
      selectBone(entry, false);
    }
  },
});

function autoCollapseDrawerOnCompact() {
  if (window.innerWidth <= 768) {
    const drawer = document.getElementById('drawer');
    if (drawer && !drawer.classList.contains('collapsed')) {
      drawer.classList.add('collapsed');
      document.getElementById('btn-toggle-drawer')?.classList.remove('active');
    }
  }
}

function setDragPoseEnabled(next) {
  if (!dragPose) return;
  if (next) {
    if (quiz.isActive()) quiz.toggle(false);
    if (tour.isActive()) tour.stop();
    if (jointView.isActive()) jointView.exit();
    autoCollapseDrawerOnCompact();
  }
  dragPose.setEnabled(next);
  document.getElementById('btn-drag-pose')?.classList.toggle('active', dragPose.isEnabled());
}

function enterJointView(jKey) {
  if (!jKey || !JOINT_META[jKey]) return false;
  if (quiz.isActive()) quiz.toggle(false);
  if (tour.isActive()) tour.stop();
  if (dragPose?.isEnabled()) setDragPoseEnabled(false);
  autoCollapseDrawerOnCompact();
  activePose = null;
  updatePoseButtons();
  return jointView.enter(jKey);
}

// Load primary skeleton.glb
gltfLoader.load(
  './skeletal.glb',
  (gltf) => {
    loadingFill.style.width = '88%';
    loadingText.textContent = tUI().loadingBuild;

    const root = gltf.scene;
    scene.add(root);

    const pal = PALETTES[currentPalette];
    let idx = 0;

    root.traverse((obj) => {
      if (!obj.isMesh) return;
      const rawName = findZaName(obj) || `Bone_${idx}`;
      const info = classifyBone(rawName);
      const colHex = pal.colorFor(info, idx);
      const baseColor = new THREE.Color(colHex);

      const isTooth = info.region === 'teeth';
      const isCart = info.region === 'cartilage';
      const mat = new THREE.MeshPhysicalMaterial({
        color: baseColor.clone(),
        roughness: isTooth ? 0.2 : isCart ? 0.56 : 0.52,
        metalness: 0.02,
        clearcoat: isTooth ? 0.72 : isCart ? 0.12 : 0.18,
        clearcoatRoughness: isTooth ? 0.18 : 0.45,
        bumpMap: boneBumpTex,
        bumpScale: isTooth ? 0.0005 : 0.0028,
        transparent: isCart,
        opacity: isCart ? 0.9 : 1.0,
      });

      obj.material = mat;
      obj.castShadow = true;
      obj.receiveShadow = true;

      const entry = {
        mesh: obj,
        info,
        baseColor,
        material: mat,
        origLocalPos: obj.position.clone(),
        explodeDir: new THREE.Vector3(),
        idx,
      };
      boneEntries.push(entry);
      meshToEntry.set(obj, entry);
      if (!rawToEntries.has(rawName)) {
        rawToEntries.set(rawName, []);
        uniqueBoneEntries.push(entry);
      }
      rawToEntries.get(rawName).push(entry);
      idx++;
    });

    buildAnatomicalRig(root);
    skinCtx = buildSkinningSkeleton(skeletonRig, joints);
    digitRig = buildDigitRig(boneEntries, rawToEntries, joints);
    dragPose = createDragPoseController({
      renderer,
      camera,
      controls,
      joints,
      jointMeta: JOINT_META,
      targetJointValues,
      jointValues,
      getBoneEntryFromObject: (obj) => meshToEntry.get(obj) || null,
      onLimbGrab: (limbKey) => {
        activePose = null;
        updatePoseButtons();
        if (brainSignals.isEnabled()) {
          brainSignals.triggerPulse(limbKey);
        }
      },
      onAnglesChanged: () => {
        syncSlidersFromLiveAngles();
      },
    });

    applyBoneVisibility(); // hides nose & larynx cartilage by default!
    applyFinishAndPalette();
    applySexProportions();
    applyAllTranslations();
    if (saved.drawerCollapsed) {
      document.getElementById('drawer').classList.add('collapsed');
      document.getElementById('btn-toggle-drawer').classList.remove('active');
    }
    document.getElementById('speed-slider').value = motionSpeed;
    document.getElementById('speed-readout').textContent = `${motionSpeed.toFixed(1)}×`;
    document.getElementById('bpm-slider').value = heartBpm;
    document.getElementById('bpm-readout').textContent = `${heartBpm} BPM`;
    document.getElementById('btn-xray').classList.toggle('active', xrayBones);
    document.getElementById('btn-heart').classList.toggle('active', showHeart);
    document.getElementById('btn-toggle-joints').classList.toggle('active', showJoints);
    document.getElementById('btn-explode').classList.toggle('active', isExploded);
    jointSpheres.forEach((s) => (s.visible = showJoints));

    // Preload real beating heart (via cardiovascular.glb) if enabled, plus any saved layers!
    if (showHeart || systemState.cardiovascular) ensureSystemLoaded('cardiovascular');
    Object.keys(SYSTEM_CONFIG).forEach((k) => {
      if (k !== 'cardiovascular' && systemState[k]) ensureSystemLoaded(k);
    });

    if (liveSystemsState.foodJourney) toggleLiveSystem('foodJourney', true);
    if (liveSystemsState.brainSignals) toggleLiveSystem('brainSignals', true);
    if (liveSystemsState.bloodFlow) toggleLiveSystem('bloodFlow', true);

    if (activePose) setPose(activePose, false, true);

    loadingFill.style.width = '100%';
    setTimeout(() => loadingOverlay.classList.add('hidden'), 200);
  },
  (xhr) => {
    if (xhr.total > 0) {
      loadingFill.style.width = `${Math.max(15, Math.min(82, Math.round((xhr.loaded / xhr.total) * 82)))}%`;
    }
  },
  (err) => {
    console.error('Failed to load skeletal.glb:', err);
    loadingText.textContent = tUI().loadingError || 'Could not load skeletal.glb.';
  }
);

// ---- Selection & Hover Raycasting ----
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tooltip = document.getElementById('hover-tooltip');
const tipCommon = tooltip.querySelector('.tip-common');
const tipLatin = tooltip.querySelector('.tip-latin');
let pointerDownPos = { x: 0, y: 0 };

function updatePointer(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

function getIntersectedBone(e) {
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(visibleRaycastMeshes, false);
  return hits.length > 0 ? meshToEntry.get(hits[0].object) || null : null;
}

function setEntryVisual(entry, mode) {
  if (!entry) return;
  const grp = rawToEntries.get(entry.info.raw) || [entry];
  grp.forEach((e) => {
    if (mode === 'selected') {
      e.material.emissive.set('#e52e8a');
      e.material.emissiveIntensity = 0.42;
    } else if (mode === 'hover') {
      e.material.emissive.set('#ff85c2');
      e.material.emissiveIntensity = 0.24;
    } else {
      e.material.emissive.set('#000000');
      e.material.emissiveIntensity = 0;
    }
  });
}

function selectBone(entry, focusCamera = false) {
  if (selectedEntry && selectedEntry !== entry) setEntryVisual(selectedEntry, 'normal');
  selectedEntry = entry;
  const card = document.getElementById('bone-card');
  if (!entry) {
    card.classList.add('hidden');
    highlightJointCard(null);
    return;
  }

  const u = tUI();
  setEntryVisual(entry, 'selected');
  document.getElementById('bone-region').textContent = u.regions[entry.info.region] || entry.info.regionLabel;
  document.getElementById('bone-common').textContent = localizedBoneName(entry.info, currentLang);
  document.getElementById('bone-scientific').textContent = `${u.exactName} ${entry.info.displayName}`;
  document.getElementById('bone-fact').textContent = localizedBoneFact(entry.info, currentLang);

  const inlineContainer = document.getElementById('inline-joint-controls');
  inlineContainer.innerHTML = '';
  inlineSliderEntries = [];
  const jKey = entry.info.joint;
  if (jKey && JOINT_META[jKey]) {
    const meta = JOINT_META[jKey];
    const jm = u.jointsMeta[jKey];
    const jLabel = jm ? jm[0] : meta.label;
    const jType = jm ? jm[1] : meta.type;
    const axLabels = jm ? jm[2] : meta.axes.map((a) => a.label);

    const header = document.createElement('div');
    header.className = 'inline-joint-title';
    header.innerHTML = `<span>${meta.emoji} ${u.moveLabel} ${jLabel}</span><div style="display:flex;align-items:center;gap:6px;"><span class="joint-type-tag">${jType}</span><button type="button" class="how-bends-btn joint-inspect-btn" data-joint="${jKey}">🔎 ${u.jointView.howItBends}</button></div>`;
    header.querySelector('.joint-inspect-btn')?.addEventListener('click', () => enterJointView(jKey));
    inlineContainer.appendChild(header);

    meta.axes.forEach((ax, i) => {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const val = Math.round(targetJointValues[jKey][ax.key] || 0);
      row.innerHTML = `
        <div class="slider-meta"><span>${axLabels[i] || ax.label}</span><span class="val-readout">${val}°</span></div>
        <input type="range" min="${ax.min}" max="${ax.max}" step="1" value="${val}" />
      `;
      const input = row.querySelector('input');
      const readout = row.querySelector('.val-readout');
      inlineSliderEntries.push({ input, readout, jKey, ax: ax.key });
      input.addEventListener('input', () => {
        activePose = null;
        updatePoseButtons();
        if (jointView.isActive()) jointView.exit();
        const deg = parseFloat(input.value);
        targetJointValues[jKey][ax.key] = deg;
        readout.textContent = `${Math.round(deg)}°`;
        const mainSlider = jointSliders[`${jKey}.${ax.key}`];
        if (mainSlider) {
          mainSlider.value = deg;
          mainSlider.parentElement.querySelector('.val-readout').textContent = `${Math.round(deg)}°`;
        }
      });
      input.addEventListener('change', () => saveSettings());
      inlineContainer.appendChild(row);
    });
    highlightJointCard(jKey);
  } else {
    inlineContainer.innerHTML = `<div style="font-size:12px;color:var(--text-soft);font-weight:700;">${u.anchorNote}</div>`;
    highlightJointCard(null);
  }

  card.classList.remove('hidden');
  if (window.innerWidth <= 720) {
    const drawer = document.getElementById('drawer');
    if (drawer && !drawer.classList.contains('collapsed')) {
      drawer.classList.add('collapsed');
      document.getElementById('btn-toggle-drawer')?.classList.remove('active');
    }
  }

  if (focusCamera) {
    entry.mesh.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(entry.mesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(0.45, Math.min(1.6, size.length() * 3.8));
    camGoalTarget = center.clone();
    camGoalPos = center.clone().add(new THREE.Vector3(dist * 0.35, dist * 0.18, dist));
  }

  document.querySelectorAll('.bone-list-item').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.raw === entry.info.raw);
  });
}

renderer.domElement.addEventListener(
  'pointerdown',
  (e) => {
    if (dragPose && dragPose.handlePointerDown(e)) {
      tooltip.classList.remove('visible');
      camGoalPos = null;
      camGoalTarget = null;
      return;
    }
    pointerDownPos = { x: e.clientX, y: e.clientY };
    camGoalPos = null;
    camGoalTarget = null;
  },
  { capture: true }
);

renderer.domElement.addEventListener('pointermove', (e) => {
  if (dragPose && dragPose.handlePointerMove(e)) {
    tooltip.classList.remove('visible');
    renderer.domElement.style.cursor = 'grabbing';
    return;
  }
  if (e.pointerType === 'touch') {
    tooltip.classList.remove('visible');
    return;
  }
  if (e.buttons > 0) {
    tooltip.classList.remove('visible');
    return;
  }
  const hit = getIntersectedBone(e);
  if (hit !== hoveredEntry) {
    if (hoveredEntry && hoveredEntry !== selectedEntry) setEntryVisual(hoveredEntry, 'normal');
    hoveredEntry = hit;
    if (hoveredEntry && hoveredEntry !== selectedEntry) setEntryVisual(hoveredEntry, 'hover');
  }
  if (hit) {
    renderer.domElement.style.cursor = 'pointer';
    tipCommon.textContent = localizedBoneName(hit.info, currentLang);
    tipLatin.textContent = hit.info.displayName;
    tooltip.classList.add('visible');
    const tw = tooltip.offsetWidth || 160;
    const th = tooltip.offsetHeight || 44;
    const margin = 10;
    const clampedX = Math.max(margin, Math.min(window.innerWidth - tw - margin, e.clientX - tw * 0.5));
    const showBelow = e.clientY < 72;
    const desiredY = showBelow ? e.clientY + 18 : e.clientY - th - 14;
    const clampedY = Math.max(margin, Math.min(window.innerHeight - th - margin, desiredY));
    tooltip.style.left = `${clampedX}px`;
    tooltip.style.top = `${clampedY}px`;
  } else {
    renderer.domElement.style.cursor = 'grab';
    tooltip.classList.remove('visible');
  }
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (dragPose && dragPose.handlePointerUp(e)) {
    saveSettings();
    return;
  }
  const tapThresh = e.pointerType === 'touch' ? 10 : 6;
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > tapThresh) return;

  if (showJoints && !quiz.isActive() && !dragPose?.isDragging() && !dragPose?.isEnabled()) {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const visibleSpheres = jointSpheres.filter((s) => s.visible);
    if (visibleSpheres.length > 0) {
      const jHits = raycaster.intersectObjects(visibleSpheres, false);
      if (jHits.length > 0) {
        const jKey = jHits[0].object.userData?.jointKey;
        if (jKey && enterJointView(jKey)) return;
      }
    }
  }

  const tappedEntry = getIntersectedBone(e);
  if (quiz.isActive()) {
    if (tappedEntry) quiz.handleBoneTap(tappedEntry);
    return;
  }
  selectBone(tappedEntry, false);
});

renderer.domElement.addEventListener('pointercancel', (e) => {
  if (dragPose) dragPose.handlePointerUp(e);
});

// ---- UI Builders ----
function buildPoseButtons() {
  const u = tUI();
  const grid = document.getElementById('pose-grid');
  grid.innerHTML = '';
  Object.entries(POSES).forEach(([key, pose]) => {
    const btn = document.createElement('button');
    btn.className = 'pose-btn' + (activePose === key ? ' active' : '');
    btn.dataset.pose = key;
    btn.innerHTML = `<span>${pose.emoji}</span> ${u.poses[key] || pose.label}`;
    btn.addEventListener('click', () => setPose(key));
    grid.appendChild(btn);
  });
}

function updatePoseButtons() {
  document.querySelectorAll('.pose-btn[data-pose]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pose === activePose);
  });
}

function setPose(poseKey, shouldSave = true, preservePause = false) {
  if (jointView.isActive()) jointView.exit();
  activePose = poseKey;
  if (!preservePause) {
    isPaused = false;
    updatePauseBtn();
  }
  updatePoseButtons();
  if (poseKey === 'neutral') {
    Object.keys(targetJointValues).forEach((k) => (targetJointValues[k] = { x: 0, y: 0, z: 0 }));
    syncSlidersFromTargets();
  }
  if (brainSignals.isEnabled() && poseKey && poseKey !== 'neutral' && poseKey !== 'breathe') {
    if (poseKey === 'wave' || poseKey === 'cheese') {
      brainSignals.triggerPulse('handR');
    } else {
      brainSignals.triggerPulse('footL');
      brainSignals.triggerPulse('handR');
    }
  }
  if (shouldSave) saveSettings();
}

function syncSlidersFromTargets() {
  Object.entries(jointSliders).forEach(([id, input]) => {
    const [jKey, ax] = id.split('.');
    const v = Math.round(targetJointValues[jKey][ax] || 0);
    input.value = v;
    const readout = input.parentElement?.querySelector('.val-readout');
    if (readout) readout.textContent = `${v}°`;
  });
  inlineSliderEntries.forEach(({ input, readout, jKey, ax }) => {
    if (!input) return;
    const v = Math.round(targetJointValues[jKey]?.[ax] ?? 0);
    input.value = String(v);
    if (readout) readout.textContent = `${v}°`;
  });
}

function syncSlidersFromLiveAngles() {
  const syncList = (entries) => {
    for (let i = 0; i < entries.length; i++) {
      const { input, readout, jKey, ax } = entries[i];
      if (!input || document.activeElement === input) continue;
      const v = Math.round(jointValues[jKey]?.[ax] ?? 0);
      const sVal = String(v);
      if (input.value !== sVal) input.value = sVal;
      if (readout) {
        const text = `${v}°`;
        if (readout.textContent !== text) readout.textContent = text;
      }
    }
  };
  syncList(jointSliderEntries);
  syncList(inlineSliderEntries);
}

function buildDigitsControls() {
  const u = tUI();
  const titleEl = document.getElementById('digits-title');
  if (titleEl) titleEl.textContent = `🖐️ ${u.digits.title}`;

  const sideBar = document.getElementById('digits-side-bar');
  if (sideBar) {
    sideBar.innerHTML = '';
    [
      { key: 'both', label: u.digits.sideBoth },
      { key: 'L', label: u.digits.sideLeft },
      { key: 'R', label: u.digits.sideRight },
    ].forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-seg-btn' + (digitState.handSide === s.key ? ' active' : '');
      btn.dataset.digitSide = s.key;
      btn.textContent = s.label;
      btn.addEventListener('click', () => {
        digitState.handSide = s.key;
        buildDigitsControls();
      });
      sideBar.appendChild(btn);
    });
  }

  const presetsEl = document.getElementById('digits-presets');
  if (presetsEl) {
    presetsEl.innerHTML = '';
    DIGIT_META.presets.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isWaveActive = preset.key === 'fingerWave' && digitState.fingerWaveActive;
      btn.className = 'digit-preset-btn' + (isWaveActive ? ' active' : '');
      btn.dataset.digitPreset = preset.key;
      btn.dataset.preset = preset.key;
      btn.innerHTML = `<span>${preset.emoji}</span> ${u.digits.presets[preset.key] || preset.label}`;
      btn.addEventListener('click', () => {
        const side = digitState.handSide;
        if (preset.key === 'fist') {
          digitState.fingerWaveActive = false;
          const fistVals = [65, 85, 88, 88, 85];
          if (side === 'both' || side === 'L') digitState.fingersL = [...fistVals];
          if (side === 'both' || side === 'R') digitState.fingersR = [...fistVals];
        } else if (preset.key === 'fingerWave') {
          digitState.fingerWaveActive = !digitState.fingerWaveActive;
        } else if (preset.key === 'pointToes') {
          digitState.fingerWaveActive = false;
          if (jointView.isActive()) jointView.exit();
          activePose = null;
          updatePoseButtons();
          if (side === 'both' || side === 'L') {
            targetJointValues.ankleL.x = 38;
            digitState.toesL = [52, 52, 52, 52, 52];
          }
          if (side === 'both' || side === 'R') {
            targetJointValues.ankleR.x = 38;
            digitState.toesR = [52, 52, 52, 52, 52];
          }
          syncSlidersFromTargets();
        } else if (preset.key === 'relaxDigits') {
          digitState.fingerWaveActive = false;
          if (side === 'both' || side === 'L') {
            digitState.fingersL = [0, 0, 0, 0, 0];
            digitState.toesL = [0, 0, 0, 0, 0];
          }
          if (side === 'both' || side === 'R') {
            digitState.fingersR = [0, 0, 0, 0, 0];
            digitState.toesR = [0, 0, 0, 0, 0];
          }
        }
        buildDigitsControls();
      });
      presetsEl.appendChild(btn);
    });
  }

  const slidersEl = document.getElementById('digits-sliders');
  if (slidersEl) {
    slidersEl.innerHTML = '';
    const refFingers = digitState.handSide === 'R' ? digitState.fingersR : digitState.fingersL;
    const refToes = digitState.handSide === 'R' ? digitState.toesR : digitState.toesL;

    const fLabel = document.createElement('div');
    fLabel.className = 'digit-group-label';
    fLabel.textContent = u.digits.fingersLabel;
    slidersEl.appendChild(fLabel);

    DIGIT_META.hands.forEach((item, idx) => {
      const val = Math.round(refFingers[idx] || 0);
      const row = document.createElement('div');
      row.className = 'slider-row';
      row.innerHTML = `
        <div class="slider-meta"><span>${item.emoji} ${localizedDigitName('hands', idx, currentLang)}</span><span class="val-readout">${val}°</span></div>
        <input type="range" min="${item.min}" max="${item.max}" step="1" value="${val}" data-digit-kind="finger" data-digit="${item.digit}" data-digit-key="${item.key}" />
      `;
      const input = row.querySelector('input');
      const readout = row.querySelector('.val-readout');
      input.addEventListener('input', () => {
        if (digitState.fingerWaveActive) {
          digitState.fingerWaveActive = false;
          document.querySelector('[data-digit-preset="fingerWave"]')?.classList.remove('active');
        }
        const deg = parseFloat(input.value);
        if (digitState.handSide === 'both' || digitState.handSide === 'L') digitState.fingersL[idx] = deg;
        if (digitState.handSide === 'both' || digitState.handSide === 'R') digitState.fingersR[idx] = deg;
        readout.textContent = `${Math.round(deg)}°`;
      });
      slidersEl.appendChild(row);
    });

    const tLabel = document.createElement('div');
    tLabel.className = 'digit-group-label';
    tLabel.textContent = u.digits.toesLabel;
    slidersEl.appendChild(tLabel);

    DIGIT_META.feet.forEach((item, idx) => {
      const val = Math.round(refToes[idx] || 0);
      const row = document.createElement('div');
      row.className = 'slider-row';
      row.innerHTML = `
        <div class="slider-meta"><span>${item.emoji} ${localizedDigitName('feet', idx, currentLang)}</span><span class="val-readout">${val}°</span></div>
        <input type="range" min="${item.min}" max="${item.max}" step="1" value="${val}" data-digit-kind="toe" data-digit="${item.digit}" data-digit-key="${item.key}" />
      `;
      const input = row.querySelector('input');
      const readout = row.querySelector('.val-readout');
      input.addEventListener('input', () => {
        const deg = parseFloat(input.value);
        if (digitState.handSide === 'both' || digitState.handSide === 'L') digitState.toesL[idx] = deg;
        if (digitState.handSide === 'both' || digitState.handSide === 'R') digitState.toesR[idx] = deg;
        readout.textContent = `${Math.round(deg)}°`;
      });
      slidersEl.appendChild(row);
    });
  }
}

function highlightJointCard(jKey) {
  document.querySelectorAll('.joint-card').forEach((el) => {
    el.classList.toggle('highlighted', el.dataset.joint === jKey);
  });
}

function buildJointSliders() {
  const u = tUI();
  const list = document.getElementById('joints-list');
  list.innerHTML = '';
  jointSliderEntries = [];
  Object.entries(JOINT_META).forEach(([jKey, meta]) => {
    const jm = u.jointsMeta[jKey];
    const jLabel = jm ? jm[0] : meta.label;
    const jType = jm ? jm[1] : meta.type;
    const axLabels = jm ? jm[2] : meta.axes.map((a) => a.label);

    const card = document.createElement('div');
    card.className = 'joint-card';
    card.dataset.joint = jKey;
    card.innerHTML = `
      <div class="joint-header">
        <span>${meta.emoji} ${jLabel}</span>
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="joint-type-tag">${jType}</span>
          <button type="button" class="how-bends-btn joint-inspect-btn" data-joint="${jKey}">🔎 ${u.jointView.howItBends}</button>
        </div>
      </div>
    `;
    card.querySelector('.joint-inspect-btn')?.addEventListener('click', () => enterJointView(jKey));
    meta.axes.forEach((ax, i) => {
      const val = Math.round(targetJointValues[jKey][ax.key] || 0);
      const row = document.createElement('div');
      row.className = 'slider-row';
      row.innerHTML = `
        <div class="slider-meta"><span>${axLabels[i] || ax.label}</span><span class="val-readout">${val}°</span></div>
        <input type="range" min="${ax.min}" max="${ax.max}" step="1" value="${val}" />
      `;
      const input = row.querySelector('input');
      const readout = row.querySelector('.val-readout');
      jointSliders[`${jKey}.${ax.key}`] = input;
      jointSliderEntries.push({ input, readout, jKey, ax: ax.key });
      input.addEventListener('input', () => {
        activePose = null;
        updatePoseButtons();
        if (jointView.isActive()) jointView.exit();
        const deg = parseFloat(input.value);
        targetJointValues[jKey][ax.key] = deg;
        readout.textContent = `${Math.round(deg)}°`;
      });
      input.addEventListener('change', () => saveSettings());
      card.appendChild(row);
    });
    list.appendChild(card);
  });
}

const LIVE_SYSTEMS_META = [
  { key: 'foodJourney', emoji: '🍎', reqLayer: 'visceral' },
  { key: 'brainSignals', emoji: '⚡', reqLayer: 'nervous' },
  { key: 'bloodFlow', emoji: '🩸', reqLayer: 'cardiovascular' },
];

function toggleLiveSystem(key, forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !liveSystemsState[key];
  liveSystemsState[key] = next;

  if (key === 'foodJourney') {
    foodJourney.setEnabled(next);
    if (next && !systemState.visceral) {
      systemState.visceral = true;
      ensureSystemLoaded('visceral');
    } else if (next && systemLoaded.visceral) {
      updateLayerVisibility('visceral');
    }
  } else if (key === 'brainSignals') {
    brainSignals.setEnabled(next);
    if (next && !systemState.nervous) {
      systemState.nervous = true;
      ensureSystemLoaded('nervous');
    } else if (next && systemLoaded.nervous) {
      updateLayerVisibility('nervous');
    }
  } else if (key === 'bloodFlow') {
    bloodFlow.setEnabled(next);
    if (next) {
      showHeart = true;
      document.getElementById('btn-heart')?.classList.add('active');
      if (!systemState.cardiovascular) {
        systemState.cardiovascular = true;
        ensureSystemLoaded('cardiovascular');
      } else if (systemLoaded.cardiovascular) {
        updateLayerVisibility('cardiovascular');
      }
    }
  }

  saveSettings();
  buildLayersTab();
}

function buildLayersTab() {
  const u = tUI();

  // Extra body systems
  const sysList = document.getElementById('systems-list');
  sysList.innerHTML = '';
  Object.entries(SYSTEM_CONFIG).forEach(([key, cfg]) => {
    const realKey = cfg.virtual ? 'visceral' : key;
    const [label, desc] = u.systems[key];
    const on = systemState[key];
    const row = document.createElement('div');
    row.className = 'toggle-row' + (on ? ' on' : '');
    row.dataset.system = key;
    row.innerHTML = `
      <div class="toggle-info">
        <span class="toggle-title">${cfg.emoji} ${label}${systemLoading[realKey] ? `<span class="layer-status">${u.loadingLayer}</span>` : ''}</span>
        <span class="toggle-desc">${desc}</span>
      </div>
      <div class="toggle-switch"></div>
    `;
    row.addEventListener('click', () => toggleExtraSystem(key));
    sysList.appendChild(row);
  });

  // Live body animations
  const liveList = document.getElementById('live-systems-list');
  if (liveList) {
    liveList.innerHTML = '';
    LIVE_SYSTEMS_META.forEach((meta) => {
      const pair = u.liveSystems?.[meta.key] || [meta.key, ''];
      const on = !!liveSystemsState[meta.key];
      const row = document.createElement('div');
      row.className = 'toggle-row' + (on ? ' on' : '');
      row.id = `toggle-${meta.key}`;
      row.dataset.live = meta.key;
      row.dataset.liveSystem = meta.key;
      row.innerHTML = `
        <div class="toggle-info">
          <span class="toggle-title">${meta.emoji} ${pair[0]}</span>
          <span class="toggle-desc">${pair[1]}</span>
        </div>
        <div class="toggle-switch"></div>
      `;
      row.addEventListener('click', () => toggleLiveSystem(meta.key));
      liveList.appendChild(row);
    });
  }

  // Specific skeleton parts (nose, larynx, rib cartilage, teeth, ear)
  const partsList = document.getElementById('parts-list');
  partsList.innerHTML = '';
  PART_TOGGLES.forEach((p) => {
    const [label, desc] = u.parts[p.key];
    const on = partVisibility[p.key];
    const row = document.createElement('div');
    row.className = 'toggle-row' + (on ? ' on' : '');
    row.innerHTML = `
      <div class="toggle-info">
        <span class="toggle-title">${p.emoji} ${label}</span>
        <span class="toggle-desc">${desc}</span>
      </div>
      <div class="toggle-switch"></div>
    `;
    row.addEventListener('click', () => {
      partVisibility[p.key] = !partVisibility[p.key];
      applyBoneVisibility();
      buildLayersTab();
      saveSettings();
    });
    partsList.appendChild(row);
  });

  // Region chips
  const regList = document.getElementById('regions-list');
  regList.innerHTML = '';
  Object.keys(REGION_LABELS).forEach((rk) => {
    if (rk === 'cartilage') return;
    const chip = document.createElement('button');
    chip.className = 'region-chip' + (regionVisibility[rk] ? ' on' : '');
    chip.textContent = u.regions[rk];
    chip.addEventListener('click', () => {
      regionVisibility[rk] = !regionVisibility[rk];
      applyBoneVisibility();
      buildLayersTab();
      saveSettings();
    });
    regList.appendChild(chip);
  });
}

function buildPaletteButtons() {
  const u = tUI();
  const grid = document.getElementById('palette-grid');
  grid.innerHTML = '';
  Object.entries(PALETTES).forEach(([key, pal]) => {
    const btn = document.createElement('button');
    btn.className = 'palette-btn' + (currentPalette === key ? ' active' : '');
    btn.dataset.palette = key;
    btn.innerHTML = `
      <div class="swatch-row">
        ${pal.swatches.map((c) => `<span class="swatch" style="background:${c}"></span>`).join('')}
      </div>
      <span>${u.palettes[key] || pal.label}</span>
    `;
    btn.addEventListener('click', () => {
      currentPalette = key;
      applyFinishAndPalette();
      saveSettings();
    });
    grid.appendChild(btn);
  });
}

function renderBoneList(query) {
  const list = document.getElementById('bone-list');
  const q = query.trim().toLowerCase();
  const matches = uniqueBoneEntries
    .filter((e) => {
      if (!q) return true;
      const loc = localizedBoneName(e.info, currentLang).toLowerCase();
      return (
        loc.includes(q) ||
        e.info.commonName.toLowerCase().includes(q) ||
        e.info.displayName.toLowerCase().includes(q)
      );
    })
    .slice(0, 140);

  list.innerHTML = '';
  matches.forEach((e) => {
    const btn = document.createElement('button');
    btn.className = 'bone-list-item' + (selectedEntry === e ? ' selected' : '');
    btn.dataset.raw = e.info.raw;
    btn.style.opacity = isBoneVisible(e) ? '1' : '0.45';
    btn.innerHTML = `
      <div>
        <span class="bone-item-name">${localizedBoneName(e.info, currentLang)}</span>
        <span class="bone-item-latin">${e.info.displayName}</span>
      </div>
      <span class="bone-dot" style="background:#${e.baseColor.getHexString()}"></span>
    `;
    btn.addEventListener('click', () => selectBone(e, true));
    list.appendChild(btn);
  });
}

function updatePauseBtn() {
  const u = tUI();
  const btn = document.getElementById('btn-pause');
  btn.innerHTML = isPaused ? `<span>▶️</span> ${u.play}` : `<span>⏸️</span> ${u.pause}`;
  btn.classList.toggle('active', isPaused);
}

function applySexProportions() {
  if (!skeletonRig) return;
  const isFemale = bodySex === 'female';
  // Consistent 1.72m standing height across sexes while preserving pelvic & thoracic dimorphism!
  skeletonRig.scale.set(1, 1, 1);
  if (pelvisMeshGroup) {
    pelvisMeshGroup.scale.set(isFemale ? 1.10 : 0.93, 1.0, isFemale ? 1.06 : 0.97);
  }
  if (thoraxMeshGroup) {
    thoraxMeshGroup.scale.set(isFemale ? 0.92 : 1.07, 1.0, isFemale ? 0.95 : 1.04);
  }
  if (joints.head) {
    joints.head.scale.set(1, 1, 1);
  }
  // Re-apply male reproductive visibility & urinary stream placement for current sex
  Object.keys(systemLoaded).forEach((k) => {
    if (systemLoaded[k]) updateLayerVisibility(k);
  });
  updateLayerVisibility('urinary');
  document.querySelectorAll('.sex-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.sex === bodySex);
  });
}

function syncTopBarHeight() {
  const bar = document.getElementById('top-bar');
  if (bar) {
    const h = Math.ceil(bar.getBoundingClientRect().height) + 8;
    document.documentElement.style.setProperty('--top-h', `${h}px`);
  }
}

syncTopBarHeight();
window.addEventListener('DOMContentLoaded', syncTopBarHeight);
const topBarEl = document.getElementById('top-bar');
if (topBarEl && typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(syncTopBarHeight).observe(topBarEl);
}

function setFormattedTip(id, text) {
  const el = document.getElementById(id);
  if (!el || !text) return;
  const idx = text.indexOf(':');
  if (idx > 0) {
    const label = text.slice(0, idx + 1);
    const rest = text.slice(idx + 1).trim();
    el.innerHTML = '';
    const strong = document.createElement('strong');
    strong.textContent = label;
    el.appendChild(strong);
    el.appendChild(document.createTextNode(` ${rest}`));
  } else {
    el.textContent = text;
  }
}

function applyAllTranslations() {
  const u = tUI();
  document.documentElement.lang = currentLang;
  const lt = document.getElementById('loading-title');
  if (lt) lt.textContent = u.title;
  const ls = document.getElementById('loading-text');
  if (ls && !loadingOverlay.classList.contains('hidden')) ls.textContent = u.loading;
  document.getElementById('ui-title').textContent = u.title;
  document.title = `${u.title} ✨`;
  document.getElementById('bone-count-sub').textContent = u.subtitle.replace('{n}', uniqueBoneEntries.length);
  document.getElementById('btn-quiz').innerHTML = `<span>🎯</span> ${u.quiz}`;
  document.getElementById('btn-tour').innerHTML = `<span>🗺️</span> ${u.tour}`;
  document.getElementById('btn-drag-pose').innerHTML = `<span>✋</span> ${u.dragPose}`;
  document.getElementById('btn-pins').innerHTML = `<span>🏷️</span> ${u.pins}`;
  document.getElementById('btn-snapshot').innerHTML = `<span>📸</span> ${u.snapshot}`;
  document.getElementById('btn-heart').innerHTML = `<span>💓</span> ${u.heart}`;
  document.getElementById('btn-xray').innerHTML = `<span>🔍</span> ${u.xray}`;
  document.getElementById('bpm-label').textContent = u.bpmLabel;
  document.getElementById('btn-toggle-joints').innerHTML = `<span>💫</span> ${u.joints}`;
  document.getElementById('btn-explode').innerHTML = `<span>✨</span> ${u.spread}`;
  document.getElementById('btn-toggle-drawer').innerHTML = `<span>🎀</span> ${u.controls}`;
  document.getElementById('btn-speak-bone').innerHTML = `🔊 ${u.speakBtn}`;
  document.getElementById('btn-hide-bone').innerHTML = `🙈 ${u.hide}`;
  updatePauseBtn();

  document.querySelector('[data-tab="move"]').textContent = u.tabMove;
  document.querySelector('[data-tab="layers"]').textContent = u.tabLayers;
  document.querySelector('[data-tab="bones"]').textContent = u.tabBones;
  document.querySelector('[data-tab="colors"]').textContent = u.tabStyle;

  document.querySelector('#tab-move .section-label').textContent = u.motionsTitle;
  document.querySelector('.speed-row .slider-meta span').textContent = u.motionSpeed;
  document.querySelectorAll('#tab-move .section-label')[1].textContent = u.moveJointsTitle;

  const liveTitleEl = document.getElementById('live-systems-title');
  if (liveTitleEl) liveTitleEl.textContent = u.liveSystems.title;
  const layerLabels = document.querySelectorAll('#tab-layers .section-label');
  if (layerLabels[0]) layerLabels[0].textContent = u.systemsTitle;
  if (layerLabels[1]) layerLabels[1].textContent = u.partsTitle;
  if (layerLabels[2]) layerLabels[2].textContent = u.regionsTitle;
  document.getElementById('btn-show-all').textContent = `✨ ${u.showAll}`;
  document.getElementById('bone-search').placeholder = u.searchPlaceholder;

  const styleLabels = document.querySelectorAll('#tab-colors .section-label');
  if (styleLabels[0]) styleLabels[0].textContent = u.colorTheme;
  if (styleLabels[1]) styleLabels[1].textContent = u.surfaceFinish;
  if (styleLabels[2]) styleLabels[2].textContent = u.exploreTips;
  const finBtns = document.querySelectorAll('#finish-grid .palette-btn');
  if (finBtns[0]) finBtns[0].textContent = `🦴 ${u.finishOrganic}`;
  if (finBtns[1]) finBtns[1].textContent = `✨ ${u.finishPorcelain}`;
  setFormattedTip('tip-drag', u.tipDrag);
  setFormattedTip('tip-zoom', u.tipZoom);
  setFormattedTip('tip-pan', u.tipPan);
  setFormattedTip('tip-click', u.tipClick);

  document.querySelector('.helper-hint').textContent = u.helperHint;
  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.textContent = u.cam[btn.dataset.cam] || btn.textContent;
  });

  document.querySelectorAll('.sex-btn').forEach((btn) => {
    btn.textContent = btn.dataset.sex === 'female' ? `♀ ${u.female}` : `♂ ${u.male}`;
    btn.classList.toggle('active', btn.dataset.sex === bodySex);
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === currentLang);
  });

  buildPoseButtons();
  buildDigitsControls();
  buildJointSliders();
  buildLayersTab();
  buildPaletteButtons();
  renderBoneList(document.getElementById('bone-search').value);
  if (selectedEntry) selectBone(selectedEntry, false);
  quiz.refreshTranslations();
  tour.refreshTranslations();
  jointView.refreshTranslations();
  pins.refreshTranslations();
  requestAnimationFrame(syncTopBarHeight);
}

// ---- Wire Controls ----
document.querySelectorAll('.sex-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    bodySex = btn.dataset.sex;
    applySexProportions();
    saveSettings();
  });
});

document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentLang = btn.dataset.lang;
    applyAllTranslations();
    saveSettings();
  });
});

document.getElementById('btn-heart').addEventListener('click', (e) => {
  showHeart = !showHeart;
  e.currentTarget.classList.toggle('active', showHeart);
  if (showHeart && !systemLoaded.cardiovascular) {
    ensureSystemLoaded('cardiovascular');
  } else {
    updateLayerVisibility('cardiovascular');
  }
  saveSettings();
});

document.getElementById('btn-xray').addEventListener('click', (e) => {
  xrayBones = !xrayBones;
  e.currentTarget.classList.toggle('active', xrayBones);
  applyFinishAndPalette();
  saveSettings();
});

document.getElementById('bpm-slider').addEventListener('input', (e) => {
  heartBpm = parseInt(e.target.value, 10);
  document.getElementById('bpm-readout').textContent = `${heartBpm} BPM`;
  saveSettings();
});

document.getElementById('btn-pause').addEventListener('click', () => {
  isPaused = !isPaused;
  updatePauseBtn();
  saveSettings();
});

document.getElementById('speed-slider').addEventListener('input', (e) => {
  motionSpeed = parseFloat(e.target.value);
  document.getElementById('speed-readout').textContent = `${motionSpeed.toFixed(1)}×`;
  saveSettings();
});

document.getElementById('btn-hide-bone').addEventListener('click', () => {
  if (!selectedEntry) return;
  hiddenBones.add(selectedEntry.info.raw);
  applyBoneVisibility();
  renderBoneList(document.getElementById('bone-search').value);
  saveSettings();
});

document.getElementById('btn-show-all').addEventListener('click', () => {
  hiddenBones.clear();
  PART_TOGGLES.forEach((p) => (partVisibility[p.key] = true));
  Object.keys(regionVisibility).forEach((k) => (regionVisibility[k] = true));
  applyBoneVisibility();
  buildLayersTab();
  renderBoneList(document.getElementById('bone-search').value);
  saveSettings();
});

document.querySelectorAll('#finish-grid .palette-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentFinish = btn.dataset.finish;
    applyFinishAndPalette();
    saveSettings();
  });
});

document.getElementById('bone-search').addEventListener('input', (e) => renderBoneList(e.target.value));
document.getElementById('btn-close-card').addEventListener('click', () => selectBone(null));

document.getElementById('btn-toggle-drawer').addEventListener('click', (e) => {
  const drawer = document.getElementById('drawer');
  drawer.classList.toggle('collapsed');
  e.currentTarget.classList.toggle('active', !drawer.classList.contains('collapsed'));
  saveSettings();
});

document.getElementById('btn-toggle-joints').addEventListener('click', (e) => {
  showJoints = !showJoints;
  jointSpheres.forEach((s) => (s.visible = showJoints));
  e.currentTarget.classList.toggle('active', showJoints);
  saveSettings();
});

document.getElementById('btn-quiz').addEventListener('click', () => {
  const next = !quiz.isActive();
  if (next) {
    if (tour.isActive()) tour.stop();
    if (jointView.isActive()) jointView.exit();
    if (dragPose?.isEnabled()) setDragPoseEnabled(false);
    selectBone(null);
    autoCollapseDrawerOnCompact();
  }
  quiz.toggle(next);
});

document.getElementById('btn-tour').addEventListener('click', () => {
  if (tour.isActive()) {
    tour.stop();
  } else {
    if (quiz.isActive()) quiz.toggle(false);
    if (jointView.isActive()) jointView.exit();
    if (dragPose?.isEnabled()) setDragPoseEnabled(false);
    autoCollapseDrawerOnCompact();
    tour.start();
  }
});

document.getElementById('btn-drag-pose').addEventListener('click', () => {
  setDragPoseEnabled(!(dragPose && dragPose.isEnabled()));
});

document.getElementById('btn-pins').addEventListener('click', () => {
  const next = !pins.isEnabled();
  if (next) autoCollapseDrawerOnCompact();
  pins.setEnabled(next);
});

document.getElementById('btn-snapshot').addEventListener('click', async () => {
  const u = tUI();
  const poseLabel = activePose ? (u.poses[activePose] || POSES[activePose]?.label || activePose) : '';
  await capturePosterPng({
    renderer,
    scene,
    camera,
    palette: PALETTES[currentPalette],
    title: u.title,
    poseName: poseLabel,
  });
});

document.getElementById('btn-speak-bone').addEventListener('click', (e) => {
  if (!selectedEntry) return;
  const btn = e.currentTarget;
  const text = `${localizedBoneName(selectedEntry.info, currentLang)}. ${localizedBoneFact(selectedEntry.info, currentLang)}`;
  const res = speakText(text, currentLang);
  if (res.spoke) {
    btn.classList.add('speaking');
    setTimeout(() => btn.classList.remove('speaking'), 1200);
  } else if (!res.supported) {
    btn.title = tUI().speakUnsupported || 'Voice not available here';
  }
});

// Ensure data-action attributes on Quiz / Tour HUD buttons
document.getElementById('btn-quiz-skip')?.setAttribute('data-action', 'skip');
document.getElementById('btn-tour-prev')?.setAttribute('data-action', 'prev');
document.getElementById('btn-tour-next')?.setAttribute('data-action', 'next');
document.getElementById('btn-tour-close')?.setAttribute('data-action', 'close');

document.getElementById('btn-explode').addEventListener('click', (e) => {
  isExploded = !isExploded;
  e.currentTarget.classList.toggle('active', isExploded);
  saveSettings();
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
  });
});

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cam-btn').forEach((b) => b.classList.toggle('active', b === btn));
    const p = CAMERA_PRESETS[btn.dataset.cam];
    if (p) {
      camGoalPos = new THREE.Vector3(...p.pos);
      camGoalTarget = new THREE.Vector3(...p.target);
    }
  });
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  syncTopBarHeight();
});

// ---- Realistic Biomechanical Animations (3-segment Spine + Pelvis + Contrapposto!) ----
let rootXOffset = 0;
let rootYOffset = 0;
let rootZOffset = 0;
let rootRotY = 0;

function smoothstep01(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function easeInOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

const DANCE_BPM = 124;
const DANCE_BEATS_PER_SEC = DANCE_BPM / 60; // ~2.0667
const DANCE_PHRASE_BEATS = 4;
const DANCE_PHRASE_COUNT = 5;
const DANCE_TOTAL_BEATS = DANCE_PHRASE_BEATS * DANCE_PHRASE_COUNT; // 20 beats
const DANCE_CROSSFADE = 0.45;
const DANCE_JOINTS = [
  'pelvis', 'lumbar', 'thoracic', 'neck', 'head', 'jaw',
  'shoulderL', 'elbowL', 'wristL',
  'shoulderR', 'elbowR', 'wristR',
  'hipL', 'kneeL', 'ankleL',
  'hipR', 'kneeR', 'ankleR',
];

function evalDancePhrase(phraseIdx, localBeat) {
  const p = {};
  DANCE_JOINTS.forEach((k) => { p[k] = { x: 0, y: 0, z: 0 }; });
  let rx = 0;
  let ry = 0;
  let rz = 0;
  let rotY = 0;

  const beatSin = Math.sin(localBeat * Math.PI);
  const beatBounce = Math.abs(beatSin);
  const halfSin = Math.sin(localBeat * Math.PI * 0.5);

  if (phraseIdx === 0) {
    // Phrase 0: Disco Point & Hip Pop (2 beats right sky-high, 2 beats left sky-high)
    const sideSwitch = smoothstep01((localBeat - 1.7) / 0.6);
    const dir = 1 - 2 * sideSwitch; // +1 = R pointing up, -1 = L pointing up
    const doubleBounce = Math.abs(Math.sin(localBeat * Math.PI));

    rx = -0.09 * dir;
    ry = doubleBounce * 0.036 - 0.028;
    rz = Math.sin(localBeat * Math.PI * 0.5) * 0.025;

    p.pelvis = { x: 5 + doubleBounce * 4, y: 16 * dir, z: -12 * dir };
    p.lumbar = { x: -2, y: -10 * dir, z: 9 * dir };
    p.thoracic = { x: -4 + doubleBounce * 3, y: -14 * dir, z: 7 * dir };
    p.neck = { x: -3, y: 10 * dir, z: -6 * dir };
    p.head = { x: -5 + doubleBounce * 6, y: 14 * dir, z: -9 * dir };
    p.jaw = { x: 9 + doubleBounce * 7, y: 0, z: 0 };

    // Blend between R-point/L-hip and L-point/R-hip
    const rUp = 1 - sideSwitch;
    const lUp = sideSwitch;
    p.shoulderR = {
      x: -35 * rUp + -10 * lUp + beatSin * 6,
      y: 12 * rUp + -25 * lUp,
      z: -138 * rUp + -42 * lUp,
    };
    p.elbowR = {
      x: -18 * rUp + -105 * lUp + doubleBounce * 6,
      y: 20 * rUp + 25 * lUp,
      z: 0,
    };
    p.wristR = {
      x: -12 * rUp + 10 * lUp + beatSin * 12,
      y: 0,
      z: 16 * rUp + -12 * lUp + Math.sin(localBeat * Math.PI * 2) * 14,
    };

    p.shoulderL = {
      x: -10 * rUp + -35 * lUp - beatSin * 6,
      y: 25 * rUp + -12 * lUp,
      z: 42 * rUp + 138 * lUp,
    };
    p.elbowL = {
      x: -105 * rUp + -18 * lUp + doubleBounce * 6,
      y: -25 * rUp + -20 * lUp,
      z: 0,
    };
    p.wristL = {
      x: 10 * rUp + -12 * lUp - beatSin * 12,
      y: 0,
      z: 12 * rUp + -16 * lUp - Math.sin(localBeat * Math.PI * 2) * 14,
    };

    p.hipL = { x: -12 - doubleBounce * 10, y: 6 * dir, z: 8 + Math.max(0, -dir) * 8 };
    p.kneeL = { x: 14 + doubleBounce * 22, y: 0, z: 0 };
    p.ankleL = { x: -8 - doubleBounce * 8, y: 0, z: 4 * dir };
    p.hipR = { x: -12 - doubleBounce * 10, y: 6 * dir, z: -8 - Math.max(0, dir) * 8 };
    p.kneeR = { x: 14 + doubleBounce * 22, y: 0, z: 0 };
    p.ankleR = { x: -8 - doubleBounce * 8, y: 0, z: 4 * dir };
  } else if (phraseIdx === 1) {
    // Phrase 1: Happy Charleston Side-Step & Kick (2 beats L kick, 2 beats R kick)
    const kickSide = localBeat < 2 ? 1 : -1; // +1 = L kicks, -1 = R kicks
    const kp = (localBeat % 2) / 2; // 0..1 within 2-beat kick
    const lift = Math.sin(kp * Math.PI); // 0 -> 1 -> 0
    const extend = smoothstep01((kp - 0.18) / 0.32) * (1 - smoothstep01((kp - 0.65) / 0.32));

    rx = Math.sin((localBeat / 4) * Math.PI * 2) * 0.12;
    ry = beatBounce * 0.032 - 0.025;
    rz = lift * 0.03;

    p.pelvis = { x: 4 - lift * 6, y: kickSide * lift * 18, z: -kickSide * lift * 8 };
    p.lumbar = { x: 2, y: -kickSide * lift * 12, z: kickSide * lift * 6 };
    p.thoracic = { x: -3, y: -kickSide * lift * 20, z: kickSide * lift * 6 };
    p.neck = { x: 2, y: kickSide * lift * 10, z: -kickSide * lift * 5 };
    p.head = { x: -4 + beatBounce * 7, y: kickSide * lift * 12, z: -kickSide * lift * 6 };
    p.jaw = { x: 12 + lift * 6, y: 0, z: 0 };

    const lKick = kickSide > 0 ? 1 : 0;
    const rKick = kickSide < 0 ? 1 : 0;

    // L leg (kick or bounce)
    p.hipL = {
      x: lKick ? -62 * lift : -16 * beatBounce,
      y: lKick ? 10 * lift : 0,
      z: lKick ? 14 * lift : 6,
    };
    p.kneeL = {
      x: lKick ? Math.max(12, 75 * lift - 57 * extend) : 14 + beatBounce * 20,
      y: 0,
      z: 0,
    };
    p.ankleL = {
      x: lKick ? 32 * lift : -8 * beatBounce,
      y: 0,
      z: 0,
    };

    // R leg (kick or bounce)
    p.hipR = {
      x: rKick ? -62 * lift : -16 * beatBounce,
      y: rKick ? -10 * lift : 0,
      z: rKick ? -14 * lift : -6,
    };
    p.kneeR = {
      x: rKick ? Math.max(12, 75 * lift - 57 * extend) : 14 + beatBounce * 20,
      y: 0,
      z: 0,
    };
    p.ankleR = {
      x: rKick ? 32 * lift : -8 * beatBounce,
      y: 0,
      z: 0,
    };

    // Opposite jazz arms
    p.shoulderL = {
      x: rKick ? -75 * lift : 16 * lift - 20,
      y: 12,
      z: 32 + lift * 28,
    };
    p.elbowL = { x: -65 + beatSin * 18, y: 18, z: 0 };
    p.wristL = { x: beatSin * 20, y: 0, z: Math.sin(localBeat * Math.PI * 2) * 18 };

    p.shoulderR = {
      x: lKick ? -75 * lift : 16 * lift - 20,
      y: -12,
      z: -32 - lift * 28,
    };
    p.elbowR = { x: -65 - beatSin * 18, y: -18, z: 0 };
    p.wristR = { x: -beatSin * 20, y: 0, z: -Math.sin(localBeat * Math.PI * 2) * 18 };
  } else if (phraseIdx === 2) {
    // Phrase 2: 360° Popstar Pirouette Spin!
    const prep = localBeat < 0.8 ? Math.sin((localBeat / 0.8) * Math.PI) : 0;
    const spinU = Math.max(0, Math.min(1, (localBeat - 0.8) / 2.4));
    const spinAmt = easeInOutCubic(spinU);
    const inSpin = localBeat >= 0.8 && localBeat <= 3.2 ? Math.sin(spinU * Math.PI) : 0;
    const land = localBeat > 3.2 ? Math.sin(((localBeat - 3.2) / 0.8) * Math.PI) : 0;

    rotY = spinAmt * Math.PI * 2;
    ry = -prep * 0.08 + inSpin * 0.04 - land * 0.055;
    rx = Math.sin(spinU * Math.PI) * 0.02;

    p.pelvis = { x: prep * 10 + land * 6, y: 0, z: -inSpin * 4 };
    p.lumbar = { x: prep * 6 - inSpin * 5, y: 0, z: inSpin * 3 };
    p.thoracic = { x: -inSpin * 7 + prep * 5, y: 0, z: 0 };
    p.neck = { x: inSpin * 4, y: inSpin * 10, z: land * 8 };
    p.head = { x: -inSpin * 6 + prep * 4, y: -inSpin * 8, z: land * 10 };
    p.jaw = { x: 10 + inSpin * 8, y: 0, z: 0 };

    // Ballerina crown arms overhead during spin, sweeping wide in prep & landing
    p.shoulderL = {
      x: -30 * inSpin - 14 * (prep + land),
      y: 15 * inSpin,
      z: 72 * (prep + land) + 140 * inSpin + (1 - Math.min(1, prep + inSpin + land)) * 42,
    };
    p.elbowL = { x: -55 * inSpin - 22 * (prep + land) - 18 * (1 - inSpin), y: 20 * inSpin, z: 0 };
    p.wristL = { x: 18 * inSpin, y: 0, z: -15 * inSpin + land * 20 };

    p.shoulderR = {
      x: -30 * inSpin - 14 * (prep + land),
      y: -15 * inSpin,
      z: -72 * (prep + land) - 140 * inSpin - (1 - Math.min(1, prep + inSpin + land)) * 42,
    };
    p.elbowR = { x: -55 * inSpin - 22 * (prep + land) - 18 * (1 - inSpin), y: -20 * inSpin, z: 0 };
    p.wristR = { x: 18 * inSpin, y: 0, z: 15 * inSpin - land * 20 };

    // Standing left leg slight toe rise; right leg ballerina passé!
    p.hipL = { x: -prep * 28 - land * 22, y: 0, z: 4 };
    p.kneeL = { x: prep * 45 + land * 36 + inSpin * 6, y: 0, z: 0 };
    p.ankleL = { x: -prep * 14 + inSpin * 26 - land * 10, y: 0, z: 0 };

    p.hipR = { x: -55 * inSpin - prep * 28 - land * 18, y: -28 * inSpin, z: -18 * inSpin - 4 };
    p.kneeR = { x: 105 * inSpin + prep * 45 + land * 28, y: 0, z: 0 };
    p.ankleR = { x: 38 * inSpin - prep * 12, y: 0, z: 0 };
  } else if (phraseIdx === 3) {
    // Phrase 3: Funky Arm-Wave & Shoulder Shimmy!
    const wPhase = localBeat * Math.PI;
    const shimmy = Math.sin(localBeat * Math.PI * 4);
    const dBounce = Math.abs(Math.sin(localBeat * Math.PI * 2));

    rx = Math.sin(wPhase * 0.5) * 0.08;
    ry = dBounce * 0.022 - 0.02;

    p.pelvis = { x: 4, y: -shimmy * 8, z: halfSin * 13 };
    p.lumbar = { x: 2, y: shimmy * 10, z: -halfSin * 9 };
    p.thoracic = { x: Math.sin(wPhase) * 6, y: shimmy * 16, z: Math.sin(wPhase - 0.6) * 8 };
    p.neck = { x: 2, y: -shimmy * 8, z: Math.sin(wPhase - 1.0) * 12 };
    p.head = { x: Math.sin(wPhase * 2) * 8, y: -shimmy * 6, z: Math.sin(wPhase - 1.3) * 12 };
    p.jaw = { x: 8 + dBounce * 6, y: 0, z: 0 };

    // Traveling sinusoidal wave L wrist -> L elbow -> L shoulder -> R shoulder -> R elbow -> R wrist
    p.wristL = { x: Math.sin(wPhase) * 32, y: 0, z: Math.cos(wPhase) * 24 };
    p.elbowL = { x: -58 + Math.sin(wPhase - 0.7) * 42, y: 18, z: 0 };
    p.shoulderL = { x: -26 + Math.sin(wPhase - 1.3) * 18, y: 8, z: 86 + Math.sin(wPhase - 1.3) * 28 };

    p.shoulderR = { x: -26 + Math.sin(wPhase - 2.3) * 18, y: -8, z: -86 - Math.sin(wPhase - 2.3) * 28 };
    p.elbowR = { x: -58 + Math.sin(wPhase - 2.9) * 42, y: -18, z: 0 };
    p.wristR = { x: Math.sin(wPhase - 3.5) * 32, y: 0, z: -Math.cos(wPhase - 3.5) * 24 };

    p.hipL = { x: -12 - dBounce * 12, y: 0, z: 8 + Math.max(0, halfSin) * 6 };
    p.kneeL = { x: 18 + dBounce * 22, y: 0, z: 0 };
    p.ankleL = { x: -8 - dBounce * 6, y: 0, z: 0 };
    p.hipR = { x: -12 - dBounce * 12, y: 0, z: -8 - Math.max(0, -halfSin) * 6 };
    p.kneeR = { x: 18 + dBounce * 22, y: 0, z: 0 };
    p.ankleR = { x: -8 - dBounce * 6, y: 0, z: 0 };
  } else {
    // Phrase 4: Star Jump & Jazz Hands Finale!
    let crouch = 0;
    let air = 0;
    let settle = 0;
    if (localBeat < 1.0) {
      crouch = Math.sin((localBeat / 1.0) * Math.PI);
    } else if (localBeat < 3.0) {
      air = Math.sin(((localBeat - 1.0) / 2.0) * Math.PI);
    } else {
      settle = Math.sin(((localBeat - 3.0) / 1.0) * Math.PI);
    }
    const flutter = Math.sin(localBeat * Math.PI * 6);

    ry = air * 0.19 - crouch * 0.11 - settle * 0.06;
    p.pelvis = { x: crouch * 14 + settle * 8, y: 0, z: settle * 6 };
    p.lumbar = { x: crouch * 10 - air * 8 + settle * 4, y: 0, z: -settle * 4 };
    p.thoracic = { x: crouch * 5 - air * 10, y: settle * 8, z: 0 };
    p.neck = { x: -air * 8, y: 0, z: settle * 6 };
    p.head = { x: -air * 10 + settle * 6, y: 0, z: settle * 8 };
    p.jaw = { x: 20 * air + 10 * settle + 4, y: 0, z: 0 };

    p.shoulderL = { x: -12 * air + 20 * crouch - 16 * settle, y: 8 * air, z: 24 + air * 108 + settle * 45 };
    p.elbowL = { x: -24 * crouch - 16 * air - 35 * settle, y: 20 * air, z: 0 };
    p.wristL = { x: flutter * 14 * (air + 0.3), y: 0, z: flutter * 28 * (air + 0.45) };

    p.shoulderR = { x: -12 * air + 20 * crouch - 16 * settle, y: -8 * air, z: -24 - air * 108 - settle * 45 };
    p.elbowR = { x: -24 * crouch - 16 * air - 35 * settle, y: -20 * air, z: 0 };
    p.wristR = { x: -flutter * 14 * (air + 0.3), y: 0, z: -flutter * 28 * (air + 0.45) };

    p.hipL = { x: -38 * crouch - 12 * air - 20 * settle, y: 0, z: 6 + air * 18 };
    p.kneeL = { x: 56 * crouch + 16 * air + 30 * settle, y: 0, z: 0 };
    p.ankleL = { x: -16 * crouch + 28 * air - 10 * settle, y: 0, z: 0 };

    p.hipR = { x: -38 * crouch - 12 * air - 20 * settle, y: 0, z: -6 - air * 18 };
    p.kneeR = { x: 56 * crouch + 16 * air + 30 * settle, y: 0, z: 0 };
    p.ankleR = { x: -16 * crouch + 28 * air - 10 * settle, y: 0, z: 0 };
  }

  return { joints: p, rx, ry, rz, rotY };
}

function computeDancePose(t) {
  const totalBeat = ((t * DANCE_BEATS_PER_SEC) % DANCE_TOTAL_BEATS + DANCE_TOTAL_BEATS) % DANCE_TOTAL_BEATS;
  const phraseIdx = Math.floor(totalBeat / DANCE_PHRASE_BEATS);
  const localBeat = totalBeat - phraseIdx * DANCE_PHRASE_BEATS;

  const cur = evalDancePhrase(phraseIdx, localBeat);
  let blended = cur;

  if (localBeat < DANCE_CROSSFADE) {
    const prevIdx = (phraseIdx + DANCE_PHRASE_COUNT - 1) % DANCE_PHRASE_COUNT;
    const prev = evalDancePhrase(prevIdx, DANCE_PHRASE_BEATS - DANCE_CROSSFADE + localBeat);
    // Avoid interpolating spin rotY backwards across Phrase 2 -> Phrase 3 boundary!
    const w = smoothstep01(localBeat / DANCE_CROSSFADE);
    const out = {};
    DANCE_JOINTS.forEach((k) => {
      out[k] = {
        x: prev.joints[k].x + (cur.joints[k].x - prev.joints[k].x) * w,
        y: prev.joints[k].y + (cur.joints[k].y - prev.joints[k].y) * w,
        z: prev.joints[k].z + (cur.joints[k].z - prev.joints[k].z) * w,
      };
    });
    const prevRot = prevIdx === 2 && phraseIdx === 3 ? 0 : prev.rotY;
    blended = {
      joints: out,
      rx: prev.rx + (cur.rx - prev.rx) * w,
      ry: prev.ry + (cur.ry - prev.ry) * w,
      rz: prev.rz + (cur.rz - prev.rz) * w,
      rotY: prevRot + (cur.rotY - prevRot) * w,
    };
  }

  DANCE_JOINTS.forEach((k) => {
    targetJointValues[k] = blended.joints[k];
  });
  rootXOffset = blended.rx;
  rootYOffset = blended.ry;
  rootZOffset = blended.rz;
  rootRotY = blended.rotY;
}

function updateAnimatedPose(t) {
  rootXOffset = 0;
  rootYOffset = 0;
  rootZOffset = 0;
  rootRotY = 0;
  // Keep thoraxMeshGroup scale synced to sex baseline + breathe pose even when activePose === null
  const updateThoraxScale = (isBreathing) => {
    if (!thoraxMeshGroup) return;
    const baseTx = bodySex === 'female' ? 0.92 : 1.07;
    const baseTz = bodySex === 'female' ? 0.95 : 1.04;
    if (isBreathing) {
      const b = Math.sin(t * 1.5);
      thoraxMeshGroup.scale.set(baseTx * (1 + b * 0.022), 1 + b * 0.006, baseTz * (1 + b * 0.022));
    } else {
      thoraxMeshGroup.scale.set(baseTx, 1.0, baseTz);
    }
  };
  if (!activePose) {
    updateThoraxScale(false);
    return;
  }

  const reset = () => {
    Object.keys(targetJointValues).forEach((k) => {
      targetJointValues[k].x = 0;
      targetJointValues[k].y = 0;
      targetJointValues[k].z = 0;
    });
  };
  reset();

  if (activePose === 'neutral') {
    // Soft relaxed living posture + gentle breathing
    const b = Math.sin(t * 1.4);
    targetJointValues.lumbar = { x: -1.5, y: 0, z: 0 };
    targetJointValues.thoracic = { x: -b * 2.2, y: 0, z: 0 };
    targetJointValues.neck = { x: b * 1.2, y: 0, z: 0 };
    targetJointValues.shoulderL = { x: 2, y: 0, z: 6 + b * 1.4 };
    targetJointValues.shoulderR = { x: 2, y: 0, z: -6 - b * 1.4 };
    targetJointValues.elbowL = { x: -10, y: 0, z: 0 };
    targetJointValues.elbowR = { x: -10, y: 0, z: 0 };
    targetJointValues.kneeL = { x: 2, y: 0, z: 0 };
    targetJointValues.kneeR = { x: 2, y: 0, z: 0 };
  } else if (activePose === 'wave') {
    const w = t * 4.4;
    const breath = Math.sin(t * 1.5);
    targetJointValues.pelvis = { x: 0, y: -4, z: -2.5 };
    targetJointValues.lumbar = { x: 0, y: 3, z: 2.5 };
    targetJointValues.thoracic = { x: -2 - breath * 1.5, y: 4, z: 3 };
    targetJointValues.neck = { x: -2, y: -4, z: -3 };
    targetJointValues.head = { x: 2 + breath * 1.5, y: -5, z: -5 };
    targetJointValues.jaw = { x: 5 + Math.abs(Math.sin(t * 1.8)) * 3, y: 0, z: 0 };
    // Natural right-arm wave!
    targetJointValues.shoulderR = { x: -32, y: 12, z: -108 };
    targetJointValues.elbowR = { x: -64 + Math.sin(w) * 14, y: 24, z: 0 };
    targetJointValues.wristR = { x: Math.sin(w) * 12, y: 0, z: Math.sin(w) * 26 };
    // Relaxed left arm
    targetJointValues.shoulderL = { x: 4, y: 0, z: 10 + breath * 1.5 };
    targetJointValues.elbowL = { x: -16, y: 0, z: 0 };
    targetJointValues.hipL = { x: -2, y: 0, z: 3 };
    targetJointValues.kneeL = { x: 4, y: 0, z: 0 };
  } else if (activePose === 'walk') {
    const w = t * 3.1;
    const s = Math.sin(w);
    const c = Math.cos(w);
    // Double-frequency vertical gait bob
    rootYOffset = Math.abs(c) * 0.032 - 0.016;
    // Pelvis tilts opposite to chest (true human contrapposto!)
    targetJointValues.pelvis = { x: 3, y: -s * 9, z: c * 3.5 };
    targetJointValues.lumbar = { x: 2, y: s * 5, z: -c * 2.5 };
    targetJointValues.thoracic = { x: 2, y: s * 10, z: -c * 1.5 };
    targetJointValues.neck = { x: -2, y: -s * 4, z: 0 };
    targetJointValues.head = { x: -1, y: -s * 4, z: 0 };
    // Left leg
    targetJointValues.hipL = { x: -s * 26, y: 0, z: 2 };
    targetJointValues.kneeL = { x: Math.max(0, Math.sin(w - 0.7)) * 46 + 4, y: 0, z: 0 };
    targetJointValues.ankleL = { x: -s * 14 + Math.max(0, -c) * 12, y: 0, z: 0 };
    // Right leg (opposite phase)
    targetJointValues.hipR = { x: s * 26, y: 0, z: -2 };
    targetJointValues.kneeR = { x: Math.max(0, Math.sin(w + Math.PI - 0.7)) * 46 + 4, y: 0, z: 0 };
    targetJointValues.ankleR = { x: s * 14 + Math.max(0, c) * 12, y: 0, z: 0 };
    // Opposite arm swing with relaxed bent elbows
    targetJointValues.shoulderL = { x: s * 24, y: 0, z: 8 };
    targetJointValues.elbowL = { x: -18 - Math.max(0, -s) * 24, y: 0, z: 0 };
    targetJointValues.shoulderR = { x: -s * 24, y: 0, z: -8 };
    targetJointValues.elbowR = { x: -18 - Math.max(0, s) * 24, y: 0, z: 0 };
  } else if (activePose === 'dance') {
    computeDancePose(t);
  } else if (activePose === 'squat') {
    const q = Math.sin(t * 2.0) * 0.5 + 0.5;
    rootYOffset = -q * 0.24;
    targetJointValues.pelvis = { x: q * 18, y: 0, z: 0 };
    targetJointValues.lumbar = { x: q * 12, y: 0, z: 0 };
    targetJointValues.thoracic = { x: q * 6, y: 0, z: 0 };
    targetJointValues.neck = { x: -q * 16, y: 0, z: 0 };
    targetJointValues.head = { x: -q * 12, y: 0, z: 0 };
    targetJointValues.hipL = { x: -q * 74, y: 6, z: q * 12 };
    targetJointValues.kneeL = { x: q * 92, y: 0, z: 0 };
    targetJointValues.ankleL = { x: -q * 20, y: 0, z: 0 };
    targetJointValues.hipR = { x: -q * 74, y: -6, z: -q * 12 };
    targetJointValues.kneeR = { x: q * 92, y: 0, z: 0 };
    targetJointValues.ankleR = { x: -q * 20, y: 0, z: 0 };
    // Counter-balance arms straight forward
    targetJointValues.shoulderL = { x: -q * 82, y: 0, z: 8 };
    targetJointValues.shoulderR = { x: -q * 82, y: 0, z: -8 };
    targetJointValues.elbowL = { x: -12, y: 0, z: 0 };
    targetJointValues.elbowR = { x: -12, y: 0, z: 0 };
  } else if (activePose === 'jump') {
    // 4-phase realistic jump cycle: crouch -> spring -> air -> land
    const phase = (t * 0.72) % 1;
    let crouch = 0;
    let air = 0;
    if (phase < 0.22) {
      crouch = Math.sin((phase / 0.22) * Math.PI);
    } else if (phase < 0.72) {
      air = Math.sin(((phase - 0.22) / 0.5) * Math.PI);
    } else {
      crouch = Math.sin(((phase - 0.72) / 0.28) * Math.PI) * 0.7;
    }
    rootYOffset = air * 0.22 - crouch * 0.14;
    targetJointValues.pelvis = { x: crouch * 14, y: 0, z: 0 };
    targetJointValues.lumbar = { x: crouch * 10 - air * 5, y: 0, z: 0 };
    targetJointValues.thoracic = { x: crouch * 6 - air * 6, y: 0, z: 0 };
    targetJointValues.head = { x: -air * 10, y: 0, z: 0 };
    targetJointValues.jaw = { x: air * 10, y: 0, z: 0 };
    targetJointValues.hipL = { x: -crouch * 45 - air * 14, y: 0, z: air * 20 };
    targetJointValues.kneeL = { x: crouch * 68 + air * 24, y: 0, z: 0 };
    targetJointValues.ankleL = { x: -crouch * 16 + air * 28, y: 0, z: 0 };
    targetJointValues.hipR = { x: -crouch * 45 - air * 14, y: 0, z: -air * 20 };
    targetJointValues.kneeR = { x: crouch * 68 + air * 24, y: 0, z: 0 };
    targetJointValues.ankleR = { x: -crouch * 16 + air * 28, y: 0, z: 0 };
    targetJointValues.shoulderL = { x: crouch * 30 - air * 14, y: 0, z: 12 + air * 115 };
    targetJointValues.shoulderR = { x: crouch * 30 - air * 14, y: 0, z: -12 - air * 115 };
    targetJointValues.elbowL = { x: -20 - crouch * 30, y: 0, z: 0 };
    targetJointValues.elbowR = { x: -20 - crouch * 30, y: 0, z: 0 };
  } else if (activePose === 'cheese') {
    const c = Math.sin(t * 2.2);
    targetJointValues.jaw = { x: 12 + c * 9, y: 0, z: 0 };
    targetJointValues.thoracic = { x: -2, y: 0, z: 3 };
    targetJointValues.neck = { x: -4, y: Math.sin(t * 1.1) * 10, z: 6 };
    targetJointValues.head = { x: -4 + c * 2, y: Math.sin(t * 1.1) * 8, z: 7 };
    targetJointValues.shoulderL = { x: -28, y: 0, z: 22 };
    targetJointValues.elbowL = { x: -96, y: 18, z: 0 };
    targetJointValues.shoulderR = { x: -28, y: 0, z: -22 };
    targetJointValues.elbowR = { x: -96, y: -18, z: 0 };
  } else if (activePose === 'breathe') {
    const b = Math.sin(t * 1.5);
    targetJointValues.lumbar = { x: -b * 2.5, y: 0, z: 0 };
    targetJointValues.thoracic = { x: -b * 6.5, y: 0, z: 0 };
    targetJointValues.neck = { x: b * 3.5, y: 0, z: 0 };
    targetJointValues.head = { x: b * 2, y: Math.sin(t * 0.6) * 5, z: 0 };
    targetJointValues.shoulderL = { x: -b * 3, y: 0, z: 8 + b * 4 };
    targetJointValues.shoulderR = { x: -b * 3, y: 0, z: -8 - b * 4 };
    targetJointValues.elbowL = { x: -12, y: 0, z: 0 };
    targetJointValues.elbowR = { x: -12, y: 0, z: 0 };
  }

  // Ensure thoraxMeshGroup scale respects female/male proportions + breathe
  updateThoraxScale(activePose === 'breathe');
}

// ---- Render Loop ----
const timer = new THREE.Timer();
timer.connect(document);

function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  const elapsed = timer.getElapsed();
  if (!isPaused) animTime += dt * motionSpeed;
  const t = animTime;

  const posAttr = sparkleGeo.getAttribute('position');
  for (let i = 0; i < sparkleCount; i++) {
    let y = posAttr.getY(i) + sparkleSpeed[i] * dt;
    if (y > 2.5) y = 0.05;
    posAttr.setY(i, y);
  }
  posAttr.needsUpdate = true;
  const isDancing = activePose === 'dance';
  if (isDancing && !isPaused) {
    sparkles.rotation.y += dt * 0.35;
    sparkleMat.opacity = 0.85;
    const danceBeatPulse = Math.abs(Math.sin(t * DANCE_BEATS_PER_SEC * Math.PI));
    ringMat.opacity = 0.55 + danceBeatPulse * 0.42;
    const discoHue = (t * 0.22) % 1;
    ringMat.color.setHSL((0.92 + discoHue * 0.35) % 1, 0.92, 0.64);
    innerRing.material.color.setHSL((0.76 + discoHue * 0.45) % 1, 0.95, 0.72);
    const rs = 1 + danceBeatPulse * 0.04;
    ring.scale.set(rs, rs, 1);
  } else {
    sparkles.rotation.y += dt * 0.03;
    sparkleMat.opacity = 0.58;
    ringMat.opacity = 0.48 + Math.sin(elapsed * 2.0) * 0.14;
    ringMat.color.set(PALETTES[currentPalette].pedestal);
    innerRing.material.color.set('#c084fc');
    ring.scale.set(1, 1, 1);
  }

  updateAnimatedPose(t);
  jointView.update(dt, elapsed);

  const lerpK = 1 - Math.exp(-dt * 10);
  Object.keys(joints).forEach((k) => {
    const cur = jointValues[k];
    const tgt = targetJointValues[k];
    cur.x += (tgt.x - cur.x) * lerpK;
    cur.y += (tgt.y - cur.y) * lerpK;
    cur.z += (tgt.z - cur.z) * lerpK;
    joints[k]?.rotation.set(cur.x * DEG, cur.y * DEG, cur.z * DEG);
  });

  if (activePose || jointView.isActive() || dragPose?.isDragging()) {
    syncSlidersFromLiveAngles();
  }

  if (isDancing && !digitState.fingerWaveActive) {
    const jazzWave = (phase) => Math.max(0, Math.min(70, 14 + Math.sin(t * DANCE_BEATS_PER_SEC * Math.PI * 2 + phase) * 26));
    const danceDigitState = {
      ...digitState,
      fingersL: [jazzWave(0.0), jazzWave(0.55), jazzWave(1.1), jazzWave(1.65), jazzWave(2.2)],
      fingersR: [jazzWave(1.2), jazzWave(1.75), jazzWave(2.3), jazzWave(2.85), jazzWave(3.4)],
      toesL: digitState.toesL.map((v, i) => Math.min(50, Math.max(0, v + Math.sin(t * DANCE_BEATS_PER_SEC * Math.PI + i * 0.4) * 14))),
      toesR: digitState.toesR.map((v, i) => Math.min(50, Math.max(0, v + Math.sin(t * DANCE_BEATS_PER_SEC * Math.PI + Math.PI + i * 0.4) * 14))),
    };
    applyDigitCurls(digitRig, danceDigitState, t);
  } else {
    applyDigitCurls(digitRig, digitState, t);
  }

  if (skeletonRig) {
    skeletonRig.position.x += (rootXOffset * skeletonRig.scale.x - skeletonRig.position.x) * lerpK;
    skeletonRig.position.y += (rootYOffset * skeletonRig.scale.y - skeletonRig.position.y) * lerpK;
    skeletonRig.position.z += (rootZOffset * skeletonRig.scale.z - skeletonRig.position.z) * lerpK;
    const TWO_PI = Math.PI * 2;
    let deltaRot = (rootRotY - skeletonRig.rotation.y) % TWO_PI;
    if (deltaRot > Math.PI) deltaRot -= TWO_PI;
    if (deltaRot < -Math.PI) deltaRot += TWO_PI;
    skeletonRig.rotation.y += deltaRot * lerpK;
    if (!isDancing && Math.abs(skeletonRig.rotation.y) < 0.001) {
      skeletonRig.rotation.y = 0;
    }
  }

  const targetExplode = isExploded ? 1 : 0;
  explodeAmount += (targetExplode - explodeAmount) * (1 - Math.exp(-dt * 6));
  if (Math.abs(explodeAmount) > 0.001) {
    boneEntries.forEach((e) => {
      e.mesh.position.copy(e.origLocalPos).addScaledVector(e.explodeDir, explodeAmount);
    });
  }

  if (selectedEntry) {
    const pulse = 0.36 + Math.sin(elapsed * 4.0) * 0.12;
    const grp = rawToEntries.get(selectedEntry.info.raw) || [selectedEntry];
    grp.forEach((e) => (e.material.emissiveIntensity = pulse));
  }

  if (camGoalPos && camGoalTarget) {
    camera.position.lerp(camGoalPos, 1 - Math.exp(-dt * 5.5));
    controls.target.lerp(camGoalTarget, 1 - Math.exp(-dt * 5.5));
    if (camera.position.distanceTo(camGoalPos) < 0.015) {
      camGoalPos = null;
      camGoalTarget = null;
    }
  }

  // ---- Physiological Double-Beat "Lub-Dub" Heart Animation! ----
  if (heartPivot && (showHeart || systemState.cardiovascular)) {
    const period = 60 / heartBpm;
    const phase = (elapsed % period) / period;
    // Lub (atrial + ventricular systole), short dip, Dub (second pulse)
    let beat = 0;
    if (phase < 0.14) beat = Math.sin((phase / 0.14) * Math.PI);
    else if (phase > 0.2 && phase < 0.36) beat = Math.sin(((phase - 0.2) / 0.16) * Math.PI) * 0.62;
    const hs = 1 + beat * 0.11;
    heartPivot.scale.set(hs, 1 + beat * 0.08, hs);
    heartLight.intensity = 0.5 + beat * 1.1;
  }

  // ---- Gentle Breathing Lung Expansion (synced to animTime!) ----
  if (lungPivots.length && systemState.visceral) {
    const br = Math.sin(animTime * 1.5) * 0.5 + 0.5;
    const ls = 1 + br * 0.055;
    lungPivots.forEach((p) => p.scale.set(ls, 1 + br * 0.025, ls));
  }

  // ---- Educational Urinary Flow ("Pipi"): Filter -> Fill Bladder -> Release ----
  if (systemState.urinary && bladderPivot) {
    const cycle = (elapsed * 0.22) % 1; // ~4.5s gentle loop
    const isReleasing = cycle > 0.58;
    const fill = isReleasing ? Math.max(0, 1 - (cycle - 0.58) / 0.42) : cycle / 0.58;
    const bs = 0.88 + fill * 0.26;
    bladderPivot.scale.set(bs, 0.9 + fill * 0.2, bs);

    // Droplets traveling down ureters (kidneys -> bladder)
    ureterDrops.forEach((d) => {
      d.visible = true;
      const p = (elapsed * 0.75 + d.userData.phase) % 1;
      d.position.lerpVectors(d.userData.start, d.userData.end, p);
    });

    // Golden-yellow droplets releasing gently when bladder empties
    if (pipiStreamGroup) {
      pipiStreamGroup.visible = true;
      pipiDrops.forEach((d) => {
        if (!isReleasing) {
          d.visible = false;
          return;
        }
        d.visible = true;
        const p = (elapsed * 1.6 + d.userData.phase) % 1;
        // Parabolic gentle arc forward and down (gentler forward arc in female mode)
        const z = p * (bodySex === 'female' ? 0.10 : 0.22);
        const y = -p * p * (bodySex === 'female' ? 0.56 : 0.52);
        const x = Math.sin(p * 12 + d.userData.phase * 6) * 0.004;
        d.position.set(x, y, z);
        const s = 1 - p * 0.35;
        d.scale.setScalar(s);
      });
    }
  }

  foodJourney.update(dt, t);
  brainSignals.update(dt, t, activePose);
  bloodFlow.update(dt, elapsed, heartBpm);
  quiz.update(dt);
  if (pins.isEnabled()) pins.update();

  controls.update();
  renderer.render(scene, camera);
}

window.__ariaDebug = {
  THREE,
  scene,
  camera,
  controls,
  renderer,
  get skeletonRig() {
    return skeletonRig;
  },
  joints,
  get pelvisMeshGroup() {
    return pelvisMeshGroup;
  },
  get thoraxMeshGroup() {
    return thoraxMeshGroup;
  },
  boneEntries,
  jointSpheres,
  jointValues,
  targetJointValues,
  systemMeshes,
  systemLoaded,
  systemState,
  get digitRig() {
    return digitRig;
  },
  digitState,
  get controllers() {
    return { jointView, dragPose, quiz, tour, pins, foodJourney, brainSignals, bloodFlow };
  },
  getState() {
    return {
      isPaused,
      activePose,
      bodySex,
      lang: currentLang,
      xrayBones,
      showJoints,
      showHeart,
      slowMoJoint: jointView.getActiveJoint(),
      dragPoseEnabled: dragPose ? dragPose.isEnabled() : false,
      pinsEnabled: pins.isEnabled(),
      quiz: quiz.getState(),
      tour: tour.getState(),
      foodJourney: foodJourney.getState(),
      brainSignals: brainSignals.getState(),
      bloodFlow: bloodFlow.getState(),
    };
  },
};

animate();
