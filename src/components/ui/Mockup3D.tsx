import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { shirtModelCm, type MockupAnim, type MockupKind, type ShirtView } from '../../lib/mockup';

export interface Mockup3DProps {
  kind: MockupKind;
  widthCm: number;
  heightCm: number;
  shirtSize: string;
  /** Warna kaos (hex). */
  shirtColor: string;
  oversized: boolean;
  /** Desain tampil di tampak ini (false jika titik sablon tidak mencakup sisi ini). */
  artOn: boolean;
  view: ShirtView;
  eyelets: number;
  artUrl: string | null;
  anim: MockupAnim;
  /** Nama easing GSAP, mis. "power2.out". */
  gsapEase: string;
  speed: number;
  playKey: number;
  idle: boolean;
}

type ShirtModel = ReturnType<typeof shirtModelCm>;

interface Rig {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  key: THREE.DirectionalLight;
  floor: THREE.Mesh;
  floorMat: THREE.ShadowMaterial;
  /** Bayangan kontak lembut di bawah kaos (kaos tidak memberi bayangan tajam). */
  blob: THREE.Mesh;
  /** Posisi jatuh/gulung/zoom. */
  root: THREE.Group;
  /** Rotasi tampak dan gerak halus. */
  pivot: THREE.Group;
  spin: { y: number };
  size: THREE.Vector3;
  content: THREE.Group | null;
  tl: gsap.core.Timeline | null;
  idle: boolean;
  raf: number;
}

/** Kelengkungan penampang tubuh kaos (2 = elips; makin besar makin kotak). */
const SHIRT_EXP = 2.4;
/** Kedalaman depan–belakang terhadap setengah lebar dada. */
const SHIRT_DEPTH = 0.36;

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

/** Cek WebGL. Dipakai untuk memutuskan apakah tampilan 3D bisa ditampilkan. */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCED_QUERY).matches;
}

/** Kaos menghadap kamera saat depan; saat belakang diputar 180°. */
function spinFor(kind: MockupKind, view: ShirtView): number {
  return kind === 'shirt' && view === 'belakang' ? Math.PI : 0;
}

/** Posisi mata ayam (cm) merata dari kiri ke kanan, sama dengan tampilan 2D. */
function eyeletX(count: number, width: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  return Array.from({ length: count }, (_, i) => ((6 + (88 * i) / (count - 1)) / 100 - 0.5) * width);
}

/** Kain melengkung halus: nol di tepi atas dan bawah. */
function waveZ(x: number, y: number, w: number, h: number, amp: number): number {
  const env = Math.max(0, 1 - (2 * y / h) ** 2);
  return amp * Math.sin((x / w) * Math.PI * 3 + 0.8) * env;
}

/** Tekstur radial lembut untuk bayangan kontak. */
function shadowBlobTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(canvas);
}

function placeholderTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#3f3f46');
    grad.addColorStop(0.6, '#18181b');
    grad.addColorStop(1, '#27272a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(228,228,231,0.8)';
    g.font = '600 48px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Desain Anda', 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** UV 0–1 untuk geometri bentuk (ShapeGeometry memakai koordinat cm sebagai UV). */
function normalizeUv(geo: THREE.BufferGeometry, w: number, h: number) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
}

