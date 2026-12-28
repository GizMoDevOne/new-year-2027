import * as THREE from './vendor/three-0.170.0.module.min.js';
import { createConstellation } from './constellation.js?v=2';

// The vault is a flat sheet that follows the camera, as if it were infinitely far.
// Its unit is the tangent of the angle seen from the camera: 1 is 45 degrees aside.
const VAULT_REACH = 2.2;
const VAULT_DISTANCE = 100;
const MILKY_WAY_ANGLE = 0.9;

// From blue-white giants to orange dwarfs, with their share of the sky.
const STAR_COLORS = [
  ['#a9c4f5', 0.2], ['#d5e2ff', 0.28], ['#fff8ec', 0.24], ['#f6dfb4', 0.17], ['#eab778', 0.08], ['#dd8f68', 0.03]
].map(([color, share]) => ({ color: new THREE.Color(color), share }));

const pickColor = () => {
  let draw = Math.random();
  return (STAR_COLORS.find(({ share }) => (draw -= share) < 0) ?? STAR_COLORS[0]).color;
};

const vaultVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// A shooting star: a hair of light drawn from its tail to its head, in CSS pixels
// from the centre of the screen, whatever the camera is doing.
const meteorVertexShader = `
  uniform vec2 uHead;
  uniform vec2 uTail;
  uniform vec2 uScreen;
  varying vec2 vPlace;
  void main() {
    vPlace = vec2(position.x + 0.5, position.y * 2.0);
    vec2 way = normalize(uHead - uTail);
    vec2 spot = mix(uTail, uHead, vPlace.x) + vec2(-way.y, way.x) * vPlace.y * 1.8;
    gl_Position = vec4(spot / uScreen * 2.0, 0.0, 1.0);
  }
`;
const meteorShader = `
  uniform float uLight;
  varying vec2 vPlace;
  void main() {
    float thickness = mix(0.25, 1.0, vPlace.x);
    float line = 1.0 - smoothstep(thickness * 0.3, thickness, abs(vPlace.y));
    float trail = pow(vPlace.x, 2.2) * (1.0 - smoothstep(0.985, 1.0, vPlace.x));
    gl_FragColor = vec4(mix(vec3(0.93, 0.76, 0.5), vec3(1.0, 0.97, 0.9), vPlace.x), line * trail * uLight);
  }
`;

// The Milky Way, painted once into a texture. Its light goes through clouds of dust
// that stop blue before red: the edges of the dark lanes turn amber by themselves.
const milkyWayShader = `
  varying vec2 vUv;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float clouds(vec2 p) {
    float sum = 0.0;
    float weight = 0.5;
    for (int i = 0; i < 6; i += 1) {
      sum += weight * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      weight *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 p = (vUv - 0.5) * ${(VAULT_REACH * 2).toFixed(1)};
    float c = cos(${MILKY_WAY_ANGLE.toFixed(2)});
    float s = sin(${MILKY_WAY_ANGLE.toFixed(2)});
    vec2 q = vec2(c * p.x + s * p.y, c * p.y - s * p.x); // along, across
    vec2 bend = vec2(clouds(q * 2.1 + 3.0), clouds(q * 2.1 + 11.0)) - 0.5;
    float across = q.y + bend.y * 0.26;
    float heart = exp(-q.x * q.x * 1.3);
    float width = 0.13 + 0.12 * heart;
    float disc = exp(-across * across / (width * width));
    float halo = exp(-abs(across) / (width * 1.7));

    float billows = smoothstep(0.36, 0.76, clouds(q * 5.2 + bend * 1.8));
    float light = disc * (0.1 + 1.3 * billows * billows + 0.25 * billows) * (0.5 + 0.8 * heart) + halo * 0.11;

    float lanes = clouds(vec2(q.x * 2.4, q.y * 5.2) + bend * 2.6 + 20.0);
    float wisps = clouds(q * 12.0 + bend * 4.0 + 40.0);
    light *= 0.6 + 0.8 * clouds(q * 26.0 + bend * 6.0 + 80.0);
    float reach = (across + 0.02) / (width * 0.8);
    float dust = 3.4 * smoothstep(0.44, 0.7, lanes * 0.78 + wisps * 0.27) * exp(-reach * reach);
    vec3 through = exp(-dust * vec3(1.0, 1.24, 1.5));

    vec3 tint = mix(vec3(0.26, 0.5, 1.0), vec3(1.0, 0.82, 0.62), smoothstep(0.25, 0.95, disc * 0.5 + heart * 0.3 + billows * 0.25));
    vec3 night = vec3(0.0019, 0.0036, 0.0078) * (0.5 + 0.9 * clouds(p * 0.9 + 60.0));
    vec3 color = night + tint * through * light * 0.034;
    // Square roots keep the dark tones apart in eight bits. A dark gradient still
    // shows steps: a grain below one level hides them, here and on the screen.
    gl_FragColor = vec4(sqrt(color) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }
`;

