import * as THREE from 'three';
import * as boneData from './bone-data.js';
import {
  localizedBoneFact as defaultLocalizedBoneFact,
  localizedBoneName as defaultLocalizedBoneName,
  UI,
} from './i18n.js';

const DEFAULT_QUIZ_BONE_BASES = [
  'femur',
  'patella',
  'tibia',
  'fibula',
  'humerus',
  'radius',
  'ulna',
  'clavicle',
  'scapula',
  'hip bone',
  'sacrum',
  'mandible',
  'frontal bone',
  'parietal bone',
  'occipital bone',
  'zygomatic bone',
  'maxilla',
  'nasal bone',
  'body of sternum',
  'manubrium of sternum',
  'calcaneus',
  'talus',
  'atlas (c1)',
  'first rib',
  'fifth rib',
  'first metacarpal bone',
];

const DEFAULT_PIN_BONE_BASES = [
  'frontal bone',
  'mandible',
  'clavicle',
  'body of sternum',
  'fifth rib',
  'humerus',
  'radius',
  'ulna',
  'hip bone',
  'sacrum',
  'femur',
  'patella',
  'tibia',
  'calcaneus',
  'third metacarpal bone',
  'first metatarsal bone',
];

const DEFAULT_TOUR_STOPS = [
  {
    id: 'skull',
    emoji: '🧠',
    cam: { pos: [0.22, 1.62, 0.72], target: [0, 1.56, 0.02] },
    highlightBase: 'frontal bone',
    highlightRaw: 'Frontal bone',
  },
  {
    id: 'spine',
    emoji: '🌈',
    cam: { pos: [0.65, 1.25, 1.25], target: [0, 1.22, -0.04] },
    highlightBase: 'vertebra t6',
    highlightRaw: 'Vertebra T6',
    fallbackBone: 'sacrum',
  },
  {
    id: 'heart',
    emoji: '💓',
    cam: { pos: [0.22, 1.30, 0.72], target: [0.02, 1.29, 0.01] },
    highlightBase: null,
    highlightRaw: null,
    ensureHeart: true,
    useXray: true,
  },
  {
    id: 'ribcage',
    emoji: '🫁',
    cam: { pos: [0.28, 1.28, 1.18], target: [0, 1.24, 0] },
    highlightBase: 'body of sternum',
    highlightRaw: 'Body of sternum',
  },
  {
    id: 'pelvis',
    emoji: '🦋',
    cam: { pos: [0.25, 0.94, 1.12], target: [0, 0.88, 0] },
    highlightBase: 'hip bone',
    highlightRaw: 'Hip bone.l',
  },
  {
    id: 'hands',
    emoji: '🖐️',
    cam: { pos: [0.52, 0.85, 0.65], target: [0.26, 0.78, 0.04] },
    highlightBase: 'third metacarpal bone',
    highlightRaw: 'Third metacarpal bone.l',
  },
  {
    id: 'feet',
    emoji: '🩰',
    cam: { pos: [0.35, 0.28, 0.75], target: [0.08, 0.06, 0.02] },
    highlightBase: 'calcaneus',
    highlightRaw: 'Calcaneus.l',
  },
];

const SPEECH_LOCALE_MAP = {
  en: 'en-US',
  ca: 'ca-ES',
  es: 'es-ES',
  ru: 'ru-RU',
};

const QUIZ_I18N_FALLBACK = {
  en: {
    title: 'Find the Bone!',
    prompt: 'Can you tap the {bone}?',
    scoreLabel: 'Score',
    streakLabel: 'Streak',
    bestLabel: 'Best',
    speakBtn: 'Speak',
    skip: 'Skip',
    correctList: ['Awesome! You found {bone}! 🎉'],
    wrongHint: "Oops, that's {bone}! Try again!",
    emptyPool: 'Show some bones in Layers to play!',
  },
  ca: {
    title: 'Troba l’Os!',
    prompt: 'Pots tocar {bone}?',
    scoreLabel: 'Punts',
    streakLabel: 'Ratxa',
    bestLabel: 'Rècord',
    speakBtn: 'Escolta',
    skip: 'Salta',
    correctList: ['Genial! Has trobat {bone}! 🎉'],
    wrongHint: 'Ui, això és {bone}! Torna-ho a provar!',
    emptyPool: 'Mostra alguns ossos per jugar!',
  },
  es: {
    title: '¡Encuentra el Hueso!',
    prompt: '¿Puedes tocar {bone}?',
    scoreLabel: 'Puntos',
    streakLabel: 'Racha',
    bestLabel: 'Mejor',
    speakBtn: 'Escuchar',
    skip: 'Saltar',
    correctList: ['¡Genial! ¡Encontraste {bone}! 🎉'],
    wrongHint: '¡Ups, eso es {bone}! ¡Inténtalo otra vez!',
    emptyPool: '¡Muestra algunos huesos para jugar!',
  },
  ru: {
    title: 'Найди кость!',
    prompt: 'Нажми на: {bone}!',
    scoreLabel: 'Счёт',
    streakLabel: 'Серия',
    bestLabel: 'Рекорд',
    speakBtn: 'Озвучить',
    skip: 'Пропустить',
    correctList: ['Ура! Ты нашла: {bone}! 🎉'],
    wrongHint: 'Ой, это {bone}! Попробуй ещё раз!',
    emptyPool: 'Включи видимость костей, чтобы играть!',
  },
};

