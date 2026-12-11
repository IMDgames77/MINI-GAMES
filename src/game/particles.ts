import * as THREE from 'three';

const POOL_CAPACITY = 280;
const SPARK_CAPACITY = 135;
const RING_CAPACITY = 18;
const DECAL_CAPACITY = 24;

interface ShockwaveSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
  isSphere: boolean;
}

export class ParticlePool {
  private mesh: THREE.InstancedMesh;
  private sparkMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  private px = new Float32Array(POOL_CAPACITY);
  private py = new Float32Array(POOL_CAPACITY);
  private pz = new Float32Array(POOL_CAPACITY);
  private vx = new Float32Array(POOL_CAPACITY);
  private vy = new Float32Array(POOL_CAPACITY);
  private vz = new Float32Array(POOL_CAPACITY);
  private life = new Float32Array(POOL_CAPACITY);
  private maxLife = new Float32Array(POOL_CAPACITY);
  private grav = new Float32Array(POOL_CAPACITY);
  private sizeScale = new Float32Array(POOL_CAPACITY);
  private cursor = 0;

  // Additive Spark Pool
  private spx = new Float32Array(SPARK_CAPACITY);
  private spy = new Float32Array(SPARK_CAPACITY);
  private spz = new Float32Array(SPARK_CAPACITY);
  private svx = new Float32Array(SPARK_CAPACITY);
  private svy = new Float32Array(SPARK_CAPACITY);
  private svz = new Float32Array(SPARK_CAPACITY);
  private slife = new Float32Array(SPARK_CAPACITY);
  private smaxLife = new Float32Array(SPARK_CAPACITY);
  private sgrav = new Float32Array(SPARK_CAPACITY);
  private sscale = new Float32Array(SPARK_CAPACITY);
  private sparkCursor = 0;

  // Shockwaves & Expanding Fireballs
  private shockwaves: ShockwaveSlot[] = [];
  private shockCursor = 0;

