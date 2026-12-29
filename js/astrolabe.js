import * as THREE from './vendor/three-0.170.0.module.min.js';

// Where the two gimbals come to rest, in radians: one figure per wish, in order.
const POSES = [[0.62, -0.5], [-0.5, 0.74], [0.4, 0.46], [-0.7, -0.62]];
const WAITING_POSE = [0.54, 0.6];

// World units. Every ring fits inside the hollow of the next one, so the gimbals
// can swing right round without ever touching each other.
const VIEW = 2.95; // half of what the canvas shows
const DISTANCE = 13;
const LIMB = [1.9, 2.46];
const SLIDER = [1.92, 2.04];
const MIDDLE = [1.57, 1.77];
const INNER = [1.29, 1.45];
const STATION = 2.27; // distance of the four stars, see --reach in style.css
const MEDALLION = 0.5;
const FULL_TURN = Math.PI * 2;

const MONTHS = ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'];
const HOURS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const TONES = {
  brass: { base: [190, 158, 112], bright: [224, 196, 150], dark: [118, 84, 54], bloom: [96, 132, 116], cut: [30, 19, 12] },
  steel: { base: [104, 134, 158], bright: [142, 170, 190], dark: [62, 86, 108], bloom: [124, 110, 96], cut: [14, 22, 32] },
  // Same strokes, read as matter: red is relief, green roughness, blue metalness.
  surface: { base: [190, 122, 255], bright: [200, 88, 255], dark: [176, 180, 240], bloom: [160, 230, 130], cut: [30, 225, 170] }
};

const mix = (a, b, t) => a + (b - a) * t;
const shortestTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const quarterTurns = (index) => index * Math.PI / 2;

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/**
 * The eight-ray star printed on the letter, cut like a gem: each ray has a lit
 * and a shaded side. `color` carries the same two tones for unlit materials.
 */