const TOUR_I18N_FALLBACK = {
  en: {
    stepOf: 'Stop {i} of {n}',
    speakBtn: 'Speak',
    prev: 'Back',
    next: 'Next',
    finish: 'Finish',
    stops: {
      skull: ['1. The Amazing Skull', '22 puzzle-fitted bones form a protective helmet around your brain, eyes, and tiny ear bones!'],
      spine: ['2. The Flexible Spine', 'Your spine stacks 33 vertebrae like building blocks so you can bend, twist, and stand tall!'],
      heart: ['3. Your Beating Heart', 'Tucked safely behind your ribs, your heart pumps blood with a steady lub-dub beat every second!'],
      ribcage: ['4. The Protective Ribcage', '12 pairs of curved ribs join your breastbone in front to hug and guard your heart and lungs!'],
      pelvis: ['5. The Butterfly Pelvis', 'Your strong butterfly-shaped pelvis connects your spine to your legs and supports every dance move!'],
      hands: ['6. Clever Hands & Fingers', '27 tiny bones in each hand work together so you can wave, draw, hold treasures, and make a fist!'],
      feet: ['7. Springy Arches & Feet', '26 bones in each foot form springy arches that cushion your steps and help you jump and tiptoe!'],
    },
  },
  ca: {
    stepOf: 'Parada {i} de {n}',
    speakBtn: 'Escolta',
    prev: 'Enrere',
    next: 'Següent',
    finish: 'Acaba',
    stops: {
      skull: ['1. El Crani — Casc del Cervell', '22 ossos encaixats formen un casc fort que protegeix el cervell, els ulls i els ossets de l’oïda!'],
      spine: ['2. La Columna — Torre Flexible', '33 vèrtebres apilades et permeten girar i inclinar-te mentre protegeixen la medul·la espinal!'],
      heart: ['3. El Cor que Batega', 'Amagat darrere les costelles, el cor batega milers de vegades al dia per portar sang a tot el cos!'],
      ribcage: ['4. La Caixa Toràcica — Abraçada Protectora', '12 parells de costelles s’uneixen a l’estèrnum amb cartílag flexible perquè els pulmons respirin!'],
      pelvis: ['5. La Pelvis — Centre Fort', 'Els ossos del maluc en forma de papallona sostenen l’esquena i connecten amb les cames!'],
      hands: ['6. Mans i Canells — 27 Ossos Petits', 'Més d’una quarta part dels ossos del cos són a les mans per dibuixar, saludar i abraçar!'],
      feet: ['7. Peus i Turmells — Arcs Elàstics', '26 ossos a cada peu formen arcs elàstics que esmorteeixen cada pas i cada salt!'],
    },
  },
  es: {
    stepOf: 'Parada {i} de {n}',
    speakBtn: 'Escuchar',
    prev: 'Atrás',
    next: 'Siguiente',
    finish: 'Finalizar',
    stops: {
      skull: ['1. El Cráneo — Casco del Cerebro', '¡22 huesos encajados forman un casco fuerte que protege tu cerebro, ojos y huesecillos del oído!'],
      spine: ['2. La Columna — Torre Flexible', '¡33 vértebras apiladas te dejan doblarte y girar mientras protegen la médula espinal!'],
      heart: ['3. El Corazón que Late', '¡Escondido detrás de las costillas, tu corazón late miles de veces al día para bombear sangre a todo el cuerpo!'],
      ribcage: ['4. La Caja Torácica — Abrazo Protector', '¡12 pares de costillas se unen al esternón con cartílago flexible para que tus pulmones respiren!'],
      pelvis: ['5. La Pelvis — Centro Fuerte', '¡Tus huesos de la cadera en forma de mariposa sostienen tu espalda y conectan con tus piernas!'],
      hands: ['6. Manos y Muñecas — 27 Huesos', '¡Más de una cuarta parte de tus huesos están en las manos para que puedas dibujar, saludar y abrazar!'],
      feet: ['7. Pies y Tobillos — Arcos Elásticos', '¡26 huesos en cada pie forman arcos elásticos que amortiguan cada paso y cada salto!'],
    },
  },
  ru: {
    stepOf: 'Остановка {i} из {n}',
    speakBtn: 'Озвучить',
    prev: 'Назад',
    next: 'Дальше',
    finish: 'Готово',
    stops: {
      skull: ['1. Череп — Шлем для мозга', '22 прочно соединённые кости образуют надёжный шлем для мозга, глаз и слуховых косточек!'],
      spine: ['2. Позвоночник — Гибкая башня', '33 позвонка позволяют гнуться и поворачиваться, бережно охраняя спинной мозг внутри!'],
      heart: ['3. Бьющееся сердце', 'Спрятанное за рёбрами, сердце бьётся тысячи раз в день, отправляя кровь ко всем органам!'],
      ribcage: ['4. Грудная клетка — Защитные объятия', '12 пар рёбер соединяются с грудиной гибким хрящом, чтобы лёгкие могли свободно дышать!'],
      pelvis: ['5. Таз — Прочный центр', 'Тазовые кости в форме бабочки поддерживают спину и соединяют позвоночник с ногами!'],
      hands: ['6. Кисти и запястья — 27 косточек', 'Больше четверти всех костей тела находится в руках, чтобы ты могла рисовать, махать и обниматься!'],
      feet: ['7. Стопы и лодыжки — Упругие своды', '26 костей в каждой стопе складываются в пружинящие своды для мягких шагов и прыжков!'],
    },
  },
};

function collapseMobileDrawer() {
  if (typeof window === 'undefined' || window.innerWidth > 720) return;
  const drawer = document.getElementById('drawer');
  if (drawer && !drawer.classList.contains('collapsed')) {
    drawer.classList.add('collapsed');
    document.getElementById('btn-toggle-drawer')?.classList.remove('active');
  }
}

function findEntryByTarget(uniqueBoneEntries, targetStr) {
  if (!Array.isArray(uniqueBoneEntries) || !targetStr) return null;
  const t = targetStr.toLowerCase().trim();
  const rawHit = uniqueBoneEntries.find((e) => e.info.raw.toLowerCase() === t);
  if (rawHit) return rawHit;
  const baseHit = uniqueBoneEntries.find((e) => e.info.base.toLowerCase() === t);
  if (baseHit) return baseHit;
  const baseNoSide = t.replace(/\.(l|r)$/, '');
  return (
    uniqueBoneEntries.find((e) => e.info.base.toLowerCase() === baseNoSide && e.info.side === 'Left') ||
    uniqueBoneEntries.find((e) => e.info.base.toLowerCase() === baseNoSide) ||
    null
  );
}

function getMeshWorldCenter(mesh, out = new THREE.Vector3()) {
  if (!mesh) return out.set(0, 1, 0);
  mesh.updateWorldMatrix(true, false);
  if (mesh.geometry) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox && !mesh.geometry.boundingBox.isEmpty()) {
      mesh.geometry.boundingBox.getCenter(out);
      return out.applyMatrix4(mesh.matrixWorld);
    }
  }
  return out.setFromMatrixPosition(mesh.matrixWorld);
}

