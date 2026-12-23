/**
 * Mint Garden — Hero 3D scene
 * เกาะสวนลอยฟ้าแบบ low-poly สร้างจากรูปทรงในโค้ดทั้งหมด (ไม่มีไฟล์โมเดล/เท็กซ์เจอร์)
 *
 * - ต้นไม้ "งอก" ขึ้นทีละต้นตอนโหลด
 * - ขยับตามเมาส์ (parallax) + หมุน/ลอยหายไปตามการสกรอลล์
 * - หยุดเรนเดอร์เมื่อ hero ไม่อยู่ในจอ หรือแท็บถูกซ่อน
 * - prefers-reduced-motion: เรนเดอร์เฟรมนิ่งเฟรมเดียว
 * - ไม่มี WebGL: คืนค่า null (หน้าเว็บใช้รูปภาพเดิมต่อ)
 */
import * as THREE from 'three';

const C = {
  grass: '#7CC47F',
  grassLight: '#A5D6A7',
  soilTop: '#B08968',
  soilBottom: '#6F5642',
  stone: '#ECE7DC',
  water: '#7ED3DA',
  trunk: '#8D6E63',
  wood: '#C9A27A',
  gold: '#C5A059',
  foliage: ['#4CAF50', '#66BB6A', '#81C784', '#388E3C', '#9CCC65'],
  flowers: ['#F8BBD0', '#FFFFFF', '#FFD54F', '#E1BEE7', '#FFAB91']
};

// ---------- helpers ----------
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// noise จากตำแหน่ง (จุดที่ตำแหน่งซ้ำกันจะขยับเหมือนกัน → รอยต่อไม่แตก)
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function jitter(geo, ampXZ, ampY = ampXZ) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setX(i, x + (hash3(x + 1.7, y, z) - 0.5) * ampXZ);
    p.setY(i, y + (hash3(x, y + 3.1, z) - 0.5) * ampY);
    p.setZ(i, z + (hash3(x, y, z + 5.3) - 0.5) * ampXZ);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function radialTexture(stops, size = 128) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- main ----------
