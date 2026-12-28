import * as THREE from 'three';

export function createCosmos() {
  const canvas = document.querySelector('#cosmos');
  if (!canvas) return { update() {}, setDispatch() {}, setVoyage() {}, resetDispatch() {}, resize() {}, dispose() {} };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    // The empty canvas stays: the star crossing still uses it as a night sheet.
    console.warn('WebGL indisponible : le ciel reste uni.', error);
    return { update() {}, setDispatch() {}, setVoyage() {}, resetDispatch() {}, resize() {}, dispose() {} };
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 140);
  camera.position.set(0, 0, 8);

  const starGroup = new THREE.Group();
  scene.add(starGroup);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let isSmall = window.matchMedia('(max-width: 760px)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const starCount = reducedMotion ? 320 : (isSmall ? 650 : 1150);
  const positions = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);
  for (let i = 0; i < starCount; i += 1) {
    const i3 = i * 3;
    positions[i3] = (Math.random() - 0.5) * 92;
    positions[i3 + 1] = (Math.random() - 0.5) * 58;
    positions[i3 + 2] = -Math.random() * 105 + 12;
    sizes[i] = Math.random() * 1.4 + 0.35;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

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

  const starMaterial = new THREE.PointsMaterial({
    map: discTexture,
    color: new THREE.Color('#d9cba9'),
    size: 0.075,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  starGroup.add(stars);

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
  let rafId = 0;
  let running = false;
  let ready = false;
  const clock = new THREE.Clock();
  let lastFrame = 0;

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
      name: 'Traverse', start: 0.25, end: 0.76, position: [0.1, 0.7, -25], color: '#8ea7b5',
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

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    isSmall = width < 760;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.1 : 1.35));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < 760 ? 61 : 54;
    camera.updateProjectionMatrix();
  };

  const render = () => {
    if (!running) return;
    rafId = window.requestAnimationFrame(render);
    if (document.hidden) return;
    const elapsed = clock.getElapsedTime();
    const motionFactor = reducedMotion ? 0 : 1;
    // The rates below are per frame at 60 Hz; other screens get the same pace.
    const frames = Math.min(4, (elapsed - lastFrame) * 60);
    lastFrame = elapsed;
    const ease = (rate) => 1 - (1 - rate) ** frames;
    pointer.x += (pointer.targetX - pointer.x) * ease(0.025);
    pointer.y += (pointer.targetY - pointer.y) * ease(0.025);
    if (reducedMotion) {
      easedDispatch = dispatchProgress;
      easedVoyage = voyageProgress;
    } else {
      easedDispatch += (dispatchProgress - easedDispatch) * ease(0.035);
      easedVoyage += (voyageProgress - easedVoyage) * ease(0.045);
    }

    starGroup.rotation.y = (reducedMotion ? 0 : pointer.x * 0.36 + Math.sin(elapsed * 0.035) * 0.035) + (reducedMotion ? 0 : storyProgress * 0.11 + easedDispatch * 0.055);
    starGroup.rotation.x = reducedMotion ? 0 : pointer.y * 0.25 + storyProgress * 0.025 - easedDispatch * 0.018;
    chartGroup.rotation.z = reducedMotion ? 0 : Math.sin(elapsed * 0.06) * 0.025 + easedDispatch * 0.035;
    navStar.position.y = reducedMotion ? 2.4 : 2.4 + Math.sin(elapsed * 0.35) * 0.16;
    beacon.rotation.y = reducedMotion ? 0 : elapsed * 0.12;
    beacon.rotation.x = reducedMotion ? 0 : Math.sin(elapsed * 0.2) * 0.08;
    beaconRing.rotation.z = reducedMotion ? 0 : elapsed * 0.08;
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
    const targetCameraZ = reducedMotion ? 8 : 8 - easedDispatch * 18 - chapterDrift - voyageTravel - Math.sin(storyProgress * Math.PI) * (dispatchComplete ? 0.35 : 1.1);
    const targetFov = reducedMotion ? 54 : 54 + easedDispatch * 11;
    if (reducedMotion) {
      camera.position.z = targetCameraZ;
      camera.fov = targetFov;
    } else {
      camera.position.z += (targetCameraZ - camera.position.z) * ease(0.045);
      camera.fov += (targetFov - camera.fov) * ease(0.035);
    }
    camera.updateProjectionMatrix();

    starMaterial.size = 0.075 + easedDispatch * 0.045 + Math.max(0, (storyProgress - 0.68) * 0.07);
    starMaterial.opacity = 0.72 + (reducedMotion ? 0 : Math.sin(elapsed * 0.4) * 0.045) + easedDispatch * 0.18;
    beacon.scale.setScalar(reducedMotion ? 0.82 : 0.82 + Math.sin(elapsed * 1.25) * 0.08 + easedDispatch * 0.22);
    beacon.material.opacity = 0.76 + easedDispatch * 0.2;
    chartGroup.scale.setScalar(1 + easedDispatch * 0.08 + Math.max(0, storyProgress - 0.7) * 0.3);
    celestialConstellations.forEach((item, index) => {
      const reveal = THREE.MathUtils.clamp((easedVoyage - item.start) / (item.end - item.start), 0, 1);
      item.lineMaterial.opacity = reveal * (index === 1 ? 0.28 : 0.22);
      item.nodeMaterial.opacity = reveal * 0.62;
      item.group.scale.setScalar(0.94 + reveal * 0.06);
      item.group.rotation.z += (index - 1) * 0.00008 * motionFactor * frames;
    });
    constellationLayer.position.x = pointer.x * 0.34;
    constellationLayer.position.y = -pointer.y * 0.22;
    stars.rotation.z += 0.00006 * motionFactor * frames;
    renderer.render(scene, camera);
  };

  const start = () => {
    if (running || !ready || document.hidden) return;
    running = true;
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
  renderer.compileAsync(scene, camera).catch(() => undefined).then(() => {
    ready = true;
    start();
  });

  return {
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
    resetDispatch() {
      dispatchProgress = 0;
      easedDispatch = 0;
      voyageProgress = 0;
      easedVoyage = 0;
      storyProgress = 0;
      dispatchComplete = false;
      pointer.x = 0;
      pointer.y = 0;
      pointer.targetX = 0;
      pointer.targetY = 0;
      camera.position.set(0, 0, 8);
      camera.fov = width < 760 ? 61 : 54;
      camera.updateProjectionMatrix();
    },
    resize,
    dispose() {
      stop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onPointerMove);
      renderer.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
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