/** Grid permukaan: `rows` tingkat × `cols` titik. Jika `closed`, kolom menyambung melingkar. */
function grid(rows: number, cols: number, point: (r: number, j: number) => THREE.Vector3, closed: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let j = 0; j < cols; j++) {
      const v = point(r, j);
      pos.push(v.x, v.y, v.z);
      uv.push(closed ? j / cols : j / (cols - 1), r / rows);
    }
  }
  const idx: number[] = [];
  const quads = closed ? cols : cols - 1;
  for (let r = 0; r < rows; r++) {
    for (let j = 0; j < quads; j++) {
      const a = r * cols + j;
      const b = r * cols + ((j + 1) % cols);
      const c = a + cols;
      const d = b + cols;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function smooth01(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** Setengah lebar tubuh pada tinggi y (cm dari hem): sedikit ramping ke hem, menyempit di bahu. */
function torsoHalfWidth(a: number, L: number, y: number): number {
  const t = y / L;
  return a * (0.96 + 0.04 * smooth01(t / 0.6)) * (1 - 0.1 * smooth01((t - 0.8) / 0.12));
}

/**
 * Lipatan kain halus: pengali radius (≈ ±1%) yang berubah mengikuti lingkar dan tinggi,
 * sehingga permukaan tidak mulus seperti plastik. Periodik di θ agar sambungan tertutup.
 */
function fabricFold(y: number, t: number): number {
  return 1 + 0.008 * (Math.sin(3 * t + 0.9 * y) + 0.5 * Math.sin(7 * t - 0.5 * y));
}

/** Titik penampang superellipse; c = cos(θ), s = sin(θ). */
function superPoint(hw: number, dp: number, c: number, s: number): [number, number] {
  const e = 2 / SHIRT_EXP;
  return [hw * Math.sign(c) * Math.pow(Math.abs(c), e), dp * Math.sign(s) * Math.pow(Math.abs(s), e)];
}

/**
 * Kaos 3D: tubuh berpenampang superellipse (depan = +z), bahu menutup ke lubang leher,
 * lengan miring ke bawah, rib kerah dan hem. Ukuran dalam cm dari `shirtModelCm`.
 */
function buildShirt(p: Mockup3DProps, art: THREE.Material): THREE.Group {
  const m = shirtModelCm(p.shirtSize, p.view, p.oversized);
  const W = m.lebarDadaCm;
  const L = m.panjangCm;
  const a = W / 2;
  const dpMax = a * SHIRT_DEPTH;
  const ys = L * 0.89; // garis bahu
  const neckY = L * 0.97; // tepi leher belakang
  const dip = L * 0.04; // lekukan leher depan
  const neckRx = W * 0.288;
  const neckRz = W * 0.07;
  const TORSO = 40;
  const YOKE = 8;
  const COLS = 128;
  const SLEEVE_ROWS = 12;
  const g = new THREE.Group();

  const bodyColor = new THREE.Color(p.shirtColor);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.9,
    sheen: 0.6,
    sheenRoughness: 0.6,
    sheenColor: bodyColor.clone().lerp(new THREE.Color('#ffffff'), 0.35),
    side: THREE.DoubleSide,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: bodyColor.clone().multiplyScalar(0.88),
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const th = (j: number) => (j / COLS) * Math.PI * 2;

  // Penampang tubuh pada tinggi y; θ = π/2 adalah bagian depan.
  const body = (y: number, t: number) => {
    const hw = torsoHalfWidth(a, L, y);
    const k = fabricFold(y, t);
    const [x, z] = superPoint(hw, dpMax * (hw / a), Math.cos(t), Math.sin(t));
    return new THREE.Vector3(x * k, y, z * k);
  };
  const neck = (t: number) =>
    new THREE.Vector3(neckRx * Math.cos(t), neckY - dip * Math.max(0, Math.sin(t)) ** 2, neckRz * Math.sin(t));

  // Tubuh dari hem sampai bahu, lalu penutup bahu menuju lubang leher.
  const torso = grid(
    TORSO + YOKE,
    COLS,
    (r, j) => {
      const t = th(j);
      if (r <= TORSO) return body((ys * r) / TORSO, t);
      return body(ys, t).lerp(neck(t), (r - TORSO) / YOKE);
    },
    true,
  );
  g.add(new THREE.Mesh(torso, bodyMat));

  // Rib hem dan rib kerah.
  const hemCurve = new THREE.CatmullRomCurve3(
    Array.from({ length: COLS }, (_, j) => body(0, th(j))),
    true,
  );
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hemCurve, COLS, 0.45, 8, true), ribMat));
  const neckCurve = new THREE.CatmullRomCurve3(
    Array.from({ length: COLS }, (_, j) => neck(th(j))),
    true,
  );
  g.add(new THREE.Mesh(new THREE.TubeGeometry(neckCurve, COLS, 0.5, 8, true), ribMat));

  // Lengan kiri dan kanan: meruncing dari ketiak ke cuff, miring ke bawah dari bahu.
  const ang = THREE.MathUtils.degToRad(40);
  const sleeveLen = W * 0.42;
  for (const side of [-1, 1]) {
    // Pangkal lengan masuk ke dalam tubuh agar sambungan ketiak tertutup kain.
    const start = new THREE.Vector3(side * a * 0.62, ys - L * 0.05, 0);
    const T = new THREE.Vector3(side * Math.cos(ang), -Math.sin(ang), 0);
    const U = new THREE.Vector3(0, 0, 1);
    const V = new THREE.Vector3().crossVectors(T, U).normalize();
    const at = (r: number, j: number) => {
      const s = r / SLEEVE_ROWS;
      const rad = W * (0.2 - 0.06 * s) * (1 + 0.012 * Math.sin(3 * th(j) + 4 * s));
      const c = Math.cos(th(j));
      const q = Math.sin(th(j));
      return start
        .clone()
        .addScaledVector(T, sleeveLen * s)
        .addScaledVector(U, rad * 0.6 * c)
        .addScaledVector(V, rad * q);
    };
    g.add(new THREE.Mesh(grid(SLEEVE_ROWS, COLS, at, true), bodyMat));
    const cuff = new THREE.CatmullRomCurve3(
      Array.from({ length: COLS }, (_, j) => at(SLEEVE_ROWS, j)),
      true,
    );
    g.add(new THREE.Mesh(new THREE.TubeGeometry(cuff, COLS, 0.4, 8, true), ribMat));
  }

  if (!p.artOn) return g;

  // Area cetak mengikuti permukaan depan (atau belakang) tubuh, sedikit di atas permukaan.
  // Belakang dicerminkan agar terbaca dari sisi belakang.
  const back = p.view === 'belakang';
  const sg = back ? -1 : 1;
  const w = p.widthCm;
  const h = p.heightCm;
  const top = m.artTopDariHemCm;
  const NX = 24;
  const NYA = 24;
  const artPoint = (r: number, j: number) => {
    const xa = -w / 2 + (w * j) / NX;
    const y = top - h + (h * r) / NYA;
    const xl = back ? -xa : xa;
    const hw = torsoHalfWidth(a, L, y);
    const u = Math.min(1, Math.abs(xl) / hw);
    const cos = Math.sign(xl) * Math.pow(u, SHIRT_EXP / 2);
    const sin = sg * Math.sqrt(Math.max(0, 1 - Math.pow(u, SHIRT_EXP)));
    const pt = body(y, Math.atan2(sin, cos));
    pt.z += sg * 0.25;
    return pt;
  };
  (art as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  g.add(new THREE.Mesh(grid(NYA, NX + 1, artPoint, false), art));
  return g;
}

function buildSlab(w: number, h: number, depth: number, art: THREE.Material): THREE.Group {
  const white = new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.8 });
  // Urutan sisi box: kanan, kiri, atas, bawah, depan, belakang.
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [white, white, white, white, art, white]);
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