function findAncestorScene(obj) {
  let cur = obj;
  while (cur) {
    if (cur.isScene) return cur;
    cur = cur.parent;
  }
  return null;
}

/**
 * Read-Aloud speech synthesis helper with EN / CA / ES / RU voice matching
 * and zero-throw graceful fallback.
 */
export function speakText(text, lang = 'en') {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  if (!supported || !text || !String(text).trim()) {
    return { supported, spoke: false };
  }

  try {
    const synth = window.speechSynthesis;
    const targetLocale = SPEECH_LOCALE_MAP[lang] || 'en-US';
    const langPrefix = targetLocale.split('-')[0].toLowerCase();

    if (typeof synth.cancel === 'function') {
      synth.cancel();
    }

    const utterance = new window.SpeechSynthesisUtterance(String(text).trim());
    utterance.lang = targetLocale;
    utterance.rate = 0.96;
    utterance.pitch = 1.05;

    const voices = typeof synth.getVoices === 'function' ? synth.getVoices() || [] : [];
    if (voices.length > 0) {
      const exactVoice = voices.find((v) => v.lang && v.lang.toLowerCase() === targetLocale.toLowerCase());
      const prefixVoice =
        exactVoice || voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(langPrefix));
      if (prefixVoice) utterance.voice = prefixVoice;
    }

    if (typeof synth.speak === 'function') {
      synth.speak(utterance);
      return { supported: true, spoke: true };
    }
    return { supported: true, spoke: false };
  } catch {
    return { supported, spoke: false };
  }
}

/**
 * "Find the Bone!" Quiz Controller with 2D #confetti-canvas + 3D sparkle burst
 * and localStorage score/streak persistence.
 */