export function makeFacetedStar(radius, height) {
  const outline = Array.from({ length: 16 }, (_, index) => {
    const reach = radius * (index % 2 ? 0.2 : (index % 4 ? 0.66 : 1));
    const angle = index * Math.PI / 8;
    return [Math.sin(angle) * reach, Math.cos(angle) * reach, 0];
  });
  const positions = [];
  const colors = [];
  outline.forEach((point, index) => {
    positions.push(0, 0, height, ...outline[(index + 1) % 16], ...point);
    colors.push(...Array(9).fill(index % 2 ? 1 : 0.5));
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Half a compass needle: a long lozenge with a raised spine.
function makeBlade(length, width, shoulder, height) {
  const tip = [0, length, 0];
  const root = [0, 0, 0];
  const left = [-width, shoulder, 0];
  const right = [width, shoulder, 0];
  const spine = [0, shoulder, height];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    tip, left, spine, tip, spine, right, root, spine, left, root, right, spine
  ].flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// A flat metal ring with chamfered edges, facing the viewer. On both faces u
// runs clockwise from the top and v from the inner to the outer edge, so that an
// engraving also reads the right way round once the ring has turned over.
function makeBand([inner, outer], depth) {
  const half = depth / 2;
  const cut = Math.min(depth, outer - inner) * 0.2;
  const corners = [
    [inner, half - cut], [inner, cut - half], [inner + cut, -half], [outer - cut, -half],
    [outer, cut - half], [outer, half - cut], [outer - cut, half], [inner + cut, half]
  ];
  // Every corner is doubled to keep the edges sharp.
  const profile = corners.flatMap((corner, index) => [corner, corners[(index + 1) % 8]])
    .map(([x, y]) => new THREE.Vector2(x, y));
  const geometry = new THREE.LatheGeometry(profile, 160);
  const across = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    const corner = index % 16;
    const behind = corner === 12 || corner === 13;
    uv.setXY(index, behind ? 1 - uv.getX(index) : uv.getX(index), across[corner]);
  }
  return geometry.rotateX(-Math.PI / 2);
}

// Old metal: clouds of tarnish, traces of rubbing along the ring, dirt in the
// corners, then the engraving. Painted once as colour, once as `matter`.
function paintBand(matter, metal, [inner, outer], width, engrave) {
  const height = Math.round(width * (outer - inner) / (Math.PI * (inner + outer)));
  const tone = TONES[matter ? 'surface' : metal];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // Always the same seed: both paintings must fall on the same spots.
  const random = seeded(20270101);
  const ink = (name, alpha = 1) => `rgba(${tone[name]},${alpha})`;

  // Clouds are soft: a canvas eight times smaller does as well, far faster.
  const haze = document.createElement('canvas');
  haze.width = width / 8;
  haze.height = Math.max(8, Math.round(height / 8));
  const mist = haze.getContext('2d');
  mist.fillStyle = ink('base');
  mist.fillRect(0, 0, haze.width, haze.height);
  for (let index = 0; index < 150; index += 1) {
    const name = ['dark', 'dark', 'bright', 'bright', 'bloom'][Math.floor(random() * 5)];
    const x = random() * haze.width;
    const y = random() * haze.height;
    const radius = haze.height * (0.25 + random() * 0.9);
    const cloud = mist.createRadialGradient(0, 0, 0, 0, 0, radius);
    cloud.addColorStop(0, ink(name, 0.16 + random() * 0.46));
    cloud.addColorStop(1, ink(name, 0));
    mist.fillStyle = cloud;
    // Painted again on the other side when it crosses the seam.
    [0, x < radius * 2.6 ? haze.width : -haze.width].forEach((shift) => {
      mist.setTransform(2.6, 0, 0, 0.7, x + shift, y);
      mist.fillRect(-radius, -radius, radius * 2, radius * 2);
    });
  }
  ctx.drawImage(haze, 0, 0, width, height);

  for (let index = 0; index < 420; index += 1) {
    ctx.fillStyle = ink(random() < 0.6 ? 'bright' : 'dark', 0.08 + random() * 0.22);
    ctx.fillRect(random() * width, random() * height, width * (0.004 + random() * 0.03), 1);
  }

  const dirt = ctx.createLinearGradient(0, 0, 0, height);
  dirt.addColorStop(0, ink('dark', 0.7));
  dirt.addColorStop(0.14, ink('dark', 0));
  dirt.addColorStop(0.86, ink('dark', 0));
  dirt.addColorStop(1, ink('dark', 0.7));
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = ink('cut');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  engrave?.(ctx, width, height);
  return canvas;
}

const across = (height, v) => (1 - v) * height;
const engraveCircle = (ctx, width, height, v, weight = 2) => {
  ctx.fillRect(0, across(height, v) - weight / 2, width, weight);
};
// Ticks hang from the line at `v`; `lengthOf` gives the share of the band they cross.
const engraveTicks = (ctx, width, height, count, v, lengthOf, weight = 3) => {
  for (let index = 0; index < count; index += 1) {
    ctx.fillRect(((index + 0.5) / count) * width - weight / 2, across(height, v), weight, lengthOf(index) * height);
  }
};
const engraveWords = (ctx, width, height, words, v, size) => {
  ctx.font = `400 ${Math.round(size * height)}px "Instrument Serif", Georgia, serif`;
  words.forEach((word, index) => ctx.fillText(word, ((index + 0.5) / words.length) * width, across(height, v)));
};

const paintName = (word, width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.font = `400 ${Math.round(height * 0.68)}px "Instrument Serif", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(word, width / 2, height / 2);
  return canvas;
};

// Azimuths clockwise. No 000: it would sit on the seam, under the first star.
const engraveLimb = (ctx, width, height) => {
  engraveCircle(ctx, width, height, 0.94, 3);
  engraveCircle(ctx, width, height, 0.66);
  engraveCircle(ctx, width, height, 0.31);
  for (let degree = 0; degree < 360; degree += 1) {
    const length = degree % 10 === 0 ? 0.28 : (degree % 5 === 0 ? 0.2 : 0.12);
    ctx.fillRect((degree / 360) * width - 1.5, across(height, 0.94), 3, length * height);
  }
  ctx.font = `400 ${Math.round(height * 0.29)}px "Instrument Serif", Georgia, serif`;
  for (let degree = 10; degree < 360; degree += 10) {
    ctx.fillText(String(degree).padStart(3, '0'), (degree / 360) * width, across(height, 0.48));
  }
};
const engraveSlider = (ctx, width, height) => {
  engraveTicks(ctx, width, height, 180, 0.94, (index) => (index % 5 === 2 ? 0.7 : 0.4));
};
const engraveMonths = (ctx, width, height) => {
  engraveCircle(ctx, width, height, 0.93);
  engraveCircle(ctx, width, height, 0.7);
  engraveCircle(ctx, width, height, 0.08);
  engraveTicks(ctx, width, height, 180, 0.93, (index) => (index % 15 === 7 ? 0.85 : 0.23));
  ctx.save();
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(height * 0.08)}px`;
  engraveWords(ctx, width, height, MONTHS, 0.38, 0.46);
  ctx.restore();
};
const engraveHours = (ctx, width, height) => {
  engraveCircle(ctx, width, height, 0.92);
  engraveCircle(ctx, width, height, 0.08);
  engraveTicks(ctx, width, height, 96, 0.92, (index) => (index % 4 === 2 ? 0 : 0.16));
  engraveWords(ctx, width, height, [...HOURS, ...HOURS], 0.44, 0.52);
};

// What old brass has to reflect: a warm lamp on the left, a cold window on the
// right, a dark room. Metal lit without any surroundings simply turns black.
function makeRoom(renderer) {
  const room = new THREE.Scene();
  const panel = (color, strength, width, height, x, y, z) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide })
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  const walls = new THREE.Mesh(
    new THREE.SphereGeometry(12, 24, 16),
    new THREE.MeshBasicMaterial({ color: '#3a4048', side: THREE.BackSide })
  );
  room.add(walls);
  panel('#ffe6c4', 4.6, 5, 4, -6, 6, 5);
  panel('#ffe9d0', 1.5, 8, 5, -1.5, 3.5, 9);
  panel('#a9c4da', 2.6, 4, 8, 8, -1, 4);
  panel('#8a7358', 1.2, 14, 6, 0, -8, 3);

  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.03);
  generator.dispose();
  room.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  return target;
}

