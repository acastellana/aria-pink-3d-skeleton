// Comprehensive anatomical metadata, kid-friendly names, fun facts,
// multi-segment joint definitions, part-visibility groups, and palettes.

export const REGION_LABELS = {
  skull: 'Skull & Face',
  ear: 'Inner Ear Bones',
  teeth: 'Teeth',
  spine: 'Spine & Back',
  thorax: 'Ribcage & Chest',
  shoulder: 'Shoulder Girdle',
  arm: 'Arms',
  hand: 'Wrists & Hands',
  pelvis: 'Pelvis & Hips',
  leg: 'Legs & Knees',
  foot: 'Ankles & Feet',
  cartilage: 'Cartilage',
};

export const PART_TOGGLES = [
  { key: 'nose', label: 'Nose Cartilage', emoji: '👃', defaultOn: false, desc: 'Soft nasal cartilage at the tip of the nose' },
  { key: 'larynx', label: 'Throat / Voice Box', emoji: '🗣️', defaultOn: false, desc: 'Thyroid & cricoid cartilage in the neck' },
  { key: 'ribCartilage', label: 'Rib Cartilage', emoji: '🫁', defaultOn: true, desc: 'Flexible cartilage joining ribs to breastbone' },
  { key: 'teeth', label: 'Teeth', emoji: '😁', defaultOn: true, desc: 'Upper and lower teeth sets' },
  { key: 'ear', label: 'Tiny Ear Bones', emoji: '👂', defaultOn: true, desc: 'Hammer, anvil & stirrup inside the skull' },
];