export function createQuizController({
  uniqueBoneEntries = [],
  isBoneVisible = () => true,
  selectBone,
  highlightBone,
  getLang = () => 'en',
  getUI = () => UI.en,
  localizedBoneName = defaultLocalizedBoneName,
  localizedBoneFact = defaultLocalizedBoneFact,
  loadScore,
  saveScore,
  onSpeak,
} = {}) {
  const quizBases = Array.isArray(boneData.QUIZ_BONE_BASES) && boneData.QUIZ_BONE_BASES.length
    ? boneData.QUIZ_BONE_BASES
    : DEFAULT_QUIZ_BONE_BASES;

  const initialSaved = (typeof loadScore === 'function' ? loadScore() : {}) || {};
  let score = Number(initialSaved.quizScore) || 0;
  let bestStreak = Number(initialSaved.quizBestStreak) || 0;
  let streak = 0;

  let active = false;
  let awaitingNext = false;
  let nextTimer = null;
  let currentTargetBase = null;
  let currentTargetEntry = null;
  let feedbackText = '';
  let feedbackKind = ''; // 'correct' | 'wrong' | ''
  let lastCorrect = null;
  let wiredCardListeners = false;

  // 2D Confetti particle state on #confetti-canvas
  const confettiParticles = [];
  let confettiRaf = null;
  let lastConfettiTs = 0;
  let externalUpdateActive = false;

  // 3D Sparkle burst state
  const burst3dParticles = [];
  let burst3dGroup = null;
  let burst3dScene = null;

  function ensureQuizCardDom() {
    if (typeof document === 'undefined') return null;
    let card = document.getElementById('quiz-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'quiz-card';
      card.className = 'hud-card hidden';
      document.body.appendChild(card);
    }
    if (!card.querySelector('#quiz-prompt')) {
      card.innerHTML = `
        <div class="hud-card-top">
          <span class="region-badge" id="quiz-badge">🎯 Find the Bone!</span>
          <div class="hud-card-stats">
            <span class="stat-pill" id="quiz-score-pill">Score: 0</span>
            <span class="stat-pill" id="quiz-streak-pill">🔥 0</span>
          </div>
          <div class="hud-card-btns">
            <button class="mini-action-btn" id="btn-quiz-speak" title="Speak prompt">🔊</button>
            <button class="mini-action-btn" id="btn-quiz-skip">Skip</button>
            <button class="close-btn" id="btn-quiz-close" aria-label="Close">×</button>
          </div>
        </div>
        <div id="quiz-prompt"></div>
        <div id="quiz-sub"></div>
        <div id="quiz-feedback" class="hud-feedback"></div>
      `;
    }
    if (!wiredCardListeners) {
      wiredCardListeners = true;
      card.querySelector('#btn-quiz-speak')?.addEventListener('click', () => {
        if (!currentTargetEntry) return;
        const lang = getLang();
        const s = getQuizStrings();
        const targetName = localizedBoneName(currentTargetEntry.info, lang);
        const speech = s.prompt.replace('{bone}', targetName);
        if (typeof onSpeak === 'function') onSpeak(speech, lang);
        else speakText(speech, lang);
      });
      card.querySelector('#btn-quiz-skip')?.addEventListener('click', () => {
        if (nextTimer) {
          clearTimeout(nextTimer);
          nextTimer = null;
        }
        awaitingNext = false;
        pickNextTarget();
        render();
      });
      card.querySelector('#btn-quiz-close')?.addEventListener('click', () => {
        toggle(false);
      });
    }
    return card;
  }

  function getConfettiCanvas() {
    if (typeof document === 'undefined') return null;
    let canvas = document.getElementById('confetti-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'confetti-canvas';
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:35;';
      document.body.appendChild(canvas);
    }
    return canvas;
  }

  function getQuizStrings() {
    const lang = getLang();
    const ui = getUI?.() || UI[lang] || UI.en;
    const fb = QUIZ_I18N_FALLBACK[lang] || QUIZ_I18N_FALLBACK.en;
    const q = ui?.quizUi || ui?.quiz || {};
    return {
      title: q.title || q.badge || fb.title,
      prompt: q.prompt || fb.prompt,
      scoreLabel: q.scoreLabel || q.score || fb.scoreLabel,
      streakLabel: q.streakLabel || q.streak || fb.streakLabel,
      bestLabel: q.bestLabel || q.best || fb.bestLabel,
      speakBtn: ui?.speakBtn || q.speak || fb.speakBtn,
      skip: q.skip || fb.skip,
      correctList: Array.isArray(q.correctList) && q.correctList.length ? q.correctList : fb.correctList,
      wrongHint: q.wrongHint || q.wrong || fb.wrongHint,
      emptyPool: q.emptyPool || q.noBones || fb.emptyPool,
    };
  }

  function pickNextTarget() {
    const visibleEntries = uniqueBoneEntries.filter((e) => isBoneVisible(e));
    const baseSet = new Set(quizBases.map((b) => b.toLowerCase()));

    const byBase = new Map();
    for (const entry of visibleEntries) {
      const b = entry.info.base.toLowerCase();
      if (baseSet.has(b) && !byBase.has(b)) {
        byBase.set(b, entry);
      }
    }

    let candidates = Array.from(byBase.values());
    if (candidates.length === 0) {
      candidates = visibleEntries;
    }
    if (candidates.length > 1 && currentTargetBase) {
      const filtered = candidates.filter((e) => e.info.base.toLowerCase() !== currentTargetBase);
      if (filtered.length > 0) candidates = filtered;
    }

    if (candidates.length === 0) {
      currentTargetEntry = null;
      currentTargetBase = null;
      return;
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    currentTargetEntry = chosen;
    currentTargetBase = chosen.info.base.toLowerCase();
    feedbackText = '';
    feedbackKind = '';
  }

  function launchConfetti() {
    const canvas = getConfettiCanvas();
    if (!canvas) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const colors = ['#ff5ca8', '#fde047', '#38bdf8', '#c084fc', '#4ade80', '#fb7185', '#ffffff'];
    for (let i = 0; i < 75; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.65;
      const speed = 260 + Math.random() * 440;
      confettiParticles.push({
        x: w * (0.28 + Math.random() * 0.44),
        y: h * (0.28 + Math.random() * 0.22),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 90,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 11,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 1.6 + Math.random() * 0.9,
      });
    }

    if (!externalUpdateActive && !confettiRaf) {
      lastConfettiTs = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastConfettiTs) / 1000));
        lastConfettiTs = now;
        stepConfetti(dt);
        if (confettiParticles.length > 0 && !externalUpdateActive) {
          confettiRaf = requestAnimationFrame(tick);
        } else {
          confettiRaf = null;
        }
      };
      confettiRaf = requestAnimationFrame(tick);
    }
  }

  function stepConfetti(dt) {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) {
      confettiParticles.length = 0;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (let i = confettiParticles.length - 1; i >= 0; i--) {
      const p = confettiParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife || p.y > h + 30) {
        confettiParticles.splice(i, 1);
        continue;
      }
      p.vy += 680 * dt;
      p.vx *= 1 - 0.65 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      p.alpha = Math.max(0, 1 - Math.max(0, p.life - p.maxLife * 0.6) / (p.maxLife * 0.4));

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
      ctx.restore();
    }
    ctx.restore();
  }

  function launch3DSparkleBurst(entry) {
    const targetScene = findAncestorScene(entry?.mesh);
    if (!targetScene) return;

    if (!burst3dGroup) {
      burst3dGroup = new THREE.Group();
      burst3dGroup.name = 'quizSparkleBurst';
    }
    if (burst3dScene !== targetScene) {
      burst3dScene?.remove(burst3dGroup);
      targetScene.add(burst3dGroup);
      burst3dScene = targetScene;
    }

    const origin = getMeshWorldCenter(entry.mesh, new THREE.Vector3());
    const colors = ['#ff5ca8', '#fde047', '#38bdf8', '#4ade80', '#c084fc'];
    const geo = new THREE.SphereGeometry(0.013, 8, 8);

    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 0.28 + Math.random() * 0.35;
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd + 0.16,
        Math.sin(phi) * Math.sin(theta) * spd
      );
      burst3dGroup.add(mesh);
      burst3dParticles.push({ mesh, mat, vel, life: 0, maxLife: 0.9 + Math.random() * 0.35 });
    }
  }

  function step3DBurst(dt) {
    if (!burst3dGroup || burst3dParticles.length === 0) return;
    for (let i = burst3dParticles.length - 1; i >= 0; i--) {
      const p = burst3dParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        burst3dGroup.remove(p.mesh);
        p.mat.dispose();
        burst3dParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 0.45 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const u = p.life / p.maxLife;
      p.mat.opacity = 1 - u;
      p.mesh.scale.setScalar(1 - u * 0.5);
    }
  }

  function render() {
    const card = ensureQuizCardDom();
    if (!card) return;

    const btnQuiz = document.getElementById('btn-quiz');
    if (btnQuiz) btnQuiz.classList.toggle('active', active);

    if (!active) {
      card.classList.add('hidden');
      return;
    }

    const lang = getLang();
    const s = getQuizStrings();
    const targetName = currentTargetEntry
      ? localizedBoneName(currentTargetEntry.info, lang)
      : s.emptyPool;
    const promptText = currentTargetEntry
      ? s.prompt.replace('{bone}', targetName)
      : s.emptyPool;
    const sciName = currentTargetEntry ? currentTargetEntry.info.displayName : '';

    const badgeEl = card.querySelector('#quiz-badge');
    const scorePill = card.querySelector('#quiz-score-pill');
    const streakPill = card.querySelector('#quiz-streak-pill');
    const speakBtn = card.querySelector('#btn-quiz-speak');
    const skipBtn = card.querySelector('#btn-quiz-skip');
    const promptEl = card.querySelector('#quiz-prompt');
    const subEl = card.querySelector('#quiz-sub');
    const fbEl = card.querySelector('#quiz-feedback');

    if (badgeEl) badgeEl.textContent = `🎯 ${s.title}`;
    if (scorePill) scorePill.textContent = `${s.scoreLabel}: ${score}`;
    if (streakPill) streakPill.textContent = `🔥 ${streak}`;
    if (speakBtn) {
      speakBtn.textContent = `🔊 ${s.speakBtn}`;
      speakBtn.title = s.speakBtn;
    }
    if (skipBtn) skipBtn.textContent = s.skip;
    if (promptEl) promptEl.textContent = promptText;
    if (subEl) subEl.textContent = sciName;
    if (fbEl) {
      fbEl.textContent = feedbackText;
      fbEl.className = 'hud-feedback' + (feedbackKind === 'correct' ? ' success' : feedbackKind === 'wrong' ? ' retry' : '');
    }

    card.classList.remove('hidden');
  }

  function toggle(force) {
    const next = typeof force === 'boolean' ? force : !active;
    if (next === active) {
      if (active) render();
      return active;
    }

    active = next;
    if (nextTimer) {
      clearTimeout(nextTimer);
      nextTimer = null;
    }
    awaitingNext = false;

    if (active) {
      feedbackText = '';
      feedbackKind = '';
      lastCorrect = null;
      pickNextTarget();
      collapseMobileDrawer();
      render();
    } else {
      confettiParticles.length = 0;
      const canvas = document.getElementById('confetti-canvas');
      const ctx = canvas?.getContext?.('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      render();
    }
    return active;
  }

  function isActive() {
    return active;
  }

  function handleBoneTap(entry) {
    if (!active || !entry) return false;
    if (awaitingNext) return true;

    const lang = getLang();
    const s = getQuizStrings();
    const tappedBase = entry.info.base.toLowerCase();

    if (currentTargetBase && tappedBase === currentTargetBase) {
      score += 1;
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;
      lastCorrect = true;

      if (typeof saveScore === 'function') {
        saveScore({ quizScore: score, quizBestStreak: bestStreak });
      }

      if (typeof highlightBone === 'function') {
        highlightBone(entry, 'correct');
      } else if (typeof selectBone === 'function') {
        selectBone(entry, false);
      }

      const boneLabel = localizedBoneName(entry.info, lang);
      const tpl = s.correctList[score % s.correctList.length];
      feedbackText = tpl.replace('{bone}', boneLabel);
      feedbackKind = 'correct';
      awaitingNext = true;

      launchConfetti();
      launch3DSparkleBurst(entry);
      render();

      nextTimer = setTimeout(() => {
        nextTimer = null;
        awaitingNext = false;
        if (active) {
          pickNextTarget();
          render();
        }
      }, 1500);
    } else {
      streak = 0;
      lastCorrect = false;
      const tappedLabel = localizedBoneName(entry.info, lang);
      feedbackText = s.wrongHint.replace('{bone}', tappedLabel);
      feedbackKind = 'wrong';
      if (typeof highlightBone === 'function') {
        highlightBone(entry, 'wrong');
      }
      render();
    }

    return true;
  }

  function refreshTranslations() {
    if (active) render();
  }

  function update(dt = 0.016) {
    externalUpdateActive = true;
    const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0.016));
    if (confettiParticles.length > 0) {
      stepConfetti(safeDt);
    }
    if (burst3dParticles.length > 0) {
      step3DBurst(safeDt);
    }
  }

  function getState() {
    return {
      active,
      score,
      streak,
      bestStreak,
      targetBase: currentTargetBase,
      targetRaw: currentTargetEntry ? currentTargetEntry.info.raw : null,
      feedback: feedbackText,
      lastCorrect,
      awaitingNext,
      factPreview: currentTargetEntry ? localizedBoneFact(currentTargetEntry.info, getLang()) : '',
    };
  }

  return {
    toggle,
    isActive,
    handleBoneTap,
    refreshTranslations,
    update,
    getState,
  };
}

