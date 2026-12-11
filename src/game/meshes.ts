import * as THREE from 'three';
import { AS, BOY, MAPD } from './data/rawAssets';
import { createContactShadowTexture, getToonGradient } from './textures';
import { clamp, type SkinItem, type WeaponSkinItem } from './rules';

function b64u(q: string): Uint8Array {
  const b = atob(q);
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

const BOY_BASE_CACHE: Record<string, THREE.BufferGeometry> = {};

function boyGeo(k: string, pal: THREE.Color[], S: number): THREE.BufferGeometry {
  let B0 = BOY_BASE_CACHE[k];
  if (!B0) {
    const d = BOY[k];
    const p = new Int16Array(b64u(d.p).buffer);
    const ix = new Uint16Array(b64u(d.i).buffer);
    const cl = b64u(d.c);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v / 2048), 3));
    g.setAttribute('cls', new THREE.BufferAttribute(Float32Array.from(cl), 1));
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    B0 = BOY_BASE_CACHE[k] = g;
  }
  const g = B0.clone();
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  const cl = g.attributes.cls.array;
  for (let i = 0; i < n; i++) {
    const q = pal[cl[i] | 0];
    c[i * 3] = q.r;
    c[i * 3 + 1] = q.g;
    c[i * 3 + 2] = q.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('cls');
  g.scale(S, S, S);
  g.computeVertexNormals();
  return g;
}

function boyPal(sk: Pick<SkinItem, 'c' | 'tp'>, skinIdx?: number): THREE.Color[] {
  const c = new THREE.Color(sk.c);
  const dk = c.clone().multiplyScalar(0.55);
  const tp = sk.tp;
  let skin = new THREE.Color(0xf4cca8);
  let sh = c;
  let pa = dk;
  let shoe = new THREE.Color(0xf5f5f5);
  let hair = new THREE.Color(0x4e301b);
  if (tp === 'b') {
    if (skinIdx === 1 || sk.c === 0x0284c7) {
      hair = new THREE.Color(0x162b4d);
      pa = new THREE.Color(0x0f172a);
      shoe = new THREE.Color(0x38bdf8);
    } else if (skinIdx === 2 || sk.c === 0x16a34a) {
      hair = new THREE.Color(0x14532d);
      pa = new THREE.Color(0x1e293b);
      shoe = new THREE.Color(0xfef08a);
    } else if (skinIdx === 5 || sk.c === 0xffd740) {
      skin = new THREE.Color(0xffe0b2);
      hair = new THREE.Color(0xf59e0b);
      pa = new THREE.Color(0x92400e);
      shoe = new THREE.Color(0xffffff);
    } else {
      hair = new THREE.Color(0x5c2416);
      pa = new THREE.Color(0x27272a);
      shoe = new THREE.Color(0xff5252);
    }
  } else if (tp === 'p456') {
    hair = new THREE.Color(0x1f242d);
    pa = c.clone().multiplyScalar(0.88);
    shoe = new THREE.Color(0xffffff);
  }
  if (tp === 'guard') {
    skin = new THREE.Color(0x13161d);
    sh = c;
    pa = c.clone().multiplyScalar(0.84);
    shoe = new THREE.Color(0x111319);
  } else if (tp === 'panda') {
    skin = new THREE.Color(0xffffff);
    sh = new THREE.Color(0xff7043);
    pa = new THREE.Color(0x1c1c1c);
    shoe = pa;
    hair = skin;
  } else if (tp === 'ninja') {
    skin = new THREE.Color(0x1a1a1a);
    pa = c.clone().multiplyScalar(0.7);
    shoe = new THREE.Color(0x111111);
    hair = skin;
  } else if (tp === 'robot') {
    skin = c;
    pa = new THREE.Color(0x546e7a);
    shoe = new THREE.Color(0x37474f);
    hair = c;
  } else if (tp === 'capy') {
    skin = new THREE.Color(0xb88655);
    sh = new THREE.Color(0x1e88e5);
    pa = new THREE.Color(0x283593);
    shoe = new THREE.Color(0x4e342e);
    hair = new THREE.Color(0x7a4e2d);
  } else if (tp === 'dragon' || tp === 'banana') {
    skin = c;
    pa = c;
    shoe = tp === 'banana' ? new THREE.Color(0xd32f2f) : dk;
    hair = dk;
  } else if (tp === 'pirate') {
    skin = new THREE.Color(0xebeff5);
    sh = new THREE.Color(0xb71c1c);
    pa = new THREE.Color(0x263238);
    shoe = new THREE.Color(0x3e2723);
    hair = new THREE.Color(0x263238);
  } else if (tp === 'valkyrie') {
    skin = new THREE.Color(0x80deea);
    sh = new THREE.Color(0x00acc1);
    pa = new THREE.Color(0x006064);
    shoe = new THREE.Color(0xb2ebf2);
    hair = new THREE.Color(0xe0f7fa);
  } else if (tp === 'samurai') {
    skin = new THREE.Color(0xf3cfb6);
    sh = new THREE.Color(0xe11d48);
    pa = new THREE.Color(0x1f2430);
    shoe = new THREE.Color(0x14171f);
    hair = new THREE.Color(0x111318);
  } else if (tp === 'astronaut') {
    skin = new THREE.Color(0xf6d5b8);
    sh = new THREE.Color(0xf8fafc);
    pa = new THREE.Color(0xcbd5e1);
    shoe = new THREE.Color(0x334155);
    hair = new THREE.Color(0x3b2618);
  } else if (tp === 'wizard') {
    skin = new THREE.Color(0xebd4c2);
    sh = new THREE.Color(0x5b21b6);
    pa = new THREE.Color(0x2e1065);
    shoe = new THREE.Color(0x1e1b4b);
    hair = new THREE.Color(0xe2e8f0);
  } else if (tp === 'racer') {
    skin = new THREE.Color(0xf4c7a1);
    sh = new THREE.Color(0x0284c7);
    pa = new THREE.Color(0x0f172a);
    shoe = new THREE.Color(0xf97316);
    hair = new THREE.Color(0x1e293b);
  }
  return [skin, sh, pa, shoe, hair, pa.clone().multiplyScalar(0.45)];
}

let outlineMaterial: THREE.ShaderMaterial | null = null;
function getOutlineMat(): THREE.ShaderMaterial {
  if (!outlineMaterial) {
    outlineMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader:
        'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*0.0085,1.0);}',
      fragmentShader: 'void main(){gl_FragColor=vec4(0.08,0.11,0.18,1.0);}',
    });
    outlineMaterial.userData.shared = true;
  }
  return outlineMaterial;
}

let sharedShadowPlaneGeo: THREE.PlaneGeometry | null = null;
function getShadowPlaneGeo(): THREE.PlaneGeometry {
  if (!sharedShadowPlaneGeo) {
    sharedShadowPlaneGeo = new THREE.PlaneGeometry(1.42, 1.42);
    sharedShadowPlaneGeo.userData.shared = true;
  }
  return sharedShadowPlaneGeo;
}

let sharedShadowPlaneMat: THREE.MeshBasicMaterial | null = null;
function getShadowPlaneMat(): THREE.MeshBasicMaterial {
  if (!sharedShadowPlaneMat) {
    sharedShadowPlaneMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    sharedShadowPlaneMat.userData.shared = true;
  }
  return sharedShadowPlaneMat;
}

export function buildCrown(): THREE.Group {
  const g = new THREE.Group();
  const gd = new THREE.MeshPhysicalMaterial({
    color: 0xffd028,
    metalness: 0.94,
    roughness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.55,
    emissive: 0x4d3000,
    emissiveIntensity: 0.22,
  });
  const velvet = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.82 });
  const cols = [0xff1744, 0x00e5ff, 0x4ade80, 0xffd54f, 0xb388ff];
  const add = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(geo, mt);
    o.position.set(x, y, z);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  add(new THREE.CylinderGeometry(0.4, 0.36, 0.24, 20), gd, 0, 0.12, 0);
  const rim = add(new THREE.TorusGeometry(0.36, 0.055, 8, 22), velvet, 0, 0.02, 0);
  rim.rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const q = (i / 5) * Math.PI * 2;
    const x = Math.sin(q) * 0.34;
    const z = Math.cos(q) * 0.34;
    add(new THREE.ConeGeometry(0.105, 0.42, 8), gd, x, 0.42, z);
    add(
      new THREE.SphereGeometry(0.072, 12, 10),
      new THREE.MeshStandardMaterial({
        color: cols[i],
        metalness: 0.25,
        roughness: 0.12,
        emissive: cols[i],
        emissiveIntensity: 0.72,
      }),
      x,
      0.66,
      z
    );
  }
  return g;
}

