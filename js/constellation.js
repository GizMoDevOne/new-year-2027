import * as THREE from './vendor/three-0.170.0.module.min.js';

// What the last letter becomes: a comet, a burst, then a name written in stars.
// Every distance is in CSS pixels from the centre of the screen, upwards.
const SERIF = '"Instrument Serif", Georgia, serif';
const PAPER = '#f6ecd8';

// Below this size (CSS pixels) a letter is too small to be drawn by its outline.
const OUTLINE_FROM = 40;

const between = (low, high) => low + Math.random() * (high - low);

// Raw screen values: these shaders write straight to the screen.
const screenColor = (color) => new THREE.Color(color).convertLinearToSRGB();

/* ---- From words to stars ------------------------------------------------ */

// The lines of a text at a given size, or null when a word is wider than the room.
// A compound name may be cut after its hyphen.
function wrap(pen, text, width, breakWords) {
  const lines = [];
  let line = '';
  const parts = text.split(/\s+/).filter(Boolean).flatMap((word) => word.split(/([^-]+-+)/).filter(Boolean)
    .map((part, index) => ({ word: part, space: index ? '' : ' ' })));
  for (const { word, space } of parts) {
    const longer = line ? line + space + word : word;
    if (pen.measureText(longer).width <= width) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    if (pen.measureText(word).width <= width) continue;
    if (!breakWords) return null;
    line = '';
    for (const letter of word) {
      if (line && pen.measureText(line + letter).width > width) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  return line ? [...lines, line] : lines;
}

// The largest size at which the text holds in the room. Measured at one size only:
// changing the font of a canvas is slow.
function fit(pen, text, { style = '', width, height, largest }) {
  pen.font = `${style} 400 100px ${SERIF}`;
  for (let size = largest; size > 12; size *= 0.96) {
    const lines = wrap(pen, text, width * 100 / size, size < OUTLINE_FROM);
    if (!lines) continue;
    // The accent of a capital needs more room, or it climbs on the line above.
    const lifts = lines.map((line) => Math.max(0, pen.measureText(line).actualBoundingBoxAscent / 100 - 0.76));
    if (blockHeight({ size, lines, lifts }) <= height) return { size, lines, lifts, style };
  }
  return { size: 12, lines: [text], lifts: [0], style };
}
const blockHeight = ({ size, lines, lifts }) => size * lifts.reduce((sum, lift) => sum + lift, lines.length * 0.92);

// The greeting above the name, both centred in the room. A long name stays on one
// line as long as its letters can be drawn, and the greeting steps back with it.
function compose(pen, name, width, height) {
  if (!name) return [fit(pen, 'Bonne année', { style: 'italic', width, height, largest: 210 })];
  pen.font = `400 100px ${SERIF}`;
  const whole = width * 99 / pen.measureText(name).width;
  const onOneLine = whole >= OUTLINE_FROM;
  const greeting = fit(pen, 'Bonne année', {
    style: 'italic', width, height: height * 0.3, largest: onOneLine ? Math.min(118, Math.max(64, whole * 0.9)) : 118
  });
  const room = height - greeting.size * 1.06;
  return [greeting, fit(pen, name, { width, height: room, largest: onOneLine ? Math.min(310, whole) : 310 })];
}

// Follows the edge of the ink, pixel by pixel, into closed loops.
function outlines(isInk, columns, rows) {
  const next = new Map();
  const key = (x, y) => y * (columns + 1) + x;
  const edge = (x0, y0, x1, y1) => {
    const from = key(x0, y0);
    if (!next.has(from)) next.set(from, []);
    next.get(from).push([x1, y1]);
  };
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      if (!isInk(x, y)) continue;
      if (!isInk(x, y - 1)) edge(x, y, x + 1, y);
      if (!isInk(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (!isInk(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
      if (!isInk(x - 1, y)) edge(x, y + 1, x, y);
    }
  }
  const loops = [];
  for (const [start, ways] of next) {
    while (ways.length) {
      const loop = [];
      let from = start;
      while (next.get(from)?.length) {
        const point = next.get(from).pop();
        loop.push(point);
        from = key(...point);
      }
      if (loop.length > 12) loops.push(loop);
    }
  }
  return loops;
}

// Keeps only the points that give a loop its shape: the stars of the constellation.
function simplify(loop, tolerance) {
  const keep = new Uint8Array(loop.length);
  const opposite = Math.floor(loop.length / 2);
  keep[0] = 1;
  keep[opposite] = 1;
  const spans = [[0, opposite], [opposite, loop.length]];
  while (spans.length) {
    const [first, last] = spans.pop();
    const [ax, ay] = loop[first];
    const [bx, by] = loop[last % loop.length];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    let farthest = 0;
    let worst = tolerance;
    for (let i = first + 1; i < last; i += 1) {
      const gap = Math.abs((bx - ax) * (ay - loop[i][1]) - (ax - loop[i][0]) * (by - ay)) / length;
      if (gap > worst) {
        worst = gap;
        farthest = i;
      }
    }
    if (!farthest) continue;
    keep[farthest] = 1;
    spans.push([first, farthest], [farthest, last]);
  }
  return loop.filter((_, index) => keep[index]);
}

// Stars and segments of the text, from the centre of the room.
function chart(name, width, height, tint) {
  const mask = document.createElement('canvas');
  const pen = mask.getContext('2d', { willReadFrequently: true });
  const scale = width * height > 700000 ? 1.5 : 2;
  mask.width = Math.ceil(width * scale);
  mask.height = Math.ceil(height * scale);
  const blocks = compose(pen, name, width * 0.96, height * 0.94);
  const gap = blocks[0].size * 0.14;
  const total = blocks.reduce((sum, block) => sum + blockHeight(block), 0) + (blocks.length - 1) * gap;

  const stars = [];
  const segments = [];
  let top = (height - total) / 2;
  blocks.forEach(({ size, lines, lifts, style }, block) => {
    if (block) top += gap;
    const isName = block > 0 || blocks.length === 1;
    const white = screenColor('#fffaf0');
    const color = screenColor(isName ? tint : PAPER);
    // Large letters need larger grains to stand out as much as small ones.
    const weight = 0.85 + size / 420;
    lines.forEach((line, index) => {
      top += lifts[index] * size;
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.font = `${style} 400 ${size}px ${SERIF}`;
      pen.textAlign = 'center';
      pen.fillStyle = '#fff';
      pen.fillText(line, width / 2, top + size * 0.74);
      top += size * 0.92;

      // Only the band of this line is read, accents and tails included.
      const above = Math.max(0, Math.floor((top - size * 1.2) * scale));
      const rows = Math.min(mask.height, Math.ceil((top + size * 0.25) * scale)) - above;
      const { data } = pen.getImageData(0, above, mask.width, rows);
      const isInk = (x, y) => x >= 0 && y >= 0 && x < mask.width && y < rows && data[(y * mask.width + x) * 4 + 3] > 120;
      // Written from left to right, the greeting first.
      const order = (x) => (block ? 0.35 : 0) + (x / width) * (blocks.length > 1 ? 0.65 : 1);
      const put = (px, py) => ({ x: px / scale - width / 2, y: height / 2 - (py + above) / scale });

      if (size >= OUTLINE_FROM) {
        outlines(isInk, mask.width, rows).forEach((loop) => {
          const points = simplify(loop, Math.max(0.9, size * 0.011) * scale);
          points.forEach(([px, py], index) => {
            const from = put(px, py);
            const [nx, ny] = points[(index + 1) % points.length];
            segments.push({ from, to: put(nx, ny), order: order(px / scale), color });
            const major = Math.random() < (isName ? 0.14 : 0.06);
            stars.push({
              ...from, order: order(px / scale), light: 1, spiked: major ? 1 : 0,
              size: major ? between(20, 40) * Math.min(1, 0.45 + size / 260) : between(2.8, 6) * weight,
              color: color.clone().lerp(white, major ? 0.5 : between(0, 0.3))
            });
          });
        });
      }

      // The dust between the lines, which gives the letters their body.
      const small = size < OUTLINE_FROM;
      const cell = small ? 1.7 : Math.max(2.3, size * 0.019);
      for (let y = 0; y < rows / scale; y += cell) {
        for (let x = 0; x < width; x += cell) {
          const px = (x + Math.random() * cell) * scale;
          const py = (y + Math.random() * cell) * scale;
          if (!isInk(Math.floor(px), Math.floor(py))) continue;
          stars.push({
            ...put(px, py), order: order(px / scale), spiked: 0,
            light: small ? 1 : between(0.4, 1), size: between(1.6, 3.6) * weight,
            color: color.clone().lerp(white, Math.random() * 0.15)
          });
        }
      }
    });
  });
  return { stars, segments };
}

/* ---- Shaders ------------------------------------------------------------- */

const toScreen = `
  uniform vec2 uScreen;
  vec4 onScreen(vec2 spot) { return vec4(spot / uScreen * 2.0, 0.0, 1.0); }
`;

// Thrown out by the burst, slowed down by nothing in particular, then called home.
// The sparks are thrown too, and never come back.
const starMotion = `
  attribute vec2 aHome;
  attribute vec3 aSeed;
  attribute float aOrder;
  attribute float aSpark;
  uniform float uClock;
  uniform float uReach;
  vec2 way(float t) {
    t = max(t, 0.0);
    float angle = aSeed.x * 6.28319;
    vec2 ray = vec2(cos(angle), sin(angle));
    if (aSpark > 0.5) return ray * uReach * (0.5 + 2.6 * aSeed.y) * (1.0 - exp(-1.5 * t)) - vec2(0.0, 26.0 * t * t);
    float reach = uReach * sqrt(aSeed.y);
    float back = clamp((t - 0.4 - aOrder * 0.6 - aSeed.z * 0.3) / 1.15, 0.0, 1.0);
    back = back * back * back * (back * (back * 6.0 - 15.0) + 10.0);
    vec2 thrown = ray * reach * (1.0 - exp(-3.4 * t));
    return mix(thrown, aHome, back) + vec2(-ray.y, ray.x) * sin(3.14159 * back) * reach * 0.24;
  }
`;

const starVertexShader = `
  attribute vec3 aColor;
  attribute vec3 aLook; // size, light, spikes
  uniform float uTime;
  uniform float uTwinkle;
  uniform float uPixels;
  uniform float uLight;
  uniform float uCrowd;
  uniform vec2 uCentre;
  varying vec3 vColor;
  varying float vSpiked;
  ${toScreen}
  ${starMotion}
  void main() {
    gl_Position = onScreen(uCentre + way(uClock));
    float heat = exp(-2.4 * uClock);
    // Once the name is written, its bright stars glint in turn, each at its own pace.
    float pace = mix(3.0, 7.5, aSeed.z);
    float since = mod(uTime + aSeed.x * pace, pace);
    float glint = sin(3.14159 * min(1.0, since / 0.95));
    glint *= glint * aLook.z * (1.0 - aSpark) * uTwinkle * smoothstep(3.0, 4.0, uClock);
    gl_PointSize = aLook.x * uPixels * (1.0 + 1.6 * heat + aSpark * uClock * 1.4 * aSeed.z + 0.7 * glint);
    // All in one place they would burn the picture: they share the light at first.
    float light = aLook.y * mix(uCrowd, 1.0, smoothstep(0.0, 0.5, uClock));
    // One small star in five shimmers more than the others.
    light *= 1.0 + uTwinkle * mix(0.18, 0.6, step(0.8, aSeed.y)) * sin(uTime * (0.8 + aSeed.z * 2.2) + aSeed.x * 40.0);
    light *= mix(1.0, exp(-1.15 * uClock) * (1.0 - smoothstep(2.4, 4.0, uClock)), aSpark);
    vColor = mix(aColor, vec3(1.0, 0.98, 0.93), glint * 0.6) * light * (1.0 + glint) * uLight;
    vSpiked = aLook.z;
  }
`;
const starShader = `
  varying vec3 vColor;
  varying float vSpiked;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float d = length(p);
    float edge = 1.0 - smoothstep(0.7, 1.0, d);
    float disc = exp(-d * d * 4.2);
    // The four rays of a bright star seen through a telescope.
    vec2 q = abs(p);
    float rays = exp(-q.x * 34.0 - q.y * 3.6) + exp(-q.y * 34.0 - q.x * 3.6);
    float shape = mix(disc, min(1.4, exp(-d * d * 60.0) * 1.4 + rays * 0.85), vSpiked);
    gl_FragColor = vec4(vColor * shape * edge, 1.0);
  }
`;

// The same stars drawn as hairs of light while they fly.
const streakVertexShader = `
  attribute vec3 aColor;
  attribute float aTail;
  uniform float uLight;
  uniform float uCrowd;
  uniform vec2 uCentre;
  varying vec3 vColor;
  ${toScreen}
  ${starMotion}
  void main() {
    vec2 head = way(uClock);
    vec2 tail = way(uClock - 0.055);
    gl_Position = onScreen(uCentre + mix(head, tail, aTail));
    float speed = smoothstep(3.0, 34.0, distance(head, tail));
    float life = mix(1.0, exp(-1.1 * uClock), aSpark);
    vColor = aColor * speed * life * (1.0 - aTail) * 0.75 * uLight
      * mix(uCrowd * 1.6, 1.0, smoothstep(0.0, 0.45, uClock));
  }
`;
const flatShader = `
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, 1.0); }
`;

const lineVertexShader = `
  attribute vec2 aFrom;
  attribute vec2 aTo;
  attribute float aEnd;
  attribute float aOrder;
  attribute vec3 aColor;
  uniform float uClock;
  uniform float uLight;
  uniform vec2 uCentre;
  varying vec3 vColor;
  ${toScreen}
  void main() {
    float drawn = clamp((uClock - 1.75 - aOrder * 0.95) / 0.5, 0.0, 1.0);
    gl_Position = onScreen(uCentre + mix(aFrom, aTo, aEnd * drawn));
    // Brighter while the pen is on it.
    vColor = aColor * step(0.001, drawn) * (0.82 + 0.4 * exp(-3.0 * max(0.0, uClock - 2.0 - aOrder * 0.95))) * uLight;
  }
`;

// One flash, then a thin ring that leaves through the edges of the screen.
const burstVertexShader = `
  uniform vec2 uScreen;
  varying vec2 vSpot;
  void main() {
    vSpot = position.xy * uScreen;
    gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
  }
`;
const burstShader = `
  uniform float uClock;
  uniform float uReach;
  uniform float uLight;
  uniform vec2 uCentre;
  uniform vec3 uTint;
  varying vec2 vSpot;
  void main() {
    vec2 p = vSpot - uCentre;
    float d = length(p);
    float core = exp(-d / (uReach * (0.05 + 0.34 * uClock))) * exp(-4.4 * uClock);
    float rays = exp(-abs(p.y) / 2.4) * exp(-abs(p.x) / (uReach * 0.42)) + exp(-abs(p.x) / 2.4) * exp(-abs(p.y) / (uReach * 0.42));
    float ring = (d - uReach * 2.6 * (1.0 - exp(-1.15 * uClock))) / (1.2 + uClock * 4.0);
    float light = core * 1.15 + rays * exp(-5.0 * uClock) + exp(-ring * ring) * exp(-1.7 * uClock) * 0.42;
    gl_FragColor = vec4(mix(uTint, vec3(1.0, 0.98, 0.93), clamp(core * 1.6, 0.0, 1.0)) * light * uLight, 1.0);
  }
`;

// The way of the comet: an S climbing to the place of the burst. It slows down as
// it goes away, like anything that leaves for good.
const cometMotion = `
  uniform vec2 uPath[4];
  uniform float uFlight;
  vec2 along(float f) {
    float u = 1.0 - pow(1.0 - clamp(f, 0.0, 1.0), 1.9);
    float v = 1.0 - u;
    return v * v * v * uPath[0] + 3.0 * v * v * u * uPath[1] + 3.0 * v * u * u * uPath[2] + u * u * u * uPath[3];
  }
`;
const tailVertexShader = `
  uniform vec3 uTint;
  uniform float uLight;
  varying vec3 vColor;
  varying float vAcross;
  ${toScreen}
  ${cometMotion}
  void main() {
    float f = uFlight - (1.0 - position.x) * 0.42;
    vec2 spot = along(f);
    vec2 heading = along(f + 0.012) - along(f - 0.012);
    vec2 side = length(heading) > 0.001 ? normalize(vec2(-heading.y, heading.x)) : vec2(0.0);
    float far = mix(1.0, 0.3, clamp(f, 0.0, 1.0));
    gl_Position = onScreen(spot + side * position.y * (0.6 + 4.2 * position.x * position.x) * far);
    vAcross = position.y;
    vColor = mix(uTint, vec3(1.0, 0.98, 0.92), position.x * position.x) * pow(position.x, 1.8) * step(0.0, f) * uLight;
  }
`;
const tailShader = `
  varying vec3 vColor;
  varying float vAcross;
  void main() { gl_FragColor = vec4(vColor * exp(-vAcross * vAcross * 3.0), 1.0); }
`;
const emberVertexShader = `
  attribute vec3 aSeed;
  attribute float aBirth;
  uniform vec3 uTint;
  uniform float uLight;
  uniform float uPixels;
  varying vec3 vColor;
  varying float vSpiked;
  ${toScreen}
  ${cometMotion}
  void main() {
    // The first point is the head of the comet, the others are what it loses.
    float head = step(aBirth, -0.5);
    float age = uFlight - aBirth;
    float angle = aSeed.x * 6.28319;
    vec2 drift = vec2(cos(angle), sin(angle)) * (8.0 + 46.0 * aSeed.y) * (1.0 - exp(-2.2 * age)) - vec2(0.0, 22.0 * age * age);
    vec2 spot = head > 0.5 ? along(uFlight) : along(aBirth) + drift;
    gl_Position = onScreen(spot);
    float far = clamp(head > 0.5 ? uFlight : aBirth, 0.0, 1.0);
    float ember = step(0.0, age) * exp(-3.0 * age) * (0.4 + 0.6 * sin(age * 26.0 + aSeed.x * 40.0) * aSeed.z + 0.3);
    // Once arrived it is a star among the others, holding its breath.
    float wait = max(0.0, uFlight - 1.0);
    float beat = mix(1.0, 0.72 + 0.28 * cos(wait * 14.0), step(0.001, wait));
    gl_PointSize = uPixels * (head > 0.5 ? mix(80.0, 58.0, far) * beat : mix(5.5, 2.4, far) * (0.6 + aSeed.y));
    vColor = mix(uTint, vec3(1.0, 0.98, 0.92), head > 0.5 ? 0.8 : aSeed.z * 0.7) * mix(ember, 1.0, head) * uLight;
    vSpiked = head;
  }
`;

/* ---- The object ----------------------------------------------------------- */

export function createConstellation({ sparks, reducedMotion }) {
  const object = new THREE.Group();
  object.visible = false;

  const shared = {
    uScreen: { value: new THREE.Vector2(1, 1) },
    uCentre: { value: new THREE.Vector2() },
    uClock: { value: 0 },
    uReach: { value: 1 },
    uTime: { value: 0 },
    uTwinkle: { value: reducedMotion ? 0 : 1 },
    uPixels: { value: 1 },
    uLight: { value: 1 },
    uCrowd: { value: 1 },
    uTint: { value: new THREE.Color() },
    uFlight: { value: 0 },
    uPath: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) }
  };
  const layer = (Kind, vertexShader, fragmentShader) => {
    const mesh = new Kind(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    object.add(mesh);
    return mesh;
  };
  const burst = layer(THREE.Mesh, burstVertexShader, burstShader);
  const lines = layer(THREE.LineSegments, lineVertexShader, flatShader);
  const streaks = layer(THREE.LineSegments, streakVertexShader, flatShader);
  const stars = layer(THREE.Points, starVertexShader, starShader);
  const tail = layer(THREE.Mesh, tailVertexShader, tailShader);
  const embers = layer(THREE.Points, emberVertexShader, starShader);

  // `position` is only there to give Three.js the number of points to draw.
  const fill = (mesh, count, attributes) => {
    const geometry = new THREE.BufferGeometry();
    Object.entries({ position: [3, () => [0, 0, 0]], ...attributes }).forEach(([name, [size, read]]) => {
      const values = new Float32Array(count * size);
      for (let i = 0; i < count; i += 1) values.set(read(i), i * size);
      geometry.setAttribute(name, new THREE.BufferAttribute(values, size));
    });
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  };

  burst.geometry.dispose();
  burst.geometry = new THREE.PlaneGeometry(1, 1);
  const TAIL_STEPS = 72;
  fill(tail, (TAIL_STEPS + 1) * 2, { position: [3, (i) => [Math.floor(i / 2) / TAIL_STEPS, i % 2 ? 1 : -1, 0]] });
  tail.geometry.setIndex(Array.from({ length: TAIL_STEPS }, (_, i) => [0, 1, 2, 1, 3, 2].map((corner) => i * 2 + corner)).flat());
  const seeds = Array.from({ length: 420 }, () => [Math.random(), Math.random(), Math.random()]);
  fill(embers, seeds.length, { aSeed: [3, (i) => seeds[i]], aBirth: [1, (i) => [i ? Math.random() * 0.96 : -1]] });

  let text = null; // { name, color, box }
  let drawnAt = '';
  let ready = false;

  const redraw = () => {
    const { name, color, box } = text;
    const map = chart(name, box.clientWidth, box.clientHeight, color);
    const white = screenColor('#fffaf0');
    const tint = screenColor(color);
    const flying = Array.from({ length: reducedMotion ? 0 : sparks }, () => ({
      x: 0, y: 0, order: 0, spark: 1, spiked: Math.random() < 0.05 ? 1 : 0, light: between(0.5, 1), size: between(2, 5),
      color: tint.clone().lerp(white, Math.random())
    }));
    flying.forEach((star) => { if (star.spiked) star.size *= 5; });
    const all = [...map.stars, ...flying].map((star) => ({ ...star, seed: [Math.random(), Math.random(), Math.random()] }));
    shared.uCrowd.value = Math.min(1, 700 / all.length);
    const shape = (read) => ({
      aHome: [2, (i) => [read(i).x, read(i).y]],
      aSeed: [3, (i) => read(i).seed],
      aOrder: [1, (i) => [read(i).order]],
      aSpark: [1, (i) => [read(i).spark ?? 0]],
      aColor: [3, (i) => read(i).color.toArray()]
    });
    fill(stars, all.length, { ...shape((i) => all[i]), aLook: [3, (i) => [all[i].size, all[i].light, all[i].spiked]] });
    fill(streaks, all.length * 2, { ...shape((i) => all[i >> 1]), aTail: [1, (i) => [i % 2]] });
    const { segments } = map;
    fill(lines, segments.length * 2, {
      aFrom: [2, (i) => [segments[i >> 1].from.x, segments[i >> 1].from.y]],
      aTo: [2, (i) => [segments[i >> 1].to.x, segments[i >> 1].to.y]],
      aEnd: [1, (i) => [i % 2]],
      aOrder: [1, (i) => [segments[i >> 1].order]],
      aColor: [3, (i) => segments[i >> 1].color.toArray()]
    });
  };

  // Everything below is moved from outside, by one timeline.
  const constellation = {
    object,
    isPlaying: () => Boolean(text) && constellation.clock < 5,
    flight: 0, // 0 to 1: from the letter to its place in the sky, then its embers die
    clock: -1, // seconds since the burst, negative before it
    light: 1,
    write(name, color, box) {
      text = { name, color, box };
      drawnAt = '';
      ready = false;
      Object.assign(constellation, { flight: 0, clock: -1, light: 1 });
    },
    // Looking for the stars of a name takes a few images: to be asked for while
    // nothing moves.
    prepare() { ready = true; },
    erase() { text = null; },
    // `start` is where the letter turned into light, from the centre of the screen.
    start: { x: 0, y: 0 },
    // Answers with a summary of the image: the same one twice means nothing moved.
    draw(elapsed, width, height, pixelRatio) {
      // Never shown before it is set: it would burn white, or show the last name.
      object.visible = Boolean(text && ready && text.box.clientWidth);
      if (!object.visible) return '';
      const { box, color } = text;
      const size = `${box.clientWidth}x${box.clientHeight}`;
      if (size !== drawnAt) {
        drawnAt = size;
        redraw();
      }
      // The name belongs to the page: it scrolls with it.
      const room = box.getBoundingClientRect();
      const { clock, flight, light, start } = constellation;
      shared.uCentre.value.set(room.left + room.width / 2 - width / 2, height / 2 - room.top - room.height / 2);
      shared.uScreen.value.set(width, height);
      shared.uTint.value.copy(screenColor(color));
      shared.uPixels.value = pixelRatio;
      shared.uTime.value = elapsed;
      shared.uClock.value = Math.max(0, clock);
      shared.uFlight.value = flight;
      shared.uLight.value = light;
      shared.uReach.value = Math.min(width * 0.62, height * 0.72);
      const [from, low, high, to] = shared.uPath.value;
      const { x, y } = shared.uCentre.value;
      from.set(start.x, start.y);
      low.set(start.x - width * 0.52, start.y - height * 0.1);
      high.set(x + width * 0.5, y + height * 0.42);
      to.set(x, y);
      const after = clock >= 0;
      stars.visible = after;
      lines.visible = after;
      streaks.visible = after && clock < 4;
      burst.visible = after && clock < 4;
      tail.visible = flight > 0 && flight < 1.42;
      embers.visible = flight > 0 && !after;
      return [size, x, y, clock, flight, light].join();
    },
    dispose() {
      [burst, lines, streaks, stars, tail, embers].forEach((mesh) => {
        mesh.geometry.dispose();
        mesh.material.dispose();
      });
    }
  };
  return constellation;
}