export const JOINT_META = {
  pelvis: {
    label: 'Pelvis (Hips Sway)',
    type: 'Center of Gravity',
    emoji: '🦋',
    tip: 'Your pelvis shifts and tilts naturally with every step and dance move!',
    color: '#ff4d94',
    axes: [
      { key: 'x', label: 'Tilt Forward / Back', min: -25, max: 25, default: 0 },
      { key: 'y', label: 'Twist Left / Right', min: -28, max: 28, default: 0 },
      { key: 'z', label: 'Drop Side-to-Side', min: -16, max: 16, default: 0 },
    ],
  },
  lumbar: {
    label: 'Lower Back (L1–L5)',
    type: 'Flexible Chain',
    emoji: '🌈',
    tip: 'Five strong lumbar vertebrae bend and support your whole upper body!',
    color: '#c084fc',
    axes: [
      { key: 'x', label: 'Bend Forward / Back', min: -22, max: 35, default: 0 },
      { key: 'y', label: 'Twist Left / Right', min: -18, max: 18, default: 0 },
      { key: 'z', label: 'Lean Side-to-Side', min: -18, max: 18, default: 0 },
    ],
  },
  thoracic: {
    label: 'Upper Back & Ribcage',
    type: 'Gliding Chain',
    emoji: '🫁',
    tip: 'Your thoracic spine twists gracefully while your ribs guard your heart!',
    color: '#f472b6',
    axes: [
      { key: 'x', label: 'Hunch / Arch Chest', min: -18, max: 22, default: 0 },
      { key: 'y', label: 'Twist Chest', min: -30, max: 30, default: 0 },
      { key: 'z', label: 'Side Bend', min: -16, max: 16, default: 0 },
    ],
  },
  neck: {
    label: 'Neck (C3–C7)',
    type: 'Cervical Chain',
    emoji: '🦒',
    tip: 'Just like a giraffe, you have 7 neck vertebrae!',
    color: '#e879f9',
    axes: [
      { key: 'x', label: 'Look Down / Up', min: -28, max: 28, default: 0 },
      { key: 'y', label: 'Turn Neck', min: -35, max: 35, default: 0 },
      { key: 'z', label: 'Tilt Ear to Shoulder', min: -25, max: 25, default: 0 },
    ],
  },
  head: {
    label: 'Head (Atlas C1)',
    type: 'Pivot / Condyloid',
    emoji: '🧠',
    tip: 'The top bone of your spine lets your head nod "yes" and swivel "no"!',
    color: '#ff66b2',
    axes: [
      { key: 'x', label: 'Nod (Up / Down)', min: -25, max: 25, default: 0 },
      { key: 'y', label: 'Turn (Left / Right)', min: -42, max: 42, default: 0 },
      { key: 'z', label: 'Tilt Side-to-Side', min: -20, max: 20, default: 0 },
    ],
  },
  jaw: {
    label: 'Jaw (TMJ)',
    type: 'Hinge & Gliding',
    emoji: '😁',
    tip: 'Your jawbone is the only movable bone in your face!',
    color: '#ff85c2',
    axes: [
      { key: 'x', label: 'Open / Close Mouth', min: 0, max: 36, default: 0 },
    ],
  },
  shoulderL: {
    label: 'Left Shoulder',
    type: 'Ball-and-Socket',
    emoji: '💪',
    tip: 'Ball-and-socket joints let your arm swing in almost a full circle!',
    color: '#fb7185',
    axes: [
      { key: 'x', label: 'Swing Forward / Back', min: -165, max: 55, default: 0 },
      { key: 'z', label: 'Lift Out to Side', min: -12, max: 165, default: 0 },
      { key: 'y', label: 'Twist Arm', min: -75, max: 75, default: 0 },
    ],
  },
  shoulderR: {
    label: 'Right Shoulder',
    type: 'Ball-and-Socket',
    emoji: '💪',
    tip: 'Ball-and-socket joints let your arm swing in almost a full circle!',
    color: '#f472b6',
    axes: [
      { key: 'x', label: 'Swing Forward / Back', min: -165, max: 55, default: 0 },
      { key: 'z', label: 'Lift Out to Side', min: -165, max: 12, default: 0 },
      { key: 'y', label: 'Twist Arm', min: -75, max: 75, default: 0 },
    ],
  },
  elbowL: {
    label: 'Left Elbow',
    type: 'Hinge Joint',
    emoji: '🦾',
    tip: 'Like a door hinge, your elbow bends forward only—never backward!',
    color: '#e879f9',
    axes: [
      { key: 'x', label: 'Bend Elbow', min: -145, max: 0, default: 0 },
      { key: 'y', label: 'Turn Palm', min: -80, max: 80, default: 0 },
    ],
  },
  elbowR: {
    label: 'Right Elbow',
    type: 'Hinge Joint',
    emoji: '🦾',
    tip: 'Like a door hinge, your elbow bends forward only—never backward!',
    color: '#d946ef',
    axes: [
      { key: 'x', label: 'Bend Elbow', min: -145, max: 0, default: 0 },
      { key: 'y', label: 'Turn Palm', min: -80, max: 80, default: 0 },
    ],
  },
  wristL: {
    label: 'Left Wrist & Hand',
    type: 'Condyloid Joint',
    emoji: '👋',
    tip: 'Eight tiny carpal bones team up so your wrist can wave in every direction!',
    color: '#f9a8d4',
    axes: [
      { key: 'x', label: 'Flex Up / Down', min: -70, max: 70, default: 0 },
      { key: 'z', label: 'Wave Side-to-Side', min: -35, max: 35, default: 0 },
    ],
  },
  wristR: {
    label: 'Right Wrist & Hand',
    type: 'Condyloid Joint',
    emoji: '👋',
    tip: 'Eight tiny carpal bones team up so your wrist can wave in every direction!',
    color: '#fda4af',
    axes: [
      { key: 'x', label: 'Flex Up / Down', min: -70, max: 70, default: 0 },
      { key: 'z', label: 'Wave Side-to-Side', min: -35, max: 35, default: 0 },
    ],
  },
  hipL: {
    label: 'Left Hip',
    type: 'Ball-and-Socket',
    emoji: '🦵',
    tip: 'Your deepest ball-and-socket joint—built super strong for walking and jumping!',
    color: '#ff4d94',
    axes: [
      { key: 'x', label: 'Swing Forward / Back', min: -120, max: 35, default: 0 },
      { key: 'z', label: 'Lift Out to Side', min: -15, max: 55, default: 0 },
      { key: 'y', label: 'Twist Leg', min: -40, max: 40, default: 0 },
    ],
  },
  hipR: {
    label: 'Right Hip',
    type: 'Ball-and-Socket',
    emoji: '🦵',
    tip: 'Your deepest ball-and-socket joint—built super strong for walking and jumping!',
    color: '#ec4899',
    axes: [
      { key: 'x', label: 'Swing Forward / Back', min: -120, max: 35, default: 0 },
      { key: 'z', label: 'Lift Out to Side', min: -55, max: 15, default: 0 },
      { key: 'y', label: 'Twist Leg', min: -40, max: 40, default: 0 },
    ],
  },
  kneeL: {
    label: 'Left Knee',
    type: 'Hinge Joint',
    emoji: '✨',
    tip: 'Protected by the patella (kneecap), your knee bends smoothly backward!',
    color: '#a78bfa',
    axes: [
      { key: 'x', label: 'Bend Knee', min: 0, max: 138, default: 0 },
    ],
  },
  kneeR: {
    label: 'Right Knee',
    type: 'Hinge Joint',
    emoji: '✨',
    tip: 'Protected by the patella (kneecap), your knee bends smoothly backward!',
    color: '#c084fc',
    axes: [
      { key: 'x', label: 'Bend Knee', min: 0, max: 138, default: 0 },
    ],
  },
  ankleL: {
    label: 'Left Ankle & Foot',
    type: 'Hinge Joint',
    emoji: '🩰',
    tip: 'Point your toes like a ballerina or flex them up toward your shin!',
    color: '#fb923c',
    axes: [
      { key: 'x', label: 'Point / Flex Foot', min: -25, max: 50, default: 0 },
      { key: 'z', label: 'Tilt Ankle', min: -20, max: 20, default: 0 },
    ],
  },
  ankleR: {
    label: 'Right Ankle & Foot',
    type: 'Hinge Joint',
    emoji: '🩰',
    tip: 'Point your toes like a ballerina or flex them up toward your shin!',
    color: '#fdba74',
    axes: [
      { key: 'x', label: 'Point / Flex Foot', min: -25, max: 50, default: 0 },
      { key: 'z', label: 'Tilt Ankle', min: -20, max: 20, default: 0 },
    ],
  },
};