export function buildPirateHat(): THREE.Group {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x311b47, roughness: 0.55 });
  const trimM = new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.84, roughness: 0.18 });
  const featherM = new THREE.MeshStandardMaterial({ color: 0xff1744, roughness: 0.45 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.16, 8), bodyM);
  brim.scale.set(1.15, 1, 0.85);
  brim.position.y = 0.08;
  g.add(brim);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.34, 12), bodyM);
  top.position.y = 0.28;
  g.add(top);
  const goldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 8, 22), trimM);
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.scale.set(1.1, 0.82, 1);
  goldTrim.position.y = 0.16;
  g.add(goldTrim);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  badge.position.set(0, 0.28, 0.52);
  g.add(badge);
  const featherPivot = new THREE.Group();
  featherPivot.position.set(0.48, 0.36, -0.05);
  const feather = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.52, 8), featherM);
  feather.position.set(0.12, 0.22, 0);
  feather.rotation.z = -0.58;
  featherPivot.add(feather);
  g.userData.springNode = featherPivot;
  g.add(featherPivot);
  return g;
}

export function buildValkyrieHelm(): THREE.Group {
  const g = new THREE.Group();
  const iceM = new THREE.MeshPhysicalMaterial({
    color: 0x4dd0e1,
    metalness: 0.72,
    roughness: 0.16,
    clearcoat: 1,
    emissive: 0x00838f,
    emissiveIntensity: 0.4,
  });
  const crestM = new THREE.MeshStandardMaterial({ color: 0xe0f7fa, emissive: 0x00e5ff, emissiveIntensity: 0.48 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.24, 18), iceM);
  band.position.y = 0.12;
  g.add(band);
  const wingWrap = new THREE.Group();
  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.54, 8), crestM);
  hornL.position.set(-0.56, 0.35, -0.05);
  hornL.rotation.z = 0.72;
  const hornR = hornL.clone();
  hornR.position.x = 0.56;
  hornR.rotation.z = -0.72;
  wingWrap.add(hornL, hornR);
  g.userData.springNode = wingWrap;
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 6), crestM);
  spike.position.set(0, 0.44, 0.18);
  g.add(wingWrap, spike);
  return g;
}

export function buildSpaceHelmet(): THREE.Group {
  const g = new THREE.Group();
  const shellM = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.2, clearcoat: 0.9 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.55, roughness: 0.25 });
  const visorM = new THREE.MeshPhysicalMaterial({
    color: 0xffb300,
    metalness: 0.92,
    roughness: 0.08,
    clearcoat: 1,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.3,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 16), shellM);
  dome.position.y = 0.06;
  g.add(dome);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.64, 18, 14, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.24, Math.PI * 0.46), visorM);
  visor.position.set(0, 0.08, 0.12);
  g.add(visor);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.075, 8, 20), rimM);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.32;
  g.add(collar);
  const antPivot = new THREE.Group();
  antPivot.position.set(0.58, 0.25, -0.05);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.38, 6), rimM);
  ant.position.y = 0.18;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
  tip.position.y = 0.38;
  antPivot.add(ant, tip);
  g.userData.springNode = antPivot;
  g.add(antPivot);
  return g;
}

export function buildSamuraiKabuto(): THREE.Group {
  const g = new THREE.Group();
  const armorM = new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, metalness: 0.62, roughness: 0.26, clearcoat: 0.7 });
  const goldM = new THREE.MeshPhysicalMaterial({ color: 0xffd54f, metalness: 0.9, roughness: 0.16 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), armorM);
  bowl.position.y = 0.08;
  g.add(bowl);
  const neckGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.74, 0.28, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76), darkM);
  neckGuard.material.side = THREE.DoubleSide;
  neckGuard.position.set(0, -0.02, -0.04);
  g.add(neckGuard);
  const crestWrap = new THREE.Group();
  const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.05), goldM);
  hornL.position.set(-0.22, 0.42, 0.46);
  hornL.rotation.z = 0.48;
  const hornR = hornL.clone();
  hornR.position.x = 0.22;
  hornR.rotation.z = -0.48;
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldM);
  jewel.position.set(0, 0.22, 0.54);
  crestWrap.add(hornL, hornR, jewel);
  g.userData.springNode = crestWrap;
  g.add(crestWrap);
  return g;
}

export interface BeanRig {
  aL: THREE.Group;
  aR: THREE.Group;
  lL: THREE.Group;
  lR: THREE.Group;
  head: THREE.Group;
  br: THREE.Mesh[];
  mS?: THREE.Mesh;
  mO?: THREE.Mesh;
  tl?: THREE.Group[];
  spr?: THREE.Object3D[];
}

const SHARED_BEAN_SPHERES: Record<number, THREE.SphereGeometry> = {};
function getSharedBeanSphere(r: number): THREE.SphereGeometry {
  if (!SHARED_BEAN_SPHERES[r]) {
    const geo = new THREE.SphereGeometry(r, 26, 20);
    geo.userData.shared = true;
    SHARED_BEAN_SPHERES[r] = geo;
  }
  return SHARED_BEAN_SPHERES[r];
}

let sharedWhMat: THREE.MeshBasicMaterial | null = null;
let sharedBkMat: THREE.MeshBasicMaterial | null = null;
let sharedSoleMat: THREE.MeshStandardMaterial | null = null;
let sharedBeltMat: THREE.MeshStandardMaterial | null = null;
let sharedBuckleMat: THREE.MeshPhysicalMaterial | null = null;
let sharedBrowGeo: THREE.CapsuleGeometry | null = null;

function getSharedBeanMats() {
  if (!sharedWhMat) {
    sharedWhMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    sharedWhMat.userData.shared = true;
  }
  if (!sharedBkMat) {
    sharedBkMat = new THREE.MeshBasicMaterial({ color: 0x14161a });
    sharedBkMat.userData.shared = true;
  }
  if (!sharedSoleMat) {
    sharedSoleMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.52 });
    sharedSoleMat.userData.shared = true;
  }
  if (!sharedBeltMat) {
    sharedBeltMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.65 });
    sharedBeltMat.userData.shared = true;
  }
  if (!sharedBuckleMat) {
    sharedBuckleMat = new THREE.MeshPhysicalMaterial({ color: 0xffd54f, metalness: 0.9, roughness: 0.18 });
    sharedBuckleMat.userData.shared = true;
  }
  if (!sharedBrowGeo) {
    sharedBrowGeo = new THREE.CapsuleGeometry(0.024, 0.135, 4, 8);
    sharedBrowGeo.userData.shared = true;
  }
  return {
    wh: sharedWhMat,
    bk: sharedBkMat,
    soleMat: sharedSoleMat,
    beltMat: sharedBeltMat,
    buckleMat: sharedBuckleMat,
    browGeo: sharedBrowGeo,
  };
}

