import * as THREE from 'three';
import { sfx } from '../audio';
import { AS } from '../data/rawAssets';
import { buildBean, buildKart, type BeanRig } from '../meshes';
import { clamp, computeBombBlastImpact, computeKartPosition, KARTS, SKINS, TRAIL_COLORS, wrapAngle } from '../rules';
import {
  computeAiAvoidanceSteer,
  computeAiTargetSpeed,
  computeTrackElevation,
  computeTrackSlopePitch,
  type TrackHazardAhead,
} from '../trackMath';
import {
  addClouds,
  createAsphaltTexture,
  createCheckerTexture,
  createSkyDome,
  loadTileTexture,
  makeCanvasTexture,
} from '../textures';
import { type ModeBuilderContext, type ModeController } from './types';

export interface TrackTheme {
  A: number;
  B: number;
  e: number;
  k: number;
  top: number;
  hor: number;
  g1: string;
  g2: string;
  o1: string;
  o2: string;
  sun: number;
  tree: number;
  isl: number;
  night?: number;
}

export const TRACKS: TrackTheme[] = [
  { A: 70, B: 42, e: 0, k: 3, top: 0x1588ff, hor: 0x7be4ff, g1: '#4ade80', g2: '#22c55e', o1: '#026aa7', o2: '#00aeef', sun: 0xfff59d, tree: 0x2e9e4a, isl: 0x3ddc84 },
  { A: 80, B: 58, e: 0.2, k: 3, top: 0xff8a3d, hor: 0xffd9a0, g1: '#e0b060', g2: '#d4a050', o1: '#b5651d', o2: '#e08a3a', sun: 0xffe0a0, tree: 0x7a8f2a, isl: 0xe0b060 },
  { A: 88, B: 46, e: 0.26, k: 2, top: 0x5aa8ff, hor: 0xe6f6ff, g1: '#f4fbff', g2: '#dbeefa', o1: '#4aa3d8', o2: '#9fd8f5', sun: 0xffffff, tree: 0x1b7a5a, isl: 0xf4fbff },
  { A: 72, B: 62, e: 0.13, k: 5, top: 0x0f072b, hor: 0x4c1d95, g1: '#22c55e', g2: '#15803d', o1: '#150842', o2: '#6d28d9', sun: 0xe2e8f0, tree: 0x15803d, isl: 0x22c55e, night: 1 },
];

interface KartRacer {
  g: THREE.Group;
  fl: THREE.Mesh[];
  bn: THREE.Group;
  wh: THREE.Mesh[];
  nm: string;
  col: string;
  ai: boolean;
  x: number;
  z: number;
  y: number;
  vy: number;
  v: number;
  h: number;
  pitch: number;
  prog: number;
  la: number;
  bs: number;
  n: number;
  dr: number;
  fall: number;
  hc: number;
  sp: number;
  base: number;
  lane: number;
  targetLane: number;
  rl: number;
  sh: number;
  nt: boolean;
  skinIdx: number;
  ktIdx: number;
  speedMul: number;
  nitroMul: number;
  handlingMul: number;
  bombs: number;
  spin: number;
  sparkCd: number;
  rampCd: number;
}

let lastTrackIdx = -1;
let cachedCurbTex: THREE.CanvasTexture | null = null;
const cachedGrassTex: Record<number, THREE.CanvasTexture> = {};
const cachedOceanTex: Record<number, THREE.CanvasTexture> = {};
let cachedBillboardTexs: THREE.CanvasTexture[] | null = null;

function getBillboardTextures(): THREE.CanvasTexture[] {
  if (!cachedBillboardTexs) {
    cachedBillboardTexs = [0, 1, 2, 3, 4].map((i) => {
      const t = makeCanvasTexture(
        128,
        (q) => {
          q.fillStyle = ['#e53935', '#1e88e5', '#fdd835', '#8e24aa', '#43a047'][i];
          q.fillRect(0, 0, 128, 128);
          q.fillStyle = '#fff';
          q.font = '900 22px Changa,Cairo,sans-serif';
          q.textAlign = 'center';
          q.fillText(['BEAN KART', 'TURBO', 'NITRO', 'SPEED', 'CUP'][i], 64, 72);
        },
        [1, 1]
      );
      t.userData.shared = true;
      return t;
    });
  }
  return cachedBillboardTexs;
}

export function getNextTrackIndex(): number {
  if (lastTrackIdx === -1) {
    lastTrackIdx = 3;
    return 3;
  }
  let ti: number;
  do {
    ti = (Math.random() * TRACKS.length) | 0;
  } while (ti === lastTrackIdx);
  lastTrackIdx = ti;
  return ti;
}

