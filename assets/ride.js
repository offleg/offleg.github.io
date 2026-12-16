// OFFLEG home page: the OFFLEG line as a white architectural model, ridden by scrolling.
// A train leaves the old, worn legacy track for the green OFFLEG line and stops at one station per product.
// Without WebGL the page keeps its plain first screen; with reduced motion it shows one still frame.
import * as THREE from './vendor/three.min.js';

const { RoundedBoxGeometry } = THREE;

const ride = document.querySelector('.ride');
const canvas = ride.querySelector('.ride-canvas');
const intro = ride.querySelector('.ride-intro');
const captions = [...ride.querySelectorAll('.ride-captions li')];
const ending = ride.querySelector('.ride-end');
const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const PALETTES = {
  light: { bg: 0xf2efe6, ground: 0xebe6d8, model: 0xfbf9f3, legacy: 0xbfb7a2, rail: 0x3b3a33, ink: 0x1d1c17, window: 0xf2efe6, sun: 2.4, hemi: 1.5,
           rust: 0x8b5a3c, wood: 0x9c8565, gravel: 0xa9a08b, weed: 0x8f9a64 },
  dark:  { bg: 0x0f0f0d, ground: 0x141411, model: 0x2b2a25, legacy: 0x3d3b33, rail: 0x77736a, ink: 0x0b0b0a, window: 0xffb42e, sun: 0.55, hemi: 0.45,
           rust: 0x6e4630, wood: 0x4d4132, gravel: 0x403d35, weed: 0x4f5838 }
};
const SIGNAL = 0x1dc47f;
// Station signs are always light, so they carry the dark icons.
const STOPS = [
  { name: 'WordRun!', icon: 'icons/wordrun.png', colour: '#2aa8d6' },
  { name: 'Foodprints', icon: 'icons/foodprints_dark.png', colour: '#e67e22' },
  { name: 'Easy Workout Logger', icon: 'icons/easyworkoutlogger.png', colour: '#9ed92c' },
  { name: 'Loonchr', icon: 'icons/loonchr_dark.png', colour: '#1b4b6e' },
  { name: 'TheAdSpace', icon: 'icons/theadspace_dark.png', colour: '#ffd43b' },
  { name: 'NewEye', icon: 'icons/neweye_dark.png', colour: '#8f6540' }
];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch {
  // No WebGL on this device: the plain first screen stays.
}
if (renderer) start();