/**
 * "Show Me!" 7-Stop Guided Mini-Tour Controller with pre-tour X-Ray save/restore on Stop 3 (Heart).
 */
export function createTourController({
  uniqueBoneEntries = [],
  getLang = () => 'en',
  getUI = () => UI.en,
  localizedBoneName = defaultLocalizedBoneName,
  setCamGoal,
  selectBone,
  clearSelection,
  ensureHeartVisible,
  getXray,
  setXray,
  onSpeak,
  onStopChange,
} = {}) {
  const stops = Array.isArray(boneData.TOUR_STOPS) && boneData.TOUR_STOPS.length
    ? boneData.TOUR_STOPS
    : DEFAULT_TOUR_STOPS;

  let active = false;
  let currentIdx = 0;
  let savedXray = null;
  let wiredCardListeners = false;

  function ensureTourCardDom() {
    if (typeof document === 'undefined') return null;
    let card = document.getElementById('tour-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'tour-card';
      card.className = 'hud-card hidden';
      document.body.appendChild(card);
    }
    if (!card.querySelector('#tour-title')) {
      card.innerHTML = `
        <div class="hud-card-top">
          <span class="region-badge" id="tour-step-badge">1 / 7</span>
          <div class="hud-card-btns">
            <button class="mini-action-btn" id="btn-tour-speak" title="Read aloud">🔊</button>
            <button class="close-btn" id="btn-tour-close" aria-label="Close">×</button>
          </div>
        </div>
        <div id="tour-title"></div>
        <div id="tour-body"></div>
        <div class="tour-nav">
          <button class="mini-action-btn" id="btn-tour-prev">◀ Back</button>
          <div class="tour-dots" id="tour-dots"></div>
          <button class="mini-action-btn primary" id="btn-tour-next">Next ▶</button>
        </div>
      `;
    }
    if (!wiredCardListeners) {
      wiredCardListeners = true;
      card.querySelector('#btn-tour-speak')?.addEventListener('click', () => {
        const stop = stops[currentIdx] || stops[0];
        const lang = getLang();
        const { title, body } = getStopCopy(stop);
        const speech = `${title}. ${body}`;
        if (typeof onSpeak === 'function') onSpeak(speech, lang);
        else speakText(speech, lang);
      });
      card.querySelector('#btn-tour-prev')?.addEventListener('click', () => prev());
      card.querySelector('#btn-tour-next')?.addEventListener('click', () => next());
      card.querySelector('#btn-tour-close')?.addEventListener('click', () => stop());
    }
    return card;
  }

  function getTourStrings() {
    const lang = getLang();
    const ui = getUI?.() || UI[lang] || UI.en;
    const fb = TOUR_I18N_FALLBACK[lang] || TOUR_I18N_FALLBACK.en;
    const tUi = ui?.tourUi || ui?.tour || {};
    return {
      stepOf: tUi.stepOf || fb.stepOf,
      speakBtn: ui?.speakBtn || tUi.speak || fb.speakBtn,
      prev: tUi.prev || tUi.back || fb.prev,
      next: tUi.next || fb.next,
      finish: tUi.finish || fb.finish,
      stops: tUi.stops || ui?.tourStops || fb.stops,
      fallbackStops: fb.stops,
    };
  }

  function getStopCopy(stop) {
    const t = getTourStrings();
    const raw = (t.stops && t.stops[stop.id]) || t.fallbackStops[stop.id];
    if (Array.isArray(raw)) {
      return { title: raw[0] || stop.id, body: raw[1] || '' };
    }
    if (raw && typeof raw === 'object') {
      return { title: raw.title || stop.id, body: raw.body || raw.explanation || '' };
    }
    return { title: stop.id, body: '' };
  }

  function restoreSavedXray() {
    if (savedXray !== null) {
      if (typeof setXray === 'function') setXray(savedXray);
      savedXray = null;
    }
  }

  function applyStopSideEffects(stop) {
    if (!stop) return;

    if (stop.id === 'heart' || stop.useXray) {
      if (savedXray === null) {
        savedXray = typeof getXray === 'function' ? Boolean(getXray()) : false;
      }
      if (typeof ensureHeartVisible === 'function') ensureHeartVisible();
      if (!savedXray && typeof setXray === 'function') setXray(true);
      if (typeof clearSelection === 'function') clearSelection();
    } else {
      restoreSavedXray();
      const targetRaw = stop.highlightRaw || stop.bone || stop.highlightBase || stop.boneBase;
      const targetBase = stop.highlightBase || stop.boneBase;
      const entry =
        findEntryByTarget(uniqueBoneEntries, targetRaw) ||
        findEntryByTarget(uniqueBoneEntries, targetBase) ||
        findEntryByTarget(uniqueBoneEntries, stop.fallbackBone);
      if (entry && typeof selectBone === 'function') {
        selectBone(entry, false);
      } else if (typeof clearSelection === 'function') {
        clearSelection();
      }
    }

    if (stop.cam && typeof setCamGoal === 'function') {
      setCamGoal(stop.cam.pos, stop.cam.target);
    }
  }

  function render() {
    const card = ensureTourCardDom();
    if (!card) return;

    const btnTour = document.getElementById('btn-tour');
    if (btnTour) btnTour.classList.toggle('active', active);

    if (!active) {
      card.classList.add('hidden');
      return;
    }

    const stop = stops[currentIdx] || stops[0];
    const lang = getLang();
    const t = getTourStrings();
    const { title, body } = getStopCopy(stop);
    const isFirst = currentIdx === 0;
    const isLast = currentIdx >= stops.length - 1;

    const targetRaw = stop.highlightRaw || stop.bone || stop.highlightBase || stop.boneBase;
    const entry = targetRaw
      ? findEntryByTarget(uniqueBoneEntries, targetRaw) || findEntryByTarget(uniqueBoneEntries, stop.fallbackBone)
      : null;
    const boneSubtitle = entry ? localizedBoneName(entry.info, lang) : '';

    const badgeEl = card.querySelector('#tour-step-badge');
    const speakBtn = card.querySelector('#btn-tour-speak');
    const titleEl = card.querySelector('#tour-title');
    const bodyEl = card.querySelector('#tour-body');
    const prevBtn = card.querySelector('#btn-tour-prev');
    const nextBtn = card.querySelector('#btn-tour-next');
    const dotsEl = card.querySelector('#tour-dots');

    if (badgeEl) {
      badgeEl.textContent = `${stop.emoji ? stop.emoji + ' ' : ''}${currentIdx + 1} / ${stops.length}`;
    }
    if (speakBtn) {
      speakBtn.textContent = `🔊 ${t.speakBtn}`;
      speakBtn.title = t.speakBtn;
    }
    if (titleEl) {
      titleEl.textContent = title;
      titleEl.title = boneSubtitle;
    }
    if (bodyEl) {
      bodyEl.textContent = body;
    }
    if (prevBtn) {
      prevBtn.textContent = `◀ ${t.prev}`;
      prevBtn.disabled = isFirst;
      prevBtn.style.opacity = isFirst ? '0.45' : '1';
      prevBtn.style.cursor = isFirst ? 'default' : 'pointer';
    }
    if (nextBtn) {
      nextBtn.textContent = isLast ? `${t.finish} ✨` : `${t.next} ▶`;
    }
    if (dotsEl) {
      dotsEl.innerHTML = '';
      stops.forEach((st, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'tour-dot' + (idx === currentIdx ? ' active' : '');
        dot.setAttribute('aria-label', `${idx + 1} / ${stops.length}`);
        dot.addEventListener('click', () => goTo(idx));
        dotsEl.appendChild(dot);
      });
    }

    card.classList.remove('hidden');
  }

  function goTo(idx) {
    const clamped = Math.max(0, Math.min(stops.length - 1, Number(idx) || 0));
    currentIdx = clamped;
    const stop = stops[currentIdx];
    applyStopSideEffects(stop);
    render();
    if (typeof onStopChange === 'function') {
      onStopChange(stop, currentIdx, active);
    }
    return currentIdx;
  }

  function start() {
    active = true;
    savedXray = null;
    collapseMobileDrawer();
    goTo(0);
    return active;
  }

  function stop() {
    if (!active && savedXray === null) return false;
    active = false;
    restoreSavedXray();
    render();
    if (typeof onStopChange === 'function') {
      onStopChange(null, currentIdx, false);
    }
    return false;
  }

  function next() {
    if (!active) return start();
    if (currentIdx >= stops.length - 1) {
      return stop();
    }
    return goTo(currentIdx + 1);
  }

  function prev() {
    if (!active) return false;
    if (currentIdx <= 0) return 0;
    return goTo(currentIdx - 1);
  }

  function isActive() {
    return active;
  }

  function refreshTranslations() {
    if (active) render();
  }

  function getState() {
    return {
      active,
      index: currentIdx,
      total: stops.length,
      stopId: stops[currentIdx]?.id || null,
      savedXray,
    };
  }

  return {
    start,
    stop,
    isActive,
    next,
    prev,
    goTo,
    refreshTranslations,
    getState,
  };
}

