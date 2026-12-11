import * as THREE from 'three';
import {
  finishOrLeaveSoccerRoom,
  pushGuestRoomInput,
  pushHostRoomState,
  SoccerP2PChannel,
  subscribeSoccerRoom,
  type OnlineGuestInputPayload,
  type OnlineSoccerStatePayload,
} from '../../firebase/soccerOnline';
import { SnapshotBuffer } from '../soccerNet';
import { sfx } from '../audio';
import { animateBean, buildBean, type BeanRig } from '../meshes';
import {
  chooseSoccerAiAction,
  clamp,
  computeSoccerShotVector,
  computeSoccerStreakBonus,
  resolveSoccerGoal,
  SKINS,
  SOCCER_QUICK_CHATS,
  stepBallMagnusSpin,
  stepIceFreeze,
  TRAIL_COLORS,
  type SoccerAiPersonality,
  type SoccerArenaTheme,
  type SoccerQuickChatId,
  type SoccerSuperType,
} from '../rules';
import { createContactShadowTexture, createBallTexture, createSkyDome, getTextureMaxAnisotropy, makeCanvasTexture } from '../textures';
import { type MatchResultPayload, type ModeBuilderContext, type ModeController } from './types';

interface SoccerPlayer {
  g: THREE.Group;
  x: number;
  y: number;
  vy: number;
  d: number; // +1 right, -1 left
  k: number; // kick cooldown
  kl: boolean;
  kh: boolean;
  vx: number;
  imp: number;
  sc: number;
  sq: number;
  pw: number; // fireball power timer
  giant: number; // giant mode timer
  ice: number; // frozen timer
  st: number;
  think: number;
  tx: number;
  jcmd: boolean;
  kcmd: number;
  aiSpeedMul: number;
  coyote: number;
  dashCd: number;
  dashTime: number;
  walkPhase: number;
}

const FIXED_DT = 1 / 120;
const REPLAY_CAP = 140;
const SUPER_ORDER: SoccerSuperType[] = ['fireball', 'freeze', 'giant', 'minigoal'];
const AI_PERSONALITIES: Array<{ id: SoccerAiPersonality; label: string }> = [
  { id: 'wall', label: 'الحارس الصلب' },
  { id: 'striker', label: 'المهاجم الشرس' },
  { id: 'trickster', label: 'المخادع الذكي' },
];

const cachedPitchTexByTheme: Partial<Record<SoccerArenaTheme, THREE.CanvasTexture>> = {};
let cachedPitchBumpTex: THREE.CanvasTexture | null = null;
let cachedEarthTex: THREE.CanvasTexture | null = null;
let cachedEarthBumpTex: THREE.CanvasTexture | null = null;
let cachedMarqueeTex: THREE.CanvasTexture | null = null;
let cachedNetTex: THREE.CanvasTexture | null = null;

function getPitchBumpTex(): THREE.CanvasTexture {
  if (!cachedPitchBumpTex) {
    cachedPitchBumpTex = makeCanvasTexture(
      256,
      (cx, w) => {
        cx.fillStyle = '#808080';
        cx.fillRect(0, 0, w, w);
        for (let i = 0; i < 6500; i++) {
          const v = 78 + ((Math.random() * 102) | 0);
          cx.fillStyle = `rgb(${v},${v},${v})`;
          cx.fillRect(Math.random() * w, Math.random() * w, 2, 3);
        }
      },
      [10, 4],
      false
    );
    cachedPitchBumpTex.userData.shared = true;
  }
  return cachedPitchBumpTex;
}

function getEarthTex(): THREE.CanvasTexture {
  if (!cachedEarthTex) {
    cachedEarthTex = makeCanvasTexture(
      512,
      (cx, w) => {
        const g = cx.createLinearGradient(0, 0, 0, w);
        g.addColorStop(0, '#54331d');
        g.addColorStop(0.28, '#6a4024');
        g.addColorStop(1, '#4c2c18');
        cx.fillStyle = g;
        cx.fillRect(0, 0, w, w);
        for (let i = 0; i < 9500; i++) {
          const light = i % 3 === 0;
          cx.fillStyle = light ? 'rgba(176, 122, 76, 0.19)' : 'rgba(28, 14, 7, 0.24)';
          const sz = 1.5 + Math.random() * 2.8;
          cx.fillRect(Math.random() * w, Math.random() * w, sz, sz * 0.8);
        }
      },
      [4, 2],
      true
    );
    cachedEarthTex.userData.shared = true;
  }
  return cachedEarthTex;
}

function getEarthBumpTex(): THREE.CanvasTexture {
  if (!cachedEarthBumpTex) {
    cachedEarthBumpTex = makeCanvasTexture(
      256,
      (cx, w) => {
        cx.fillStyle = '#808080';
        cx.fillRect(0, 0, w, w);
        for (let i = 0; i < 5500; i++) {
          const v = 64 + ((Math.random() * 128) | 0);
          cx.fillStyle = `rgb(${v},${v},${v})`;
          cx.fillRect(Math.random() * w, Math.random() * w, 2, 2);
        }
      },
      [4, 2],
      false
    );
    cachedEarthBumpTex.userData.shared = true;
  }
  return cachedEarthBumpTex;
}

function getPitchTex(theme: SoccerArenaTheme): THREE.CanvasTexture {
  if (!cachedPitchTexByTheme[theme]) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const x = c.getContext('2d')!;
    const W = 1024;
    const H = 512;

    const cLight = theme === 'ice' ? '#0284c7' : theme === 'night' ? '#196e1f' : '#1f7a1b';
    const cDark = theme === 'ice' ? '#0369a1' : theme === 'night' ? '#0f4514' : '#145412';
    const stripes = 14;
    const sw = W / stripes;
    for (let i = 0; i < stripes; i++) {
      x.fillStyle = i % 2 === 0 ? cLight : cDark;
      x.fillRect(i * sw, 0, sw + 1, H);
    }

    // Crisp grass grain micro-texture
    for (let i = 0; i < 8500; i++) {
      x.fillStyle =
        theme === 'ice'
          ? i % 2 === 0
            ? 'rgba(255,255,255,0.22)'
            : 'rgba(12,74,110,0.2)'
          : i % 2 === 0
            ? 'rgba(155, 255, 95, 0.14)'
            : 'rgba(8, 38, 12, 0.18)';
      x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 2, 2.2);
    }

    // Subtle worn natural turf inside goalboxes & center circle
    if (theme !== 'ice') {
      [
        [92, H * 0.5, 72],
        [W - 92, H * 0.5, 72],
        [W * 0.5, H * 0.5, 48],
      ].forEach(([gx, gy, gr]) => {
        const grad = x.createRadialGradient(gx, gy, 8, gx, gy, gr);
        grad.addColorStop(0, 'rgba(116, 74, 34, 0.4)');
        grad.addColorStop(1, 'rgba(116, 74, 34, 0)');
        x.fillStyle = grad;
        x.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      });
    }

    // Pitch touchlines & penalty boxes: centered vertically so center circle is 100% unclipped
    const padX = 28;
    const topY = 24;
    const botY = H - 24;
    const fieldW = W - padX * 2;
    const fieldH = botY - topY;
    const midY = Math.round((topY + botY) * 0.5);

    x.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    x.lineWidth = 8;
    x.strokeRect(padX, topY, fieldW, fieldH);

    // Center line + full unclipped Center Circle + Spot
    x.beginPath();
    x.moveTo(W * 0.5, topY);
    x.lineTo(W * 0.5, botY);
    x.stroke();

    x.beginPath();
    x.arc(W * 0.5, midY, 74, 0, Math.PI * 2);
    x.stroke();

    x.fillStyle = '#ffffff';
    x.beginPath();
    x.arc(W * 0.5, midY, 8.5, 0, Math.PI * 2);
    x.fill();

    // Larger, clearer 18-yard & 6-yard penalty boxes + penalty arcs + penalty spots
    const penW = 162;
    const penH = 306;
    const goalBoxW = 66;
    const goalBoxH = 168;
    const boxTop = midY - penH / 2;
    const gTop = midY - goalBoxH / 2;

    // Left penalty area
    x.strokeRect(padX, boxTop, penW, penH);
    x.strokeRect(padX, gTop, goalBoxW, goalBoxH);
    x.beginPath();
    x.arc(padX + 114, midY, 5.5, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.arc(padX + 114, midY, 66, -0.76, 0.76);
    x.stroke();

    // Right penalty area
    x.strokeRect(W - padX - penW, boxTop, penW, penH);
    x.strokeRect(W - padX - goalBoxW, gTop, goalBoxW, goalBoxH);
    x.beginPath();
    x.arc(W - padX - 114, midY, 5.5, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.arc(W - padX - 114, midY, 66, Math.PI - 0.76, Math.PI + 0.76);
    x.stroke();

    // 4 Corner arcs
    const cr = 26;
    x.beginPath();
    x.arc(padX, topY, cr, 0, Math.PI * 0.5);
    x.stroke();
    x.beginPath();
    x.arc(W - padX, topY, cr, Math.PI * 0.5, Math.PI);
    x.stroke();
    x.beginPath();
    x.arc(padX, botY, cr, -Math.PI * 0.5, 0);
    x.stroke();
    x.beginPath();
    x.arc(W - padX, botY, cr, Math.PI, Math.PI * 1.5);
    x.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = getTextureMaxAnisotropy();
    tex.userData.shared = true;
    cachedPitchTexByTheme[theme] = tex;
  }
  return cachedPitchTexByTheme[theme]!;
}

function getMarqueeTex(): THREE.CanvasTexture {
  if (!cachedMarqueeTex) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const cx = c.getContext('2d')!;
    const bg = cx.createLinearGradient(0, 0, 1024, 256);
    bg.addColorStop(0, '#09225e');
    bg.addColorStop(0.5, '#1342ab');
    bg.addColorStop(1, '#081e54');
    cx.fillStyle = bg;
    cx.fillRect(0, 0, 1024, 256);

    // Diagonal glowing cyan neon slashes flanking text blocks
    cx.save();
    cx.fillStyle = '#00e5ff';
    cx.shadowColor = '#38bdf8';
    cx.shadowBlur = 16;
    [54, 88, 902, 936].forEach((sx) => {
      cx.beginPath();
      cx.moveTo(sx, 240);
      cx.lineTo(sx + 26, 240);
      cx.lineTo(sx + 68, 16);
      cx.lineTo(sx + 42, 16);
      cx.closePath();
      cx.fill();
    });
    cx.restore();

    cx.fillStyle = '#38bdf8';
    cx.fillRect(0, 0, 1024, 12);
    cx.fillRect(0, 244, 1024, 12);

    cx.textAlign = 'center';
    cx.fillStyle = '#ffd740';
    cx.font = '900 52px Changa,Cairo,sans-serif';
    cx.fillText('★ SUPER SOCCER  •  ARENA CUP ★', 512, 124, 780);
    cx.fillStyle = '#ffffff';
    cx.font = '800 32px Changa,Cairo,sans-serif';
    cx.fillText('GOAL ZONE   •   CHAMPIONS STADIUM', 512, 194, 780);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(2, 1);
    tex.anisotropy = getTextureMaxAnisotropy();
    tex.userData.shared = true;
    cachedMarqueeTex = tex;
  }
  return cachedMarqueeTex;
}

function getNetTex(): THREE.CanvasTexture {
  if (!cachedNetTex) {
    cachedNetTex = makeCanvasTexture(
      64,
      (cx, w) => {
        cx.clearRect(0, 0, w, w);
        cx.strokeStyle = 'rgba(255,255,255,.88)';
        cx.lineWidth = 4;
        cx.strokeRect(2, 2, w - 4, w - 4);
      },
      [5, 5]
    );
    cachedNetTex.userData.shared = true;
  }
  return cachedNetTex;
}

let arenaCycleIdx = 0;