export function buildKartRaceMode(
  ctx: ModeBuilderContext,
  trackIndex: number
): ModeController {
  const { scene, camera, particles, input, callbacks, minimapCanvas, mkMesh } = ctx;
  const TK = TRACKS[trackIndex] ?? TRACKS[0];

  scene.background = new THREE.Color(TK.hor);
  scene.fog = TK.night ? new THREE.FogExp2(0x2e1065, 0.0068) : new THREE.Fog(TK.hor, 165, 395);
  createSkyDome(scene, TK.top, TK.hor);

  if (TK.night) {
    let dirIdx = 0;
    scene.children.forEach((o) => {
      if ((o as THREE.HemisphereLight).isHemisphereLight) (o as THREE.HemisphereLight).intensity = 0.44;
      if ((o as THREE.DirectionalLight).isDirectionalLight) {
        (o as THREE.DirectionalLight).intensity = dirIdx === 0 ? 0.58 : 0.28;
        dirIdx++;
      }
    });
    const sp = new Float32Array(780);
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * 6.28;
      const e = 0.14 + Math.random() * 1.25;
      sp[i * 3] = Math.cos(a) * Math.cos(e) * 290;
      sp[i * 3 + 1] = Math.sin(e) * 290;
      sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 290;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const st = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xf8fafc, size: 2.4, fog: false }));
    st.frustumCulled = false;
    scene.add(st);
  }

  const A = TK.A;
  const B = TK.B;
  const HW = 7.5;
  const N = 240;
  const TP = Math.PI * 2;

  const _cOut = new THREE.Vector3();
  const _cA = new THREE.Vector3();
  const _cB = new THREE.Vector3();
  const _tnOut = new THREE.Vector3();
  const _nmOut = new THREE.Vector3();

  const trackY = (t: number): number => computeTrackElevation(t, trackIndex);
  const cAt = (t: number, out = new THREE.Vector3()): THREE.Vector3 => {
    const r = 1 + TK.e * Math.cos(TK.k * t);
    return out.set(A * r * Math.cos(t), trackY(t), B * r * Math.sin(t));
  };
  const tnAt = (t: number, out = new THREE.Vector3()): THREE.Vector3 => {
    cAt(t + 0.002, _cA);
    cAt(t - 0.002, _cB);
    return out.copy(_cA).sub(_cB).normalize();
  };
  const nmAt = (t: number, out = new THREE.Vector3()): THREE.Vector3 => {
    const d = tnAt(t, _tnOut);
    return out.set(d.z, 0, -d.x).normalize();
  };
  const hdAt = (t: number): number => {
    const d = tnAt(t, _tnOut);
    return Math.atan2(d.x, d.z);
  };

  const clds = addClouds(scene, 36, 12, 135);
  mkMesh(new THREE.SphereGeometry(7, 16, 12), new THREE.MeshBasicMaterial({ color: TK.sun }), -120, 58, -160).castShadow = false;

  // Road mesh (cleanly elevated above grass apron with polygonOffset to prevent any Z-fighting)
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * TP;
    const p = cAt(t, _cOut);
    const n = nmAt(t, _nmOut);
    [-1, 1].forEach((s) => {
      pos.push(p.x + n.x * HW * s, p.y + 0.08, p.z + n.z * HW * s);
      uv.push(s > 0 ? 1 : 0, i * 0.25);
    });
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const rd = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({
      map: createAsphaltTexture(),
      roughness: TK.night ? 0.72 : 0.78,
      metalness: 0.02,
      envMapIntensity: TK.night ? 0.12 : 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  rd.receiveShadow = true;
  scene.add(rd);

  // Instanced Trackside Posts (120 posts -> 2 draw calls)
  {
    const postGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.85, 8);
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff3d00, roughness: 0.42 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
    const orangePosts = new THREE.InstancedMesh(postGeo, orangeMat, 60);
    const whitePosts = new THREE.InstancedMesh(postGeo, whiteMat, 60);
    orangePosts.receiveShadow = true;
    whitePosts.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let oi = 0;
    let wi = 0;
    for (let i = 0; i < 60; i++) {
      const t = (i / 60) * TP;
      const p = cAt(t, _cOut);
      const n = nmAt(t, _nmOut);
      [-1, 1].forEach((s) => {
        dummy.position.set(p.x + n.x * (HW + 0.5) * s, p.y + 0.52, p.z + n.z * (HW + 0.5) * s);
        dummy.updateMatrix();
        if ((i + (s > 0 ? 1 : 0)) % 2) {
          orangePosts.setMatrixAt(oi++, dummy.matrix);
        } else {
          whitePosts.setMatrixAt(wi++, dummy.matrix);
        }
      });
    }
    orangePosts.instanceMatrix.needsUpdate = true;
    whitePosts.instanceMatrix.needsUpdate = true;
    scene.add(orangePosts, whitePosts);
  }

  const p0 = cAt(0, new THREE.Vector3());
  mkMesh(new THREE.BoxGeometry(HW * 2, 0.06, 3), new THREE.MeshStandardMaterial({ map: createCheckerTexture([6, 1]) }), p0.x, p0.y + 0.12, p0.z).castShadow = false;

  const addRibbon = (
    o1: number,
    o2: number,
    y1: number,
    y2: number,
    mp: THREE.Texture,
    polyFactor = 0,
    roughness = 0.82
  ) => {
    const ps: number[] = [];
    const us: number[] = [];
    const ix: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * TP;
      const p = cAt(t, _cOut);
      const n = nmAt(t, _nmOut);
      const offsets = [o1, o2];
      const ys = [y1, y2];
      for (let j = 0; j < 2; j++) {
        ps.push(p.x + n.x * offsets[j], p.y + ys[j], p.z + n.z * offsets[j]);
        us.push(j, i * 0.5);
      }
    }
    for (let i = 0; i < N; i++) {
      const a = i * 2;
      ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3));
    g2.setAttribute('uv', new THREE.Float32BufferAttribute(us, 2));
    g2.setIndex(ix);
    g2.computeVertexNormals();
    const m = new THREE.Mesh(
      g2,
      new THREE.MeshStandardMaterial({
        map: mp,
        side: THREE.FrontSide,
        roughness,
        polygonOffset: polyFactor !== 0,
        polygonOffsetFactor: polyFactor,
        polygonOffsetUnits: polyFactor,
      })
    );
    m.receiveShadow = true;
    scene.add(m);
  };

  if (!cachedCurbTex) {
    cachedCurbTex = makeCanvasTexture(
      32,
      (x, w) => {
        x.fillStyle = '#fff';
        x.fillRect(0, 0, w, w);
        x.fillStyle = '#e53935';
        x.fillRect(0, 0, w, w / 2);
      },
      [1, 1]
    );
    cachedCurbTex.userData.shared = true;
  }
  const cb = cachedCurbTex;

  if (!cachedGrassTex[trackIndex]) {
    const t = makeCanvasTexture(
      256,
      (x, w) => {
        for (let i = 0; i < 6; i++) {
          x.fillStyle = i % 2 === 0 ? TK.g1 : TK.g2;
          x.fillRect(0, (i * w) / 6, w, w / 6 + 1);
        }
      },
      [1, 1]
    );
    t.userData.shared = true;
    cachedGrassTex[trackIndex] = t;
  }
  const gr = cachedGrassTex[trackIndex];

  if (!cachedOceanTex[trackIndex]) {
    const t = makeCanvasTexture(
      256,
      (x, w) => {
        const g = x.createLinearGradient(0, 0, 0, w);
        g.addColorStop(0, TK.o1);
        g.addColorStop(1, TK.o2);
        x.fillStyle = g;
        x.fillRect(0, 0, w, w);
        x.strokeStyle = 'rgba(200,255,255,.45)';
        x.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          x.beginPath();
          const y0 = i * 22;
          x.moveTo(0, y0);
          for (let q = 0; q <= w; q += 24) x.lineTo(q, y0 + Math.sin(q * 0.08 + i) * 5);
          x.stroke();
        }
      },
      [10, 10]
    );
    t.userData.shared = true;
    cachedOceanTex[trackIndex] = t;
  }
  const oc0 = cachedOceanTex[trackIndex];

  const oc =
    trackIndex === 0
      ? loadTileTexture(AS.TILES.water, 30, 30)
      : trackIndex === 2
      ? loadTileTexture(AS.TILES.water2, 30, 30)
      : oc0;
  const oce = mkMesh(
    new THREE.PlaneGeometry(800, 800),
    new THREE.MeshStandardMaterial({
      map: oc,
      emissive: TK.night ? 0x2a1070 : 0x0088cc,
      emissiveMap: oc,
      emissiveIntensity: 0.48,
      roughness: 0.22,
    }),
    0,
    -1.9,
    0
  );
  oce.rotation.x = -Math.PI / 2;
  oce.castShadow = false;
  oce.receiveShadow = false;

  // Palm Islands (non-shadow-casting scenery)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.8 + 0.3;
    const r = 125 + i * 9;
    const q = mkMesh(
      new THREE.CylinderGeometry(7 + (i % 3) * 2, 4, 3, 12),
      TK.isl,
      Math.cos(a) * r,
      -14 - (i % 3) * 4,
      Math.sin(a) * r * 0.75
    );
    q.castShadow = false;
    const cone = mkMesh(new THREE.ConeGeometry(5, 6, 10), 0x8d5a3b, q.position.x, q.position.y - 4, q.position.z);
    cone.rotation.x = Math.PI;
    cone.castShadow = false;
    mkMesh(new THREE.CylinderGeometry(0.25, 0.35, 4, 6), 0x6d4c41, q.position.x, q.position.y + 3, q.position.z).castShadow = false;
    mkMesh(new THREE.ConeGeometry(2.5, 2, 8), TK.tree, q.position.x, q.position.y + 5.2, q.position.z).castShadow = false;
  }

  const pts: THREE.Vector3[] = [];
  let mxx = 1;
  let mzz = 1;
  for (let i = 0; i <= 80; i++) {
    const p = cAt((i / 80) * TP, new THREE.Vector3());
    pts.push(p);
    mxx = Math.max(mxx, Math.abs(p.x));
    mzz = Math.max(mzz, Math.abs(p.z));
  }
  const ms = Math.min(46 / mxx, 34 / mzz);
  const mmx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
  const mmc = ['#ff3d00', '#00e5ff', '#ffeb3b', '#e040fb'];

  // Raised beveled 3D curbs (outer lip raised) + sloped Z-fighting-free outer grass apron
  addRibbon(HW, HW + 1.35, 0.1, 0.24, cb, -1, 0.45);
  addRibbon(-HW - 1.35, -HW, 0.24, 0.1, cb, -1, 0.45);
  const gt =
    trackIndex === 0
      ? loadTileTexture(AS.TILES.grass, 3, 0.5)
      : trackIndex === 1
      ? loadTileTexture(AS.TILES.sand, 3, 0.5)
      : gr;
  addRibbon(HW + 1.3, HW + 9.2, -0.14, -0.28, gt, 2, 0.88);
  addRibbon(-HW - 9.2, -HW - 1.3, -0.28, -0.14, gt, 2, 0.88);

  const startLights = [0, 1, 2].map((i) =>
    mkMesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0x331111 }), p0.x - 2 + i * 2, p0.y + 9.2, p0.z)
  );
  // High Clearance Tropical Starlit-Cup Start Archway (clear above chase camera!)
  const woodArchMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.85 });
  [-1, 1].forEach((q) =>
    mkMesh(new THREE.CylinderGeometry(0.55, 0.72, 11.4, 8), woodArchMat, p0.x + q * (HW + 2.0), p0.y + 5.7, p0.z)
  );
  mkMesh(new THREE.BoxGeometry(HW * 2 + 5.6, 0.85, 0.9), woodArchMat, p0.x, p0.y + 10.6, p0.z);
  const bannerTex = makeCanvasTexture(
    512,
    (bx) => {
      const grad = bx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, '#ff9800');
      grad.addColorStop(1, '#e65100');
      bx.fillStyle = grad;
      bx.fillRect(0, 0, 512, 512);
      bx.strokeStyle = '#fff59d';
      bx.lineWidth = 18;
      bx.strokeRect(12, 12, 488, 488);
      bx.fillStyle = '#0d1b3e';
      bx.font = '900 94px Changa,Cairo,sans-serif';
      bx.textAlign = 'center';
      bx.fillText('STAR ARENA', 256, 235);
      bx.fillStyle = '#ffffff';
      bx.font = '900 72px Changa,Cairo,sans-serif';
      bx.fillText('★ CUP ★', 256, 360);
    },
    [1, 1]
  );
  mkMesh(
    new THREE.BoxGeometry(10.5, 3.2, 0.65),
    new THREE.MeshBasicMaterial({ map: bannerTex }),
    p0.x,
    p0.y + 8.7,
    p0.z + 0.15
  ).castShadow = false;

  // Sky-Bridge Support Pillars + Safety Guardrails along elevated section t ∈ [0.42, 1.52]
  {
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.25, roughness: 0.4 });
    for (let t = 0.48; t <= 1.48; t += 0.18) {
      const bp = cAt(t, _cOut);
      const bn = nmAt(t, _nmOut);
      const hDown = Math.max(1.5, bp.y + 2.4);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, hDown, 10), pillarMat);
      col.position.set(bp.x, bp.y - hDown * 0.5 - 0.1, bp.z);
      scene.add(col);
      [-1, 1].forEach((side) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, 5.4), railMat);
        rail.position.set(bp.x + bn.x * (HW + 0.35) * side, bp.y + 0.55, bp.z + bn.z * (HW + 0.35) * side);
        rail.rotation.y = hdAt(t);
        scene.add(rail);
      });
    }
  }

  // Enclosed Neon Speed Tunnel across t ∈ [2.38, 3.32]
  {
    const tunnelShellMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.45,
      side: THREE.DoubleSide,
    });
    const tunnelNeonMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    for (let t = 2.4; t <= 3.3; t += 0.085) {
      const tpPos = cAt(t, _cOut);
      const archGroup = new THREE.Group();
      archGroup.position.set(tpPos.x, tpPos.y - 0.1, tpPos.z);
      archGroup.rotation.y = hdAt(t);
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(HW + 1.1, HW + 1.1, 4.6, 16, 1, true, 0, Math.PI),
        tunnelShellMat
      );
      shell.rotation.z = Math.PI / 2;
      shell.rotation.y = Math.PI / 2;
      archGroup.add(shell);
      const rib = new THREE.Mesh(new THREE.TorusGeometry(HW + 0.65, 0.22, 8, 22, Math.PI), tunnelNeonMat);
      archGroup.add(rib);
      scene.add(archGroup);
    }
  }

  // Instanced Scenery Trees placed well clear outside track curbs (HW + 10.5)
  {
    const tg = new THREE.ConeGeometry(1.75, 4.3, 7);
    const tk = new THREE.CylinderGeometry(0.3, 0.35, 1.6, 6);
    const tm = new THREE.MeshStandardMaterial({ color: TK.tree });
    const tb = new THREE.MeshStandardMaterial({ color: 0x6d4c41 });
    const trunks = new THREE.InstancedMesh(tk, tb, 40);
    const crowns = new THREE.InstancedMesh(tg, tm, 40);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 40; i++) {
      const t = (i / 40) * TP + 0.05;
      const p = cAt(t, _cOut);
      const n = nmAt(t, _nmOut);
      const o = (i % 2 ? 1 : -1) * (HW + 10.5);
      const tx = p.x + n.x * o;
      const tz = p.z + n.z * o;
      dummy.position.set(tx, p.y + 0.6, tz);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tx, p.y + 3.35, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    scene.add(trunks, crowns);
  }

  // Trackside Orange Chevron Barriers around turns + Tall Stadium Floodlight Masts
  {
    const chevTex = makeCanvasTexture(
      128,
      (cx) => {
        cx.fillStyle = '#ff6d00';
        cx.fillRect(0, 0, 128, 128);
        cx.fillStyle = '#1e293b';
        cx.fillRect(0, 0, 128, 14);
        cx.fillRect(0, 114, 128, 14);
        cx.strokeStyle = '#ffeb3b';
        cx.lineWidth = 14;
        cx.lineCap = 'round';
        cx.beginPath();
        cx.moveTo(22, 28);
        cx.lineTo(54, 64);
        cx.lineTo(22, 100);
        cx.moveTo(54, 28);
        cx.lineTo(86, 64);
        cx.lineTo(54, 100);
        cx.moveTo(86, 28);
        cx.lineTo(118, 64);
        cx.lineTo(86, 100);
        cx.stroke();
      },
      [1, 1]
    );
    const chevMat = new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide });
    [0.55, 1.45, 2.55, 3.85, 4.95, 5.65].forEach((t) => {
      const p = cAt(t, _cOut);
      const n = nmAt(t, _nmOut);
      const sign = mkMesh(new THREE.BoxGeometry(3.8, 1.45, 0.35), chevMat, p.x + n.x * (HW + 2.3), p.y + 0.95, p.z + n.z * (HW + 2.3));
      sign.rotation.y = hdAt(t);
      sign.castShadow = false;
    });

    // 6 Tall Stadium Floodlight Towers around the track
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.3 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * TP + 0.3;
      const p = cAt(t, _cOut);
      const n = nmAt(t, _nmOut);
      const side = i % 2 === 0 ? 1 : -1;
      const mx = p.x + n.x * (HW + 11.5) * side;
      const mz = p.z + n.z * (HW + 11.5) * side;
      const mast = new THREE.Group();
      mast.position.set(mx, p.y, mz);
      mast.rotation.y = Math.atan2(-n.x * side, -n.z * side);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 14, 8), mastMat);
      pole.position.y = 7;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.55), mastMat);
      bar.position.set(0, 14.2, 0);
      const lamps = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 0.62), headMat);
      lamps.position.set(0, 14.2, 0.12);
      mast.add(pole, bar, lamps);
      scene.add(mast);
    }
  }
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * TP + 0.2;
    const p = cAt(t, _cOut);
    const n = nmAt(t, _nmOut);
    const o = (i % 2 ? 1 : -1) * (HW + 13);
    const x0 = p.x + n.x * o;
    const z0 = p.z + n.z * o;
    const gp2 = new THREE.Group();
    gp2.position.set(x0, p.y, z0);
    gp2.rotation.y = Math.atan2(-n.x * Math.sign(o), -n.z * Math.sign(o));
    [0, 1, 2].forEach((r) => {
      const st = new THREE.Mesh(
        new THREE.BoxGeometry(11, 0.9, 2),
        new THREE.MeshStandardMaterial({ color: 0x546e7a })
      );
      st.position.set(0, 0.45 + r * 0.9, -r * 1.6);
      gp2.add(st);
      for (let q = 0; q < 9; q++) {
        const cr = new THREE.Mesh(
          new THREE.SphereGeometry(0.3, 6, 5),
          new THREE.MeshStandardMaterial({
            color: [0xff5252, 0x40c4ff, 0xffd740, 0x69f0ae, 0xe040fb][(q + r + i) % 5],
          })
        );
        cr.position.set(-4.4 + q * 1.1, 1.2 + r * 0.9, -r * 1.6);
        gp2.add(cr);
      }
    });
    scene.add(gp2);
  }
  for (let i = 0; i < 20; i++) {
    const t = (i / 20) * TP + 0.07;
    const p = cAt(t, _cOut);
    const n = nmAt(t, _nmOut);
    const o = (i % 2 ? 1 : -1) * (HW + 3.2);
    mkMesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), 0xeceff1, p.x + n.x * o, p.y + 1.8, p.z + n.z * o).castShadow = false;
    const fm = mkMesh(
      new THREE.PlaneGeometry(1.5, 0.9),
      new THREE.MeshBasicMaterial({
        color: [0xff1744, 0x00e5ff, 0xffd600, 0x76ff03][i % 4],
        side: THREE.DoubleSide,
      }),
      p.x + n.x * o + 0.75,
      p.y + 3.2,
      p.z + n.z * o
    );
    fm.castShadow = false;
  }
  for (let i = 0; i < 26; i++) {
    const t = Math.random() * TP;
    const p = cAt(t, _cOut);
    const n = nmAt(t, _nmOut);
    const o = (Math.random() < 0.5 ? 1 : -1) * (HW + 7 + Math.random() * 10);
    mkMesh(
      new THREE.DodecahedronGeometry(0.8 + Math.random() * 1.4, 0),
      TK.night ? 0x4a4a6a : 0x8d8d93,
      p.x + n.x * o,
      p.y + 0.4,
      p.z + n.z * o
    ).castShadow = false;
  }
  const billboardTexs = getBillboardTextures();
  [0.4, 1.9, 3.3, 4.2, 5.6].forEach((t, i) => {
    const p = cAt(t, _cOut);
    const n = nmAt(t, _nmOut);
    const o = HW + 8;
    const x0 = p.x + n.x * o;
    const z0 = p.z + n.z * o;
    mkMesh(new THREE.BoxGeometry(0.3, 5, 0.3), 0x90a4ae, x0, p.y + 2.5, z0).castShadow = false;
    const bd = mkMesh(
      new THREE.BoxGeometry(6, 2.5, 0.3),
      new THREE.MeshBasicMaterial({ map: billboardTexs[i] }),
      x0,
      p.y + 5.5,
      z0
    );
    bd.castShadow = false;
    bd.rotation.y = Math.atan2(-n.x, -n.z);
  });

  // Boost gates & pads (bright neon glow on night track!)
  [1, 2.2, 3.6, 5].forEach((t) => {
    const p = cAt(t, _cOut);
    const a = new THREE.Mesh(
      new THREE.TorusGeometry(HW + 1.4, 0.3, 10, 28, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0x00e676,
        emissive: 0x00e676,
        emissiveIntensity: TK.night ? 0.85 : 0.45,
        roughness: 0.22,
      })
    );
    a.position.set(p.x, p.y, p.z);
    a.rotation.y = hdAt(t);
    a.castShadow = false;
    scene.add(a);
  });
  const boostPads = [1, 2.2, 3.6, 5].map((t) => {
    const p = cAt(t, new THREE.Vector3());
    const pad = mkMesh(
      new THREE.BoxGeometry(5.2, 0.08, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x00e676, emissive: 0x00e676, emissiveIntensity: 0.85 }),
      p.x,
      p.y + 0.11,
      p.z
    );
    pad.rotation.order = 'YXZ';
    pad.rotation.y = hdAt(t);
    const pAhead = cAt(t + 0.04, _cA);
    const pBehind = cAt(t - 0.04, _cB);
    pad.rotation.x = -computeTrackSlopePitch(pAhead.y - pBehind.y, pAhead.distanceTo(pBehind));
    return p;
  });

  // Glowing Launch Jump Ramps (airborne physics!)
  const jumpRamps = [1.82, 4.32].map((t) => {
    const p = cAt(t, new THREE.Vector3());
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.55, 5.2),
      new THREE.MeshStandardMaterial({
        color: 0xffab00,
        emissive: 0xff6d00,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );
    ramp.position.set(p.x, p.y + 0.42, p.z);
    ramp.rotation.order = 'YXZ';
    ramp.rotation.y = hdAt(t);
    ramp.rotation.x = -0.26;
    scene.add(ramp);
    return { t, p };
  });

  const rcoins = [0.6, 1.3, 2.5, 3.1, 4.0, 5.2].map((t, idx) => {
    const p = cAt(t, _cOut);
    const cg = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.1, 10, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0xffd54f,
        metalness: 0.9,
        roughness: 0.15,
        clearcoat: 1,
        emissive: 0xff8f00,
        emissiveIntensity: 0.45,
      })
    );
    const innerDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.12, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0xffc107,
        metalness: 0.75,
        roughness: 0.2,
        clearcoat: 0.9,
        emissive: 0xff6f00,
        emissiveIntensity: 0.35,
      })
    );
    innerDisk.rotation.x = Math.PI / 2;
    const coreBolt = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0x40e0ff })
    );
    cg.add(outerRing, innerDisk, coreBolt);
    cg.position.set(p.x, p.y + 1.15, p.z);
    scene.add(cg);
    return { m: cg, baseY: p.y + 1.15, phase: idx * 0.9, on: true };
  });

  const hammers = [1.6, 3.05, 4.65].map((t) => {
    const p = cAt(t, new THREE.Vector3());
    mkMesh(new THREE.CylinderGeometry(0.4, 0.4, 3, 8), 0x777777, p.x, p.y + 1.5, p.z);
    const m = mkMesh(new THREE.BoxGeometry(9.2, 0.6, 0.6), 0xff1744, p.x, p.y + 2.5, p.z);
    return { t, p, m, a: Math.random() * 6 };
  });

  // Dynamic Laser Sweeper Gates
  const laserGates = [1.25, 3.95].map((t, idx) => {
    const p = cAt(t, new THREE.Vector3());
    const n = nmAt(t, new THREE.Vector3());
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.75, 0.45),
      new THREE.MeshBasicMaterial({ color: 0xff1744 })
    );
    beam.position.set(p.x, p.y + 0.95, p.z);
    beam.rotation.y = hdAt(t);
    scene.add(beam);
    return { t, p, n, m: beam, lane: 0, phase: idx * 1.7 };
  });

  // Rolling Hazard Boulders
  const boulders = [2.65, 5.45].map((t, idx) => {
    const p = cAt(t, new THREE.Vector3());
    const n = nmAt(t, new THREE.Vector3());
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.25, 0),
      new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 })
    );
    rock.position.set(p.x, p.y + 1.25, p.z);
    scene.add(rock);
    return { t, p, n, m: rock, lane: 0, phase: idx * 2.1 };
  });

  // Staggered Concrete Chicane Walls
  const chicanes = [
    { t: 0.68, lane: -3.2 },
    { t: 0.76, lane: 3.2 },
    { t: 4.92, lane: 3.1 },
    { t: 5.02, lane: -3.1 },
  ].map((c) => {
    const p = cAt(c.t, new THREE.Vector3());
    const n = nmAt(c.t, new THREE.Vector3());
    const wx = p.x + n.x * c.lane;
    const wz = p.z + n.z * c.lane;
    const wall = mkMesh(
      new THREE.BoxGeometry(4.2, 1.45, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }),
      wx,
      p.y + 0.75,
      wz
    );
    wall.rotation.y = hdAt(c.t);
    return { t: c.t, lane: c.lane, x: wx, z: wz };
  });

  // Glowing Gift-Box Powerups with Gold Ribbon + Orbiting Energy Torus
  const itemBoxes = [0.9, 1.7, 2.9, 3.8, 4.6, 5.5].map((t) => {
    const p = cAt(t, _cOut);
    const n = nmAt(t, _nmOut);
    const o = (Math.random() * 2 - 1) * (HW - 2.5);
    const bg = new THREE.Group();
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 1.12, 1.12),
      new THREE.MeshPhysicalMaterial({
        color: 0x7c4dff,
        emissive: 0x5e35b1,
        emissiveIntensity: 0.75,
        clearcoat: 0.9,
        roughness: 0.2,
      })
    );
    const ribMat = new THREE.MeshBasicMaterial({ color: 0xffd740 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 1.18), ribMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.18, 1.18), ribMat);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x40e0ff })
    );
    halo.rotation.x = Math.PI / 2;
    bg.add(cube, r1, r2, halo);
    bg.position.set(p.x + n.x * o, p.y + 1.4, p.z + n.z * o);
    scene.add(bg);
    return { m: bg, t: 0 };
  });

  const save = callbacks.getSave();
  const dfMul = 0.92 + (save.df ?? 1) * 0.09;
  const karts: KartRacer[] = [];

  const mkK = (
    col: number,
    ai: boolean,
    t0: number,
    lat: number,
    bd: (typeof SKINS)[number],
    skinIdx: number,
    ktIdx: number,
    nm2: string
  ): KartRacer => {
    const kb = buildKart(col, ktIdx);
    const gp = kb.g;
    gp.rotation.order = 'YXZ';
    const ws = kb.wh;
    const fl: THREE.Mesh[] = [];
    const fg = new THREE.ConeGeometry(0.17, 1, 8);
    fg.translate(0, 0.5, 0);
    kb.fl.forEach((f) => {
      const q = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.9 }));
      q.position.set(f[0], f[1], f[2]);
      q.rotation.x = -Math.PI / 2;
      gp.add(q);
      fl.push(q);
    });
    const bn = buildBean(bd, 0, skinIdx);
    bn.scale.setScalar(0.62);
    bn.position.set(-0.03, 0.4, -0.1);
    const u = bn.userData as Partial<BeanRig>;
    if (u.lL && u.lR && u.aL && u.aR) {
      u.lL.rotation.x = u.lR.rotation.x = -1.45;
      u.aL.rotation.x = u.aR.rotation.x = -1.15;
    }
    gp.add(bn);

    // Front Headlight Lenses + Subtle Forward Ground Beams
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff8e1 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a3,
      transparent: true,
      opacity: TK.night ? 0.13 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.ConeGeometry(0.45, 2.4, 10, 1, true);
    [-0.44, 0.44].forEach((hx) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), hlMat);
      lamp.position.set(hx, 0.42, 1.38);
      gp.add(lamp);
      if (!ai && TK.night) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(hx, 0.25, 2.7);
        beam.rotation.x = -Math.PI / 2 + 0.06;
        gp.add(beam);
      }
    });

    scene.add(gp);
    const p = cAt(t0, _cOut);
    const n = nmAt(t0, _nmOut);
    const kartDef = KARTS[ktIdx] ?? KARTS[0];
    const k: KartRacer = {
      g: gp,
      fl,
      bn,
      wh: ws,
      nm: nm2,
      col: '#' + col.toString(16).padStart(6, '0'),
      ai,
      x: p.x + n.x * lat,
      z: p.z + n.z * lat,
      y: p.y + 0.08,
      vy: 0,
      v: 0,
      h: hdAt(t0),
      pitch: 0,
      prog: t0,
      la: t0,
      bs: 0,
      n: 65,
      dr: 0,
      fall: 0,
      hc: 0,
      sp: 26,
      base: (26.2 + Math.random() * 2.2) * dfMul,
      lane: lat,
      targetLane: lat,
      rl: 0,
      sh: 0,
      nt: false,
      skinIdx,
      ktIdx,
      speedMul: kartDef.speedMul ?? 1.0,
      nitroMul: kartDef.nitroMul ?? 1.0,
      handlingMul: kartDef.handlingMul ?? 1.0,
      bombs: ai ? 0 : 1,
      spin: 0,
      sparkCd: 0,
      rampCd: 0,
    };
    gp.position.set(k.x, k.y, k.z);
    gp.rotation.y = k.h;
    karts.push(k);
    return k;
  };

  const me = mkK(KARTS[save.kt]?.c ?? KARTS[0].c, false, -0.015, -2.3, SKINS[save.sk] ?? SKINS[0], save.sk, save.kt, 'أنت');
  mkK(KARTS[1].c, true, -0.055, 2.3, SKINS[6], 6, 1, 'كابي');
  mkK(KARTS[3].c, true, -0.095, -2.3, SKINS[4], 4, 3, 'حارس');
  mkK(KARTS[4].c, true, -0.135, 2.3, SKINS[8], 8, 4, 'تنين');

  const shd = mkMesh(
    new THREE.SphereGeometry(2.1, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0x40c4ff, transparent: true, opacity: 0.28, depthWrite: false }),
    0,
    1,
    0
  );
  shd.castShadow = false;
  shd.visible = false;

  const activeBombs: Array<{ m: THREE.Group; mat: THREE.MeshPhysicalMaterial; t: number; prog: number; spd: number; beepCd: number }> = [];

  const spawnBomb = () => {
    if (me.bombs <= 0) return;
    me.bombs--;
    const bg = new THREE.Group();
    const bMat = new THREE.MeshPhysicalMaterial({ color: 0x1e222a, metalness: 0.6, roughness: 0.25, clearcoat: 0.8, emissive: 0xff1744, emissiveIntensity: 0 });
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 14, 12),
      bMat
    );
    const fuse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 0.35, 8),
      new THREE.MeshStandardMaterial({ color: 0x795548 })
    );
    fuse.position.y = 0.72;
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffab00 }));
    spark.position.y = 0.94;
    bg.add(body, fuse, spark);
    const startP = cAt(me.la + 0.04, new THREE.Vector3());
    bg.position.set(startP.x, startP.y + 0.85, startP.z);
    scene.add(bg);
    activeBombs.push({ m: bg, mat: bMat, t: 2.3, prog: me.la + 0.04, spd: 0.85, beepCd: 0.3 });
    sfx.shoot(1);
    callbacks.onBannerMsg('قنبلة منطلقة!');
  };

  let cd = 3.0;
  let lastCd = 4;
  let hudTimer = 0;
  let shake = 0;
  let ended = false;
  let wasTurboEmitted = false;
  sfx.startEngine();

  const _camTargetPos = new THREE.Vector3();
  const _fwd = new THREE.Vector3();
  const _tp = new THREE.Vector3();
  camera.position.set(me.x - Math.sin(me.h) * 6.2, 2.7, me.z - Math.cos(me.h) * 6.2);
  camera.lookAt(me.x + Math.sin(me.h) * 5, 1.1, me.z + Math.cos(me.h) * 5);

  const stepK = (k: KartRacer, st: number, dr: boolean, nt: boolean, dt: number) => {
    let bt = 0;
    let bd2 = 1e9;
    for (let d = -0.08; d <= 0.081; d += 0.01) {
      const q = cAt(k.la + d, _cOut);
      const dd = (q.x - k.x) * (q.x - k.x) + (q.z - k.z) * (q.z - k.z);
      if (dd < bd2) {
        bd2 = dd;
        bt = d;
      }
    }
    k.la += bt;
    k.prog += bt;
    const p = cAt(k.la, _cOut);
    const nrm = nmAt(k.la, _nmOut);
    k.lane = (k.x - p.x) * nrm.x + (k.z - p.z) * nrm.z;
    const lat = Math.sqrt(bd2);
    k.sh -= dt;
    k.rampCd = Math.max(0, k.rampCd - dt);
    k.nt = nt && k.n > 0;

    // Launch jump ramp physics
    if (!k.fall && k.rampCd <= 0 && k.v > 10) {
      for (let ri = 0; ri < jumpRamps.length; ri++) {
        const rp = jumpRamps[ri].p;
        if (Math.hypot(k.x - rp.x, k.z - rp.z) < 3.6 && Math.abs(k.y - rp.y) < 2.2) {
          k.vy = Math.max(k.vy, 9.8 + k.v * 0.16);
          k.rampCd = 1.25;
          k.bs = Math.max(k.bs, 0.9);
          if (!k.ai) {
            sfx.boost();
            shake = Math.max(shake, 0.14);
            callbacks.onBannerMsg('قفزة هوائية! 🛫');
            callbacks.onChallengeEvent('turbo', 1);
          }
          break;
        }
      }
    }

    const groundY = p.y + 0.08;
    if (k.fall) {
      k.vy -= 30 * dt;
      k.y += k.vy * dt;
      if (k.y < groundY - 14) {
        k.fall = 0;
        k.y = groundY;
        k.vy = 0;
        k.v = 0;
        k.x = p.x;
        k.z = p.z;
        k.h = hdAt(k.la);
        sfx.tone(150, 0.3, 'sine', 0.1);
      }
    } else if (lat > HW + 9) {
      k.fall = 1;
      k.vy = 0;
    } else if (k.y > groundY + 0.12 || k.vy > 0.2) {
      k.vy -= 26 * dt;
      k.y += k.vy * dt;
      if (k.y <= groundY) {
        k.y = groundY;
        if (k.vy < -5 && !k.ai) {
          shake = Math.max(shake, 0.12);
          particles.emitSpark(k.x, k.y + 0.2, k.z, 0, 2, 0, 0xffd54f, 4, 4, 8, 0.25, 0.8);
        }
        k.vy = 0;
      }
    } else {
      k.y += (groundY - k.y) * Math.min(1, dt * 16);
      k.vy = 0;
    }

    const boostBonus = (k.bs > 0 ? 12.5 : 0) * k.nitroMul;
    let mx = (k.ai ? k.sp : 26.5 * k.speedMul) + boostBonus;
    if (!k.ai && input.brake > 0.08) {
      mx *= 1 - clamp(input.brake * 0.48, 0, 0.48);
    }
    if (lat > HW + 1.2) mx = Math.min(mx, 11);
    const wasNitro = !k.ai && k.nt && k.n > 0;
    if (nt && k.n > 0) {
      k.bs = Math.max(k.bs, 0.15);
      k.n = Math.max(0, k.n - (34 / k.nitroMul) * dt);
      if (!k.ai && k.rampCd <= 0 && !wasTurboEmitted) {
        wasTurboEmitted = true;
        callbacks.onChallengeEvent('turbo', 1);
      }
    } else {
      if (!k.ai && !wasNitro) {
        wasTurboEmitted = false;
      }
      k.n = Math.min(100, k.n + 5.5 * k.nitroMul * dt);
    }

    k.sparkCd = Math.max(0, k.sparkCd - dt);
    if (dr && Math.abs(st) > 0.3 && k.v > 12) {
      k.dr += dt;
      if (!k.ai && Math.random() < 0.25) sfx.drift();
      particles.emit(
        k.x - Math.sin(k.h) * 1.2,
        k.y + 0.25,
        k.z - Math.cos(k.h) * 1.2,
        k.dr < 0.7 ? 0x40c4ff : k.dr < 1.5 ? 0xff9800 : 0xe040fb,
        2,
        3.5,
        8,
        0.35,
        0.8
      );
      if (k.sparkCd <= 0) {
        k.sparkCd = 0.08;
        particles.emitSpark(
          k.x - Math.sin(k.h) * 1.35,
          k.y + 0.2,
          k.z - Math.cos(k.h) * 1.35,
          -Math.sin(k.h) * 6,
          2.2,
          -Math.cos(k.h) * 6,
          k.dr > 1.2 ? 0xff4081 : 0xffab00,
          4,
          4.5,
          14,
          0.28,
          0.95
        );
        if (!k.ai && Math.random() < 0.35) sfx.spark();
      }
    } else {
      if (k.dr > 0.7) {
        k.bs = 1.05;
        if (!k.ai) {
          sfx.boost();
          shake = Math.max(shake, 0.14);
          callbacks.onChallengeEvent('turbo', 1);
        }
      }
      k.dr = 0;
    }

    // Curb brush sparks
    if (!k.fall && lat > HW - 0.5 && lat < HW + 1.35 && k.v > 12 && k.sparkCd <= 0) {
      k.sparkCd = 0.09;
      particles.emitSpark(
        k.x - Math.sin(k.h) * 1.2,
        k.y + 0.24,
        k.z - Math.cos(k.h) * 1.2,
        -Math.sin(k.h) * 5,
        2.5,
        -Math.cos(k.h) * 5,
        0xffd54f,
        3,
        4,
        15,
        0.26,
        0.9
      );
      if (!k.ai && Math.random() < 0.3) sfx.spark();
    }

    k.bs -= dt;
    if (k.bs > 0 && !k.fall && Math.random() < 0.65) {
      particles.emit(
        k.x - Math.sin(k.h) * 1.7,
        k.y + 0.5,
        k.z - Math.cos(k.h) * 1.7,
        k.nt ? 0x40c4ff : 0xff6d00,
        1,
        2.5,
        4,
        0.3,
        0.9
      );
    }

    k.hc -= dt;
    boostPads.forEach((q) => {
      if (Math.hypot(k.x - q.x, k.z - q.z) < 3.4 && k.bs < 1) {
        k.bs = 1.4;
        if (!k.ai) {
          sfx.boost();
          shake = Math.max(shake, 0.18);
          callbacks.onChallengeEvent('turbo', 1);
        }
      }
    });

    const triggerHazardHit = (spinDur: number, speedKeep: number) => {
      k.v *= speedKeep;
      k.hc = 1.05;
      k.spin = Math.max(k.spin, spinDur);
      if (!k.ai) {
        sfx.tone(100, 0.3, 'sawtooth', 0.1);
        particles.emit(k.x, k.y + 1, k.z, 0xff1744, 12, 6, 12, 0.55);
        shake = Math.max(shake, 0.3);
        callbacks.onTriggerHitstop(0.04);
      }
    };

    hammers.forEach((h) =>
      [-1, 1].forEach((s) => {
        if (
          k.hc <= 0 &&
          k.sh <= 0 &&
          k.y < h.p.y + 3.2 &&
          Math.hypot(
            k.x - (h.p.x + Math.cos(h.a) * 4.5 * s),
            k.z - (h.p.z + Math.sin(h.a) * 4.5 * s)
          ) < 2.2
        ) {
          triggerHazardHit(0.55, 0.35);
        }
      })
    );

    if (k.hc <= 0 && k.sh <= 0) {
      for (const lg of laserGates) {
        if (Math.hypot(k.x - lg.m.position.x, k.z - lg.m.position.z) < 2.45 && Math.abs(k.y - lg.p.y) < 2.2) {
          triggerHazardHit(0.45, 0.45);
          break;
        }
      }
      for (const bd of boulders) {
        if (Math.hypot(k.x - bd.m.position.x, k.z - bd.m.position.z) < 2.1 && Math.abs(k.y - bd.p.y) < 2.4) {
          triggerHazardHit(0.65, 0.32);
          break;
        }
      }
    }

    // Chicane concrete barriers push karts safely aside with scrape penalty
    for (const ch of chicanes) {
      const dx = k.x - ch.x;
      const dz = k.z - ch.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.15 && d > 0.01) {
        const push = 2.15 - d;
        k.x += (dx / d) * push;
        k.z += (dz / d) * push;
        k.v *= 0.86;
      }
    }

    if (k.spin > 0) {
      k.spin -= dt;
      st = 0.9;
      mx *= 0.45;
    }

    k.v += (mx - k.v) * Math.min(1, dt * (k.v < mx ? 1.4 * k.speedMul : 2.6));
    k.h -= st * (dr ? 2.8 : 1.9) * k.handlingMul * Math.min(k.v / 10, 1) * dt;
    k.x += Math.sin(k.h) * k.v * dt;
    k.z += Math.cos(k.h) * k.v * dt;

    // Road slope & airborne pitch angle
    const pF = cAt(k.la + 0.04, _cA);
    const pB = cAt(k.la - 0.04, _cB);
    const targetPitch =
      k.y > groundY + 0.2
        ? clamp(-k.vy * 0.032, -0.38, 0.38)
        : -computeTrackSlopePitch(pF.y - pB.y, Math.max(0.2, pF.distanceTo(pB)));
    k.pitch += (targetPitch - k.pitch) * Math.min(1, dt * 10);

    k.wh.forEach((w) => {
      w.rotation.x += k.v * dt * 2.5;
    });
    k.g.position.set(k.x, k.y, k.z);
    k.g.rotation.y = k.h + (k.spin > 0 ? k.spin * 10 : 0);
    k.g.rotation.x = k.pitch;
    k.rl += (-st * (dr ? 0.36 : 0.17) * Math.min(k.v / 18, 1) - k.rl) * Math.min(1, dt * 7);
    k.g.rotation.z = k.rl;
    k.bn.rotation.z = -k.rl * 0.6;
    k.bn.rotation.y = st * 0.25;

    const fs = 0.5 + Math.min(1, k.v / 30) * 0.7 + (k.bs > 0 ? 1.5 : 0);
    k.fl.forEach((f) => {
      f.scale.set(1, fs * (0.85 + Math.random() * 0.3), 1);
      (f.material as THREE.MeshBasicMaterial).color.setHex(
        k.nt ? 0x40c4ff : k.bs > 0 ? 0xff6d00 : 0xffb300
      );
    });
  };

  const emitHud = () => {
    const ord = [...karts]
      .sort((a, b) => b.prog - a.prog)
      .map((k, idx) => ({
        name: k.nm,
        color: k.col,
        skinIdx: k.skinIdx,
        isPlayer: !k.ai,
        rank: idx + 1,
      }));
    const playerEntry = ord.find((o) => o.isPlayer);
    callbacks.onHudUpdate({
      mode: 'RACING',
      speedKmh: Math.round(me.v * 4.5),
      speedRatio: clamp(me.v / 38, 0, 1),
      lap: Math.min(3, Math.floor(Math.max(me.prog, 0) / TP) + 1),
      totalLaps: 3,
      playerRank: playerEntry?.rank ?? 1,
      nitro: Math.floor(me.n),
      boostActive: me.bs > 0,
      shieldActive: me.sh > 0,
      bombs: me.bombs,
      countdown: cd > 0 ? Math.ceil(cd) : 0,
      standings: ord,
    });
  };
  emitHud();

  return {
    update(dt, t, simDt) {
      if (ended) return;
      if (simDt <= 0) return;

      hammers.forEach((h) => {
        h.a += simDt * 2.2;
        h.m.rotation.y = -h.a;
      });
      laserGates.forEach((lg) => {
        lg.lane = Math.sin(t * 2.1 + lg.phase) * 4.1;
        lg.m.position.set(lg.p.x + lg.n.x * lg.lane, lg.p.y + 0.95, lg.p.z + lg.n.z * lg.lane);
      });
      boulders.forEach((bd) => {
        bd.lane = Math.sin(t * 1.7 + bd.phase) * 4.5;
        bd.m.position.set(bd.p.x + bd.n.x * bd.lane, bd.p.y + 1.25, bd.p.z + bd.n.z * bd.lane);
        bd.m.rotation.z = -bd.lane * 0.9;
        bd.m.rotation.x += simDt * 2.5;
      });
      oc.offset.x += simDt * 0.03;
      oc.offset.y += simDt * 0.015;
      clds.forEach((g, i) => {
        g.position.x += simDt * (0.5 + (i % 3) * 0.2);
      });
      startLights.forEach((m, i) => {
        (m.material as THREE.MeshBasicMaterial).color.setHex(
          cd <= 0 ? 0x00ff55 : cd < 3 - i ? 0xff2020 : 0x331111
        );
      });

      if (input.justPressed.C) sfx.horn();
      if (input.justPressed.D && cd <= 0 && me.bombs > 0) spawnBomb();

      // Update active flying bombs (damped bouncing + flashing fuse warning + fireball/shockwave)
      for (let bi = activeBombs.length - 1; bi >= 0; bi--) {
        const bm = activeBombs[bi];
        bm.t -= simDt;
        bm.prog += bm.spd * simDt;
        const bp = cAt(bm.prog, _cOut);
        const damp = clamp(bm.t / 1.8, 0.25, 1.0);
        bm.m.position.set(bp.x, bp.y + 0.72 + Math.abs(Math.sin(bm.t * 14)) * 0.55 * damp, bp.z);
        bm.m.rotation.x += simDt * 9;

        const flashRate = bm.t < 0.9 ? 26 : 10;
        bm.mat.emissiveIntensity = Math.sin(bm.t * flashRate) > 0 ? 1.1 : 0.15;
        bm.beepCd -= simDt;
        if (bm.beepCd <= 0 && bm.t > 0.1) {
          bm.beepCd = bm.t < 0.9 ? 0.16 : 0.36;
          sfx.bombBeep();
        }

        let explode = bm.t <= 0;
        for (const rk of karts) {
          if (!rk.ai) continue;
          if (Math.hypot(rk.x - bp.x, rk.z - bp.z) < 2.6) {
            explode = true;
            break;
          }
        }
        if (explode) {
          particles.spawnFireball(bp.x, bp.y + 0.9, bp.z, 0xff6d00, 3.6, 0.45);
          particles.spawnShockwave(bp.x, bp.y + 0.15, bp.z, 0xffab00, 5.2, 0.42);
          particles.emit(bp.x, bp.y + 0.6, bp.z, 0x263238, 14, 8, 10, 0.68, 1.3);
          particles.emit(bp.x, bp.y + 0.5, bp.z, 0xff5722, 18, 9, 14, 0.7, 1.3);
          shake = Math.max(shake, 0.26);
          sfx.bomb();
          karts.forEach((rk) => {
            if (!rk.ai) return;
            const impact = computeBombBlastImpact({
              distToBlast: Math.hypot(rk.x - bp.x, rk.z - bp.z),
              hasShield: rk.sh > 0,
            });
            if (impact.shieldBroken) {
              rk.sh = 0;
            } else if (impact.hit) {
              rk.spin = impact.spinTime;
              rk.v *= 0.45;
              callbacks.onBannerMsg(`أصابت القنبلة ${rk.nm}!`);
            }
          });
          scene.remove(bm.m);
          activeBombs.splice(bi, 1);
        }
      }

      rcoins.forEach((rc) => {
        if (rc.on) {
          rc.m.rotation.y = t * 3.4;
          rc.m.position.y = rc.baseY + Math.sin(t * 3.5 + rc.phase) * 0.16;
          if (Math.hypot(me.x - rc.m.position.x, me.z - rc.m.position.z) < 2.4) {
            rc.on = false;
            rc.m.visible = false;
            me.n = Math.min(100, me.n + 25);
            callbacks.onCoinPickup(5);
            callbacks.onChallengeEvent('rcoin', 1);
            sfx.pickup();
            particles.emit(rc.m.position.x, rc.m.position.y, rc.m.position.z, 0xffd54f, 8, 5, 10, 0.5);
          }
        }
      });

      itemBoxes.forEach((q) => {
        q.m.rotation.y = t * 2;
        q.m.rotation.x = t;
        if (q.t > 0) {
          q.t -= simDt;
          q.m.visible = q.t <= 0;
        } else if (Math.hypot(me.x - q.m.position.x, me.z - q.m.position.z) < 2.3) {
          q.t = 6;
          q.m.visible = false;
          sfx.pickup();
          particles.emit(q.m.position.x, q.m.position.y, q.m.position.z, 0xb388ff, 10, 6, 10, 0.5);
          const r = Math.random();
          if (r < 0.35) {
            me.bombs = Math.min(3, me.bombs + 1);
            callbacks.onBannerMsg('حصلت على قنبلة! [L / E]');
          } else if (r < 0.65) {
            me.bs = 2.4;
            sfx.boost();
            callbacks.onBannerMsg('تيربو!');
          } else {
            me.sh = 7;
            callbacks.onBannerMsg('درع حماية!');
          }
        }
      });

      shd.visible = me.sh > 0;
      shd.position.set(me.x, me.y + 1, me.z);
      shd.scale.setScalar(1 + Math.sin(t * 8) * 0.04);

      if (cd > 0) {
        cd -= simDt;
        const ce = Math.ceil(cd);
        if (ce < lastCd && ce <= 3 && ce > 0) {
          lastCd = ce;
          sfx.beep(false);
        }
      } else {
        if (lastCd > 0) {
          lastCd = 0;
          sfx.beep(true);
          callbacks.onBannerMsg('انطلق!');
        }
        const digitalSteer =
          (input.keys.KeyD || input.keys.ArrowRight || input.held.R ? 1 : 0) -
          (input.keys.KeyA || input.keys.ArrowLeft || input.held.L ? 1 : 0);
        const st = clamp(digitalSteer + input.steerX, -1, 1);
        stepK(me, st, input.held.A, input.held.B, simDt);

        karts
          .filter((k) => k.ai)
          .forEach((k) => {
            const lookAng = 0.16;
            const curH = hdAt(k.la);
            const futH = hdAt(k.la + 0.24);
            const curvature = Math.abs(wrapAngle(futH - curH));
            const aiNitro = me.prog > k.prog + 0.35 && k.n > 35 && curvature < 0.25;
            const rubberMul = me.prog > k.prog + 0.35 ? 1.12 : me.prog < k.prog - 0.55 ? 0.97 : 1.02;
            k.sp = computeAiTargetSpeed(curvature, k.base * rubberMul, k.bs);

            // Build local ahead hazard list for smart obstacle dodging
            const curMod = ((k.la % TP) + TP) % TP;
            const hazardsAhead: TrackHazardAhead[] = [];
            const arcAhead = (ht: number) => {
              let dtAng = ht - curMod;
              if (dtAng < -Math.PI) dtAng += TP;
              if (dtAng > Math.PI) dtAng -= TP;
              return dtAng * 68;
            };
            for (const c of chicanes) {
              const d = arcAhead(c.t);
              if (d > -1 && d < 24) hazardsAhead.push({ laneOffset: c.lane, halfWidth: 2.2, distAlong: d });
            }
            for (const lg of laserGates) {
              const d = arcAhead(lg.t);
              if (d > -1 && d < 24) hazardsAhead.push({ laneOffset: lg.lane, halfWidth: 2.3, distAlong: d });
            }
            for (const bd of boulders) {
              const d = arcAhead(bd.t);
              if (d > -1 && d < 24) hazardsAhead.push({ laneOffset: bd.lane, halfWidth: 1.8, distAlong: d });
            }
            for (const hm of hammers) {
              const d = arcAhead(hm.t);
              if (d > -1 && d < 24) {
                const armX = Math.cos(hm.a) * 3.8;
                hazardsAhead.push({ laneOffset: armX > 0 ? 2.5 : -2.5, halfWidth: 2.0, distAlong: d });
              }
            }

            const avoidSteer = computeAiAvoidanceSteer(k.lane, hazardsAhead, HW - 1.4);
            const desiredOffset = clamp(k.targetLane + avoidSteer * 3.2, -(HW - 1.5), HW - 1.5);
            const tt = k.la + lookAng;
            cAt(tt, _tp).addScaledVector(nmAt(tt, _nmOut), desiredOffset);
            const navSteer = -clamp(wrapAngle(Math.atan2(_tp.x - k.x, _tp.z - k.z) - k.h) * 2.4, -1, 1);
            stepK(k, navSteer, Math.abs(navSteer) > 0.72 && k.v > 18, aiNitro, simDt);
          });

        for (let i = 0; i < karts.length; i++) {
          for (let j = i + 1; j < karts.length; j++) {
            const a = karts[i];
            const b = karts[j];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d < 2.4 && d > 0) {
              const f = (2.4 - d) / 2;
              a.x -= (dx / d) * f;
              a.z -= (dz / d) * f;
              b.x += (dx / d) * f;
              b.z += (dz / d) * f;
              a.v *= 0.97;
              b.v *= 0.97;
            }
          }
        }

        const saveNow = callbacks.getSave();
        if (saveNow.tr && Math.random() < 0.45) {
          particles.emit(me.x, me.y + 0.3, me.z, TRAIL_COLORS[saveNow.tr], 1, 1.2, 4, 0.4, 0.9);
        }

        if (me.prog >= TP * 3) {
          ended = true;
          const place = computeKartPosition(karts.map((k) => k.prog), 0);
          sfx.stopEngine();
          callbacks.onMatchEnd({
            mode: 'RACING',
            won: place === 1,
            title: `المركز ${place}`,
            coins: [120, 80, 50, 25][place - 1] ?? 25,
            gems: place === 1 ? 1 : 0,
            metrics: [
              { label: 'الترتيب', value: `#${place} / 4` },
              { label: 'اللفات', value: '3 / 3' },
            ],
          });
          return;
        }
      }

      sfx.updateEngine(me.v, me.bs, false);
      _fwd.set(Math.sin(me.h), 0, Math.cos(me.h));
      _camTargetPos.set(me.x, me.y + 2.6, me.z).addScaledVector(_fwd, -5.8);
      camera.position.lerp(_camTargetPos, 1 - Math.exp(-7 * dt));
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 1.4);
        const amp = shake * shake * 0.65;
        camera.position.x += (Math.random() - 0.5) * amp;
        camera.position.y += (Math.random() - 0.5) * amp;
      }
      camera.lookAt(me.x + _fwd.x * 5, me.y + 1.1, me.z + _fwd.z * 5);

      const targetFov = 62 + (me.bs > 0 ? 16 : 0) + clamp((me.v - 20) * 0.4, 0, 6);
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5 * dt));
      camera.updateProjectionMatrix();

      if (mmx && minimapCanvas) {
        const mw = minimapCanvas.width || 110;
        const mh = minimapCanvas.height || 82;
        const mScaleX = mw / 110;
        const mScaleY = mh / 82;
        mmx.clearRect(0, 0, mw, mh);
        mmx.fillStyle = 'rgba(10,16,45,.78)';
        mmx.fillRect(0, 0, mw, mh);
        mmx.strokeStyle = '#4fc3f7';
        mmx.lineWidth = 4.5;
        mmx.lineJoin = 'round';
        mmx.beginPath();
        pts.forEach((p, i) =>
          i
            ? mmx.lineTo(mw * 0.5 + p.x * ms * mScaleX, mh * 0.5 + p.z * ms * mScaleY)
            : mmx.moveTo(mw * 0.5 + p.x * ms * mScaleX, mh * 0.5 + p.z * ms * mScaleY)
        );
        mmx.closePath();
        mmx.stroke();
        karts.forEach((k, i) => {
          const px = mw * 0.5 + k.x * ms * mScaleX;
          const pz = mh * 0.5 + k.z * ms * mScaleY;
          if (!i) {
            mmx.beginPath();
            mmx.arc(px, pz, 6.5 + Math.sin(t * 8) * 1.3, 0, Math.PI * 2);
            mmx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
            mmx.lineWidth = 1.4;
            mmx.stroke();
          }
          mmx.fillStyle = mmc[i];
          mmx.beginPath();
          mmx.arc(px, pz, i ? 2.8 : 4.6, 0, Math.PI * 2);
          mmx.fill();
          if (!i) {
            mmx.strokeStyle = '#ffffff';
            mmx.lineWidth = 1.8;
            mmx.stroke();
          }
        });
      }

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        emitHud();
      }
    },
    dispose() {
      sfx.stopEngine();
    },
  };
}
