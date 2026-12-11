import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx } from '../audio';
import {
  animateBean,
  buildBean,
  buildGun,
  GKEY,
  GUN_LEN,
  GUN_SCALE,
} from '../meshes';
import {
  chooseBotTacticalAction,
  clamp,
  DEFAULT_CONTROLLER_CFG,
  SKINS,
  WEAPON_SKINS,
  wrapAngle,
} from '../rules';
import {
  computeKillstreakBonus,
  findNextNavTarget,
  resolveJumpPadHit,
  SHOOTER_ARENA_HALF,
  SHOOTER_JUMP_PADS,
  SHOOTER_WAYPOINTS,
  SpatialColliderGrid,
  type ArenaColliderBox,
} from '../shooterArena';
import { makeCanvasTexture } from '../textures';
import {
  applySafeZoneDamage,
  canReviveTeammate,
  computeSafeZoneRadius,
  createInitialClashMatch,
  CS_ARMOR_COST,
  CS_BLEED_DPS,
  CS_BUY_DURATION,
  CS_COMBAT_DURATION,
  CS_KILL_REWARD,
  CS_MEDKIT_COST,
  CS_REVIVE_DURATION,
  CS_REVIVE_HP,
  CS_SHOP_WEAPONS,
  CS_SPAWN_BARRIER_Z,
  CS_WIN_ROUNDS,
  purchaseClashItem,
  resolveClashRoundEnd,
  type ClashTeam,
} from '../clashSquad';
import { type ClashShopHudItem, type ModeBuilderContext, type ModeController } from './types';

type BotArchetype = 'rusher' | 'kiter' | 'flanker';

interface ClashBot {
  id: number;
  team: ClashTeam;
  g: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  archetype: BotArchetype;
  wepIdx: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  hp: number;
  maxHp: number;
  armor: number;
  alive: boolean;
  knocked: boolean;
  bleedHp: number;
  reviveTargetId: number | null;
  reviveProgress: number;
  fc: number;
  t: number;
  koTimer: number;
  tx: number;
  tz: number;
  wsd: number;
  nm: string;
  v: number;
  yaw: number;
  telegraph: number;
  hurtAge: number;
  kills: number;
  dustCd: number;
  stuckT: number;
  hopCd: number;
}

export const FPS_WEAPONS = [
  { n: 'G18-S', role: 'مسدس تكتيكي', ic: 'ar', d: 19, r: 0.14, s: 0.011, p: 1, mag: 24, rl: 1.15, rc: 0.009, zm: 28, sf: 0, splash: 0 },
  { n: 'MP5', role: 'رشاش سريع', ic: 'ar', d: 13, r: 0.068, s: 0.021, p: 1, mag: 36, rl: 1.15, rc: 0.008, zm: 22, sf: 0, splash: 0 },
  { n: 'M1014', role: 'شوتقن قريب', ic: 'sg', d: 15, r: 0.7, s: 0.056, p: 7, mag: 6, rl: 1.65, rc: 0.042, zm: 12, sf: 1, splash: 0 },
  { n: 'AWM', role: 'قناص دقيق', ic: 'sn', d: 108, r: 1.02, s: 0, p: 1, mag: 5, rl: 1.85, rc: 0.062, zm: 56, sf: 2, splash: 0 },
  { n: 'SCAR-L', role: 'هجومي متوازن', ic: 'ar', d: 27, r: 0.19, s: 0.008, p: 1, mag: 28, rl: 1.3, rc: 0.012, zm: 34, sf: 0, splash: 0 },
  { n: 'PLASMA-X', role: 'بلازما متفجر', ic: 'ar', d: 44, r: 0.38, s: 0.004, p: 1, mag: 12, rl: 1.5, rc: 0.019, zm: 24, sf: 2, splash: 3.4 },
] as const;

let cachedSandTex: THREE.CanvasTexture | null = null;
let cachedAdobeWallTex: THREE.CanvasTexture | null = null;
let cachedCrateTex: THREE.CanvasTexture | null = null;
let cachedCargoTex: THREE.CanvasTexture | null = null;
let cachedBarrelTex: THREE.CanvasTexture | null = null;
let cachedMedTex: THREE.CanvasTexture | null = null;
let cachedArmorTex: THREE.CanvasTexture | null = null;

function getSandTex(): THREE.CanvasTexture {
  if (!cachedSandTex) {
    cachedSandTex = makeCanvasTexture(
      512,
      (ctx, w) => {
        ctx.fillStyle = '#c48640';
        ctx.fillRect(0, 0, w, w);
        for (let y = 16; y < w; y += 32) {
          ctx.strokeStyle = 'rgba(255, 224, 168, 0.14)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(0, y);
          for (let x = 0; x <= w; x += 64) {
            ctx.lineTo(x, y + Math.sin(x * 0.03 + y) * 7);
          }
          ctx.stroke();
        }
        for (let i = 0; i < 1600; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(135, 82, 28, 0.17)' : 'rgba(255, 228, 178, 0.15)';
          ctx.fillRect(Math.random() * w, Math.random() * w, 4 + Math.random() * 6, 3);
        }
      },
      [18, 18]
    );
    cachedSandTex.userData.shared = true;
  }
  return cachedSandTex;
}

function getAdobeWallTex(): THREE.CanvasTexture {
  if (!cachedAdobeWallTex) {
    cachedAdobeWallTex = makeCanvasTexture(
      512,
      (ctx, w) => {
        ctx.fillStyle = '#d99b56';
        ctx.fillRect(0, 0, w, w);
        for (let r = 0; r < 10; r++) {
          const y = r * 48 + 10;
          const off = (r % 2) * 56;
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#be7b3a' : '#c88442';
            ctx.fillRect((off + c * 128 + 14) % w, y, 86, 28);
          }
        }
        ctx.fillStyle = 'rgba(92, 42, 18, 0.18)';
        ctx.fillRect(0, w - 46, w, 46);
      },
      [4, 2]
    );
    cachedAdobeWallTex.userData.shared = true;
  }
  return cachedAdobeWallTex;
}

function getCrateTex(): THREE.CanvasTexture {
  if (!cachedCrateTex) {
    cachedCrateTex = makeCanvasTexture(
      512,
      (ctx, w) => {
        ctx.fillStyle = '#7d5943';
        ctx.fillRect(0, 0, w, w);
        ctx.fillStyle = 'rgba(42, 24, 16, 0.25)';
        for (let y = 64; y < w; y += 64) ctx.fillRect(0, y, w, 5);
        ctx.strokeStyle = '#4e3528';
        ctx.lineWidth = 34;
        ctx.strokeRect(17, 17, w - 34, w - 34);
        ctx.beginPath();
        ctx.moveTo(32, 32);
        ctx.lineTo(w - 32, w - 32);
        ctx.moveTo(w - 32, 32);
        ctx.lineTo(32, w - 32);
        ctx.stroke();
      },
      [1, 1]
    );
    cachedCrateTex.userData.shared = true;
  }
  return cachedCrateTex;
}

function getCargoTex(): THREE.CanvasTexture {
  if (!cachedCargoTex) {
    cachedCargoTex = makeCanvasTexture(
      256,
      (ctx, w) => {
        ctx.fillStyle = '#1e4e79';
        ctx.fillRect(0, 0, w, w);
        for (let x = 8; x < w; x += 22) {
          ctx.fillStyle = x % 44 === 8 ? 'rgba(255,255,255,0.08)' : 'rgba(6,16,32,0.22)';
          ctx.fillRect(x, 12, 10, w - 24);
        }
        ctx.strokeStyle = '#0f2942';
        ctx.lineWidth = 12;
        ctx.strokeRect(6, 6, w - 12, w - 12);
      },
      [2, 1]
    );
    cachedCargoTex.userData.shared = true;
  }
  return cachedCargoTex;
}

function getBarrelTex(): THREE.CanvasTexture {
  if (!cachedBarrelTex) {
    cachedBarrelTex = makeCanvasTexture(
      256,
      (ctx, w) => {
        ctx.fillStyle = '#c62828';
        ctx.fillRect(0, 0, w, w);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, w * 0.36, w, w * 0.28);
        [64, 192].forEach((cx) => {
          ctx.save();
          ctx.translate(cx, w * 0.5);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#ff9100';
          ctx.fillRect(-20, -20, 40, 40);
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 4;
          ctx.strokeRect(-20, -20, 40, 40);
          ctx.restore();
        });
      },
      [1, 1]
    );
    cachedBarrelTex.userData.shared = true;
  }
  return cachedBarrelTex;
}

function getMedTex(): THREE.CanvasTexture {
  if (!cachedMedTex) {
    cachedMedTex = makeCanvasTexture(
      64,
      (x, s) => {
        x.fillStyle = '#fff';
        x.fillRect(0, 0, s, s);
        x.fillStyle = '#00c853';
        x.fillRect(s * 0.4, s * 0.12, s * 0.2, s * 0.76);
        x.fillRect(s * 0.12, s * 0.4, s * 0.76, s * 0.2);
      },
      [1, 1]
    );
    cachedMedTex.userData.shared = true;
  }
  return cachedMedTex;
}

function getArmorTex(): THREE.CanvasTexture {
  if (!cachedArmorTex) {
    cachedArmorTex = makeCanvasTexture(
      64,
      (x, s) => {
        x.fillStyle = '#0f172a';
        x.fillRect(0, 0, s, s);
        x.fillStyle = '#38bdf8';
        x.beginPath();
        x.moveTo(s * 0.5, s * 0.14);
        x.lineTo(s * 0.82, s * 0.3);
        x.lineTo(s * 0.72, s * 0.74);
        x.lineTo(s * 0.5, s * 0.88);
        x.lineTo(s * 0.28, s * 0.74);
        x.lineTo(s * 0.18, s * 0.3);
        x.closePath();
        x.fill();
      },
      [1, 1]
    );
    cachedArmorTex.userData.shared = true;
  }
  return cachedArmorTex;
}