  // Impact Bullet Decals
  private decals: Array<{ mesh: THREE.Mesh; life: number }> = [];
  private decalCursor = 0;
  private _nrmTarget = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, POOL_CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < POOL_CAPACITY; i++) {
      this.life[i] = 0;
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);

    // Additive Sparks (sharper high-velocity streak shape)
    const sGeo = new THREE.BoxGeometry(0.085, 0.085, 0.52);
    const sMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sGeo, sMat, SPARK_CAPACITY);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    for (let i = 0; i < SPARK_CAPACITY; i++) {
      this.slife[i] = 0;
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparkMesh.setColorAt(i, this.tmpColor.setHex(0xffb300));
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    scene.add(this.sparkMesh);

    // Shockwaves + Fireball Rings
    const ringGeo = new THREE.RingGeometry(0.45, 0.88, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const sphereGeo = new THREE.SphereGeometry(0.85, 14, 12);
    for (let i = 0; i < RING_CAPACITY; i++) {
      const isSphere = i >= RING_CAPACITY - 6;
      const rMat = new THREE.MeshBasicMaterial({
        color: isSphere ? 0xff6d00 : 0xffd54f,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rm = new THREE.Mesh(isSphere ? sphereGeo : ringGeo, rMat);
      rm.visible = false;
      rm.frustumCulled = false;
      scene.add(rm);
      this.shockwaves.push({
        mesh: rm,
        mat: rMat,
        life: 0,
        maxLife: 0.4,
        maxScale: 4,
        isSphere,
      });
    }

    // Bullet Hole Decals
    const dGeo = new THREE.CircleGeometry(0.08, 10);
    const dMat = new THREE.MeshBasicMaterial({
      color: 0x161412,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    for (let i = 0; i < DECAL_CAPACITY; i++) {
      const dm = new THREE.Mesh(dGeo, dMat);
      dm.visible = false;
      dm.frustumCulled = false;
      scene.add(dm);
      this.decals.push({ mesh: dm, life: 0 });
    }
  }

  emit(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count = 12,
    spread = 7,
    gravity = 15,
    duration = 0.72,
    scale = 1
  ): void {
    this.tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % POOL_CAPACITY;
      this.px[idx] = x;
      this.py[idx] = y;
      this.pz[idx] = z;
      this.vx[idx] = (Math.random() - 0.5) * spread;
      this.vy[idx] = Math.random() * spread * 0.9;
      this.vz[idx] = (Math.random() - 0.5) * spread;
      this.life[idx] = duration;
      this.maxLife[idx] = duration;
      this.grav[idx] = gravity;
      this.sizeScale[idx] = scale;
      this.mesh.setColorAt(idx, this.tmpColor);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emitSpark(
    x: number,
    y: number,
    z: number,
    vxBase: number,
    vyBase: number,
    vzBase: number,
    colorHex = 0xffab00,
    count = 10,
    spread = 6,
    gravity = 16,
    duration = 0.36,
    scale = 1
  ): void {
    this.tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % SPARK_CAPACITY;
      this.spx[idx] = x;
      this.spy[idx] = y;
      this.spz[idx] = z;
      this.svx[idx] = vxBase + (Math.random() - 0.5) * spread;
      this.svy[idx] = vyBase + Math.random() * spread * 0.85;
      this.svz[idx] = vzBase + (Math.random() - 0.5) * spread;
      this.slife[idx] = duration;
      this.smaxLife[idx] = duration;
      this.sgrav[idx] = gravity;
      this.sscale[idx] = scale;
      this.sparkMesh.setColorAt(idx, this.tmpColor);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  spawnShockwave(
    x: number,
    y: number,
    z: number,
    colorHex = 0xffd54f,
    maxScale = 4.2,
    duration = 0.42
  ): void {
    const ringsCount = RING_CAPACITY - 6;
    const idx = this.shockCursor % ringsCount;
    this.shockCursor++;
    const slot = this.shockwaves[idx];
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(0.35);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.92;
    slot.life = duration;
    slot.maxLife = duration;
    slot.maxScale = maxScale;
    slot.mesh.visible = true;
  }

  spawnFireball(
    x: number,
    y: number,
    z: number,
    colorHex = 0xff6d00,
    maxScale = 3.2,
    duration = 0.48
  ): void {
    const startIdx = RING_CAPACITY - 6;
    let slot = this.shockwaves[startIdx];
    for (let i = startIdx; i < RING_CAPACITY; i++) {
      if (this.shockwaves[i].life <= 0) {
        slot = this.shockwaves[i];
        break;
      }
    }
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(0.5);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.95;
    slot.life = duration;
    slot.maxLife = duration;
    slot.maxScale = maxScale;
    slot.mesh.visible = true;
  }

  spawnMuzzleFlash(x: number, y: number, z: number, colorHex = 0xffe082, size = 0.72): void {
    this.spawnFireball(x, y, z, colorHex, size, 0.085);
    this.emitSpark(x, y, z, 0, 0.5, 0, colorHex, 5, 4.5, 4, 0.14, 0.75);
  }

  spawnImpactBurst(
    x: number,
    y: number,
    z: number,
    nx = 0,
    ny = 1,
    nz = 0,
    colorHex = 0xffab40,
    isCrit = false
  ): void {
    this.emitSpark(x, y, z, nx * 5.2, ny * 5.2 + 1.2, nz * 5.2, colorHex, isCrit ? 14 : 8, 5.5, 16, 0.28, isCrit ? 1.25 : 0.9);
    if (isCrit) {
      this.spawnFireball(x, y, z, colorHex, 1.35, 0.18);
    }
  }

  spawnDecal(
    x: number,
    y: number,
    z: number,
    nx = 0,
    ny = 1,
    nz = 0,
    scale = 1
  ): void {
    const d = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % DECAL_CAPACITY;
    d.mesh.position.set(x + nx * 0.025, y + ny * 0.025, z + nz * 0.025);
    this._nrmTarget.set(x + nx * 2, y + ny * 2, z + nz * 2);
    d.mesh.lookAt(this._nrmTarget);
    d.mesh.scale.setScalar(scale * (0.85 + Math.random() * 0.35));
    d.life = 9.0;
    d.mesh.visible = true;
  }

  update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < POOL_CAPACITY; i++) {
      if (this.life[i] <= 0) continue;
      anyActive = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -100, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        this.vy[i] -= this.grav[i] * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        const t = Math.max(0, this.life[i] / this.maxLife[i]);
        this.dummy.position.set(this.px[i], this.py[i], this.pz[i]);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(t * this.sizeScale[i]);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    if (anyActive) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }

    let anySpark = false;
    for (let i = 0; i < SPARK_CAPACITY; i++) {
      if (this.slife[i] <= 0) continue;
      anySpark = true;
      this.slife[i] -= dt;
      if (this.slife[i] <= 0) {
        this.slife[i] = 0;
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -100, 0);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        this.svy[i] -= this.sgrav[i] * dt;
        this.spx[i] += this.svx[i] * dt;
        this.spy[i] += this.svy[i] * dt;
        this.spz[i] += this.svz[i] * dt;
        const t = Math.max(0, this.slife[i] / this.smaxLife[i]);
        this.dummy.position.set(this.spx[i], this.spy[i], this.spz[i]);
        this.dummy.rotation.set(this.svy[i] * 0.08, Math.atan2(this.svx[i], this.svz[i]), 0);
        this.dummy.scale.set(t * this.sscale[i], t * this.sscale[i], Math.max(0.45, t * 1.4) * this.sscale[i]);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    if (anySpark) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) {
          s.life = 0;
          s.mesh.visible = false;
        } else {
          const p = 1 - s.life / s.maxLife;
          s.mesh.scale.setScalar(0.35 + p * s.maxScale);
          s.mat.opacity = (1 - p) * (s.isSphere ? 0.88 : 0.9);
        }
      }
    }

    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      if (d.life > 0) {
        d.life -= dt;
        if (d.life <= 0) {
          d.life = 0;
          d.mesh.visible = false;
        }
      }
    }
  }
}

interface TracerSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

export class TracerPool {
  private slots: TracerSlot[] = [];
  private cursor = 0;
  private _mid = new THREE.Vector3();

  constructor(scene: THREE.Scene, count = 26) {
    const geo = new THREE.CylinderGeometry(0.022, 0.036, 1, 6);
    geo.rotateX(Math.PI / 2);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe082,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.slots.push({ mesh, mat, life: 0, maxLife: 0.09 });
    }
  }

  spawn(a: THREE.Vector3, b: THREE.Vector3, colorHex: number, duration = 0.09): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    const dist = a.distanceTo(b);
    if (dist < 0.05) return;
    this._mid.lerpVectors(a, b, 0.5);
    slot.mesh.position.copy(this._mid);
    slot.mesh.lookAt(b);
    slot.mesh.scale.set(1, 1, dist);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.95;
    slot.life = duration;
    slot.maxLife = duration;
    slot.mesh.visible = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) {
          s.life = 0;
          s.mesh.visible = false;
        } else {
          s.mat.opacity = Math.max(0, s.life / s.maxLife) * 0.95;
        }
      }
    }
  }
}