export function buildBean(skinInput: SkinItem | number, hat: number, skinIdx?: number): THREE.Group {
  const sk: Pick<SkinItem, 'c' | 'tp'> =
    typeof skinInput === 'object' ? skinInput : { c: skinInput, tp: 'b' };
  const resolvedVariant =
    typeof skinIdx === 'number'
      ? skinIdx
      : sk.c === 0x0284c7
        ? 1
        : sk.c === 0x16a34a
          ? 2
          : sk.c === 0xffd740
            ? 5
            : 0;
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.position.y = 0.027;
  g.add(root);

  const u = g.userData as BeanRig;
  const gm3 = getToonGradient();
  const isGoldBean = sk.c === 0xffd740;
  const m = isGoldBean
    ? new THREE.MeshPhysicalMaterial({
        color: sk.c,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 1,
        emissive: 0x553800,
        emissiveIntensity: 0.28,
      })
    : sk.tp === 'valkyrie'
      ? new THREE.MeshPhysicalMaterial({
          color: sk.c,
          metalness: 0.35,
          roughness: 0.14,
          clearcoat: 1,
          emissive: 0x0097a7,
          emissiveIntensity: 0.35,
        })
      : new THREE.MeshToonMaterial({ color: sk.c, gradientMap: gm3 });
  const shared = getSharedBeanMats();
  const wh = shared.wh;
  const bk = shared.bk;

  const add = (
    geo: THREE.BufferGeometry,
    mt: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent?: THREE.Object3D
  ): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mt);
    o.position.set(x, y, z);
    o.castShadow = true;
    (parent || root).add(o);
    return o;
  };
  const pv = (x: number, y: number, z: number): THREE.Group => {
    const q = new THREE.Group();
    q.position.set(x, y, z);
    root.add(q);
    return q;
  };
  const sp = (r: number) => getSharedBeanSphere(r);
  const S = 1.08;
  const pal = boyPal(sk, resolvedVariant);
  const bmat = isGoldBean
    ? new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        metalness: 0.85,
        roughness: 0.2,
        clearcoat: 0.9,
      })
    : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gm3 });
  const bpart = (k: string, rz?: number): THREE.Group => {
    const o = BOY[k].o;
    const pg = pv(o[0] * S, o[1] * S, o[2] * S);
    const ms = new THREE.Mesh(boyGeo(k, pal, S), bmat);
    ms.castShadow = true;
    ms.add(new THREE.Mesh(ms.geometry, getOutlineMat()));
    if (rz !== undefined) {
      const h2 = new THREE.Group();
      h2.rotation.z = rz;
      h2.add(ms);
      pg.add(h2);
    } else {
      pg.add(ms);
    }
    return pg;
  };

  const torso = bpart('t');
  u.aL = bpart('aL', Math.PI / 2 - 0.3);
  u.aR = bpart('aR', -Math.PI / 2 + 0.3);
  u.lL = bpart('lL');
  u.lR = bpart('lR');
  u.head = bpart('h');
  const hd = u.head;
  hd.scale.setScalar(0.74);
  hd.children[0].scale.setScalar(1 / 0.6);
  u.br = [];
  u.spr = [];

  // Smooth Sneaker Sole + Upper + Shoelaces fitted to BOY foot bottom
  const soleMat = shared.soleMat;
  const upperShoeMat = new THREE.MeshStandardMaterial({
    color: sk.tp === 'banana' ? 0xd32f2f : pal[3],
    roughness: 0.38,
    metalness: 0.14,
  });
  [u.lL, u.lR].forEach((leg) => {
    const sole = add(new THREE.CylinderGeometry(0.135, 0.142, 0.032, 22), soleMat, 0, -0.51, 0.052, leg);
    sole.scale.set(0.98, 1, 1.54);
    sole.castShadow = false;
    const toe = add(sp(0.11), upperShoeMat, 0, -0.435, 0.135, leg);
    toe.scale.set(0.95, 0.4, 0.94);
    [0.08, 0.135].forEach((lz) => {
      add(new THREE.BoxGeometry(0.11, 0.016, 0.022), soleMat, 0, -0.392, lz, leg);
    });
  });

  // Layered Clothing Details on Torso (real BOY.t bounds: y = 0.345..0.929, waist y=0.505, neck y=0.895)
  const collarMat = new THREE.MeshStandardMaterial({
    color: sk.tp === 'guard' ? 0x181b22 : sk.tp === 'ninja' ? 0xc62828 : 0xffffff,
    roughness: 0.65,
  });
  const collar = add(new THREE.TorusGeometry(0.115, 0.022, 10, 22), collarMat, 0, 0.895, 0.0, torso);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.06, 0.88, 1);

  const beltMat = shared.beltMat;
  const buckleMat = shared.buckleMat;
  if (sk.tp !== 'banana' && sk.tp !== 'panda' && sk.tp !== 'pirate') {
    const belt = add(new THREE.TorusGeometry(0.242, 0.022, 10, 24), beltMat, 0, 0.505, 0.0, torso);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.06, 0.76, 1);
    add(new THREE.BoxGeometry(0.088, 0.058, 0.028), buckleMat, 0, 0.505, 0.182, torso);
  }

  // Skin-Specific Sculpted Details
  if (sk.tp === 'banana') {
    add(new THREE.BoxGeometry(0.95, 0.22, 0.12), bk, 0, 0.08, 0.5, hd);
    add(new THREE.BoxGeometry(0.24, 0.04, 0.04), wh, -0.22, 0.12, 0.56, hd);
    add(
      new THREE.CylinderGeometry(0.08, 0.14, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0x5d4037 }),
      0,
      0.66,
      0,
      hd
    );
    // Banana Peel Collar Flaps
    [-1, 1].forEach((s) => {
      const flap = add(new THREE.BoxGeometry(0.15, 0.16, 0.05), m, s * 0.15, 0.84, 0.13, torso);
      flap.rotation.z = s * 0.5;
      flap.rotation.x = 0.45;
    });
  } else if (sk.tp === 'guard') {
    add(sp(0.7), new THREE.MeshStandardMaterial({ color: 0x13161c, roughness: 0.65, metalness: 0.12 }), 0, 0.03, 0.04, hd);
    add(
      new THREE.RingGeometry(0.15, 0.23, 3),
      new THREE.MeshBasicMaterial({ color: 0xff3b82, side: THREE.DoubleSide }),
      0,
      0.07,
      0.745,
      hd
    ).rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(0.026, 0.34, 0.024), wh, 0, 0.69, 0.18, torso);
  } else if (sk.tp === 'capy') {
    // Rich fur snout + whiskers/nostrils + inner ear + business tie
    const furDark = new THREE.MeshStandardMaterial({ color: 0x7a4e2d, roughness: 0.85 });
    const furMid = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.88 });
    const sn = add(sp(0.34), furDark, 0, -0.04, 0.5, hd);
    sn.scale.set(1.12, 0.86, 1.1);
    const browGeo = new THREE.CapsuleGeometry(0.024, 0.13, 4, 8);
    [-1, 1].forEach((s) => {
      add(sp(0.045), bk, s * 0.1, 0.03, 0.82, hd);
      const ear = add(sp(0.15), furMid, s * 0.5, 0.42, -0.04, hd);
      ear.scale.set(0.68, 1.0, 0.52);
      add(sp(0.08), furDark, s * 0.5, 0.41, 0.02, hd);
      add(new THREE.BoxGeometry(0.17, 0.045, 0.06), bk, s * 0.22, 0.17, 0.52, hd);
      const b = add(browGeo, bk, s * 0.22, 0.27, 0.52, hd);
      b.rotation.z = Math.PI / 2;
      b.userData.s = s;
      u.br.push(b);
    });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.5 });
    add(new THREE.BoxGeometry(0.08, 0.06, 0.045), tieMat, 0, 0.85, 0.125, torso);
    add(new THREE.ConeGeometry(0.058, 0.24, 4), tieMat, 0, 0.71, 0.165, torso).rotation.z = Math.PI;
  } else if (sk.tp === 'dragon') {
    const gd = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xff6d00,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const wingM = new THREE.MeshStandardMaterial({
      color: 0xffab00,
      emissive: 0xff3d00,
      emissiveIntensity: 0.3,
      roughness: 0.35,
    });
    [-1, 1].forEach((s) => {
      add(new THREE.ConeGeometry(0.12, 0.48, 8), gd, s * 0.28, 0.54, 0, hd).rotation.z = -s * 0.3;
      add(sp(0.12), new THREE.MeshBasicMaterial({ color: 0xffea00 }), s * 0.2, 0.1, 0.52, hd);
      const wg = add(new THREE.ConeGeometry(0.36, 0.85, 3), wingM, s * 0.38, 0.82, -0.26);
      wg.rotation.z = -s * 1.1;
      u.spr!.push(wg);
    });
    add(new THREE.BoxGeometry(0.09, 0.44, 0.22), gd, 0, 0.72, -0.22);
    add(new THREE.BoxGeometry(0.24, 0.28, 0.045), new THREE.MeshStandardMaterial({ color: 0xffcc80, roughness: 0.65 }), 0, 0.67, 0.172, torso);
    const tail = add(new THREE.ConeGeometry(0.16, 0.78, 8), m, 0, 0.42, -0.32);
    tail.rotation.x = -1.9;
    const flame = add(sp(0.13), new THREE.MeshBasicMaterial({ color: 0xffea00 }), 0, 0.38, -0.68);
    u.spr!.push(tail, flame);
  } else if (sk.tp === 'ninja') {
    add(sp(0.7), new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.8 }), 0, 0.03, 0.04, hd);
    add(new THREE.BoxGeometry(0.78, 0.2, 0.1), new THREE.MeshBasicMaterial({ color: 0xf2c9a5 }), 0, 0.1, 0.66, hd);
    [-1, 1].forEach((s) => {
      add(sp(0.055), bk, s * 0.2, 0.1, 0.72, hd);
      add(sp(0.018), wh, s * 0.2 + 0.018, 0.12, 0.77, hd);
    });
    add(new THREE.BoxGeometry(1.05, 0.13, 0.3), new THREE.MeshStandardMaterial({ color: 0xd50000 }), 0, 0.38, 0, hd);
    const kat = new THREE.Group();
    kat.position.set(0, 0.7, -0.2);
    kat.rotation.z = -0.62;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.88, 8), bk, 0, 0, 0, kat);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 8), buckleMat, 0, 0.48, 0, kat);
    add(new THREE.BoxGeometry(0.16, 0.028, 0.07), buckleMat, 0, 0.4, 0, kat);
    torso.add(kat);
  } else if (sk.tp === 'panda') {
    [-1, 1].forEach((s) => {
      const pEar = add(sp(0.21), bk, s * 0.42, 0.5, 0, hd);
      u.spr!.push(pEar);
      add(sp(0.17), bk, s * 0.2, 0.08, 0.46, hd).scale.set(1, 1.3, 0.6);
      add(sp(0.055), wh, s * 0.2 + 0.015, 0.1, 0.58, hd);
      add(sp(0.022), wh, s * 0.2 - 0.02, 0.05, 0.585, hd);
    });
    add(sp(0.08), bk, 0, -0.05, 0.55, hd);
    add(new THREE.BoxGeometry(0.26, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: 0xe64a19 }), 0, 0.62, 0.172, torso);
  } else if (sk.tp === 'robot') {
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x102027, metalness: 0.85, roughness: 0.18 });
    add(new THREE.BoxGeometry(0.92, 0.32, 0.22), metalDark, 0, 0.08, 0.55, hd);
    [-1, 1].forEach((s) => {
      add(sp(0.075), new THREE.MeshBasicMaterial({ color: 0x00e5ff }), s * 0.2, 0.08, 0.66, hd);
      add(new THREE.BoxGeometry(0.16, 0.1, 0.18), metalDark, s * 0.28, 0.8, 0, torso);
    });
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), bk, 0, 0.75, 0, hd);
    const ant = add(sp(0.095), new THREE.MeshBasicMaterial({ color: 0xff1744 }), 0, 0.98, 0, hd);
    u.spr!.push(ant);
    add(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 14), new THREE.MeshBasicMaterial({ color: 0x00e5ff }), 0, 0.71, 0.178, torso).rotation.x = Math.PI / 2;
  } else if (sk.tp === 'pirate') {
    [-1, 1].forEach((s) => {
      add(sp(0.095), bk, s * 0.2, 0.09, 0.49, hd).scale.set(0.9, 1.4, 0.35);
      add(sp(0.03), wh, s * 0.2 + 0.025, 0.145, 0.525, hd);
      add(sp(0.015), wh, s * 0.2 - 0.02, 0.075, 0.528, hd);
    });
    add(new THREE.BoxGeometry(0.22, 0.16, 0.07), bk, -0.2, 0.1, 0.53, hd);
    add(new THREE.BoxGeometry(0.4, 0.08, 0.07), new THREE.MeshStandardMaterial({ color: 0x3e2723 }), 0, -0.1, 0.52, hd);
    [-1, 1].forEach((s) => {
      add(new THREE.BoxGeometry(0.045, 0.26, 0.03), buckleMat, s * 0.085, 0.7, 0.175, torso);
    });
    [0.6, 0.7, 0.8].forEach((by) => {
      add(sp(0.024), buckleMat, 0, by, 0.182, torso);
    });
    const sashBelt = add(new THREE.TorusGeometry(0.244, 0.024, 8, 20), new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.55 }), 0, 0.505, 0.0, torso);
    sashBelt.rotation.x = Math.PI / 2;
    sashBelt.scale.set(1.06, 0.76, 1);
    if (hat === 0) {
      const ph = buildPirateHat();
      ph.scale.setScalar(0.88);
      ph.position.y = 0.39;
      if (ph.userData.springNode) u.spr!.push(ph.userData.springNode as THREE.Object3D);
      hd.add(ph);
    }
  } else if (sk.tp === 'valkyrie') {
    [-1, 1].forEach((s) => {
      add(sp(0.11), new THREE.MeshBasicMaterial({ color: 0xe0f7fa }), s * 0.2, 0.1, 0.51, hd).scale.set(0.9, 1.3, 0.35);
      const wing = add(new THREE.ConeGeometry(0.18, 0.62, 4), new THREE.MeshBasicMaterial({ color: 0xb2ebf2 }), s * 0.32, 0.74, -0.2, torso);
      wing.rotation.z = -s * 0.85;
      u.spr!.push(wing);
    });
    add(new THREE.OctahedronGeometry(0.095, 0), new THREE.MeshBasicMaterial({ color: 0xe0f7fa }), 0, 0.7, 0.182, torso);
    if (hat === 0) {
      const vh = buildValkyrieHelm();
      vh.position.y = 0.42;
      if (vh.userData.springNode) u.spr!.push(vh.userData.springNode as THREE.Object3D);
      hd.add(vh);
    }
  } else if (sk.tp === 'samurai') {
    const neonM = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    [-1, 1].forEach((s) => {
      add(sp(0.095), bk, s * 0.2, 0.09, 0.49, hd).scale.set(0.9, 1.4, 0.35);
      add(sp(0.03), neonM, s * 0.2 + 0.02, 0.12, 0.525, hd);
      const b = add(shared.browGeo, bk, s * 0.2, 0.29, 0.5, hd);
      b.rotation.z = Math.PI / 2;
      b.userData.s = s;
      u.br.push(b);
      const pauldron = add(new THREE.BoxGeometry(0.16, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.45, roughness: 0.3 }), s * 0.28, 0.84, 0, torso);
      pauldron.rotation.z = -s * 0.25;
    });
    const mask = add(new THREE.BoxGeometry(0.64, 0.22, 0.16), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.3 }), 0, -0.18, 0.46, hd);
    mask.rotation.x = -0.15;
    const sword = new THREE.Group();
    sword.position.set(0, 0.72, -0.2);
    sword.rotation.z = 0.65;
    add(new THREE.CylinderGeometry(0.028, 0.028, 0.94, 8), neonM, 0, 0.05, 0, sword);
    add(new THREE.BoxGeometry(0.18, 0.03, 0.08), buckleMat, 0, -0.3, 0, sword);
    torso.add(sword);
    if (hat === 0) {
      const kb = buildSamuraiKabuto();
      kb.position.y = 0.24;
      if (kb.userData.springNode) u.spr!.push(kb.userData.springNode as THREE.Object3D);
      hd.add(kb);
    }
  } else if (sk.tp === 'astronaut') {
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    [-1, 1].forEach((s) => {
      add(sp(0.095), bk, s * 0.2, 0.09, 0.49, hd).scale.set(0.9, 1.4, 0.35);
      add(sp(0.03), wh, s * 0.2 + 0.02, 0.13, 0.525, hd);
    });
    const pack = add(new THREE.BoxGeometry(0.32, 0.34, 0.16), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.3, roughness: 0.35 }), 0, 0.69, -0.22, torso);
    [-1, 1].forEach((s) => {
      add(new THREE.CylinderGeometry(0.055, 0.068, 0.28, 10), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65 }), s * 0.1, -0.02, -0.02, pack);
      add(sp(0.045), cyanGlow, s * 0.1, -0.17, -0.02, pack);
    });
    add(new THREE.BoxGeometry(0.14, 0.1, 0.04), cyanGlow, 0, 0.71, 0.175, torso);
    if (hat === 0) {
      const shM = buildSpaceHelmet();
      shM.position.y = 0.06;
      if (shM.userData.springNode) u.spr!.push(shM.userData.springNode as THREE.Object3D);
      hd.add(shM);
    }
  } else if (sk.tp === 'wizard') {
    const runeM = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    [-1, 1].forEach((s) => {
      add(sp(0.1), runeM, s * 0.2, 0.1, 0.5, hd).scale.set(0.9, 1.3, 0.35);
      const b = add(shared.browGeo, wh, s * 0.2, 0.28, 0.5, hd);
      b.rotation.z = Math.PI / 2;
      b.userData.s = s;
      u.br.push(b);
    });
    const beard = add(new THREE.ConeGeometry(0.24, 0.52, 8), wh, 0, -0.32, 0.44, hd);
    beard.rotation.x = Math.PI;
    const cape = add(new THREE.ConeGeometry(0.28, 0.52, 6), new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.72 }), 0, 0.56, -0.2, torso);
    u.spr!.push(cape);
    add(new THREE.OctahedronGeometry(0.085, 0), runeM, 0, 0.71, 0.18, torso);
    if (hat === 0) {
      const brim = add(new THREE.CylinderGeometry(0.78, 0.82, 0.07, 16), new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.6 }), 0, 0.44, 0, hd);
      const cone = add(new THREE.ConeGeometry(0.45, 0.82, 12), new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.55 }), 0, 0.84, -0.06, hd);
      cone.rotation.x = -0.18;
      u.spr!.push(cone);
      add(new THREE.TorusGeometry(0.47, 0.045, 6, 16), runeM, 0, 0.49, 0, brim).rotation.x = Math.PI / 2;
    }
  } else if (sk.tp === 'racer') {
    const visorM = new THREE.MeshPhysicalMaterial({ color: 0xf97316, metalness: 0.88, roughness: 0.1, clearcoat: 1 });
    [-1, 1].forEach((s) => {
      add(sp(0.095), bk, s * 0.2, 0.09, 0.49, hd).scale.set(0.9, 1.4, 0.35);
      add(sp(0.03), wh, s * 0.2 + 0.02, 0.13, 0.525, hd);
      add(new THREE.BoxGeometry(0.045, 0.32, 0.04), wh, s * 0.09, 0.7, 0.17, torso);
    });
    add(new THREE.BoxGeometry(0.92, 0.24, 0.18), visorM, 0, 0.1, 0.52, hd);
    const fin = add(new THREE.ConeGeometry(0.14, 0.42, 4), new THREE.MeshStandardMaterial({ color: 0xf97316 }), 0, 0.58, -0.45, hd);
    fin.rotation.x = -1.1;
  } else {
    // Differentiated Classic Bean / P456 variants with distinct hairstyles, rosy cheeks, eyes & outfits
    const browGeo = shared.browGeo;
    const irisCol =
      resolvedVariant === 1 ? 0x38bdf8 : resolvedVariant === 2 ? 0x4ade80 : resolvedVariant === 5 ? 0xfbbf24 : 0xff7043;
    const irisM = new THREE.MeshBasicMaterial({ color: irisCol });
    const blushM = new THREE.MeshBasicMaterial({ color: 0xff8a80, transparent: true, opacity: 0.55 });
    [-1, 1].forEach((s) => {
      add(sp(0.1), bk, s * 0.2, 0.08, 0.49, hd).scale.set(0.9, 1.5, 0.35);
      add(sp(0.036), irisM, s * 0.2, 0.07, 0.522, hd);
      add(sp(0.031), wh, s * 0.2 + 0.026, 0.142, 0.526, hd);
      add(sp(0.015), wh, s * 0.2 - 0.02, 0.068, 0.528, hd);
      add(sp(0.065), blushM, s * 0.33, -0.05, 0.46, hd).scale.set(1.2, 0.65, 0.35);
      const b = add(browGeo, bk, s * 0.2, 0.31, 0.5, hd);
      b.rotation.z = Math.PI / 2;
      b.userData.s = s;
      u.br.push(b);
    });
    u.mS = add(new THREE.TorusGeometry(0.1, 0.022, 10, 20, Math.PI), bk, 0, -0.17, 0.5, hd);
    u.mS.rotation.z = Math.PI;
    u.mO = add(sp(0.055), bk, 0, -0.2, 0.51, hd);
    u.mO.scale.set(1, 1.3, 0.5);
    u.mO.visible = false;
    [-1, 1].forEach((s) =>
      add(
        sp(0.15),
        new THREE.MeshToonMaterial({ color: pal[0], gradientMap: gm3 }),
        s * 0.55,
        -0.02,
        0,
        hd
      ).scale.set(0.45, 1, 0.85)
    );

    if (hat === 0) {
      const hairM = new THREE.MeshToonMaterial({ color: pal[4], gradientMap: gm3 });
      if (resolvedVariant === 1) {
        // Blue Hero: swept pompadour wave + stylish gaming headphones
        const wave = add(sp(0.28), hairM, 0, 0.5, 0.1, hd);
        wave.scale.set(1.35, 0.72, 1.45);
        const crest = add(new THREE.ConeGeometry(0.22, 0.36, 12), hairM, 0.08, 0.64, 0.18, hd);
        crest.rotation.z = -0.5;
        crest.rotation.x = 0.32;
        const hpBand = add(new THREE.TorusGeometry(0.58, 0.045, 8, 22, Math.PI), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.45 }), 0, 0.12, 0, hd);
        [-1, 1].forEach((s) => {
          add(sp(0.16), new THREE.MeshStandardMaterial({ color: 0x0f172a }), s * 0.6, 0.03, 0, hd).scale.set(0.55, 1.15, 0.95);
        });
        u.spr!.push(crest, hpBand);
      } else if (resolvedVariant === 2) {
        // Emerald Explorer: fluffy twin leaf-tufts + side bangs
        [-1, 1].forEach((s) => {
          const earTuft = add(new THREE.ConeGeometry(0.18, 0.34, 10), hairM, s * 0.28, 0.56, 0.06, hd);
          earTuft.rotation.z = -s * 0.55;
          u.spr!.push(earTuft);
        });
        add(sp(0.22), hairM, 0, 0.5, 0.18, hd).scale.set(1.3, 0.65, 1.1);
      } else if (resolvedVariant === 5) {
        // Golden Champion: radiant golden pompadour + radiant star crest
        const shineHair = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, metalness: 0.5, roughness: 0.2, clearcoat: 0.9 });
        const wave = add(sp(0.3), shineHair, 0, 0.52, 0.12, hd);
        wave.scale.set(1.42, 0.8, 1.5);
        const crest = add(new THREE.ConeGeometry(0.18, 0.38, 10), shineHair, 0, 0.68, 0.2, hd);
        crest.rotation.x = 0.4;
        u.spr!.push(crest);
      } else {
        // Red Classic / P456: triple dynamic spikes
        const t1 = add(new THREE.ConeGeometry(0.2, 0.36, 12), hairM, -0.06, 0.58, 0.14, hd);
        t1.rotation.z = 0.35;
        t1.rotation.x = 0.22;
        const t2 = add(new THREE.ConeGeometry(0.15, 0.28, 12), hairM, 0.15, 0.55, 0.09, hd);
        t2.rotation.z = -0.32;
        const t3 = add(new THREE.ConeGeometry(0.14, 0.26, 10), hairM, 0, 0.57, -0.08, hd);
        t3.rotation.x = -0.35;
      }
    }

    // Distinct chest emblems per Classic variant
    if (sk.tp === 'p456') {
      add(new THREE.BoxGeometry(0.14, 0.08, 0.04), wh, 0.1, 0.73, 0.175, torso);
      add(new THREE.BoxGeometry(0.04, 0.3, 0.04), wh, -0.17, 0.69, 0.155, torso);
      add(new THREE.BoxGeometry(0.024, 0.35, 0.022), wh, 0, 0.69, 0.18, torso);
    } else if (resolvedVariant === 1) {
      add(new THREE.BoxGeometry(0.04, 0.32, 0.03), wh, 0, 0.69, 0.178, torso);
      add(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 0.1, 0.75, 0.175, torso);
    } else if (resolvedVariant === 2) {
      [-1, 1].forEach((s) => {
        add(new THREE.BoxGeometry(0.042, 0.34, 0.032), new THREE.MeshStandardMaterial({ color: 0x166534 }), s * 0.1, 0.69, 0.17, torso);
      });
      add(new THREE.BoxGeometry(0.16, 0.1, 0.045), new THREE.MeshStandardMaterial({ color: 0x334155 }), 0, 0.64, 0.18, torso);
    } else if (resolvedVariant === 5) {
      const sash = add(new THREE.BoxGeometry(0.08, 0.42, 0.045), buckleMat, 0, 0.71, 0.17, torso);
      sash.rotation.z = 0.52;
      add(new THREE.OctahedronGeometry(0.072, 0), buckleMat, 0, 0.71, 0.19, torso);
    } else {
      add(new THREE.BoxGeometry(0.18, 0.06, 0.035), wh, 0, 0.74, 0.176, torso);
      add(new THREE.BoxGeometry(0.05, 0.18, 0.03), new THREE.MeshStandardMaterial({ color: 0xffd54f }), 0, 0.72, 0.178, torso);
    }
  }

  const headZ = sk.tp === 'capy' ? 0.08 : 0;
  if (hat === 1) {
    const c = buildCrown();
    c.position.y = 0.4;
    c.scale.setScalar(1.2);
    hd.add(c);
  } else if (hat === 2) {
    const rm = new THREE.MeshStandardMaterial({ color: 0xd50000, roughness: 0.45 });
    add(
      new THREE.TorusGeometry(sk.tp === 'capy' ? 0.65 : 0.62, 0.08, 8, 18),
      rm,
      0,
      0.3,
      headZ * 0.4,
      hd
    ).rotation.x = Math.PI / 2;
    u.tl = [-0.1, 0.1].map((x) => {
      const q = pv(0, 0.3, -0.55);
      hd.add(q);
      add(new THREE.BoxGeometry(0.14, 0.05, 0.55), rm, x, 0, -0.27, q);
      return q;
    });
  } else if (hat === 3) {
    add(
      new THREE.BoxGeometry(sk.tp === 'capy' ? 1.14 : 1.08, 0.32, sk.tp === 'capy' ? 1.12 : 1.06),
      new THREE.MeshPhysicalMaterial({
        color: 0x00e5ff,
        metalness: 0.85,
        roughness: 0.1,
        clearcoat: 1,
        emissive: 0x006688,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
      0,
      0.1,
      headZ,
      hd
    );
  } else if (hat === 4) {
    add(
      sp(0.18),
      new THREE.MeshPhysicalMaterial({ color: 0xff9100, roughness: 0.35, clearcoat: 0.6 }),
      0,
      0.61,
      0,
      hd
    );
    add(
      new THREE.CylinderGeometry(0.02, 0.03, 0.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x2e7d32 }),
      0,
      0.81,
      0,
      hd
    );
  } else if (hat === 5) {
    const ph = buildPirateHat();
    ph.scale.setScalar(0.88);
    ph.position.y = 0.39;
    if (ph.userData.springNode) u.spr!.push(ph.userData.springNode as THREE.Object3D);
    hd.add(ph);
  } else if (hat === 6) {
    const vh = buildValkyrieHelm();
    vh.position.y = 0.38;
    if (vh.userData.springNode) u.spr!.push(vh.userData.springNode as THREE.Object3D);
    hd.add(vh);
  } else if (hat === 7) {
    const shM = buildSpaceHelmet();
    shM.position.y = 0.06;
    if (shM.userData.springNode) u.spr!.push(shM.userData.springNode as THREE.Object3D);
    hd.add(shM);
  } else if (hat === 8) {
    const kb = buildSamuraiKabuto();
    kb.position.y = 0.24;
    if (kb.userData.springNode) u.spr!.push(kb.userData.springNode as THREE.Object3D);
    hd.add(kb);
  }

  const sh = new THREE.Mesh(getShadowPlaneGeo(), getShadowPlaneMat());
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.008;
  g.add(sh);
  return g;
}