/**
 * Floating 3D Landmark Bone Pins Controller (`#pins-layer` -> `.bone-pin` buttons)
 * with behind-camera culling, visibility checks, and lightweight 2D vertical de-overlap.
 */
export function createPinsController({
  containerEl,
  uniqueBoneEntries = [],
  isBoneVisible = () => true,
  camera,
  getLang = () => 'en',
  localizedBoneName = defaultLocalizedBoneName,
  onPinClick,
} = {}) {
  const pinBases = Array.isArray(boneData.PIN_BONE_BASES) && boneData.PIN_BONE_BASES.length
    ? boneData.PIN_BONE_BASES
    : DEFAULT_PIN_BONE_BASES;

  let enabled = false;
  const pins = [];
  const tmpWorld = new THREE.Vector3();
  const tmpNdc = new THREE.Vector3();

  function getContainer() {
    return containerEl || (typeof document !== 'undefined' ? document.getElementById('pins-layer') : null);
  }

  function buildPinElements() {
    const layer = getContainer();
    if (!layer || pins.length > 0 || uniqueBoneEntries.length === 0) return;

    const lang = getLang();
    pinBases.forEach((base, priority) => {
      const entry = findEntryByTarget(uniqueBoneEntries, base);
      if (!entry) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bone-pin';
      btn.dataset.base = base;
      btn.textContent = localizedBoneName(entry.info, lang);
      btn.style.display = 'none';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof onPinClick === 'function') onPinClick(entry);
      });
      layer.appendChild(btn);
      pins.push({ base, entry, el: btn, x: 0, y: 0, w: 0, h: 0, priority });
    });
  }

  function refreshTranslations() {
    const lang = getLang();
    for (const p of pins) {
      p.el.textContent = localizedBoneName(p.entry.info, lang);
      p.w = 0;
      p.h = 0;
    }
  }

  function setEnabled(bool) {
    enabled = Boolean(bool);
    const layer = getContainer();
    const btnPins = document.getElementById('btn-pins');
    if (btnPins) btnPins.classList.toggle('active', enabled);

    if (enabled) {
      buildPinElements();
      refreshTranslations();
      if (layer) layer.classList.remove('hidden');
      update();
    } else {
      for (const p of pins) p.el.style.display = 'none';
      if (layer) layer.classList.add('hidden');
    }
  }

  function isEnabled() {
    return enabled;
  }

  function getObscuringRects() {
    if (typeof document === 'undefined') return [];
    const rects = [];
    const drawer = document.getElementById('drawer');
    if (drawer && !drawer.classList.contains('collapsed')) {
      const r = drawer.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) rects.push(r);
    }
    for (const id of ['bone-card', 'quiz-card', 'tour-card', 'joint-view-hud']) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) {
        const r = el.getBoundingClientRect();
        if (r.width > 10 && r.height > 10) rects.push(r);
      }
    }
    return rects;
  }

  function overlapsAnyRect(cx, cy, pw, ph, rects, pad = 4) {
    const left = cx - pw * 0.5 - pad;
    const right = cx + pw * 0.5 + pad;
    const top = cy - ph * 0.5 - pad;
    const bottom = cy + ph * 0.5 + pad;
    for (const r of rects) {
      if (right > r.left && left < r.right && bottom > r.top && top < r.bottom) {
        return r;
      }
    }
    return null;
  }

  function update() {
    if (!enabled) return;
    if (pins.length === 0 && uniqueBoneEntries.length > 0) buildPinElements();
    const layer = getContainer();
    if (!layer || !camera) return;

    const w = layer.clientWidth || window.innerWidth || 1280;
    const h = layer.clientHeight || window.innerHeight || 720;

    // Live safe viewport bounds below #top-bar and above .camera-bar
    const topBarEl = typeof document !== 'undefined' ? document.getElementById('top-bar') : null;
    const camBarEl = typeof document !== 'undefined' ? document.querySelector('.camera-bar') : null;
    const topBarBottom = topBarEl ? topBarEl.getBoundingClientRect().bottom : 58;
    const camBarTop = camBarEl ? camBarEl.getBoundingClientRect().top : h - 58;
    const minY = Math.max(48, topBarBottom + 8);
    const maxY = Math.min(h - 48, camBarTop - 8);
    if (maxY <= minY + 24) {
      for (const p of pins) p.el.style.display = 'none';
      return;
    }

    const blockerRects = getObscuringRects();
    const visibleList = [];

    for (const p of pins) {
      if (!isBoneVisible(p.entry)) {
        p.el.style.display = 'none';
        continue;
      }
      getMeshWorldCenter(p.entry.mesh, tmpWorld);
      tmpNdc.copy(tmpWorld).project(camera);
      if (!Number.isFinite(tmpNdc.x) || !Number.isFinite(tmpNdc.y) || tmpNdc.z > 1 || tmpNdc.z < -1) {
        p.el.style.display = 'none';
        continue;
      }
      const sx = (tmpNdc.x * 0.5 + 0.5) * w;
      const sy = (-tmpNdc.y * 0.5 + 0.5) * h;

      // Hide pins whose projected anchor falls offscreen or behind #top-bar / .camera-bar
      if (sx < 24 || sx > w - 24 || sy < minY || sy > maxY) {
        p.el.style.display = 'none';
        continue;
      }

      // Measure actual rendered pin dimensions once per label/layout
      if (!p.w || !p.h) {
        p.el.style.visibility = 'hidden';
        p.el.style.display = 'inline-flex';
        p.w = Math.min(170, Math.max(48, p.el.offsetWidth || 96));
        p.h = Math.max(20, p.el.offsetHeight || 24);
      }

      const halfW = p.w * 0.5;
      const halfH = p.h * 0.5;
      let cx = Math.max(halfW + 8, Math.min(w - halfW - 8, sx));
      let cy = Math.max(minY + halfH, Math.min(maxY - halfH, sy));

      // Nudge gently out of an obscuring right-side drawer if near its edge, otherwise hide
      const hitRect = overlapsAnyRect(cx, cy, p.w, p.h, blockerRects, 4);
      if (hitRect) {
        const shiftedLeftX = hitRect.left - halfW - 8;
        if (cx > hitRect.left - halfW && shiftedLeftX >= halfW + 8 && Math.abs(shiftedLeftX - cx) <= 90) {
          cx = shiftedLeftX;
        }
        if (overlapsAnyRect(cx, cy, p.w, p.h, blockerRects, 4)) {
          p.el.style.display = 'none';
          continue;
        }
      }

      p.x = cx;
      p.y = cy;
      visibleList.push(p);
    }

    // Multi-pass 2D AABB collision resolution (vertical + subtle horizontal nudge)
    visibleList.sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const padX = 8;
    const padY = 6;
    for (let iter = 0; iter < 6; iter++) {
      let moved = false;
      for (let i = 0; i < visibleList.length; i++) {
        const a = visibleList[i];
        for (let j = i + 1; j < visibleList.length; j++) {
          const b = visibleList[j];
          const reqX = (a.w + b.w) * 0.5 + padX;
          const reqY = (a.h + b.h) * 0.5 + padY;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (Math.abs(dx) < reqX && Math.abs(dy) < reqY) {
            const overlapY = reqY - Math.abs(dy);
            const dirY = dy >= 0 ? 1 : -1;
            const aMinY = minY + a.h * 0.5;
            const aMaxY = maxY - a.h * 0.5;
            const bMinY = minY + b.h * 0.5;
            const bMaxY = maxY - b.h * 0.5;

            const oldAy = a.y;
            const oldBy = b.y;
            a.y = Math.max(aMinY, Math.min(aMaxY, a.y - dirY * overlapY * 0.45));
            b.y = Math.max(bMinY, Math.min(bMaxY, b.y + dirY * overlapY * 0.55));

            // If vertical space was clamped, gently separate horizontally as well
            const remY = reqY - Math.abs(b.y - a.y);
            if (remY > 1) {
              const dirX = dx >= 0 ? 1 : -1;
              const stepX = Math.min(18, (reqX - Math.abs(dx)) * 0.35);
              a.x = Math.max(a.w * 0.5 + 8, Math.min(w - a.w * 0.5 - 8, a.x - dirX * stepX));
              b.x = Math.max(b.w * 0.5 + 8, Math.min(w - b.w * 0.5 - 8, b.x + dirX * stepX));
            }

            if (a.y !== oldAy || b.y !== oldBy) moved = true;
          }
        }
      }
      if (!moved) break;
    }

    // Final non-overlapping placement pass in landmark priority order
    visibleList.sort((a, b) => a.priority - b.priority);
    const placed = [];
    for (const p of visibleList) {
      p.x = Math.max(p.w * 0.5 + 8, Math.min(w - p.w * 0.5 - 8, p.x));
      p.y = Math.max(minY + p.h * 0.5, Math.min(maxY - p.h * 0.5, p.y));

      if (overlapsAnyRect(p.x, p.y, p.w, p.h, blockerRects, 2)) {
        p.el.style.display = 'none';
        continue;
      }

      let collidesPlaced = false;
      for (const q of placed) {
        if (
          Math.abs(p.x - q.x) < (p.w + q.w) * 0.5 + 4 &&
          Math.abs(p.y - q.y) < (p.h + q.h) * 0.5 + 4
        ) {
          collidesPlaced = true;
          break;
        }
      }
      if (collidesPlaced) {
        p.el.style.display = 'none';
        continue;
      }

      placed.push(p);
      p.el.style.visibility = 'visible';
      p.el.style.display = 'inline-flex';
      p.el.style.left = `${Math.round(p.x)}px`;
      p.el.style.top = `${Math.round(p.y)}px`;
    }
  }

  return {
    setEnabled,
    isEnabled,
    update,
    refreshTranslations,
  };
}