function buildSticker(w: number, h: number, art: THREE.Material): THREE.Group {
  const shape = roundedRect(w, h, Math.min(w, h) * 0.12);
  const base = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 12 }),
    new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.6 }),
  );
  const faceGeo = new THREE.ShapeGeometry(shape, 12);
  normalizeUv(faceGeo, w, h);
  const face = new THREE.Mesh(faceGeo, art);
  face.position.z = 0.022;
  const g = new THREE.Group();
  g.add(base, face);
  return g;
}

/** Kain banner: bidang melengkung dengan mata ayam di tepi atas dan bawah. */
function buildCloth(p: Mockup3DProps, art: THREE.Material, eyelets: number, yOffset: number, amp: number): THREE.Group {
  const { widthCm: w, heightCm: h } = p;
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, h, 40, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, waveZ(pos.getX(i), pos.getY(i), w, h, amp));
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, art);
  cloth.position.y = yOffset;
  g.add(cloth);

  const ringGeo = new THREE.TorusGeometry(0.9, 0.22, 10, 20);
  const ringMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', metalness: 0.8, roughness: 0.3 });
  const edge = Math.min(2, h * 0.04);
  const place = (count: number, y: number) => {
    for (const x of eyeletX(count, w)) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, y + yOffset, waveZ(x, y, w, h, amp) + 0.15);
      g.add(ring);
    }
  };
  place(Math.ceil(eyelets / 2), h / 2 - edge);
  place(Math.floor(eyelets / 2), -h / 2 + edge);
  return g;
}

