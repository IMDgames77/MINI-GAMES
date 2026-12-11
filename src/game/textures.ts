import * as THREE from 'three';
import { AS } from './data/rawAssets';

let maxAnisotropy = 4;
export function setTextureMaxAnisotropy(val: number): void {
  maxAnisotropy = Math.min(8, Math.max(1, val));
}

export function getTextureMaxAnisotropy(): number {
  return maxAnisotropy;
}

export function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, w: number) => void,
  repeat: [number, number] = [1, 1],
  srgb = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = maxAnisotropy;
  return t;
}

const speckle = (
  ctx: CanvasRenderingContext2D,
  w: number,
  n: number,
  r: number,
  g: number,
  b: number,
  a: number
) => {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${r},${g},${b},${Math.random() * a})`;
    ctx.fillRect(Math.random() * w, Math.random() * w, 2, 2);
  }
};

let cachedAsphaltTex: THREE.CanvasTexture | null = null;
export function createAsphaltTexture(): THREE.CanvasTexture {
  if (!cachedAsphaltTex) {
    cachedAsphaltTex = makeCanvasTexture(
      512,
      (x, w) => {
        x.fillStyle = '#161b2c';
        x.fillRect(0, 0, w, w);
        speckle(x, w, 3400, 255, 255, 255, 0.065);
        speckle(x, w, 2200, 8, 10, 18, 0.14);
        // Subtle dark rubber tire skid marks along track racing lines
        x.strokeStyle = 'rgba(8, 10, 18, 0.42)';
        x.lineWidth = 10;
        [-115, -75, 75, 115].forEach((offset, idx) => {
          x.beginPath();
          x.moveTo(w / 2 + offset, 0);
          x.bezierCurveTo(
            w / 2 + offset + (idx % 2 === 0 ? 18 : -16),
            w * 0.35,
            w / 2 + offset - (idx % 2 === 0 ? 14 : -14),
            w * 0.7,
            w / 2 + offset,
            w
          );
          x.stroke();
        });
        // Dashed gold-yellow center line
        x.fillStyle = '#ffd600';
        for (let y = 16; y < w; y += 128) {
          x.fillRect(w / 2 - 5, y, 10, 74);
        }
        // Crisp outer edge white lines
        x.fillStyle = '#f8fafc';
        x.fillRect(10, 0, 10, w);
        x.fillRect(w - 20, 0, 10, w);
      },
      [1, 1]
    );
    cachedAsphaltTex.userData.shared = true;
  }
  return cachedAsphaltTex;
}

const cachedStripedGrass: Record<string, THREE.CanvasTexture> = {};
export function createStripedGrassTexture(
  c1 = '#4ade80',
  c2 = '#22c55e',
  repeat: [number, number] = [1, 1]
): THREE.CanvasTexture {
  const key = `${c1}|${c2}|${repeat[0]}x${repeat[1]}`;
  if (!cachedStripedGrass[key]) {
    const tex = makeCanvasTexture(
      512,
      (x, w) => {
        const stripes = 12;
        const sw = w / stripes;
        for (let i = 0; i < stripes; i++) {
          x.fillStyle = i % 2 === 0 ? c1 : c2;
          x.fillRect(i * sw, 0, sw + 0.5, w);
        }
        speckle(x, w, 3600, 255, 255, 255, 0.06);
        speckle(x, w, 3200, 10, 48, 20, 0.08);
      },
      repeat
    );
    tex.userData.shared = true;
    cachedStripedGrass[key] = tex;
  }
  return cachedStripedGrass[key];
}

let cachedWarehouseFloorTex: THREE.CanvasTexture | null = null;
export function createWarehouseFloorTexture(): THREE.CanvasTexture {
  if (!cachedWarehouseFloorTex) {
    cachedWarehouseFloorTex = makeCanvasTexture(
      256,
      (x, w) => {
        x.fillStyle = '#7b8a99';
        x.fillRect(0, 0, w, w);
        speckle(x, w, 1400, 0, 0, 0, 0.1);
        x.strokeStyle = '#4e5d6b';
        x.lineWidth = 4;
        x.strokeRect(0, 0, w, w);
        x.fillStyle = '#ffd60044';
        x.fillRect(0, 0, w, 8);
      },
      [9, 9]
    );
    cachedWarehouseFloorTex.userData.shared = true;
  }
  return cachedWarehouseFloorTex;
}

const cachedCheckerTexs: Record<string, THREE.CanvasTexture> = {};
export function createCheckerTexture(repeat: [number, number]): THREE.CanvasTexture {
  const key = `${repeat[0]}x${repeat[1]}`;
  if (!cachedCheckerTexs[key]) {
    const t = makeCanvasTexture(
      256,
      (x, w) => {
        x.fillStyle = '#fff';
        x.fillRect(0, 0, w, w);
        x.fillStyle = '#1d2230';
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 4; j++) {
            if ((i + j) % 2) x.fillRect(i * 64, j * 64, 64, 64);
          }
        }
      },
      repeat
    );
    t.userData.shared = true;
    cachedCheckerTexs[key] = t;
  }
  return cachedCheckerTexs[key];
}

let cachedSquidFloorTex: THREE.CanvasTexture | null = null;
export function createSquidFloorTexture(): THREE.CanvasTexture {
  if (!cachedSquidFloorTex) {
    cachedSquidFloorTex = makeCanvasTexture(
      256,
      (x, w) => {
        x.fillStyle = '#ffb3d9';
        x.fillRect(0, 0, w, w);
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 4; j++) {
            x.fillStyle = (i + j) % 2 ? '#fff0f8' : '#ffd0e8';
            x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
          }
        }
      },
      [6, 6]
    );
    cachedSquidFloorTex.userData.shared = true;
  }
  return cachedSquidFloorTex;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
export function createContactShadowTexture(): THREE.CanvasTexture {
  if (!cachedContactShadowTex) {
    cachedContactShadowTex = makeCanvasTexture(
      128,
      (cx, w) => {
        const gd = cx.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
        gd.addColorStop(0, 'rgba(4, 12, 8, 0.72)');
        gd.addColorStop(0.45, 'rgba(4, 12, 8, 0.36)');
        gd.addColorStop(0.78, 'rgba(4, 12, 8, 0.1)');
        gd.addColorStop(1, 'rgba(4, 12, 8, 0)');
        cx.fillStyle = gd;
        cx.fillRect(0, 0, w, w);
      },
      [1, 1],
      false
    );
    cachedContactShadowTex.userData.shared = true;
  }
  return cachedContactShadowTex;
}

let cachedBallTex: THREE.Texture | null = null;
export function createBallTexture(): THREE.Texture {
  if (!cachedBallTex) {
    cachedBallTex = new THREE.TextureLoader().load(AS.BALL);
    cachedBallTex.colorSpace = THREE.SRGBColorSpace;
    cachedBallTex.anisotropy = maxAnisotropy;
    cachedBallTex.userData.shared = true;
  }
  return cachedBallTex;
}

const cachedTileTexs: Record<string, THREE.Texture> = {};
export function loadTileTexture(url: string, rx: number, ry: number): THREE.Texture {
  const key = `${url.slice(0, 64)}|${rx}|${ry}`;
  if (!cachedTileTexs[key]) {
    const t = new THREE.TextureLoader().load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAnisotropy;
    t.userData.shared = true;
    cachedTileTexs[key] = t;
  }
  return cachedTileTexs[key];
}

let cachedToonGrad: THREE.DataTexture | null = null;
export function getToonGradient(): THREE.DataTexture {
  if (!cachedToonGrad) {
    cachedToonGrad = new THREE.DataTexture(
      new Uint8Array([102, 186, 255]),
      3,
      1,
      THREE.RedFormat
    );
    cachedToonGrad.minFilter = THREE.NearestFilter;
    cachedToonGrad.magFilter = THREE.NearestFilter;
    cachedToonGrad.needsUpdate = true;
    cachedToonGrad.userData.shared = true;
  }
  return cachedToonGrad;
}

export function createSkyDome(scene: THREE.Scene, cTop: number, cHor: number): void {
  for (let i = scene.children.length - 1; i >= 0; i--) {
    const child = scene.children[i] as THREE.Mesh;
    if (child.userData?.isSkyDome) {
      child.geometry?.dispose();
      (child.material as THREE.Material | undefined)?.dispose();
      scene.remove(child);
    }
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        a: { value: new THREE.Color(cTop) },
        b: { value: new THREE.Color(cHor) },
      },
      vertexShader:
        'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 a;uniform vec3 b;varying vec3 p;void main(){float h=clamp(normalize(p).y*1.25+.15,0.,1.);gl_FragColor=vec4(mix(b,a,pow(h,.65)),1.);}',
    })
  );
  dome.userData.isSkyDome = true;
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  scene.add(dome);
}

export function addClouds(
  scene: THREE.Scene,
  y0 = 42,
  count = 10,
  rad = 130
): THREE.Group[] {
  const clouds: THREE.Group[] = [];
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.28,
    roughness: 0.92,
  });
  const geos = [
    new THREE.SphereGeometry(2.6, 12, 10),
    new THREE.SphereGeometry(3.4, 12, 10),
    new THREE.SphereGeometry(2.9, 12, 10),
    new THREE.SphereGeometry(2.2, 12, 10),
  ];
  const puffOffsets: Array<[number, number, number, number]> = [
    [-3.6, -0.35, 0.2, 0.88],
    [-1.7, 0.45, -0.3, 1.05],
    [0.1, 0.95, 0.15, 1.18],
    [2.0, 0.42, 0.35, 1.0],
    [3.8, -0.35, -0.1, 0.82],
    [-0.7, 0.15, 1.15, 0.78],
  ];
  for (let i = 0; i < count; i++) {
    const g = new THREE.Group();
    const a = (i / count) * Math.PI * 2;
    const puffCount = 5 + (i % 2);
    for (let j = 0; j < puffCount; j++) {
      const [ox, oy, oz, sc] = puffOffsets[j];
      const s = new THREE.Mesh(geos[j % geos.length], mat);
      s.castShadow = false;
      s.receiveShadow = false;
      s.position.set(ox, oy, oz);
      s.scale.set(sc * 1.12, sc * 0.68, sc * 0.98);
      g.add(s);
    }
    g.position.set(Math.cos(a) * rad, y0 + Math.random() * 14, Math.sin(a) * rad);
    g.rotation.y = -a + Math.PI / 2;
    scene.add(g);
    clouds.push(g);
  }
  return clouds;
}