/**
 * High-Res PNG Poster Capture: renders synchronously at 1920..2880px without mutating
 * DOM canvas CSS layout, composites palette gradient + subtle title badge, restores
 * viewport immediately, and triggers PNG download.
 */
export async function capturePosterPng({
  renderer,
  scene,
  camera,
  palette,
  title = "Aria's Pink 3D Skeleton",
  poseName = 'pose',
} = {}) {
  if (!renderer || !scene || !camera) {
    throw new Error('capturePosterPng requires renderer, scene, and camera');
  }

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const w = Math.max(1, Math.round(prevSize.x || window.innerWidth || 1280));
  const h = Math.max(1, Math.round(prevSize.y || window.innerHeight || 720));
  const prevPixelRatio = renderer.getPixelRatio();
  const prevAspect = camera.aspect;

  const posterW = Math.min(2880, Math.max(1920, w * 2));
  const posterH = Math.max(720, Math.round(posterW * (h / w)));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = posterW;
  outCanvas.height = posterH;
  const ctx = outCanvas.getContext('2d');

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(posterW, posterH, false);
    camera.aspect = posterW / posterH;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    const angleRad = (155 * Math.PI) / 180;
    const dx = Math.sin(angleRad) * posterW * 0.5;
    const dy = -Math.cos(angleRad) * posterH * 0.5;
    const grad = ctx.createLinearGradient(
      posterW * 0.5 - dx,
      posterH * 0.5 - dy,
      posterW * 0.5 + dx,
      posterH * 0.5 + dy
    );
    grad.addColorStop(0, palette?.bgTop || '#ffd6eb');
    grad.addColorStop(0.5, palette?.bgMid || '#f7d9ff');
    grad.addColorStop(1, palette?.bgBot || '#dbeafe');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, posterW, posterH);

    ctx.drawImage(renderer.domElement, 0, 0, posterW, posterH);

    const badgePadX = 28;
    const badgeH = 68;
    const margin = 36;
    const labelText = poseName ? `${title} • ${poseName}` : title;
    ctx.font = '800 26px Nunito, -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = ctx.measureText(labelText).width;
    const badgeW = Math.min(posterW - margin * 2, textW + badgePadX * 2);
    const bx = margin;
    const by = posterH - margin - badgeH;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 245, 251, 0.86)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bx, by, badgeW, badgeH, 34);
    } else {
      ctx.rect(bx, by, badgeW, badgeH);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#591c43';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, bx + badgePadX, by + badgeH * 0.5, badgeW - badgePadX * 2);
    ctx.restore();
  } finally {
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  const safePose = String(poseName || 'pose')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'pose';
  const filename = `aria-pink-skeleton-${safePose}.png`;

  const blob = await new Promise((resolve) => {
    if (typeof outCanvas.toBlob === 'function') {
      outCanvas.toBlob((b) => resolve(b), 'image/png');
    } else {
      resolve(null);
    }
  });

  let sizeBytes = 0;
  let url = '';
  if (blob) {
    sizeBytes = blob.size;
    url = URL.createObjectURL(blob);
  } else {
    url = outCanvas.toDataURL('image/png');
    sizeBytes = Math.round((url.length * 3) / 4);
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (blob) {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { width: posterW, height: posterH, sizeBytes };
}
