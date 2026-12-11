import * as THREE from 'three';
import {
  buildBean,
  buildCrown,
  buildGun,
  buildKart,
  buildPirateHat,
  buildSamuraiKabuto,
  buildSpaceHelmet,
  buildValkyrieHelm,
} from './meshes';
import {
  HATS,
  KARTS,
  SHOP_TABS,
  SKINS,
  TRAILS,
  WEAPON_SKINS,
  type ShopCategory,
} from './rules';

const THUMB_CACHE = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCam: THREE.PerspectiveCamera | null = null;
let disposeTimer: number | null = null;

function getThumbContext(): {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} | null {
  if (typeof document === 'undefined') return null;
  if (disposeTimer) {
    window.clearTimeout(disposeTimer);
    disposeTimer = null;
  }
  if (!sharedRenderer) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 160;
      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      renderer.setSize(160, 160, false);
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 1.35));
      const key = new THREE.DirectionalLight(0xfff7e6, 1.45);
      key.position.set(3, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x80d8ff, 0.85);
      rim.position.set(-4, 3, -3);
      scene.add(rim);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
      sharedRenderer = renderer;
      sharedScene = scene;
      sharedCam = camera;
    } catch {
      return null;
    }
  }
  return {
    renderer: sharedRenderer,
    scene: sharedScene!,
    camera: sharedCam!,
  };
}

function scheduleThumbRendererCleanup(): void {
  if (disposeTimer) window.clearTimeout(disposeTimer);
  disposeTimer = window.setTimeout(() => {
    disposeTimer = null;
    if (sharedRenderer) {
      sharedRenderer.dispose();
      sharedRenderer = null;
      sharedScene = null;
      sharedCam = null;
    }
  }, 10000);
}

function disposeTempObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m.userData?.shared) m.dispose();
      });
    }
  });
}

