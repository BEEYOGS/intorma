import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import {
  MOCKUP_FINISH_LOOK,
  normalizeArtPlacement,
  nudgeArtPlacement,
  shirtModelCm,
  type ArtPlacement,
  type MockupAnim,
  type MockupFinish,
  type MockupKind,
  type ShirtView,
} from '../../lib/mockup';
import { resolveThemeColor } from '../../lib/theme-color';

/**
 * Warna aksen tema. Diselesaikan saat dipakai: `THREE.Color` tidak mengenal
 * `var(--v2-text-accent)` dan akan memunculkan peringatan sambil memakai warna default.
 */
const accentColor = () => resolveThemeColor('var(--v2-bg-button-contrast)', '#fafafa');

/** Kontrol yang dipakai panel pratinjau untuk menyimpan gambar atau mengatur ulang kamera. */
export interface Mockup3DHandle {
  capture: () => string | null;
  resetCamera: () => void;
}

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
  /** Geser, skala, rotasi, dan mode muat desain di area cetak. */
  artPlacement: ArtPlacement;
  /** Rasio asli file desain (lebar / tinggi); 1 untuk placeholder. */
  artRatio: number;
  finish: MockupFinish;
  showGuides: boolean;
  onArtPlacementChange?: (next: ArtPlacement) => void;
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
  /** Uniform shader cetak; diperbarui tanpa membangun ulang geometri. */
  artUniforms: PrintUniforms | null;
  artMaterial: THREE.MeshStandardMaterial | null;
}

interface PrintUniforms {
  uPrintOffset: { value: THREE.Vector2 };
  uPrintScale: { value: number };
  uPrintRotation: { value: number };
  uPrintAspect: { value: number };
  uPrintImageAspect: { value: number };
  uPrintContain: { value: number };
  uPrintBg: { value: THREE.Color };
  uTime: { value: number };
  uWaveAmp: { value: number };
}

function printAreaAspect(p: Pick<Mockup3DProps, 'widthCm' | 'heightCm'>): number {
  return Math.max(0.05, p.widthCm / Math.max(0.05, p.heightCm));
}