export function animateBean(
  g: THREE.Group,
  speedNorm: number,
  inAir: boolean,
  time: number,
  excited = false
): void {
  const u = g.userData as Partial<BeanRig>;
  if (!u.aL || !u.aR || !u.lL || !u.lR) return;
  const s = Math.sin(time * 12) * speedNorm;
  u.aL.rotation.x = inAir ? -2.4 : s * 1.2;
  u.aR.rotation.x = inAir ? -2.4 : -s * 1.2;
  u.lL.rotation.x = inAir ? 0.4 : -s * 1.1;
  u.lR.rotation.x = inAir ? -0.4 : s * 1.1;
  if (u.tl) {
    u.tl.forEach((q, i) => {
      q.rotation.x = 0.45 + Math.sin(time * 7 + i * 2) * 0.35;
    });
  }
  if (u.spr) {
    const lag = inAir ? -0.14 : Math.sin(time * 10) * 0.08 * (0.2 + speedNorm);
    u.spr.forEach((node, idx) => {
      node.rotation.x = lag + Math.cos(time * 6 + idx) * 0.05;
    });
  }
  const shock = inAir || excited;
  if (u.mS && u.mO) {
    u.mS.visible = !shock;
    u.mO.visible = !!shock;
  }
  if (u.br) {
    u.br.forEach((b) => {
      b.position.y = shock ? 0.37 : 0.31;
      b.rotation.z = Math.PI / 2 - (b.userData.s as number) * (shock ? -0.18 : 0.22);
    });
  }
}

