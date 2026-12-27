import * as THREE from 'three';

export interface ThermalZone {
  center: THREE.Vector3;
  radius: number;
  strength: number;
  ringMesh: THREE.Mesh;
}

interface WindStreak {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  speedOffset: number;
}

/**
 * Dynamic 3D wind vector field with thermal updraft columns,
 * crosswinds, altitude shear, and periodic gusts.
 */
export class WindFieldSystem {
  public windBaseSpeed = 8.8;
  public gustStrength = 5.5;
  public readonly thermals: ThermalZone[] = [];

  private readonly scene: THREE.Scene;
  private readonly streaks: WindStreak[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.initThermals();
    this.initWindStreaks();
  }

  private initThermals(): void {
    const coords: [number, number, number][] = [
      [0, 10, 0],
      [14, 12, -8],
      [-14, 12, 6],
    ];
    for (const [x, y, z] of coords) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.09, 8, 24),
        new THREE.MeshBasicMaterial({
          color: 0xbef0ff,
          transparent: true,
          opacity: 0.32,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y, z);
      ring.visible = false;
      this.scene.add(ring);
      this.thermals.push({
        center: new THREE.Vector3(x, y, z),
        radius: 6.5,
        strength: 4.8,
        ringMesh: ring,
      });
    }
  }

  private initWindStreaks(): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
    });
    for (let i = 0; i < 28; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.5), mat);
      const pos = new THREE.Vector3(
        (Math.random() - 0.5) * 56,
        9 + Math.random() * 26,
        (Math.random() - 0.5) * 56
      );
      mesh.position.copy(pos);
      mesh.visible = false;
      this.scene.add(mesh);
      this.streaks.push({ mesh, pos, speedOffset: 0.8 + Math.random() * 0.5 });
    }
  }

  public setVisible(visible: boolean): void {
    for (const s of this.streaks) s.mesh.visible = visible;
    for (const t of this.thermals) t.ringMesh.visible = visible;
  }

  public sampleWindField(pos: THREE.Vector3, time: number): { vector: THREE.Vector3; isGusting: boolean } {
    const altitudeFactor = 1 + THREE.MathUtils.clamp((pos.y - 3) / 28, 0, 0.9);
    const gustWave = Math.max(0, Math.sin(time * 0.55) * Math.sin(time * 1.25));
    const isGusting = gustWave > 0.42;
    const speed = (this.windBaseSpeed + gustWave * this.gustStrength) * altitudeFactor;

    const crossX = Math.sin(pos.z * 0.08 + time * 0.45) * 2.4;
    const crossZ = Math.cos(pos.x * 0.08 + time * 0.4) * 2.2;

    let thermalLift = Math.max(0, Math.cos(pos.x * 0.09) * Math.cos(pos.z * 0.09)) * 2.2;
    for (const th of this.thermals) {
      const dx = pos.x - th.center.x;
      const dz = pos.z - th.center.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < th.radius * th.radius) {
        thermalLift += th.strength * (1 - Math.sqrt(dSq) / th.radius);
      }
    }

    return {
      vector: new THREE.Vector3(0.58 * speed + crossX, 0.12 * speed + thermalLift, -0.78 * speed + crossZ),
      isGusting,
    };
  }

  public update(dt: number, elapsed: number, visible: boolean): void {
    if (!visible) return;
    for (const s of this.streaks) {
      const w = this.sampleWindField(s.pos, elapsed).vector;
      s.pos.addScaledVector(w, dt * 0.45 * s.speedOffset);
      if (s.pos.x > 30) s.pos.x -= 60;
      if (s.pos.x < -30) s.pos.x += 60;
      if (s.pos.z > 30) s.pos.z -= 60;
      if (s.pos.z < -30) s.pos.z += 60;
      s.mesh.position.copy(s.pos);
      s.mesh.lookAt(s.pos.clone().add(w));
    }

    for (let i = 0; i < this.thermals.length; i++) {
      const th = this.thermals[i];
      th.ringMesh.position.y = th.center.y + ((elapsed * 3.2 + i * 2) % 10);
      th.ringMesh.scale.setScalar(1 + Math.sin(elapsed * 2.5 + i) * 0.12);
    }
  }
}
