import * as THREE from 'three';
import { animateBean, buildBean, buildGun, buildKart, squashBean, type BeanRig } from '../meshes';
import { clamp, KARTS, SKINS, TRAIL_COLORS, WEAPON_SKINS, type PlayerSaveData, type ShopCategory } from '../rules';
import { addClouds, createBallTexture, createStripedGrassTexture, makeCanvasTexture } from '../textures';
import { type ModeBuilderContext, type ModeController } from './types';

let cachedArenaStageTex: THREE.CanvasTexture | null = null;
function getArenaStageTex(): THREE.CanvasTexture {
  if (!cachedArenaStageTex) {
    cachedArenaStageTex = makeCanvasTexture(
      512,
      (ctx, w) => {
        const g = ctx.createRadialGradient(w / 2, w / 2, 16, w / 2, w / 2, w / 2);
        g.addColorStop(0, '#38bdf8');
        g.addColorStop(0.4, '#1e88e5');
        g.addColorStop(0.75, '#1565c0');
        g.addColorStop(1, '#0b3c7d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, w);

        ctx.save();
        ctx.translate(w / 2, w / 2);
        for (let i = 0; i < 16; i++) {
          ctx.rotate((Math.PI * 2) / 16);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(56,189,248,0.05)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-24, -w * 0.6);
          ctx.lineTo(24, -w * 0.6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        ctx.strokeStyle = 'rgba(224, 247, 250, 0.45)';
        ctx.lineWidth = 6;
        [88, 156, 224].forEach((r) => {
          ctx.beginPath();
          ctx.arc(w / 2, w / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        });
      },
      [1, 1]
    );
    cachedArenaStageTex.userData.shared = true;
  }
  return cachedArenaStageTex;
}

export function buildLobbyMode(ctx: ModeBuilderContext): ModeController {
  const { scene, camera, particles, input, callbacks, mkMesh } = ctx;
  camera.fov = 48;
  camera.updateProjectionMatrix();

  scene.children.forEach((o) => {
    if ((o as THREE.Light).isLight) {
      (o as THREE.Light).intensity *= 0.88;
    }
  });

  const gold = new THREE.MeshStandardMaterial({
    color: 0xffc400,
    metalness: 0.85,
    roughness: 0.16,
    emissive: 0x442800,
    emissiveIntensity: 0.25,
  });
  const royalBlue = new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.3, metalness: 0.22 });
  const navyDeck = new THREE.MeshStandardMaterial({ color: 0x0d214f, roughness: 0.42, metalness: 0.35 });
  const pink = new THREE.MeshBasicMaterial({ color: 0xff2e7e });
  const cyan = new THREE.MeshBasicMaterial({ color: 0x00e5ff });

  // Outer Emerald Striped Stadium Grass Lawn Surrounding Stage
  const grassField = mkMesh(
    new THREE.CylinderGeometry(42, 44, 0.9, 48),
    new THREE.MeshStandardMaterial({
      map: createStripedGrassTexture('#4ade80', '#22c55e', [10, 10]),
      roughness: 0.85,
      metalness: 0,
    }),
    0,
    -0.56,
    -2
  );
  grassField.castShadow = false;

  // Glossy Reflective Concentric Blue Stage Deck
  const stageDisk = mkMesh(
    new THREE.CylinderGeometry(14.5, 15.6, 1.0, 48),
    new THREE.MeshPhysicalMaterial({
      map: getArenaStageTex(),
      roughness: 0.2,
      metalness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
    0,
    -0.5,
    -2
  );
  stageDisk.castShadow = false;
  mkMesh(new THREE.TorusGeometry(14.4, 0.24, 10, 48), gold, 0, 0.03, -2).rotation.x = Math.PI / 2;

  // Tiered Hero Showcase Podium
  mkMesh(new THREE.CylinderGeometry(2.9, 3.3, 0.42, 36), navyDeck, 0, 0.21, 0);
  mkMesh(new THREE.CylinderGeometry(2.35, 2.55, 0.48, 36), royalBlue, 0, 0.66, 0);
  const pring = mkMesh(new THREE.TorusGeometry(2.42, 0.075, 8, 48), gold, 0, 0.92, 0);
  pring.rotation.x = Math.PI / 2;
  const pring2 = mkMesh(new THREE.TorusGeometry(2.95, 0.06, 8, 48), cyan, 0, 0.44, 0);
  pring2.rotation.x = Math.PI / 2;

  // Grand Stadium Truss Arch & Overhead Hanging Light Fixtures
  const archLeft = mkMesh(new THREE.CylinderGeometry(0.32, 0.38, 10.5, 10), navyDeck, -9.5, 5.2, -10.5);
  archLeft.rotation.z = -0.16;
  const archRight = mkMesh(new THREE.CylinderGeometry(0.32, 0.38, 10.5, 10), navyDeck, 9.5, 5.2, -10.5);
  archRight.rotation.z = 0.16;
  mkMesh(new THREE.TorusGeometry(9.2, 0.28, 8, 32, Math.PI), gold, 0, 4.4, -10.5).castShadow = false;

  // Strung Triangular Bunting Flags between Poles behind Stage
  const flagCols = [0xff1744, 0xffd54f, 0x00e5ff, 0x4ade80, 0xe040fb];
  [-1, 1].forEach((side) => {
    for (let f = 0; f < 6; f++) {
      const t = (f + 0.5) / 6;
      const fx = THREE.MathUtils.lerp(side * 9.5, side * 14.5, t);
      const fz = THREE.MathUtils.lerp(-10.5, -4.5, t);
      const sag = Math.sin(t * Math.PI) * 0.65;
      const flag = mkMesh(
        new THREE.ConeGeometry(0.28, 0.52, 3),
        new THREE.MeshBasicMaterial({ color: flagCols[(f + (side > 0 ? 2 : 0)) % flagCols.length] }),
        fx,
        7.4 - sag,
        fz
      );
      flag.rotation.x = Math.PI;
      flag.castShadow = false;
    }
  });

  // Tiered Stadium Stands, Colorful Awnings & Swaying Spectators in Backdrop
  for (let r = 0; r < 3; r++) {
    const stand = mkMesh(
      new THREE.BoxGeometry(28 + r * 3, 1.3 + r * 1.1, 2.2),
      r % 2 === 0 ? 0x162e66 : 0x1e3f8a,
      0,
      0.65 + r * 1.05,
      -15.5 - r * 2.1
    );
    stand.castShadow = false;
  }
  [-9.5, 9.5].forEach((ax, idx) => {
    const awning = mkMesh(
      new THREE.BoxGeometry(5.6, 0.22, 2.6),
      idx === 0 ? 0xef4444 : 0x0ea5e9,
      ax,
      5.2,
      -15.6
    );
    awning.rotation.x = 0.22;
    awning.castShadow = false;
  });

  const NSPEC = 54;
  const specBody = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.55, 0.65, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }),
    NSPEC
  );
  const specHead = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd0a1 }),
    NSPEC
  );
  const specData: Array<[number, number, number, number]> = [];
  const specDummy = new THREE.Object3D();
  const specTmpC = new THREE.Color();
  const specCols = [0xff1744, 0x00e5ff, 0xffd54f, 0x4ade80, 0xe040fb, 0xff9100];
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 18; i++) {
      const idx = r * 18 + i;
      const sx = -12.5 + i * 1.48 + (r % 2) * 0.45;
      const sy = 1.65 + r * 1.15;
      const sz = -15.5 - r * 2.1;
      specData.push([sx, sy, sz, idx * 0.43]);
      specBody.setColorAt(idx, specTmpC.setHex(specCols[idx % specCols.length]));
    }
  }
  scene.add(specBody, specHead);

  // Glowing Geometric Crown Crest behind stage
  mkMesh(new THREE.TorusGeometry(1.1, 0.14, 8, 32), cyan, -5.6, 8.2, -10.5).castShadow = false;
  mkMesh(new THREE.TorusGeometry(1.1, 0.14, 8, 32), pink, 5.6, 8.2, -10.5).castShadow = false;

  // Championship Trophy Built via LatheGeometry on its Own Side Pedestal (clear of hero head!)
  mkMesh(new THREE.CylinderGeometry(1.15, 1.32, 0.9, 24), navyDeck, 5.6, 0.45, -7.2);
  const trophyStandRing = mkMesh(new THREE.TorusGeometry(1.15, 0.055, 8, 28), gold, 5.6, 0.91, -7.2);
  trophyStandRing.rotation.x = Math.PI / 2;

  const trophy = new THREE.Group();
  trophy.position.set(5.6, 1.98, -7.2);
  trophy.scale.setScalar(0.7);
  const chaliceProfile = [
    new THREE.Vector2(0.01, -1.1),
    new THREE.Vector2(0.78, -1.1),
    new THREE.Vector2(0.82, -0.88),
    new THREE.Vector2(0.32, -0.78),
    new THREE.Vector2(0.24, -0.2),
    new THREE.Vector2(0.36, 0.1),
    new THREE.Vector2(0.95, 0.7),
    new THREE.Vector2(1.18, 1.35),
    new THREE.Vector2(1.26, 1.42),
    new THREE.Vector2(1.1, 1.42),
    new THREE.Vector2(0.86, 0.72),
    new THREE.Vector2(0.01, 0.25),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(chaliceProfile, 28), gold);
  cup.castShadow = true;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.02, 0.34, 20), navyDeck);
  base.position.y = -1.25;
  [-1, 1].forEach((s) => {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.095, 10, 20, Math.PI), gold);
    h.position.set(s * 1.02, 0.75, 0);
    h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    trophy.add(h);
  });
  trophy.add(cup, base);
  scene.add(trophy);

  // Soccer corner goal + ball showcase prop
  const gw = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.45, roughness: 0.25 });
  const gg = new THREE.Group();
  gg.position.set(-5.3, 0, -4.0);
  gg.rotation.y = 0.55;
  [-2.0, 2.0].forEach((z) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.5, 10), gw);
    p.position.set(0, 1.25, z);
    gg.add(p);
  });
  const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.0, 10), gw);
  cb.position.y = 2.5;
  cb.rotation.x = Math.PI / 2;
  gg.add(cb);
  const nt = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 2.5),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  nt.position.set(-0.9, 1.25, 0);
  nt.rotation.y = Math.PI / 2;
  nt.scale.x = 0.9;
  gg.add(nt);
  scene.add(gg);

  mkMesh(
    new THREE.SphereGeometry(0.55, 24, 18),
    new THREE.MeshPhysicalMaterial({ map: createBallTexture(), roughness: 0.32, clearcoat: 0.65 }),
    -3.9,
    0.55,
    -1.6
  );

  // Side Kart showcase prop (cached by kart index to prevent hitching on tab switches)
  let kartProp: THREE.Group | null = null;
  let lastPropKtIdx = -1;
  const rebuildKartProp = (ktIdx: number) => {
    if (ktIdx === lastPropKtIdx && kartProp) return;
    lastPropKtIdx = ktIdx;
    if (kartProp) scene.remove(kartProp);
    const kb = buildKart(KARTS[ktIdx]?.c ?? KARTS[0].c, ktIdx);
    kb.g.position.set(5.3, 0, -4.0);
    kb.g.rotation.y = -0.68;
    kb.g.scale.setScalar(1.36);
    scene.add(kb.g);
    kartProp = kb.g;
  };
  rebuildKartProp(callbacks.getSave().kt);

  // Fluffy Clouds + Multi-tier Conical Pine Trees around Stage Rim
  addClouds(scene, 14, 15, 72);
  [
    [-11.5, -6.5],
    [11.5, -6.5],
    [-13.5, -1.0],
    [13.5, -1.0],
    [-8.5, -12.8],
    [8.5, -12.8],
  ].forEach(([tx, tz], i) => {
    mkMesh(new THREE.CylinderGeometry(0.22, 0.3, 1.9, 8), 0x8d5a3b, tx, 0.95, tz);
    const crownCol = i % 2 === 0 ? 0x2ecc71 : 0x26a69a;
    mkMesh(new THREE.ConeGeometry(1.45, 2.3, 9), crownCol, tx, 2.75, tz);
    mkMesh(new THREE.ConeGeometry(1.05, 1.9, 9), 0x3ddc84, tx, 3.85, tz);
  });

  // Lively Buddy Characters cheering on sidelines
  const guards = [-3.9, 3.9].map((gx, idx) => {
    const gd = buildBean(SKINS[idx === 0 ? 4 : 6], idx === 0 ? 0 : 1);
    gd.scale.setScalar(1.38);
    gd.position.set(gx, 0, -8.5);
    scene.add(gd);
    return gd;
  });

  // Overhead Stage Floodlight Cones
  [-4.2, 4.2].forEach((lx) => {
    mkMesh(new THREE.BoxGeometry(0.75, 0.45, 0.55), navyDeck, lx, 8.6, -10.2).castShadow = false;
  });
  const spotlight = new THREE.SpotLight(0xfff5d0, 1.7, 34, 0.52, 0.55);
  spotlight.position.set(0, 11.5, 4);
  scene.add(spotlight);

  const cone = mkMesh(
    new THREE.ConeGeometry(2.8, 9.2, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff2b0,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    0,
    5.4,
    0
  );
  cone.castShadow = false;

  // Festive Confetti Points
  const cfp = new Float32Array(360);
  const cfc = new Float32Array(360);
  const tmpC = new THREE.Color();
  for (let i = 0; i < 120; i++) {
    let cx = Math.random() * 18 - 9;
    let cz = Math.random() * 12 - 6;
    if (Math.hypot(cx, cz) < 3.4) {
      cx = cx >= 0 ? 4.2 : -4.2;
      cz = -3.6;
    }
    cfp[i * 3] = cx;
    cfp[i * 3 + 1] = Math.random() * 9;
    cfp[i * 3 + 2] = cz;
    tmpC.setHSL(Math.random(), 1, 0.65);
    cfc[i * 3] = tmpC.r;
    cfc[i * 3 + 1] = tmpC.g;
    cfc[i * 3 + 2] = tmpC.b;
  }
  const cfg = new THREE.BufferGeometry();
  cfg.setAttribute('position', new THREE.BufferAttribute(cfp, 3));
  cfg.setAttribute('color', new THREE.BufferAttribute(cfc, 3));
  const cfo = new THREE.Points(cfg, new THREE.PointsMaterial({ size: 0.14, vertexColors: true }));
  cfo.frustumCulled = false;
  scene.add(cfo);

  let hero: THREE.Group | null = null;
  let pedestalKart: THREE.Group | null = null;
  let pedestalWeapon: THREE.Group | null = null;
  let vaultOpen = false;
  let activeCat: ShopCategory = 'sk';
  let previewTrailIdx = callbacks.getSave().tr;
  let trailEmitTimer = 0;

  const clearShowcase = () => {
    if (hero) {
      scene.remove(hero);
      hero = null;
    }
    if (pedestalKart) {
      scene.remove(pedestalKart);
      pedestalKart = null;
    }
    if (pedestalWeapon) {
      scene.remove(pedestalWeapon);
      pedestalWeapon = null;
    }
  };

  const rebuildShowcase = (save: PlayerSaveData, pv?: { cat: ShopCategory; index: number } | null) => {
    clearShowcase();
    const cat = pv ? pv.cat : vaultOpen ? activeCat : 'sk';
    const skIdx = pv && pv.cat === 'sk' ? pv.index : save.sk;
    const hatIdx = pv && pv.cat === 'hat' ? pv.index : save.hat;
    const ktIdx = pv && pv.cat === 'kt' ? pv.index : save.kt;
    const wpIdx = pv && pv.cat === 'wp' ? pv.index : save.wp;
    previewTrailIdx = pv && pv.cat === 'tr' ? pv.index : save.tr;

    if (vaultOpen && cat === 'kt') {
      const kb = buildKart(KARTS[ktIdx]?.c ?? KARTS[0].c, ktIdx);
      const driver = buildBean(SKINS[skIdx] ?? SKINS[0], hatIdx, skIdx);
      driver.scale.setScalar(0.62);
      driver.position.set(-0.03, 0.4, -0.1);
      const rig = driver.userData as Partial<BeanRig>;
      if (rig.lL && rig.lR && rig.aL && rig.aR) {
        rig.lL.rotation.x = rig.lR.rotation.x = -1.45;
        rig.aL.rotation.x = rig.aR.rotation.x = -1.15;
      }
      kb.g.add(driver);
      kb.g.position.set(0, 0.94, 0);
      kb.g.scale.setScalar(1.38);
      kb.g.rotation.y = 0.36;
      scene.add(kb.g);
      pedestalKart = kb.g;
    } else if (vaultOpen && cat === 'wp') {
      const ws = WEAPON_SKINS[wpIdx] ?? WEAPON_SKINS[0];
      const wg = buildGun(0, ws, wpIdx);
      wg.scale.setScalar(3.65);
      wg.position.set(0, 1.48, 0);
      wg.rotation.y = 0.55;
      scene.add(wg);
      pedestalWeapon = wg;
    } else {
      hero = buildBean(SKINS[skIdx] ?? SKINS[0], hatIdx, skIdx);
      hero.scale.setScalar(1.85);
      hero.position.y = 0.92;
      scene.add(hero);
    }

    rebuildKartProp(ktIdx);
  };
  rebuildShowcase(callbacks.getSave());

  const targetCamPos = new THREE.Vector3(0, 2.65, 8.2);
  const targetCamLook = new THREE.Vector3(0, 1.95, 0);
  const curLook = new THREE.Vector3(0, 1.95, 0);
  camera.position.copy(targetCamPos);
  camera.lookAt(curLook);

  const updateCameraTargets = () => {
    const aspect = camera.aspect || 1;
    const isPortrait = aspect < 1;
    if (vaultOpen) {
      if (isPortrait) {
        targetCamPos.set(0, 2.5, 7.75);
        targetCamLook.set(0, 1.15, 0);
      } else {
        targetCamPos.set(1.32, 2.45, 7.45);
        targetCamLook.set(1.32, 1.9, 0);
      }
    } else if (isPortrait) {
      targetCamPos.set(0, 3.4 + (1 - aspect) * 1.1, 10.0 + (1 - aspect) * 7.2);
      targetCamLook.set(0, 2.0, 0);
    } else {
      targetCamPos.set(0, 2.65, 8.2);
      targetCamLook.set(0, 1.95, 0);
    }
  };

  return {
    setVaultOpen(open, preview) {
      const wasOpen = vaultOpen;
      vaultOpen = open;
      if (preview) activeCat = preview.cat;
      else if (!open) activeCat = 'sk';
      if (wasOpen !== open) {
        input.lobbyPitch = 0;
        input.lobbyMoveX = 0;
        input.lobbyMoveY = 0;
        input.lobbyZoom = 0;
        if (!open) input.lobbySpin = 0;
      }
      updateCameraTargets();
      rebuildShowcase(callbacks.getSave(), preview);
    },
    onSaveChanged(save, preview) {
      if (preview) activeCat = preview.cat;
      rebuildShowcase(save, preview);
    },
    update(dt, t) {
      updateCameraTargets();
      if (Math.abs(input.padJoyX) > 0.005) {
        input.lobbySpin += input.padJoyX * dt * 2.8;
      }
      if (Math.abs(input.padJoyY) > 0.005) {
        input.lobbyPitch = clamp(input.lobbyPitch + input.padJoyY * dt * 1.9, -0.55, 0.75);
      }
      if (Math.abs(input.aimX) > 0.005) {
        input.lobbyMoveX = clamp(input.lobbyMoveX + input.aimX * dt * 2.2, -2.5, 2.5);
      }
      if (Math.abs(input.aimY) > 0.005) {
        input.lobbyZoom = clamp(input.lobbyZoom + input.aimY * dt * 2.8, -2.6, 2.8);
      }

      const panX = clamp(input.lobbyMoveX, -2.5, 2.5);
      const panY = clamp(input.lobbyMoveY, -1.2, 1.8);
      const zoomOffset = clamp(input.lobbyZoom, -2.6, 2.8);
      targetCamPos.x += panX;
      targetCamPos.y += panY * 0.7;
      targetCamPos.z = Math.max(3.6, targetCamPos.z + zoomOffset);
      targetCamLook.x += panX;
      targetCamLook.y += panY;

      const aspect = camera.aspect || 1;
      const desiredFov =
        !vaultOpen && aspect < 1
          ? clamp(54 + (1 - aspect) * 32, 54, 72)
          : vaultOpen && aspect < 1
            ? 54
            : 48;
      if (Math.abs(camera.fov - desiredFov) > 0.1) {
        camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-12 * dt));
        camera.updateProjectionMatrix();
      }

      const k = 1 - Math.exp(-12 * dt);
      camera.position.lerp(targetCamPos, k);
      curLook.lerp(targetCamLook, k);
      camera.lookAt(curLook);

      if (vaultOpen && performance.now() - input.lobbyInteractAt > 2500) {
        input.lobbySpin += dt * 0.48;
      }
      const pitchRot = clamp(input.lobbyPitch, -0.55, 0.75);

      if (hero) {
        const runningTrail = vaultOpen && activeCat === 'tr';
        hero.position.y =
          0.92 +
          (vaultOpen
            ? runningTrail
              ? Math.abs(Math.sin(t * 7)) * 0.08
              : 0
            : Math.abs(Math.sin(t * 3)) * 0.12);
        hero.rotation.y = runningTrail
          ? 0.45 + Math.sin(t * 0.8) * 0.15 + input.lobbySpin
          : input.lobbySpin + (vaultOpen ? 0.34 : Math.sin(t) * 0.22);
        hero.rotation.x = pitchRot;
        animateBean(hero, runningTrail ? 1.0 : 0.12, false, runningTrail ? t * 1.15 : t);
        squashBean(hero, 1.85, runningTrail ? Math.cos(t * 7) * 5 : Math.cos(t * 3) * 8);
        const rig = hero.userData as { aL?: THREE.Group };
        if (rig.aL && !runningTrail) rig.aL.rotation.z = 0.2 + Math.sin(t * 2) * 0.1;

        if (runningTrail && previewTrailIdx > 0) {
          trailEmitTimer -= dt;
          if (trailEmitTimer <= 0) {
            trailEmitTimer = 0.055;
            particles.emit(
              -0.35 + (Math.random() - 0.5) * 0.4,
              1.45 + Math.random() * 0.6,
              -0.45,
              TRAIL_COLORS[previewTrailIdx] || 0xff4444,
              2,
              1.6,
              3,
              0.55,
              1.05
            );
          }
        }
      }

      if (pedestalKart) {
        pedestalKart.rotation.y = 0.36 + input.lobbySpin;
        pedestalKart.rotation.x = pitchRot;
        pedestalKart.position.y = 0.94 + Math.sin(t * 2.4) * 0.03;
      }
      if (pedestalWeapon) {
        pedestalWeapon.rotation.y = 0.55 + input.lobbySpin * 1.1;
        pedestalWeapon.rotation.x = pitchRot;
        pedestalWeapon.position.y = 1.48 + Math.sin(t * 2.8) * 0.06;
      }

      guards.forEach((g, i) => {
        g.rotation.y = Math.sin(t * 0.8 + i) * 0.25;
        animateBean(g, 0.25, false, t * 0.9 + i, Math.sin(t + i) > 0.6);
      });

      for (let i = 0; i < specData.length; i++) {
        const [sx, sy, sz, ph] = specData[i];
        const hop = Math.abs(Math.sin(t * 2.2 + ph)) * 0.18;
        specDummy.position.set(sx, sy + hop, sz);
        specDummy.rotation.z = Math.sin(t * 2.0 + ph) * 0.08;
        specDummy.updateMatrix();
        specBody.setMatrixAt(i, specDummy.matrix);
        specDummy.position.set(sx, sy + 0.5 + hop, sz);
        specDummy.rotation.z = 0;
        specDummy.updateMatrix();
        specHead.setMatrixAt(i, specDummy.matrix);
      }
      specBody.instanceMatrix.needsUpdate = specHead.instanceMatrix.needsUpdate = true;

      pring.scale.setScalar(1 + Math.sin(t * 3) * 0.03);
      pring2.scale.setScalar(1 + Math.cos(t * 3) * 0.03);
      trophy.rotation.y = t * 0.65;
      trophy.position.y = 1.98 + Math.sin(t * 2) * 0.14;
      (cone.material as THREE.MeshBasicMaterial).opacity = 0.075 + Math.sin(t * 2) * 0.025;

      for (let i = 0; i < 120; i++) {
        cfp[i * 3 + 1] -= dt * (0.8 + (i % 3) * 0.3);
        if (cfp[i * 3 + 1] < 0) cfp[i * 3 + 1] = 9;
      }
      cfg.attributes.position.needsUpdate = true;
    },
  };
}
