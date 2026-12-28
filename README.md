# Aria's Pink 3D Skeleton ✨

An interactive, pink and colorful 3D human skeleton and full-body anatomy explorer built with **Three.js** ES modules and real open-source **Z-Anatomy** medical models — designed for curious kids (and grown-ups!) to explore, learn, and play in **English, Catalan, Spanish, and Russian**.

## Features

- **277 Real Human Bones + All 7 Z-Anatomy Body Systems**:
  - Toggle **Bones**, **Ligaments & Discs** (`joints.glb`), **Muscles** (`muscular.glb`), **Internal Organs** (`visceral.glb`), **Blood Vessels** (`cardiovascular.glb`), **Brain & Nerves** (`nervous.glb`), and **Lymphatic System** (`lymphatic.glb`).
  - Smooth cross-joint vertex skinning (`THREE.SkinnedMesh`) keeps arteries, veins, nerves, muscles, and lymphatics bending cleanly inside every limb across poses.
  - Toggle **X-Ray** mode, hide/show specific parts (**Nose Cartilage** and **Throat / Voice Box** hidden by default for a clean classic skull, plus **Rib Cartilage**, **Teeth**, **Tiny Ear Bones**, body regions, or any individual bone), and **Sparkle Spread**.
  - **Female / Male** toggle with equal standing height, anatomical pelvis/thorax proportion differences, and automatic filtering of male-only structures in `♀ Female` mode.
- **Pink & Colorful Palettes**:
  - Switch between **Cotton Candy**, **Sakura Pink**, **Rosy Anatomy**, and **Pastel Rainbow**, with **Natural Bone** (procedural organic grain) or **Glossy Pearl** finishes.
- **Realistic Multi-Segment Movement & Choreography**:
  - 3-segment spine (`pelvis` → `lumbar` → `thoracic` → `neck` → `head` → `jaw`), articulated limbs, and **individual finger & toe curls** (`Fist`, `Finger Wave`, `Point Toes`, `Relax`).
  - Poses & animations: **Natural Stand**, **Wave Hi!**, **Walk** (contrapposto gait), **Dance!** (5-phrase, 20-beat choreographed disco routine with 360° pirouette spin, arm wave, shoulder shimmy, star jump, jazz hands, and beat-synced disco pedestal lights!), **Squat**, **Jump!**, **Say Cheese**, and **Breathe**.
  - **Slow-Mo “How It Bends” Joint View** with 3D range-of-motion arc arrows.
  - **Drag-to-Pose Mode** with 2-bone analytical IK for mouse and single-finger tablet/iPad touch.
  - Live ticking joint angle readouts, **Pause/Play**, and **Motion Speed**.
- **Live Animated Body Systems**:
  - **Beating Heart** with physiological *lub-dub* double-beat & **Heart Rate** slider (`50–150 BPM`).
  - **Breathing Lungs** synced with the ribcage.
  - **Food Journey** (esophagus → churning stomach → intestines).
  - **Brain Signals** (rainbow nerve sparkles from brain → spinal cord → target hand/foot).
  - **Blood Flow Pulses** (arterial pink & venous purple instanced blood cells).
  - **Pipi / Urinary Flow** (kidneys → ureters → filling bladder → droplet stream).
- **Games, Voice & Cute Polish**:
  - **“Find the Bone!” Quiz Game** with sparkles, confetti, and saved score/streak.
  - **🔊 Speak** read-aloud button using the browser's built-in `speechSynthesis` API.
  - **“Show Me!” Guided Mini-Tour** across 7 stops (*Skull → Spine → Heart → Ribcage → Pelvis → Hands → Feet*).
  - **Floating 3D Name Labels / Pins** on 16 major landmark bones.
  - **High-Res Poster PNG** download button & inline pink bone favicon.
  - **Full `localStorage` persistence** across refreshes.
  - **4 Languages**: English (`EN`), Catalan (`CA`), Spanish (`ES`), and Russian (`RU`).

## Quick Start

```bash
npm install
npm start
```

Then open [http://localhost:8765](http://localhost:8765) in a modern browser.

*(No bundler or build step required — pure HTML, CSS, and Three.js ES modules loaded via import map.)*

## Verification & Tests

The automated end-to-end suites use **Playwright** and local **Google Chrome**:

```bash
python3.13 tests/verify_aria.py
python3.13 tests/test_gate2_regressions.py
```

## License & Attribution

- **Application source code**: Licensed under the **MIT License** — see [LICENSE](LICENSE).
- **3D anatomical models (`*.glb`), libraries & fonts**: Retain their upstream licenses (including **BodyParts3D CC-BY-SA 2.1 Japan** and **Z-Anatomy CC-BY-SA 4.0**) — see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for complete attribution details.