/** Nilai awal uniform shader; perubahan posisi setelah ini tidak membangun ulang scene. */
function createPrintUniforms(p: Mockup3DProps, time: { value: number }): PrintUniforms {
  const placement = normalizeArtPlacement(p.artPlacement);
  const aspect = printAreaAspect(p);
  const wave =
    p.kind === 'shirt'
      ? 0.055
      : p.kind === 'banner' || p.kind === 'xbanner'
        ? Math.min(0.45, Math.max(0.16, p.widthCm * 0.004))
        : 0;
  return {
    uPrintOffset: {
      value: new THREE.Vector2((placement.xPct / 100) * aspect, -placement.yPct / 100),
    },
    uPrintScale: { value: placement.scale },
    uPrintRotation: { value: (placement.rotation * Math.PI) / 180 },
    uPrintAspect: { value: aspect },
    uPrintImageAspect: { value: Math.max(0.05, p.artRatio || 1) },
    uPrintContain: { value: placement.fit === 'contain' ? 1 : 0 },
    uPrintBg: {
      value: new THREE.Color(p.kind === 'shirt' ? p.shirtColor : '#f8fafc'),
    },
    uTime: time,
    uWaveAmp: { value: wave },
  };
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

/** Semua produk dua sisi menghadap kamera pada sisi aktif; belakang diputar 180°. */
function spinFor(kind: MockupKind, view: ShirtView): number {
  if (view !== 'belakang') return 0;
  return kind === 'shirt' || kind === 'idcard' || kind === 'card' || kind === 'xbanner' || kind === 'sticker' ? Math.PI : 0;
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

/**
 * Bahan cetak: peta desain diposisikan lewat UV shader, sehingga geser/skala/putar
 * terasa langsung di permukaan kain tanpa membangun ulang scene.
 */
function createArtMaterial(
  p: Mockup3DProps,
  tex: THREE.Texture,
  time: { value: number },
): { material: THREE.MeshStandardMaterial; uniforms: PrintUniforms } {
  const look = MOCKUP_FINISH_LOOK[p.finish];
  const uniforms = createPrintUniforms(p, time);
  const material = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: look.roughness,
    metalness: look.metalness,
    envMapIntensity: look.envMapIntensity,
    side: THREE.DoubleSide,
  });
  material.userData.printUniforms = uniforms;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWaveAmp = uniforms.uWaveAmp;
    shader.uniforms.uPrintOffset = uniforms.uPrintOffset;
    shader.uniforms.uPrintScale = uniforms.uPrintScale;
    shader.uniforms.uPrintRotation = uniforms.uPrintRotation;
    shader.uniforms.uPrintAspect = uniforms.uPrintAspect;
    shader.uniforms.uPrintImageAspect = uniforms.uPrintImageAspect;
    shader.uniforms.uPrintContain = uniforms.uPrintContain;
    shader.uniforms.uPrintBg = uniforms.uPrintBg;
    shader.uniforms.uFinishSheen = { value: look.sheen };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uWaveAmp;
varying vec3 vFabricLocal;
`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vFabricLocal = transformed;
float intormaWaveA = sin(transformed.x * 0.31 + uTime * 1.12);
float intormaWaveB = cos(transformed.y * 0.23 - uTime * 0.83);
transformed.z += intormaWaveA * intormaWaveB * uWaveAmp;
transformed.x += sin(transformed.y * 0.28 + uTime * 0.91) * uWaveAmp * 0.16;
`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec2 uPrintOffset;
uniform float uPrintScale;
uniform float uPrintRotation;
uniform float uPrintAspect;
uniform float uPrintImageAspect;
uniform float uPrintContain;
uniform vec3 uPrintBg;
uniform float uFinishSheen;
varying vec3 vFabricLocal;

vec2 intormaPrintUv(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(uPrintAspect, 1.0);
  float c = cos(uPrintRotation);
  float s = sin(uPrintRotation);
  vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y) - uPrintOffset;

  float imageRel = uPrintImageAspect / uPrintAspect;
  float fw = 1.0;
  float fh = 1.0;
  if (uPrintContain > 0.5) {
    if (imageRel >= 1.0) {
      fh = 1.0 / imageRel;
    } else {
      fw = imageRel;
    }
  } else {
    if (imageRel >= 1.0) {
      fw = imageRel;
    } else {
      fh = 1.0 / imageRel;
    }
  }
  // Sumbu X memakai satuan lebar area, bukan tinggi area: tanpa faktor aspek
  // desain "penuhi area" hanya menutup bagian tengah dan menyisakan bidang kosong.
  vec2 halfSize = 0.5 * vec2(fw * uPrintAspect, fh) * uPrintScale;
  return q / (2.0 * halfSize) + 0.5;
}
`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
vec2 intormaUv = intormaPrintUv(vMapUv);
float intormaInside =
  step(0.0, intormaUv.x) * step(intormaUv.x, 1.0) *
  step(0.0, intormaUv.y) * step(intormaUv.y, 1.0);
vec4 intormaSample = texture2D(map, clamp(intormaUv, 0.0, 1.0));
vec3 intormaInk = mix(uPrintBg, intormaSample.rgb, intormaInside);
float intormaGrain = fract(sin(dot(intormaUv, vec2(12.9898, 78.233))) * 43758.5453);
intormaInk *= 0.992 + intormaGrain * 0.016;
diffuseColor.rgb = intormaInk;
diffuseColor.a = 1.0;
#endif`,
      );
  };
  material.customProgramCacheKey = () => `intorma-print-${p.kind}-${p.finish}`;
  return { material, uniforms };
}