export function cleanBaseName(rawName) {
  let side = null;
  let base = rawName.trim();
  if (base.endsWith('.l')) {
    side = 'Left';
    base = base.slice(0, -2);
  } else if (base.endsWith('.r')) {
    side = 'Right';
    base = base.slice(0, -2);
  }
  return { base, side, raw: rawName };
}

export function classifyBone(rawName) {
  const { base, side } = cleanBaseName(rawName);
  const b = base.toLowerCase();
  const sideKey = side === 'Left' ? 'L' : side === 'Right' ? 'R' : '';

  let region = 'skull';
  let subGroup = null;
  let common = base;
  let fact = 'Every bone in your body is living tissue that keeps growing stronger when you move and play!';
  let joint = null;

  // Inner ear
  if (b === 'incus' || b === 'malleus' || b === 'stapes') {
    region = 'ear';
    subGroup = 'ear';
    joint = 'head';
    if (b === 'malleus') {
      common = 'Hammer Bone (Ear)';
      fact = 'The Malleus is shaped like a tiny hammer and helps send sound vibrations into your inner ear!';
    } else if (b === 'incus') {
      common = 'Anvil Bone (Ear)';
      fact = 'The Incus passes sound vibrations from the hammer bone to the tiny stirrup bone.';
    } else {
      common = 'Stirrup Bone (Ear)';
      fact = 'The Stapes is the smallest bone in the entire human body—smaller than a grain of rice!';
    }
  }
  // Teeth
  else if (b.includes('incisor') || b.includes('canine') || b.includes('premolar') || b.includes('molar')) {
    region = 'teeth';
    subGroup = 'teeth';
    joint = b.startsWith('lower') ? 'jaw' : 'head';
    if (b.includes('incisor')) {
      common = (b.startsWith('upper') ? 'Upper ' : 'Lower ') + 'Front Tooth (Incisor)';
      fact = 'Incisors have sharp edges designed for taking crisp bites of apples and snacks!';
    } else if (b.includes('canine')) {
      common = (b.startsWith('upper') ? 'Upper ' : 'Lower ') + 'Canine Tooth';
      fact = 'Canines are pointed teeth that help grip and tear food.';
    } else if (b.includes('premolar')) {
      common = (b.startsWith('upper') ? 'Upper ' : 'Lower ') + 'Premolar Tooth';
      fact = 'Premolars sit between your canines and molars to start grinding food down.';
    } else {
      common = (b.startsWith('upper') ? 'Upper ' : 'Lower ') + 'Molar Tooth';
      fact = 'Molars are wide, strong teeth at the back that crush and grind food smoothly.';
    }
  }
  // Feet
  else if (b.includes('of foot') || b.includes('metatarsal') || b === 'calcaneus' || b === 'talus' || b === 'navicular bone' || b === 'cuboid bone' || (!b.includes('cartilage') && b.includes('cuneiform'))) {
    region = 'foot';
    joint = sideKey ? 'ankle' + sideKey : null;
    if (b === 'calcaneus') {
      common = 'Heel Bone';
      fact = 'Your heel bone is the biggest bone in your foot and absorbs shock every time you jump or run!';
    } else if (b === 'talus') {
      common = 'Ankle Bone';
      fact = 'The Talus connects your shinbone to your foot so your ankle can point and flex like a dancer!';
    } else if (b.includes('metatarsal')) {
      common = 'Mid-Foot Arch Bone';
      fact = 'Five metatarsal bones form the springy arch of your foot that helps you push off the ground.';
    } else if (b.includes('phalanx')) {
      common = 'Toe Bone';
      fact = 'Your toes give you balance and grip when you walk, run, and stand on tiptoe!';
    } else if (b.includes('sesamoid')) {
      common = 'Sesamoid Foot Bone';
      fact = 'Tiny pebble-shaped bones tucked inside tendons to help your big toe push off smoothly!';
    } else {
      common = 'Tarsal (Ankle Arch) Bone';
      fact = 'Tarsal bones lock together like a 3D puzzle to support your whole body weight!';
    }
  }
  // Legs
  else if (b === 'femur' || b === 'tibia' || b === 'fibula' || b === 'patella') {
    region = 'leg';
    if (b === 'femur') {
      common = 'Thigh Bone';
      joint = sideKey ? 'hip' + sideKey : null;
      fact = 'The Femur is the longest, strongest, and heaviest bone in the entire human body!';
    } else if (b === 'patella') {
      common = 'Kneecap';
      joint = sideKey ? 'knee' + sideKey : null;
      fact = 'Your kneecap is a shield-shaped bone that protects your knee joint and helps you kick!';
    } else if (b === 'tibia') {
      common = 'Shinbone';
      joint = sideKey ? 'knee' + sideKey : null;
      fact = 'The Tibia carries almost all the weight of your lower leg right down to your ankle.';
    } else {
      common = 'Calf Bone (Lower Leg)';
      joint = sideKey ? 'knee' + sideKey : null;
      fact = 'The Fibula runs alongside your shinbone and keeps your ankle super steady!';
    }
  }
  // Pelvis
  else if (b === 'hip bone') {
    region = 'pelvis';
    joint = 'pelvis';
    common = 'Hip Bone (Pelvis)';
    fact = 'Your two hip bones form a strong butterfly-shaped bowl that protects your belly and holds your legs!';
  }
  // Hands
  else if (
    b.includes('of hand') || b.includes('metacarpal') ||
    ['capitate bone', 'hamate bone', 'lunate bone', 'pisiform bone', 'scaphoid bone', 'trapezium bone', 'trapezoid bone', 'triquetrum bone'].includes(b)
  ) {
    region = 'hand';
    joint = sideKey ? 'wrist' + sideKey : null;
    if (b.includes('metacarpal')) {
      common = 'Palm Bone';
      fact = 'Five metacarpal bones fan out inside the palm of your hand—feel them on the back of your hand!';
    } else if (b.includes('distal phalanx')) {
      common = 'Fingertip Bone';
      fact = 'These tiny bones sit right underneath your fingernails and help you pick up small treasures!';
    } else if (b.includes('middle phalanx')) {
      common = 'Middle Finger Bone';
      fact = 'Every finger has three bones—except your thumb, which only has two!';
    } else if (b.includes('proximal phalanx')) {
      common = 'Base Finger Bone';
      fact = 'These bones connect your fingers to your knuckles so you can wave, draw, and hug!';
    } else {
      common = 'Wrist Bone (Carpal)';
      fact = 'Each wrist has 8 tiny puzzle bones called carpals that glide together smoothly!';
    }
  }
  // Arms
  else if (b === 'humerus' || b === 'radius' || b === 'ulna') {
    region = 'arm';
    if (b === 'humerus') {
      common = 'Upper Arm Bone';
      joint = sideKey ? 'shoulder' + sideKey : null;
      fact = 'People call the nerve near the bottom of the Humerus the "funny bone" because it tingles—humorous!';
    } else if (b === 'radius') {
      common = 'Thumb-Side Forearm Bone';
      joint = sideKey ? 'elbow' + sideKey : null;
      fact = 'The Radius flips right over the Ulna whenever you turn your palm up or down!';
    } else {
      common = 'Pinky-Side Forearm Bone';
      joint = sideKey ? 'elbow' + sideKey : null;
      fact = 'The Ulna forms the sharp bony point of your elbow and locks in like a hinge!';
    }
  }
  // Shoulders
  else if (b === 'clavicle' || b === 'scapula') {
    region = 'shoulder';
    joint = 'thoracic';
    if (b === 'clavicle') {
      common = 'Collarbone';
      fact = 'You can feel your S-shaped collarbone right under your neck—it keeps your shoulders wide and proud!';
    } else {
      common = 'Shoulder Blade';
      fact = 'Your Scapula is a flat triangular bone that glides across your back when you reach for the sky!';
    }
  }
  // Spine
  else if (b.includes('vertebra') || b.includes('atlas') || b.includes('axis') || b === 'sacrum' || b === 'coccyx') {
    region = 'spine';
    if (b.includes('atlas')) {
      common = 'Top Neck Bone (C1)';
      joint = 'head';
      fact = 'Named after the Greek giant who held up the sky, the Atlas holds up your entire head!';
    } else if (b.includes('axis')) {
      common = 'Second Neck Bone (C2)';
      joint = 'head';
      fact = 'The Axis has a special little peg so your head can swivel left and right to say "no"!';
    } else if (b.includes('c3') || b.includes('c4') || b.includes('c5') || b.includes('c6') || b.includes('c7')) {
      common = 'Neck Spine Bone';
      joint = 'neck';
      fact = 'You have 7 neck (cervical) vertebrae—the exact same number as a giraffe!';
    } else if (b.includes('vertebra t')) {
      common = 'Upper Back Spine Bone';
      joint = 'thoracic';
      fact = 'Your 12 thoracic vertebrae hold onto your ribs like a rainbow spine ladder!';
    } else if (b.includes('vertebra l')) {
      common = 'Lower Back Spine Bone';
      joint = 'lumbar';
      fact = 'Your 5 lumbar vertebrae are extra big and strong to carry the weight of your upper body!';
    } else if (b === 'sacrum') {
      common = 'Triangle Spine Base';
      joint = 'pelvis';
      fact = 'Five bones fuse together to form the shield-shaped Sacrum between your hips!';
    } else {
      common = 'Tailbone';
      joint = 'pelvis';
      fact = 'The Coccyx is the very tip of your spine—a tiny curved bone you sit gently on!';
    }
  }
  // Thorax / Ribs / Sternum
  else if (b.includes('rib') || b.includes('sternum') || b.includes('xiphoid') || b.includes('manubrium')) {
    const isCostal = b.includes('cartilage');
    region = isCostal ? 'cartilage' : 'thorax';
    if (isCostal) subGroup = 'ribCartilage';
    joint = 'thoracic';
    if (isCostal) {
      common = 'Springy Rib Cartilage';
      fact = 'Flexible cartilage lets your ribcage expand outward every time you take a big deep breath!';
    } else if (b.includes('rib')) {
      common = base;
      fact = 'You have 12 pairs of ribs (24 total!) curving around to hug and protect your heart and lungs!';
    } else if (b.includes('manubrium')) {
      common = 'Top of Breastbone';
      fact = 'The Manubrium looks like a tiny necktie knot at the top of your chest!';
    } else if (b.includes('body of sternum')) {
      common = 'Breastbone';
      fact = 'Your Sternum sits right in the middle of your chest to guard your heart!';
    } else {
      common = 'Tip of Breastbone';
      fact = 'The Xiphoid process is the tiny pointed tail at the bottom of your breastbone.';
    }
  }
  // Non-bone cartilages (NOSE & LARYNX — toggleable!)
  else if (b.includes('cartilage')) {
    region = 'cartilage';
    if (b.includes('nasal') || b.includes('alar')) {
      subGroup = 'nose';
      joint = 'head';
      common = base;
      fact = 'This soft cartilage shapes the flexible tip of your nose—you can hide it in the Layers tab for a classic skull!';
    } else {
      subGroup = 'larynx';
      joint = 'neck';
      common = base;
      fact = 'Cartilage in your throat forms your voice box (larynx) so you can talk and sing!';
    }
  }
  // Skull & Face
  else {
    region = 'skull';
    if (b === 'mandible') {
      common = 'Jawbone';
      joint = 'jaw';
      fact = 'The Mandible is the strongest bone in your face—and the only skull bone that moves when you talk or smile!';
    } else if (b === 'frontal bone') {
      common = 'Forehead Bone';
      joint = 'head';
      fact = 'Your Frontal bone forms your smooth forehead and the tops of your eye sockets!';
    } else if (b === 'parietal bone') {
      common = 'Top-Side Skull Bone';
      joint = 'head';
      fact = 'Two curved Parietal bones meet at the top like a helmet to protect your brain!';
    } else if (b === 'occipital bone') {
      common = 'Back of Skull';
      joint = 'head';
      fact = 'The Occipital bone cradles the back of your brain where you process everything you see!';
    } else if (b === 'temporal bone') {
      common = 'Side Skull Bone (Near Ear)';
      joint = 'head';
      fact = 'Your Temporal bones house the tiny tunnels and bones of your ears!';
    } else if (b === 'zygomatic bone') {
      common = 'Cheekbone';
      joint = 'head';
      fact = 'Your Zygomatic bones give your cheeks their cute shape!';
    } else if (b === 'maxilla') {
      common = 'Upper Jaw Bone';
      joint = 'head';
      fact = 'Your Maxilla holds all your upper teeth and shapes the bottom of your nose!';
    } else if (b === 'nasal bone') {
      common = 'Bridge of Nose';
      joint = 'head';
      fact = 'Two tiny Nasal bones form the hard bony bridge at the top of your nose!';
    } else if (b === 'hyoid bone') {
      common = 'Neck Float Bone';
      joint = 'neck';
      fact = 'The Hyoid is the only bone in your body that doesn’t touch any other bone—it helps you speak and sing!';
    } else {
      joint = 'head';
      common = base;
      fact = 'Your skull is made of 22 fitted bones that protect your amazing brain!';
    }
  }

  return {
    raw: rawName,
    base,
    side,
    displayName: side ? `${base} (${side})` : base,
    commonName: side ? `${common} (${side})` : common,
    region,
    regionLabel: REGION_LABELS[region] || 'Skeleton',
    subGroup,
    joint,
    fact,
  };
}