/**
 * Act III: an armillary instrument in worn brass and blued steel. The graduated
 * limb holds the four stars; inside it a sliding index, two gimbals and a needle
 * move on their own and answer the choice of the visitor, who can also turn both
 * gimbals by hand. The names are painted on the medallions, and the HTML buttons
 * follow these: keyboard, focus and touch targets stay native.
 *
 * `wishes` gives the azimuth in degrees and the colour of each star, by name.
 * `onAim(degrees, locked)` follows the needle, for the azimuth on the readout.
 */
export function createAstrolabe({ wishes, onAim }) {
  const canvas = document.querySelector('#astrolabe-canvas');
  const host = document.querySelector('#astrolabe');
  const flat = {
    select(key) { onAim?.(wishes[key].azimuth, true); },
    hover() {},
    reset() {},
    setApart() {},
    setStarsAway() {},
    setStill() {},
    dispose() {}
  };
  if (!canvas || !host) return flat;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    console.warn('Astrolabe 3D indisponible : la gravure CSS reste visible.', error);
    canvas.hidden = true;
    return flat;
  }
  host.classList.add('is-3d');

  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(VIEW / DISTANCE)), 1, 1, 30);
  camera.position.z = DISTANCE;
  let room = null;
  const lamp = new THREE.DirectionalLight('#ffe8cb', 2.2);
  lamp.position.set(-4, 5, 5);
  scene.add(lamp);
  // The light of the chosen star, thrown on the brass around it.
  const starlight = new THREE.PointLight('#dfc798', 0, 3.2, 1.6);

  const instrument = new THREE.Group();
  instrument.add(starlight);
  scene.add(instrument);

  const textures = [];
  const makeTexture = (colorSpace) => {
    const texture = new THREE.CanvasTexture(document.createElement('canvas'));
    texture.colorSpace = colorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    textures.push(texture);
    return texture;
  };
  const makeMetal = (relief = 1.6) => {
    const surface = makeTexture(THREE.NoColorSpace);
    return new THREE.MeshStandardMaterial({
      map: makeTexture(THREE.SRGBColorSpace),
      bumpMap: surface,
      bumpScale: relief,
      roughnessMap: surface,
      metalnessMap: surface,
      roughness: 1,
      metalness: 1
    });
  };
  // Costly to prepare, and two acts away from the opening: done piece by piece
  // while the page is idle, or right away if the instrument is already in view.
  const chores = [];
  const paintLater = (material, ...band) => {
    [['map', 0], ['bumpMap', 1]].forEach(([layer, matter]) => chores.push(() => {
      const texture = material[layer];
      texture.image = paintBand(matter, ...band);
      texture.needsUpdate = true;
      renderer.initTexture(texture);
    }));
  };
  const addBand = (radii, depth, metal, width, engrave) => {
    const material = makeMetal();
    paintLater(material, metal, radii, width, engrave);
    return new THREE.Mesh(makeBand(radii, depth), material);
  };
  const brass = new THREE.MeshStandardMaterial({ color: '#c4a06c', metalness: 0.95, roughness: 0.46, side: THREE.DoubleSide });
  const paleBrass = new THREE.MeshStandardMaterial({ color: '#e2c898', metalness: 0.9, roughness: 0.36 });
  const steel = new THREE.MeshStandardMaterial({ color: '#8ba4b4', metalness: 0.92, roughness: 0.42 });

  // The limb, and the sliding ring whose index follows the needle the other way round.
  const limb = new THREE.Group();
  limb.add(addBand(LIMB, 0.13, 'brass', 4096, engraveLimb));
  const slider = new THREE.Group();
  slider.position.z = 0.09;
  slider.add(addBand(SLIDER, 0.05, 'brass', 2048, engraveSlider));
  const index = new THREE.Mesh(makeBlade(0.2, 0.07, 0.05, 0.05), paleBrass);
  index.position.set(0, 1.97, 0.03);
  slider.add(index);
  instrument.add(limb, slider);

  const rivet = new THREE.SphereGeometry(0.045, 16, 10);
  for (let corner = 0; corner < 4; corner += 1) {
    const mesh = new THREE.Mesh(rivet, paleBrass);
    const angle = Math.PI / 4 + quarterTurns(corner);
    mesh.position.set(Math.cos(angle) * 2.38, Math.sin(angle) * 2.38, 0.06);
    mesh.scale.z = 0.6;
    limb.add(mesh);
  }

  // Each gimbal turns on two pins held by the ring around it. The first axis is
  // a diagonal, clear of the four stars; the second is square to it.
  const makeGimbal = (parent, axis, band, [innerEdge, outerEdge], reach) => {
    const from = outerEdge;
    const to = reach;
    const mount = new THREE.Group();
    mount.rotation.z = axis;
    const pivot = new THREE.Group();
    mount.add(pivot);
    parent.add(mount);
    band.rotation.z = -axis;
    pivot.add(band);
    const pin = new THREE.CylinderGeometry(0.026, 0.026, to - from, 12).rotateZ(Math.PI / 2);
    [-1, 1].forEach((side) => {
      const mesh = new THREE.Mesh(pin, paleBrass);
      mesh.position.x = side * (from + to) / 2;
      const knob = new THREE.Mesh(rivet, paleBrass);
      knob.position.x = side * from;
      mount.add(mesh, knob);
    });
    // Never drawn: a thicker ring for the pointer to catch, even seen edge on.
    const radius = (innerEdge + outerEdge) / 2;
    const grip = new THREE.Mesh(new THREE.TorusGeometry(radius, (outerEdge - innerEdge) / 2 + 0.05, 6, 48));
    grip.visible = false;
    pivot.add(grip);
    return { mount, pivot, grip, radius, metal: band.material, shine: 1 };
  };
  const middle = makeGimbal(instrument, Math.PI / 4, addBand(MIDDLE, 0.1, 'steel', 4096, engraveMonths), MIDDLE, LIMB[0]);
  const inner = makeGimbal(middle.pivot, Math.PI / 2, addBand(INNER, 0.08, 'brass', 2048, engraveHours), INNER, MIDDLE[0]);

  // The inner ring carries thorns, as on the rete of an old astrolabe: each one
  // points at a bright star, hence their uneven spacing.
  [[0.35, 0.26], [1.12, 0.17], [2.2, 0.3], [2.9, 0.16], [3.75, 0.22], [4.6, 0.3], [5.62, 0.18]].forEach(([angle, length]) => {
    const thorn = new THREE.Mesh(makeBlade(length, 0.045, 0.03, 0.03), brass);
    thorn.position.set(Math.cos(angle) * 1.31, Math.sin(angle) * 1.31, 0);
    thorn.rotation.z = angle + Math.PI / 2 + 0.3;
    inner.pivot.add(thorn);
  });

  const compass = new THREE.Group();
  compass.add(addBand([0.15, 0.27], 0.09, 'brass', 512, (ctx, width, height) => {
    engraveTicks(ctx, width, height, 32, 0.92, (tick) => (tick % 4 ? 0.3 : 0.66), 2);
  }));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 32, 16), paleBrass);
  cap.position.z = 0.1;
  cap.scale.z = 0.55;
  const needle = new THREE.Group();
  needle.position.z = 0.08;
  const north = new THREE.Mesh(makeBlade(1.2, 0.085, 0.22, 0.07), paleBrass);
  const south = new THREE.Mesh(makeBlade(0.66, 0.07, 0.2, 0.06), steel);
  south.rotation.z = Math.PI;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.017, 10, 40), steel);
  eye.position.y = -0.73;
  needle.add(north, south, eye);
  compass.add(needle, cap);
  instrument.add(compass);

  // Four medallions of midnight enamel, one star each, in its own colour.
  const enamelRadius = 1.6;
  const enamelSink = Math.cos(Math.asin(0.45 / enamelRadius)) * enamelRadius;
  const enamel = new THREE.SphereGeometry(enamelRadius, 48, 10, 0, FULL_TURN, 0, Math.asin(0.45 / enamelRadius))
    .rotateX(Math.PI / 2)
    .translate(0, 0, -enamelSink);
  // The name is fired on the enamel: its sheet takes the curve of the dome.
  const nameSheet = new THREE.PlaneGeometry(0.76, 0.28, 16, 6).translate(0, -0.235, 0);
  const sheet = nameSheet.getAttribute('position');
  for (let point = 0; point < sheet.count; point += 1) {
    const reach = Math.hypot(sheet.getX(point), sheet.getY(point));
    sheet.setZ(point, Math.sqrt(enamelRadius ** 2 - reach ** 2) - enamelSink + 0.006);
  }
  nameSheet.computeVertexNormals();
  const makeName = (word) => {
    const map = makeTexture(THREE.SRGBColorSpace);
    // Painted at the size it is seen on a sharp screen: smaller copies would blur it.
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    chores.push(() => {
      map.image = paintName(word, 152, 56);
      map.needsUpdate = true;
      renderer.initTexture(map);
    });
    return new THREE.Mesh(nameSheet, new THREE.MeshStandardMaterial({
      map, transparent: true, color: '#f3ead6', emissive: '#f3ead6', emissiveIntensity: 0.4, metalness: 0.3, roughness: 0.45
    }));
  };
  const bezelMetal = makeMetal(1);
  paintLater(bezelMetal, 'brass', [0.42, MEDALLION], 1024);
  const bezel = makeBand([0.42, MEDALLION], 0.12);
  const starGeometry = makeFacetedStar(0.22, 0.09);
  const stations = Object.entries(wishes).map(([key, { azimuth, color }], rank) => {
    const angle = THREE.MathUtils.degToRad(azimuth);
    const group = new THREE.Group();
    group.position.set(Math.sin(angle) * STATION, Math.cos(angle) * STATION, 0.12);
    const glass = new THREE.Mesh(enamel, new THREE.MeshStandardMaterial({
      color: '#0f2236', emissive: color, emissiveIntensity: 0, metalness: 0, roughness: 0.42
    }));
    glass.position.z = 0.02;
    const star = new THREE.Mesh(starGeometry, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0, metalness: 0.55, roughness: 0.4
    }));
    star.position.set(0, 0.09, 0.08);
    const button = host.querySelector(`[data-wish="${key}"]`);
    const name = makeName(button.textContent.trim());
    name.position.z = glass.position.z;
    group.add(new THREE.Mesh(bezel, bezelMetal), glass, star, name);
    limb.add(group);
    return { key, azimuth, color, pose: POSES[rank], group, glass, star, name, button, rest: group.position.clone().multiplyScalar(DISTANCE / (DISTANCE - group.position.z)), glow: 0 };
  });

  // Angles in radians. The needle is under-damped: it overshoots and hesitates
  // before it settles, as a magnet does.
  const parts = {
    needle: { angle: -0.8, speed: 0, target: -0.8, stiffness: 20, damping: 3.4 },
    slider: { angle: 0.8, speed: 0, target: 0.8, stiffness: 7, damping: 4.4 },
    // `moved` is what the hand of the visitor added to the course of the ring.
    middle: { angle: WAITING_POSE[0], speed: 0, target: WAITING_POSE[0], stiffness: 5, damping: 2.7, moved: 0 },
    inner: { angle: WAITING_POSE[1], speed: 0, target: WAITING_POSE[1], stiffness: 6.5, damping: 2.6, moved: 0 }
  };
  const rings = [{ ...middle, part: parts.middle }, { ...inner, part: parts.inner }];
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const travel = new THREE.Vector2(); // of the pointer since its last move, in pixels
  const lastSeen = new THREE.Vector2();
  let hoveredRing = null;
  let grab = null;
  let selectedKey = null;
  let hoveredKey = null;
  let litKey = null;
  let locked = true;
  let apart = 0;
  let starsAway = false;
  let still = false;
  let elapsed = 0;
  let size = 0;
  let ready = false;
  let rafId = 0;
  let running = false;
  let visible = false;
  let disposed = false;
  const clock = new THREE.Clock();

  const settle = (part) => { part.angle = part.target; part.speed = 0; };
  const swing = (part, delta) => {
    if (part === grab?.ring.part) return;
    part.speed += ((part.target - part.angle) * part.stiffness - part.speed * part.damping) * delta;
    part.angle += part.speed * delta;
  };

  const step = (delta) => {
    if (!still) elapsed += delta;
    if (!selectedKey) {
      // Nothing chosen yet: the needle looks for its north, never on a star.
      parts.needle.target = -0.8 + Math.sin(elapsed * 0.43) * 0.42 + Math.sin(elapsed * 0.97) * 0.13;
      parts.slider.target = 0.8 + elapsed * 0.03;
      parts.inner.target = WAITING_POSE[1] + elapsed * 0.16 + parts.inner.moved;
      parts.middle.target = WAITING_POSE[0] + Math.sin(elapsed * 0.3) * 0.2 + parts.middle.moved;
    }
    const slices = Math.max(1, Math.ceil(delta * 120));
    for (let slice = 0; slice < slices; slice += 1) Object.values(parts).forEach((part) => swing(part, delta / slices));
    const ease = 1 - Math.exp(-delta * 4);
    pointer.x += (pointer.targetX - pointer.x) * ease;
    pointer.y += (pointer.targetY - pointer.y) * ease;
  };

  const reportAim = () => {
    if (locked) return;
    const { angle, speed, target } = parts.needle;
    locked = Math.abs(target - angle) < 0.009 && Math.abs(speed) < 0.05;
    const degrees = Math.round(THREE.MathUtils.radToDeg(-(locked ? target : angle)));
    onAim?.(((degrees % 360) + 360) % 360, locked);
  };

  const light = (delta) => {
    const ease = reducedMotion ? 1 : 1 - Math.exp(-delta * 5);
    stations.forEach((station) => {
      const target = station.key === selectedKey ? 1 : (station.key === hoveredKey ? 0.75 : 0.45);
      station.glow += (Math.max(target, apart * 1.6) - station.glow) * ease;
      station.star.material.emissiveIntensity = station.glow * 0.8;
      station.glass.material.emissiveIntensity = station.key === selectedKey ? station.glow * 0.045 : 0;
      station.star.visible = !starsAway;
      station.name.material.emissiveIntensity = 0.34 + Math.min(1, station.glow) * 0.3;
    });
    rings.forEach((ring) => {
      ring.shine += ((ring === (grab?.ring ?? hoveredRing) ? 1.4 : 1) - ring.shine) * ease;
      ring.metal.color.setScalar(ring.shine);
    });
    // One lamp for four stars: it goes out before it moves to the next one.
    if (litKey !== selectedKey) {
      starlight.intensity -= starlight.intensity * (reducedMotion ? 1 : 1 - Math.exp(-delta * 12));
      if (starlight.intensity < 0.1) {
        litKey = selectedKey;
        const station = stations.find(({ key }) => key === litKey);
        if (station) {
          // Straight above the star, which hides the reflection on the enamel.
          starlight.position.copy(station.group.position).setZ(0.7);
          starlight.position.y += 0.09;
          starlight.color.set(station.color);
        }
      }
    } else if (litKey) {
      starlight.intensity += ((starsAway ? 0 : 7) - starlight.intensity) * ease;
    }
  };

  // `apart` pulls the instrument to pieces along its axis, as in the exploded
  // views of old treatises, and turns it to show its depth.
  const pose = () => {
    const spread = apart * apart * (3 - 2 * apart);
    const facing = (part) => mix(part.angle, Math.round(part.angle / Math.PI) * Math.PI, spread);
    instrument.rotation.set(pointer.y + spread * 0.34, pointer.x - spread * 0.98, spread * 0.12);
    instrument.scale.setScalar(1 - spread * 0.1);
    limb.position.z = spread * -1.7;
    slider.position.z = 0.09 + spread * -0.8;
    inner.mount.position.z = spread * 0.95;
    compass.position.z = spread * 1.9;
    slider.rotation.z = parts.slider.angle;
    needle.rotation.z = parts.needle.angle;
    middle.pivot.rotation.x = facing(parts.middle);
    inner.pivot.rotation.x = facing(parts.inner);
  };

  // The buttons stay on their medallions while the instrument leans or comes apart.
  const spot = new THREE.Vector3();
  const pinButtons = () => {
    const pixels = size / VIEW / 2;
    stations.forEach(({ group, rest, button }) => {
      group.getWorldPosition(spot).project(camera);
      button.style.translate = `${((spot.x * VIEW - rest.x) * pixels).toFixed(1)}px ${((rest.y - spot.y * VIEW) * pixels).toFixed(1)}px`;
    });
  };

  // Last, because it is the only long one: a third of a second on a first visit.
  const lightRoom = () => {
    room = makeRoom(renderer);
    scene.environment = room.texture;
  };
  chores.push(lightRoom);
  // A phone may take the graphics card back from a page in the background. Three.js
  // brings everything back except the reflections, and the brass would stay black.
  const onContextRestored = () => {
    if (!room) return;
    lightRoom();
    start();
  };
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  const draw = () => {
    if (disposed || !size || !ready) return;
    const delta = Math.min(clock.getDelta(), 0.1);
    if (!reducedMotion) step(delta);
    light(delta);
    reportAim();
    pose();
    renderer.render(scene, camera);
    pinButtons();
  };
  const loop = () => {
    if (!running) return;
    rafId = window.requestAnimationFrame(loop);
    draw();
  };
  const stop = () => {
    running = false;
    window.cancelAnimationFrame(rafId);
  };
  const start = () => {
    if (running || disposed || !visible || document.hidden) return;
    clock.getDelta();
    // Without motion there is nothing to replay: one image per change is enough.
    if (reducedMotion) {
      window.requestAnimationFrame(draw);
      return;
    }
    running = true;
    rafId = window.requestAnimationFrame(loop);
  };

  const resize = () => {
    if (!canvas.clientWidth || canvas.clientWidth === size) return;
    size = canvas.clientWidth;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    // On a small screen the medallions grow, to keep their names readable and
    // their targets wide enough for a thumb.
    const pixels = size / VIEW / 2;
    const scale = Math.min(1.28, Math.max(1, 34 / (MEDALLION * pixels)));
    stations.forEach(({ group }) => group.scale.setScalar(scale));
    host.style.setProperty('--medallion', `${(MEDALLION * 2 * scale * pixels).toFixed(1)}px`);
    start();
  };

  const raycaster = new THREE.Raycaster();
  const aim = new THREE.Vector2();
  const axis = new THREE.Vector3();
  const point = new THREE.Vector3();
  const hover = (ring) => {
    hoveredRing = ring;
    host.classList.toggle('is-over-ring', Boolean(ring));
  };
  // The ring under the pointer, and where it is touched. None under a medallion,
  // nor while the instrument is in pieces.
  const findRing = (event) => {
    if (!ready || apart > 0.06 || event.target.closest('button')) return null;
    const { left, top, width, height } = host.getBoundingClientRect();
    aim.set((event.clientX - left) / width * 2 - 1, 1 - (event.clientY - top) / height * 2);
    raycaster.setFromCamera(aim, camera);
    const [hit] = raycaster.intersectObjects(rings.map(({ grip }) => grip), false);
    return hit ? { ring: rings.find(({ grip }) => grip === hit.object), touched: hit.point } : null;
  };
  // How far a ring turns when the point held by the pointer follows it on screen.
  // Seen face on, no point can follow: the ring then turns like a ball would.
  const turnBy = ({ mount, radius }, { x, y, z }, side) => {
    axis.setFromMatrixColumn(mount.matrixWorld, 0).normalize();
    const depth = side * Math.max(Math.abs(z), radius * 0.7);
    const alongX = axis.y * depth - axis.z * y;
    const alongY = axis.z * x - axis.x * depth;
    const unit = 2 * VIEW / size;
    return (travel.x * alongX - travel.y * alongY) * unit / (alongX ** 2 + alongY ** 2);
  };
  const turnGrabbed = (event) => {
    const { ring, held, side } = grab;
    const angle = turnBy(ring, ring.pivot.localToWorld(point.copy(held)), side);
    const seconds = Math.max(event.timeStamp - grab.time, 4) / 1000;
    ring.part.angle += angle;
    grab.speed += (angle / seconds - grab.speed) * 0.35;
    grab.time = event.timeStamp;
    start();
  };
  const letGo = (event) => {
    if (!grab) return;
    const { part } = grab.ring;
    // A ring held still before it is let go stays there; thrown, it runs on.
    const thrown = !reducedMotion && event?.type === 'pointerup' && event.timeStamp - grab.time < 80;
    part.speed = thrown ? Math.min(9, Math.max(-9, grab.speed)) : 0;
    const landing = part.angle + part.speed * part.damping / part.stiffness;
    part.moved += landing - part.target;
    part.target = landing;
    grab = null;
    host.classList.remove('is-turning');
    start();
  };
  const onPointerDown = (event) => {
    if (event.button !== 0 || grab) return;
    const found = findRing(event);
    if (!found) return;
    const { ring, touched } = found;
    lastSeen.set(event.clientX, event.clientY);
    grab = { ring, held: ring.pivot.worldToLocal(touched.clone()), side: touched.z < 0 ? -1 : 1, id: event.pointerId, speed: 0, time: event.timeStamp };
    host.setPointerCapture(event.pointerId);
    host.classList.add('is-turning');
    start();
  };
  const onPointerMove = (event) => {
    if (finePointer && !reducedMotion) {
      const { left, top, width, height } = host.getBoundingClientRect();
      pointer.targetX = ((event.clientX - left) / width - 0.5) * 0.3;
      pointer.targetY = ((event.clientY - top) / height - 0.5) * 0.24;
    }
    if (grab && event.pointerId !== grab.id) return;
    travel.set(event.clientX, event.clientY).sub(lastSeen);
    lastSeen.set(event.clientX, event.clientY);
    if (grab) {
      turnGrabbed(event);
      return;
    }
    if (event.pointerType !== 'mouse') return;
    const found = findRing(event);
    if ((found?.ring ?? null) !== hoveredRing) {
      hover(found?.ring ?? null);
      start();
    }
    // Brushed by the pointer, a ring sways a little, then comes back. A long jump is
    // the pointer coming back from elsewhere.
    if (found && !reducedMotion && travel.length() < 80) {
      const { part } = found.ring;
      const push = turnBy(found.ring, found.touched, found.touched.z < 0 ? -1 : 1) * 1.5;
      part.speed = Math.min(2.4, Math.max(-2.4, part.speed + push));
    }
  };
  const onPointerLeave = () => {
    pointer.targetX = 0;
    pointer.targetY = 0;
    hover(null);
    start();
  };
  const pointerEvents = {
    pointerdown: onPointerDown,
    pointermove: onPointerMove,
    pointerleave: onPointerLeave,
    pointerup: letGo,
    lostpointercapture: letGo
  };
  Object.entries(pointerEvents).forEach(([type, listener]) => host.addEventListener(type, listener, { passive: true }));

  const whenIdle = window.requestIdleCallback ?? ((task) => window.setTimeout(task, 50));
  let preparing = false;
  const prepare = () => {
    if (disposed) return;
    // Never while the letter is on its way: that scene needs every frame.
    if (!visible && document.body.classList.contains('is-in-flight')) {
      window.setTimeout(prepare, 1000);
      return;
    }
    if (chores.length) {
      chores.shift()();
      if (visible) window.requestAnimationFrame(prepare); else whenIdle(prepare);
      return;
    }
    // The shaders are compiled aside, so that the first image does not freeze the page.
    renderer.compileAsync(scene, camera).catch(() => undefined).then(() => {
      ready = true;
      host.classList.add('is-ready');
      start();
    });
  };
  // The engravings need the editorial font.
  const fontReady = document.fonts?.load
    ? document.fonts.load('400 40px "Instrument Serif"').catch(() => undefined)
    : Promise.resolve();
  const prepareOnce = () => {
    if (preparing) return;
    preparing = true;
    fontReady.then(prepare);
  };
  // Once the opening of the page is over.
  window.setTimeout(prepareOnce, 4200);

  const observer = new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    if (visible) {
      prepareOnce();
      start();
    } else stop();
  });
  observer.observe(host);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const onVisibilityChange = () => { if (document.hidden) stop(); else start(); };
  document.addEventListener('visibilitychange', onVisibilityChange);
  resize();

  return {
    select(key) {
      const { azimuth, pose: [middlePose, innerPose] } = stations.find((station) => station.key === key);
      const bearing = -THREE.MathUtils.degToRad(azimuth);
      const { needle: hand, slider: scale, middle: outside, inner: inside } = parts;
      const changed = selectedKey !== key;
      selectedKey = key;
      hand.target = hand.angle + shortestTurn(hand.angle, bearing);
      // The index takes the long way, and each gimbal turns over at least once.
      const detour = shortestTurn(scale.angle, bearing);
      scale.target = scale.angle + (Math.abs(detour) < 0.01 ? 0 : detour - Math.sign(detour) * FULL_TURN);
      if (changed) {
        outside.target = middlePose + Math.ceil((outside.angle + 2 - middlePose) / Math.PI) * Math.PI;
        inside.target = innerPose + Math.floor((inside.angle - 3 - innerPose) / Math.PI) * Math.PI;
      }
      locked = false;
      if (reducedMotion) Object.values(parts).forEach(settle);
      start();
    },
    // The star under the pointer or the focus lights up a little.
    hover(key) {
      hoveredKey = key;
      start();
    },
    reset() {
      selectedKey = null;
      hoveredKey = null;
      locked = true;
      elapsed = 0;
      grab = null;
      host.classList.remove('is-turning');
      rings.forEach(({ part }) => { part.moved = 0; });
      // Whole turns are dropped so that nothing unwinds on screen.
      [[parts.needle, -0.8], [parts.slider, 0.8], [parts.middle, WAITING_POSE[0]], [parts.inner, WAITING_POSE[1]]]
        .forEach(([part, angle]) => {
          part.target = angle;
          settle(part);
        });
      start();
    },
    setApart(value) {
      apart = Math.min(1, Math.max(0, value));
      host.classList.toggle('is-apart', apart > 0.06);
    },
    setStarsAway(away) { starsAway = away; },
    // The rings and the needle stop wandering; they still answer the visitor.
    setStill(value) { still = value; },
    dispose() {
      disposed = true;
      stop();
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      observer.disconnect();
      resizeObserver.disconnect();
      Object.entries(pointerEvents).forEach(([type, listener]) => host.removeEventListener(type, listener));
      document.removeEventListener('visibilitychange', onVisibilityChange);
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      room?.dispose();
      renderer.dispose();
    }
  };
}