/** Kain dasar ikut bergelombang dengan waktu yang sama agar desain tidak terlepas dari jahitan. */
function decorateFabric(
  material: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  p: Mockup3DProps,
  time: { value: number },
  amp: number,
) {
  const uWaveAmp = { value: amp };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uWaveAmp = uWaveAmp;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uWaveAmp;
varying vec3 vFabricLocal;
`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vFabricLocal = transformed;
float intormaWaveA = sin(transformed.x * 0.31 + uTime * 1.12);
float intormaWaveB = cos(transformed.y * 0.23 - uTime * 0.83);
transformed.z += intormaWaveA * intormaWaveB * uWaveAmp;
`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
float intormaThread = sin(vFabricLocal.x * 38.0) * sin(vFabricLocal.y * 38.0);
diffuseColor.rgb *= 1.0 + intormaThread * 0.011;
`,
    );
  };
  material.customProgramCacheKey = () => `intorma-fabric-${p.kind}-${amp}`;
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
function buildShirt(
  p: Mockup3DProps,
  art: THREE.Material,
  time: { value: number },
): THREE.Group {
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
  decorateFabric(bodyMat, p, time, prefersReducedMotion() ? 0 : 0.055);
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
  const artMesh = new THREE.Mesh(grid(NYA, NX + 1, artPoint, false), art);
  artMesh.userData.artSurface = true;
  g.add(artMesh);

  if (p.showGuides) {
    const loopPts: THREE.Vector3[] = [];
    for (let j = 0; j <= NX; j += 1) loopPts.push(artPoint(0, j));
    for (let r = 1; r <= NYA; r += 1) loopPts.push(artPoint(r, NX));
    for (let j = NX - 1; j >= 0; j -= 1) loopPts.push(artPoint(NYA, j));
    for (let r = NYA - 1; r >= 1; r -= 1) loopPts.push(artPoint(r, 0));
    loopPts.push(loopPts[0].clone());
    const guideGeo = new THREE.BufferGeometry().setFromPoints(loopPts);
    const guideMat = new THREE.LineBasicMaterial({
      color: accentColor(),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const guide = new THREE.Line(guideGeo, guideMat);
    guide.renderOrder = 3;
    g.add(guide);
  }
  return g;
}

/** Garis tepi area cetak untuk produk datar. */
function perimeterGuide(w: number, h: number, z: number): THREE.LineLoop {
  const x = w / 2;
  const y = h / 2;
  const pts = [
    new THREE.Vector3(-x, -y, z),
    new THREE.Vector3(x, -y, z),
    new THREE.Vector3(x, y, z),
    new THREE.Vector3(-x, y, z),
  ];
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({
      color: accentColor(),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  );
}

function buildSlab(
  w: number,
  h: number,
  depth: number,
  art: THREE.Material,
  showGuides: boolean,
  view: ShirtView,
): THREE.Group {
  const white = new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.8 });
  // Urutan sisi box: kanan, kiri, atas, bawah, depan, belakang.
  // Sisi belakang memakai tekstur sisi belakang; kamera diputar 180° untuk melihatnya.
  const front = view === 'depan' ? art : white;
  const back = view === 'belakang' ? art : white;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [white, white, white, white, front, back]);
  mesh.userData.artSurface = true;
  const g = new THREE.Group();
  g.add(mesh);
  if (showGuides) {
    const guide = perimeterGuide(w, h, view === 'belakang' ? -depth / 2 - 0.02 : depth / 2 + 0.02);
    guide.renderOrder = 3;
    g.add(guide);
  }
  return g;
}

function buildSticker(
  w: number,
  h: number,
  art: THREE.Material,
  showGuides: boolean,
  view: ShirtView,
): THREE.Group {
  const shape = roundedRect(w, h, Math.min(w, h) * 0.12);
  const base = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 12 }),
    new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.6 }),
  );
  const depth = 0.02;
  const faceGeo = new THREE.ShapeGeometry(shape, 12);
  normalizeUv(faceGeo, w, h);
  const face = new THREE.Mesh(faceGeo, art);
  face.position.z = view === 'belakang' ? -0.002 : depth + 0.002;
  face.rotation.y = view === 'belakang' ? Math.PI : 0;
  face.userData.artSurface = true;
  const g = new THREE.Group();
  g.add(base, face);
  if (showGuides) {
    const guide = perimeterGuide(w * 0.96, h * 0.96, view === 'belakang' ? 0.002 : depth + 0.004);
    guide.renderOrder = 3;
    g.add(guide);
  }
  return g;
}

/**
 * ID card CR80 (85,6 × 54 mm): kartu PVC/PET dengan lidah membulat,
 * ketebalan 0,76 mm, dan sisi depan/belakang. Desain menutup penuh kartu.
 */
function buildIdCard(p: Mockup3DProps, art: THREE.Material, showGuides: boolean): THREE.Group {
  const { widthCm: w, heightCm: h } = p;
  const radius = Math.min(w, h) * 0.059; // ±3,18 mm pada sisi pendek 54 mm.
  const depth = 0.12; // model sedikit dilebihkan agar ketebalan terlihat.
  const shape = roundedRect(w, h, radius);
  const baseGeo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: Math.min(w, h) * 0.006,
    bevelThickness: 0.012,
    bevelSegments: 3,
    curveSegments: 28,
  });
  baseGeo.translate(0, 0, -depth / 2);
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: '#f4f4f5',
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.castShadow = true;
  base.receiveShadow = true;

  const faceGeo = new THREE.ShapeGeometry(shape, 28);
  normalizeUv(faceGeo, w, h);
  const face = new THREE.Mesh(faceGeo, art);
  const back = p.view === 'belakang';
  const surfaceZ = depth / 2 + 0.018;
  face.position.z = back ? -surfaceZ : surfaceZ;
  face.rotation.y = back ? Math.PI : 0;
  face.userData.artSurface = true;
  face.receiveShadow = true;

  const g = new THREE.Group();
  g.add(base, face);

  // Lubang tali (slot) di tepi atas, terlihat pada sisi aktif.
  const slot = new THREE.Mesh(
    new THREE.TorusGeometry(Math.min(w, h) * 0.024, Math.min(w, h) * 0.0045, 10, 22),
    new THREE.MeshStandardMaterial({ color: '#a1a1aa', roughness: 0.45, metalness: 0.55 }),
  );
  slot.position.set(0, h * 0.5 - Math.min(w, h) * 0.13, back ? -surfaceZ - 0.01 : surfaceZ + 0.01);
  slot.scale.y = 1.5;
  slot.rotation.y = back ? Math.PI : 0;
  slot.castShadow = true;
  g.add(slot);

  if (showGuides) {
    const pts = shape.getPoints(28).map((p) => new THREE.Vector3(p.x, p.y, back ? -surfaceZ - 0.02 : surfaceZ + 0.02));
    const guide = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: accentColor(), transparent: true, opacity: 0.8, depthWrite: false }),
    );
    guide.renderOrder = 3;
    g.add(guide);
  }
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
  const sheet = new THREE.Group();
  if (p.view === 'belakang') sheet.rotation.y = Math.PI;
  const cloth = new THREE.Mesh(geo, art);
  cloth.position.y = yOffset;
  cloth.userData.artSurface = true;
  sheet.add(cloth);
  g.add(sheet);

  if (p.showGuides) {
    const inset = Math.min(1.2, Math.min(w, h) * 0.02);
    const loopPts: THREE.Vector3[] = [];
    const N = 28;
    const at = (x: number, y: number) =>
      new THREE.Vector3(x, y + yOffset, waveZ(x, y, w, h, amp) + 0.18);
    for (let i = 0; i <= N; i += 1) loopPts.push(at(-w / 2 + inset + ((w - inset * 2) * i) / N, h / 2 - inset));
    for (let i = 1; i <= N; i += 1) loopPts.push(at(w / 2 - inset, h / 2 - inset - ((h - inset * 2) * i) / N));
    for (let i = 1; i <= N; i += 1) loopPts.push(at(w / 2 - inset - ((w - inset * 2) * i) / N, -h / 2 + inset));
    for (let i = 1; i < N; i += 1) loopPts.push(at(-w / 2 + inset, -h / 2 + inset + ((h - inset * 2) * i) / N));
    loopPts.push(loopPts[0].clone());
    const guide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(loopPts),
      new THREE.LineBasicMaterial({
        color: accentColor(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    guide.renderOrder = 3;
    sheet.add(guide);
  }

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

interface BuiltContent {
  group: THREE.Group;
  artMaterial: THREE.MeshStandardMaterial;
  artUniforms: PrintUniforms;
}

function buildContent(p: Mockup3DProps, tex: THREE.Texture, time: { value: number }): BuiltContent {
  const { material: art, uniforms } = createArtMaterial(p, tex, time);
  let content: THREE.Group;
  switch (p.kind) {
    case 'shirt':
      content = buildShirt(p, art, time);
      break;
    case 'banner':
      content = buildCloth(p, art, p.eyelets, 0, Math.min(p.widthCm, p.heightCm) * 0.006);
      break;
    case 'xbanner':
      content = buildXBanner(p, art);
      break;
    case 'poster':
      content = buildSlab(p.widthCm, p.heightCm, 0.05, art, p.showGuides, p.view);
      break;
    case 'card':
      content = buildSlab(p.widthCm, p.heightCm, 0.08, art, p.showGuides, p.view);
      break;
    case 'sticker':
      content = buildSticker(p.widthCm, p.heightCm, art, p.showGuides, p.view);
      break;
    case 'idcard':
      content = buildIdCard(p, art, p.showGuides);
      break;
    default:
      content = new THREE.Group();
  }
  // Kaos tidak memberi bayangan ke lantai: bayangan tajam di sisi badan terlihat seperti artefak.
  content.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = p.kind !== 'shirt';
  });
  return { group: content, artMaterial: art, artUniforms: uniforms };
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
export const Mockup3D = forwardRef<Mockup3DHandle, Mockup3DProps>(function Mockup3D(props, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<Rig | null>(null);
  const timeRef = useRef({ value: 0 });
  // Nilai terbaru untuk animasi yang tidak boleh dibangun ulang saat berubah.
  const latest = useRef(props);
  latest.current = props;

  const { kind, widthCm, heightCm, shirtSize, shirtColor, oversized, artOn, view, eyelets, artUrl, anim, gsapEase, speed, playKey, idle, artPlacement, artRatio, finish, showGuides } = props;

  // Pengaturan adegan sekali saat mount.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = prefersReducedMotion();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.touchAction = 'none';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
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
      artUniforms: null,
      artMaterial: null,
    };
    rigRef.current = rig;

    // Seret desain langsung di permukaan 3D: raycast hanya ke mesh cetak,
    // sehingga putaran kamera tetap leluasa saat menyeret bagian kosong.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let drag: { id: number; x: number; y: number; base: ArtPlacement } | null = null;
    const pointerHitsArt = (event: PointerEvent): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      ndc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      return raycaster
        .intersectObjects(scene.children, true)
        .some((hit) => hit.object.userData.artSurface === true);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!latest.current.onArtPlacementChange || !pointerHitsArt(event)) return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        base: normalizeArtPlacement(latest.current.artPlacement),
      };
      controls.enabled = false;
      renderer.domElement.setPointerCapture(event.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
      event.stopPropagation();
      event.preventDefault();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) {
        if (!drag && latest.current.onArtPlacementChange) {
          renderer.domElement.style.cursor = pointerHitsArt(event) ? 'grab' : '';
        }
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const factor = 110;
      const next = nudgeArtPlacement(
        drag.base,
        ((event.clientX - drag.x) / rect.width) * factor,
        ((event.clientY - drag.y) / rect.height) * factor,
      );
      latest.current.onArtPlacementChange?.(next);
      event.preventDefault();
    };
    const endPointerDrag = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      drag = null;
      controls.enabled = true;
      renderer.domElement.style.cursor = pointerHitsArt(event) ? 'grab' : '';
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', endPointerDrag);
    renderer.domElement.addEventListener('pointercancel', endPointerDrag);
    renderer.domElement.addEventListener('lostpointercapture', endPointerDrag);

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
      const t = performance.now() / 1000;
      if (!reduced) timeRef.current.value = t;
      const drift = rig.idle && !reduced ? Math.sin(t * 0.58) : 0;
      pivot.rotation.y = rig.spin.y + drift * 0.2;
      pivot.rotation.x = drift * 0.035;
      controls.update();
      renderer.render(scene, camera);
    };
    rig.raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rig.raf);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, true);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', endPointerDrag);
      renderer.domElement.removeEventListener('pointercancel', endPointerDrag);
      renderer.domElement.removeEventListener('lostpointercapture', endPointerDrag);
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

    const built = buildContent(latest.current, tex, timeRef.current);
    if (prefersReducedMotion()) built.artUniforms.uWaveAmp.value = 0;
    const content = built.group;
    r.pivot.add(content);
    r.content = content;
    r.artMaterial = built.artMaterial;
    r.artUniforms = built.artUniforms;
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
      r.artMaterial = null;
      r.artUniforms = null;
    };
  }, [kind, widthCm, heightCm, shirtSize, shirtColor, oversized, artOn, view, eyelets, artUrl, showGuides]);

  // Penempatan diperbarui langsung di uniform shader, tanpa membangun ulang scene.
  useEffect(() => {
    const uniforms = rigRef.current?.artUniforms;
    if (!uniforms) return;
    const placement = normalizeArtPlacement(artPlacement);
    const aspect = Math.max(0.05, widthCm / Math.max(0.05, heightCm));
    uniforms.uPrintOffset.value.set((placement.xPct / 100) * aspect, -placement.yPct / 100);
    uniforms.uPrintScale.value = placement.scale;
    uniforms.uPrintRotation.value = (placement.rotation * Math.PI) / 180;
    uniforms.uPrintAspect.value = aspect;
    uniforms.uPrintImageAspect.value = Math.max(0.05, artRatio || 1);
    uniforms.uPrintContain.value = placement.fit === 'contain' ? 1 : 0;
  }, [artPlacement, widthCm, heightCm, artRatio]);

  // Finishing mengubah karakter pantulan tanpa memuat ulang tekstur/scene.
  useEffect(() => {
    const material = rigRef.current?.artMaterial;
    if (!material) return;
    const look = MOCKUP_FINISH_LOOK[finish];
    material.roughness = look.roughness;
    material.metalness = look.metalness;
    material.envMapIntensity = look.envMapIntensity;
    material.needsUpdate = true;
  }, [finish]);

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

  useImperativeHandle(
    ref,
    () => ({
      capture: () => {
        const r = rigRef.current;
        if (!r) return null;
        r.renderer.render(r.scene, r.camera);
        return r.renderer.domElement.toDataURL('image/png');
      },
      resetCamera: () => {
        if (rigRef.current) fitCamera(rigRef.current);
      },
    }),
    [],
  );

  return <div ref={hostRef} className="absolute inset-0" />;
});