const vaultShader = `
  varying vec2 vUv;
  uniform sampler2D uMap;
  uniform float uDawn;
  void main() {
    vec3 root = texture2D(uMap, vUv).rgb;
    gl_FragColor = vec4(root * root * uDawn, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }
`;

const starVertexShader = `
  attribute float aSize; // CSS pixels on the vault, world units in the field
  attribute vec3 aColor;
  attribute float aPhase;
  uniform float uTime;
  uniform float uLight;
  uniform float uPixels; // of the canvas, for one unit of aSize
  uniform float uNear; // 1 for stars the camera can fly by
  uniform float uTwinkle;
  uniform float uCrowd; // 1 for the dust of stars that makes the Milky Way
  uniform sampler2D uMap;
  varying vec3 vColor;

  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    float size = aSize * uPixels / mix(1.0, -view.z, uNear);
    // Below a couple of pixels a star gets fainter, not smaller: it would blink.
    float drawn = clamp(size, 2.0, 26.0);
    gl_PointSize = drawn;
    float light = uLight * min(1.0, size * size / (drawn * drawn));
    light *= mix(1.0, smoothstep(0.6, 5.0, -view.z), uNear);
    float cloud = texture2D(uMap, position.xy / ${(VAULT_REACH * 2).toFixed(1)} + 0.5).g;
    light *= mix(1.0, smoothstep(0.058, 0.14, cloud), uCrowd);
    light *= 1.0 + uTwinkle * sin(uTime * (0.7 + aPhase * 1.9) + aPhase * 40.0);
    vColor = aColor * light;
  }
`;

const starFragmentShader = `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(vColor * exp(-d * d * 4.2) * (1.0 - smoothstep(0.7, 1.0, d)), 1.0);
    #include <colorspace_fragment>
  }
`;

// Without WebGL the page keeps every act; `farewell` tells the last one to write the
// name as a text.
const NO_SKY = { update() {}, setDispatch() {}, setVoyage() {}, shoot() {}, setStill() {}, resetDispatch() {}, copyTo() {}, resize() {}, dispose() {}, farewell: null };

