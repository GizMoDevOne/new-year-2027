import * as THREE from 'three';

const NOOP = {
  setProgress() {},
  setAccent() {},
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

/**
 * Act IV — four selected stars leave their armillary orbits, meet at one point,
 * then write the year 2027 in a field of individually animated particles.
 * The HTML heading remains the accessible fallback if WebGL is unavailable.
 */
export function createYearReveal() {
  const host = document.querySelector('#year-stage');
  const canvas = document.querySelector('#year-canvas');
  if (!host || !canvas) return NOOP;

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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 2.5, -2.5, 0.1, 40);
  camera.position.set(0, 0, 12);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight('#a9a08c', 0.6));
  const warmKey = new THREE.PointLight('#dfc798', 1.35, 18);
  warmKey.position.set(-2.2, 2.4, 4.5);
  scene.add(warmKey);
  const coolFill = new THREE.PointLight('#8ea7b5', 0.75, 16);
  coolFill.position.set(3.8, -1.6, 3);
  scene.add(coolFill);

  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);
  const orbitMaterials = [];
  [
    { rx: 4.35, ry: 1.56, rotation: -0.16, opacity: 0.2 },
    { rx: 3.65, ry: 1.93, rotation: 0.34, opacity: 0.15 },
    { rx: 4.8, ry: 1.1, rotation: -0.48, opacity: 0.12 }
  ].forEach((spec, index) => {
    const vertices = [];
    for (let point = 0; point <= 180; point += 1) {
      const angle = (point / 180) * Math.PI * 2;
      const x = Math.cos(angle) * spec.rx;
      const y = Math.sin(angle) * spec.ry;
      vertices.push(new THREE.Vector3(
        x * Math.cos(spec.rotation) - y * Math.sin(spec.rotation),
        x * Math.sin(spec.rotation) + y * Math.cos(spec.rotation),
        -0.35 - index * 0.08
      ));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(vertices);
    const material = new THREE.LineBasicMaterial({
      color: index === 1 ? '#8ea7b5' : '#b99a65',
      transparent: true,
      opacity: spec.opacity,
      depthWrite: false
    });
    orbitMaterials.push(material);
    orbitGroup.add(new THREE.LineLoop(geometry, material));
  });

  const sourceStars = [];
  const starGeometry = new THREE.OctahedronGeometry(0.095, 0);
  const starColors = ['#dfc798', '#c98380', '#8ea7b5', '#a4b489'];
  starColors.forEach((color, index) => {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const star = new THREE.Mesh(starGeometry, material);
    group.add(star);
    const ringMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.58, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.0045, 5, 48), ringMaterial);
    ring.rotation.x = Math.PI * 0.32;
    group.add(ring);
    scene.add(group);
    sourceStars.push({ group, star, ring, material, ringMaterial, index });
  });

  const centreFlare = new THREE.Group();
  const flareCoreMaterial = new THREE.MeshBasicMaterial({ color: '#f5e8c9', transparent: true, opacity: 0 });
  const flareCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), flareCoreMaterial);
  centreFlare.add(flareCore);
  const flareRingMaterial = new THREE.MeshBasicMaterial({ color: '#dfc798', transparent: true, opacity: 0, side: THREE.DoubleSide });
  const flareRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.006, 5, 80), flareRingMaterial);
  centreFlare.add(flareRing);
  scene.add(centreFlare);

  let width = 1;
  let height = 1;
  let viewWidth = 10;
  let viewHeight = 5;
  let targetAccent = new THREE.Color('#dfc798');
  const currentAccent = targetAccent.clone();
  const brassTint = new THREE.Color('#b99a65');
  const coolTint = new THREE.Color('#8ea7b5');
  let targetProgress = reducedMotion ? 1 : 0;
  let easedProgress = reducedMotion ? 1 : 0;
  let rafId = 0;
  let visible = true;
  let disposed = false;
  let points = null;
  let pointGeometry = null;
  let pointMaterial = null;
  let startPositions = new Float32Array(0);
  let targetPositions = new Float32Array(0);
  let nucleusPositions = new Float32Array(0);
  let driftValues = new Float32Array(0);
  let colourValues = new Float32Array(0);
  let pointCount = 0;
  const clock = new THREE.Clock();

  const sourceCoordinates = () => [
    [0, viewHeight * 0.40],
    [viewWidth * 0.42, 0],
    [0, -viewHeight * 0.40],
    [-viewWidth * 0.42, 0]
  ];

  const makeLetterTargets = () => {
    const mask = document.createElement('canvas');
    const ctx = mask.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];

    mask.width = Math.max(320, Math.round(width));
    mask.height = Math.max(180, Math.round(height));
    const fontSize = Math.min(mask.height * (isSmall ? 0.79 : 0.86), mask.width * 0.31);
    ctx.clearRect(0, 0, mask.width, mask.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${fontSize}px "Instrument Serif", Georgia, serif`;
    ctx.fillText('2027', mask.width / 2, mask.height * 0.52);

    const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
    const sampleStep = 4;
    const candidates = [];
    for (let y = 0; y < mask.height; y += sampleStep) {
      for (let x = 0; x < mask.width; x += sampleStep) {
        const alpha = pixels[(y * mask.width + x) * 4 + 3];
        if (alpha > 100) {
          const wx = (x / mask.width - 0.5) * viewWidth * 0.84;
          const wy = (0.52 - y / mask.height) * viewHeight * 0.84;
          candidates.push([wx, wy, (Math.random() - 0.5) * 0.08]);
        }
      }
    }

    const limit = isSmall ? 2600 : 5200;
    if (candidates.length > limit) {
      const stride = candidates.length / limit;
      return Array.from({ length: limit }, (_, index) => candidates[Math.floor(index * stride)]);
    }
    return candidates;
  };

  const rebuildParticles = () => {
    const targets = makeLetterTargets();
    if (!targets.length) return;

    pointCount = targets.length;
    startPositions = new Float32Array(pointCount * 3);
    targetPositions = new Float32Array(pointCount * 3);
    nucleusPositions = new Float32Array(pointCount * 3);
    driftValues = new Float32Array(pointCount);
    colourValues = new Float32Array(pointCount * 3);
    const origins = sourceCoordinates();
    const gold = new THREE.Color('#e3d1a8');
    const accentTint = currentAccent.clone();

    for (let index = 0; index < pointCount; index += 1) {
      const i3 = index * 3;
      const sourceIndex = index % 4;
      const [sx, sy] = origins[sourceIndex];
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.08 + Math.random() * 0.48;
      startPositions[i3] = sx + Math.cos(angle) * spread;
      startPositions[i3 + 1] = sy + Math.sin(angle) * spread;
      startPositions[i3 + 2] = (Math.random() - 0.5) * 0.34;

      targetPositions[i3] = targets[index][0];
      targetPositions[i3 + 1] = targets[index][1];
      targetPositions[i3 + 2] = targets[index][2];
      nucleusPositions[i3] = (Math.random() - 0.5) * 0.58;
      nucleusPositions[i3 + 1] = (Math.random() - 0.5) * 0.42;
      nucleusPositions[i3 + 2] = (Math.random() - 0.5) * 0.16;
      driftValues[index] = (Math.random() - 0.5) * 0.9;

      const tint = gold.clone().lerp(accentTint, 0.25 + Math.random() * 0.56);
      const brightness = 0.72 + Math.random() * 0.38;
      colourValues[i3] = Math.min(1, tint.r * brightness);
      colourValues[i3 + 1] = Math.min(1, tint.g * brightness);
      colourValues[i3 + 2] = Math.min(1, tint.b * brightness);
    }

    if (points) {
      scene.remove(points);
      pointGeometry.dispose();
      pointMaterial.dispose();
    }
    pointGeometry = new THREE.BufferGeometry();
    pointGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pointCount * 3), 3));
    pointGeometry.setAttribute('color', new THREE.BufferAttribute(colourValues, 3));
    pointMaterial = new THREE.PointsMaterial({
      size: isSmall ? 0.026 : 0.022,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    points = new THREE.Points(pointGeometry, pointMaterial);
    points.frustumCulled = false;
    scene.add(points);
    updateParticlePositions(reducedMotion ? 1 : easedProgress, 0);
  };

  const updateParticlePositions = (progress, elapsed) => {
    if (!points) return;
    const converge = smoothstep(0.04, 0.5, progress);
    const form = smoothstep(0.43, 0.93, progress);
    const positionAttribute = pointGeometry.getAttribute('position');
    const array = positionAttribute.array;

    for (let index = 0; index < pointCount; index += 1) {
      const i3 = index * 3;
      const sx = mix(startPositions[i3], nucleusPositions[i3], converge);
      const sy = mix(startPositions[i3 + 1], nucleusPositions[i3 + 1], converge);
      const sz = mix(startPositions[i3 + 2], nucleusPositions[i3 + 2], converge);
      const tx = targetPositions[i3];
      const ty = targetPositions[i3 + 1];
      const tz = targetPositions[i3 + 2];
      const arcIn = Math.sin(converge * Math.PI) * driftValues[index] * 0.44;
      const arcOut = Math.sin(form * Math.PI) * driftValues[index] * 0.22;
      const midX = mix(sx + arcIn, tx + arcOut, form);
      const midY = mix(sy - arcIn * 0.55, ty + arcOut * 0.6, form);
      const stillness = reducedMotion ? 0 : (1 - form) * 0.012;
      array[i3] = midX + Math.sin(elapsed * 0.55 + index * 0.17) * stillness;
      array[i3 + 1] = midY + Math.cos(elapsed * 0.48 + index * 0.11) * stillness;
      array[i3 + 2] = mix(sz, tz, form);
    }
    positionAttribute.needsUpdate = true;
  };

  const resize = () => {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    isSmall = window.innerWidth < 760;
    viewHeight = 5.2;
    viewWidth = viewHeight * (width / height);
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.15 : 1.5));
    renderer.setSize(width, height, false);
    rebuildParticles();
    const origins = sourceCoordinates();
    sourceStars.forEach((item, index) => item.group.position.set(origins[index][0], origins[index][1], 0.15));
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

  const render = () => {
    if (!running || disposed) return;
    rafId = window.requestAnimationFrame(render);
    if (!visible || document.hidden) return;

    const elapsed = clock.getElapsedTime();
    easedProgress += (targetProgress - easedProgress) * (reducedMotion ? 1 : 0.075);
    const p = clamp01(easedProgress);
    currentAccent.lerp(targetAccent, 0.055);
    warmKey.color.copy(currentAccent);
    coolFill.color.copy(currentAccent).lerp(coolTint, 0.45);

    orbitGroup.rotation.z = reducedMotion ? 0 : elapsed * 0.025 * (1 - p * 0.8);
    orbitGroup.scale.setScalar(1 - smoothstep(0.16, 0.76, p) * 0.3);
    orbitMaterials.forEach((material, index) => {
      material.opacity = [0.2, 0.15, 0.12][index] * (1 - smoothstep(0.14, 0.68, p));
      material.color.copy(currentAccent).lerp(brassTint, 0.55);
    });

    const origins = sourceCoordinates();
    const starFlight = smoothstep(0.08, 0.63, p);
    sourceStars.forEach((item, index) => {
      const [sx, sy] = origins[index];
      item.group.position.set(mix(sx, 0, starFlight), mix(sy, 0, starFlight), 0.2);
      const starScale = mix(1, 0.05, smoothstep(0.43, 0.72, p));
      item.group.scale.setScalar(starScale * (reducedMotion ? 1 : 1 + Math.sin(elapsed * 2.2 + index) * 0.045));
      const alpha = 1 - smoothstep(0.48, 0.72, p);
      item.material.opacity = alpha;
      item.ringMaterial.opacity = alpha * 0.58;
      item.ring.rotation.z = reducedMotion ? 0 : elapsed * (index % 2 ? 0.18 : -0.15);
    });

    const flare = smoothstep(0.34, 0.57, p) * (1 - smoothstep(0.61, 0.78, p));
    centreFlare.scale.setScalar(0.7 + flare * 1.35);
    flareCoreMaterial.opacity = flare * 0.95;
    flareRingMaterial.opacity = flare * 0.62;
    flareRing.rotation.z = reducedMotion ? 0 : elapsed * 0.32;

    updateParticlePositions(p, elapsed);
    if (pointMaterial) {
      pointMaterial.opacity = 0.18 + smoothstep(0.12, 0.62, p) * 0.78;
      pointMaterial.size = (isSmall ? 0.024 : 0.022) + smoothstep(0.72, 0.96, p) * 0.012;
    }

    renderer.render(scene, camera);
  };

  // Wait for the editorial font so the particle mask matches the actual heading.
  const fontReady = document.fonts?.load
    ? document.fonts.load('400 180px "Instrument Serif"').catch(() => undefined)
    : Promise.resolve();
  fontReady.then(() => {
    if (disposed) return;
    resize();
    if (!pointCount) {
      host.classList.add('is-static');
      canvas.hidden = true;
      stop();
      return;
    }
    host.classList.add('is-webgl');
    if (reducedMotion) {
      targetProgress = 1;
      easedProgress = 1;
      updateParticlePositions(1, 0);
    }
  });

  const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(host);
  if (!resizeObserver) window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  start();

  return {
    setProgress(progress) {
      targetProgress = reducedMotion ? 1 : clamp01(progress);
    },
    setAccent(color) {
      if (!color) return;
      try {
        targetAccent.set(color);
        currentAccent.copy(targetAccent);
        if (pointCount) {
          rebuildParticles();
          updateParticlePositions(reducedMotion ? 1 : easedProgress, 0);
        }
      } catch (error) {
        console.warn('Couleur de destination invalide pour la révélation 2027.', error);
      }
    },
    reset() {
      targetProgress = reducedMotion ? 1 : 0;
      easedProgress = targetProgress;
      updateParticlePositions(easedProgress, 0);
    },
    resize,
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      stop();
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