// Color palettes!
export const PALETTES = {
  rosyRealistic: {
    label: 'Rosy Anatomy',
    bgTop: '#f8e6ef',
    bgMid: '#eedaf5',
    bgBot: '#e3e8fb',
    pedestal: '#e298bc',
    swatches: ['#f5dfe7', '#e8b4c8', '#d9a4c9', '#c997c6'],
    colorFor(info) {
      if (info.region === 'teeth') return '#faf7f4';
      if (info.region === 'ear') return '#e8c488';
      if (info.region === 'cartilage') return '#d4a3bc';
      const map = {
        skull: '#f3e1e8',
        spine: '#ebd0dc',
        thorax: '#f2dbe4',
        shoulder: '#e9c3d4',
        arm: '#eed2df',
        hand: '#e5b9cf',
        pelvis: '#e4b8ce',
        leg: '#eed3df',
        foot: '#e2b6cc',
      };
      return map[info.region] || '#f0dce5';
    },
  },
  cottonCandy: {
    label: 'Cotton Candy',
    bgTop: '#ffd6eb',
    bgMid: '#f7d9ff',
    bgBot: '#dbeafe',
    pedestal: '#ff85c2',
    swatches: ['#ff5ca8', '#ffa6d1', '#c084fc', '#fde047'],
    colorFor(info, idx) {
      const b = info.base.toLowerCase();
      if (info.region === 'teeth') return '#fff8fb';
      if (info.region === 'ear') return '#f4d35e';
      if (info.region === 'cartilage') return '#f4b0c5';
      if (info.region === 'skull') {
        if (b === 'mandible') return '#ef7aa6';
        if (b === 'frontal bone') return '#f5b3cf';
        if (b.includes('parietal')) return '#dbb9f5';
        if (b.includes('occipital')) return '#cfaef0';
        if (b.includes('temporal')) return '#f3b7c8';
        if (b.includes('zygomatic')) return '#ee8ca3';
        if (b.includes('maxilla')) return '#f7c5d3';
        if (b.includes('nasal')) return '#f19bb1';
        if (b.includes('hyoid')) return '#f3d98b';
        return '#f1b1cf';
      }
      if (info.region === 'spine') {
        const spineRain = [
          '#ea6a9d', '#ed80aa', '#f194b4', '#f4a9bd', '#f4b7ab',
          '#f2c5a6', '#f0d1ad', '#e8a8c9', '#df88c4', '#cf8ee6',
          '#c2a0ec', '#b49ee8', '#a0a6e8', '#96b9ea', '#94c7ea',
        ];
        if (b.includes('atlas')) return '#e55c92';
        if (b.includes('axis')) return '#ea6c9e';
        if (b.includes('sacrum')) return '#b894df';
        if (b.includes('coccyx')) return '#dc87bc';
        const num = parseInt(b.replace(/\D/g, ''), 10) || 1;
        if (b.includes('vertebra c')) return spineRain[num % 4];
        if (b.includes('vertebra t')) return spineRain[3 + (num % 8)];
        if (b.includes('vertebra l')) return spineRain[10 + (num % 4)];
        return spineRain[idx % spineRain.length];
      }
      if (info.region === 'thorax') {
        if (b.includes('sternum') || b.includes('manubrium') || b.includes('xiphoid')) return '#e96d9e';
        const ribColors = ['#ef9ec0', '#f3b2ce', '#f2b7ae', '#f3c3b5', '#e5a3c4', '#dca3d4', '#ec90ad'];
        return ribColors[idx % ribColors.length];
      }
      if (info.region === 'shoulder') {
        return b === 'clavicle' ? '#ea8598' : '#e592bd';
      }
      if (info.region === 'arm') {
        if (b === 'humerus') return '#ee8eb8';
        if (b === 'radius') return '#be9be6';
        return '#d494df';
      }
      if (info.region === 'hand') {
        if (b.includes('distal')) return '#e5669a';
        if (b.includes('middle')) return '#e68bb8';
        if (b.includes('proximal')) return '#bf9be6';
        if (b.includes('metacarpal')) return '#eda1b6';
        return '#e899be';
      }
      if (info.region === 'pelvis') return '#e36399';
      if (info.region === 'leg') {
        if (b === 'femur') return '#ea82ae';
        if (b === 'patella') return '#eed472';
        if (b === 'tibia') return '#a995e3';
        return '#eb9fb2';
      }
      if (info.region === 'foot') {
        if (b === 'calcaneus') return '#e678a5';
        if (b === 'talus') return '#cf8de0';
        if (b.includes('metatarsal')) return '#ee9ac0';
        return '#dfa3cf';
      }
      return '#f1a8c9';
    },
  },
  sakuraPink: {
    label: 'Sakura Pink',
    bgTop: '#ffe4ef',
    bgMid: '#ffc2dc',
    bgBot: '#fff0f6',
    pedestal: '#ff5c97',
    swatches: ['#d63384', '#ef6ca3', '#f5a3c5', '#ffd6e7'],
    colorFor(info) {
      if (info.region === 'teeth') return '#fffcfb';
      if (info.region === 'ear') return '#ffd6e7';
      const map = {
        skull: '#f4c2d5',
        spine: '#e47ba7',
        thorax: '#ec9bc0',
        shoulder: '#e06798',
        arm: '#efadc9',
        hand: '#d9558d',
        pelvis: '#c8427b',
        leg: '#eb8ab4',
        foot: '#e26fa0',
        cartilage: '#f7d1e3',
      };
      return map[info.region] || '#f0adc9';
    },
  },
  rainbow: {
    label: 'Pastel Rainbow',
    bgTop: '#ffe5ec',
    bgMid: '#e9d5ff',
    bgBot: '#cffafe',
    pedestal: '#c084fc',
    swatches: ['#f090bc', '#f2bd88', '#90dfa9', '#88cdf2'],
    colorFor(info) {
      if (info.region === 'teeth') return '#fffdf9';
      if (info.region === 'ear') return '#f2d96b';
      const map = {
        skull: '#ef9bc1',
        spine: '#ad94ec',
        thorax: '#f2bd88',
        shoulder: '#efa8cb',
        arm: '#8ecae6',
        hand: '#95dba9',
        pelvis: '#e483b3',
        leg: '#be9be6',
        foot: '#f1d675',
        cartilage: '#a3e2d8',
      };
      return map[info.region] || '#efa8cb';
    },
  },
};