function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 10), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/** X-banner: kain di atas rangka berbentuk X. */
function buildXBanner(p: Mockup3DProps, art: THREE.Material): THREE.Group {
  const { widthCm: w, heightCm: h } = p;
  const g = new THREE.Group();
  const legH = Math.max(h * 0.25, 20);
  g.add(buildCloth(p, art, 0, legH + h / 2, Math.min(w, h) * 0.003));

  const metal = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.7, roughness: 0.4 });
  const spread = w * 0.35;
  const feetY = 0.6;
  for (const sx of [-1, 1]) {
    const x = sx * w * 0.42;
    for (const sz of [-1, 1]) {
      g.add(rod(new THREE.Vector3(x, legH, 0), new THREE.Vector3(x, feetY, sz * spread), 0.6, metal));
    }
  }
  for (const sz of [-1, 1]) {
    g.add(rod(new THREE.Vector3(-w * 0.42, feetY, sz * spread), new THREE.Vector3(w * 0.42, feetY, sz * spread), 0.6, metal));
  }
  return g;
}

function buildContent(p: Mockup3DProps, tex: THREE.Texture): THREE.Group {
  const art = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
  let content: THREE.Group;
  switch (p.kind) {
    case 'shirt':
      content = buildShirt(p, art);
      break;
    case 'banner':
      content = buildCloth(p, art, p.eyelets, 0, Math.min(p.widthCm, p.heightCm) * 0.006);
      break;
    case 'xbanner':
      content = buildXBanner(p, art);
      break;
    case 'poster':
      content = buildSlab(p.widthCm, p.heightCm, 0.05, art);
      break;
    case 'card':
      content = buildSlab(p.widthCm, p.heightCm, 0.08, art);
      break;
    case 'sticker':
      content = buildSticker(p.widthCm, p.heightCm, art);
      break;
    default:
      content = new THREE.Group();
  }
  // Kaos tidak memberi bayangan ke lantai: bayangan tajam di sisi badan terlihat seperti artefak.
  content.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = p.kind !== 'shirt';
  });
  return content;
}

function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
  });
}

/** Atur kamera agar seluruh benda terlihat di dalam kanvas. */
function fitCamera(r: Rig) {
  const { size, camera } = r;
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const distH = size.y / 2 / Math.tan(fov / 2);
  const distW = size.x / 2 / (Math.tan(fov / 2) * camera.aspect);
  const dist = Math.max(distH, distW) * 1.2 + size.z + 10;
  camera.position.set(0, dist * 0.18, dist);
  camera.lookAt(0, 0, 0);
  r.controls.update();

  const s = Math.max(size.x, size.y) * 0.9;
  const sc = r.key.shadow.camera;
  sc.left = -s;
  sc.right = s;
  sc.top = s;
  sc.bottom = -s;
  sc.near = 1;
  sc.far = dist * 4;
  sc.updateProjectionMatrix();
  r.floor.scale.set(s * 8, s * 8, 1);
}

