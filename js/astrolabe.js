import * as THREE from 'three';

const WISHES = {
  joie: { angle: 0, color: '#dfc798' },
  amour: { angle: -Math.PI / 2, color: '#c98380' },
  serenite: { angle: Math.PI, color: '#8ea7b5' },
  aventure: { angle: Math.PI / 2, color: '#a4b489' }
};

const NOOP = { select() {}, reset() {}, resize() {}, dispose() {} };

function makeGraduations(radius, count, innerLength, outerLength, color, opacity) {
  const vertices = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    const major = index % 6 === 0;
    const inner = radius - (major ? outerLength : innerLength);
    vertices.push(
      Math.cos(angle) * inner, Math.sin(angle) * inner, 0,
      Math.cos(angle) * radius, Math.sin(angle) * radius, 0
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  return new THREE.LineSegments(geometry, material);
}

function makeStarShape(outer = 0.13, inner = 0.055, points = 8) {
  const shape = new THREE.Shape();
  for (let index = 0; index < points * 2; index += 1) {
    const angle = (index / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const radius = index % 2 === 0 ? outer : inner;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

/**
 * A small armillary instrument for Act III. Its metal rings rotate on separate
 * axes; the needle then settles on the selected wish. HTML buttons remain on
 * top of the canvas for crisp type, keyboard navigation and touch targets.
 */
export function createAstrolabe() {
  const canvas = document.querySelector('#astrolabe-canvas');
  const host = document.querySelector('#astrolabe');
  if (!canvas || !host) return NOOP;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
      depth: true
    });
  } catch (error) {
    console.warn('Astrolabe 3D indisponible : la gravure CSS reste visible.', error);
    canvas.hidden = true;
    canvas.style.display = 'none';
    return NOOP;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 30);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight('#c7c0ad', 1.3));
  const keyLight = new THREE.DirectionalLight('#f0d9ad', 2.8);
  keyLight.position.set(-3.8, 4.2, 6);
  scene.add(keyLight);
  const coolLight = new THREE.DirectionalLight('#91aabd', 1.15);
  coolLight.position.set(4, -2.5, 3.5);
  scene.add(coolLight);
  const pivotLight = new THREE.PointLight('#dfc798', 0.55, 7);
  pivotLight.position.set(0, 0, 2.2);
  scene.add(pivotLight);

  const instrument = new THREE.Group();
  scene.add(instrument);

  const darkMetal = new THREE.MeshStandardMaterial({ color: '#24313a', metalness: 0.78, roughness: 0.36 });
  const brass = new THREE.MeshStandardMaterial({ color: '#ad8d58', metalness: 0.84, roughness: 0.28 });
  const paleBrass = new THREE.MeshStandardMaterial({ color: '#d3b77f', metalness: 0.72, roughness: 0.24 });
  const silver = new THREE.MeshStandardMaterial({ color: '#899ba0', metalness: 0.82, roughness: 0.3 });
  const inkMaterial = new THREE.MeshStandardMaterial({ color: '#15232d', metalness: 0.48, roughness: 0.52 });

  // Dark, shallow instrument plate: the silhouette gives the rings a physical base.
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.48, 2.48, 0.13, 112), darkMetal);
  plate.rotation.x = Math.PI / 2;
  plate.position.z = -0.16;
  instrument.add(plate);

  const plateRim = new THREE.Mesh(new THREE.TorusGeometry(2.43, 0.028, 8, 128), brass);
  plateRim.position.z = -0.065;
  instrument.add(plateRim);
  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.014, 6, 112), paleBrass);
  innerRim.position.z = -0.025;
  instrument.add(innerRim);

  // The three gimbals rotate independently, like the moving circles of an armillary sphere.
  const outerGimbal = new THREE.Group();
  outerGimbal.rotation.set(0.13, -0.12, 0.02);
  instrument.add(outerGimbal);
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.27, 0.022, 8, 144), brass);
  outerRing.position.z = 0.02;
  outerGimbal.add(outerRing);
  const outerEtch = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.006, 5, 144), paleBrass);
  outerEtch.position.z = 0.024;
  outerGimbal.add(outerEtch);
  const outerTicks = makeGraduations(2.36, 96, 0.055, 0.13, '#d3b77f', 0.75);
  outerTicks.position.z = 0.035;
  outerGimbal.add(outerTicks);

  const middleGimbal = new THREE.Group();
  middleGimbal.rotation.set(-0.3, 0.18, -0.16);
  instrument.add(middleGimbal);
  const middleRing = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.019, 8, 128), silver);
  middleRing.position.z = 0.09;
  middleGimbal.add(middleRing);
  const middleTicks = makeGraduations(1.91, 48, 0.055, 0.12, '#a9bec0', 0.54);
  middleTicks.position.z = 0.1;
  middleGimbal.add(middleTicks);

  const innerGimbal = new THREE.Group();
  innerGimbal.rotation.set(0.27, 0.26, 0.22);
  instrument.add(innerGimbal);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.018, 8, 112), brass);
  innerRing.position.z = 0.16;
  innerGimbal.add(innerRing);
  const innerEtch = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.005, 5, 112), silver);
  innerEtch.position.z = 0.165;
  innerGimbal.add(innerEtch);

  // Fine spokes are deliberately sparse; the negative space keeps the dial legible.
  const spokeVertices = [];
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    spokeVertices.push(
      Math.cos(angle) * 0.42, Math.sin(angle) * 0.42, 0.13,
      Math.cos(angle) * 1.03, Math.sin(angle) * 1.03, 0.13
    );
  }
  const spokeGeometry = new THREE.BufferGeometry();
  spokeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(spokeVertices, 3));
  const spokes = new THREE.LineSegments(spokeGeometry, new THREE.LineBasicMaterial({ color: '#b99a65', transparent: true, opacity: 0.36 }));
  instrument.add(spokes);

  // Four engraved cardinal studs, each matched to a real HTML button.
  const starGeometry = makeStarShape();
  const starObjects = {};
  const starAngles = { joie: Math.PI / 2, amour: 0, serenite: -Math.PI / 2, aventure: Math.PI };
  Object.entries(WISHES).forEach(([key, wish]) => {
    const angle = starAngles[key];
    const radius = 2.1;
    const group = new THREE.Group();
    group.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.13);
    instrument.add(group);

    const material = new THREE.MeshStandardMaterial({
      color: '#bda477',
      emissive: '#3b3020',
      emissiveIntensity: 0.22,
      metalness: 0.68,
      roughness: 0.32,
      side: THREE.DoubleSide
    });
    const star = new THREE.Mesh(starGeometry, material);
    group.add(star);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.006, 5, 48), new THREE.MeshBasicMaterial({ color: '#b99a65', transparent: true, opacity: 0.64 }));
    orbit.position.z = -0.01;
    group.add(orbit);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), paleBrass);
    pin.position.z = 0.045;
    group.add(pin);

    starObjects[key] = { group, star, orbit, color: wish.color };
  });

  // A central hub and compass needle, held above the moving rings.
  const hub = new THREE.Group();
  hub.position.z = 0.32;
  instrument.add(hub);
  const hubBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 48), brass);
  hubBody.rotation.x = Math.PI / 2;
  hub.add(hubBody);
  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 16), paleBrass);
  hubCap.position.z = 0.11;
  hub.add(hubCap);
  const pivotDot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), inkMaterial);
  pivotDot.position.z = 0.19;
  hub.add(pivotDot);

  const needle = new THREE.Group();
  needle.position.z = 0.23;
  hub.add(needle);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 1.62, 8), paleBrass);
  shaft.position.y = 0.76;
  needle.add(shaft);
  const pointerHead = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 4), paleBrass);
  pointerHead.position.y = 1.62;
  pointerHead.rotation.z = Math.PI / 4;
  needle.add(pointerHead);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), silver);
  tail.position.y = -0.15;
  tail.rotation.z = Math.PI;
  needle.add(tail);

  // Small screws are placed at the cardinal quadrants of the instrument plate.
  const screwGeometry = new THREE.SphereGeometry(0.045, 12, 10);
  [[0, 2.35], [2.35, 0], [0, -2.35], [-2.35, 0]].forEach(([x, y]) => {
    const screw = new THREE.Mesh(screwGeometry, paleBrass);
    screw.position.set(x, y, -0.03);
    instrument.add(screw);
  });

  let width = 0;
  let height = 0;
  let rafId = 0;
  let visible = true;
  let running = false;
  let selectedKey = null;
  let targetNeedleAngle = 0;
  let targetOuterAngle = 0;
  let targetLightColor = new THREE.Color('#dfc798');
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clock = new THREE.Clock();

  const onPointerMove = (event) => {
    if (!finePointer || reducedMotion) return;
    const rect = host.getBoundingClientRect();
    pointer.targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 0.07;
    pointer.targetY = ((event.clientY - rect.top) / rect.height - 0.5) * -0.055;
  };
  const onPointerLeave = () => { pointer.targetX = 0; pointer.targetY = 0; };
  if (finePointer && !reducedMotion) {
    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave, { passive: true });
  }

  const resize = () => {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const aspect = width / height;
    const halfHeight = 2.78;
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.25 : 1.6));
    renderer.setSize(width, height, false);
  };

  const stop = () => {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  };
  const start = () => {
    if (running || !visible || document.hidden) return;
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
  document.addEventListener('visibilitychange', onVisibilityChange);

  const render = () => {
    if (!running) return;
    if (!document.hidden && visible) {
      const elapsed = clock.getElapsedTime();
      const mechanicalTime = reducedMotion ? 0 : elapsed;
      const motion = reducedMotion ? 0 : 1;
      pointer.x += (pointer.targetX - pointer.x) * 0.035;
      pointer.y += (pointer.targetY - pointer.y) * 0.035;
      instrument.rotation.x += (pointer.y - instrument.rotation.x) * 0.025;
      instrument.rotation.y += (pointer.x - instrument.rotation.y) * 0.025;

      if (!reducedMotion) {
        outerGimbal.rotation.z += ((targetOuterAngle + Math.sin(mechanicalTime * 0.17) * 0.035) - outerGimbal.rotation.z) * 0.018;
        middleGimbal.rotation.z += (-mechanicalTime * 0.035 - middleGimbal.rotation.z) * 0.018;
        innerGimbal.rotation.z += (mechanicalTime * 0.052 - innerGimbal.rotation.z) * 0.018;
        outerGimbal.rotation.x = 0.13 + Math.sin(mechanicalTime * 0.23) * 0.018;
        middleGimbal.rotation.y = 0.18 + Math.sin(mechanicalTime * 0.19 + 1.2) * 0.035;
        innerGimbal.rotation.x = 0.27 + Math.sin(mechanicalTime * 0.16 + 2.1) * 0.035;
      } else {
        outerGimbal.rotation.z += (targetOuterAngle - outerGimbal.rotation.z) * 0.12;
      }

      const angleDifference = Math.atan2(Math.sin(targetNeedleAngle - needle.rotation.z), Math.cos(targetNeedleAngle - needle.rotation.z));
      needle.rotation.z += angleDifference * (reducedMotion ? 1 : 0.055);
      if (reducedMotion) pivotLight.color.copy(targetLightColor);
      else pivotLight.color.lerp(targetLightColor, 0.045);

      Object.entries(starObjects).forEach(([key, item], index) => {
        const active = selectedKey === key;
        const pulse = reducedMotion ? 1 : (active
          ? 1 + Math.sin(mechanicalTime * 2.6) * 0.045
          : 1 + Math.sin(mechanicalTime * 1.35 + index) * 0.018);
        item.group.scale.setScalar(pulse * (active ? 1.22 : 1));
        item.orbit.rotation.z += (active ? 0.006 : 0.0015) * motion;
        item.orbit.material.opacity = active ? 0.96 : 0.5;
        const targetIntensity = active ? 0.86 : 0.2;
        item.star.material.emissiveIntensity += (targetIntensity - item.star.material.emissiveIntensity) * (reducedMotion ? 1 : 0.06);
      });

      renderer.render(scene, camera);
    }
    rafId = window.requestAnimationFrame(render);
  };

  resize();
  window.addEventListener('resize', resize, { passive: true });
  start();

  return {
    select(key) {
      const data = WISHES[key];
      if (!data) return;
      selectedKey = key;
      targetNeedleAngle = data.angle;
      targetOuterAngle = -data.angle * 0.12;
      targetLightColor.set(data.color);
      Object.entries(starObjects).forEach(([wishKey, item]) => {
        const active = wishKey === key;
        item.star.material.color.set(active ? data.color : '#bda477');
        item.star.material.emissive.set(active ? data.color : '#3b3020');
        item.orbit.material.color.set(active ? data.color : '#b99a65');
      });
    },
    reset() {
      selectedKey = null;
      targetNeedleAngle = 0;
      targetOuterAngle = 0;
      targetLightColor.set('#dfc798');
      Object.values(starObjects).forEach((item) => {
        item.star.material.color.set('#bda477');
        item.star.material.emissive.set('#3b3020');
        item.orbit.material.color.set('#b99a65');
      });
    },
    resize,
    dispose() {
      stop();
      window.removeEventListener('resize', resize);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      observer?.disconnect();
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