export const POSES = {
  neutral: { label: 'Natural Stand', emoji: '🧍' },
  wave: { label: 'Wave Hi!', emoji: '👋' },
  walk: { label: 'Walk', emoji: '🚶' },
  dance: { label: 'Dance!', emoji: '💃' },
  squat: { label: 'Squat', emoji: '🏋️' },
  jump: { label: 'Jump!', emoji: '⭐' },
  cheese: { label: 'Say Cheese', emoji: '😁' },
  breathe: { label: 'Breathe', emoji: '🫁' },
};

// Individual finger & toe curl metadata (matches skeletal.glb phalanx names)
export const DIGIT_META = {
  hands: [
    { digit: 1, key: 'thumb', word: 'first', label: 'Thumb', emoji: '👍', min: 0, max: 90, default: 0 },
    { digit: 2, key: 'index', word: 'second', label: 'Index', emoji: '☝️', min: 0, max: 90, default: 0 },
    { digit: 3, key: 'middle', word: 'third', label: 'Middle', emoji: '🖐️', min: 0, max: 90, default: 0 },
    { digit: 4, key: 'ring', word: 'fourth', label: 'Ring', emoji: '💍', min: 0, max: 90, default: 0 },
    { digit: 5, key: 'pinky', word: 'fifth', label: 'Pinky', emoji: '🤙', min: 0, max: 90, default: 0 },
  ],
  feet: [
    { digit: 1, key: 'bigToe', word: 'first', label: 'Big Toe', emoji: '🦶', min: -15, max: 65, default: 0 },
    { digit: 2, key: 'toe2', word: 'second', label: '2nd Toe', emoji: '🦶', min: -15, max: 65, default: 0 },
    { digit: 3, key: 'toe3', word: 'third', label: '3rd Toe', emoji: '🦶', min: -15, max: 65, default: 0 },
    { digit: 4, key: 'toe4', word: 'fourth', label: '4th Toe', emoji: '🦶', min: -15, max: 65, default: 0 },
    { digit: 5, key: 'toe5', word: 'fifth', label: 'Pinky Toe', emoji: '🦶', min: -15, max: 65, default: 0 },
  ],
  presets: [
    { key: 'fist', emoji: '✊', label: 'Make a Fist' },
    { key: 'fingerWave', emoji: '🖐️', label: 'Finger Wave' },
    { key: 'pointToes', emoji: '🩰', label: 'Point Toes' },
    { key: 'relaxDigits', emoji: '🌸', label: 'Relax' },
  ],
};

// 26 major visible bones for "Find the Bone!" Quiz (verified lowercase clean base names in skeletal.glb)
export const QUIZ_BONE_BASES = [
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

// 16 major landmark bones for floating 3D Name Labels / Pins
export const PIN_BONE_BASES = [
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

// 7 sequential stops for "Show Me!" Guided Mini-Tour
export const TOUR_STOPS = [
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