/** Pratinjau 3D: benda dengan cahaya, bayangan, dan animasi masuk dari panel. */
export function Mockup3D(props: Mockup3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<Rig | null>(null);
  // Nilai terbaru untuk animasi yang tidak boleh dibangun ulang saat berubah.
  const latest = useRef(props);
  latest.current = props;

  const { kind, widthCm, heightCm, shirtSize, shirtColor, oversized, artOn, view, eyelets, artUrl, anim, gsapEase, speed, playKey, idle } = props;

  // Pengaturan adegan sekali saat mount.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = prefersReducedMotion();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
    // Pantulan lingkungan membuat bahan tampak nyata (bukan datar); cahaya arah menambah bentuk.
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.75;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight('#ffffff', '#d6d3d1', 0.25));

    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(-60, 320, 340);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.radius = 4;
    scene.add(key);

    const fill = new THREE.DirectionalLight('#ffffff', 0.5);
    fill.position.set(260, 80, 140);
    scene.add(fill);

    const floorMat = new THREE.ShadowMaterial({ opacity: 0.2 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const blobMat = new THREE.MeshBasicMaterial({ map: shadowBlobTexture(), transparent: true, depthWrite: false, opacity: 0.5 });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.visible = false;
    scene.add(blob);

    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);
    scene.add(root);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    controls.minPolarAngle = Math.PI * 0.3;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, 0, 0);

    const rig: Rig = {
      renderer,
      scene,
      camera,
      controls,
      key,
      floor,
      floorMat,
      blob,
      root,
      pivot,
      spin: { y: spinFor(latest.current.kind, latest.current.view) },
      size: new THREE.Vector3(1, 1, 1),
      content: null,
      tl: null,
      idle: false,
      raf: 0,
    };
    rigRef.current = rig;

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fitCamera(rig);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const loop = () => {
      rig.raf = requestAnimationFrame(loop);
      const sway = rig.idle && !reduced ? Math.sin(performance.now() / 1000) * 0.2 : 0;
      pivot.rotation.y = rig.spin.y + sway;
      controls.update();
      renderer.render(scene, camera);
    };
    rig.raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rig.raf);
      observer.disconnect();
      controls.dispose();
      rig.tl?.kill();
      if (rig.content) disposeTree(rig.content);
      floor.geometry.dispose();
      floorMat.dispose();
      blob.geometry.dispose();
      blobMat.map?.dispose();
      blobMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      rigRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (rigRef.current) rigRef.current.idle = idle;
  }, [idle]);

  useEffect(() => {
    if (rigRef.current) rigRef.current.tl?.timeScale(speed);
  }, [speed]);

  // Bangun ulang benda saat ukuran, bentuk, tampak, atau desain berubah.
  useEffect(() => {
    const r = rigRef.current;
    if (!r) return;
    const tex = artUrl
      ? new THREE.TextureLoader().load(artUrl)
      : placeholderTexture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, r.renderer.capabilities.getMaxAnisotropy());

    const content = buildContent(latest.current, tex);
    r.pivot.add(content);
    r.content = content;
    content.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(content);
    const center = box.getCenter(new THREE.Vector3());
    content.position.sub(center);
    r.size.copy(box.getSize(new THREE.Vector3()));
    r.floor.position.y = -r.size.y / 2 - 0.02;
    // Kaos tidak memberi bayangan tajam; bayangan kontak lembut di bawah hem saja.
    r.blob.visible = latest.current.kind === 'shirt';
    r.blob.position.set(0, -r.size.y / 2 - 0.01, 0);
    r.blob.scale.set(r.size.x * 0.85, r.size.x * 0.22, 1);
    fitCamera(r);

    return () => {
      r.pivot.remove(content);
      disposeTree(content);
      tex.dispose();
      r.content = null;
    };
  }, [kind, widthCm, heightCm, shirtSize, shirtColor, oversized, artOn, view, eyelets, artUrl]);

  // Posisi tampak kaos: diputar halus saat Depan/Belakang dipilih.
  useEffect(() => {
    const r = rigRef.current;
    if (!r) return;
    gsap.killTweensOf(r.spin);
    gsap.to(r.spin, { y: spinFor(kind, view), duration: 0.9, ease: 'power2.inOut' });
  }, [kind, view]);

  // Animasi masuk. Diulang saat jenis, easing, benda, atau tombol putar ulang berubah.
  useEffect(() => {
    const r = rigRef.current;
    if (!r) return;
    const { root, spin } = r;
    const h = r.size.y;
    const target = spinFor(latest.current.kind, latest.current.view);
    const tl = gsap.timeline({ timeScale: latest.current.speed });

    switch (anim) {
      case 'jatuh':
        tl.fromTo(root.position, { y: h * 1.6 }, { y: 0, duration: 1.1, ease: gsapEase }, 0);
        tl.fromTo(root.rotation, { x: -0.12 }, { x: 0, duration: 1.1, ease: gsapEase }, 0);
        break;
      case 'gulung':
        tl.fromTo(root.scale, { y: 0.02 }, { y: 1, duration: 1.3, ease: gsapEase }, 0);
        break;
      case 'zoom':
        tl.fromTo(root.scale, { x: 0.25, y: 0.25, z: 0.25 }, { x: 1, y: 1, z: 1, duration: 1, ease: gsapEase }, 0);
        break;
      case 'putar':
        tl.fromTo(spin, { y: target - 1.9 }, { y: target, duration: 1.3, ease: gsapEase }, 0);
        break;
      case 'diam':
        break;
    }
    tl.fromTo(r.floorMat, { opacity: 0 }, { opacity: 0.28, duration: 0.9, ease: 'power2.out' }, 0.15);
    if (prefersReducedMotion()) tl.progress(1);
    r.tl = tl;

    return () => {
      tl.kill();
      gsap.killTweensOf([root.position, root.rotation, root.scale, spin]);
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.set(1, 1, 1);
      spin.y = spinFor(latest.current.kind, latest.current.view);
      r.tl = null;
    };
  }, [anim, gsapEase, playKey, kind]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