export function createCosmos() {
  const canvas = document.querySelector('#cosmos');
  if (!canvas) return NO_SKY;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    // The empty canvas stays: the star crossing still uses it as a night sheet.
    console.warn('WebGL indisponible : le ciel reste uni.', error);
    return NO_SKY;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 140);
  camera.position.set(0, 0, 8);

  const starGroup = new THREE.Group();
  scene.add(starGroup);
  // Turns with the head, as the star field does, but stays out of reach.
  const sky = new THREE.Group();
  const vault = new THREE.Group();
  vault.position.z = -VAULT_DISTANCE;
  sky.add(vault);
  scene.add(sky);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let isSmall = window.matchMedia('(max-width: 760px)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const painting = new THREE.WebGLRenderTarget(isSmall ? 1536 : 2048, isSmall ? 1536 : 2048, { depthBuffer: false });

  const makeStars = (count, { near = 0, crowd = 0 }, place) => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const { x, y, z, size } = place();
      positions.set([x, y, z], i * 3);
      pickColor().toArray(colors, i * 3);
      sizes[i] = size;
      phases[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLight: { value: 1 },
        uPixels: { value: 1 },
        uNear: { value: near },
        uTwinkle: { value: reducedMotion ? 0 : 0.24 },
        uCrowd: { value: crowd },
        uMap: { value: painting.texture }
      },
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Points(geometry, material);
  };

  // The stars the letter flies through.
  const stars = makeStars(reducedMotion ? 320 : (isSmall ? 650 : 1150), { near: 1 }, () => ({
    x: (Math.random() - 0.5) * 92,
    y: (Math.random() - 0.5) * 58,
    z: 12 - Math.random() * 105,
    size: 0.04 + 0.2 * Math.random() ** 5
  }));
  starGroup.add(stars);

  // The stars nobody reaches: many faint ones, few bright ones.
  const farStars = makeStars(5200, {}, () => {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * 1.7;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: 0, size: 0.36 + 0.8 * Math.random() ** 3 + 3.4 * Math.random() ** 18 };
  });
  const crowd = makeStars(isSmall ? 14000 : 22000, { crowd: 1 }, () => {
    const along = (Math.random() - 0.5) * 3.2;
    const across = (Math.random() + Math.random() + Math.random() - 1.5) * 0.5;
    const c = Math.cos(MILKY_WAY_ANGLE);
    const s = Math.sin(MILKY_WAY_ANGLE);
    return { x: c * along - s * across, y: s * along + c * across, z: 0, size: 0.44 + 0.75 * Math.random() ** 2 + 1.7 * Math.random() ** 14 };
  });
  const farther = [farStars, crowd];
  farther.forEach((points) => {
    points.renderOrder = -1;
    vault.add(points);
  });

  const painter = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: milkyWayShader,
      depthTest: false,
      depthWrite: false
    })
  );
  painter.frustumCulled = false;
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(VAULT_REACH * 2, VAULT_REACH * 2),
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: painting.texture }, uDawn: { value: 0 } },
      vertexShader: vaultVertexShader,
      fragmentShader: vaultShader,
      depthTest: false,
      depthWrite: false
    })
  );
  sheet.renderOrder = -2;
  vault.add(sheet);
  const paintSky = () => {
    renderer.setRenderTarget(painting);
    renderer.render(painter, camera);
    renderer.setRenderTarget(null);
  };
  const repaintSky = () => {
    paintSky();
    drawn = '';
  };

  // Points are squares by default, which shows once the camera flies close by.
  const disc = document.createElement('canvas');
  disc.width = 32;
  disc.height = 32;
  const pen = disc.getContext('2d');
  const falloff = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  falloff.addColorStop(0, '#fff');
  falloff.addColorStop(0.55, '#fff');
  falloff.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pen.fillStyle = falloff;
  pen.fillRect(0, 0, 32, 32);
  const discTexture = new THREE.CanvasTexture(disc);

  // A small group of drawn orbital paths gives the field the feel of a celestial chart.
  const chartGroup = new THREE.Group();
  chartGroup.position.set(0, -0.5, -21);
  starGroup.add(chartGroup);
  const orbitMaterial = new THREE.LineBasicMaterial({ color: '#b99a65', transparent: true, opacity: 0.22 });
  const chartGeometries = [];
  [
    { rx: 12, ry: 5.2, rotation: -0.28 },
    { rx: 8.2, ry: 3.8, rotation: 0.52 },
    { rx: 15.5, ry: 6.4, rotation: 0.12 }
  ].forEach(({ rx, ry, rotation }) => {
    const points = [];
    for (let i = 0; i <= 180; i += 1) {
      const angle = (i / 180) * Math.PI * 2;
      const x = Math.cos(angle) * rx;
      const y = Math.sin(angle) * ry;
      points.push(new THREE.Vector3(x * Math.cos(rotation) - y * Math.sin(rotation), x * Math.sin(rotation) + y * Math.cos(rotation), 0));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    chartGeometries.push(geometry);
    chartGroup.add(new THREE.Line(geometry, orbitMaterial));
  });

  // A dim navigation star, intentionally restrained rather than a glowing sci-fi orb.
  const navStar = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#d9c28d', transparent: true, opacity: 0.65 })
  );
  navStar.position.set(8.8, 2.4, -18.5);
  chartGroup.add(navStar);

  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const onPointerMove = (event) => {
    pointer.targetX = (event.clientX / window.innerWidth - 0.5) * 0.5;
    pointer.targetY = (event.clientY / window.innerHeight - 0.5) * 0.28;
  };
  if (finePointer && !reducedMotion) window.addEventListener('pointermove', onPointerMove, { passive: true });

  let width = 0;
  let height = 0;
  let storyProgress = 0;
  let dispatchProgress = 0;
  let easedDispatch = 0;
  let dispatchComplete = false;
  let voyageProgress = 0;
  let easedVoyage = 0;
  let easedStory = 0;
  let aside = 0;
  let dawn = 0;
  let rafId = 0;
  let running = false;
  let ready = false;
  const clock = new THREE.Clock();
  let lastFrame = 0;
  // What moves by itself follows its own time, which the visitor can stop.
  let still = false;
  let ambient = 0;
  let drawn = ''; // the last image, in numbers

  // A tiny destination beacon sits on the first orbital chart. During dispatch,
  // the camera travels towards this plane; the page then continues the journey
  // from that same depth rather than replacing one scene with another.
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, -0.5, -21.15);
  starGroup.add(beaconGroup);
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.12, 0),
    new THREE.MeshBasicMaterial({ color: '#f0d9a8', transparent: true, opacity: 0.9 })
  );
  beaconGroup.add(beacon);
  const beaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.006, 5, 64),
    new THREE.MeshBasicMaterial({ color: '#b99a65', transparent: true, opacity: 0.52 })
  );
  beaconRing.rotation.x = Math.PI * 0.28;
  beaconGroup.add(beaconRing);

  // Three constellations sit at different depths behind the editorial SVG map.
  // They are revealed in sequence as the visitor moves through Act II, giving
  // the fixed canvas a real sense of parallax without making it a noisy HUD.
  const constellationLayer = new THREE.Group();
  scene.add(constellationLayer);
  const constellationSpecs = [
    {
      name: 'Veilleurs', start: 0, end: 0.43, position: [-3.1, 0.45, -19], color: '#b99a65',
      points: [[-1.0, -0.5, 0], [-0.55, 0.42, 0], [0.2, 0.05, 0], [0.78, 0.72, 0], [1.32, -0.35, 0]]
    },
    {
      name: 'Traversée', start: 0.25, end: 0.76, position: [0.1, 0.7, -25], color: '#8ea7b5',
      points: [[-1.15, 0.25, 0], [-0.48, 0.85, 0], [0.1, -0.12, 0], [0.72, 0.48, 0], [1.18, -0.62, 0]]
    },
    {
      name: 'Port', start: 0.58, end: 1, position: [3.1, -0.3, -32], color: '#dfc798',
      points: [[-1.2, -0.55, 0], [-0.55, 0.1, 0], [0.1, 0.72, 0], [0.82, 0.25, 0], [1.25, -0.58, 0]]
    }
  ];
  const celestialConstellations = constellationSpecs.map((spec, index) => {
    const group = new THREE.Group();
    group.position.set(...spec.position);
    group.rotation.z = (index - 1) * 0.12;
    constellationLayer.add(group);

    const vertices = [];
    for (let i = 0; i < spec.points.length - 1; i += 1) {
      vertices.push(new THREE.Vector3(...spec.points[i]), new THREE.Vector3(...spec.points[i + 1]));
    }
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(vertices);
    const lineMaterial = new THREE.LineBasicMaterial({ color: spec.color, transparent: true, opacity: 0, depthWrite: false });
    const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
    group.add(lines);

    const nodeGeometry = new THREE.BufferGeometry();
    nodeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(spec.points.flat(), 3));
    const nodeMaterial = new THREE.PointsMaterial({
      map: discTexture, color: '#f0dfbd', size: 0.105, sizeAttenuation: true,
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const nodes = new THREE.Points(nodeGeometry, nodeMaterial);
    group.add(nodes);
    return { ...spec, group, lineGeometry, lineMaterial, nodeGeometry, nodeMaterial };
  });

  const meteor = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: {
        uHead: { value: new THREE.Vector2(1, 0) },
        uTail: { value: new THREE.Vector2() },
        uScreen: { value: new THREE.Vector2(1, 1) },
        uLight: { value: 0 }
      },
      vertexShader: meteorVertexShader,
      fragmentShader: meteorShader,
      // Flying left turns the strip over.
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  meteor.frustumCulled = false;
  meteor.renderOrder = 1;
  scene.add(meteor);
  let flight = null;
  const flyMeteor = (now) => {
    meteor.visible = Boolean(flight);
    if (!flight) return;
    flight.start ??= now;
    const progress = (now - flight.start) / flight.length;
    if (progress >= 1) {
      flight = null;
      meteor.visible = false;
      return;
    }
    const { uHead, uTail, uScreen, uLight } = meteor.material.uniforms;
    const { x, y, travelX, travelY } = flight;
    const behind = progress - Math.min(progress, 0.42) - 0.01;
    uHead.value.set(x + travelX * progress, y + travelY * progress);
    uTail.value.set(x + travelX * behind, y + travelY * behind);
    uScreen.value.set(width, height);
    uLight.value = Math.sin(Math.PI * progress) ** 0.7;
  };

  // The end of the journey, moved by js/farewell.js: the stars that write the name,
  // and what the whole sky does around them.
  const farewell = Object.assign(createConstellation({ sparks: isSmall ? 420 : 900, reducedMotion }), {
    hush: 0, // the night holds its breath
    clear: 0, // the drawings of the previous acts leave
    surge: 0 // the visitor is carried forward by the burst
  });
  scene.add(farewell.object);

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    isSmall = width < 760;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isSmall ? 2 : 1.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    drawn = '';
    camera.aspect = width / height;
    camera.fov = width < 760 ? 61 : 54;
    camera.updateProjectionMatrix();
    farther.forEach(({ material }) => { material.uniforms.uPixels.value = pixelRatio; });
    stars.material.uniforms.uPixels.value = height * pixelRatio * 0.5;
    // A phone shows a narrow slice of the sky: further away, it still holds the
    // whole width of the Milky Way.
    vault.scale.setScalar(VAULT_DISTANCE * (isSmall ? 0.6 : 1));
    // The Milky Way rises on the right, where the envelope and the instrument are.
    aside = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 0.5;
  };

  const render = () => {
    if (!running) return;
    rafId = window.requestAnimationFrame(render);
    if (document.hidden) return;
    const elapsed = clock.getElapsedTime();
    const resting = reducedMotion || still;
    const motionFactor = resting ? 0 : 1;
    // The rates below are per frame at 60 Hz; other screens get the same pace.
    const frames = Math.min(4, (elapsed - lastFrame) * 60);
    lastFrame = elapsed;
    ambient += motionFactor * frames / 60;
    const ease = (rate) => 1 - (1 - rate) ** frames;
    pointer.x += (pointer.targetX - pointer.x) * ease(0.025);
    pointer.y += (pointer.targetY - pointer.y) * ease(0.025);
    if (reducedMotion) {
      easedDispatch = dispatchProgress;
      easedVoyage = voyageProgress;
      dawn = 1;
    } else {
      dawn = Math.min(1, dawn + frames / 110);
      easedStory += (storyProgress - easedStory) * ease(0.04);
      easedDispatch += (dispatchProgress - easedDispatch) * ease(0.035);
      easedVoyage += (voyageProgress - easedVoyage) * ease(0.045);
    }

    starGroup.rotation.y = (reducedMotion ? 0 : pointer.x * 0.36 + Math.sin(ambient * 0.035) * 0.035) + (reducedMotion ? 0 : storyProgress * 0.11 + easedDispatch * 0.055);
    starGroup.rotation.x = reducedMotion ? 0 : pointer.y * 0.25 + storyProgress * 0.025 - easedDispatch * 0.018;
    chartGroup.rotation.z = reducedMotion ? 0 : Math.sin(ambient * 0.06) * 0.025 + easedDispatch * 0.035;
    navStar.position.y = reducedMotion ? 2.4 : 2.4 + Math.sin(ambient * 0.35) * 0.16;
    beacon.rotation.y = reducedMotion ? 0 : ambient * 0.12;
    beacon.rotation.x = reducedMotion ? 0 : Math.sin(ambient * 0.2) * 0.08;
    beaconRing.rotation.z = reducedMotion ? 0 : ambient * 0.08;
    if (!reducedMotion) {
      camera.position.x += (pointer.x * 0.85 - camera.position.x) * ease(0.018);
      camera.position.y += (-pointer.y * 0.6 - camera.position.y) * ease(0.018);
    } else {
      camera.position.x = 0;
      camera.position.y = 0;
    }

    // Before dispatch the camera rests above the paper-world. The launch
    // animation moves it through the star field and settles just before the
    // first chart, so scrolling into Act II feels like one continuous shot.
    const chapterDrift = dispatchComplete ? storyProgress * 0.7 : 0;
    const voyageTravel = easedVoyage * (dispatchComplete ? 3.2 : 1.15);
    const targetCameraZ = reducedMotion ? 8 : 8 - easedDispatch * 18 - chapterDrift - voyageTravel - Math.sin(storyProgress * Math.PI) * (dispatchComplete ? 0.35 : 1.1) - farewell.surge * 11;
    const targetFov = reducedMotion ? 54 : 54 + easedDispatch * 11;
    if (reducedMotion) {
      camera.position.z = targetCameraZ;
      camera.fov = targetFov;
    } else {
      camera.position.z += (targetCameraZ - camera.position.z) * ease(0.045);
      camera.fov += (targetFov - camera.fov) * ease(0.035);
    }
    camera.updateProjectionMatrix();

    // The sky turns while the year changes.
    const midnight = THREE.MathUtils.smoothstep(easedStory, 0.5, 0.8);
    sky.position.copy(camera.position);
    sky.rotation.set(starGroup.rotation.x * 0.5, starGroup.rotation.y * 0.5, 0);
    vault.position.x = aside * (1 - midnight * 0.9) * VAULT_DISTANCE;
    vault.rotation.z = stars.rotation.z - easedStory * 0.12 - midnight * 0.55;
    const light = dawn * (1 - farewell.hush * 0.86);
    const drawings = 1 - farewell.clear;
    sheet.material.uniforms.uDawn.value = light;
    farther.forEach(({ material }) => {
      material.uniforms.uTime.value = ambient;
      material.uniforms.uLight.value = light;
    });
    stars.material.uniforms.uTime.value = ambient;
    stars.material.uniforms.uLight.value = light * (0.8 + easedDispatch * 0.2);
    beacon.scale.setScalar(reducedMotion ? 0.82 : 0.82 + Math.sin(ambient * 1.25) * 0.08 + easedDispatch * 0.22);
    // The destination shows only while the letter flies towards it.
    const heading = THREE.MathUtils.smoothstep(easedDispatch, 0.04, 0.3) * (1 - THREE.MathUtils.smoothstep(easedDispatch, 0.8, 0.97));
    beaconGroup.visible = heading > 0;
    beacon.material.opacity = heading * 0.96;
    beaconRing.material.opacity = heading * 0.52;
    orbitMaterial.opacity = 0.22 * drawings;
    navStar.material.opacity = 0.65 * drawings;
    chartGroup.scale.setScalar(1 + easedDispatch * 0.08 + Math.max(0, storyProgress - 0.7) * 0.3);
    celestialConstellations.forEach((item, index) => {
      const reveal = THREE.MathUtils.clamp((easedVoyage - item.start) / (item.end - item.start), 0, 1);
      item.lineMaterial.opacity = reveal * (index === 1 ? 0.28 : 0.22) * drawings;
      item.nodeMaterial.opacity = reveal * 0.62 * drawings;
      item.group.scale.setScalar(0.94 + reveal * 0.06);
      item.group.rotation.z += (index - 1) * 0.00008 * motionFactor * frames;
    });
    constellationLayer.position.x = pointer.x * 0.34;
    constellationLayer.position.y = -pointer.y * 0.22;
    stars.rotation.z += 0.00006 * motionFactor * frames;
    flyMeteor(elapsed);
    const name = farewell.draw(ambient, width, height, renderer.getPixelRatio());
    // At rest the sky is a picture: it is drawn again only when something in it changes.
    const image = [
      ambient, ...camera.position, camera.fov, pointer.x, pointer.y, light, drawings,
      storyProgress, easedStory, easedDispatch, easedVoyage, flight ? elapsed : 0
    ].map((value) => value.toFixed(4)).join() + name;
    if (resting && image === drawn) return;
    drawn = image;
    renderer.render(scene, camera);
  };

  const start = () => {
    if (running || !ready || document.hidden) return;
    running = true;
    drawn = '';
    rafId = window.requestAnimationFrame(render);
  };
  const stop = () => {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  };
  const onVisibilityChange = () => {
    if (document.hidden) stop();
    else {
      resize();
      start();
    }
  };

  resize();
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  // The shaders are compiled aside: the page is being laid out at the same time.
  renderer.setRenderTarget(painting);
  const painterReady = renderer.compileAsync(painter, camera);
  renderer.setRenderTarget(null);
  Promise.all([painterReady, renderer.compileAsync(scene, camera)]).catch(() => undefined).then(() => {
    paintSky();
    canvas.addEventListener('webglcontextrestored', repaintSky);
    ready = true;
    start();
  });

  return {
    farewell,
    update(progress) {
      storyProgress = Math.max(0, Math.min(1, progress));
    },
    setDispatch(progress) {
      dispatchProgress = Math.max(0, Math.min(1, progress));
      if (dispatchProgress >= 0.999) dispatchComplete = true;
    },
    setVoyage(progress) {
      voyageProgress = Math.max(0, Math.min(1, progress));
    },
    // Across the upper sky, falling a little. `side` is 1 towards the right, -1
    // towards the left; `length` is in seconds.
    shoot(side, length) {
      if (reducedMotion || !running) return;
      const travel = Math.min(680, width * (isSmall ? 0.75 : 0.48)) * (0.8 + Math.random() * 0.4);
      const slope = 0.2 + Math.random() * 0.3;
      const middle = (Math.random() - 0.5) * (width - travel) * 0.8;
      flight = {
        length,
        x: middle - side * travel / 2,
        y: height * (0.36 - Math.random() * 0.2),
        travelX: side * travel,
        travelY: -slope * travel
      };
    },
    // Holds everything that moves by itself; what the visitor sets off still plays.
    setStill(value) { still = value; },
    resetDispatch() {
      dispatchProgress = 0;
      easedDispatch = 0;
      voyageProgress = 0;
      easedVoyage = 0;
      storyProgress = 0;
      easedStory = 0;
      dispatchComplete = false;
      pointer.x = 0;
      pointer.y = 0;
      pointer.targetX = 0;
      pointer.targetY = 0;
      camera.position.set(0, 0, 8);
      camera.fov = width < 760 ? 61 : 54;
      camera.updateProjectionMatrix();
    },
    // Drawn again first: a WebGL canvas can only be copied in the same breath.
    copyTo(target) {
      if (!ready) return;
      renderer.render(scene, camera);
      target.width = canvas.width;
      target.height = canvas.height;
      target.getContext('2d').drawImage(canvas, 0, 0);
    },
    resize,
    dispose() {
      stop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onPointerMove);
      renderer.dispose();
      farewell.dispose();
      canvas.removeEventListener('webglcontextrestored', repaintSky);
      [stars, ...farther, sheet, painter, meteor].forEach((item) => {
        item.geometry.dispose();
        item.material.dispose();
      });
      painting.dispose();
      discTexture.dispose();
      orbitMaterial.dispose();
      chartGeometries.forEach((geometry) => geometry.dispose());
      navStar.geometry.dispose();
      navStar.material.dispose();
      beacon.geometry.dispose();
      beacon.material.dispose();
      beaconRing.geometry.dispose();
      beaconRing.material.dispose();
      celestialConstellations.forEach((item) => {
        item.lineGeometry.dispose();
        item.lineMaterial.dispose();
        item.nodeGeometry.dispose();
        item.nodeMaterial.dispose();
      });
    }
  };
}