export function buildSoccerMode(ctx: ModeBuilderContext): ModeController {
  const { scene, camera, renderer, particles, input, callbacks, mkMesh, soccerConfig, triggerHaptic } = ctx;
  camera.fov = 42;
  camera.updateProjectionMatrix();

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;

  const matchType = soccerConfig.matchType ?? 'solo';
  const isOnline = matchType === 'online' && Boolean(soccerConfig.onlineRoomId);
  const isOnlineHost = isOnline && Boolean(soccerConfig.isHost);
  const isOnlineGuest = isOnline && !soccerConfig.isHost;
  const isLocal2p = matchType === 'local2p';

  const saveInit = callbacks.getSave();
  const personalityMeta = AI_PERSONALITIES[(saveInit.st.play ?? 0) % AI_PERSONALITIES.length];
  const p1DisplayLabel = isLocal2p
    ? 'لاعب 1'
    : isOnlineGuest
      ? (soccerConfig.opponentName || 'المضيف')
      : 'أنت';
  const p2DisplayLabel = isLocal2p
    ? 'لاعب 2'
    : isOnlineHost
      ? (soccerConfig.opponentName || 'الضيف')
      : isOnlineGuest
        ? 'أنت'
        : personalityMeta.label;
  const requestedTheme = saveInit.soccerArena ?? 'classic';
  const arenaTheme: SoccerArenaTheme =
    isOnline && soccerConfig.arena
      ? soccerConfig.arena
      : requestedTheme === 'auto'
        ? (['classic', 'night', 'ice'] as const)[arenaCycleIdx++ % 3]
        : requestedTheme;

  const isNight = arenaTheme === 'night';
  const isIce = arenaTheme === 'ice';
  const floorFriction = isIce ? 0.996 : 0.988;

  let hemL: THREE.HemisphereLight | null = null;
  let dirL: THREE.DirectionalLight | null = null;
  scene.children.forEach((o) => {
    if ((o as THREE.HemisphereLight).isHemisphereLight) {
      hemL = o as THREE.HemisphereLight;
      hemL.intensity = isNight ? 0.36 : 0.45;
      hemL.color.setHex(isIce ? 0xbae6fd : 0x93c5fd);
      hemL.groundColor.setHex(isIce ? 0x0e3460 : 0x11361a);
    }
    if ((o as THREE.DirectionalLight).isDirectionalLight) {
      dirL = o as THREE.DirectionalLight;
      dirL.intensity = isNight ? 1.15 : 1.28;
      dirL.color.setHex(isIce ? 0xe0f2fe : 0xfffbeb);
    }
  });

  const skyCol = isIce ? 0x0b2545 : 0x0f172a;
  scene.background = new THREE.Color(skyCol);
  scene.fog = new THREE.Fog(skyCol, 55, 225);
  createSkyDome(scene, isIce ? 0x06132b : 0x050a16, skyCol);

  const L = 14;
  const GH = 5;

  // Dark Night Stadium Roof Truss & Skyline Silhouettes
  mkMesh(new THREE.BoxGeometry(L * 2 + 34, 1.3, 4.4), 0x0b1222, 0, 11.2, -7.8).castShadow = false;
  for (let i = -5; i <= 5; i++) {
    const h = 11 + (Math.abs(i * 7) % 10);
    const sil = mkMesh(
      new THREE.BoxGeometry(5.5, h, 4),
      0x060b16,
      i * 6.8,
      h / 2,
      -25
    );
    sil.castShadow = false;
    sil.receiveShadow = false;
  }

  // 6 Overhead Stadium Floodlight Units with Glowing LED Clusters, Conical Light Beams & Turf Glows
  [-13.5, -8.2, -2.9, 2.9, 8.2, 13.5].forEach((lx) => {
    const housing = mkMesh(
      new THREE.BoxGeometry(2.2, 0.85, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.32 }),
      lx,
      9.85,
      -6.2
    );
    housing.rotation.x = 0.28;
    housing.castShadow = false;

    const ledPanel = mkMesh(
      new THREE.PlaneGeometry(1.85, 0.56),
      new THREE.MeshBasicMaterial({ color: isIce ? 0xe0f2fe : 0xfffde7 }),
      lx,
      9.68,
      -5.76
    );
    ledPanel.rotation.x = 0.28;
    ledPanel.castShadow = false;

    const lampHalo = new THREE.Mesh(
      new THREE.CircleGeometry(1.6, 16),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        color: isIce ? 0x7dd3fc : 0xffffff,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lampHalo.position.set(lx, 9.65, -5.65);
    scene.add(lampHalo);

    const beam = mkMesh(
      new THREE.ConeGeometry(3.2, 11.2, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: isIce ? 0xbae6fd : 0xe0f2fe,
        transparent: true,
        opacity: isNight ? 0.08 : 0.068,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      lx,
      4.9,
      -4.0
    );
    beam.rotation.x = -0.24;
    beam.castShadow = false;

    const poolSpot = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 20),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        color: isIce ? 0x38bdf8 : 0xfff8dc,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    poolSpot.rotation.x = -Math.PI / 2;
    poolSpot.position.set(lx * 0.95, 0.036, 0.4);
    scene.add(poolSpot);
  });

  // Outer Deep Emerald Turf + Textured Warm Brown Earth Foreground Apron
  const outerApron = mkMesh(
    new THREE.BoxGeometry(L * 2 + 34, 1, 36),
    new THREE.MeshStandardMaterial({
      color: isIce ? 0x0c4a6e : isNight ? 0x0f3d16 : 0x134e1a,
      roughness: 0.94,
      metalness: 0,
    }),
    0,
    -0.52,
    2
  );
  outerApron.castShadow = false;

  const trackBorder = mkMesh(
    new THREE.PlaneGeometry(L * 2 + 34, 16),
    new THREE.MeshStandardMaterial({
      color: isIce ? 0x164e63 : 0xffffff,
      map: isIce ? undefined : getEarthTex(),
      bumpMap: isIce ? undefined : getEarthBumpTex(),
      bumpScale: 0.045,
      roughness: 0.94,
      metalness: 0,
    }),
    0,
    0.015,
    12.75
  );
  trackBorder.rotation.x = -Math.PI / 2;
  trackBorder.castShadow = false;

  // Main Crisp Playable Pitch Plane (depth 8.2 at z = 0.65 -> z = -3.45 .. +4.75) so center circle & lines sit cleanly centered
  const pt = getPitchTex(arenaTheme);
  const bump = getPitchBumpTex();
  const pitchMesh = mkMesh(
    new THREE.PlaneGeometry(L * 2 + 4.4, 8.2),
    new THREE.MeshStandardMaterial({
      map: pt,
      bumpMap: bump,
      bumpScale: isIce ? 0.012 : 0.045,
      roughness: isIce ? 0.34 : 0.9,
      metalness: 0,
      envMapIntensity: isIce ? 0.4 : 0.12,
    }),
    0,
    0.02,
    0.65
  );
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.castShadow = false;

  const ao = mkMesh(
    new THREE.PlaneGeometry(L * 2 + 12, 1.4),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
    0,
    0.025,
    -3.1
  );
  ao.rotation.x = -Math.PI / 2;
  ao.castShadow = false;

  // Stadium Dark Royal Navy Back & Side Walls + Corner Flags
  const wallColor = isIce ? 0x075985 : 0x07122b;
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.86, envMapIntensity: 0.18 });
  mkMesh(new THREE.BoxGeometry(L * 2 + 30, 9.6, 1), wallMat, 0, 4.8, -13.8).castShadow = false;
  mkMesh(new THREE.BoxGeometry(L * 2 + 30, 1.1, 6.0), new THREE.MeshStandardMaterial({ color: 0x0b1a3d, roughness: 0.85, envMapIntensity: 0.2 }), 0, 10.6, -9.8).castShadow = false;
  [-1, 1].forEach((s) => {
    mkMesh(new THREE.BoxGeometry(1, 9.6, 26), wallMat, s * (L + 11.5), 4.8, -2).castShadow = false;
    mkMesh(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 8), 0xffffff, s * (L + 0.3), 1.05, -2.9);
    mkMesh(new THREE.BoxGeometry(0.78, 0.55, 0.1), 0xff1744, s * (L + 0.68), 1.85, -2.9);
  });

  // LED Marquee Ad Boards pushed cleanly back behind pitch touchline
  const lt = getMarqueeTex();
  mkMesh(new THREE.BoxGeometry(L * 2 + 6, 1.18, 0.3), new THREE.MeshBasicMaterial({ map: lt }), 0, 0.62, -3.65).castShadow = false;
  mkMesh(new THREE.BoxGeometry(L * 2 + 6.4, 0.12, 0.36), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 0, 1.24, -3.65).castShadow = false;
  mkMesh(new THREE.BoxGeometry(L * 2 + 6.4, 0.12, 0.36), new THREE.MeshBasicMaterial({ color: 0x0f172a }), 0, 0.02, -3.65).castShadow = false;

  // Chain-link Fence + Stadium Banners
  const fenceTex = makeCanvasTexture(
    64,
    (cx, w) => {
      cx.clearRect(0, 0, w, w);
      cx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
      cx.lineWidth = 3;
      cx.beginPath();
      cx.moveTo(0, 0);
      cx.lineTo(w, w);
      cx.moveTo(w, 0);
      cx.lineTo(0, w);
      cx.stroke();
    },
    [22, 2]
  );
  const fenceMesh = mkMesh(
    new THREE.PlaneGeometry(L * 2 + 20, 3.1),
    new THREE.MeshBasicMaterial({ map: fenceTex, transparent: true, opacity: 0.52, side: THREE.DoubleSide }),
    0,
    2.75,
    -3.72
  );
  fenceMesh.castShadow = false;

  const champBannerTex = makeCanvasTexture(
    256,
    (cx) => {
      const bbg = cx.createLinearGradient(0, 0, 256, 256);
      bbg.addColorStop(0, '#0b2566');
      bbg.addColorStop(1, '#143fa3');
      cx.fillStyle = bbg;
      cx.fillRect(0, 0, 256, 256);
      cx.fillStyle = '#38bdf8';
      cx.fillRect(0, 0, 256, 18);
      cx.fillRect(0, 238, 256, 18);
      cx.fillStyle = '#ffd740';
      cx.font = '900 44px Changa,Cairo,sans-serif';
      cx.textAlign = 'center';
      cx.fillText('GOAL CUP', 128, 145);
    },
    [1, 1]
  );
  [-7.4, 7.4].forEach((bx) => {
    const banner = mkMesh(
      new THREE.BoxGeometry(7.0, 1.4, 0.18),
      new THREE.MeshBasicMaterial({ map: champBannerTex }),
      bx,
      6.1,
      -4.8
    );
    banner.castShadow = false;
  });

  // Royal Gold Crown Reliefs along Back Wall
  const wallGoldMat = new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.85, roughness: 0.22, envMapIntensity: 1.35 });
  [-11.5, -5.5, 5.5, 11.5].forEach((cx) => {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(cx, 7.2, -12.8);
    crownGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.18), wallGoldMat));
    [-0.5, 0, 0.5].forEach((px, pi) => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, pi === 1 ? 0.65 : 0.48, 4), wallGoldMat);
      spike.position.set(px, 0.38, 0);
      crownGroup.add(spike);
    });
    scene.add(crownGroup);
  });

  // Overhead Jumbotron with Goal Celebration & Last-10s Urgent Red Flash
  const jumbotronCanvas = document.createElement('canvas');
  jumbotronCanvas.width = 512;
  jumbotronCanvas.height = 192;
  const jCtx = jumbotronCanvas.getContext('2d')!;
  const jTex = new THREE.CanvasTexture(jumbotronCanvas);
  jTex.colorSpace = THREE.SRGBColorSpace;
  const updateJumbotron = (
    s0: number,
    s1: number,
    secs: number,
    isGolden: boolean,
    goalFlash: number,
    lblLeft = 'أنت',
    lblRight = 'الخصم'
  ) => {
    jCtx.fillStyle = '#273142';
    jCtx.fillRect(0, 0, 512, 192);
    jCtx.fillStyle = goalFlash > 0 ? '#0f172a' : '#18202c';
    jCtx.fillRect(14, 14, 484, 164);

    if (goalFlash > 0) {
      const hues = ['#ffd54f', '#4ade80', '#38bdf8', '#ff5252'];
      jCtx.fillStyle = hues[Math.floor(goalFlash * 10) % hues.length];
      jCtx.font = '900 84px Changa,Cairo,sans-serif';
      jCtx.textAlign = 'center';
      jCtx.fillText('GOAL!!', 256, 126);
      jTex.needsUpdate = true;
      return;
    }

    jCtx.fillStyle = '#3c495e';
    jCtx.fillRect(28, 22, 210, 32);
    jCtx.fillRect(274, 22, 210, 32);
    jCtx.fillStyle = '#ffffff';
    jCtx.font = 'bold 20px Cairo, sans-serif';
    jCtx.textAlign = 'center';
    jCtx.fillText(lblLeft.slice(0, 14), 133, 45);
    jCtx.fillText(lblRight.slice(0, 14), 379, 45);

    jCtx.fillStyle = '#0f172a';
    jCtx.fillRect(36, 66, 130, 96);
    jCtx.fillRect(346, 66, 130, 96);
    jCtx.fillRect(184, 72, 144, 84);

    jCtx.fillStyle = '#d4e83a';
    jCtx.font = '900 68px monospace';
    jCtx.fillText(String(s0), 101, 136);
    jCtx.fillText(String(s1), 411, 136);
    const isUrgent = !isGolden && secs <= 10;
    jCtx.fillStyle = isGolden ? '#ffd54f' : isUrgent ? '#ff4d4d' : '#ffffff';
    jCtx.font = '900 46px monospace';
    jCtx.fillText(isGolden ? 'GOLD' : String(Math.max(0, Math.ceil(secs))), 256, 128);
    jTex.needsUpdate = true;
  };
  updateJumbotron(0, 0, 60, false, 0, p1DisplayLabel, p2DisplayLabel);

  const jumbo = new THREE.Group();
  jumbo.position.set(0, 7.35, -4.8);
  jumbo.scale.setScalar(0.84);
  jumbo.add(new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.8, 0.55), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 })));
  const jScreen = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 2.4), new THREE.MeshBasicMaterial({ map: jTex }));
  jScreen.position.z = 0.29;
  jumbo.add(jScreen);
  [-3.2, 3.2].forEach((cx) => {
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3d00 })
    );
    beacon.position.set(cx, 1.32, 0.15);
    jumbo.add(beacon);
  });
  scene.add(jumbo);

  // Gleaming Golden Championship Trophy on Stand Tier 2 Directly Below Jumbotron
  const trophyGroup = new THREE.Group();
  trophyGroup.position.set(0, 2.4, -6.1);
  trophyGroup.scale.setScalar(1.06);
  const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.5 });
  const trophyGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd028,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.55,
  });
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.78, 0.42, 16), pedestalMat);
  base1.position.y = 0.21;
  const trimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 16), trophyGoldMat);
  trimRing.position.y = 0.44;
  const cupPts = [
    new THREE.Vector2(0.38, 0.48),
    new THREE.Vector2(0.16, 0.68),
    new THREE.Vector2(0.14, 1.12),
    new THREE.Vector2(0.36, 1.38),
    new THREE.Vector2(0.62, 1.98),
    new THREE.Vector2(0.68, 2.08),
    new THREE.Vector2(0.56, 2.08),
    new THREE.Vector2(0.28, 1.48),
    new THREE.Vector2(0.01, 1.42),
  ];
  const cupMesh = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 18), trophyGoldMat);
  const handleGeo = new THREE.TorusGeometry(0.26, 0.055, 8, 16, Math.PI * 1.15);
  const handleL = new THREE.Mesh(handleGeo, trophyGoldMat);
  handleL.position.set(-0.56, 1.66, 0);
  handleL.rotation.z = Math.PI * 0.45;
  const handleR = new THREE.Mesh(handleGeo, trophyGoldMat);
  handleR.position.set(0.56, 1.66, 0);
  handleR.rotation.y = Math.PI;
  handleR.rotation.z = Math.PI * 0.45;
  trophyGroup.add(base1, trimRing, cupMesh, handleL, handleR);
  scene.add(trophyGroup);

  // 4-Tier Stadium Stands
  for (let i = 0; i < 4; i++) {
    const h = 1.15 + 1.25 * i;
    mkMesh(
      new THREE.BoxGeometry(L * 2 + 24, h, 2.2),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0x0b1224 : 0x111d3a,
        roughness: 0.88,
        envMapIntensity: 0.16,
      }),
      0,
      h / 2,
      -5.3 - 2.15 * i
    ).castShadow = false;
  }

  // Lively 4-Tier InstancedMesh Audience with Saturated Shirts, Raised Arms, Flags, Glow Sticks & Flashes
  const ROWS = 4;
  const COLS = 34;
  const NS = ROWS * COLS;
  const sb = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.62, 0.72, 0.46),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, envMapIntensity: 0.22 }),
    NS
  );
  const sh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xc88a55, roughness: 0.78, envMapIntensity: 0.24 }),
    NS
  );
  const sArmL = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 0.48, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xc88a55, roughness: 0.78, envMapIntensity: 0.24 }),
    NS
  );
  const sArmR = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 0.48, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xc88a55, roughness: 0.78, envMapIntensity: 0.24 }),
    NS
  );
  const NGLOW = 54;
  const sGlowSticks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.56, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    NGLOW
  );
  const NFLAGS = 16;
  const sFlags = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.48, 0.36, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    NFLAGS
  );
  const NFLASH = 12;
  const sFlashes = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.58, 0.58),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    NFLASH
  );

  const sp0: Array<[number, number, number, number, number, number]> = [];
  const du = new THREE.Object3D();
  const pal = [0xb91c1c, 0x0369a1, 0xb45309, 0x15803d, 0x7e22ce, 0x1d4ed8];
  const glowPal = [0x00e5ff, 0xff4081, 0x76ff03, 0xffd740, 0xe040fb];
  const tmpC = new THREE.Color();
  for (let r = 0; r < ROWS; r++) {
    for (let i = 0; i < COLS; i++) {
      const idx = r * COLS + i;
      sp0.push([
        -L - 5.2 + i * 1.16 + (r % 2) * 0.45,
        1.48 + r * 1.25,
        -5.3 - r * 2.15,
        Math.random() * 6.28,
        3.2 + Math.random() * 3.4,
        0.14 + Math.random() * 0.22,
      ]);
      sb.setColorAt(idx, tmpC.setHex(pal[(idx + r) % pal.length]));
    }
  }
  for (let g = 0; g < NGLOW; g++) {
    sGlowSticks.setColorAt(g, tmpC.setHex(glowPal[g % glowPal.length]));
  }
  for (let f = 0; f < NFLAGS; f++) {
    sFlags.setColorAt(f, tmpC.setHex(glowPal[(f * 2) % glowPal.length]));
  }
  for (let fl = 0; fl < NFLASH; fl++) {
    du.scale.setScalar(0);
    du.updateMatrix();
    sFlashes.setMatrixAt(fl, du.matrix);
  }
  if (sb.instanceColor) sb.instanceColor.needsUpdate = true;
  if (sGlowSticks.instanceColor) sGlowSticks.instanceColor.needsUpdate = true;
  if (sFlags.instanceColor) sFlags.instanceColor.needsUpdate = true;
  scene.add(sb, sh, sArmL, sArmR, sGlowSticks, sFlags, sFlashes);

  // Subtle snowfall particles in Ice theme
  let snowGeo: THREE.BufferGeometry | null = null;
  let snowPos: Float32Array | null = null;
  if (isIce) {
    const SC = 90;
    snowPos = new Float32Array(SC * 3);
    for (let i = 0; i < SC; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 34;
      snowPos[i * 3 + 1] = Math.random() * 11;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.8 }));
    snowPts.frustumCulled = false;
    scene.add(snowPts);
  }

  // Physical Goals + Flash Material on Crossbar Impact + Spring Nets
  const ntx = getNetTex();
  const goalPostMats: Record<number, THREE.MeshStandardMaterial> = {
    [-1]: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.28 }),
    [1]: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.28 }),
  };
  const netM = new THREE.MeshBasicMaterial({
    map: ntx,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const nets: Record<number, THREE.Group> = {};
  const goals: Record<number, THREE.Group> = {};
  const postFlash: Record<number, number> = { [-1]: 0, [1]: 0 };

  [-1, 1].forEach((s) => {
    const gg = new THREE.Group();
    gg.position.set(s * L, 0, 0);
    const gm = goalPostMats[s];
    [-2.4, 2.4].forEach((z) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, GH, 10), gm);
      p.position.set(0, GH / 2, z);
      gg.add(p);
    });
    const cb2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.8, 10), gm);
    cb2.position.set(0, GH, 0);
    cb2.rotation.x = Math.PI / 2;
    gg.add(cb2);

    const ng = new THREE.Group();
    ng.position.set(s * 1.5, GH / 2, 0);
    const bk = new THREE.Mesh(new THREE.PlaneGeometry(4.8, GH), netM);
    bk.position.x = s * 1.5;
    bk.rotation.y = Math.PI / 2;
    ng.add(bk);
    const tp = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.8), netM);
    tp.position.y = GH / 2;
    tp.rotation.x = Math.PI / 2;
    ng.add(tp);
    [-2.4, 2.4].forEach((z) => {
      const sd = new THREE.Mesh(new THREE.PlaneGeometry(3, GH), netM);
      sd.position.z = z;
      ng.add(sd);
    });
    gg.add(ng);
    scene.add(gg);
    nets[s] = ng;
    goals[s] = gg;
  });

  // Glossy Ball & 6-Layer Aerodynamic Motion Trail + Aiming Trajectory Arc Dots
  const ballM = new THREE.MeshPhysicalMaterial({
    map: createBallTexture(),
    roughness: 0.18,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 1,
  });
  const bm = mkMesh(new THREE.SphereGeometry(0.7, 32, 24), ballM, 0, 5.5, 0);
  const b = { p: bm.position, v: new THREE.Vector3(0, 0, 0), spinZ: 0, sq: 0, sqA: 'y' as 'x' | 'y', radius: 0.7 };

  const ballTrailGeo = new THREE.SphereGeometry(0.68, 16, 12);
  const ballTrailMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const tMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xbae6fd : 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tMesh = new THREE.Mesh(ballTrailGeo, tMat);
    tMesh.visible = false;
    scene.add(tMesh);
    ballTrailMeshes.push(tMesh);
  }

  const aimDots: THREE.Mesh[] = [];
  const aimDotGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const aimDotMat = new THREE.MeshBasicMaterial({ color: 0xffab00, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 10; i++) {
    const dot = new THREE.Mesh(aimDotGeo, aimDotMat);
    dot.visible = false;
    scene.add(dot);
    aimDots.push(dot);
  }

  // Spinning Mystery Box Pickup
  const mysteryBox = new THREE.Group();
  const mCrate = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.15, 1.15),
    new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xff6f00,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.35,
    })
  );
  const mRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xe040fb, transparent: true, opacity: 0.85 })
  );
  mRing.rotation.x = Math.PI / 2;
  mysteryBox.add(mCrate, mRing);
  mysteryBox.position.set(0, 2.6, 0);
  mysteryBox.visible = false;
  scene.add(mysteryBox);

  const landingRingMat = new THREE.MeshBasicMaterial({
    color: 0xffeb3b,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const landingMarker = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.72, 24), landingRingMat);
  landingMarker.rotation.x = -Math.PI / 2;
  landingMarker.position.y = 0.06;
  scene.add(landingMarker);

  const highDropArrow = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1.04, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  highDropArrow.rotation.x = -Math.PI / 2;
  highDropArrow.position.y = 0.07;
  scene.add(highDropArrow);

  const shadowTex = createContactShadowTexture();
  const bsh = new THREE.Mesh(
    new THREE.CircleGeometry(1.02, 24),
    new THREE.MeshBasicMaterial({ map: shadowTex, color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false })
  );
  bsh.rotation.x = -Math.PI / 2;
  bsh.position.y = 0.032;
  scene.add(bsh);

  const mkPlayerShadow = () => {
    const sMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 20),
      new THREE.MeshBasicMaterial({ map: shadowTex, color: 0xffffff, transparent: true, opacity: 0.65, depthWrite: false })
    );
    sMesh.rotation.x = -Math.PI / 2;
    sMesh.position.y = 0.031;
    scene.add(sMesh);
    return sMesh;
  };
  const meShadow = mkPlayerShadow();
  const aiShadow = mkPlayerShadow();

  const aura = mkMesh(
    new THREE.TorusGeometry(1.1, 0.1, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0 }),
    -7,
    0.12,
    0
  );
  aura.rotation.x = Math.PI / 2;
  aura.castShadow = false;

  const auraP2 = mkMesh(
    new THREE.TorusGeometry(1.1, 0.1, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }),
    7,
    0.12,
    0
  );
  auraP2.rotation.x = Math.PI / 2;
  auraP2.castShadow = false;

  const iceGeo = new THREE.BoxGeometry(2.2, 3.4, 2.2);
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x80deea,
    transparent: true,
    opacity: 0.55,
    roughness: 0.1,
    metalness: 0.2,
  });
  const aiIceBox = mkMesh(iceGeo, iceMat, 7, 1.7, 0);
  aiIceBox.visible = false;
  const meIceBox = mkMesh(iceGeo, iceMat, -7, 1.7, 0);
  meIceBox.visible = false;

  const save = callbacks.getSave();
  const p2SkinDefault = save.sk === 14 ? 15 : 14;
  const p2HatDefault = save.hat === 8 ? 7 : 8;
  const aiIdx = isOnline
    ? clamp(soccerConfig.opponentSk ?? 1, 0, SKINS.length - 1)
    : isLocal2p
      ? p2SkinDefault
      : save.sk === 1
        ? 4
        : 1;
  const aiHat = isOnline ? (soccerConfig.opponentHat ?? 0) : isLocal2p ? p2HatDefault : save.hat === 3 ? 2 : 3;

  const leftSkIdx = isOnlineGuest ? aiIdx : save.sk;
  const leftHatIdx = isOnlineGuest ? aiHat : save.hat;
  const rightSkIdx = isOnlineGuest ? save.sk : aiIdx;
  const rightHatIdx = isOnlineGuest ? save.hat : aiHat;

  const mkP = (c: (typeof SKINS)[number], h: number, x0: number, d: number, skIdx: number): SoccerPlayer => {
    const g = buildBean(c, h, skIdx);
    g.scale.setScalar(1.92);
    g.rotation.y = (d * Math.PI) / 2;
    scene.add(g);
    return {
      g,
      x: x0,
      y: 0,
      vy: 0,
      d,
      k: 0,
      kl: false,
      kh: false,
      vx: 0,
      imp: 0,
      sc: 1,
      sq: 0,
      pw: 0,
      giant: 0,
      ice: 0,
      st: 0,
      think: 0,
      tx: x0,
      jcmd: false,
      kcmd: 0,
      aiSpeedMul: 1,
      coyote: 0,
      dashCd: 0,
      dashTime: 0,
      walkPhase: 0,
    };
  };

  const me = mkP(SKINS[leftSkIdx] ?? SKINS[0], leftHatIdx, -7, 1, leftSkIdx);
  const ai = mkP(SKINS[rightSkIdx] ?? SKINS[1], rightHatIdx, 7, -1, rightSkIdx);

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 0.75, 4),
    new THREE.MeshBasicMaterial({ color: 0xffeb3b })
  );
  arrow.rotation.x = Math.PI;
  scene.add(arrow);

  const arrowP2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.72, 4),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  arrowP2.rotation.x = Math.PI;
  arrowP2.visible = isLocal2p;
  scene.add(arrowP2);

  // Zero-GC Replay Ring Buffer
  const rBx = new Float32Array(REPLAY_CAP);
  const rBy = new Float32Array(REPLAY_CAP);
  const rBrz = new Float32Array(REPLAY_CAP);
  const rMx = new Float32Array(REPLAY_CAP);
  const rMy = new Float32Array(REPLAY_CAP);
  const rMd = new Float32Array(REPLAY_CAP);
  const rAx = new Float32Array(REPLAY_CAP);
  const rAy = new Float32Array(REPLAY_CAP);
  const rAd = new Float32Array(REPLAY_CAP);
  let rHead = 0;
  let rCount = 0;
  let replayTimer = 0;
  let replayReadCursor = 0;
  let slowMoTimer = 0;
  let pendingPostReplayReset = false;

  const S = [0, 0];
  let time = isOnline ? 75 : 60;
  let lastCountdownSec = 6;
  let shake = 0;
  let cheer = 0;
  let cx2 = 0;
  let cz2 = 16;
  let netF = 0;
  let netSide = 1;
  let miniGoalTimer = 0;
  let p2MiniGoalTimer = 0;
  let superIdx = 0;
  let p2SuperIdx = 0;
  let activePowerLabel: string | null = null;
  let activePowerLabelT = 0;
  let mysterySpawnT = 16;
  let mysteryActive = false;
  let mysteryEffect: 'none' | 'giant_ball' | 'ghost_ball' | 'double_goal' = 'none';
  let mysteryTimer = 0;
  let mysteryLabel: string | null = null;
  let myEmote: string | null = null;
  let myEmoteT = 0;
  let aiEmote: string | null = null;
  let aiEmoteT = 0;
  let quickChatP1: { id: SoccerQuickChatId; seq: number } | null = null;
  let quickChatP1T = 0;
  let quickChatP2: { id: SoccerQuickChatId; seq: number } | null = null;
  let quickChatP2T = 0;
  let quickChatSeq1 = 0;
  let quickChatSeq2 = 0;
  let quickChatCd1 = 0;
  let quickChatCd2 = 0;

  let ch = 0;
  let aiCharge = 0;
  let golden = false;
  let jumpBuffer = 0;
  let p2JumpBuffer = 0;
  let hudTimer = 0.09;
  let jumboGoalFlash = 0;
  let celebrateT = 0;
  let pendingEndPayload: MatchResultPayload | null = null;
  let ended = false;
  let physAccum = 0;
  let prevHitTime = -1;

  // Online WebRTC P2P + Firestore relay room state & input synchronization
  let onlineStatus: 'connected' | 'waiting' | 'disconnected' = isOnline ? 'connected' : 'connected';
  let netSyncAccum = 0;
  let firestoreBackupAccum = 0;
  let hostStateSeq = 0;
  let guestInputSeq = 0;
  let guestEmoteSeq = 0;
  let guestPendingJump = false;
  let guestPendingSuper = false;
  let guestPendingDash = false;
  let guestPendingChat: SoccerQuickChatId | '' = '';
  let lastAppliedGuestEseq = 0;
  let prevRemoteJump = 0;
  let prevRemoteSuper = 0;
  let prevRemoteDash = 0;
  let latestGuestInput: OnlineGuestInputPayload | null = null;
  let latestRemoteState: OnlineSoccerStatePayload | null = null;
  const guestStateBuf = new SnapshotBuffer<{ t: number; st: OnlineSoccerStatePayload }>(20);
  let lastGuestHeq = 0;
  let lastGuestReq = 0;
  let unsubOnlineRoom: (() => void) | null = null;
  let p2pChannel: SoccerP2PChannel | null = null;

  // End-of-match Statistics
  let playerPossTime = 0;
  let aiPossTime = 0;
  let playerShots = 0;
  let topShotKmh = 0;

  // Scratch vectors (zero GC per frame)
  const _camGoalTarget = new THREE.Vector3();
  const meCol = '#' + (SKINS[leftSkIdx] ?? SKINS[0]).c.toString(16).padStart(6, '0');
  const aiCol = '#' + (SKINS[rightSkIdx] ?? SKINS[1]).c.toString(16).padStart(6, '0');

  sfx.whistle();
  sfx.startSoccerAudio();

  const triggerEmote = (who: 'me' | 'ai', text: string) => {
    if (who === 'me') {
      myEmote = text;
      myEmoteT = 2.0;
    } else {
      aiEmote = text;
      aiEmoteT = 2.0;
    }
  };

  const triggerQuickChat = (who: 'me' | 'ai', id: SoccerQuickChatId, seqOverride?: number) => {
    const def = SOCCER_QUICK_CHATS[id];
    if (!def) return;
    if (who === 'me') {
      if (seqOverride === undefined && quickChatCd1 > 0) return;
      quickChatCd1 = 0.7;
      quickChatSeq1 = seqOverride ?? quickChatSeq1 + 1;
      quickChatP1 = { id, seq: quickChatSeq1 };
      quickChatP1T = 2.4;
      myEmote = def.emoji;
      myEmoteT = 2.4;
    } else {
      if (seqOverride === undefined && quickChatCd2 > 0) return;
      quickChatCd2 = 0.7;
      quickChatSeq2 = seqOverride ?? quickChatSeq2 + 1;
      quickChatP2 = { id, seq: quickChatSeq2 };
      quickChatP2T = 2.4;
      aiEmote = def.emoji;
      aiEmoteT = 2.4;
    }
    sfx.emote(id);
  };

  const resetPositions = () => {
    b.p.set(0, 6, 0);
    b.v.set(0, 0, 0);
    b.spinZ = 0;
    me.x = -7;
    me.y = 0;
    me.vy = 0;
    ai.x = 7;
    ai.y = 0;
    ai.vy = 0;
    me.pw = 0;
    ai.pw = 0;
    sfx.whistle();
  };

  const emitHud = () => {
    callbacks.onHudUpdate({
      mode: 'HEADBALL',
      myScore: S[0],
      aiScore: S[1],
      timeLeft: golden ? 0 : Math.max(0, Math.ceil(time)),
      golden,
      charge: Math.floor(isOnlineGuest ? aiCharge : ch),
      powerActive: isOnlineGuest
        ? ai.pw > 0 || ai.giant > 0 || p2MiniGoalTimer > 0
        : me.pw > 0 || me.giant > 0 || miniGoalTimer > 0,
      dashReady: (isOnlineGuest ? ai.dashCd : me.dashCd) <= 0,
      myColor: meCol,
      aiColor: aiCol,
      nextPower: SUPER_ORDER[(isOnlineGuest ? p2SuperIdx : superIdx) % SUPER_ORDER.length],
      activePowerLabel: activePowerLabelT > 0 ? activePowerLabel : null,
      mysteryLabel: mysteryTimer > 0 ? mysteryLabel : null,
      isReplaying: replayTimer > 0,
      myEmote: myEmoteT > 0 ? myEmote : null,
      aiEmote: aiEmoteT > 0 ? aiEmote : null,
      arenaTheme,
      p1Name: p1DisplayLabel,
      aiName: p2DisplayLabel,
      myFrozen: (isOnlineGuest ? ai.ice : me.ice) > 0,
      streakCount: isLocal2p ? 0 : (save.soccerStreak ?? 0),
      matchType,
      p2Super: Math.floor(aiCharge),
      p2DashReady: ai.dashCd <= 0,
      p2Frozen: ai.ice > 0,
      p2NextPower: SUPER_ORDER[p2SuperIdx % SUPER_ORDER.length],
      onlineStatus: isOnline ? onlineStatus : undefined,
      roomCode: isOnline ? soccerConfig.roomCode : undefined,
      quickChatP1: quickChatP1T > 0 ? quickChatP1 : null,
      quickChatP2: quickChatP2T > 0 ? quickChatP2 : null,
    });
  };

  const buildEndPayload = (won: boolean, isGoldenWin: boolean): MatchResultPayload => {
    if (isLocal2p) {
      const p1Won = S[0] >= S[1];
      return {
        mode: 'HEADBALL',
        won: true,
        title: isGoldenWin
          ? p1Won
            ? 'فاز لاعب 1 بالهدف الذهبي!'
            : 'فاز لاعب 2 بالهدف الذهبي!'
          : p1Won
            ? 'فاز لاعب 1 بالمباراة!'
            : 'فاز لاعب 2 بالمباراة!',
        coins: 40 + (S[0] + S[1]) * 8,
        gems: 1,
        metrics: [
          { label: 'النتيجة', value: `${S[0]} - ${S[1]}` },
          { label: 'الفائز', value: p1Won ? 'لاعب 1' : 'لاعب 2' },
          { label: 'التسديدات', value: `${playerShots}` },
          { label: 'أسرع تسديدة', value: `${topShotKmh || 48} كم/س` },
        ],
      };
    }

    const totalPoss = Math.max(0.01, playerPossTime + aiPossTime);
    const possPct = Math.round((playerPossTime / totalPoss) * 100);
    const prevStreak = callbacks.getSave().soccerStreak ?? 0;
    const nextStreak = won ? prevStreak + 1 : 0;
    const myGoals = isOnlineGuest ? S[1] : S[0];
    const baseCoins = isGoldenWin ? (won ? 75 : 25) : 28 + myGoals * 15 + (won ? 40 : 0);
    const streakCalc = computeSoccerStreakBonus({ baseCoins, winStreak: won ? nextStreak : 0 });

    return {
      mode: 'HEADBALL',
      won,
      title: isGoldenWin
        ? won
          ? 'فزت بالهدف الذهبي!'
          : 'خسرت بالهدف الذهبي'
        : won
          ? 'فزت بالمباراة!'
          : 'خسرت المباراة',
      coins: streakCalc.totalCoins,
      gems: won ? (isOnline ? 2 : 1) : 0,
      metrics: [
        { label: 'النتيجة', value: `${S[0]} - ${S[1]}` },
        { label: isOnline ? 'النمط' : 'الاستحواذ', value: isOnline ? 'أونلاين 1v1' : `${possPct}%` },
        { label: 'التسديدات', value: `${playerShots}` },
        { label: 'أسرع تسديدة', value: `${topShotKmh || 48} كم/س` },
      ],
    };
  };

  const applyRemoteStateSnapshot = (st: OnlineSoccerStatePayload) => {
    if (!st || st.seq <= (latestRemoteState?.seq ?? -1)) return;
    if (st.s0 > S[0] || st.s1 > S[1]) {
      const p1Scored = st.s0 > S[0];
      S[0] = st.s0;
      S[1] = st.s1;
      const guestScored = !p1Scored;
      netSide = p1Scored ? 1 : -1;
      netF = 1.05;
      shake = 0.85;
      cheer = 2.6;
      jumboGoalFlash = 1.8;
      [0xffd700, 0xff1744, 0x00e5ff, 0x76ff03].forEach((cc) =>
        particles.emit(netSide * L, 2.2, 0, cc, 12, 12, 14, 0.75)
      );
      particles.spawnShockwave(netSide * L, 1.5, 0, guestScored ? 0x4ade80 : 0xff5252, 4.4, 0.45);
      sfx.crowd(guestScored);
      triggerHaptic(0, 0.75, 0.45, 160);
      callbacks.onBannerMsg(guestScored ? 'هدف رائع!' : 'هدف للخصم!');
    }
    if ((st.heq ?? 0) > lastGuestHeq && st.hem) {
      lastGuestHeq = st.heq ?? 0;
      triggerQuickChat('me', st.hem as SoccerQuickChatId, lastGuestHeq);
    }
    if ((st.req ?? 0) > lastGuestReq && st.rem) {
      lastGuestReq = st.req ?? 0;
      triggerQuickChat('ai', st.rem as SoccerQuickChatId, lastGuestReq);
    }
    if (st.g === 1 && !golden) {
      golden = true;
      callbacks.onBannerMsg('هدف ذهبي!');
      sfx.whistle();
    }
    S[0] = st.s0;
    S[1] = st.s1;
    time = st.t;
    latestRemoteState = st;
    guestStateBuf.push({ t: performance.now(), st });
  };

  const applyRemoteGuestInput = (gi: OnlineGuestInputPayload) => {
    if (!gi || gi.seq <= (latestGuestInput?.seq ?? -1)) return;
    latestGuestInput = gi;
    const eseq = gi.eseq ?? 0;
    if (eseq > lastAppliedGuestEseq && gi.em) {
      lastAppliedGuestEseq = eseq;
      triggerQuickChat('ai', gi.em as SoccerQuickChatId);
    }
  };

  if (isOnline && soccerConfig.onlineRoomId) {
    const roomId = soccerConfig.onlineRoomId;
    p2pChannel = new SoccerP2PChannel({
      roomId,
      isHost: isOnlineHost,
      onState: (st) => {
        if (!ended && isOnlineGuest) applyRemoteStateSnapshot(st);
      },
      onInput: (gi) => {
        if (!ended && isOnlineHost) applyRemoteGuestInput(gi);
      },
      onStatusChange: (open) => {
        if (open && !ended) {
          callbacks.onBannerMsg('⚡ اتصال P2P مباشر وسريع!');
        }
      },
    });

    const pushInitialHost = () => {
      if (!isOnlineHost) return;
      void pushHostRoomState(roomId, {
        t: time,
        g: 0,
        s0: 0,
        s1: 0,
        bx: b.p.x,
        by: b.p.y,
        bvx: 0,
        bvy: 0,
        hx: me.x,
        hy: me.y,
        hd: me.d,
        hk: 0,
        hpw: '',
        hgi: 0,
        hic: 0,
        gx: ai.x,
        gy: ai.y,
        gd: ai.d,
        gk: 0,
        gpw: '',
        ggi: 0,
        gic: 0,
        hem: '',
        heq: 0,
        rem: '',
        req: 0,
        seq: ++hostStateSeq,
      });
    };
    pushInitialHost();

    unsubOnlineRoom = subscribeSoccerRoom(
      roomId,
      (room) => {
        if (ended) return;
        if (!room) {
          onlineStatus = 'disconnected';
          if (!pendingEndPayload) {
            ended = true;
            sfx.stopSoccerAudio();
            callbacks.onBannerMsg('انقطع اتصال الغرفة.');
            const won = isOnlineGuest ? S[1] > S[0] : S[0] >= S[1];
            callbacks.onMatchEnd(buildEndPayload(won, false));
          }
          return;
        }

        void p2pChannel?.onRoomSnapshot(room);

        if (isOnlineHost) {
          if (room.guestInput) applyRemoteGuestInput(room.guestInput);
          if (room.status === 'finished' && !pendingEndPayload) {
            onlineStatus = 'disconnected';
            callbacks.onBannerMsg('غادر الخصم المباراة!');
            ended = true;
            sfx.stopSoccerAudio();
            callbacks.onMatchEnd(buildEndPayload(true, false));
          }
        } else {
          if (room.state) {
            applyRemoteStateSnapshot(room.state);
          }
          if (room.status === 'finished' && !pendingEndPayload) {
            const won = S[1] > S[0];
            if (won) {
              sfx.win();
              sfx.fireworks();
            }
            sfx.whistle();
            cheer = 2.4;
            celebrateT = 1.1;
            pendingEndPayload = buildEndPayload(won, golden);
          }
        }
      },
      () => {
        onlineStatus = 'disconnected';
      }
    );
  }

  const stepPlayer = (
    o: SoccerPlayer,
    vxInput: number,
    wantJump: boolean,
    kLow: boolean,
    kHigh: boolean,
    dt: number
  ) => {
    let vx = vxInput;
    let jump = wantJump;
    let kl = kLow;
    let kh = kHigh;

    if (o.ice > 0) {
      const mash =
        o === me
          ? !isOnlineGuest && (input.justPressed.A || input.justPressed.B || input.justPressed.C)
          : isLocal2p && (input.p2.justPressed.A || input.p2.justPressed.B || input.p2.justPressed.C);
      const prevIce = o.ice;
      o.ice = stepIceFreeze({ freezeTimer: o.ice, mashPressed: mash, dt });
      if (mash && o.ice < prevIce - 0.1) sfx.iceCrack();
      vx = 0;
      jump = false;
      kl = false;
      kh = false;
    }

    if (o.dashTime > 0) {
      o.dashTime -= dt;
      vx = o.d * 21;
    }
    o.dashCd = Math.max(0, o.dashCd - dt);

    const targetScale = o.giant > 0 ? 1.52 : 1;
    if (o.giant > 0) o.giant -= dt;
    o.sc += (targetScale - o.sc) * Math.min(1, dt * 10);

    o.vx = vx + o.imp;
    o.imp *= Math.pow(0.85, dt * 60);
    o.x = clamp(o.x + o.vx * dt, -L + 1, L - 1);

    if (o.y <= 0.01) o.coyote = 0.1;
    else o.coyote = Math.max(0, o.coyote - dt);

    if (jump && o.coyote > 0) {
      o.vy = 14.8;
      o.coyote = 0;
      sfx.jump();
      particles.emit(o.x, 0.18, 0, isIce ? 0xe0f7fa : 0x6b4423, 4, 3.2, 8, 0.38, 0.85);
      particles.emit(o.x, 0.18, 0, isIce ? 0xbae6fd : 0x4ade80, 3, 2.8, 7, 0.34, 0.7);
    }
    o.vy -= (o.vy > 0 ? 32 : 58) * dt;
    o.y += o.vy * dt;
    if (o.y <= 0) {
      if (o.vy < -7) {
        o.sq = 0.25;
        sfx.land();
        particles.emit(o.x, 0.12, 0, isIce ? 0xe0f7fa : 0x6b4423, 5, 4.2, 9, 0.42, 0.95);
        particles.emit(o.x, 0.12, 0, isIce ? 0xbae6fd : 0x4ade80, 4, 3.4, 8, 0.36, 0.75);
      }
      o.y = 0;
      o.vy = 0;
    }
    o.sq = Math.max(0, o.sq - dt * 2.2);
    o.g.position.set(o.x, o.y, 0);

    const sy = o.y > 0.1 && o.vy > 2 ? 1.16 : o.sq > 0 ? 0.82 : 1;
    const sx = o.y > 0.1 && o.vy > 2 ? 0.88 : o.sq > 0 ? 1.18 : 1;
    o.g.scale.set(1.92 * o.sc * sx, 1.92 * o.sc * sy, 1.92 * o.sc * sx);
    o.g.rotation.y = (o.d * Math.PI) / 2;

    o.k -= dt;
    if (o.pw > 0) {
      o.pw -= dt;
      if (Math.random() < 0.35) {
        particles.emit(o.x, o.y + 1, 0, 0xff6d00, 1, 3, 6, 0.35, 0.9);
      }
    }
    if (o.y === 0 && Math.abs(vx) > 1) {
      o.st -= dt;
      if (o.st <= 0) {
        o.st = 0.18;
        if (o === me || isLocal2p) sfx.step();
        particles.emit(o.x - o.d * 0.2, 0.1, 0, isIce ? 0xe0f7fa : 0x7a502d, 2, 1.8, 5, 0.36, 0.75);
        particles.emit(o.x - o.d * 0.2, 0.1, 0, isIce ? 0xbae6fd : 0x4ade80, 1, 1.6, 5, 0.3, 0.6);
      }
    }

    if ((kl || kh) && o.k <= 0) {
      o.k = 0.38;
      o.kl = kl;
      o.kh = kh;
      const reach = 2.4 * Math.max(1, o.sc * 0.85) + (b.radius - 0.7);
      if (Math.hypot(b.p.x - (o.x + o.d * 1.45), b.p.y - o.y - 0.75) < reach) {
        const isSuper = o.pw > 0;
        const shot = computeSoccerShotVector({
          direction: o.d,
          isLob: o.kh,
          isSuper,
          charge01: isSuper ? 1.05 : 0.85,
          playerVx: o.vx,
          playerY: o.y,
        });
        b.v.set(shot.vx, shot.vy, 0);
        b.spinZ = shot.spinZ;
        const spdKmh = Math.round(Math.hypot(shot.vx, shot.vy) * 3.8);
        if (o === me) {
          playerShots++;
          topShotKmh = Math.max(topShotKmh, spdKmh);
          ch = Math.min(100, ch + 14);
        } else {
          aiCharge = Math.min(100, aiCharge + 10);
        }
        b.sq = 0.14;
        b.sqA = 'x';
        if (isSuper) {
          sfx.powerKick();
          particles.spawnShockwave(b.p.x, Math.max(0.2, b.p.y), 0, 0xff9100, 3.8, 0.38);
          particles.spawnImpactBurst(b.p.x, b.p.y, 0, o.d, 0.35, 0, 0xff9100, true);
          callbacks.onTriggerHitstop(0.075);
          if (o === me) triggerHaptic(0, 0.78, 0.45, 130);
          else if (isLocal2p) triggerHaptic(1, 0.78, 0.45, 130);
        } else {
          sfx.kick(1 + Math.min(0.3, Math.abs(o.vx) / 30));
          particles.emitSpark(b.p.x, b.p.y, 0, o.d * 6, 3, 0, 0xffe082, 6, 5, 14, 0.25, 0.85);
          if (o === me) triggerHaptic(0, 0.3, 0.18, 55);
          else if (isLocal2p) triggerHaptic(1, 0.3, 0.18, 55);
        }
        particles.emit(b.p.x, b.p.y, 0, isSuper ? 0xff6d00 : 0xffffff, 12, 7, 14, 0.55);
        shake = Math.max(shake, isSuper ? 0.45 : 0.22);
      } else {
        sfx.tone(180, 0.05, 'sine', 0.04);
      }
    }

    o.walkPhase += Math.abs(o.vx) * dt * 0.14;
    animateBean(o.g, clamp(Math.abs(o.vx) / 8, 0, 1), o.y > 0.05, o.walkPhase, cheer > 0);
    const rig = o.g.userData as Partial<BeanRig>;
    if (rig.lR) {
      if (o.k > 0.3) {
        rig.lR.rotation.x = 0.9;
        o.g.rotation.z = 0.1 * o.d;
      } else if (o.k > 0.12) {
        const p2 = 1 - (o.k - 0.12) / 0.18;
        rig.lR.rotation.x = 0.9 - p2 * 3.1;
        o.g.rotation.z = -0.22 * o.d;
        const aa = p2 * Math.PI;
        if (Math.random() < 0.5) {
          particles.emit(
            o.x + o.d * Math.sin(aa) * 1.5 * o.sc,
            o.y + 0.6 + Math.cos(aa) * 0.5,
            0,
            0xffee58,
            1,
            0.5,
            0,
            0.22,
            0.75
          );
        }
      } else {
        o.g.rotation.z = 0;
      }
    }
    if (rig.head) {
      rig.head.rotation.x = clamp(-(b.p.y - o.y - 1.2) * 0.08, -0.35, 0.25);
    }
  };

  emitHud();

  return {
    update(dt, t, simDt) {
      if (ended) return;

      // Responsive FOV & camera framing so BOTH full goals + nets stay comfortably visible across 16:10, 20:9 & portrait
      const aspect = camera.aspect || 1;
      const targetFov = aspect < 1 ? clamp(54 + (1 - aspect) * 20, 54, 68) : aspect < 1.85 ? 46 : 42;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-10 * dt));
        camera.updateProjectionMatrix();
      }

      if (celebrateT > 0 && pendingEndPayload) {
        celebrateT -= dt;
        const winnerBean =
          isOnlineGuest || (isLocal2p && S[1] > S[0])
            ? S[1] >= S[0]
              ? ai
              : me
            : pendingEndPayload.won
              ? me
              : ai;
        _camGoalTarget.set(winnerBean.x, 4.2, 8.6);
        camera.position.lerp(_camGoalTarget, 1 - Math.exp(-4.5 * dt));
        camera.lookAt(winnerBean.x, 2.2, 0);
        animateBean(winnerBean.g, 0.3, false, t, true);
        if (Math.random() < 0.35) {
          particles.emit(
            winnerBean.x + (Math.random() - 0.5) * 3,
            4.5,
            0,
            [0xffd700, 0xff1744, 0x00e5ff, 0x76ff03][(Math.random() * 4) | 0],
            3,
            5,
            10,
            0.7
          );
        }
        if (celebrateT <= 0) {
          ended = true;
          sfx.stopSoccerAudio();
          callbacks.onMatchEnd(pendingEndPayload);
        }
        return;
      }

      // Emote & Rocket-League Quick-Chat timers + triggers
      myEmoteT = Math.max(0, myEmoteT - dt);
      aiEmoteT = Math.max(0, aiEmoteT - dt);
      quickChatP1T = Math.max(0, quickChatP1T - dt);
      quickChatP2T = Math.max(0, quickChatP2T - dt);
      quickChatCd1 = Math.max(0, quickChatCd1 - dt);
      quickChatCd2 = Math.max(0, quickChatCd2 - dt);
      activePowerLabelT = Math.max(0, activePowerLabelT - dt);

      const requestedQc =
        input.justPressed.quickChat ??
        (input.justPressed.emote
          ? input.justPressed.emote === 'angry'
            ? 'shield'
            : input.justPressed.emote
          : null);
      if (requestedQc) {
        if (isOnlineGuest) {
          guestPendingChat = requestedQc;
          guestEmoteSeq++;
          triggerQuickChat('ai', requestedQc, guestEmoteSeq);
        } else {
          triggerQuickChat('me', requestedQc);
        }
        emitHud();
      }
      if (isLocal2p && input.p2.justPressed.quickChat) {
        triggerQuickChat('ai', input.p2.justPressed.quickChat);
        emitHud();
      }

      // Camera positioning + Trauma shake (keeps full pitch ±15.8m visible on desktop & wide screens)
      const mxp = (me.x + ai.x + b.p.x) / 3;
      const halfSpanNeeded = aspect >= 1.1 ? 15.8 : 11.5;
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const baseZForSpan = clamp(halfSpanNeeded / Math.max(0.28, tanHalf * aspect), 16.8, 25.5);
      const zd =
        baseZForSpan +
        clamp(Math.abs(me.x - ai.x) * 0.14 + Math.max(0, b.p.y - 5.5) * 0.35, 0, 3.6) -
        (Math.hypot(b.v.x, b.v.y) > 16 ? 0.65 : 0);
      const panWeight = aspect < 1.1 ? 0.72 : 0.14;
      cx2 += (mxp * panWeight - cx2) * Math.min(1, dt * 3.5);
      cz2 += (zd - cz2) * Math.min(1, dt * 3.2);
      camera.position.set(cx2, aspect < 1.1 ? 8.2 : 7.6, cz2);
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 1.6);
        const trauma = shake * shake * 2.2;
        camera.position.x += (Math.random() - 0.5) * trauma;
        camera.position.y += (Math.random() - 0.5) * trauma;
      }
      camera.lookAt(cx2, 2.75, -0.9);

      if (simDt <= 0) return;

      // Instant Goal Replay Playback (Zero-GC ring buffer)
      if (replayTimer > 0) {
        if (input.justPressed.skipReplay || input.justPressed.A || input.justPressed.B) {
          replayTimer = 0;
        } else {
          replayTimer -= dt;
          replayReadCursor = Math.min(rCount - 1, replayReadCursor + dt * 52);
          const offset = Math.max(0, rCount - 1 - Math.floor(replayReadCursor));
          const slot = (rHead - 1 - offset + REPLAY_CAP * 4) % REPLAY_CAP;
          b.p.set(rBx[slot], rBy[slot], 0);
          bm.rotation.z = rBrz[slot];
          me.g.position.set(rMx[slot], rMy[slot], 0);
          me.g.rotation.y = (rMd[slot] * Math.PI) / 2;
          ai.g.position.set(rAx[slot], rAy[slot], 0);
          ai.g.rotation.y = (rAd[slot] * Math.PI) / 2;
          bsh.position.x = b.p.x;
          bsh.scale.setScalar(clamp(1 - b.p.y * 0.06, 0.35, 1) * (b.radius / 0.7));
          meShadow.position.x = rMx[slot];
          meShadow.scale.setScalar(clamp(1 - rMy[slot] * 0.08, 0.4, 1) * me.sc);
          aiShadow.position.x = rAx[slot];
          aiShadow.scale.setScalar(clamp(1 - rAy[slot] * 0.08, 0.4, 1) * ai.sc);
          ballTrailMeshes.forEach((tm) => {
            tm.visible = false;
          });
          aimDots.forEach((d) => {
            d.visible = false;
          });
          hudTimer += dt;
          if (hudTimer >= 0.08) {
            hudTimer = 0;
            emitHud();
          }
          if (replayTimer <= 0 && pendingPostReplayReset) {
            pendingPostReplayReset = false;
            resetPositions();
          }
          return;
        }
        if (replayTimer <= 0 && pendingPostReplayReset) {
          pendingPostReplayReset = false;
          resetPositions();
        }
      }

      // Post-goal 0.25x brief slow-motion before Replay starts
      let effSimDt = simDt;
      if (slowMoTimer > 0) {
        slowMoTimer -= dt;
        effSimDt = simDt * 0.25;
        if (slowMoTimer <= 0 && rCount > 12) {
          replayTimer = 2.05;
          replayReadCursor = 0;
          emitHud();
          return;
        }
      }

      // Online Guest Client Loop (P2P ~50Hz + SnapshotBuffer interpolation, Firestore fallback)
      if (isOnlineGuest && soccerConfig.onlineRoomId) {
        const guestRight = Boolean(input.keys.KeyD || input.keys.ArrowRight || input.held.R);
        const guestLeft = Boolean(input.keys.KeyA || input.keys.ArrowLeft || input.held.L);
        const gDigitalX = (guestRight ? 1 : 0) - (guestLeft ? 1 : 0);
        const gMove = clamp(gDigitalX + input.moveX, -1, 1);

        if (input.justPressed.A) guestPendingJump = true;
        if (input.justPressed.D) guestPendingSuper = true;
        if (input.justPressed.dash) guestPendingDash = true;

        const hasActionPress = Boolean(
          input.justPressed.A ||
            input.justPressed.B ||
            input.justPressed.C ||
            input.justPressed.D ||
            input.justPressed.dash ||
            guestPendingChat
        );
        const p2pOpen = p2pChannel?.isOpen() ?? false;
        netSyncAccum += dt;
        firestoreBackupAccum += dt;

        if (netSyncAccum >= (p2pOpen ? 0.02 : 0.075) || hasActionPress) {
          netSyncAccum = 0;
          guestInputSeq++;
          const inpPayload: OnlineGuestInputPayload = {
            vx: Number(gMove.toFixed(2)),
            j: input.held.A || guestPendingJump ? 1 : 0,
            k: input.held.B ? 1 : 0,
            l: input.held.C ? 1 : 0,
            sup: input.held.D || guestPendingSuper ? 1 : 0,
            dash: input.held.dash || guestPendingDash ? 1 : 0,
            em: guestPendingChat,
            eseq: guestEmoteSeq,
            seq: guestInputSeq,
          };
          const sentP2P = p2pChannel?.sendInput(inpPayload) ?? false;
          if (!sentP2P || firestoreBackupAccum >= 0.55) {
            firestoreBackupAccum = 0;
            void pushGuestRoomInput(soccerConfig.onlineRoomId, inpPayload);
          }
          guestPendingJump = false;
          guestPendingSuper = false;
          guestPendingDash = false;
          guestPendingChat = '';
        }

        const sample = guestStateBuf.sample(performance.now(), 42, 0.09);
        if (sample) {
          const p = sample.prev.st;
          const n = sample.next.st;
          const a = sample.alpha;
          const ext = sample.extrapSec;
          const lerpVal = (v0: number, v1: number) => v0 + (v1 - v0) * a;
          const targetBx = lerpVal(p.bx, n.bx) + n.bvx * ext;
          const targetBy = Math.max(0.7, lerpVal(p.by, n.by) + n.bvy * ext);
          const targetHx = lerpVal(p.hx, n.hx);
          const targetHy = Math.max(0, lerpVal(p.hy, n.hy));
          const targetGx = lerpVal(p.gx, n.gx);
          const targetGy = Math.max(0, lerpVal(p.gy, n.gy));

          const smoothK = 1 - Math.exp(-32 * dt);
          b.p.x += (targetBx - b.p.x) * smoothK;
          b.p.y += (targetBy - b.p.y) * smoothK;
          b.v.set(n.bvx, n.bvy, 0);

          const prevMeX = me.x;
          const prevAiX = ai.x;
          me.x += (targetHx - me.x) * smoothK;
          me.y += (targetHy - me.y) * smoothK;
          me.d = n.hd || 1;
          me.vx = (me.x - prevMeX) / Math.max(0.008, dt);
          me.k = n.hk > 0 ? 0.24 : 0;
          me.ice = n.hic > 0 ? 1 : 0;
          me.giant = n.hgi > 0 ? 1 : 0;
          me.pw = n.hpw === 'fireball' ? 1 : 0;
          me.sc += ((me.giant > 0 ? 1.52 : 1) - me.sc) * Math.min(1, dt * 10);

          ai.x += (targetGx - ai.x) * smoothK;
          ai.y += (targetGy - ai.y) * smoothK;
          ai.d = n.gd || -1;
          ai.vx = (ai.x - prevAiX) / Math.max(0.008, dt);
          ai.k = n.gk > 0 ? 0.24 : 0;
          ai.ice = n.gic > 0 ? 1 : 0;
          ai.giant = n.ggi > 0 ? 1 : 0;
          ai.pw = n.gpw === 'fireball' ? 1 : 0;
          ai.sc += ((ai.giant > 0 ? 1.52 : 1) - ai.sc) * Math.min(1, dt * 10);

          goals[-1].scale.y += ((n.hpw === 'minigoal' ? 0.55 : 1) - goals[-1].scale.y) * Math.min(1, dt * 8);
          goals[1].scale.y += ((n.gpw === 'minigoal' ? 0.55 : 1) - goals[1].scale.y) * Math.min(1, dt * 8);
        }

        me.g.position.set(me.x, me.y, 0);
        me.g.scale.setScalar(1.92 * me.sc);
        me.g.rotation.y = (me.d * Math.PI) / 2;
        me.walkPhase += Math.abs(me.vx) * dt * 0.14;
        animateBean(me.g, clamp(Math.abs(me.vx) / 8, 0, 1), me.y > 0.05, me.walkPhase, cheer > 0);

        ai.g.position.set(ai.x, ai.y, 0);
        ai.g.scale.setScalar(1.92 * ai.sc);
        ai.g.rotation.y = (ai.d * Math.PI) / 2;
        ai.walkPhase += Math.abs(ai.vx) * dt * 0.14;
        animateBean(ai.g, clamp(Math.abs(ai.vx) / 8, 0, 1), ai.y > 0.05, ai.walkPhase, cheer > 0);

        aiCharge = Math.min(100, aiCharge + dt * 7.5);
        bsh.position.x = b.p.x;
        bsh.scale.setScalar(clamp(1 - b.p.y * 0.06, 0.35, 1));
        meShadow.position.x = me.x;
        aiShadow.position.x = ai.x;
        aiIceBox.visible = ai.ice > 0;
        aiIceBox.position.set(ai.x, ai.y + 1.7, 0);
        meIceBox.visible = me.ice > 0;
        meIceBox.position.set(me.x, me.y + 1.7, 0);
        arrow.position.set(ai.x, ai.y + 4.9 * ai.sc + Math.sin(t * 5) * 0.15, 0);
        arrowP2.visible = false;
        aura.position.set(me.x, me.y + 0.15, 0);
        (aura.material as THREE.MeshBasicMaterial).opacity = me.pw > 0 || me.giant > 0 ? 0.85 : 0;
        auraP2.position.set(ai.x, ai.y + 0.15, 0);
        (auraP2.material as THREE.MeshBasicMaterial).opacity = ai.pw > 0 || ai.giant > 0 ? 0.85 : 0;
        bm.rotation.z -= (b.v.x * dt) / 0.7;

        cheer = Math.max(0, cheer - dt);
        jumboGoalFlash = Math.max(0, jumboGoalFlash - dt);
        if (netF > 0) {
          netF -= dt;
          const n = nets[netSide];
          if (n) {
            n.scale.x = 1 + Math.sin(netF * 28) * 0.28 * netF;
            n.position.x = netSide * (1.5 + Math.sin(netF * 28) * 0.48 * netF);
          }
        }
        lt.offset.x += dt * 0.12;
        hudTimer += dt;
        if (hudTimer >= 0.08) {
          hudTimer = 0;
          updateJumbotron(S[0], S[1], time, golden, jumboGoalFlash, p1DisplayLabel, p2DisplayLabel);
          emitHud();
        }
        return;
      }

      // Match Timer & Urgent Countdown Beeps
      if (!golden && !pendingPostReplayReset) {
        time -= effSimDt;
        const ceilSec = Math.ceil(time);
        if (ceilSec > 0 && ceilSec <= 5 && ceilSec < lastCountdownSec) {
          lastCountdownSec = ceilSec;
          sfx.countdownBeep(ceilSec);
        }
        if (time <= 0) {
          if (S[0] === S[1]) {
            golden = true;
            callbacks.onBannerMsg('هدف ذهبي!');
            sfx.whistle();
            if (hemL) hemL.color.setHex(0xff5252);
            if (dirL) dirL.color.setHex(0xff8a80);
          } else {
            sfx.whistle();
            const won = isLocal2p ? true : S[0] > S[1];
            if (won) {
              sfx.win();
              sfx.fireworks();
            }
            if (isOnlineHost && soccerConfig.onlineRoomId) {
              void pushHostRoomState(
                soccerConfig.onlineRoomId,
                {
                  t: 0,
                  g: 0,
                  s0: S[0],
                  s1: S[1],
                  bx: b.p.x,
                  by: b.p.y,
                  bvx: b.v.x,
                  bvy: b.v.y,
                  hx: me.x,
                  hy: me.y,
                  hd: me.d,
                  hk: me.k > 0 ? 1 : 0,
                  hpw: me.pw > 0 ? 'fireball' : '',
                  hgi: me.giant > 0 ? 1 : 0,
                  hic: me.ice > 0 ? 1 : 0,
                  gx: ai.x,
                  gy: ai.y,
                  gd: ai.d,
                  gk: ai.k > 0 ? 1 : 0,
                  gpw: ai.pw > 0 ? 'fireball' : '',
                  ggi: ai.giant > 0 ? 1 : 0,
                  gic: ai.ice > 0 ? 1 : 0,
                  hem: quickChatP1?.id ?? '',
                  heq: quickChatP1?.seq ?? 0,
                  rem: quickChatP2?.id ?? '',
                  req: quickChatP2?.seq ?? 0,
                  seq: ++hostStateSeq,
                },
                'finished'
              );
            }
            cheer = 2.4;
            celebrateT = 1.15;
            pendingEndPayload = buildEndPayload(won, false);
            return;
          }
        }
      }

      // Ambient Stadium Crowd Audio + Danger Intensity
      const danger01 = clamp(Math.abs(b.p.x) / L, 0, 1);
      sfx.updateSoccerAudio(dt, cheer > 0 ? 1 : danger01 * 0.85, golden ? 10 : time, false);

      cheer = Math.max(0, cheer - effSimDt);
      jumboGoalFlash = Math.max(0, jumboGoalFlash - dt);

      if (snowGeo && snowPos) {
        for (let i = 0; i < snowPos.length / 3; i++) {
          snowPos[i * 3 + 1] -= effSimDt * (1.8 + (i % 3) * 0.5);
          snowPos[i * 3] += Math.sin(t + i) * effSimDt * 0.6;
          if (snowPos[i * 3 + 1] < 0) snowPos[i * 3 + 1] = 11;
        }
        snowGeo.attributes.position.needsUpdate = true;
      }

      // Mini-Goal Power Scaling on Left & Right Goals
      const leftGoalScale = miniGoalTimer > 0 ? 0.55 : 1;
      if (miniGoalTimer > 0) miniGoalTimer -= effSimDt;
      goals[-1].scale.y += (leftGoalScale - goals[-1].scale.y) * Math.min(1, effSimDt * 8);
      const rightGoalScale = p2MiniGoalTimer > 0 ? 0.55 : 1;
      if (p2MiniGoalTimer > 0) p2MiniGoalTimer -= effSimDt;
      goals[1].scale.y += (rightGoalScale - goals[1].scale.y) * Math.min(1, effSimDt * 8);
      const leftCurGH = GH * goals[-1].scale.y;
      const rightCurGH = GH * goals[1].scale.y;

      // Crossbar Flash Decay
      [-1, 1].forEach((side) => {
        if (postFlash[side] > 0) {
          postFlash[side] -= dt;
          goalPostMats[side].emissive.setHex(0xffffff);
          goalPostMats[side].emissiveIntensity = clamp(postFlash[side] * 3.5, 0, 1);
        } else {
          goalPostMats[side].emissiveIntensity = 0;
        }
      });

      // Spring Elastic Goal Net Oscillation
      if (netF > 0) {
        netF -= effSimDt;
        netM.color.setHex(netF > 0 && Math.floor(netF * 16) % 2 ? 0xffd740 : 0xffffff);
        const n = nets[netSide];
        if (n) {
          n.scale.x = 1 + Math.sin(netF * 28) * 0.28 * netF;
          n.position.x = netSide * (1.5 + Math.sin(netF * 28) * 0.48 * netF);
        }
      } else {
        [-1, 1].forEach((s) => {
          nets[s].scale.x = 1;
          nets[s].position.x = s * 1.5;
        });
      }

      const activateSuperFor = (who: 'me' | 'ai') => {
        if (who === 'me') {
          ch = 0;
          const chosenSuper = SUPER_ORDER[superIdx % SUPER_ORDER.length];
          superIdx++;
          sfx.boost();
          shake = 0.5;
          triggerHaptic(0, 0.7, 0.4, 140);
          if (chosenSuper === 'fireball') {
            me.pw = 6.5;
            activePowerLabel = 'كرة نارية!';
          } else if (chosenSuper === 'freeze') {
            ai.ice = 3.2;
            sfx.iceCrack();
            triggerEmote('ai', '🥶');
            activePowerLabel = 'تجميد الخصم!';
          } else if (chosenSuper === 'giant') {
            me.giant = 6.5;
            activePowerLabel = 'وضع العملاق!';
          } else {
            miniGoalTimer = 7.0;
            activePowerLabel = 'مرمى مصغّر!';
          }
          activePowerLabelT = 3.2;
          callbacks.onBannerMsg(activePowerLabel);
        } else {
          aiCharge = 0;
          const chosenSuper = SUPER_ORDER[p2SuperIdx % SUPER_ORDER.length];
          p2SuperIdx++;
          sfx.boost();
          shake = 0.5;
          if (isLocal2p) triggerHaptic(1, 0.7, 0.4, 140);
          let lbl = 'كرة نارية!';
          if (chosenSuper === 'fireball') {
            ai.pw = 6.5;
            lbl = `${p2DisplayLabel}: كرة نارية!`;
          } else if (chosenSuper === 'freeze') {
            me.ice = 3.2;
            sfx.iceCrack();
            triggerEmote('me', '🥶');
            lbl = `${p2DisplayLabel}: تجميد!`;
          } else if (chosenSuper === 'giant') {
            ai.giant = 6.5;
            lbl = `${p2DisplayLabel}: عملاق!`;
          } else {
            p2MiniGoalTimer = 7.0;
            lbl = `${p2DisplayLabel}: مرمى مصغّر!`;
          }
          activePowerLabel = lbl;
          activePowerLabelT = 3.2;
          callbacks.onBannerMsg(lbl);
        }
      };

      // 4-Super Power Activation (P1 & Local2P / Online Guest)
      if (me.pw <= 0) ch = Math.min(100, ch + effSimDt * 7.5);
      if (isLocal2p || isOnlineHost) {
        if (ai.pw <= 0) aiCharge = Math.min(100, aiCharge + effSimDt * 7.5);
      }
      if (input.justPressed.D && ch >= 100 && me.ice <= 0) {
        activateSuperFor('me');
      }

      // Mystery Box Spawning & Modifiers
      if (mysteryTimer > 0) {
        mysteryTimer -= effSimDt;
        if (mysteryTimer <= 0) {
          mysteryEffect = 'none';
          mysteryLabel = null;
        }
      }
      if (!mysteryActive) {
        mysterySpawnT -= effSimDt;
        if (mysterySpawnT <= 0) {
          mysteryActive = true;
          mysterySpawnT = 20;
          mysteryBox.position.set(0, 2.7, 0);
          mysteryBox.visible = true;
          particles.spawnShockwave(0, 0.2, 0, 0xe040fb, 3.2, 0.4);
        }
      } else {
        mysteryBox.rotation.y = t * 2.4;
        mysteryBox.position.y = 2.6 + Math.sin(t * 4) * 0.25;
        const hitByBall = Math.hypot(b.p.x - mysteryBox.position.x, b.p.y - mysteryBox.position.y) < b.radius + 0.9;
        const hitByPlayer =
          Math.hypot(me.x - mysteryBox.position.x, me.y + 1.4 - mysteryBox.position.y) < 1.8 ||
          ((isLocal2p || isOnlineHost) &&
            Math.hypot(ai.x - mysteryBox.position.x, ai.y + 1.4 - mysteryBox.position.y) < 1.8);
        if (hitByBall || hitByPlayer) {
          mysteryActive = false;
          mysteryBox.visible = false;
          sfx.pickup();
          particles.emit(0, 2.6, 0, 0xffd54f, 14, 8, 12, 0.55);
          const roll = (Math.random() * 3) | 0;
          mysteryTimer = 9.0;
          if (roll === 0) {
            mysteryEffect = 'giant_ball';
            mysteryLabel = 'كرة عملاقة!';
          } else if (roll === 1) {
            mysteryEffect = 'ghost_ball';
            mysteryLabel = 'كرة شبحية!';
          } else {
            mysteryEffect = 'double_goal';
            mysteryLabel = 'هدف مضاعف 2x!';
          }
          callbacks.onBannerMsg(`صندوق الحظ: ${mysteryLabel}`);
        }
      }

      // Ball Size & Ghost Look from Mystery Box + Fireball Glow
      const targetBallRadius = mysteryEffect === 'giant_ball' ? 1.08 : 0.7;
      b.radius += (targetBallRadius - b.radius) * Math.min(1, effSimDt * 8);
      const ballRelScale = b.radius / 0.7;
      if (mysteryEffect === 'ghost_ball') {
        ballM.opacity = 0.28 + 0.38 * Math.abs(Math.sin(t * 7));
      } else {
        ballM.opacity = 1;
      }

      if (input.justPressed.dash && me.dashCd <= 0 && me.ice <= 0) {
        me.dashTime = 0.14;
        me.dashCd = 1.6;
        sfx.boost();
        particles.emit(me.x, me.y + 0.8, 0, 0x40c4ff, 8, 5, 4, 0.35);
      }

      aura.position.x = me.x;
      aura.position.y = me.y + 0.15;
      (aura.material as THREE.MeshBasicMaterial).opacity = me.pw > 0 || me.giant > 0 ? 0.85 : 0;
      aura.scale.setScalar((1 + Math.sin(t * 12) * 0.1) * me.sc);

      auraP2.position.x = ai.x;
      auraP2.position.y = ai.y + 0.15;
      (auraP2.material as THREE.MeshBasicMaterial).opacity = ai.pw > 0 || ai.giant > 0 ? 0.85 : 0;
      auraP2.scale.setScalar((1 + Math.sin(t * 12) * 0.1) * ai.sc);

      aiIceBox.visible = ai.ice > 0;
      aiIceBox.position.set(ai.x, ai.y + 1.7, 0);
      meIceBox.visible = me.ice > 0;
      meIceBox.position.set(me.x, me.y + 1.7, 0);

      ballM.emissive.setHex(
        me.pw > 0 || ai.pw > 0 ? 0xff3d00 : mysteryEffect === 'double_goal' ? 0xeab308 : 0x000000
      );
      ballM.emissiveIntensity = me.pw > 0 || ai.pw > 0 ? 0.85 : mysteryEffect === 'double_goal' ? 0.35 : 0;

      if (input.justPressed.A) jumpBuffer = 0.12;
      else jumpBuffer = Math.max(0, jumpBuffer - effSimDt);
      if (!input.held.A && me.vy > 5) me.vy *= 0.85;

      // In local2p without pad2, ArrowKeys drive P2, so P1 moves via WASD + held.L/R (touch/pad)
      const splitKbForP2 = isLocal2p && !input.p2.connected;
      const moveRight = Boolean(input.keys.KeyD || (!splitKbForP2 && input.keys.ArrowRight) || input.held.R);
      const moveLeft = Boolean(input.keys.KeyA || (!splitKbForP2 && input.keys.ArrowLeft) || input.held.L);
      const digitalX = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
      const vxInput = clamp(digitalX + input.moveX, -1, 1) * 11.0;
      const jumped = jumpBuffer > 0 && me.coyote > 0;
      if (jumped) jumpBuffer = 0;

      // P2 / Online Guest Input Resolution
      let p2Vx = 0;
      let p2Jumped = false;
      let p2KLow = false;
      let p2KHigh = false;
      if (isLocal2p) {
        if (input.p2.justPressed.A) p2JumpBuffer = 0.12;
        else p2JumpBuffer = Math.max(0, p2JumpBuffer - effSimDt);
        if (!input.p2.held.A && ai.vy > 5) ai.vy *= 0.85;
        if (input.p2.justPressed.dash && ai.dashCd <= 0 && ai.ice <= 0) {
          ai.dashTime = 0.14;
          ai.dashCd = 1.6;
          sfx.boost();
          particles.emit(ai.x, ai.y + 0.8, 0, 0x38bdf8, 8, 5, 4, 0.35);
        }
        if (input.p2.justPressed.D && aiCharge >= 100 && ai.ice <= 0) {
          activateSuperFor('ai');
        }
        p2Vx = clamp(input.p2.moveX, -1, 1) * 11.0;
        p2Jumped = p2JumpBuffer > 0 && ai.coyote > 0;
        if (p2Jumped) p2JumpBuffer = 0;
        p2KLow = input.p2.held.B;
        p2KHigh = input.p2.held.C;
      } else if (isOnlineHost && latestGuestInput) {
        const gi = latestGuestInput;
        const justJ = gi.j > 0 && prevRemoteJump === 0;
        const justSup = gi.sup > 0 && prevRemoteSuper === 0;
        const justDash = gi.dash > 0 && prevRemoteDash === 0;
        prevRemoteJump = gi.j;
        prevRemoteSuper = gi.sup;
        prevRemoteDash = gi.dash;
        if (justJ) p2JumpBuffer = 0.14;
        else p2JumpBuffer = Math.max(0, p2JumpBuffer - effSimDt);
        if (justDash && ai.dashCd <= 0 && ai.ice <= 0) {
          ai.dashTime = 0.14;
          ai.dashCd = 1.6;
          sfx.boost();
          particles.emit(ai.x, ai.y + 0.8, 0, 0x38bdf8, 8, 5, 4, 0.35);
        }
        if (justSup && aiCharge >= 100 && ai.ice <= 0) {
          activateSuperFor('ai');
        }
        p2Vx = clamp(gi.vx, -1, 1) * 11.0;
        p2Jumped = p2JumpBuffer > 0 && ai.coyote > 0;
        if (p2Jumped) p2JumpBuffer = 0;
        p2KLow = gi.k > 0;
        p2KHigh = gi.l > 0;
      }

      // Sub-stepped Fixed 120Hz Physics Loop
      physAccum = Math.min(physAccum + effSimDt, 0.05);
      const df = callbacks.getSave().df ?? 1;

      while (physAccum >= FIXED_DT) {
        physAccum -= FIXED_DT;

        stepPlayer(me, vxInput, jumped && physAccum < FIXED_DT * 1.1, input.held.B, input.held.C, FIXED_DT);

        if (isLocal2p || isOnlineHost) {
          stepPlayer(ai, p2Vx, p2Jumped && physAccum < FIXED_DT * 1.1, p2KLow, p2KHigh, FIXED_DT);
        } else {
          ai.think -= FIXED_DT;
          if (ai.think <= 0) {
            ai.think = [0.16, 0.12, 0.08][clamp(df, 0, 2)];
            const aiAct = chooseSoccerAiAction({
              aiX: ai.x,
              aiY: ai.y,
              playerX: me.x,
              ballX: b.p.x,
              ballY: b.p.y,
              ballVx: b.v.x,
              ballVy: b.v.y,
              pitchHalfLength: L,
              personality: personalityMeta.id,
              difficulty: df,
              timeLeft: golden ? 10 : time,
              aiCharge,
              playerScore: S[0],
              aiScore: S[1],
            });
            ai.tx = aiAct.targetX;
            ai.jcmd = aiAct.wantJump;
            ai.kcmd = aiAct.kickMode;
            ai.aiSpeedMul = aiAct.speedScale;
            if (aiAct.wantSuper && aiCharge >= 100 && df >= 1) {
              aiCharge = 0;
              if (Math.random() < 0.45 && me.ice <= 0) {
                me.ice = 2.1;
                sfx.iceCrack();
                callbacks.onBannerMsg('الخصم جمّدك! اضغط بسرعة للتحرر!');
              } else {
                ai.pw = 4.5;
              }
            }
          }

          stepPlayer(
            ai,
            Math.abs(ai.tx - ai.x) > 0.45 ? Math.sign(ai.tx - ai.x) * 7.8 * ai.aiSpeedMul : 0,
            ai.jcmd,
            ai.kcmd === 1,
            ai.kcmd === 2,
            FIXED_DT
          );
        }

        // Player-to-Player Elastic Separation
        const minSep = 0.78 * (me.sc + ai.sc);
        const pdx = ai.x - me.x;
        if (Math.abs(pdx) < minSep && Math.abs(ai.y - me.y) < 1.85 * Math.max(me.sc, ai.sc)) {
          const s = Math.sign(pdx || 1);
          const ov = (minSep - Math.abs(pdx)) * 0.5;
          me.x -= s * ov;
          ai.x += s * ov;
          if (Math.abs(me.vx - ai.vx) > 6 && t - prevHitTime > 0.25) {
            prevHitTime = t;
            sfx.bump();
          }
          me.imp = -s * 3.4;
          ai.imp = s * 3.4;
        }

        // Possession telemetry
        if (Math.abs(b.p.x - me.x) < Math.abs(b.p.x - ai.x)) playerPossTime += FIXED_DT;
        else aiPossTime += FIXED_DT;

        // Ball Aerodynamics (Gravity + Magnus Curve Spin)
        b.v.y -= 26 * FIXED_DT;
        const aero = stepBallMagnusSpin({ vx: b.v.x, vy: b.v.y, spinZ: b.spinZ, dt: FIXED_DT });
        b.v.x = aero.vx;
        b.v.y = aero.vy;
        b.spinZ = aero.spinZ;
        b.p.addScaledVector(b.v, FIXED_DT);
        b.p.z = 0;

        // Floor Bounce
        if (b.p.y < b.radius) {
          b.p.y = b.radius;
          if (b.v.y < -3) {
            sfx.turfBounce();
            particles.emit(b.p.x, 0.15, 0, isIce ? 0xe0f7fa : 0xa5d6a7, 4, 3, 10, 0.35, 0.75);
            b.sq = 0.1;
            b.sqA = 'y';
          }
          b.v.y *= -0.78;
          b.v.x *= floorFriction;
        }
        // Stadium Ceiling Rebound
        if (b.p.y > 8.4) {
          b.p.y = 8.4;
          b.v.y = -Math.abs(b.v.y) * 0.65;
        }

        // Crossbar Colliders + Impact White Flash
        [-1, 1].forEach((q) => {
          const gh2 = q > 0 ? rightCurGH : leftCurGH;
          const dx = b.p.x - q * L;
          const dy = b.p.y - gh2;
          const d = Math.hypot(dx, dy);
          const colDist = b.radius + 0.2;
          if (d < colDist && d > 0) {
            const nx = dx / d;
            const ny = dy / d;
            const vn = b.v.x * nx + b.v.y * ny;
            b.p.x += nx * (colDist - d);
            b.p.y += ny * (colDist - d);
            if (vn < 0) {
              b.v.x -= 1.45 * vn * nx;
              b.v.y -= 1.45 * vn * ny;
              postFlash[q] = 0.22;
              sfx.clang();
              shake = 0.55;
              b.sq = 0.12;
              b.sqA = 'x';
              particles.spawnImpactBurst(b.p.x, b.p.y, 0, nx, ny, 0, 0xffe066, false);
              triggerHaptic(0, 0.42, 0.26, 85);
              callbacks.onTriggerHitstop(0.04);
            }
          }
        });

        // Goal / Post / Wall Resolution
        if (!pendingPostReplayReset) {
          const sg = Math.sign(b.p.x) || 1;
          const goalOutcome = resolveSoccerGoal({
            ballX: b.p.x,
            ballY: b.p.y,
            pitchHalfLength: L,
            leftGoalHeight: leftCurGH,
            rightGoalHeight: rightCurGH,
          });

          if (goalOutcome.hitWallAbove) {
            b.p.x = sg * (L - b.radius);
            b.v.x *= -0.8;
          } else if (goalOutcome.hitRoof) {
            const hitGH = sg > 0 ? rightCurGH : leftCurGH;
            b.p.y = hitGH + 1.1;
            b.p.x = sg * (L - 0.65);
            b.v.x = -sg * Math.max(6.2, Math.abs(b.v.x) * 0.85);
            b.v.y = Math.max(4.6, Math.abs(b.v.y) * 0.65);
            postFlash[sg] = 0.22;
            sfx.clang();
          } else if (goalOutcome.scored) {
            const isPlayerGoal = goalOutcome.scored === 'player';
            const goalPts = mysteryEffect === 'double_goal' ? 2 : 1;
            S[isPlayerGoal ? 0 : 1] += goalPts;
            if (isPlayerGoal) {
              callbacks.onChallengeEvent('goal', goalPts);
              triggerEmote('ai', '😡');
              triggerEmote('me', '😄');
            } else {
              triggerEmote('ai', '😄');
            }
            netSide = sg;
            shake = 0.9;
            cheer = 2.8;
            netF = 1.05;
            jumboGoalFlash = 1.8;
            [0xffd700, 0xff1744, 0x00e5ff, 0x76ff03].forEach((cc) =>
              particles.emit(b.p.x, b.p.y, 0, cc, 12, 12, 14, 0.75)
            );
            particles.spawnShockwave(b.p.x, 1.4, 0, isPlayerGoal ? 0xffd54f : 0x38bdf8, 4.6, 0.5);
            sfx.crowd(isPlayerGoal || isLocal2p);
            triggerHaptic(0, 0.8, 0.5, 170);
            if (isLocal2p) triggerHaptic(1, 0.8, 0.5, 170);
            callbacks.onTriggerHitstop(0.06);

            if (isOnlineHost && soccerConfig.onlineRoomId) {
              void pushHostRoomState(
                soccerConfig.onlineRoomId,
                {
                  t: time,
                  g: golden ? 1 : 0,
                  s0: S[0],
                  s1: S[1],
                  bx: b.p.x,
                  by: b.p.y,
                  bvx: b.v.x,
                  bvy: b.v.y,
                  hx: me.x,
                  hy: me.y,
                  hd: me.d,
                  hk: me.k > 0 ? 1 : 0,
                  hpw: me.pw > 0 ? 'fireball' : miniGoalTimer > 0 ? 'minigoal' : '',
                  hgi: me.giant > 0 ? 1 : 0,
                  hic: me.ice > 0 ? 1 : 0,
                  gx: ai.x,
                  gy: ai.y,
                  gd: ai.d,
                  gk: ai.k > 0 ? 1 : 0,
                  gpw: ai.pw > 0 ? 'fireball' : p2MiniGoalTimer > 0 ? 'minigoal' : '',
                  ggi: ai.giant > 0 ? 1 : 0,
                  gic: ai.ice > 0 ? 1 : 0,
                  hem: quickChatP1?.id ?? '',
                  heq: quickChatP1?.seq ?? 0,
                  rem: quickChatP2?.id ?? '',
                  req: quickChatP2?.seq ?? 0,
                  seq: ++hostStateSeq,
                },
                golden ? 'finished' : 'playing'
              );
            }

            if (golden) {
              if (isPlayerGoal || isLocal2p) {
                sfx.win();
                sfx.fireworks();
              }
              cheer = 2.4;
              celebrateT = 1.15;
              pendingEndPayload = buildEndPayload(isLocal2p ? true : isPlayerGoal, true);
              return;
            }

            callbacks.onBannerMsg(
              goalPts > 1
                ? isPlayerGoal
                  ? `هدف مضاعف 2x لـ${p1DisplayLabel}!!`
                  : `هدف مضاعف 2x لـ${p2DisplayLabel}!!`
                : isLocal2p
                  ? isPlayerGoal
                    ? 'هدف لـ لاعب 1!'
                    : 'هدف لـ لاعب 2!'
                  : isPlayerGoal
                    ? 'هدف رائع!'
                    : 'هدف للخصم!'
            );
            if (isOnlineHost) {
              resetPositions();
            } else {
              slowMoTimer = 0.55;
              pendingPostReplayReset = true;
            }
            break;
          }
        }

        // Player Body & Header Ball Collisions
        [me, ai].forEach((o) => {
          [0.9, 2.1].forEach((h0, hi) => {
            const h = h0 * o.sc;
            const R2 = 1.05 * o.sc + b.radius;
            const dx = b.p.x - o.x;
            const dy = b.p.y - o.y - h;
            const d = Math.hypot(dx, dy);
            if (d < R2 && d > 0) {
              const nx = dx / d;
              const ny = dy / d;
              const vn = b.v.x * nx + b.v.y * ny;
              b.p.x += nx * (R2 - d);
              b.p.y += ny * (R2 - d);
              if (vn < 0) {
                b.v.x -= 1.6 * vn * nx;
                b.v.y -= 1.6 * vn * ny;
              }
              b.v.x += o.vx * 0.5 + nx * 2;
              b.v.y += ny * 2;
              b.sq = 0.1;
              b.sqA = 'x';
              if (o === me) ch = Math.min(100, ch + 8);
              else aiCharge = Math.min(100, aiCharge + 7);
              if (o === ai && me.pw > 0) ai.imp = 12;
              if (hi && o.y > 0.35) {
                b.v.x = o.d * 21.5;
                b.v.y = Math.min(b.v.y, -4.5);
                b.spinZ = -o.d * 4.5;
                if (o === me) {
                  playerShots++;
                  topShotKmh = Math.max(topShotKmh, Math.round(Math.hypot(b.v.x, b.v.y) * 3.8));
                }
                particles.emit(b.p.x, b.p.y, 0, 0xffd740, 8, 6, 10, 0.5);
                sfx.header();
              }
            }
          });
        });
      }

      // Record current tick into Zero-GC Replay Ring Buffer
      if (!pendingPostReplayReset) {
        rBx[rHead] = b.p.x;
        rBy[rHead] = b.p.y;
        rBrz[rHead] = bm.rotation.z;
        rMx[rHead] = me.x;
        rMy[rHead] = me.y;
        rMd[rHead] = me.d;
        rAx[rHead] = ai.x;
        rAy[rHead] = ai.y;
        rAd[rHead] = ai.d;
        rHead = (rHead + 1) % REPLAY_CAP;
        rCount = Math.min(REPLAY_CAP, rCount + 1);
      }

      // Visual Updates (Ball Rotation, Soft Contact Shadows, 6-Layer Motion Trail, Fireball Aim, Crowd & Glow Sticks)
      bsh.position.x = b.p.x;
      bsh.scale.setScalar(clamp(1 - b.p.y * 0.06, 0.35, 1) * ballRelScale);
      (bsh.material as THREE.MeshBasicMaterial).opacity = clamp(0.75 - b.p.y * 0.06, 0.24, 0.75);

      meShadow.position.x = me.x;
      meShadow.scale.setScalar(clamp(1 - me.y * 0.08, 0.42, 1) * me.sc);
      (meShadow.material as THREE.MeshBasicMaterial).opacity = clamp(0.66 - me.y * 0.08, 0.2, 0.66);

      aiShadow.position.x = ai.x;
      aiShadow.scale.setScalar(clamp(1 - ai.y * 0.08, 0.42, 1) * ai.sc);
      (aiShadow.material as THREE.MeshBasicMaterial).opacity = clamp(0.66 - ai.y * 0.08, 0.2, 0.66);

      if (b.p.y > 3.6) {
        const alpha = clamp((b.p.y - 3.6) / 3.0, 0, 0.85);
        landingMarker.position.x = b.p.x;
        landingRingMat.opacity = alpha * (0.65 + 0.35 * Math.sin(t * 10));
        landingMarker.scale.setScalar(0.95 + Math.sin(t * 10) * 0.18);
        highDropArrow.position.set(b.p.x, 0.07, 0);
        highDropArrow.scale.setScalar(1.0 + Math.cos(t * 10) * 0.15);
        (highDropArrow.material as THREE.MeshBasicMaterial).opacity =
          b.p.y > 6.2 ? clamp((b.p.y - 6.2) / 1.4, 0, 0.65) : 0;
      } else {
        landingRingMat.opacity = 0;
        (highDropArrow.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      if (b.sq > 0) {
        b.sq -= effSimDt;
        const k = b.sq * 2.5;
        bm.scale.set(
          (b.sqA === 'x' ? 1 - k : 1 + k) * ballRelScale,
          (b.sqA === 'y' ? 1 - k : 1 + k) * ballRelScale,
          (1 + k * 0.5) * ballRelScale
        );
      } else {
        bm.scale.setScalar(ballRelScale);
      }

      bm.rotation.z -= (b.v.x * effSimDt) / Math.max(0.4, b.radius);
      const bSpeed = Math.hypot(b.v.x, b.v.y);

      // Sleek Translucent Motion Trail Behind Moving / Giant / Fireball Shots
      const trailActive = bSpeed > 4.2 || me.pw > 0 || mysteryEffect === 'giant_ball';
      const trailLen = clamp(bSpeed * 0.045, 0.35, 1.35);
      const vxDir = bSpeed > 0.5 ? b.v.x / bSpeed : -1;
      const vyDir = bSpeed > 0.5 ? b.v.y / bSpeed : 0;
      const vAngle = Math.atan2(vyDir, vxDir);
      for (let i = 0; i < ballTrailMeshes.length; i++) {
        const tm = ballTrailMeshes[i];
        const tMat = tm.material as THREE.MeshBasicMaterial;
        if (!trailActive) {
          tm.visible = false;
          continue;
        }
        tm.visible = true;
        const distBack = (i + 1) * trailLen * 0.42 * ballRelScale;
        tm.position.set(b.p.x - vxDir * distBack, Math.max(0.32, b.p.y - vyDir * distBack), -0.05 - i * 0.03);
        tm.rotation.set(0, 0, vAngle);
        const sFade = (1 - i * 0.12) * ballRelScale;
        tm.scale.set(sFade * (1.28 + trailLen * 0.32), sFade * 0.86, sFade * 0.86);
        tMat.color.setHex(me.pw > 0 ? 0xff9100 : i % 2 === 0 ? 0xbfefff : 0xffffff);
        tMat.opacity = clamp((bSpeed / 22 + (mysteryEffect === 'giant_ball' ? 0.3 : 0.08)) * (0.28 - i * 0.04), 0.03, 0.32);
      }

      if (bSpeed > 15 && Math.random() < 0.75) {
        particles.emit(
          b.p.x,
          b.p.y,
          0,
          me.pw > 0 ? 0xff3d00 : bSpeed > 24 ? 0xffd54f : 0x7dd3fc,
          1,
          0.6,
          0,
          0.25,
          me.pw > 0 ? 1.45 : 1.15
        );
      }
      arrow.position.set(me.x, me.y + 4.9 * me.sc + Math.sin(t * 5) * 0.15, 0);
      if (isLocal2p) {
        arrowP2.visible = true;
        arrowP2.position.set(ai.x, ai.y + 4.9 * ai.sc + Math.sin(t * 5 + 1.5) * 0.15, 0);
      } else {
        arrowP2.visible = false;
      }

      // Show glowing aiming arc when Fireball Power is active
      if (me.pw > 0 && Math.abs(b.p.x - me.x) < 4.5) {
        const preview = computeSoccerShotVector({
          direction: me.d,
          isLob: input.held.C,
          isSuper: true,
          charge01: 1.05,
          playerVx: me.vx,
          playerY: me.y,
        });
        let px = b.p.x;
        let py = b.p.y;
        let pvx = preview.vx;
        let pvy = preview.vy;
        for (let i = 0; i < aimDots.length; i++) {
          const dtStep = 0.045;
          pvy -= 26 * dtStep;
          px += pvx * dtStep;
          py += pvy * dtStep;
          const dot = aimDots[i];
          dot.visible = py > 0.2 && Math.abs(px) <= L + 1.2;
          dot.position.set(px, py, 0);
          dot.scale.setScalar(1 - i * 0.07);
        }
      } else {
        aimDots.forEach((d) => {
          d.visible = false;
        });
      }

      if (save.tr && Math.random() < 0.45) {
        particles.emit(me.x, me.y + 0.3, 0, TRAIL_COLORS[save.tr], 1, 1.2, 4, 0.45, 0.9);
      }

      // Crowd Jump + Waving Arms + Glowing Neon Glow Sticks + Team Flags + Stand Camera Flashes
      const excited = cheer > 0 || (!golden && time <= 10) || danger01 > 0.75;
      const crowdFreq = cheer > 0 ? 9.5 : excited ? 6.5 : 3.2;
      const crowdAmpBonus = cheer > 0 ? 0.55 : excited ? 0.25 : 0;
      for (let n = 0; n < NS; n++) {
        const q = sp0[n];
        const hop = Math.abs(Math.sin(t * (cheer > 0 ? crowdFreq : q[4]) + q[3])) * (q[5] + crowdAmpBonus);
        const yBody = q[1] + hop;
        du.position.set(q[0], yBody, q[2]);
        du.rotation.set(0, 0, Math.sin(t * 3 + q[3]) * 0.06);
        du.scale.setScalar(1);
        du.updateMatrix();
        sb.setMatrixAt(n, du.matrix);

        du.position.set(q[0], yBody + 0.58, q[2]);
        du.rotation.set(0, 0, 0);
        du.updateMatrix();
        sh.setMatrixAt(n, du.matrix);

        const wave = Math.sin(t * (excited ? 11 : 4.5) + q[3]) * (excited ? 0.45 : 0.2);
        du.position.set(q[0] - 0.38, yBody + 0.25 + (excited ? 0.2 : 0), q[2] + 0.05);
        du.rotation.set(0, 0, (excited ? 2.5 : 0.35) + wave);
        du.updateMatrix();
        sArmL.setMatrixAt(n, du.matrix);

        du.position.set(q[0] + 0.38, yBody + 0.25 + (excited ? 0.2 : 0), q[2] + 0.05);
        du.rotation.set(0, 0, -(excited ? 2.5 : 0.35) - wave);
        du.updateMatrix();
        sArmR.setMatrixAt(n, du.matrix);
      }
      sb.instanceMatrix.needsUpdate =
        sh.instanceMatrix.needsUpdate =
        sArmL.instanceMatrix.needsUpdate =
        sArmR.instanceMatrix.needsUpdate =
          true;

      for (let g = 0; g < NGLOW; g++) {
        const spIdx = (g * 3 + 1) % NS;
        const sp = sp0[spIdx];
        const hop = Math.abs(Math.sin(t * (cheer > 0 ? crowdFreq : sp[4]) + sp[3])) * (sp[5] + crowdAmpBonus);
        const side = g % 2 === 0 ? -0.44 : 0.44;
        const waveGlow = Math.sin(t * (excited ? 12 : 5.5) + sp[3] + g) * 0.42;
        du.position.set(sp[0] + side, sp[1] + hop + 0.62, sp[2] + 0.14);
        du.rotation.set(0, 0, -side * 0.7 + waveGlow);
        du.scale.setScalar(1);
        du.updateMatrix();
        sGlowSticks.setMatrixAt(g, du.matrix);
      }
      sGlowSticks.instanceMatrix.needsUpdate = true;

      for (let f = 0; f < NFLAGS; f++) {
        const sp = sp0[(f * 8) % NS];
        du.position.set(
          sp[0] + 0.45,
          sp[1] + 0.92 + Math.sin(t * 7 + f) * (excited ? 0.25 : 0.08),
          sp[2] + 0.1
        );
        du.rotation.set(0, 0, Math.sin(t * (excited ? 12 : 5) + f) * 0.32);
        du.scale.setScalar(1);
        du.updateMatrix();
        sFlags.setMatrixAt(f, du.matrix);
      }
      sFlags.instanceMatrix.needsUpdate = true;

      for (let fl = 0; fl < NFLASH; fl++) {
        const sp = sp0[(fl * 9 + 3) % NS];
        const blink = excited && Math.sin(t * 22 + fl * 4.7) > 0.88;
        du.position.set(sp[0], sp[1] + 0.8, sp[2] + 0.4);
        du.rotation.set(0, 0, t * 4);
        du.scale.setScalar(blink ? 1.4 : 0);
        du.updateMatrix();
        sFlashes.setMatrixAt(fl, du.matrix);
      }
      sFlashes.instanceMatrix.needsUpdate = true;

      lt.offset.x += effSimDt * 0.12;

      if (isOnlineHost && soccerConfig.onlineRoomId) {
        const p2pOpen = p2pChannel?.isOpen() ?? false;
        netSyncAccum += dt;
        firestoreBackupAccum += dt;
        if (netSyncAccum >= (p2pOpen ? 0.02 : 0.075)) {
          netSyncAccum = 0;
          const payload: OnlineSoccerStatePayload = {
            t: time,
            g: golden ? 1 : 0,
            s0: S[0],
            s1: S[1],
            bx: b.p.x,
            by: b.p.y,
            bvx: b.v.x,
            bvy: b.v.y,
            hx: me.x,
            hy: me.y,
            hd: me.d,
            hk: me.k > 0 ? 1 : 0,
            hpw: me.pw > 0 ? 'fireball' : miniGoalTimer > 0 ? 'minigoal' : '',
            hgi: me.giant > 0 ? 1 : 0,
            hic: me.ice > 0 ? 1 : 0,
            gx: ai.x,
            gy: ai.y,
            gd: ai.d,
            gk: ai.k > 0 ? 1 : 0,
            gpw: ai.pw > 0 ? 'fireball' : p2MiniGoalTimer > 0 ? 'minigoal' : '',
            ggi: ai.giant > 0 ? 1 : 0,
            gic: ai.ice > 0 ? 1 : 0,
            hem: quickChatP1?.id ?? '',
            heq: quickChatP1?.seq ?? 0,
            rem: quickChatP2?.id ?? '',
            req: quickChatP2?.seq ?? 0,
            seq: ++hostStateSeq,
          };
          const sentP2P = p2pChannel?.sendState(payload) ?? false;
          if (!sentP2P || firestoreBackupAccum >= 0.55) {
            firestoreBackupAccum = 0;
            void pushHostRoomState(soccerConfig.onlineRoomId, payload);
          }
        }
      }

      hudTimer += dt;
      if (hudTimer >= 0.09) {
        hudTimer = 0;
        updateJumbotron(S[0], S[1], time, golden, jumboGoalFlash, p1DisplayLabel, p2DisplayLabel);
        emitHud();
      }
    },
    dispose() {
      if (p2pChannel) {
        p2pChannel.dispose();
        p2pChannel = null;
      }
      if (unsubOnlineRoom) {
        unsubOnlineRoom();
        unsubOnlineRoom = null;
      }
      if (isOnline && soccerConfig.onlineRoomId) {
        void finishOrLeaveSoccerRoom(soccerConfig.onlineRoomId, isOnlineHost);
      }
      renderer.toneMappingExposure = 1.15;
      sfx.stopSoccerAudio();
    },
  };
}
