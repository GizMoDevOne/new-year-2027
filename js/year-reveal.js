import * as THREE from './vendor/three-0.170.0.module.min.js';
import { makeFacetedStar } from './astrolabe.js?v=5';

const NOOP = {
  setProgress() {},
  setAccent() {},
  setStill() {},
  reset() {},
  resize() {},
  dispose() {}
};

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// Key moments along the scene progress. The held section is 240svh tall (see
// .year.is-held in style.css): it fills the screen from 100 / 240 = 0.417 on.
const CONVERGE = [0.38, 0.6];
const FORM = [0.58, 0.9];
const BORN = 0.86;
const SWIRL = 1.7;
const CAMERA_Z = 12;
const CHAMPAGNE = '#dfc798'; // the light of the scene when no wish was made

// The dust of the digits under the pointer, in world units: the digits are about 5
// high. The passing pointer carries the light grains near it, the heavy ones
// hold the outline of the digits; a soft spring brings each one home at its own pace.
// A pointer at rest does nothing.
const STIR_RADIUS = 0.6;
const STIR_SPEED = 7; // a faster gesture does not carry the dust any further
const STIR_GRIP = 9; // how quickly a grain takes the speed of the gesture
const STIR_RETURN = [30, 6]; // stiffness of the springs, from the heaviest grain

const glsl = (value) => value.toFixed(4);

// Dust leaves the rings, spirals into the centre behind the four stars, then
// bursts towards the viewer and settles on the digits, from left to right.
const vertexShader = `
  attribute vec4 aRing; // x, y: radii, z: rotation, w: position along the ring
  attribute vec3 aScatter;
  attribute vec3 aNucleus;
  attribute vec3 aBurst;
  attribute vec3 aSeed; // x: departure delay, y: landing order, z: phase
  attribute vec3 aStream;
  attribute vec2 aPush; // displacement by the pointer
  attribute vec3 aGrain; // x: size in CSS pixels, y: brightness, z: accent share
  uniform float uProgress;
  uniform float uTime;
  uniform float uOrbit;
  uniform float uStillness;
  uniform float uPixelRatio;
  uniform vec3 uGold;
  uniform vec3 uAccent;
  varying vec3 vColor;
  varying float vAlpha;

  mat2 turn(float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  }

  void main() {
    float gather = smoothstep(0.0, 1.0,
      (uProgress - ${glsl(CONVERGE[0])} - aSeed.x * 0.09) / ${glsl(CONVERGE[1] - CONVERGE[0] - 0.09)});
    float landing = clamp(
      (uProgress - ${glsl(FORM[0])} - aSeed.y * 0.16) / ${glsl(FORM[1] - FORM[0] - 0.16)}, 0.0, 1.0);
    float form = 1.0 - pow(1.0 - landing, 3.0);

    vec3 origin = vec3(aRing.xy * vec2(cos(aRing.w + uOrbit), sin(aRing.w + uOrbit)), 0.0);
    origin.xy = turn(aRing.z) * origin.xy;
    origin = mix(origin + aScatter, aNucleus, gather);
    origin.xy = turn(gather * ${glsl(SWIRL)}) * origin.xy;

    vec3 place = mix(mix(origin, aBurst, form), mix(aBurst, position, form), form);
    float drift = mix(0.035, 0.007, form) * uStillness;
    place.x += sin(uTime * 0.55 + aSeed.z) * drift;
    place.y += cos(uTime * 0.48 + aSeed.z * 1.7) * drift;

    place.xy += aPush * form;

    vec4 view = modelViewMatrix * vec4(place, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = aGrain.x * uPixelRatio * (${glsl(CAMERA_Z)} / -view.z);

    float twinkle = 1.0 + sin(uTime * 1.3 + aSeed.z * 3.0) * 0.14 * uStillness;
    vColor = mix(aStream, mix(uGold, uAccent, aGrain.z), form) * aGrain.y * twinkle * (1.0 + min(length(aPush) * 0.8, 0.35));
    vAlpha = mix(mix(0.42, 0.12, gather), 0.96, form) * smoothstep(0.02, 0.2, uProgress);
  }
`;