export function buildLoneWolfMode(ctx: ModeBuilderContext): ModeController {
  const { scene, camera, particles, tracers, input, callbacks, minimapCanvas, mkMesh, triggerHaptic } = ctx;
  camera.fov = 75;
  camera.rotation.order = 'YXZ';
  camera.updateProjectionMatrix();
  scene.add(camera);

  const COL: ArenaColliderBox[] = [];
  const COVER_POINTS: Array<[number, number]> = [];

  // Twilight Stars overhead
  {
    const starPos = new Float32Array(210);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = 0.28 + Math.random() * 0.95;
      starPos[i * 3] = Math.cos(a) * Math.cos(e) * 260;
      starPos[i * 3 + 1] = Math.sin(e) * 260;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 260;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const st = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff8e7, size: 2.2, fog: false }));
    st.frustumCulled = false;
    scene.add(st);
  }

  // Shared Materials for Static Arena Batching (Huge FPS Gain!)
  const sandMat = new THREE.MeshStandardMaterial({ map: getSandTex(), roughness: 0.94 });
  const adobeMat = new THREE.MeshStandardMaterial({ map: getAdobeWallTex(), roughness: 0.88 });
  const trimRedMat = new THREE.MeshStandardMaterial({ color: 0xb72830, roughness: 0.72 });
  const roofTerracotta = new THREE.MeshStandardMaterial({ color: 0xc27848, roughness: 0.85 });
  const darkWindowMat = new THREE.MeshStandardMaterial({ color: 0x1e2c44, roughness: 0.35, metalness: 0.3 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4e3528, roughness: 0.88 });
  const blueAwningMat = new THREE.MeshStandardMaterial({ color: 0x2c6eb5, roughness: 0.75, side: THREE.DoubleSide });
  const redAwningMat = new THREE.MeshStandardMaterial({ color: 0xa62634, roughness: 0.75, side: THREE.DoubleSide });
  const crateMat = new THREE.MeshStandardMaterial({ map: getCrateTex(), roughness: 0.85 });
  const cargoMat = new THREE.MeshStandardMaterial({ map: getCargoTex(), roughness: 0.55, metalness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.72 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb7a79a, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f4b, roughness: 0.8 });

  // Geometry Buckets per Material so the entire 70x70m arena merges into ~10 draw calls!
  const batchBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const batchAdd = (mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) {
      const cnt = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    let arr = batchBuckets.get(mat);
    if (!arr) {
      arr = [];
      batchBuckets.set(mat, arr);
    }
    arr.push(g);
    geo.dispose();
  };

  // Ground Desert Arena (76x76m) + Distant Horizon Rim
  const ground = mkMesh(new THREE.BoxGeometry(76, 1, 76), sandMat, 0, -0.5, 0);
  ground.castShadow = false;
  const outerGround = mkMesh(
    new THREE.RingGeometry(40, 180, 24),
    new THREE.MeshStandardMaterial({ color: 0xb87e3c, roughness: 0.95 }),
    0,
    -0.08,
    0
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.castShadow = false;

  const addSolidBox = (
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    baseY = 0
  ) => {
    batchAdd(mat, new THREE.BoxGeometry(w, h, d), cx, baseY + h / 2, cz);
    COL.push({ x: cx, y: baseY + h / 2, z: cz, hw: w / 2, hh: h / 2, hd: d / 2 });
  };

  // Perimeter Desert Walls (71x71m playable floor)
  [
    { x: 0, z: -36.0, w: 74, d: 2.0 },
    { x: 0, z: 36.0, w: 74, d: 2.0 },
    { x: -36.0, z: 0, w: 2.0, d: 74 },
    { x: 36.0, z: 0, w: 2.0, d: 74 },
  ].forEach((wall) => {
    addSolidBox(wall.x, wall.z, wall.w, 6.2, wall.d, adobeMat);
    batchAdd(trimRedMat, new THREE.BoxGeometry(wall.w + 0.25, 0.55, wall.d + 0.25), wall.x, 6.3, wall.z);
  });

  // Adobe Buildings + Sector Landmarks
  const addAdobeHouse = (
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    awningSide: 'east' | 'west' | 'south' | 'north',
    blueAwning: boolean
  ) => {
    addSolidBox(cx, cz, w, h, d, adobeMat);
    batchAdd(trimRedMat, new THREE.BoxGeometry(w + 0.28, 0.52, d + 0.28), cx, h + 0.18, cz);
    batchAdd(roofTerracotta, new THREE.BoxGeometry(w - 0.3, 0.25, d - 0.3), cx, h + 0.52, cz);
    const awMat = blueAwning ? blueAwningMat : redAwningMat;
    if (awningSide === 'east' || awningSide === 'west') {
      const s = awningSide === 'east' ? 1 : -1;
      batchAdd(darkWindowMat, new THREE.BoxGeometry(0.16, 1.35, 1.8), cx + s * (w / 2 + 0.04), h - 1.6, cz);
      batchAdd(awMat, new THREE.BoxGeometry(1.75, 0.14, d * 0.72), cx + s * (w / 2 + 0.8), h - 0.55, cz, 0, 0, -s * 0.22);
    } else {
      const s = awningSide === 'south' ? 1 : -1;
      batchAdd(darkWindowMat, new THREE.BoxGeometry(1.8, 1.35, 0.16), cx, h - 1.6, cz + s * (d / 2 + 0.04));
      batchAdd(awMat, new THREE.BoxGeometry(w * 0.72, 0.14, 1.75), cx, h - 0.55, cz + s * (d / 2 + 0.8), s * 0.22, 0, 0);
    }
  };

  // Zone 2 (North): Radar Watchtower + Dual Elevated Sniping Catwalks (reachable via ramps or Jump Pads!)
  addAdobeHouse(-20, -29, 8.5, 6.8, 6.2, 'south', false);
  addAdobeHouse(20, -29, 8.5, 6.8, 6.2, 'south', true);
  addAdobeHouse(0, -30.2, 12.5, 8.2, 6.0, 'south', true);
  // Elevated stone sniper balcony on North Plaza (z = -24, height 2.3m)
  batchAdd(stoneMat, new THREE.BoxGeometry(16, 0.55, 4.2), 0, 2.05, -24.5);
  batchAdd(steelMat, new THREE.BoxGeometry(0.45, 2.0, 0.45), -6.5, 1.0, -23.0);
  batchAdd(steelMat, new THREE.BoxGeometry(0.45, 2.0, 0.45), 6.5, 1.0, -23.0);
  batchAdd(stoneMat, new THREE.BoxGeometry(5.5, 0.4, 4.2), -10.5, 1.05, -24.5, 0, 0, 0.36);
  batchAdd(stoneMat, new THREE.BoxGeometry(5.5, 0.4, 4.2), 10.5, 1.05, -24.5, 0, 0, -0.36);
  // Radar Dish on Central North Tower Roof
  batchAdd(steelMat, new THREE.CylinderGeometry(0.28, 0.36, 3.2, 8), 0, 9.8, -30.2);

  // Zone 3 (East): Industrial Bunker & Twin Steel Fuel Silos
  addAdobeHouse(29, -15, 7.6, 5.6, 8.8, 'west', true);
  addAdobeHouse(29, 15, 7.6, 5.2, 8.8, 'west', false);
  // Twin cylindrical steel silos
  [
    [22.5, -2.8],
    [22.5, 3.2],
  ].forEach(([sx, sz]) => {
    batchAdd(steelMat, new THREE.CylinderGeometry(2.1, 2.1, 6.4, 14), sx, 3.2, sz);
    batchAdd(trimRedMat, new THREE.CylinderGeometry(2.18, 2.18, 0.45, 14), sx, 5.4, sz);
    COL.push({ x: sx, y: 3.2, z: sz, hw: 2.15, hh: 3.2, hd: 2.15 });
    COVER_POINTS.push([sx - 3.3, sz], [sx + 3.3, sz]);
  });

  // Zone 4 (West): Shipping Cargo Container Maze & Supply Depot
  addAdobeHouse(-29.5, -14, 7.2, 5.4, 8.8, 'east', false);
  addAdobeHouse(-29.5, 14, 7.2, 5.2, 8.8, 'east', true);
  addSolidBox(-21.5, -1.5, 3.2, 2.8, 7.2, cargoMat);
  addSolidBox(-19.5, 8.8, 6.4, 2.6, 2.9, redAwningMat);
  addSolidBox(-19.8, -9.8, 6.2, 2.6, 2.9, cargoMat);
  COVER_POINTS.push([-18.5, -1.5], [-24.5, -1.5], [-19.5, 5.6], [-19.8, -6.5]);

  // South Courtyard Structures
  addAdobeHouse(-11, 29.5, 9.0, 5.4, 5.4, 'north', false);
  addAdobeHouse(11, 29.5, 9.0, 5.4, 5.4, 'north', true);

  // Zone 1 (Center): Market Well / Gazebo
  batchAdd(stoneMat, new THREE.CylinderGeometry(1.9, 2.1, 1.05, 10), 0, 0.52, 0);
  batchAdd(new THREE.MeshStandardMaterial({ color: 0x1b6ca8, roughness: 0.15 }), new THREE.CylinderGeometry(1.5, 1.5, 0.2, 10), 0, 0.9, 0);
  batchAdd(woodMat, new THREE.CylinderGeometry(0.24, 0.26, 5.0, 8), 0, 2.5, 0);
  batchAdd(blueAwningMat, new THREE.ConeGeometry(3.1, 1.35, 6), 0, 5.2, 0);
  COL.push({ x: 0, y: 2.6, z: 0, hw: 1.95, hh: 2.6, hd: 1.95 });

  // Mid-Arena Tactical Cover Crates & Sandstone Pillars
  const crateLayouts: Array<[number, number, number, number, number]> = [
    [-7.8, -6.4, 2.2, 1.75, 2.2],
    [7.8, 6.4, 2.2, 1.75, 2.2],
    [-8.2, 7.6, 2.4, 1.85, 1.8],
    [8.2, -7.6, 2.4, 1.85, 1.8],
    [0, 11.4, 3.6, 1.55, 1.6],
    [0, -11.4, 3.6, 1.55, 1.6],
    [-11.8, 0, 1.8, 2.2, 3.2],
    [11.8, 0, 1.8, 2.2, 3.2],
    [-13.5, 19.5, 2.8, 1.65, 2.0],
    [13.5, 19.5, 2.8, 1.65, 2.0],
    [-13.5, -19.0, 2.6, 1.65, 2.0],
    [13.5, -19.0, 2.6, 1.65, 2.0],
  ];
  crateLayouts.forEach(([x, z, w, h, d]) => {
    addSolidBox(x, z, w, h, d, crateMat);
    COVER_POINTS.push([x - (w / 2 + 1.15), z], [x + (w / 2 + 1.15), z], [x, z - (d / 2 + 1.15)], [x, z + (d / 2 + 1.15)]);
  });

  // Desert Palm Trees around Outer Plaza
  [
    [-13, -21],
    [13, -21],
    [-25, 24],
    [25, 24],
    [-25, -24],
    [25, -24],
  ].forEach(([px, pz]) => {
    for (let s = 0; s < 4; s++) {
      batchAdd(woodMat, new THREE.CylinderGeometry(0.24 - s * 0.03, 0.29 - s * 0.03, 1.25, 6), px + s * 0.14, 0.6 + s * 1.15, pz, 0, 0, -0.1);
    }
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      batchAdd(
        leafMat,
        new THREE.ConeGeometry(0.65, 2.35, 4),
        px + 0.45 + Math.cos(ang) * 0.95,
        4.85,
        pz + Math.sin(ang) * 0.95,
        0,
        -ang,
        -Math.PI / 2.6
      );
    }
    COL.push({ x: px, y: 2.3, z: pz, hw: 0.52, hh: 2.3, hd: 0.52 });
  });

  // Finalize Merged Static Arena Meshes (~10 draw calls total!)
  batchBuckets.forEach((geos, mat) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = mat !== sandMat;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // 4 Neon Jump Pads Launching Players Across Elevated Zones
  const jumpPadRings: THREE.Mesh[] = [];
  const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.22 });
  const padGlowMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.88 });
  SHOOTER_JUMP_PADS.forEach((jp) => {
    const base = mkMesh(new THREE.CylinderGeometry(jp.radius, jp.radius + 0.18, 0.24, 18), padBaseMat, jp.x, 0.12, jp.z);
    base.castShadow = false;
    const ring = mkMesh(new THREE.TorusGeometry(jp.radius * 0.78, 0.09, 8, 22), padGlowMat, jp.x, 0.26, jp.z);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    jumpPadRings.push(ring);
  });

  // Sunset Courtyard PointLights
  [
    [-16, 9, -16],
    [16, 9, 16],
    [0, 8, 0],
  ].forEach(([lx, ly, lz]) => {
    const l = new THREE.PointLight(0xffd7a8, 0.34, 58);
    l.position.set(lx, ly, lz);
    scene.add(l);
  });

  // Spatial Grid for O(1) wall slide + bullet raycast (zero glitches / lag!)
  const grid = new SpatialColliderGrid(COL, 4.5);

  const getFloorY = (x: number, z: number): number => {
    // North elevated sniper deck & approach ramps
    if (z >= -26.6 && z <= -22.4) {
      if (Math.abs(x) <= 8.0) return 2.3;
      if (x < -8.0 && x >= -13.0) return clamp((13.0 + x) / 5.0, 0, 1) * 2.3;
      if (x > 8.0 && x <= 13.0) return clamp((13.0 - x) / 5.0, 0, 1) * 2.3;
    }
    if (Math.hypot(x, z) < 2.25) return 0.2;
    return 0;
  };

  const inC = (x: number, z: number, r: number) =>
    COL.some((c) => Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r);

  const validCoverPoints = COVER_POINTS.filter(
    ([cx, cz]) => !inC(cx, cz, 0.65) && Math.abs(cx) < SHOOTER_ARENA_HALF - 2 && Math.abs(cz) < SHOOTER_ARENA_HALF - 2
  );

  const pushB = (o: { x: number; y: number; z: number }, r: number) => {
    grid.pushCircleOut(o, r, SHOOTER_ARENA_HALF);
  };

  const _tmpNrm = { x: 0, y: 1, z: 0 };
  const wallT = (o: THREE.Vector3, d: THREE.Vector3, mt: number, outNrm?: THREE.Vector3): number => {
    const t = grid.raycastBoxes(o.x, o.y, o.z, d.x, d.y, d.z, mt, _tmpNrm);
    if (outNrm) outNrm.set(_tmpNrm.x, _tmpNrm.y, _tmpNrm.z);
    return t;
  };

  const raySph = (o: THREE.Vector3, d: THREE.Vector3, cx: number, cy: number, cz: number, r: number) => {
    const ox = cx - o.x;
    const oy = cy - o.y;
    const oz = cz - o.z;
    const tc = ox * d.x + oy * d.y + oz * d.z;
    if (tc < 0) return 1e9;
    const d2 = ox * ox + oy * oy + oz * oz - tc * tc;
    return d2 > r * r ? 1e9 : tc - Math.sqrt(r * r - d2);
  };

  const SPN = SHOOTER_WAYPOINTS.map((wp) => [wp.x, wp.z] as [number, number]).filter((p) => !inC(p[0], p[1], 0.85));

  const am = FPS_WEAPONS.map((q) => q.mag);
  const ownedWeapons = new Set<number>([0]);
  let clash = createInitialClashMatch();
  let buyTimeLeft = CS_BUY_DURATION;
  let combatTimeLeft = CS_COMBAT_DURATION;
  let roundEndTimer = 0;
  let zoneRadius = computeSafeZoneRadius(CS_COMBAT_DURATION);
  let shopOpen = false;

  let w = 0;
  let rl = 0;
  let kick = 0;
  let ads = 0;
  let shake = 0;
  let fc = 0;
  let equipT = 0;
  let kills = 0;
  let deaths = 0;
  let streak = 0;
  let overdriveLeft = 0;
  let stepT = 0;
  let bob = 0;
  let hitT = 0;
  let damageFlash = 0;
  let popSeq = 1;
  let hudTimer = 0;
  let ended = false;
  let jumpPadCd = 0;
  let lastZoneWarnAt = -10;

  const pl = {
    x: 0,
    z: 26.5,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    hp: 100,
    armor: 0,
    maxArmor: 80,
    yaw: Math.PI,
    pit: 0,
    alive: true,
    knocked: false,
    bleedHp: 100,
    revivingBotId: null as number | null,
    reviveProgress: 0,
    outsideZone: false,
  };
  const lk = { x: 0, y: 0 };

  // Translucent Glowing Spawn Barriers (Visible during BUY phase)
  const makeBarrierMesh = (zPos: number, colHex: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 5.8),
      new THREE.MeshBasicMaterial({
        color: colHex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    m.position.set(0, 2.9, zPos);
    scene.add(m);
    return m;
  };
  const blueBarrier = makeBarrierMesh(CS_SPAWN_BARRIER_Z, 0x38bdf8);
  const redBarrier = makeBarrierMesh(-CS_SPAWN_BARRIER_Z, 0xff5252);

  // Shrinking Electric Safe Zone Cylinder
  const zoneWallMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const zoneWallMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 24, 36, 1, true), zoneWallMat);
  zoneWallMesh.position.set(0, 12, 0);
  zoneWallMesh.scale.set(zoneRadius, 1, zoneRadius);
  scene.add(zoneWallMesh);

  let vm: THREE.Group | null = null;
  let mf: THREE.Mesh | null = null;
  const _o = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _e = new THREE.Vector3();
  const _hitNrm = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _toBot = new THREE.Vector3();
  const _tip = new THREE.Vector3();
  const _botEye = new THREE.Vector3();
  const _botDir = new THREE.Vector3();
  const _botStart = new THREE.Vector3();
  const _botTarget = new THREE.Vector3();
  const _proj = new THREE.Vector3();
  const _blastCenter = new THREE.Vector3();
  const _covO = new THREE.Vector3();
  const _covD = new THREE.Vector3();
  const _whO = new THREE.Vector3();
  const _whD = new THREE.Vector3();

  const mkVM = (i: number) => {
    if (vm) camera.remove(vm);
    const save = callbacks.getSave();
    const g = new THREE.Group();
    const ws = WEAPON_SKINS[save.wp || 0] ?? WEAPON_SKINS[0];
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x6b4739, roughness: 0.78 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.85 });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
    const gn = buildGun(i, ws, save.wp || 0);
    const key = GKEY[i % GKEY.length];
    const zl = GUN_LEN[key] * GUN_SCALE[key];
    gn.position.set(0, -0.055, -0.02);
    g.add(gn);
    add(new THREE.BoxGeometry(0.085, 0.09, 0.11), gloveMat, 0, -0.12, -0.03);
    add(new THREE.BoxGeometry(0.1, 0.1, 0.42), sleeveMat, 0.06, -0.2, 0.2).rotation.y = 0.2;
    add(new THREE.BoxGeometry(0.085, 0.085, 0.12), gloveMat, -0.02, -0.06, -zl * 0.55);
    add(new THREE.BoxGeometry(0.1, 0.1, 0.42), sleeveMat, -0.12, -0.16, -zl * 0.55 + 0.3).rotation.y = -0.25;
    mf = add(
      new THREE.SphereGeometry(0.08, 8, 6),
      new THREE.MeshBasicMaterial({ color: i === 5 ? 0x00e5ff : 0xffe082 }),
      0,
      0.01,
      -zl - 0.06
    );
    mf.visible = false;
    g.position.set(0.2, -0.2, -0.42);
    camera.add(g);
    vm = g;
  };

  const setW = (i: number) => {
    w = ((i % FPS_WEAPONS.length) + FPS_WEAPONS.length) % FPS_WEAPONS.length;
    rl = 0;
    equipT = 0.22;
    mkVM(w);
  };
  setW(0);

  // 4v4 Clash Squad Fighters: 3 Blue Allies + 4 Red Enemies
  const bots: ClashBot[] = [];
  const dfIdx = callbacks.getSave().df ?? 1;
  const BLUE_SPAWNS: Array<[number, number]> = [
    [-8.5, 25.5],
    [8.5, 25.5],
    [-4.2, 24.2],
  ];
  const RED_SPAWNS: Array<[number, number]> = [
    [-9.5, -24.5],
    [9.5, -24.5],
    [-3.8, -23.5],
    [3.8, -23.5],
  ];
  const BLUE_NAMES = ['فارس النور', 'رائد المدار', 'صقر الأزرق'];
  const BLUE_SKINS = [17, 15, 13];
  const RED_NAMES = ['ساموراي الظل', 'قناص الرمال', 'نينجا الليل', 'ذئب اللهب'];
  const RED_SKINS = [14, 9, 11, 12];
  const ARCH_POOL: BotArchetype[] = ['rusher', 'flanker', 'kiter', 'rusher'];

  const createClashBot = (
    id: number,
    team: ClashTeam,
    nm: string,
    skinIdx: number,
    archetype: BotArchetype,
    wepIdx: number
  ): ClashBot => {
    const g = buildBean(SKINS[skinIdx % SKINS.length], 0, skinIdx % SKINS.length);
    g.scale.set(1.08, 1.24, 1.08);
    const botWeapon = buildGun(wepIdx, WEAPON_SKINS[id % WEAPON_SKINS.length], id % WEAPON_SKINS.length);
    botWeapon.position.set(0.28, 0.84, 0.35);
    botWeapon.scale.setScalar(1.35);
    g.add(botWeapon);

    const ringMat = new THREE.MeshBasicMaterial({
      color: team === 'blue' ? 0x38bdf8 : 0xff3d3d,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.78, 20), ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.06;
    g.add(ringMesh);

    scene.add(g);
    return {
      id,
      team,
      g,
      ringMesh,
      ringMat,
      archetype,
      wepIdx,
      x: 0,
      y: 0,
      z: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      armor: 20,
      alive: true,
      knocked: false,
      bleedHp: 100,
      reviveTargetId: null,
      reviveProgress: 0,
      fc: 0.7 + id * 0.18,
      t: 0,
      koTimer: 0,
      tx: 0,
      tz: 0,
      wsd: id % 2 === 0 ? 1 : -1,
      nm,
      v: 0,
      yaw: team === 'blue' ? Math.PI : 0,
      telegraph: 0,
      hurtAge: 99,
      kills: 0,
      dustCd: 0.2,
      stuckT: 0,
      hopCd: 0,
    };
  };

  for (let i = 0; i < 3; i++) {
    const wepIdx = i === 1 ? 4 : i === 2 ? 1 : 0;
    bots.push(createClashBot(i, 'blue', BLUE_NAMES[i], BLUE_SKINS[i], ARCH_POOL[i], wepIdx));
  }
  for (let i = 0; i < 4; i++) {
    const wepIdx = ARCH_POOL[i] === 'kiter' ? 3 : ARCH_POOL[i] === 'flanker' ? 1 : 4;
    bots.push(createClashBot(10 + i, 'red', RED_NAMES[i], RED_SKINS[i], ARCH_POOL[i], wepIdx));
  }

  // Health & Armor Supply Pickups (refreshed per round)
  const medTex = getMedTex();
  const armorTex = getArmorTex();
  const pickups = [
    { x: -13.5, z: 0.2, kind: 'med' as const },
    { x: 13.5, z: 0.2, kind: 'med' as const },
    { x: 0, z: -13.2, kind: 'armor' as const },
    { x: 0, z: 13.2, kind: 'armor' as const },
  ]
    .filter((p) => !inC(p.x, p.z, 0.8))
    .map((p) => {
      const baseY = getFloorY(p.x, p.z) + 0.72;
      const isArmor = p.kind === 'armor';
      const m = mkMesh(
        new THREE.BoxGeometry(0.64, 0.64, 0.64),
        new THREE.MeshPhysicalMaterial({
          map: isArmor ? armorTex : medTex,
          clearcoat: 0.65,
          roughness: 0.25,
          emissive: isArmor ? 0x0284c7 : 0x00c853,
          emissiveIntensity: 0.35,
        }),
        p.x,
        baseY,
        p.z
      );
      return { ...p, m, baseY, t: 0 };
    });

  // Explosive Red Barrels around Mid Courtyard
  const barrelMat = new THREE.MeshStandardMaterial({ map: getBarrelTex(), roughness: 0.36, metalness: 0.28 });
  const barrelRimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.28 });
  const explosiveBarrels = [
    [-5.2, 3.2],
    [5.8, -5.2],
    [-16.5, -5.5],
    [17.2, 5.5],
    [0, -14.8],
  ].map(([bx, bz]) => {
    const bg = new THREE.Group();
    const by = getFloorY(bx, bz);
    bg.position.set(bx, by, bz);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 12), barrelMat);
    body.position.y = 0.6;
    body.castShadow = true;
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.045, 6, 14), barrelRimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 1.2;
    bg.add(body, topRim);
    scene.add(bg);
    return { g: bg, x: bx, y: by, z: bz, respawnTimer: 0 };
  });

  const startNewRound = () => {
    clash.phase = 'BUY';
    buyTimeLeft = CS_BUY_DURATION;
    combatTimeLeft = CS_COMBAT_DURATION;
    roundEndTimer = 0;
    zoneRadius = computeSafeZoneRadius(CS_COMBAT_DURATION);
    zoneWallMesh.scale.set(zoneRadius, 1, zoneRadius);
    zoneWallMat.color.setHex(0x00e5ff);
    blueBarrier.visible = true;
    redBarrier.visible = true;
    shopOpen = false;

    pl.x = 0;
    pl.z = 26.5;
    pl.y = getFloorY(pl.x, pl.z);
    pl.vx = 0;
    pl.vz = 0;
    pl.vy = 0;
    pl.hp = clash.hp;
    pl.armor = clash.armor;
    pl.yaw = Math.PI;
    pl.pit = 0;
    pl.alive = true;
    pl.knocked = false;
    pl.bleedHp = 100;
    pl.revivingBotId = null;
    pl.reviveProgress = 0;
    pl.outsideZone = false;

    if (clash.primaryWepIdx === 0) {
      ownedWeapons.clear();
      ownedWeapons.add(0);
    } else {
      ownedWeapons.add(clash.primaryWepIdx);
    }
    setW(clash.primaryWepIdx);
    FPS_WEAPONS.forEach((wp, idx) => {
      am[idx] = wp.mag;
    });

    const roundScale = 1 + (clash.round - 1) * 0.04;
    const baseHp = Math.round([90, 104, 120][dfIdx] * roundScale);
    let blueIdx = 0;
    let redIdx = 0;
    bots.forEach((b) => {
      const sp = b.team === 'blue' ? BLUE_SPAWNS[blueIdx++] : RED_SPAWNS[redIdx++];
      b.x = sp[0];
      b.z = sp[1];
      b.y = getFloorY(b.x, b.z);
      b.vy = 0;
      b.maxHp = baseHp;
      b.hp = b.maxHp;
      b.armor = clash.round >= 2 ? 35 : 0;
      b.alive = true;
      b.knocked = false;
      b.bleedHp = 100;
      b.reviveTargetId = null;
      b.reviveProgress = 0;
      b.koTimer = 0;
      b.telegraph = 0;
      b.hurtAge = 99;
      b.stuckT = 0;
      b.yaw = b.team === 'blue' ? Math.PI : 0;
      b.ringMat.color.setHex(b.team === 'blue' ? 0x38bdf8 : 0xff3d3d);
      b.g.visible = true;
      b.g.position.set(b.x, b.y, b.z);
      b.g.rotation.set(0, b.yaw, 0);
      b.g.scale.set(1.08, 1.24, 1.08);
      b.t = 0;
      b.tx = b.x;
      b.tz = b.z;
    });

    pickups.forEach((p) => {
      p.t = 0;
      p.m.visible = true;
    });
    explosiveBarrels.forEach((bar) => {
      bar.respawnTimer = 0;
      bar.g.visible = true;
    });

    callbacks.onBannerMsg(`الجولة ${clash.round}/${CS_WIN_ROUNDS * 2 - 1} · مرحلة الشراء [B]`);
    sfx.whistle();
  };

  const countStanding = (team: ClashTeam): number => {
    let n = 0;
    if (team === 'blue' && pl.alive && !pl.knocked) n++;
    for (let i = 0; i < bots.length; i++) {
      if (bots[i].team === team && bots[i].alive && !bots[i].knocked) n++;
    }
    return n;
  };

  const countAlive = (team: ClashTeam): number => {
    let n = 0;
    if (team === 'blue' && pl.alive) n++;
    for (let i = 0; i < bots.length; i++) {
      if (bots[i].team === team && bots[i].alive) n++;
    }
    return n;
  };

  const projectPop = (worldPos: THREE.Vector3, text: string, color: string) => {
    _proj.copy(worldPos).project(camera);
    if (_proj.z < -1 || _proj.z > 1) return;
    callbacks.onFloatingPop({
      id: popSeq++,
      x: ((_proj.x + 1) / 2) * window.innerWidth,
      y: ((1 - _proj.y) / 2) * window.innerHeight,
      text,
      color,
    });
  };

  const triggerRoundEnd = (winner: ClashTeam, reasonMsg?: string) => {
    if (clash.phase === 'ROUND_END') return;
    clash.phase = 'ROUND_END';
    shopOpen = false;
    roundEndTimer = 2.4;
    if (winner === 'blue') {
      sfx.win();
      callbacks.onBannerMsg(reasonMsg ?? '🏆 فاز الفريق الأزرق بالجولة!');
    } else {
      sfx.clang();
      callbacks.onBannerMsg(reasonMsg ?? '💥 فاز الفريق الأحمر بالجولة!');
    }
  };

  const checkTeamWipe = () => {
    if (clash.phase !== 'COMBAT') return;
    const blueReady = countStanding('blue');
    const redReady = countStanding('red');
    if (redReady === 0) {
      triggerRoundEnd('blue', '🏆 إقصاء كامل للفريق الأحمر!');
    } else if (blueReady === 0) {
      triggerRoundEnd('red', '💥 سقوط جميع أفراد الفريق الأزرق!');
    }
  };

  const eliminateBot = (b: ClashBot, hitPos: THREE.Vector3, byPlayer: boolean, killerBot?: ClashBot) => {
    b.alive = false;
    b.knocked = false;
    b.hp = 0;
    b.koTimer = 0.35;
    b.telegraph = 0;
    if (killerBot) killerBot.kills++;
    if (byPlayer && b.team === 'red') {
      kills++;
      streak++;
      clash.cash += CS_KILL_REWARD;
      callbacks.onChallengeEvent('kill', 1);
      callbacks.onTriggerHitstop(0.038);
      triggerHaptic(0, 0.55, 0.4, 80);
      const tier = computeKillstreakBonus(streak);
      if (streak === 3) {
        sfx.streak();
        callbacks.onBannerMsg(`📡 رادار كشف الأعداء +$${CS_KILL_REWARD}!`);
      } else if (tier.overdrive) {
        overdriveLeft = Math.max(overdriveLeft, 8);
        sfx.streak();
        callbacks.onBannerMsg(`🔥 سلسلة ×${streak} — +$${CS_KILL_REWARD}!`);
      } else {
        callbacks.onBannerMsg(`💀 إقصاء ${b.nm} (+$${CS_KILL_REWARD})`);
      }
      sfx.pickup();
    }
    particles.emit(hitPos.x, hitPos.y, hitPos.z, b.team === 'red' ? 0xff5252 : 0x38bdf8, 18, 8, 14, 0.6, 1.05);
    particles.spawnShockwave(hitPos.x, Math.max(0.2, hitPos.y - 0.5), hitPos.z, b.team === 'red' ? 0xff5252 : 0x38bdf8, 2.6, 0.3);
    checkTeamWipe();
  };

  const dmgBot = (
    b: ClashBot,
    dm: number,
    hs: boolean,
    hitPos: THREE.Vector3,
    byPlayer: boolean,
    killerBot?: ClashBot
  ) => {
    if (!b.alive) return;
    let remaining = dm;
    if (!b.knocked && b.armor > 0) {
      const ab = Math.min(b.armor, Math.ceil(dm * 0.45));
      b.armor -= ab;
      remaining -= ab;
    }
    b.hurtAge = 0;

    if (byPlayer) {
      projectPop(hitPos, (hs ? 'رأس -' : '-') + remaining, hs ? '#ffd740' : '#ffffff');
      particles.spawnImpactBurst(hitPos.x, hitPos.y, hitPos.z, 0, 1, 0, hs ? 0xffd740 : 0xff5252, hs);
      sfx.hit();
      triggerHaptic(0, hs ? 0.45 : 0.25, 0.25, 45);
      hitT = 0.16;
    }

    if (b.knocked) {
      b.bleedHp -= remaining * 1.4;
      if (b.bleedHp <= 0) {
        eliminateBot(b, hitPos, byPlayer, killerBot);
      }
      return;
    }

    b.hp -= remaining;
    if (b.hp <= 0) {
      // Knock down if any teammate is still standing; otherwise instant elimination!
      b.hp = 0;
      b.knocked = true;
      b.bleedHp = 100;
      b.telegraph = 0;
      b.ringMat.color.setHex(0xffca28);
      if (byPlayer) {
        callbacks.onBannerMsg(`⬇️ أسقطت ${b.nm}!`);
      }
      if (countStanding(b.team) === 0) {
        eliminateBot(b, hitPos, byPlayer, killerBot);
      }
    }
  };

  const hurtMe = (dm: number, killerBot?: ClashBot) => {
    if (!pl.alive || clash.phase !== 'COMBAT') return;
    let remaining = dm;
    if (!pl.knocked && pl.armor > 0) {
      const absorbed = Math.min(pl.armor, Math.ceil(dm * 0.55));
      pl.armor -= absorbed;
      remaining -= absorbed;
    }
    damageFlash = 0.48;
    sfx.hit();
    triggerHaptic(0, 0.65, 0.35, 95);
    shake = Math.max(shake, 0.14);

    if (pl.knocked) {
      pl.bleedHp -= remaining;
      if (pl.bleedHp <= 0) {
        pl.alive = false;
        pl.knocked = false;
        deaths++;
        streak = 0;
        overdriveLeft = 0;
        if (killerBot) killerBot.kills++;
        sfx.clang();
        callbacks.onBannerMsg(killerBot ? `أقصاك ${killerBot.nm}!` : 'تم إقصاؤك');
        checkTeamWipe();
      }
      return;
    }

    pl.hp -= remaining;
    if (pl.hp <= 0) {
      pl.hp = 0;
      pl.knocked = true;
      pl.bleedHp = 100;
      pl.revivingBotId = null;
      pl.reviveProgress = 0;
      ads = 0;
      streak = 0;
      overdriveLeft = 0;
      sfx.clang();
      if (countStanding('blue') === 0) {
        pl.alive = false;
        pl.knocked = false;
        deaths++;
        if (killerBot) killerBot.kills++;
        callbacks.onBannerMsg('💥 سقوط جميع أفراد فريقك!');
        checkTeamWipe();
      } else {
        callbacks.onBannerMsg('🆘 سقطت! يقترب فريقك لإنعاشك');
      }
    }
  };

  const cycleOwnedWeapon = (dir: 1 | -1) => {
    const list = Array.from(ownedWeapons).sort((a, b) => a - b);
    if (list.length <= 1) return;
    const pos = Math.max(0, list.indexOf(w));
    const next = list[(pos + dir + list.length) % list.length];
    if (next !== w) setW(next);
  };

  const shoot = () => {
    if (clash.phase !== 'COMBAT' || !pl.alive || pl.knocked) return;
    const q = FPS_WEAPONS[w];
    const ws = WEAPON_SKINS[callbacks.getSave().wp || 0] ?? WEAPON_SKINS[0];
    const dmgBoost = (overdriveLeft > 0 ? 1.25 : 1) * (ws.dmgMul ?? 1);
    const rateBoost = (overdriveLeft > 0 ? 0.8 : 1) / Math.max(0.75, ws.fireRateMul ?? 1);
    const spreadMul = ws.spreadMul ?? 1;

    _o.set(pl.x, pl.y + 1.6, pl.z);
    camera.updateMatrixWorld();
    if (mf) mf.getWorldPosition(_tip);
    else _tip.copy(_o);

    particles.spawnMuzzleFlash(_tip.x, _tip.y, _tip.z, q.splash > 0 ? 0x00e5ff : 0xffe082, 0.78);

    for (let i = 0; i < q.p; i++) {
      _d.set(
        Math.sin(pl.yaw) * Math.cos(pl.pit),
        Math.sin(pl.pit),
        Math.cos(pl.yaw) * Math.cos(pl.pit)
      );
      const k = q.s * spreadMul * (1 - ads * 0.64);
      _d.x += (Math.random() - 0.5) * k * 2;
      _d.y += (Math.random() - 0.5) * k * 2;
      _d.z += (Math.random() - 0.5) * k * 2;
      _d.normalize();

      let tb = wallT(_o, _d, 95, _hitNrm);
      let hb: ClashBot | null = null;
      let hs = false;
      let hitBarrelIdx = -1;
      for (let bi = 0; bi < bots.length; bi++) {
        const b = bots[bi];
        if (!b.alive || b.team === 'blue') continue; // No friendly fire
        const headY = b.knocked ? b.y + 0.7 : b.y + 1.52;
        const bodyY = b.knocked ? b.y + 0.45 : b.y + 0.88;
        const t1 = raySph(_o, _d, b.x, headY, b.z, 0.36);
        const t2 = raySph(_o, _d, b.x, bodyY, b.z, 0.58);
        const t = Math.min(t1, t2);
        if (t < tb) {
          tb = t;
          hb = b;
          hs = t1 <= t2;
        }
      }
      for (let kIdx = 0; kIdx < explosiveBarrels.length; kIdx++) {
        const bar = explosiveBarrels[kIdx];
        if (bar.respawnTimer > 0) continue;
        const tBar = raySph(_o, _d, bar.x, bar.y + 0.62, bar.z, 0.6);
        if (tBar <= tb + 0.15) {
          tb = tBar;
          hb = null;
          hitBarrelIdx = kIdx;
        }
      }
      _e.copy(_o).addScaledVector(_d, tb);
      tracers.spawn(_tip, _e, q.splash > 0 ? 0x00e5ff : 0xffe082, q.splash > 0 ? 0.14 : 0.08);
      if (hitBarrelIdx >= 0) {
        const bar = explosiveBarrels[hitBarrelIdx];
        bar.respawnTimer = 18;
        bar.g.visible = false;
        sfx.bomb();
        triggerHaptic(0, 0.85, 0.6, 180);
        shake = Math.max(shake, 0.3);
        particles.spawnFireball(bar.x, bar.y + 0.9, bar.z, 0xff6d00, 4.2, 0.52);
        particles.spawnShockwave(bar.x, bar.y + 0.16, bar.z, 0xff9100, 6.4, 0.46);
        particles.emit(bar.x, bar.y + 0.85, bar.z, 0x263238, 14, 9, 10, 0.72, 1.35);
        particles.emit(bar.x, bar.y + 0.8, bar.z, 0xff5722, 22, 10, 16, 0.75, 1.35);
        _blastCenter.set(bar.x, bar.y + 0.9, bar.z);
        bots.forEach((b) => {
          if (!b.alive || b.team === 'blue') return;
          const distB = Math.hypot(b.x - bar.x, b.z - bar.z);
          if (distB < 5.2) {
            dmgBot(b, Math.round(108 * (1 - distB / 6.0)), false, _blastCenter, true);
          }
        });
      } else if (hb) {
        dmgBot(hb, Math.round(q.d * dmgBoost * (hs ? 1.9 : 1)), hs, _e, true);
      } else if (tb < 92) {
        particles.spawnDecal(_e.x, _e.y, _e.z, _hitNrm.x, _hitNrm.y, _hitNrm.z, q.splash > 0 ? 1.45 : 1.0);
        particles.spawnImpactBurst(_e.x, _e.y, _e.z, _hitNrm.x, _hitNrm.y, _hitNrm.z, q.splash > 0 ? 0x00e5ff : 0xffd54f, q.splash > 0);
      }
      if (q.splash > 0) {
        particles.spawnShockwave(_e.x, _e.y + 0.1, _e.z, 0x00e5ff, 3.6, 0.28);
        bots.forEach((b) => {
          if (!b.alive || b.team === 'blue' || b === hb) return;
          const dist = Math.hypot(b.x - _e.x, b.z - _e.z);
          if (dist < q.splash) {
            dmgBot(b, Math.round(q.d * 0.72 * dmgBoost), false, _e, true);
          }
        });
      }
    }
    am[w]--;
    kick = 0.09 + q.rc * 2.8;
    pl.pit += q.rc * (1 - ads * 0.42);
    fc = q.r * rateBoost;
    if (mf) {
      mf.visible = true;
      window.setTimeout(() => {
        if (mf) mf.visible = false;
      }, 45);
    }
    sfx.shoot(q.sf);
    triggerHaptic(0, q.sf >= 1 ? 0.42 : 0.2, 0.25, 40);
    shake = Math.max(shake, 0.028);
  };

  const startRl = () => {
    if (rl > 0 || am[w] >= FPS_WEAPONS[w].mag) return;
    rl = FPS_WEAPONS[w].rl * (overdriveLeft > 0 ? 0.72 : 1);
    sfx.reload();
  };

  const findNearestRevivableAlly = (): ClashBot | null => {
    if (!pl.alive || pl.knocked) return null;
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (
        canReviveTeammate(
          { x: pl.x, z: pl.z, hp: pl.hp, knocked: pl.knocked, team: 'blue' },
          { x: b.x, z: b.z, knocked: b.knocked, alive: b.alive, team: b.team }
        )
      ) {
        return b;
      }
    }
    return null;
  };

  const handleClashPurchase = (itemId: string) => {
    clash.hp = pl.hp;
    clash.armor = pl.armor;
    clash.primaryWepIdx = w;
    const res = purchaseClashItem(clash, itemId);
    clash = res.state;
    if (res.ok) {
      pl.hp = clash.hp;
      pl.armor = clash.armor;
      if (itemId !== 'armor' && itemId !== 'medkit') {
        ownedWeapons.add(clash.primaryWepIdx);
        setW(clash.primaryWepIdx);
        am[w] = FPS_WEAPONS[w].mag;
      }
      sfx.pickup();
      callbacks.onBannerMsg(
        itemId === 'armor' ? '🛡️ تم شراء الدرع!' : itemId === 'medkit' ? '💊 تم الشفاء!' : `🔫 تم شراء ${FPS_WEAPONS[w].n}!`
      );
    } else if (res.reason === 'not_buy_phase') {
      callbacks.onBannerMsg('انتهى وقت الشراء!');
    } else if (res.reason === 'insufficient_cash') {
      sfx.clang();
      callbacks.onBannerMsg('الرصيد غير كافٍ!');
    } else if (res.reason === 'full_armor') {
      callbacks.onBannerMsg('الدرع مكتمل!');
    } else if (res.reason === 'full_hp') {
      callbacks.onBannerMsg('الصحة مكتملة!');
    }
  };

  const botShootTarget = (
    b: ClashBot,
    eye: THREE.Vector3,
    dir: THREE.Vector3,
    len: number,
    targetType: 'player' | 'bot',
    targetBot?: ClashBot
  ) => {
    if (targetType === 'player') {
      _botTarget.set(pl.x, pl.y + (pl.knocked ? 0.65 : 1.3), pl.z);
    } else if (targetBot) {
      _botTarget.set(targetBot.x, targetBot.y + (targetBot.knocked ? 0.65 : 1.3), targetBot.z);
    }
    const accBase = b.archetype === 'kiter' ? 0.64 : 0.56;
    const diffBoost = [0.85, 1.0, 1.15][dfIdx];
    const hit = Math.random() < clamp((accBase - len * 0.011) * diffBoost, 0.12, 0.72);
    if (!hit) {
      _botTarget.x += (Math.random() - 0.5) * 2.2;
      _botTarget.y += (Math.random() - 0.5) * 1.1;
      _botTarget.z += (Math.random() - 0.5) * 2.2;
    }
    _botStart.copy(eye).addScaledVector(dir, 0.6);
    const col = b.team === 'blue' ? 0x38bdf8 : b.archetype === 'kiter' ? 0xff1744 : 0xff9100;
    particles.spawnMuzzleFlash(_botStart.x, _botStart.y, _botStart.z, col, 0.48);
    tracers.spawn(_botStart, _botTarget, col, 0.085);
    if (len < 28 && Math.random() < 0.65) sfx.shoot(b.archetype === 'kiter' ? 2 : 0);
    if (hit) {
      const dmg = b.archetype === 'kiter' ? 14 : 8 + ((Math.random() * 5) | 0);
      if (targetType === 'player') {
        hurtMe(dmg, b);
      } else if (targetBot) {
        dmgBot(targetBot, dmg, false, _botTarget, false, b);
      }
    }
  };

  const mx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

  const emitHud = () => {
    const q = FPS_WEAPONS[w];
    const tier = computeKillstreakBonus(streak);
    const revivable = findNearestRevivableAlly();
    const blueAlive = countAlive('blue');
    const redAlive = countAlive('red');
    const shopCatalog: ClashShopHudItem[] = CS_SHOP_WEAPONS.map((sw) => ({
      ...sw,
      owned: ownedWeapons.has(sw.wepIdx),
      equipped: w === sw.wepIdx,
    }));

    const leaderboard = [
      { name: callbacks.getSave().displayName || 'أنت', kills, isPlayer: true },
      ...bots.map((b) => ({ name: b.nm, kills: b.kills, isPlayer: false })),
    ]
      .sort((a, b) => b.kills - a.kills)
      .slice(0, 4);

    callbacks.onHudUpdate({
      mode: 'LONEWOLF',
      kills,
      deaths,
      goal: CS_WIN_ROUNDS,
      timeLeft: clash.phase === 'BUY' ? Math.max(0, Math.ceil(buyTimeLeft)) : Math.max(0, Math.ceil(combatTimeLeft)),
      hp: Math.max(0, Math.round(pl.hp)),
      armor: Math.round(pl.armor),
      maxArmor: pl.maxArmor,
      streak,
      wave: clash.round,
      radarActive: tier.radar,
      overdriveLeft,
      weaponIdx: w,
      weaponName: q.n,
      weaponRole: q.role,
      ammo: am[w],
      maxAmmo: q.mag,
      reloading: rl > 0,
      reloadPct: rl > 0 ? Math.round((1 - rl / q.rl) * 100) : 100,
      ads,
      hitMarkerRed: hitT > 0,
      damageFlash,
      deadTimer: !pl.alive ? Math.max(0.5, roundEndTimer || 2) : 0,
      crosshairScale: 1 + kick * 3 + (1 - ads) * 0.15,
      leaderboard,
      isClashSquad: true,
      round: clash.round,
      maxWins: CS_WIN_ROUNDS,
      blueRounds: clash.blueRounds,
      redRounds: clash.redRounds,
      phase: clash.phase,
      buyTimeLeft: Math.max(0, Math.ceil(buyTimeLeft)),
      blueAlive,
      redAlive,
      cash: clash.cash,
      knocked: pl.knocked,
      bleedPct: Math.max(0, Math.round(pl.bleedHp)),
      revivingPct: Math.round(pl.reviveProgress * 100),
      canReviveName: revivable ? revivable.nm : null,
      zoneRadius: Math.round(zoneRadius),
      outsideZone: pl.outsideZone,
      shopOpen,
      armorCost: CS_ARMOR_COST,
      medkitCost: CS_MEDKIT_COST,
      shopCatalog,
    });
  };

  startNewRound();
  emitHud();

  const findBestCoverPoint = (bx: number, bz: number, threatX: number, threatY: number, threatZ: number): [number, number] | null => {
    let bestPt: [number, number] | null = null;
    let bestScore = -1e9;
    for (let i = 0; i < validCoverPoints.length; i++) {
      const [cx, cz] = validCoverPoints[i];
      if (Math.hypot(cx, cz) > zoneRadius - 2) continue;
      const distBot = Math.hypot(cx - bx, cz - bz);
      if (distBot > 16) continue;
      _covO.set(cx, 1.35, cz);
      _covD.set(threatX - cx, threatY + 1.3 - 1.35, threatZ - cz);
      const len = _covD.length() || 1;
      _covD.divideScalar(len);
      const occluded = wallT(_covO, _covD, len) < len - 0.5;
      const score = (occluded ? 20 : 0) - distBot * 1.25;
      if (score > bestScore) {
        bestScore = score;
        bestPt = [cx, cz];
      }
    }
    return bestPt;
  };

  return {
    update(dt, t, simDt) {
      if (ended) return;

      damageFlash = Math.max(0, damageFlash - dt * 1.8);
      if (hitT > 0) hitT = Math.max(0, hitT - dt);
      if (jumpPadCd > 0) jumpPadCd = Math.max(0, jumpPadCd - dt);

      jumpPadRings.forEach((ring, idx) => {
        ring.position.y = 0.26 + Math.sin(t * 5 + idx) * 0.06;
        ring.scale.setScalar(0.95 + Math.sin(t * 4 + idx) * 0.08);
      });

      // Handle Buy Shop Toggle & Purchases cleanly
      if (input.justPressed.toggleShop || input.keys.KeyB) {
        if (input.justPressed.toggleShop) {
          if (clash.phase === 'BUY') {
            shopOpen = !shopOpen;
            if (shopOpen && document.pointerLockElement) document.exitPointerLock();
            sfx.click();
          } else {
            callbacks.onBannerMsg('الشراء متاح في مرحلة التحضير فقط!');
          }
        }
      }
      if (input.justPressed.buyItem) {
        handleClashPurchase(input.justPressed.buyItem);
      }

      const ctrlCfg = callbacks.getSave().controllerCfg ?? DEFAULT_CONTROLLER_CFG;
      let sn = (callbacks.getSave().sens ?? 1) * (1 - ads * 0.55);
      lk.x += shopOpen ? 0 : input.lookDx;
      lk.y += shopOpen ? 0 : input.lookDy;
      const ax = lk.x * Math.min(1, dt * 25);
      const ay = lk.y * Math.min(1, dt * 25);
      lk.x -= ax;
      lk.y -= ay;

      const padAimMag = Math.hypot(input.aimX, input.aimY);
      const isTouchCapable =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);

      if (
        !shopOpen &&
        (isTouchCapable || (input.controllerActive && ctrlCfg.aimAssist)) &&
        (Math.abs(ax) > 0.01 || Math.abs(ay) > 0.01 || padAimMag > 0.01)
      ) {
        _camFwd.set(
          Math.sin(pl.yaw) * Math.cos(pl.pit),
          Math.sin(pl.pit),
          Math.cos(pl.yaw) * Math.cos(pl.pit)
        );
        for (let bi = 0; bi < bots.length; bi++) {
          const b = bots[bi];
          if (!b.alive || b.team === 'blue') continue;
          _toBot.set(b.x - pl.x, b.y + 1.15 - (pl.y + 1.6), b.z - pl.z);
          const dBot = _toBot.length();
          if (dBot > 1 && dBot < 46) {
            _toBot.divideScalar(dBot);
            if (_camFwd.dot(_toBot) > 0.9945) {
              sn *= padAimMag > 0.01 ? 0.62 : 0.78;
              break;
            }
          }
        }
      }

      if (!shopOpen) {
        pl.yaw -= ax * 0.006 * sn + input.aimX * 2.85 * sn * dt;
        pl.pit = clamp(pl.pit - ay * 0.004 * sn - input.aimY * 1.95 * sn * dt, -1.3, 1.3);
      }

      if (simDt <= 0) return;

      if (equipT > 0) equipT = Math.max(0, equipT - simDt);
      if (overdriveLeft > 0) overdriveLeft = Math.max(0, overdriveLeft - simDt);

      // Phase Progression (BUY -> COMBAT -> ROUND_END)
      if (clash.phase === 'BUY') {
        buyTimeLeft -= simDt;
        if (buyTimeLeft <= 0) {
          clash.phase = 'COMBAT';
          shopOpen = false;
          blueBarrier.visible = false;
          redBarrier.visible = false;
          sfx.whistle();
          callbacks.onBannerMsg(`⚔️ الجولة ${clash.round} — اشتباك!`);
        }
      } else if (clash.phase === 'COMBAT') {
        combatTimeLeft -= simDt;
        zoneRadius = computeSafeZoneRadius(combatTimeLeft);
        zoneWallMesh.scale.set(zoneRadius, 1, zoneRadius);
        const shrinking = combatTimeLeft < 37.5;
        zoneWallMat.color.setHex(shrinking ? 0xff5252 : 0x00e5ff);
        zoneWallMat.opacity = shrinking ? 0.24 + Math.sin(t * 7) * 0.06 : 0.16;

        if (combatTimeLeft <= 0) {
          const blueAlive = countAlive('blue');
          const redAlive = countAlive('red');
          triggerRoundEnd(
            blueAlive >= redAlive ? 'blue' : 'red',
            blueAlive >= redAlive ? '⏱️ انتهى الوقت — فاز الأزرق!' : '⏱️ انتهى الوقت — فاز الأحمر!'
          );
        }
      } else if (clash.phase === 'ROUND_END') {
        roundEndTimer -= simDt;
        if (roundEndTimer <= 0) {
          const lastWinner: ClashTeam =
            countStanding('red') === 0 || (combatTimeLeft <= 0 && countAlive('blue') >= countAlive('red'))
              ? 'blue'
              : 'red';
          clash.hp = pl.hp;
          clash.armor = pl.armor;
          clash.primaryWepIdx = w;
          const res = resolveClashRoundEnd(clash, lastWinner, pl.alive);
          clash = res.state;
          if (res.matchOver) {
            ended = true;
            const win = res.matchWinner === 'blue';
            if (win) sfx.win();
            callbacks.onMatchEnd({
              mode: 'LONEWOLF',
              won: win,
              title: win ? `انتصار كلاش سكواد ${clash.blueRounds}-${clash.redRounds}!` : `هزيمة كلاش سكواد ${clash.blueRounds}-${clash.redRounds}`,
              coins: 35 + kills * 12 + clash.blueRounds * 15 + (win ? 55 : 0),
              gems: win ? 3 : 0,
              metrics: [
                { label: 'النتيجة', value: `${clash.blueRounds} - ${clash.redRounds}` },
                { label: 'عمليات القضاء', value: `${kills}` },
                { label: 'السقوط', value: `${deaths}` },
              ],
            });
            return;
          }
          startNewRound();
        }
      }

      // Player Movement, Safe Zone Damage, Shooting & Teammate Reviving
      if (pl.alive) {
        if (clash.phase === 'COMBAT') {
          if (pl.knocked) {
            pl.bleedHp -= CS_BLEED_DPS * simDt;
            if (pl.bleedHp <= 0) {
              pl.alive = false;
              pl.knocked = false;
              deaths++;
              streak = 0;
              sfx.clang();
              callbacks.onBannerMsg('💀 نفد وقت الإنعاش!');
              checkTeamWipe();
            }
          }
          const zRes = applySafeZoneDamage(
            pl.knocked ? pl.bleedHp : pl.hp,
            Math.hypot(pl.x, pl.z),
            zoneRadius,
            simDt
          );
          pl.outsideZone = zRes.outsideZone;
          if (zRes.outsideZone) {
            if (pl.knocked) pl.bleedHp = zRes.hp;
            else pl.hp = zRes.hp;
            damageFlash = Math.max(damageFlash, 0.28);
            if (t - lastZoneWarnAt > 2.2) {
              lastZoneWarnAt = t;
              callbacks.onBannerMsg('⚠️ خارج المنطقة الآمنة! عد إلى الداخل');
            }
            if (zRes.hp <= 0) {
              hurtMe(999);
            }
          }
        } else {
          pl.outsideZone = false;
        }

        const revTarget = findNearestRevivableAlly();
        const wantRevive = Boolean(
          revTarget &&
            clash.phase === 'COMBAT' &&
            (input.held.revive || input.keys.KeyF || input.keys.KeyE || input.held.E)
        );
        if (wantRevive && revTarget) {
          if (pl.revivingBotId !== revTarget.id) {
            pl.revivingBotId = revTarget.id;
            pl.reviveProgress = 0;
          }
          pl.reviveProgress += simDt / CS_REVIVE_DURATION;
          if (pl.reviveProgress >= 1) {
            revTarget.knocked = false;
            revTarget.hp = CS_REVIVE_HP;
            revTarget.bleedHp = 100;
            revTarget.ringMat.color.setHex(0x38bdf8);
            pl.revivingBotId = null;
            pl.reviveProgress = 0;
            clash.cash += 100;
            sfx.pickup();
            callbacks.onBannerMsg(`💚 أنعشت ${revTarget.nm} (+$100)!`);
          }
        } else {
          pl.revivingBotId = null;
          pl.reviveProgress = 0;
        }

        let ix = shopOpen
          ? 0
          : input.joyX +
            input.padJoyX +
            (input.keys.KeyD || input.keys.ArrowRight || input.held.R ? 1 : 0) -
            (input.keys.KeyA || input.keys.ArrowLeft || input.held.L ? 1 : 0);
        let iy = shopOpen
          ? 0
          : input.joyY +
            input.padJoyY +
            (input.keys.KeyW || input.keys.ArrowUp ? 1 : 0) -
            (input.keys.KeyS || input.keys.ArrowDown ? 1 : 0);
        const il = Math.hypot(ix, iy);
        if (il > 1) {
          ix /= il;
          iy /= il;
        }
        const fx = Math.sin(pl.yaw);
        const fz = Math.cos(pl.yaw);
        const rx = -Math.cos(pl.yaw);
        const rz = Math.sin(pl.yaw);
        const sp = pl.knocked ? 2.4 : (overdriveLeft > 0 ? 8.8 : 6.9) * (1 - ads * 0.38);
        pl.x += ((rx * ix + fx * iy) * sp + pl.vx) * simDt;
        pl.z += ((rz * ix + fz * iy) * sp + pl.vz) * simDt;
        pl.vx *= Math.exp(-3.5 * simDt);
        pl.vz *= Math.exp(-3.5 * simDt);
        pushB(pl, 0.72);
        if (clash.phase === 'BUY') {
          pl.z = Math.max(CS_SPAWN_BARRIER_Z + 0.9, pl.z);
        }

        const groundY = getFloorY(pl.x, pl.z);
        if (!pl.knocked && jumpPadCd <= 0) {
          const hitPad = resolveJumpPadHit(pl);
          if (hitPad && pl.y <= groundY + 0.5) {
            jumpPadCd = 0.7;
            pl.vy = hitPad.boostY;
            pl.vx = hitPad.dirX * hitPad.boostHoriz;
            pl.vz = hitPad.dirZ * hitPad.boostHoriz;
            sfx.jumpPad();
            triggerHaptic(0, 0.5, 0.5, 110);
            particles.spawnShockwave(hitPad.x, 0.3, hitPad.z, 0x00e5ff, 3.2, 0.34);
          }
        }
        if (!pl.knocked && !shopOpen && input.justPressed.A && pl.y <= groundY + 0.06) {
          pl.vy = 6.9;
          sfx.jump();
        }
        pl.vy -= 18.5 * simDt;
        pl.y = Math.max(groundY, pl.y + pl.vy * simDt);
        if (pl.y <= groundY + 0.001) pl.vy = 0;

        if (!pl.knocked && il > 0.1 && pl.y <= groundY + 0.05) {
          stepT += simDt;
          bob += simDt * (overdriveLeft > 0 ? 11.5 : 9.2);
          if (stepT > 0.34) {
            stepT = 0;
            sfx.step();
          }
        }

        if (!pl.knocked) {
          if (
            input.justPressed.weaponIdx !== null &&
            input.justPressed.weaponIdx < FPS_WEAPONS.length &&
            ownedWeapons.has(input.justPressed.weaponIdx)
          ) {
            setW(input.justPressed.weaponIdx);
          } else if (input.justPressed.D) {
            cycleOwnedWeapon(1);
          } else if (input.justPressed.prevWeapon) {
            cycleOwnedWeapon(-1);
          }
          if (!wantRevive && (input.justPressed.E || input.keys.KeyR) && rl <= 0) startRl();
          if (rl > 0) {
            rl -= simDt;
            if (rl <= 0) am[w] = FPS_WEAPONS[w].mag;
          } else if (am[w] <= 0) {
            startRl();
          }
          fc -= simDt;
          if (!shopOpen && !wantRevive && input.held.B && rl <= 0 && fc <= 0 && am[w] > 0) shoot();
        }
      }

      // Camera: First-Person when alive, low crawl when knocked, spectate nearest alive Blue ally if eliminated
      ads += ((input.held.C && pl.alive && !pl.knocked && !shopOpen ? 1 : 0) - ads) * Math.min(1, simDt * 10);
      const fv = 75 - ads * (75 - FPS_WEAPONS[w].zm);
      if (Math.abs(camera.fov - fv) > 0.1) {
        camera.fov = fv;
        camera.updateProjectionMatrix();
      }
      kick = Math.max(0, kick - simDt * 3);
      if (pl.alive) {
        const eyeH = pl.knocked ? 0.72 : 1.6;
        camera.position.set(pl.x, pl.y + eyeH + Math.sin(bob) * 0.04, pl.z);
        if (shake > 0) {
          shake = Math.max(0, shake - simDt);
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
        }
        camera.rotation.set(pl.pit + kick * 0.1, pl.yaw + Math.PI, pl.knocked ? 0.16 : 0);
      } else {
        const specTarget = bots.find((b) => b.team === 'blue' && b.alive && !b.knocked) || bots.find((b) => b.alive);
        if (specTarget) {
          camera.position.lerp(
            _camFwd.set(
              specTarget.x - Math.sin(specTarget.yaw) * 4.2,
              specTarget.y + 3.2,
              specTarget.z - Math.cos(specTarget.yaw) * 4.2
            ),
            Math.min(1, dt * 6)
          );
          camera.lookAt(specTarget.x, specTarget.y + 1.2, specTarget.z);
        }
      }

      if (vm) {
        vm.visible = pl.alive && !pl.knocked && !(ads > 0.85 && w === 3);
        const swayX = clamp(-ax * 0.0025, -0.028, 0.028);
        const swayY = clamp(ay * 0.002, -0.022, 0.022);
        const equipDrop = equipT > 0 ? Math.sin((equipT / 0.22) * Math.PI * 0.5) * 0.18 : 0;
        vm.position.set(
          0.2 - ads * 0.2 + Math.sin(bob) * 0.01 + swayX,
          -0.2 + ads * 0.045 - (rl > 0 ? 0.14 : 0) - equipDrop + Math.sin(bob * 2) * 0.008 + swayY,
          -0.42 + ads * 0.1 + kick * 0.1
        );
        vm.rotation.set(kick * 0.5 - (rl > 0 ? 0.6 : 0) - equipDrop * 1.8 + swayY * 1.4, -swayX * 1.8, Math.sin(bob) * 0.02);
      }

      explosiveBarrels.forEach((bar) => {
        if (bar.respawnTimer > 0) {
          bar.respawnTimer -= simDt;
          if (bar.respawnTimer <= 0) bar.g.visible = true;
        }
      });

      let activeRedAttackers = bots.filter((b) => b.team === 'red' && b.alive && !b.knocked && b.telegraph > 0).length;

      // Update all 7 Clash Squad Bots (3 Blue Allies + 4 Red Enemies)
      bots.forEach((b) => {
        if (!b.alive) {
          if (b.koTimer > 0) {
            b.koTimer -= simDt;
            const p = clamp(1 - b.koTimer / 0.35, 0, 1);
            b.g.rotation.x = -p * 1.45;
            b.g.position.y = b.y - p * 0.25;
            b.g.scale.set(1.08 * (1 - p * 0.35), 1.24 * (1 - p * 0.35), 1.08 * (1 - p * 0.35));
            if (b.koTimer <= 0) b.g.visible = false;
          }
          return;
        }

        b.hurtAge += simDt;
        if (b.hopCd > 0) b.hopCd -= simDt;

        // During BUY phase: stay behind team barrier and patrol lightly
        if (clash.phase === 'BUY') {
          const roamX = b.x + Math.sin(t * 1.5 + b.id) * 0.015;
          b.x = clamp(roamX, -22, 22);
          b.y = getFloorY(b.x, b.z);
          b.g.position.set(b.x, b.y, b.z);
          b.g.rotation.set(0, b.team === 'blue' ? Math.PI : 0, 0);
          animateBean(b.g, 0.12, false, t + b.id);
          return;
        }

        // Safe Zone damage tick for bots
        if (clash.phase === 'COMBAT') {
          const zBot = applySafeZoneDamage(
            b.knocked ? b.bleedHp : b.hp,
            Math.hypot(b.x, b.z),
            zoneRadius,
            simDt
          );
          if (zBot.outsideZone) {
            if (b.knocked) b.bleedHp = zBot.hp;
            else b.hp = zBot.hp;
            if (zBot.hp <= 0) {
              if (b.knocked) {
                eliminateBot(b, _botEye.set(b.x, b.y + 0.8, b.z), false);
                return;
              }
              b.knocked = true;
              b.bleedHp = 100;
              b.ringMat.color.setHex(0xffca28);
            }
          }
        }

        // Knocked state (crawl slowly + bleed out)
        if (b.knocked) {
          b.bleedHp -= CS_BLEED_DPS * simDt;
          if (b.bleedHp <= 0) {
            eliminateBot(b, _botEye.set(b.x, b.y + 0.6, b.z), false);
            return;
          }
          b.g.position.set(b.x, b.y, b.z);
          b.g.scale.set(1.12, 0.56, 1.12);
          b.g.rotation.set(0.45, b.yaw, 0);
          b.ringMesh.scale.setScalar(1 + Math.sin(t * 9) * 0.18);
          return;
        }

        b.ringMesh.scale.setScalar(1);
        b.g.scale.set(1.08, 1.24, 1.08);
        b.g.rotation.x = 0;

        // Check if a teammate needs reviving nearby!
        let rescueBot: ClashBot | null = null;
        let rescuePlayer = false;
        let bestRescueDist = 14;
        if (b.team === 'blue' && pl.alive && pl.knocked) {
          const dp = Math.hypot(pl.x - b.x, pl.z - b.z);
          if (dp < bestRescueDist) {
            bestRescueDist = dp;
            rescuePlayer = true;
          }
        }
        for (let ti = 0; ti < bots.length; ti++) {
          const mate = bots[ti];
          if (mate === b || mate.team !== b.team || !mate.alive || !mate.knocked) continue;
          const dm = Math.hypot(mate.x - b.x, mate.z - b.z);
          if (dm < bestRescueDist) {
            bestRescueDist = dm;
            rescueBot = mate;
            rescuePlayer = false;
          }
        }

        if (rescuePlayer && bestRescueDist <= 3.0) {
          b.reviveProgress += simDt / CS_REVIVE_DURATION;
          b.yaw += wrapAngle(Math.atan2(pl.x - b.x, pl.z - b.z) - b.yaw) * Math.min(1, simDt * 9);
          b.g.rotation.y = b.yaw;
          animateBean(b.g, 0, false, t + b.id);
          if (b.reviveProgress >= 1) {
            pl.knocked = false;
            pl.hp = CS_REVIVE_HP;
            pl.bleedHp = 100;
            b.reviveProgress = 0;
            sfx.pickup();
            callbacks.onBannerMsg(`💚 أنعشك ${b.nm}!`);
          }
          return;
        }
        if (rescueBot && bestRescueDist <= 3.0) {
          b.reviveProgress += simDt / CS_REVIVE_DURATION;
          b.yaw += wrapAngle(Math.atan2(rescueBot.x - b.x, rescueBot.z - b.z) - b.yaw) * Math.min(1, simDt * 9);
          b.g.rotation.y = b.yaw;
          animateBean(b.g, 0, false, t + b.id);
          if (b.reviveProgress >= 1) {
            rescueBot.knocked = false;
            rescueBot.hp = CS_REVIVE_HP;
            rescueBot.bleedHp = 100;
            rescueBot.ringMat.color.setHex(rescueBot.team === 'blue' ? 0x38bdf8 : 0xff3d3d);
            b.reviveProgress = 0;
          }
          return;
        }
        b.reviveProgress = 0;

        // Pick closest enemy target (standing targets prioritized over knocked)
        let tgtType: 'player' | 'bot' | null = null;
        let tgtBot: ClashBot | undefined;
        let tgtX = 0;
        let tgtY = 0;
        let tgtZ = 0;
        let tgtScore = 1e9;

        if (b.team === 'red' && pl.alive) {
          const dp = Math.hypot(pl.x - b.x, pl.z - b.z) + (pl.knocked ? 12 : 0);
          if (dp < tgtScore) {
            tgtScore = dp;
            tgtType = 'player';
            tgtX = pl.x;
            tgtY = pl.y;
            tgtZ = pl.z;
          }
        }
        for (let ei = 0; ei < bots.length; ei++) {
          const opp = bots[ei];
          if (opp.team === b.team || !opp.alive) continue;
          const distOpp = Math.hypot(opp.x - b.x, opp.z - b.z) + (opp.knocked ? 12 : 0);
          if (distOpp < tgtScore) {
            tgtScore = distOpp;
            tgtType = 'bot';
            tgtBot = opp;
            tgtX = opp.x;
            tgtY = opp.y;
            tgtZ = opp.z;
          }
        }

        if (!tgtType) return;

        const dx = tgtX - b.x;
        const dz = tgtZ - b.z;
        const dd = Math.hypot(dx, dz) || 1;
        _botEye.set(b.x, b.y + 1.45, b.z);
        _botDir.set(dx, tgtY + 1.25 - (b.y + 1.45), dz);
        const len = _botDir.length() || 1;
        _botDir.divideScalar(len);
        const see = clash.phase === 'COMBAT' && len < 42 && wallT(_botEye, _botDir, len) >= len - 0.35;

        if (b.telegraph > 0) {
          b.telegraph -= simDt;
          if (b.telegraph <= 0 && see) {
            botShootTarget(b, _botEye, _botDir, len, tgtType, tgtBot);
          }
        }

        const outsideSafe = Math.hypot(b.x, b.z) > zoneRadius - 2.5;
        const decision = chooseBotTacticalAction({
          hp: b.hp,
          maxHp: b.maxHp,
          distToPlayer: len,
          canSeePlayer: see,
          elapsedSinceHurt: b.hurtAge,
          archetype: b.archetype,
        });

        let mxv = 0;
        let mzv = 0;
        b.t -= simDt;
        if (b.t <= 0) {
          b.t = 0.65 + Math.random() * 0.7;
          b.wsd = Math.random() < 0.5 ? -1 : 1;
          if (outsideSafe) {
            const navCenter = findNextNavTarget(b.x, b.z, 0, 0);
            b.tx = navCenter.x;
            b.tz = navCenter.z;
          } else if (rescuePlayer) {
            const nav = findNextNavTarget(b.x, b.z, pl.x, pl.z);
            b.tx = nav.x;
            b.tz = nav.z;
          } else if (rescueBot) {
            const nav = findNextNavTarget(b.x, b.z, rescueBot.x, rescueBot.z);
            b.tx = nav.x;
            b.tz = nav.z;
          } else if (decision === 'cover') {
            const cp = findBestCoverPoint(b.x, b.z, tgtX, tgtY, tgtZ);
            if (cp) {
              b.tx = cp[0];
              b.tz = cp[1];
            } else {
              const nav = findNextNavTarget(b.x, b.z, 0, 0);
              b.tx = nav.x;
              b.tz = nav.z;
            }
          } else if (!see) {
            const goalX = b.archetype === 'flanker' ? tgtX + b.wsd * 10 : tgtX;
            const goalZ = b.archetype === 'flanker' ? tgtZ - b.wsd * 10 : tgtZ;
            const nav = findNextNavTarget(b.x, b.z, goalX, goalZ);
            b.tx = nav.x;
            b.tz = nav.z;
          }
        }

        let targetYaw = b.yaw;
        const speedBoost = 1.05;
        if (outsideSafe || rescuePlayer || rescueBot || decision === 'cover') {
          const destX = rescuePlayer ? pl.x : rescueBot ? rescueBot.x : b.tx;
          const destZ = rescuePlayer ? pl.z : rescueBot ? rescueBot.z : b.tz;
          const wx = destX - b.x;
          const wz = destZ - b.z;
          const wd = Math.hypot(wx, wz) || 1;
          mxv = (wx / wd) * 4.9 * speedBoost;
          mzv = (wz / wd) * 4.9 * speedBoost;
          targetYaw = see && !outsideSafe ? Math.atan2(dx, dz) : Math.atan2(wx, wz);
        } else if (see) {
          if (decision === 'retreat') {
            mxv = -(dx / dd) * 3.8 - (dz / dd) * b.wsd * 2.9;
            mzv = -(dz / dd) * 3.8 + (dx / dd) * b.wsd * 2.9;
          } else if (decision === 'flank') {
            mxv = (dx / dd) * 2.2 - (dz / dd) * b.wsd * 4.3;
            mzv = (dz / dd) * 2.2 + (dx / dd) * b.wsd * 4.3;
          } else if (decision === 'advance') {
            mxv = (dx / dd) * 4.5 - (dz / dd) * b.wsd * 2.1;
            mzv = (dz / dd) * 4.5 + (dx / dd) * b.wsd * 2.1;
          } else {
            mxv = -(dz / dd) * b.wsd * 3.9;
            mzv = (dx / dd) * b.wsd * 3.9;
          }
          mxv *= speedBoost;
          mzv *= speedBoost;
          targetYaw = Math.atan2(dx, dz);
          b.fc -= simDt;
          if (b.fc <= 0 && b.telegraph <= 0) {
            if (b.team === 'blue' || activeRedAttackers < 2) {
              if (b.team === 'red') activeRedAttackers++;
              b.telegraph = b.archetype === 'kiter' ? 0.38 : 0.24;
              b.fc = b.archetype === 'kiter' ? 1.35 : 0.65 + Math.random() * 0.45;
            } else {
              b.fc = 0.25;
            }
          }
        } else {
          const wx = b.tx - b.x;
          const wz = b.tz - b.z;
          const wd = Math.hypot(wx, wz) || 1;
          if (wd < 2.2) b.t = 0;
          mxv = (wx / wd) * 4.4 * speedBoost;
          mzv = (wz / wd) * 4.4 * speedBoost;
          targetYaw = Math.atan2(wx, wz);
        }

        // Whisker Obstacle Steering
        const mLen = Math.hypot(mxv, mzv);
        if (mLen > 0.5) {
          _whO.set(b.x, b.y + 0.9, b.z);
          _whD.set(mxv / mLen, 0, mzv / mLen);
          const aheadT = wallT(_whO, _whD, 2.2);
          if (aheadT < 2.1) {
            const perpX = -_whD.z * b.wsd * 4.2;
            const perpZ = _whD.x * b.wsd * 4.2;
            mxv = mxv * 0.35 + perpX;
            mzv = mzv * 0.35 + perpZ;
          }
        }

        b.yaw += wrapAngle(targetYaw - b.yaw) * Math.min(1, simDt * 9);
        const ox = b.x;
        const oz = b.z;
        b.x += mxv * simDt;
        b.z += mzv * simDt;
        pushB(b, 0.56);
        b.y = getFloorY(b.x, b.z);
        b.v = Math.hypot(b.x - ox, b.z - oz) / Math.max(simDt, 0.001);

        if (mLen > 1 && b.v < 0.85) {
          b.stuckT += simDt;
          if (b.stuckT > 0.45) {
            b.stuckT = 0;
            b.wsd = -b.wsd;
            b.t = 0;
            const randomWp = SHOOTER_WAYPOINTS[(Math.random() * SHOOTER_WAYPOINTS.length) | 0];
            b.tx = randomWp.x;
            b.tz = randomWp.z;
          }
        } else {
          b.stuckT = 0;
        }

        b.dustCd -= simDt;
        if (b.v > 2.0 && b.dustCd <= 0) {
          b.dustCd = 0.28;
          particles.emit(b.x, b.y + 0.12, b.z, 0xd8a86a, 1, 2.2, 4, 0.34, 0.72);
        }
        b.g.position.set(b.x, b.y, b.z);
        b.g.rotation.y = b.yaw;
        animateBean(b.g, b.v > 1 ? 1 : 0, false, t + b.id);
      });

      pickups.forEach((p) => {
        p.m.rotation.y += simDt * 2.2;
        p.m.position.y = p.baseY + Math.sin(t * 3 + p.x) * 0.12;
        if (p.t > 0) {
          p.t -= simDt;
          p.m.visible = p.t <= 0;
        } else if (pl.alive && !pl.knocked && Math.hypot(pl.x - p.x, pl.z - p.z) < 1.35) {
          if (p.kind === 'med' && pl.hp < 100) {
            pl.hp = Math.min(100, pl.hp + 45);
            p.t = 12;
            p.m.visible = false;
            sfx.pickup();
            callbacks.onBannerMsg('+45 صحة');
          } else if (p.kind === 'armor' && pl.armor < pl.maxArmor) {
            pl.armor = Math.min(pl.maxArmor, pl.armor + 45);
            p.t = 14;
            p.m.visible = false;
            sfx.pickup();
            callbacks.onBannerMsg('🛡️ +45 درع تكتيكي');
          }
        }
      });

      if (mx && minimapCanvas) {
        const mw = minimapCanvas.width || 104;
        const mh = minimapCanvas.height || 78;
        const cxM = mw * 0.5;
        const cyM = mh * 0.5;
        const sX = mw / 74;
        const sZ = mh / 74;
        mx.clearRect(0, 0, mw, mh);
        mx.fillStyle = 'rgba(14,18,34,.88)';
        mx.fillRect(0, 0, mw, mh);

        mx.fillStyle = 'rgba(225,160,96,.58)';
        for (let i = 0; i < COL.length; i++) {
          const c = COL[i];
          mx.fillRect(
            cxM + (c.x - c.hw) * sX,
            cyM + (c.z - c.hd) * sZ,
            Math.max(1.5, c.hw * 2 * sX),
            Math.max(1.5, c.hd * 2 * sZ)
          );
        }

        // Shrinking Safe Zone Ring on Minimap
        mx.strokeStyle = combatTimeLeft < 37.5 ? 'rgba(255, 82, 82, 0.85)' : 'rgba(0, 229, 255, 0.78)';
        mx.lineWidth = 1.4;
        mx.beginPath();
        mx.arc(cxM, cyM, Math.max(4, zoneRadius * sX), 0, Math.PI * 2);
        mx.stroke();

        const radarOn = streak >= 3;
        bots.forEach((b) => {
          if (!b.alive) return;
          const bx = cxM + b.x * sX;
          const bz = cyM + b.z * sZ;
          if (b.team === 'red' && !radarOn && Math.hypot(b.x - pl.x, b.z - pl.z) > 26 && b.hurtAge > 2.5) {
            return;
          }
          mx.fillStyle = b.knocked ? '#ffca28' : b.team === 'blue' ? '#38bdf8' : '#ff3d3d';
          mx.beginPath();
          mx.arc(bx, bz, b.knocked ? 2.2 : 2.8, 0, Math.PI * 2);
          mx.fill();
        });

        if (pl.alive) {
          const pxM = cxM + pl.x * sX;
          const pzM = cyM + pl.z * sZ;
          mx.fillStyle = pl.knocked ? '#ffca28' : '#4ade80';
          mx.beginPath();
          mx.arc(pxM, pzM, 3.6, 0, Math.PI * 2);
          mx.fill();
          mx.strokeStyle = '#ffffff';
          mx.beginPath();
          mx.moveTo(pxM, pzM);
          mx.lineTo(pxM + Math.sin(pl.yaw) * 7, pzM + Math.cos(pl.yaw) * 7);
          mx.stroke();
        }
      }

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        emitHud();
      }
    },
  };
}