export function squashBean(g: THREE.Group, baseScale: number, vy: number, landAmt = 0): void {
  const k = clamp(vy * 0.018, -0.2, 0.22) - landAmt * 0.4;
  g.scale.set(baseScale * (1 - k * 0.6), baseScale * (1 + k), baseScale * (1 - k * 0.6));
}

const makeRawGeo = (b: string, k: number): THREE.BufferGeometry => {
  const p = new Int16Array(b64u(b).buffer);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v / k), 3));
  g.computeVertexNormals();
  return g;
};

const GUN_GEO_CACHE: Record<string, Array<[number, THREE.BufferGeometry]>> = {};
export const GKEY = ['AR', 'SMG', 'SG', 'SNP', 'BURST', 'PLASMA'] as const;
export const GUN_SCALE: Record<string, number> = {
  AR: 0.0098,
  SMG: 0.0105,
  SG: 0.0082,
  SNP: 0.0088,
  BURST: 1,
  PLASMA: 1,
};
export const GUN_LEN: Record<string, number> = {
  AR: 44,
  SMG: 20,
  SG: 34,
  SNP: 46,
  BURST: 0.4,
  PLASMA: 0.44,
};

export function buildGun(i: number, ws: WeaponSkinItem, wpIdx = 0): THREE.Group {
  if (!Object.keys(GUN_GEO_CACHE).length) {
    for (const k in AS.GUNS) {
      GUN_GEO_CACHE[k] = AS.GUNS[k].map((q) => {
        const geo = makeRawGeo(q[1], 500);
        geo.userData.shared = true;
        return [q[0], geo];
      });
    }
  }
  const g = new THREE.Group();
  const k = GKEY[i % GKEY.length];
  const baseCols = [0xd68c64, 0x26c6da, 0x8d6e63, 0x66bb6a, 0xffa726, 0x7c4dff];
  const ac = new THREE.MeshPhysicalMaterial({
    color: ws.def ? baseCols[i % baseCols.length] : ws.c,
    metalness: ws.m,
    roughness: 0.24,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    emissive: ws.e || 0,
    emissiveIntensity: 0.55,
  });
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x232833,
    metalness: 0.88,
    roughness: 0.22,
  });
  const matteGrip = new THREE.MeshStandardMaterial({
    color: 0x12151a,
    metalness: 0.12,
    roughness: 0.9,
  });
  const gl = new THREE.MeshPhysicalMaterial({
    color: 0x40c4ff,
    emissive: 0x0277bd,
    roughness: 0.06,
    clearcoat: 1,
    transparent: true,
    opacity: 0.88,
  });
  const neonAcc = new THREE.MeshBasicMaterial({
    color: ws.e || ws.c || 0x00e5ff,
  });

  if (k === 'BURST' || k === 'PLASMA') {
    const isPlasma = k === 'PLASMA';
    const plasmaGlow = new THREE.MeshBasicMaterial({ color: isPlasma ? 0x00e5ff : ws.e || 0xff3d00 });
    const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    addPart(new THREE.BoxGeometry(0.075, 0.1, 0.34), ac, 0, 0, -0.05);
    addPart(new THREE.BoxGeometry(0.055, 0.03, 0.28), gunmetal, 0, 0.06, -0.07);
    addPart(new THREE.BoxGeometry(0.055, 0.13, 0.065), matteGrip, 0, -0.1, 0.03).rotation.x = 0.25;
    addPart(new THREE.BoxGeometry(0.065, 0.09, 0.14), gunmetal, 0, -0.01, 0.16);
    if (isPlasma) {
      const bar = addPart(new THREE.CylinderGeometry(0.025, 0.032, 0.26, 12), gunmetal, 0, 0.01, -0.31);
      bar.rotation.x = Math.PI / 2;
      addPart(new THREE.BoxGeometry(0.082, 0.045, 0.16), plasmaGlow, 0, 0.01, -0.18);
      addPart(new THREE.TorusGeometry(0.042, 0.008, 8, 16), plasmaGlow, 0, 0.01, -0.35);
      addPart(new THREE.BoxGeometry(0.04, 0.045, 0.06), gl, 0, 0.095, -0.08);
    } else {
      const bar = addPart(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 10), gunmetal, 0, 0.015, -0.3);
      bar.rotation.x = Math.PI / 2;
      addPart(new THREE.BoxGeometry(0.05, 0.14, 0.055), matteGrip, 0, -0.11, -0.12).rotation.x = -0.18;
      addPart(new THREE.TorusGeometry(0.028, 0.007, 8, 14), matteGrip, 0, 0.095, -0.06);
      addPart(new THREE.SphereGeometry(0.007, 8, 8), plasmaGlow, 0, 0.095, -0.06);
    }
    // Skin-based holographic rail & muzzle brake
    if (wpIdx >= 3) {
      addPart(new THREE.BoxGeometry(0.086, 0.014, 0.22), neonAcc, 0, 0.055, -0.08);
    }
    const o = new THREE.Group();
    o.add(g);
    return o;
  }

  GUN_GEO_CACHE[k].forEach((q) => {
    const mat = q[0] === 0 ? ac : q[0] === 3 ? gl : q[0] === 2 ? matteGrip : gunmetal;
    g.add(new THREE.Mesh(q[1], mat));
  });
  // Slim tactical rail, compact optic tube & low-profile iron sights
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 22), gunmetal);
  rail.position.set(0, 5.8, -3);
  g.add(rail);
  const opticTube = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 8.2, 12), gunmetal);
  opticTube.rotation.x = Math.PI / 2;
  opticTube.position.set(0, 7.15, -3.5);
  g.add(opticTube);
  [-6.5, -0.5].forEach((rz) => {
    const scopeRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.24, 8, 16), matteGrip);
    scopeRing.position.set(0, 7.15, rz);
    g.add(scopeRing);
  });
  const rearSightRing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.22, 8, 16), matteGrip);
  rearSightRing.position.set(0, 7.1, -11.8);
  g.add(rearSightRing);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.0, 0.8), matteGrip);
  frontPost.position.set(0, 7.1, 15);
  g.add(frontPost);
  // Barrel cooling vents along shroud sides
  for (let v = 0; v < 4; v++) {
    [-1, 1].forEach((side) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.1, 1.3), matteGrip);
      vent.position.set(side * 3.05, 2.4, 7.5 + v * 3.1);
      g.add(vent);
    });
  }

  // Distinct tactical attachments per weapon skin tier (wpIdx 1..8)
  if (wpIdx >= 1 && wpIdx !== 4) {
    // Tactical suppressor or muzzle compensator
    const supp = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.45, 7.5, 14), wpIdx >= 3 ? ac : matteGrip);
    supp.rotation.x = Math.PI / 2;
    supp.position.set(0, 2.5, 22);
    g.add(supp);
  }
  if (wpIdx === 2 || wpIdx === 4 || wpIdx === 8) {
    // Extended / drum magazine
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 3.0, 14), wpIdx === 4 ? ac : gunmetal);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, -6.2, -1);
    g.add(drum);
  }
  if (wpIdx >= 3) {
    // Glowing tactical laser sight + energy side strips
    const laserPod = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 4.6), gunmetal);
    laserPod.position.set(2.8, 1.2, 11.5);
    g.add(laserPod);
    const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), neonAcc);
    emitter.position.set(2.8, 1.2, 14.0);
    g.add(emitter);
    [-1, 1].forEach((side) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 13.5), neonAcc);
      strip.position.set(side * 2.55, 4.2, -2);
      g.add(strip);
    });
  }
  if (wpIdx === 6 || wpIdx === 8) {
    // Ice / Dragon stabilizer fins along upper shroud
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.8, 4), neonAcc);
      fin.rotation.x = -0.75;
      fin.rotation.z = side * 0.25;
      fin.position.set(side * 2.1, 6.2, 6);
      g.add(fin);
    });
  }

  g.scale.setScalar(GUN_SCALE[k]);
  g.rotation.y = Math.PI;
  const o = new THREE.Group();
  o.add(g);
  return o;
}