const fragmentShader = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float disc = 1.0 - smoothstep(0.34, 0.5, length(gl_PointCoord - 0.5));
    if (disc <= 0.0) discard;
    gl_FragColor = vec4(vColor, vAlpha * disc);
    #include <colorspace_fragment>
  }
`;

/**
 * Act IV: the dust of the armillary rings follows four stars to one point, then
 * writes the year 2027 grain by grain. The section is held on screen meanwhile.
 * The HTML heading remains the accessible fallback if WebGL is unavailable.
 * `wishes` gives the azimuth in degrees and the colour of each of the stars.
 */
export function createYearReveal({ wishes, onConverge, onForm }) {
  const host = document.querySelector('#year-stage');
  const canvas = document.querySelector('#year-canvas');
  if (!host || !canvas) return NOOP;
  const section = host.closest('.year');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let isSmall = window.matchMedia('(max-width: 760px)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !isSmall,
      powerPreference: 'low-power'
    });
  } catch (error) {
    console.warn('Révélation 3D indisponible : le millésime typographique reste visible.', error);
    host.classList.add('is-static');
    canvas.hidden = true;
    return NOOP;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 40);
  camera.position.z = CAMERA_Z;

  // Drawn on a unit scale, then sized to the viewport in resize().
  const ringSpecs = [
    { rx: 1, ry: 0.27, rotation: -0.16, opacity: 0.34, tilt: 0.9 },
    { rx: 0.84, ry: 0.31, rotation: 0.22, opacity: 0.26, tilt: -1.1 },
    { rx: 1.1, ry: 0.19, rotation: -0.3, opacity: 0.2, tilt: 1.3 }
  ];
  const pointOnRing = ({ rx, ry, rotation }, angle) => {
    const x = Math.cos(angle) * rx;
    const y = Math.sin(angle) * ry;
    return [
      x * Math.cos(rotation) - y * Math.sin(rotation),
      x * Math.sin(rotation) + y * Math.cos(rotation)
    ];
  };
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);
  const rings = ringSpecs.map((spec, index) => {
    const vertices = Array.from({ length: 180 }, (_, point) => (
      new THREE.Vector3(...pointOnRing(spec, (point / 180) * Math.PI * 2), 0)
    ));
    const material = new THREE.LineBasicMaterial({
      color: index === 1 ? '#8ea7b5' : '#b99a65',
      transparent: true,
      opacity: spec.opacity,
      depthWrite: false
    });
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(vertices), material);
    orbitGroup.add(line);
    return { ...spec, line, material };
  });

  const sourceStars = [];
  const starRadius = 0.21;
  const starGeometry = makeFacetedStar(starRadius, 0.05);
  const starColors = Object.values(wishes).map(({ color }) => color);
  starColors.forEach((color, index) => {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0.95 });
    const star = new THREE.Mesh(starGeometry, material);
    group.add(star);
    const ringMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.58, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.0045, 5, 64), ringMaterial);
    ring.rotation.x = Math.PI * 0.32;
    group.add(ring);
    scene.add(group);
    sourceStars.push({ group, star, ring, material, ringMaterial, index });
  });

  // The meeting sends out a hairline wavefront in the plane of the orbits.
  const waveMaterial = new THREE.LineBasicMaterial({ color: CHAMPAGNE, transparent: true, opacity: 0, depthWrite: false });
  const wave = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 160 }, (_, point) => {
        const angle = (point / 160) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
      })
    ),
    waveMaterial
  );
  scene.add(wave);

  let width = 0;
  let height = 0;
  let stageWidth = 0;
  let stageHeight = 0;
  let unit = 1; // CSS pixels per world unit
  let ringRadius = 1;
  const accent = new THREE.Color(CHAMPAGNE);
  const brassTint = new THREE.Color('#b99a65');
  let targetProgress = reducedMotion ? 1 : 0;
  let easedProgress = targetProgress;
  let born = false;
  let starsHere = true;
  let chosenStar = -1;
  let still = false;
  let drawn = ''; // the last image, in numbers
  let elapsed = 0;
  let rafId = 0;
  let visible = true;
  let disposed = false;
  let points = null;
  let pointCount = 0;
  let grains = null;
  const clock = new THREE.Clock();
  const uniforms = {
    uProgress: { value: easedProgress },
    uTime: { value: 0 },
    uOrbit: { value: 0 },
    uStillness: { value: reducedMotion ? 0 : 1 },
    uPixelRatio: { value: 1 },
    uGold: { value: new THREE.Color('#efe2c4') },
    uAccent: { value: accent }
  };
  const pointMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  // Azimuths run clockwise from the top, angles the other way from the right.
  const starBearings = Object.values(wishes).map(({ azimuth }) => THREE.MathUtils.degToRad(90 - azimuth));

  const starScale = (index) => (index === chosenStar ? 1.55 : 1.15);
  const placeStar = (index, flight) => {
    const [x, y] = pointOnRing(ringSpecs[0], starBearings[index] + uniforms.uOrbit.value);
    const turn = flight * SWIRL;
    const radius = ringRadius * (1 - flight);
    return [
      (x * Math.cos(turn) - y * Math.sin(turn)) * radius,
      (x * Math.sin(turn) + y * Math.cos(turn)) * radius,
      0.2
    ];
  };

  // Stratified sampling: one jittered grain per cell keeps the stipple even,
  // like an engraving, where plain random picks would clump. Each target has
  // world coordinates and tells whether it sits on the outline of a digit.
  const makeLetterTargets = () => {
    const mask = document.createElement('canvas');
    const ctx = mask.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { targets: [] };

    mask.width = Math.round(stageWidth);
    mask.height = Math.round(stageHeight);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    const setFont = (size) => { ctx.font = `400 ${size}px "Instrument Serif", Georgia, serif`; };
    setFont(100);
    const probe = ctx.measureText('2027');
    const fontSize = 100 * Math.min(
      (mask.width * 0.97) / probe.width,
      (mask.height * 0.94) / (probe.actualBoundingBoxAscent + probe.actualBoundingBoxDescent)
    );
    setFont(fontSize);
    const box = ctx.measureText('2027');
    const baseline = (mask.height + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    ctx.fillText('2027', mask.width / 2, baseline);

    const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
    const inside = (x, y) => (
      x >= 0 && y >= 0 && x < mask.width && y < mask.height
      && pixels[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 110
    );
    let area = 0;
    for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 110) area += 1;
    if (!area) return { targets: [] };

    const cell = Math.max(1.9, Math.sqrt(area / (isSmall ? 3600 : 9500)));
    const reach = cell * 0.9;
    const targets = [];
    for (let y = 0; y < mask.height; y += cell) {
      for (let x = 0; x < mask.width; x += cell) {
        const px = x + (0.5 + (Math.random() - 0.5) * 0.7) * cell;
        const py = y + (0.5 + (Math.random() - 0.5) * 0.7) * cell;
        if (inside(px, py)) {
          const edge = !inside(px - reach, py) || !inside(px + reach, py)
            || !inside(px, py - reach) || !inside(px, py + reach);
          targets.push({ x: (px - mask.width / 2) / unit, y: (mask.height / 2 - py) / unit, edge });
        }
      }
    }
    return { targets, cell };
  };

  const rebuildParticles = () => {
    const { targets, cell } = makeLetterTargets();
    pointCount = targets.length;
    if (!pointCount) return;

    const geometry = new THREE.BufferGeometry();
    ['position', 'aScatter', 'aNucleus', 'aBurst', 'aSeed', 'aStream', 'aGrain'].forEach((name) => {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(pointCount * 3), 3));
    });
    geometry.setAttribute('aRing', new THREE.BufferAttribute(new Float32Array(pointCount * 4), 4));
    const push = new THREE.BufferAttribute(new Float32Array(pointCount * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPush', push);
    const lightness = Float32Array.from({ length: pointCount }, () => Math.random() ** 2.4);
    grains = {
      push,
      home: geometry.getAttribute('position').array,
      speed: new Float32Array(pointCount * 2),
      lightness,
      heading: Float32Array.from({ length: pointCount }, () => (Math.random() + Math.random() - 1) * 0.9),
      stiffness: lightness.map((light) => mix(...STIR_RETURN, light)),
      moving: false
    };
    const streamColors = starColors.map((color) => new THREE.Color(color));
    const halfStage = stageWidth / unit / 2;

    targets.forEach(({ x, y, edge }, index) => {
      const set = (name, ...values) => geometry.getAttribute(name).set(values, index * values.length);
      const angle = Math.random() * Math.PI * 2;
      const ring = ringSpecs[index % ringSpecs.length];
      const nearestStar = [1, 0, 3, 2][Math.round(angle / (Math.PI / 2)) % 4];
      const jitter = () => (Math.random() + Math.random() - 1) * 0.07;
      const heading = Math.random() * Math.PI * 2;
      const nucleusRadius = 0.34 * Math.sqrt(-2 * Math.log(1 - Math.random() * 0.98));
      const burstRadius = 0.9 + Math.random() * 2.3;

      set('position', x, y, (Math.random() - 0.5) * 0.16);
      set('aRing', ring.rx * ringRadius, ring.ry * ringRadius, ring.rotation, angle);
      set('aScatter', jitter(), jitter(), jitter());
      set('aNucleus', Math.cos(heading) * nucleusRadius, Math.sin(heading) * nucleusRadius, (Math.random() - 0.5) * 0.4);
      set('aBurst', mix(Math.cos(heading) * burstRadius * 1.5, x, 0.35), Math.sin(heading) * burstRadius, Math.random() * 4.2);
      set('aSeed', Math.random(), clamp01((x / halfStage + 1) / 2 * 0.72 + Math.random() * 0.28), angle * 7);
      set('aStream', ...streamColors[nearestStar].toArray());
      set('aGrain',
        cell * (edge ? 0.86 + Math.random() * 0.2 : 0.62 + Math.random() * 0.62),
        edge ? 0.92 + Math.random() * 0.12 : 0.42 + Math.random() * 0.46,
        0.88 + Math.random() * 0.12);
    });

    if (points) {
      points.geometry.dispose();
      points.geometry = geometry;
      return;
    }
    points = new THREE.Points(geometry, pointMaterial);
    points.frustumCulled = false;
    scene.add(points);
  };

  const resize = () => {
    // clientWidth ignores the scale of the exit animation, a bounding box would not.
    const next = [canvas.clientWidth, canvas.clientHeight, host.clientWidth, host.clientHeight];
    if (!next.every(Boolean)) return;
    if ([width, height, stageWidth, stageHeight].every((value, index) => value === next[index])) return;
    [width, height, stageWidth, stageHeight] = next;
    isSmall = window.innerWidth < 760;
    unit = stageHeight / 5.2;
    ringRadius = Math.min((width / unit) * (isSmall ? 0.43 : 0.36), 6.6);

    camera.aspect = width / height;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / unit / 2 / CAMERA_Z));
    camera.updateProjectionMatrix();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isSmall ? 2 : 1.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    drawn = '';
    uniforms.uPixelRatio.value = pixelRatio;
    orbitGroup.scale.setScalar(ringRadius);
    rebuildParticles();
  };

  let running = false;
  const stop = () => {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  };
  const start = () => {
    if (running || disposed || !visible || document.hidden) return;
    running = true;
    drawn = '';
    clock.getDelta();
    // Coming back from the last letter, or in again from the top: show the
    // state the visitor expects instead of replaying what happened off screen.
    if (targetProgress === 1 || targetProgress < CONVERGE[0]) easedProgress = targetProgress;
    rafId = window.requestAnimationFrame(render);
  };
  const observer = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start(); else stop();
    }, { threshold: 0.01 })
    : null;
  observer?.observe(host);
  const onVisibilityChange = () => {
    if (document.hidden) stop();
    else {
      resize();
      if (visible) start();
    }
  };

  const advance = (delta) => {
    if (reducedMotion) return;
    const previous = easedProgress;
    const step = (targetProgress - previous) * (1 - Math.exp(-delta * 4.7));
    // Once the stars have left, a fast scroll cannot outrun the scene.
    const limit = delta * (step > 0 && previous >= CONVERGE[0] ? 0.26 : 1.4);
    easedProgress = clamp01(previous + Math.max(-limit, Math.min(limit, step)));

    const passes = (moment) => previous < moment && easedProgress >= moment;
    if (passes(CONVERGE[0] + 0.02)) onConverge?.();
    if (passes(FORM[0])) onForm?.();
  };

  // Read on each frame, not on each event: the digits also move under a still
  // pointer while the page scrolls.
  const pointer = { x: 0, y: 0, here: false };
  const hand = { x: 0, y: 0, here: false };
  const listening = new AbortController();
  if (!reducedMotion) {
    const follow = ({ clientX, clientY }) => {
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.here = true;
    };
    const leave = () => { pointer.here = false; };
    const options = { passive: true, signal: listening.signal };
    section.addEventListener('pointermove', follow, options);
    section.addEventListener('pointerleave', leave, options);
    section.addEventListener('pointercancel', leave, options);
  }

  const stirDust = (delta) => {
    let [stepX, stepY] = [0, 0];
    if (pointer.here) {
      const rect = canvas.getBoundingClientRect();
      const zoom = unit * rect.width / width;
      const x = (pointer.x - rect.left - rect.width / 2) / zoom;
      const y = (rect.top + rect.height / 2 - pointer.y) / zoom;
      // Back after an absence: the gesture starts here, not where the last one ended.
      if (!hand.here) Object.assign(hand, { x, y });
      const follow = 1 - Math.exp(-delta * 22);
      stepX = (x - hand.x) * follow;
      stepY = (y - hand.y) * follow;
    }
    hand.here = pointer.here;
    const step = Math.hypot(stepX, stepY);
    const stirring = step > 0.0005;
    if (!grains || (!stirring && !grains.moving)) return;

    const { push, home, speed, lightness, heading, stiffness } = grains;
    const offset = push.array;
    const carry = Math.min(1 / delta, STIR_SPEED / (step || 1));
    const grip = 1 - Math.exp(-delta * STIR_GRIP);
    let restless = false;
    for (let index = 0; index < pointCount; index += 1) {
      const a = index * 2;
      const b = a + 1;
      if (stirring) {
        // Distance to the path of the pointer since the last frame, not to its last
        // position: a quick gesture would jump over the grains.
        const gapX = home[index * 3] + offset[a] - hand.x;
        const gapY = home[index * 3 + 1] + offset[b] - hand.y;
        const along = clamp01((gapX * stepX + gapY * stepY) / (step * step));
        const asideX = gapX - stepX * along;
        const asideY = gapY - stepY * along;
        const distance = Math.hypot(asideX, asideY);
        if (distance < STIR_RADIUS) {
          const near = (1 - (distance / STIR_RADIUS) ** 2) ** 2;
          // Mostly along the gesture, and a little out of its way.
          const spread = 0.45 * step / (distance + 0.12);
          const windX = (stepX + asideX * spread) * carry;
          const windY = (stepY + asideY * spread) * carry;
          const hold = near * grip * lightness[index];
          const turn = heading[index];
          speed[a] += (windX - windY * turn - speed[a]) * hold;
          speed[b] += (windY + windX * turn - speed[b]) * hold;
        }
      }
      const damping = Math.exp(-1.7 * Math.sqrt(stiffness[index]) * delta);
      speed[a] = (speed[a] - offset[a] * stiffness[index] * delta) * damping;
      speed[b] = (speed[b] - offset[b] * stiffness[index] * delta) * damping;
      offset[a] += speed[a] * delta;
      offset[b] += speed[b] * delta;
      restless ||= Math.abs(offset[a]) + Math.abs(offset[b]) + Math.abs(speed[a]) + Math.abs(speed[b]) > 0.002;
    }
    if (!restless) {
      offset.fill(0);
      speed.fill(0);
    }
    grains.moving = restless;
    hand.x += stepX;
    hand.y += stepY;
    push.needsUpdate = true;
  };

  const render = () => {
    if (!running || disposed) return;
    rafId = window.requestAnimationFrame(render);

    const delta = Math.min(clock.getDelta(), 0.1);
    advance(delta);
    const p = easedProgress;
    const resting = reducedMotion || still;
    if (!resting) {
      elapsed += delta;
      uniforms.uOrbit.value += delta * 0.022;
    }
    if (!reducedMotion && delta && width) stirDust(delta);
    uniforms.uProgress.value = p;
    uniforms.uTime.value = elapsed;
    if (born !== p >= BORN) {
      born = !born;
      host.classList.toggle('is-born', born);
    }

    const apart = smoothstep(CONVERGE[0] - 0.04, CONVERGE[1] - 0.04, p);
    orbitGroup.visible = apart < 1;
    rings.forEach(({ line, material, opacity, tilt }) => {
      line.rotation.x = apart * tilt;
      line.rotation.y = apart * tilt * 0.6;
      material.opacity = opacity * (1 - apart) * smoothstep(0.02, 0.24, p);
    });

    const flight = smoothstep(CONVERGE[0], CONVERGE[1] - 0.02, p);
    const fade = 1 - smoothstep(FORM[0] - 0.03, FORM[0] + 0.03, p);
    sourceStars.forEach((item, index) => {
      item.group.visible = starsHere && fade > 0;
      item.group.position.set(...placeStar(index, flight));
      item.group.scale.setScalar(starScale(index) * mix(1, 0.6, flight) * (1 + Math.sin(elapsed * 2.2 + index) * 0.045));
      item.material.opacity = fade;
      item.ringMaterial.opacity = fade * 0.58 * (1 - flight);
      item.ring.rotation.z = elapsed * (index % 2 ? 0.18 : -0.15);
    });

    const spread = clamp01((p - FORM[0] + 0.01) / 0.17);
    wave.visible = spread > 0 && spread < 1;
    const front = 0.2 + (1 - (1 - spread) ** 2) * ringRadius * 1.25;
    wave.scale.set(front, front * 0.36, 1);
    waveMaterial.opacity = 0.6 * (1 - spread) ** 1.5;
    waveMaterial.color.copy(accent).lerp(brassTint, 0.35);

    // At rest, drawn again only when the scroll, the wish or the pointer changed it.
    const image = [p, elapsed, accent.getHex(), chosenStar, starsHere, points?.geometry.id, grains?.push.version].join();
    if (resting && image === drawn) return;
    drawn = image;
    renderer.render(scene, camera);
  };
  const onContextRestored = () => { drawn = ''; };
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  // Wait for the editorial font so the particle mask matches the actual heading.
  const fontReady = document.fonts?.load
    ? document.fonts.load('400 180px "Instrument Serif"').catch(() => undefined)
    : Promise.resolve();
  fontReady.then(() => {
    if (disposed) return;
    resize();
    if (!pointCount) {
      host.classList.add('is-static');
      section.classList.remove('is-held');
      canvas.hidden = true;
      stop();
      return;
    }
    host.classList.add('is-webgl');
  });

  const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(host);
  resizeObserver?.observe(canvas);
  if (!resizeObserver) window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  // Leaves room to scroll while the year is being written. Set right away: the
  // scroll triggers of the page are measured after this module is created.
  if (!reducedMotion) section.classList.add('is-held');
  start();

  return {
    setProgress(progress) {
      if (!reducedMotion) targetProgress = clamp01(progress);
    },
    // `rank` of the selected star; before any choice, null and -1.
    setAccent(color, rank) {
      accent.set(color ?? CHAMPAGNE);
      chosenStar = rank;
    },
    // Where a star waits before the convergence, in viewport pixels.
    locateStar(index) {
      const { left, top } = canvas.getBoundingClientRect();
      const [x, y, z] = placeStar(index, 0);
      const zoom = unit * CAMERA_Z / (CAMERA_Z - z);
      return {
        x: left + width / 2 + x * zoom,
        y: top + height / 2 - y * zoom,
        size: starRadius * 2 * starScale(index) * zoom
      };
    },
    // Holds the orbits and the shimmer of the dust, never the writing of the year.
    setStill(value) { still = value; },
    // False while the stars are still on their way from the astrolabe.
    setStarsHere(here) {
      starsHere = here;
    },
    reset() {
      if (reducedMotion) return;
      targetProgress = 0;
      easedProgress = 0;
      born = false;
      host.classList.remove('is-born');
    },
    resize,
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      stop();
      listening.abort();
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (!resizeObserver) window.removeEventListener('resize', resize);
      observer?.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.dispose();
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
    }
  };
}