function renderSingleThumbnail(cat: ShopCategory, idx: number): string | null {
  const key = `${cat}${idx}`;
  const cached = THUMB_CACHE.get(key);
  if (cached) return cached;

  const ctx = getThumbContext();
  if (!ctx) return null;
  const { renderer, scene, camera } = ctx;

  const holder = new THREE.Group();
  let lookY = 1.05;

  if (cat === 'sk') {
    const sk = SKINS[idx] ?? SKINS[0];
    const bean = buildBean(sk, 0, idx);
    bean.rotation.y = 0.28;
    // Hide ground shadow plane in card portrait so silhouette floats crisply
    bean.children.forEach((ch) => {
      if ((ch as THREE.Mesh).isMesh && ch.position.y < 0.03) ch.visible = false;
    });
    holder.add(bean);
    camera.position.set(0, 1.48, 4.15);
    lookY = 1.22;
  } else if (cat === 'hat') {
    if (idx === 0) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.09, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xb0bec5, roughness: 0.4 })
      );
      const slash = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.1, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xef5350 })
      );
      slash.rotation.z = Math.PI / 4;
      holder.add(ring, slash);
      camera.position.set(0, 0, 2.5);
      lookY = 0;
    } else if (idx === 1) {
      const c = buildCrown();
      c.scale.setScalar(1.3);
      c.rotation.set(0.2, 0.35, 0);
      holder.add(c);
      camera.position.set(0, 0.5, 2.65);
      lookY = 0.36;
    } else if (idx === 5) {
      const ph = buildPirateHat();
      ph.scale.setScalar(0.95);
      ph.rotation.set(0.18, 0.4, 0);
      holder.add(ph);
      camera.position.set(0, 0.42, 3.05);
      lookY = 0.22;
    } else if (idx === 6) {
      const vh = buildValkyrieHelm();
      vh.scale.setScalar(0.98);
      vh.rotation.set(0.18, 0.4, 0);
      holder.add(vh);
      camera.position.set(0, 0.42, 3.05);
      lookY = 0.25;
    } else if (idx === 7) {
      const sh = buildSpaceHelmet();
      sh.scale.setScalar(1.0);
      sh.rotation.set(0.14, 0.36, 0);
      holder.add(sh);
      camera.position.set(0, 0.14, 2.75);
      lookY = 0.04;
    } else if (idx === 8) {
      const kb = buildSamuraiKabuto();
      kb.scale.setScalar(0.96);
      kb.rotation.set(0.16, 0.38, 0);
      holder.add(kb);
      camera.position.set(0, 0.38, 2.85);
      lookY = 0.22;
    } else {
      const mannequin = buildBean(SKINS[1], idx);
      mannequin.rotation.y = 0.24;
      mannequin.children.forEach((ch) => {
        if ((ch as THREE.Mesh).isMesh && ch.position.y < 0.03) ch.visible = false;
      });
      holder.add(mannequin);
      camera.position.set(0, 1.85, 2.45);
      lookY = 1.56;
    }
  } else if (cat === 'kt') {
    const kItem = KARTS[idx] ?? KARTS[0];
    const kb = buildKart(kItem.c, idx);
    kb.g.rotation.y = 0.62;
    holder.add(kb.g);
    camera.position.set(0.2, 1.9, 4.7);
    lookY = 0.55;
  } else if (cat === 'wp') {
    const ws = WEAPON_SKINS[idx] ?? WEAPON_SKINS[0];
    const gun = buildGun(0, ws, idx);
    gun.scale.setScalar(2.6);
    gun.rotation.set(0.12, Math.PI * 0.42, -0.08);
    holder.add(gun);
    camera.position.set(0, 0.35, 2.75);
    lookY = 0.02;
  } else {
    // Trails ('tr')
    const col = TRAILS[idx]?.c ?? 0x90a4ae;
    if (idx === 0) {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: 0xb0bec5, wireframe: true })
      );
      holder.add(orb);
    } else {
      const gemMat = new THREE.MeshPhysicalMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.55,
        roughness: 0.15,
        clearcoat: 1,
      });
      [
        [-0.36, -0.32, 0.18],
        [-0.08, -0.05, 0.28],
        [0.26, 0.28, 0.42],
      ].forEach(([px, py, r]) => {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), gemMat);
        s.position.set(px, py, 0);
        holder.add(s);
      });
    }
    camera.position.set(0, 0, 2.6);
    lookY = 0;
  }

  scene.add(holder);
  camera.lookAt(0, lookY, 0);
  renderer.render(scene, camera);

  let dataUrl: string | null = null;
  try {
    dataUrl = renderer.domElement.toDataURL('image/png');
    THUMB_CACHE.set(key, dataUrl);
  } catch {
    dataUrl = null;
  }

  scene.remove(holder);
  disposeTempObject(holder);
  scheduleThumbRendererCleanup();
  return dataUrl;
}

export function getCachedThumbnail(cat: ShopCategory, idx: number): string | undefined {
  return THUMB_CACHE.get(`${cat}${idx}`);
}

export function prefetchCategoryThumbnails(
  cat: ShopCategory,
  onBatchReady: (updates: Record<string, string>) => void
): () => void {
  const tab = SHOP_TABS.find((t) => t.cat === cat);
  if (!tab) return () => {};

  let cancelled = false;
  let cursor = 0;
  let rafId: number | null = null;
  let timerId: number | null = null;

  const scheduleNext = () => {
    if (cancelled || cursor >= tab.items.length) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(step);
    } else {
      timerId = window.setTimeout(step, 16);
    }
  };

  const step = () => {
    rafId = null;
    timerId = null;
    if (cancelled) return;
    const updates: Record<string, string> = {};
    let rendered = 0;
    while (cursor < tab.items.length && rendered < 1) {
      const idx = cursor++;
      const key = `${cat}${idx}`;
      if (THUMB_CACHE.has(key)) {
        updates[key] = THUMB_CACHE.get(key)!;
        continue;
      }
      const url = renderSingleThumbnail(cat, idx);
      if (url) {
        updates[key] = url;
      }
      rendered++;
    }
    if (Object.keys(updates).length > 0) {
      onBatchReady(updates);
    }
    if (cursor < tab.items.length) {
      scheduleNext();
    }
  };

  step();
  return () => {
    cancelled = true;
    if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
    }
  };
}