let KART_GEO_CACHE: Array<[number, THREE.BufferGeometry, [number, number, number]?]> | null = null;
let sharedKartHubGeo: THREE.BufferGeometry | null = null;
let sharedKartShadowGeo: THREE.PlaneGeometry | null = null;
const KS = 0.0092;

export function buildKart(col: number, ktIdx = 0): {
  g: THREE.Group;
  wh: THREE.Mesh[];
  fl: Array<[number, number, number]>;
} {
  if (!KART_GEO_CACHE) {
    KART_GEO_CACHE = AS.KARTM.p.map((q) => {
      const geo = makeRawGeo(q[1], 50);
      geo.userData.shared = true;
      return [q[0], geo, q[2]];
    });
  }
  if (!sharedKartHubGeo) {
    sharedKartHubGeo = new THREE.CylinderGeometry(15, 15, 50, 12);
    sharedKartHubGeo.rotateZ(Math.PI / 2);
    sharedKartHubGeo.userData.shared = true;
  }
  if (!sharedKartShadowGeo) {
    sharedKartShadowGeo = new THREE.PlaneGeometry(2.6, 3.2);
    sharedKartShadowGeo.userData.shared = true;
  }

  const o = new THREE.Group();
  const g = new THREE.Group();
  const rimCol = ktIdx === 3 || ktIdx === 4 ? 0xffd54f : ktIdx === 5 ? 0xff5252 : 0xcfd8dc;
  const M = [
    new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: 0.18,
      metalness: ktIdx === 3 ? 0.85 : 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    }),
    new THREE.MeshStandardMaterial({ color: 0x222631, roughness: 0.42, metalness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: rimCol, metalness: 0.92, roughness: 0.2 }),
    new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.72 }),
  ];
  const wh: THREE.Mesh[] = [];

  KART_GEO_CACHE.forEach((q) => {
    const m = new THREE.Mesh(q[1], M[q[0]]);
    m.castShadow = true;
    if (q[0] === 3 && q[2]) {
      m.position.set(q[2][0], q[2][1], q[2][2]);
      m.add(new THREE.Mesh(sharedKartHubGeo!, M[2]));
      wh.push(m);
    }
    g.add(m);
  });
  g.scale.setScalar(KS);
  o.add(g);

  // Per-tier 3D aerodynamic spoilers, turbo engines, neon underglow & rocket thrusters (world space on `o`)
  const darkTrim = M[1];
  const rimM = M[2];
  const neonMat = new THREE.MeshBasicMaterial({
    color: ktIdx === 2 ? 0x76ff03 : ktIdx === 4 ? 0xe040fb : ktIdx === 5 ? 0x00e5ff : ktIdx === 1 ? 0x38bdf8 : col,
  });

  // 1) Rear Spoiler Assembly (every kart gets upgraded aero rear wing scaling with ktIdx)
  const spoiler = new THREE.Group();
  const pylonH = ktIdx >= 3 ? 0.56 : 0.42;
  [-0.42, 0.42].forEach((px) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, pylonH, 0.16), darkTrim);
    strut.position.set(px, 0.54 + pylonH * 0.4, -1.16);
    strut.rotation.x = 0.16;
    spoiler.add(strut);
  });
  const wingW = ktIdx >= 4 ? 1.85 : ktIdx >= 1 ? 1.62 : 1.38;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.08, 0.34), ktIdx >= 2 ? M[0] : darkTrim);
  wing.position.set(0, 0.76 + pylonH * 0.55, -1.24);
  wing.rotation.x = -0.14;
  spoiler.add(wing);
  [-1, 1].forEach((side) => {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.42), ktIdx >= 2 ? neonMat : M[0]);
    endplate.position.set(side * (wingW * 0.5), 0.75 + pylonH * 0.55, -1.24);
    spoiler.add(endplate);
  });
  o.add(spoiler);

  // 2) Front Aerodynamic Splitter + LED Headlights
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 0.38), darkTrim);
  splitter.position.set(0, 0.19, 1.32);
  o.add(splitter);
  [-0.45, 0.45].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.06), new THREE.MeshBasicMaterial({ color: 0xe0f7fa }));
    hl.position.set(hx, 0.38, 1.35);
    o.add(hl);
  });

  // 3) Side Aero Skirts & Neon Underglow for Rare+ Karts
  if (ktIdx >= 1) {
    [-1, 1].forEach((side) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.35), ktIdx >= 2 ? neonMat : rimM);
      blade.position.set(side * 0.86, 0.26, 0.0);
      o.add(blade);
    });
  }

  // 4) Supercharger V8 Engine / Twin-Turbo Nitro Canisters / Quad Thrusters
  if (ktIdx === 2 || ktIdx === 4) {
    [-0.24, 0.24].forEach((nx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.52, 12), neonMat);
      tank.rotation.x = Math.PI / 2 - 0.15;
      tank.position.set(nx, 0.62, -0.94);
      o.add(tank);
    });
  }
  if (ktIdx === 3 || ktIdx === 4) {
    // Exposed chrome supercharger intake scoop behind seat
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.46), rimM);
    block.position.set(0, 0.62, -0.78);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.28, 12), darkTrim);
    intake.rotation.x = Math.PI / 2;
    intake.position.set(0, 0.78, -0.72);
    o.add(block, intake);
  }
  if (ktIdx === 4) {
    // Mythic plasma stabilizer halo above engine
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 20), neonMat);
    halo.rotation.x = Math.PI / 2 - 0.25;
    halo.position.set(0, 0.96, -0.82);
    o.add(halo);
  }
  if (ktIdx === 5) {
    // Rocket Kart: twin giant rocket thruster pods with glowing cores!
    [-0.38, 0.38].forEach((rx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.88, 14), M[0]);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(rx, 0.54, -1.04);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 10), neonMat);
      core.rotation.x = -Math.PI / 2;
      core.position.set(rx, 0.54, -1.55);
      o.add(pod, core);
    });
  }

  const stx = createContactShadowTexture();
  const sh = new THREE.Mesh(
    sharedKartShadowGeo,
    new THREE.MeshBasicMaterial({ map: stx, transparent: true, opacity: 0.85, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.025;
  o.add(sh);

  return {
    g: o,
    wh,
    fl: AS.KARTM.fl.map((f) => [f[0] * KS, f[1] * KS, f[2] * KS]),
  };
}

export interface MapColliderBox {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
}

export interface MapCollisionData {
  col: MapColliderBox[];
  bd: { x0: number; x1: number; z0: number; z1: number };
}

let cachedMapGeos: Array<{ g: THREE.BufferGeometry; m: number }> | null = null;
let cachedMapTexs: THREE.Texture[] | null = null;
let cachedMapCol: MapCollisionData | null = null;

export function getMapGeos(): Array<{ g: THREE.BufferGeometry; m: number }> {
  if (cachedMapGeos) return cachedMapGeos;
  cachedMapGeos = MAPD.g.map((q) => {
    const p = new Int16Array(b64u(q.p).buffer);
    const u = new Uint16Array(b64u(q.u).buffer);
    const i = new Uint16Array(b64u(q.i).buffer);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v / 1024), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(u, (v) => v / 65535), 2));
    g.setIndex(new THREE.BufferAttribute(i, 1));
    g.computeVertexNormals();
    g.userData.shared = true;
    return { g, m: q.m };
  });
  return cachedMapGeos;
}