function start() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0, 90, 260);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 700);

  const mat = {
    ground: new THREE.MeshStandardMaterial({ roughness: 1 }),
    model: new THREE.MeshStandardMaterial({ roughness: 0.92 }),
    legacy: new THREE.MeshStandardMaterial({ roughness: 1 }),
    signal: new THREE.MeshStandardMaterial({ color: SIGNAL, roughness: 0.8 }),
    rail: new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.3 }),
    ink: new THREE.MeshStandardMaterial({ roughness: 0.55 }),
    window: new THREE.MeshStandardMaterial({ roughness: 0.4 }),
    rust: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ roughness: 1 }),
    gravel: new THREE.MeshStandardMaterial({ roughness: 1 }),
    weed: new THREE.MeshStandardMaterial({ roughness: 1 })
  };

  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8574, 1);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0005;
  scene.add(hemi, sun, sun.target);

  // ---------- Track geometry ----------

  // Seeded random numbers, so the model world is the same on every visit.
  const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const V = (x, z) => new THREE.Vector3(x, 0, z);
  const legacyPath = new THREE.LineCurve3(V(0, 60), V(0, -660));
  const branch = new THREE.CatmullRomCurve3([
    V(0, -20), V(0, -32), V(3, -50), V(11, -70), V(20, -94), V(25, -124),
    V(24, -160), V(18, -196), V(21, -232), V(30, -264), V(34, -300), V(33, -340),
    V(28, -376), V(20, -410), V(18, -446), V(22, -480)
  ], false, 'catmullrom', 0.5);
  const route = new THREE.CurvePath();
  route.add(new THREE.LineCurve3(V(0, 40), V(0, -20)));
  route.add(branch);

  const side = (t) => new THREE.Vector3(t.z, 0, -t.x).normalize();

  function ribbon(curve, width, y, material, segments) {
    const pos = [], idx = [];
    for (let i = 0; i <= segments; i++) {
      const p = curve.getPointAt(i / segments), n = side(curve.getTangentAt(i / segments));
      pos.push(p.x + n.x * width / 2, y, p.z + n.z * width / 2, p.x - n.x * width / 2, y, p.z - n.z * width / 2);
      if (i < segments) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }

  // The old legacy track has rusty rails and worn wooden sleepers: uneven, askew, some missing.
  function rails(curve, segments, old = false) {
    const wear = rng(11);
    const group = new THREE.Group();
    for (const off of [-0.72, 0.72]) {
      const pts = [];
      for (let i = 0; i <= segments; i++) {
        const p = curve.getPointAt(i / segments), n = side(curve.getTangentAt(i / segments));
        pts.push(new THREE.Vector3(p.x + n.x * off, 0.26, p.z + n.z * off));
      }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments * 2, 0.09, 6), old ? mat.rust : mat.rail);
      tube.castShadow = true;
      group.add(tube);
    }
    const length = curve.getLength(), count = Math.floor(length / 1.25);
    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.14, 0.34), old ? mat.wood : mat.ink, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    for (let i = 0; i < count; i++) {
      if (old && wear() < 0.1) continue;
      const u = old ? Math.min(1, Math.max(0, (i + (wear() - 0.5) * 0.5) / count)) : i / count;
      const p = curve.getPointAt(u), t = curve.getTangentAt(u);
      q.setFromAxisAngle(up, Math.atan2(t.x, t.z) + (old ? (wear() - 0.5) * 0.24 : 0));
      if (old) s.set(0.82 + wear() * 0.22, 1, 1);
      m.compose(new THREE.Vector3(p.x, old ? 0.07 + wear() * 0.05 : 0.1, p.z), q, s);
      sleepers.setMatrixAt(placed++, m);
    }
    sleepers.count = placed;
    sleepers.castShadow = true; sleepers.receiveShadow = true;
    group.add(sleepers);
    return group;
  }

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -260;
  ground.receiveShadow = true;
  scene.add(ground);

  // Loose gravel along the old track, and weeds where no train has run for years.
  function overgrowth(curve) {
    const wear = rng(23), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const scatter = (mesh, spread, y, from) => {
      for (let i = 0; i < mesh.count; i++) {
        let u;
        do u = wear(); while (curve.getPointAt(u).z > from);
        const p = curve.getPointAt(u), n = side(curve.getTangentAt(u));
        const size = 0.6 + wear() * 0.8;
        q.setFromAxisAngle(up, wear() * Math.PI);
        m.compose(p.addScaledVector(n, (wear() - 0.5) * spread).setY(y * size), q, s.set(size, size, size));
        mesh.setMatrixAt(i, m);
      }
      return mesh;
    };
    const gravel = scatter(new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), mat.gravel, 1600), 3.6, 0.04, Infinity);
    gravel.receiveShadow = true;
    // Weeds stay past the junction, clear of the train.
    const weeds = scatter(new THREE.InstancedMesh(new THREE.ConeGeometry(0.26, 0.9, 5), mat.weed, 320), 3.2, 0.45, -60);
    weeds.castShadow = true;
    return new THREE.Group().add(gravel, weeds);
  }

  scene.add(ribbon(legacyPath, 3.6, 0.015, mat.legacy, 60));
  scene.add(rails(legacyPath, 60, true));
  scene.add(overgrowth(legacyPath));
  scene.add(ribbon(branch, 3.6, 0.03, mat.signal, 300));
  scene.add(rails(branch, 300));

  // ---------- The model world: paper blocks and trees, kept off the tracks ----------

  const rand = rng(7);
  const branchSamples = branch.getSpacedPoints(160);
  const clearOfTrack = (x, z, r) => Math.abs(x) > r + 3 && branchSamples.every((p) => Math.hypot(p.x - x, p.z - z) > r + 9);

  for (let i = 0; i < 320; i++) {
    const x = -90 + rand() * 190, z = 50 - rand() * 640;
    if (rand() < 0.45) {
      const w = 3 + rand() * 6, d = 3 + rand() * 6, h = 1.5 + rand() * (Math.abs(x) > 40 ? 12 : 6);
      if (!clearOfTrack(x, z, Math.max(w, d) / 1.4)) continue;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat.model);
      b.position.set(x, h / 2, z);
      b.rotation.y = rand() * 0.6;
      b.castShadow = b.receiveShadow = true;
      scene.add(b);
    } else {
      const r = 0.9 + rand() * 0.9, h = 3 + rand() * 3.5;
      if (!clearOfTrack(x, z, r)) continue;
      const tree = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat.model);
      tree.position.set(x, h / 2, z);
      tree.castShadow = tree.receiveShadow = true;
      scene.add(tree);
    }
  }

  // ---------- Stations ----------

  const routeLength = route.getLength();
  const switchLength = 60;
  const stationAt = [0.17, 0.32, 0.47, 0.62, 0.77, 0.92].map((u) => switchLength + u * branch.getLength());

  function signTexture(stop, index, image) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 288;
    const g = c.getContext('2d');
    g.fillStyle = '#fbf9f3'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = stop.colour; g.fillRect(0, 0, 28, c.height);
    g.save(); g.beginPath(); g.roundRect(68, 54, 180, 180, 40); g.clip(); g.drawImage(image, 68, 54, 180, 180); g.restore();
    g.fillStyle = '#5a564b'; g.font = '44px "Departure Mono"'; g.fillText('Stop ' + (index + 1), 290, 110);
    g.fillStyle = '#17160f';
    let size = 104; g.font = `500 ${size}px Newsreader`;
    while (g.measureText(stop.name).width > 690 && size > 40) { size -= 4; g.font = `500 ${size}px Newsreader`; }
    g.fillText(stop.name, 286, 210);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  const loadImage = (src) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.src = src; });

  async function buildStations() {
    await Promise.all([document.fonts.load('500 100px Newsreader'), document.fonts.load('44px "Departure Mono"')]);
    const images = await Promise.all(STOPS.map((s) => loadImage(s.icon)));
    STOPS.forEach((stop, i) => {
      const u = stationAt[i] / routeLength, p = route.getPointAt(u), t = route.getTangentAt(u), n = side(t);
      const angle = Math.atan2(t.x, t.z);
      const base = p.clone().addScaledVector(n, -4.4);
      const platform = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 16), mat.model);
      platform.position.set(base.x, 0.45, base.z); platform.rotation.y = angle;
      platform.castShadow = platform.receiveShadow = true;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.92, 16), new THREE.MeshStandardMaterial({ color: stop.colour, roughness: 0.8 }));
      edge.position.set(p.x - n.x * 2.75, 0.46, p.z - n.z * 2.75); edge.rotation.y = angle;
      for (const along of [-2.6, 2.6]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 8), mat.ink);
        pole.position.set(base.x + t.x * along - n.x * 0.9, 2.9, base.z + t.z * along - n.z * 0.9);
        pole.castShadow = true;
        scene.add(pole);
      }
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(stop, i, images[i]), fog: true }));
      sign.scale.set(7.2, 2.03, 1);
      sign.position.set(base.x - n.x * 0.9, 5.4, base.z - n.z * 0.9);
      scene.add(platform, edge, sign);
    });
    const plate = nameplateTexture();
    plates.forEach((m) => { m.map = m.emissiveMap = plate; m.needsUpdate = true; });
    draw();
  }

  // The line ends at a buffer stop, like the underscore in the logo.
  {
    const end = branch.getPointAt(1), t = branch.getTangentAt(1);
    const buffer = new THREE.Mesh(new RoundedBoxGeometry(4.2, 1.3, 1.2, 3, 0.5), mat.signal);
    buffer.position.set(end.x - t.x * 1.5, 0.65, end.z - t.z * 1.5);
    buffer.rotation.y = Math.atan2(t.x, t.z);
    buffer.castShadow = true;
    scene.add(buffer);
  }

  // ---------- The train: the AIngine and two carriages ----------

  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffe08a, emissiveIntensity: 0.9 });
  const plates = [];

  function nameplateTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 112;
    const g = c.getContext('2d');
    g.fillStyle = '#1dc47f'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#17160f'; g.font = '64px "Departure Mono"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('AIngine', c.width / 2, c.height / 2 + 4);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  function engine() {
    const group = new THREE.Group();
    // Side profile, front to the right: a flat roof that sweeps down into a rounded nose.
    const profile = new THREE.Shape();
    profile.moveTo(-3.9, 0.35);
    profile.lineTo(-3.9, 2.75);
    profile.lineTo(1.4, 2.75);
    profile.quadraticCurveTo(3.6, 2.7, 4.2, 0.9);
    profile.lineTo(4.2, 0.35);
    profile.closePath();
    const shell = new THREE.ExtrudeGeometry(profile, { depth: 2.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 16 });
    shell.translate(0, 0, -1.15);
    shell.rotateY(-Math.PI / 2);
    const body = new THREE.Mesh(shell, mat.ink);
    body.castShadow = true;

    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.95), mat.window);
    windscreen.position.set(0, 2.29, 3.43);
    windscreen.rotation.x = 0.655;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.5, 0.9), mat.window);
    cab.position.set(0, 2.0, 0.7);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.26, 7.6), mat.signal);
    stripe.position.set(0, 0.8, 0.15);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 5.0), mat.signal);
    roof.position.set(0, 2.9, -1.2);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 0.14), mat.signal);
    skirt.position.set(0, 0.6, 4.3);
    group.add(body, windscreen, cab, stripe, roof, skirt);

    for (const x of [-0.72, 0.72]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), lamp);
      light.position.set(x, 1.15, 4.12);
      group.add(light);
    }
    for (const s of [-1, 1]) {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 });
      plates.push(material);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.57), material);
      plate.position.set(s * 1.3, 1.95, -1.6);
      plate.rotation.y = s * Math.PI / 2;
      group.add(plate);
    }
    return group;
  }

  function carriage() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.3, 6.6, 3, 0.4), mat.ink);
    body.position.y = 1.55; body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.26, 6.2), mat.signal);
    stripe.position.y = 1.0;
    group.add(body, stripe);
    for (const z of [-2.1, -0.7, 0.7, 2.1]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.55, 1.0), mat.window);
      pane.position.set(0, 1.85, z);
      group.add(pane);
    }
    return group;
  }

  // Each car with its distance behind the engine's centre.
  const train = [[engine(), 0], [carriage(), 7.7], [carriage(), 14.8]];
  train.forEach(([car]) => scene.add(car));

  // ---------- Theme ----------

  function applyPalette() {
    const p = PALETTES[root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'];
    scene.background = new THREE.Color(p.bg);
    scene.fog.color.set(p.bg);
    mat.ground.color.set(p.ground); mat.model.color.set(p.model); mat.legacy.color.set(p.legacy);
    mat.rail.color.set(p.rail); mat.ink.color.set(p.ink); mat.window.color.set(p.window);
    mat.rust.color.set(p.rust); mat.wood.color.set(p.wood); mat.gravel.color.set(p.gravel); mat.weed.color.set(p.weed);
    mat.window.emissive.set(root.getAttribute('data-theme') === 'dark' ? p.window : 0x000000);
    mat.window.emissiveIntensity = 0.6;
    sun.intensity = p.sun; hemi.intensity = p.hemi;
    plates.forEach((m) => { m.emissiveIntensity = p === PALETTES.dark ? 0.45 : 0; });
  }
  new MutationObserver(() => { applyPalette(); draw(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  // ---------- Scroll, camera and drawing ----------

  let target = 0, current = 0, mouseX = 0, mouseY = 0, running = false, narrow = false;
  const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

  function progress() {
    const r = ride.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight)));
  }

  function place(car, distance) {
    const u = Math.min(0.999, Math.max(0, distance / routeLength));
    const p = route.getPointAt(u), ahead = route.getPointAt(Math.min(1, u + 0.002));
    car.position.set(p.x, 0.2, p.z);
    car.lookAt(ahead.x, 0.2, ahead.z);
  }

  function draw() {
    const p = current;
    const head = 42 + smooth(0.04, 1, p) * (routeLength - 64);
    train.forEach(([car, back]) => place(car, head - back));

    const u = head / routeLength, T = route.getPointAt(u), t = route.getTangentAt(u), n = side(t);
    // Phones see less width, so their camera sits further behind the train.
    const follow = narrow
      ? T.clone().addScaledVector(t, -24).addScaledVector(n, 9).add(new THREE.Vector3(0, 16, 0))
      : T.clone().addScaledVector(t, -19).addScaledVector(n, 16).add(new THREE.Vector3(0, 13, 0));
    const lookFollow = T.clone().addScaledVector(t, 15).addScaledVector(n, narrow ? -5 : -3);
    const wide = new THREE.Vector3(-30, 30, 56), lookWide = new THREE.Vector3(-15, 0, -28);
    const k = smooth(0, 0.14, p);
    camera.position.lerpVectors(wide, follow, k).add(new THREE.Vector3(mouseX * 2.5, -mouseY * 1.5, 0));
    camera.lookAt(new THREE.Vector3().lerpVectors(lookWide, lookFollow, k));

    sun.position.set(T.x + 40, 70, T.z + 30);
    sun.target.position.set(T.x, 0, T.z - 10);

    intro.style.opacity = String(1 - smooth(0.02, 0.1, p));
    ride.style.setProperty('--scrim', String(1 - smooth(0.02, 0.12, p)));
    intro.style.transform = `translateY(${-smooth(0.02, 0.1, p) * 40}px)`;
    let active = -1;
    stationAt.forEach((d, i) => { if (head > d - 26 && head < d + 22) active = i; });
    if (p > 0.95) active = -1;
    captions.forEach((c, i) => c.classList.toggle('is-active', i === active));
    ending.classList.toggle('is-active', p > 0.95);

    renderer.render(scene, camera);
  }

  function frame() {
    current += (target - current) * 0.09;
    draw();
    if (running) requestAnimationFrame(frame);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    narrow = w < 700;
    camera.fov = narrow ? 52 : 36;
    camera.updateProjectionMatrix();
    draw();
  }

  applyPalette();
  ride.classList.add('ride-on');
  if (!reduceMotion) ride.classList.add('ride-live');
  window.addEventListener('resize', resize);
  resize();
  buildStations();

  if (!reduceMotion) {
    target = current = progress();
    window.addEventListener('scroll', () => { target = progress(); }, { passive: true });
    window.addEventListener('pointermove', (e) => { mouseX = e.clientX / window.innerWidth - 0.5; mouseY = e.clientY / window.innerHeight - 0.5; });
    new IntersectionObserver(([entry]) => {
      running = entry.isIntersecting;
      if (running) requestAnimationFrame(frame);
    }).observe(ride);
  }
}