export function initGarden3D({ hero, mount }) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = window.matchMedia('(max-width: 768px)').matches;

  // ลองสร้าง WebGL หลายแบบ เผื่อเครื่องที่การ์ดจอ/ไดรเวอร์ไม่รองรับบางตัวเลือก
  let renderer = null;
  const attempts = [
    { antialias: !small, alpha: true, powerPreference: 'high-performance' },
    { antialias: !small, alpha: true },
    { antialias: false, alpha: true, powerPreference: 'low-power' },
  ];
  for (const opts of attempts) {
    try {
      renderer = new THREE.WebGLRenderer(opts);
      break;
    } catch (e) {
      renderer = null;
    }
  }
  if (!renderer) return null;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;';
  canvas.setAttribute('aria-hidden', 'true');
  mount.appendChild(canvas);
  // ถ้าเบราว์เซอร์ทำ WebGL หลุด (context lost) ให้กู้คืนเอง ไม่ทิ้งให้ว่าง
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', () => { try { renderer.resetState(); } catch (e) { /* ignore */ } });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  const CAM_BASE = new THREE.Vector3(0, 3.8, 13);
  const LOOK = new THREE.Vector3(0, -0.9, 0);
  camera.position.copy(CAM_BASE);
  camera.lookAt(LOOK);

  // ---- lights ----
  scene.add(new THREE.HemisphereLight('#ffffff', '#bfe3c1', 1.35));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  sun.position.set(5, 9, 6);
  if (!small) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 25;
    sun.shadow.bias = -0.0006;
    sun.shadow.radius = 3;
  }
  scene.add(sun);

  // ---- material cache ----
  const matCache = new Map();
  const mat = (color, opts = {}) => {
    const key = color + JSON.stringify(opts);
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...opts }));
    }
    return matCache.get(key);
  };
  const shadowed = (m, cast = true, receive = false) => {
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  };

  const rng = mulberry32(20241130);
  const rand = (a, b) => a + rng() * (b - a);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  const world = new THREE.Group();
  const island = new THREE.Group();
  world.add(island);
  scene.add(world);

  const growItems = []; // { obj, delay, dur }
  const swayers = [];   // { obj, phase, amp }
  const addGrow = (obj, delay, dur = 0.7) => {
    growItems.push({ obj, delay, dur });
    if (!reduced) obj.scale.setScalar(0.0001);
  };

  const place = (x, z, maxR = 2.7) => {
    const r = Math.hypot(x, z);
    if (r > maxR) { x *= maxR / r; z *= maxR / r; }
    return [x, z];
  };

  // ---- island base ----
  const grassGeo = jitter(new THREE.CylinderGeometry(3.3, 3.0, 0.6, 40, 2), 0.28, 0.04);
  grassGeo.translate(0, -0.3, 0);
  const grass = shadowed(new THREE.Mesh(grassGeo, mat(C.grass)), false, true);
  island.add(grass);

  const lawnGeo = new THREE.CircleGeometry(1.7, 32);
  lawnGeo.rotateX(-Math.PI / 2);
  const lawn = new THREE.Mesh(lawnGeo, mat(C.grassLight, { flatShading: false }));
  lawn.position.set(0.2, 0.045, 0.2);
  lawn.scale.set(1.15, 1, 0.85);
  lawn.receiveShadow = true;
  island.add(lawn);

  const soilGeo = jitter(new THREE.ConeGeometry(3.05, 3.4, 28, 5), 0.5, 0.25);
  soilGeo.rotateX(Math.PI);
  soilGeo.translate(0, -0.3 - 1.7, 0);
  {
    const p = soilGeo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const top = new THREE.Color(C.soilTop), bot = new THREE.Color(C.soilBottom), tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = clamp01((-0.3 - p.getY(i)) / 3.4);
      tmp.copy(top).lerp(bot, t);
      colors.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    soilGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  island.add(shadowed(new THREE.Mesh(soilGeo, mat('#ffffff', { vertexColors: true })), false, false));

  // floating rock chunks
  const rocks = [];
  [[-1.3, -3.9, 0.6, 0.34], [1.4, -4.3, -0.5, 0.26], [0.2, -4.8, 1.1, 0.2]].forEach(([x, y, z, r], i) => {
    const m = new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(r, 0), 0.08), mat('#8A7260'));
    m.position.set(x, y, z);
    island.add(m);
    rocks.push({ m, y0: y, phase: i * 1.7 });
  });

  // ---- path (stepping stones) ----
  const pathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.0, 0, 3.0),
    new THREE.Vector3(0.9, 0, 1.9),
    new THREE.Vector3(0.2, 0, 0.9),
    new THREE.Vector3(0.5, 0, -0.2),
    new THREE.Vector3(0.1, 0, -1.2)
  ]);
  const pathGroup = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const pt = pathCurve.getPoint(i / 11);
    const r = rand(0.2, 0.3);
    const s = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, 0.07, 7), mat(C.stone)), false, true);
    s.position.set(pt.x + rand(-0.06, 0.06), 0.045, pt.z);
    s.rotation.y = rand(0, Math.PI);
    s.scale.set(rand(0.9, 1.25), 1, rand(0.9, 1.15));
    pathGroup.add(s);
  }
  island.add(pathGroup);
  addGrow(pathGroup, 0.35, 0.8);

  // ---- pond ----
  const POND = { x: -1.5, z: 0.8, r: 0.9 };
  const pond = new THREE.Group();
  pond.position.set(POND.x, 0, POND.z);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(POND.r, POND.r, 0.05, 36),
    new THREE.MeshStandardMaterial({ color: C.water, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 })
  );
  water.position.y = 0.05;
  water.receiveShadow = true;
  pond.add(water);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rand(-0.1, 0.1);
    const s = shadowed(new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(rand(0.12, 0.2), 0), 0.05), mat('#D9D4C7')));
    s.position.set(Math.cos(a) * (POND.r + 0.05), 0.07, Math.sin(a) * (POND.r + 0.05));
    s.scale.y = 0.7;
    pond.add(s);
  }
  for (let i = 0; i < 3; i++) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(rand(0.13, 0.19), 0.15, 0.015, 10), mat('#43A047', { flatShading: false }));
    pad.position.set(rand(-0.4, 0.4), 0.085, rand(-0.4, 0.4));
    pond.add(pad);
  }
  island.add(pond);
  addGrow(pond, 0.2, 0.8);

  // ---- builders ----
  const makeRoundTree = (h, color) => {
    const g = new THREE.Group();
    const trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05 * h, 0.07 * h, h * 0.5, 6), mat(C.trunk)));
    trunk.position.y = h * 0.25;
    const crown = new THREE.Group();
    crown.position.y = h * 0.42;
    const fm = mat(color);
    [[0, 0.3, 0, 0.36], [0.17, 0.14, 0.06, 0.27], [-0.16, 0.16, -0.07, 0.28], [0.03, 0.5, 0.02, 0.22]].forEach(([x, y, z, r]) => {
      const b = shadowed(new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(r * h, 1), 0.06 * h), fm));
      b.position.set(x * h, y * h, z * h);
      crown.add(b);
    });
    g.add(trunk, crown);
    swayers.push({ obj: crown, phase: rand(0, 6), amp: 0.025 });
    return g;
  };

  const makeCypress = (h) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, h * 0.2, 5), mat(C.trunk));
    trunk.position.y = h * 0.1;
    g.add(trunk);
    const fm = mat('#2F8F3A');
    [[0.34, 0.45, 0.2], [0.27, 0.4, 0.44], [0.18, 0.36, 0.66]].forEach(([r, hh, y]) => {
      const c = shadowed(new THREE.Mesh(jitter(new THREE.ConeGeometry(r, hh * h * 0.55, 7), 0.04), fm));
      c.position.y = y * h;
      g.add(c);
    });
    swayers.push({ obj: g, phase: rand(0, 6), amp: 0.012 });
    return g;
  };

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.28, 0.15, 0.28, 0.65, 0, 1);
  leafShape.bezierCurveTo(-0.28, 0.65, -0.28, 0.15, 0, 0);

  const makePalm = (h) => {
    const g = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, h * 0.4, 0.02), new THREE.Vector3(0.05, h * 0.8, 0.0), new THREE.Vector3(-0.06, h, 0)
    ]);
    const trunk = shadowed(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.075, 7), mat('#A1887F')));
    g.add(trunk);
    const crown = new THREE.Group();
    crown.position.set(-0.06, h, 0);
    const frondGeo = new THREE.ShapeGeometry(leafShape);
    frondGeo.scale(0.75, 1.15, 1);
    const fm = new THREE.MeshStandardMaterial({ color: '#43A047', roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / 8) * Math.PI * 2;
      const f = new THREE.Mesh(frondGeo, fm);
      f.castShadow = true;
      f.rotation.x = -Math.PI / 2 + 0.55 + rand(-0.1, 0.15); // เอียงลู่ลง
      pivot.add(f);
      crown.add(pivot);
    }
    for (let i = 0; i < 3; i++) {
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), mat('#7B5B3A'));
      nut.position.set(rand(-0.1, 0.1), -0.08, rand(-0.1, 0.1));
      crown.add(nut);
    }
    g.add(crown);
    swayers.push({ obj: crown, phase: rand(0, 6), amp: 0.03 });
    return g;
  };

  const makeShrub = (r, blossom) => {
    const g = new THREE.Group();
    const fm = mat(pick(C.foliage));
    [[0, 0.7, 0, 1], [0.7, 0.5, 0.2, 0.7], [-0.6, 0.55, -0.15, 0.75]].forEach(([x, y, z, s]) => {
      const b = shadowed(new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(r * 0.6 * s, 1), 0.05), fm));
      b.position.set(x * r * 0.7, y * r * 0.5, z * r * 0.7);
      b.scale.y = 0.8;
      g.add(b);
    });
    if (blossom) {
      const col = pick(C.flowers);
      for (let i = 0; i < 7; i++) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), mat(col, { flatShading: false }));
        const a = rand(0, Math.PI * 2), rr = r * rand(0.35, 0.6);
        d.position.set(Math.cos(a) * rr, rand(0.25, 0.5) * r, Math.sin(a) * rr);
        g.add(d);
      }
    }
    return g;
  };

  const makeTopiary = () => {
    const g = new THREE.Group();
    const pot = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 8), mat('#D7CCC8')));
    pot.position.y = 0.1;
    const ball = shadowed(new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(0.2, 1), 0.03), mat('#2E7D32')));
    ball.position.y = 0.42;
    g.add(pot, ball);
    return g;
  };

  const makeBench = () => {
    const g = new THREE.Group();
    const wood = mat(C.wood, { flatShading: false });
    const seat = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.32), wood));
    seat.position.y = 0.28;
    const back = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.26, 0.04), wood));
    back.position.set(0, 0.46, -0.14);
    back.rotation.x = -0.15;
    g.add(seat, back);
    [[-0.4, 0.12], [0.4, 0.12], [-0.4, -0.12], [0.4, -0.12]].forEach(([x, z]) => {
      const leg = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.05), mat('#8D6E63', { flatShading: false })));
      leg.position.set(x, 0.14, z);
      g.add(leg);
    });
    return g;
  };

  // ---- place things ----
  let order = 0;
  const addPlaced = (obj, x, z, rotY = 0) => {
    [x, z] = place(x, z);
    obj.position.set(x, 0, z);
    obj.rotation.y = rotY;
    island.add(obj);
    addGrow(obj, 0.55 + order * 0.13);
    order++;
    return obj;
  };

  addPlaced(makeRoundTree(2.1, C.foliage[0]), 1.9, -1.0);
  addPlaced(makeRoundTree(1.75, C.foliage[1]), -0.2, -2.2);
  addPlaced(makeRoundTree(1.3, C.foliage[4]), 0.95, -2.0);
  addPlaced(makePalm(2.1), 2.3, 1.0);
  addPlaced(makeCypress(2.3), -2.6, -0.8);
  addPlaced(makeCypress(1.8), -1.9, -1.9);
  addPlaced(makeBench(), -1.5, -1.0, 0.25);
  addPlaced(makeTopiary(), 1.65, 2.55);
  addPlaced(makeTopiary(), 0.35, 2.7);

  [
    [-0.4, 2.5, 0.5, true], [-1.4, 2.4, 0.45, false], [1.95, 1.95, 0.42, true], [2.7, -0.4, 0.5, false],
    [-2.55, 1.6, 0.42, true], [0.2, -1.7, 0.4, false], [2.6, -1.7, 0.45, true], [-0.9, -2.55, 0.4, false]
  ].forEach(([x, z, r, bl]) => addPlaced(makeShrub(r, bl), x, z, rand(0, 6)));

  // ---- flowers (instanced) ----
  const flowerGroup = new THREE.Group();
  const FLOWERS = 40;
  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.6 }), FLOWERS);
  const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.01, 0.22, 4), mat('#43A047', { flatShading: false }), FLOWERS);
  const dummy = new THREE.Object3D();
  const clusters = [[1.8, 1.3, 0.7], [-0.5, -0.4, 0.55], [-0.4, 1.9, 0.5], [2.1, -2.0, 0.5]];
  let fi = 0;
  while (fi < FLOWERS) {
    const [cx, cz, cr] = clusters[fi % clusters.length];
    const a = rand(0, Math.PI * 2), rr = Math.sqrt(rng()) * cr;
    const [x, z] = place(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr);
    if (Math.hypot(x - (POND.x), z - POND.z) < POND.r + 0.3) continue;
    dummy.position.set(x, 0.11, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    stemMesh.setMatrixAt(fi, dummy.matrix);
    dummy.position.set(x, 0.24, z); dummy.scale.setScalar(rand(0.8, 1.3)); dummy.updateMatrix();
    headMesh.setMatrixAt(fi, dummy.matrix);
    headMesh.setColorAt(fi, new THREE.Color(pick(C.flowers)));
    fi++;
  }
  headMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceColor.needsUpdate = true;
  stemMesh.instanceMatrix.needsUpdate = true;
  flowerGroup.add(stemMesh, headMesh);
  island.add(flowerGroup);
  addGrow(flowerGroup, 1.7, 0.8);

  // ---- ground shadow blob (อยู่ใน world ไม่หมุนตามเกาะ) ----
  const blobTex = radialTexture([[0, 'rgba(32,90,46,0.55)'], [0.55, 'rgba(32,90,46,0.18)'], [1, 'rgba(32,90,46,0)']]);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 8.5),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.45 })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = -5.7;
  blob.scale.set(1, 0.8, 1);
  world.add(blob);

  // ---- floating leaves (instanced) ----
  const LEAVES = small ? 14 : 26;
  const leafGeo = new THREE.ShapeGeometry(leafShape);
  leafGeo.scale(0.2, 0.2, 0.2);
  leafGeo.translate(0, -0.1, 0);
  const leafMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), LEAVES);
  const leafData = [];
  for (let i = 0; i < LEAVES; i++) {
    leafMesh.setColorAt(i, new THREE.Color(pick(C.foliage)));
    leafData.push({
      x: rand(-5.5, 5.5), y: rand(-3, 5), z: rand(-3, 3.5),
      fall: rand(0.22, 0.45), phase: rand(0, 6.28),
      rx: rand(0, 6), ry: rand(0, 6), rz: rand(0, 6),
      sx: rand(0.6, 1.6), sy: rand(0.5, 1.4), s: rand(0.7, 1.4)
    });
  }
  leafMesh.instanceColor.needsUpdate = true;
  leafMesh.frustumCulled = false;
  world.add(leafMesh);

  // ---- golden motes (pollen / fireflies) ----
  const MOTES = small ? 30 : 70;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(MOTES * 3);
  const moteSeed = [];
  for (let i = 0; i < MOTES; i++) {
    motePos.set([rand(-5, 5), rand(-2.5, 3.5), rand(-3, 3.5)], i * 3);
    moteSeed.push(rand(0, 6.28));
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteTex = radialTexture([[0, 'rgba(255,236,170,1)'], [0.4, 'rgba(233,196,106,0.7)'], [1, 'rgba(233,196,106,0)']], 64);
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    map: moteTex, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true
  }));
  motes.frustumCulled = false;
  world.add(motes);

  // ---- layout (responsive) ----
  let viewW = 1, viewH = 1;
  const layout = () => {
    const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const dist = camera.position.distanceTo(LOOK);
    viewH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    viewW = viewH * camera.aspect;
    let s, x, y;
    // จอกว้าง: วางเกาะให้ตรงกับคอลัมน์การ์ดด้านขวาของ hero (วัดจาก DOM จริง)
    const col = hero.querySelector('.hero-cards');
    const colRect = col && col.offsetParent ? col.getBoundingClientRect() : null;
    if (colRect && colRect.width > 0) {
      const heroRect = hero.getBoundingClientRect();
      const frac = Math.min(0.42, Math.max(0.26, (colRect.width / heroRect.width) * 1.1));
      // ไม่ให้ปลายเกาะล้นขอบจอด้านขวา
      const cx = Math.min((colRect.left + colRect.width / 2 - heroRect.left) / heroRect.width, 0.94 - frac * 0.62); // 0..1 (เผื่อ 0.62 เพราะเกาะหมุนจึงกว้างกว่าฐาน)
      s = Math.min(viewW * frac / 6.8, viewH * 0.54 / 7.6);
      x = (cx - 0.5) * viewW; y = viewH * 0.12;
    } else {
      // จอเล็ก: ฉากอยู่ในแถบของตัวเองเหนือข้อความ วางเกาะกลางแถบ
      s = Math.min(viewW * 0.8 / 6.8, viewH * 0.92 / 7.6);
      x = 0; y = viewH * 0.04;
    }
    world.scale.setScalar(s);
    world.position.set(x, y, 0);
  };

  // ---- interaction state ----
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = (e) => {
    const r = hero.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  // ---- animation ----
  let t = 0, raf = 0, running = false, last = 0, visible = true;
  const leafEuler = new THREE.Euler();

  const update = (dt) => {
    t += dt;

    // grow-in
    for (const g of growItems) {
      const p = reduced ? 1 : clamp01((t - g.delay) / g.dur);
      g.obj.scale.setScalar(Math.max(0.0001, easeOutBack(p)));
    }
    const intro = reduced ? 1 : clamp01(t / 1.1);
    mount.style.setProperty('--hero3d-intro', String(intro));

    // scroll
    const heroH = hero.offsetHeight || 1;
    const prog = clamp01(window.scrollY / (heroH * 0.9));
    mount.style.setProperty('--hero3d-fade', String(1 - prog * 0.95));

    // pointer smoothing
    const k = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;

    // island motion
    island.position.y = Math.sin(t * 0.8) * 0.1 - prog * 0.4;
    island.rotation.y = -0.5 + t * 0.06 + pointer.x * 0.3 + prog * 1.4;
    island.rotation.x = pointer.y * 0.05;
    rocks.forEach((r) => { r.m.position.y = r.y0 + Math.sin(t * 0.9 + r.phase) * 0.1; r.m.rotation.y = t * 0.2 + r.phase; });
    blob.material.opacity = 0.45 * (1 - prog);

    // camera parallax
    camera.position.x = CAM_BASE.x + pointer.x * 0.7;
    camera.position.y = CAM_BASE.y - pointer.y * 0.4;
    camera.lookAt(LOOK);

    // sway
    for (const s of swayers) {
      s.obj.rotation.z = Math.sin(t * 1.1 + s.phase) * s.amp;
      s.obj.rotation.x = Math.cos(t * 0.9 + s.phase) * s.amp * 0.7;
    }

    // leaves
    for (let i = 0; i < LEAVES; i++) {
      const d = leafData[i];
      d.y -= d.fall * dt;
      d.x += (Math.sin(t * 0.7 + d.phase) * 0.25 + 0.12) * dt;
      if (d.y < -3.4) { d.y = 5; d.x = rand(-5.5, 5.5); }
      if (d.x > 6) d.x = -6;
      dummy.position.set(d.x, d.y, d.z);
      leafEuler.set(d.rx + t * d.sx, d.ry + t * 0.5, d.rz + t * d.sy);
      dummy.quaternion.setFromEuler(leafEuler);
      dummy.scale.setScalar(d.s);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
    }
    leafMesh.instanceMatrix.needsUpdate = true;

    // motes
    const mp = moteGeo.attributes.position;
    for (let i = 0; i < MOTES; i++) {
      const s = moteSeed[i];
      mp.setY(i, mp.getY(i) + Math.sin(t * 0.6 + s) * 0.12 * dt + 0.05 * dt);
      mp.setX(i, mp.getX(i) + Math.cos(t * 0.5 + s) * 0.1 * dt);
      if (mp.getY(i) > 4) mp.setY(i, -2.5);
    }
    mp.needsUpdate = true;
    motes.material.opacity = 0.55 + Math.sin(t * 1.5) * 0.25;
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    renderer.render(scene, camera);
  };
  const shouldRun = () => visible && !document.hidden && !reduced;
  const sync = () => {
    if (shouldRun() && !running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!shouldRun() && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  };

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0 });
  io.observe(hero);
  document.addEventListener('visibilitychange', sync);

  const ro = new ResizeObserver(() => {
    layout();
    if (!running) { update(0); renderer.render(scene, camera); }
  });
  ro.observe(mount);

  layout();
  if (reduced) {
    t = 99;
    update(0);
    renderer.render(scene, camera);
  } else {
    sync();
  }

  // ---- cleanup ----
  return function dispose() {
    running = false;
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pointermove', onPointer);
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      }
    });
    renderer.dispose();
    canvas.remove();
  };
}