export function getMapTextures(): THREE.Texture[] {
  if (cachedMapTexs) return cachedMapTexs;
  cachedMapTexs = MAPD.tx.map((u) => {
    const im = new Image();
    const t = new THREE.Texture(im);
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData.shared = true;
    im.onload = () => {
      t.needsUpdate = true;
    };
    im.src = u;
    return t;
  });
  return cachedMapTexs;
}

export function getMapCollision(): MapCollisionData {
  if (cachedMapCol) return cachedMapCol;
  const cells = new Map<string, number>();
  const S = 0.5;
  let x0 = 1e9;
  let x1 = -1e9;
  let z0 = 1e9;
  let z1 = -1e9;

  getMapGeos().forEach((q) => {
    if (q.m === 1) return;
    const P = q.g.attributes.position.array as Float32Array;
    const I = q.g.index!.array as Uint16Array;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3;
      const b = I[i + 1] * 3;
      const c = I[i + 2] * 3;
      const ymn = Math.min(P[a + 1], P[b + 1], P[c + 1]);
      const ymx = Math.max(P[a + 1], P[b + 1], P[c + 1]);
      if (ymn < 3) {
        [a, b, c].forEach((v) => {
          x0 = Math.min(x0, P[v]);
          x1 = Math.max(x1, P[v]);
          z0 = Math.min(z0, P[v + 2]);
          z1 = Math.max(z1, P[v + 2]);
        });
      }
      if (ymn > 1.6 || ymx < 0.3) continue;
      const ux = P[b] - P[a];
      const uy = P[b + 1] - P[a + 1];
      const uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a];
      const vy = P[c + 1] - P[a + 1];
      const vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      if (Math.abs(ny) / nl > 0.55) continue;
      [
        [a, b],
        [b, c],
        [c, a],
      ].forEach(([u, v]) => {
        const dx = P[v] - P[u];
        const dz = P[v + 2] - P[u + 2];
        const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
        for (let k = 0; k <= n; k++) {
          const x = P[u] + (dx * k) / n;
          const z = P[u + 2] + (dz * k) / n;
          const key = `${Math.floor(x / S)},${Math.floor(z / S)}`;
          cells.set(key, Math.max(cells.get(key) || 0, Math.min(ymx, 3)));
        }
      });
    }
  });

  const arr = [...cells]
    .map(([k, h]) => {
      const parts = k.split(',');
      return { i: Number(parts[0]), j: Number(parts[1]), h };
    })
    .sort((p, q) => p.j - q.j || p.i - q.i);

  const col: Array<{ j: number; i0: number; i1: number; h: number }> = [];
  arr.forEach((c) => {
    const l = col[col.length - 1];
    if (l && l.j === c.j && l.i1 === c.i - 1) {
      l.i1 = c.i;
      l.h = Math.max(l.h, c.h);
    } else {
      col.push({ j: c.j, i0: c.i, i1: c.i, h: c.h });
    }
  });

  const cl = (v: number) => Math.max(-45, Math.min(45, v));
  cachedMapCol = {
    col: col.map((r) => ({
      x0: r.i0 * S,
      x1: (r.i1 + 1) * S,
      z0: r.j * S,
      z1: (r.j + 1) * S,
      h: Math.max(r.h, 1.9),
    })),
    bd: { x0: cl(x0) + 0.5, x1: cl(x1) - 0.5, z0: cl(z0) + 0.5, z1: cl(z1) - 0.5 },
  };
  return cachedMapCol;
}
