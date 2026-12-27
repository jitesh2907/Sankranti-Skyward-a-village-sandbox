import * as THREE from 'three';
import { dynamicSoundscape } from '../Audio/DynamicSoundscape';
import {
  KITE_SKINS,
  type BlessingBuffs,
  type KitePhysicsConfig,
  type KiteSkinId,
} from '../Core/types';
import type { WindFieldSystem } from '../World/WindFieldSystem';

export const DEFAULT_KITE_PHYSICS_CONFIG: KitePhysicsConfig = {
  gravity: 6.4,
  airDrag: 0.045,
  liftCoefficient: 1.48,
  stringStrength: 1.0,
  stringStiffness: 28.0,
  stringDamping: 4.2,
  maxTetherLength: 48.0,
  windBaseSpeed: 8.8,
  gustStrength: 5.5,
  pullClimbForce: 13.5,
  dheelDriftMultiplier: 1.75,
};

export type RivalAIState = 'patrol' | 'engage' | 'tug' | 'cut';

interface RivalKite {
  id: string;
  name: string;
  skinId: KiteSkinId;
  anchorPos: THREE.Vector3;
  kitePos: THREE.Vector3;
  kiteVel: THREE.Vector3;
  mesh: THREE.Group;
  telegraphHalo: THREE.Mesh;
  tetherLine: THREE.Line;
  aiState: RivalAIState;
  aiMode: 'kheech' | 'dheel';
  aiTimer: number;
  telegraphWindup: number;
  telegraphFired: boolean;
  orbitPhase: number;
  cutProgress: number;
  respawnTimer: number;
}

export interface DriftingCutKite {
  id: string;
  skinId: KiteSkinId;
  mesh: THREE.Group;
  position: THREE.Vector3;
  vel: THREE.Vector3;
  landed: boolean;
  beaconRing: THREE.Mesh;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

function closestSegmentPair(
  a0: THREE.Vector3,
  a1: THREE.Vector3,
  b0: THREE.Vector3,
  b1: THREE.Vector3
): { distance: number; midpoint: THREE.Vector3 } {
  const u = a1.clone().sub(a0);
  const v = b1.clone().sub(b0);
  const w = a0.clone().sub(b0);
  const a = u.dot(u);
  const b = u.dot(v);
  const c = v.dot(v);
  const d = u.dot(w);
  const e = v.dot(w);
  const D = a * c - b * b;

  let sc: number;
  let tc: number;
  const EPS = 1e-5;

  if (D < EPS) {
    sc = 0;
    tc = b > c ? d / b : e / c;
  } else {
    sc = (b * e - c * d) / D;
    tc = (a * e - b * d) / D;
  }

  sc = THREE.MathUtils.clamp(sc, 0, 1);
  tc = THREE.MathUtils.clamp(tc, 0, 1);

  const pA = a0.clone().addScaledVector(u, sc);
  const pB = b0.clone().addScaledVector(v, tc);
  return {
    distance: pA.distanceTo(pB),
    midpoint: pA.clone().add(pB).multiplyScalar(0.5),
  };
}

/**
 * 3D Kite tether physics, Tension Meter, Pull (Kheech) & Release (Dheel) combat,
 * and 4-state Rival AI controller integrated with WindFieldSystem.
 */
export class KiteTetherPhysics {
  public active = false;
  public readonly config: KitePhysicsConfig = { ...DEFAULT_KITE_PHYSICS_CONFIG };
  public currentSkinId: KiteSkinId = 'surya_gold';
  public unlockedSkins = new Set<KiteSkinId>(['surya_gold']);
  public cutCount = 0;
  public collectedCutKites = 0;
  public readonly driftingPickups: DriftingCutKite[] = [];

  private readonly scene: THREE.Scene;
  private readonly windField: WindFieldSystem;
  private readonly kiteGroup: THREE.Group;
  private readonly wingMesh: THREE.Mesh;
  private readonly accentMesh: THREE.Mesh;
  private readonly tailSegments: THREE.Mesh[] = [];
  private readonly spoolGroup: THREE.Group;
  private readonly stringLine: THREE.Line;
  private readonly rivals: RivalKite[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly keys = new Set<string>();

  private anchorPos = new THREE.Vector3();
  private kitePos = new THREE.Vector3(0, 14, 0);
  private kiteVel = new THREE.Vector3();
  private tetherLength = 16;
  private pitchInput = 0;
  private bankInput = 0;
  private isPulling = false;
  private isReleasing = false;
  private tension = 0.2;
  private cuttingPower = 0;
  private wrapCharge = 0;
  private sparkCooldown = 0;

  private readonly kiteHud = document.getElementById('kite-hud')!;
  private readonly altitudeEl = document.getElementById('kite-altitude')!;
  private readonly tensionFillEl = document.getElementById('kite-tension-fill')!;
  private readonly tensionPctEl = document.getElementById('kite-tension-pct')!;
  private readonly windSpeedEl = document.getElementById('kite-wind-speed')!;
  private readonly actionBadgeEl = document.getElementById('kite-action-badge')!;
  private readonly cutPowerEl = document.getElementById('kite-cut-power')!;
  private readonly rivalStatusEl = document.getElementById('kite-rival-status')!;
  private readonly stopBtn = document.getElementById('stop-kite-btn')!;

  private readonly onCutRival: (skinId: KiteSkinId, rivalName: string) => void;
  private readonly onSnap: () => void;
  private readonly onExit: () => void;

  constructor(
    scene: THREE.Scene,
    domCanvas: HTMLCanvasElement,
    windField: WindFieldSystem,
    callbacks: {
      onCutRival: (skinId: KiteSkinId, rivalName: string) => void;
      onSnap: () => void;
      onExit: () => void;
    }
  ) {
    this.scene = scene;
    this.windField = windField;
    this.onCutRival = callbacks.onCutRival;
    this.onSnap = callbacks.onSnap;
    this.onExit = callbacks.onExit;

    const skin = KITE_SKINS[this.currentSkinId];
    this.kiteGroup = new THREE.Group();
    this.wingMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.5, 0.05),
      new THREE.MeshStandardMaterial({
        color: skin.primaryHex,
        emissive: 0x3b2200,
        emissiveIntensity: 0.22,
        roughness: 0.42,
      })
    );
    this.wingMesh.rotation.z = Math.PI / 4;
    this.kiteGroup.add(this.wingMesh);

    this.accentMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.78, 0.07),
      new THREE.MeshStandardMaterial({ color: skin.accentHex, roughness: 0.48 })
    );
    this.accentMesh.rotation.z = Math.PI / 4;
    this.kiteGroup.add(this.accentMesh);

    const sparMat = new THREE.MeshStandardMaterial({ color: 0x6e4726 });
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.05, 6), sparMat);
    this.kiteGroup.add(spine);
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6), sparMat);
    bow.rotation.z = Math.PI / 2;
    bow.position.y = 0.22;
    this.kiteGroup.add(bow);

    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.34, 0.04),
        new THREE.MeshStandardMaterial({ color: skin.tailHex, roughness: 0.6 })
      );
      seg.position.set(0, -1.2 - i * 0.4, 0);
      this.tailSegments.push(seg);
      this.kiteGroup.add(seg);
    }
    this.kiteGroup.visible = false;
    this.scene.add(this.kiteGroup);

    this.spoolGroup = new THREE.Group();
    const spoolCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.6 })
    );
    spoolCore.rotation.z = Math.PI / 2;
    this.spoolGroup.add(spoolCore);
    const spoolHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8), sparMat);
    spoolHandle.rotation.z = Math.PI / 2;
    this.spoolGroup.add(spoolHandle);
    this.spoolGroup.visible = false;
    this.scene.add(this.spoolGroup);

    const pts = Array.from({ length: 18 }, () => new THREE.Vector3());
    const strGeo = new THREE.BufferGeometry().setFromPoints(pts);
    this.stringLine = new THREE.Line(
      strGeo,
      new THREE.LineBasicMaterial({ color: 0xfaf3e3, transparent: true, opacity: 0.9 })
    );
    this.stringLine.visible = false;
    this.scene.add(this.stringLine);

    this.initRivals();

    window.addEventListener('keydown', (e) => {
      if (this.active) this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    domCanvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 0) this.keys.add('MouseLeft');
      if (e.button === 2) this.keys.add('MouseRight');
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.keys.delete('MouseLeft');
      if (e.button === 2) this.keys.delete('MouseRight');
    });
    this.stopBtn.addEventListener('click', () => this.stop());
  }

  private createSimpleKiteMesh(skinId: KiteSkinId): THREE.Group {
    const skin = KITE_SKINS[skinId];
    const g = new THREE.Group();
    const w = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.35, 0.05),
      new THREE.MeshStandardMaterial({ color: skin.primaryHex, roughness: 0.45 })
    );
    w.rotation.z = Math.PI / 4;
    g.add(w);
    const a = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.7, 0.07),
      new THREE.MeshStandardMaterial({ color: skin.accentHex, roughness: 0.5 })
    );
    a.rotation.z = Math.PI / 4;
    g.add(a);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.3, 0.04),
        new THREE.MeshStandardMaterial({ color: skin.tailHex })
      );
      t.position.y = -1.05 - i * 0.36;
      g.add(t);
    }
    return g;
  }

  private initRivals(): void {
    const rivalConfigs: { id: string; name: string; skinId: KiteSkinId; anchor: [number, number, number]; phase: number }[] = [
      { id: 'rival-1', name: 'Raju (East Roof)', skinId: 'peacock_emerald', anchor: [16, 3.8, -8], phase: 0 },
      { id: 'rival-2', name: 'Meera (West Roof)', skinId: 'agni_crimson', anchor: [-16, 3.8, -6], phase: 2.1 },
      { id: 'rival-3', name: 'Kabir (South Roof)', skinId: 'nila_twilight', anchor: [5, 3.8, 16], phase: 4.2 },
    ];

    for (const rc of rivalConfigs) {
      const mesh = this.createSimpleKiteMesh(rc.skinId);
      mesh.visible = false;
      this.scene.add(mesh);

      const telegraphHalo = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.4, 20),
        new THREE.MeshBasicMaterial({
          color: 0xff3b30,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        })
      );
      telegraphHalo.visible = false;
      mesh.add(telegraphHalo);

      const pts = Array.from({ length: 10 }, () => new THREE.Vector3());
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.78 })
      );
      line.visible = false;
      this.scene.add(line);

      const anchorPos = new THREE.Vector3(...rc.anchor);
      this.rivals.push({
        id: rc.id,
        name: rc.name,
        skinId: rc.skinId,
        anchorPos,
        kitePos: anchorPos.clone().add(new THREE.Vector3(0, 14, -4)),
        kiteVel: new THREE.Vector3(),
        mesh,
        telegraphHalo,
        tetherLine: line,
        aiState: 'patrol',
        aiMode: 'dheel',
        aiTimer: 2 + rc.phase,
        telegraphWindup: 0,
        telegraphFired: false,
        orbitPhase: rc.phase,
        cutProgress: 0,
        respawnTimer: 0,
      });
    }
  }

  public setSkin(skinId: KiteSkinId): void {
    if (!this.unlockedSkins.has(skinId)) return;
    this.currentSkinId = skinId;
    const skin = KITE_SKINS[skinId];
    (this.wingMesh.material as THREE.MeshStandardMaterial).color.setHex(skin.primaryHex);
    (this.accentMesh.material as THREE.MeshStandardMaterial).color.setHex(skin.accentHex);
    for (const seg of this.tailSegments) {
      (seg.material as THREE.MeshStandardMaterial).color.setHex(skin.tailHex);
    }
  }

  public setArenaVisible(visible: boolean): void {
    this.windField.setVisible(visible);
    for (const r of this.rivals) {
      const show = visible && r.aiState !== 'cut';
      r.mesh.visible = show;
      r.tetherLine.visible = show;
    }
  }

  public start(playerPos: THREE.Vector3): void {
    this.active = true;
    this.anchorPos.copy(playerPos).add(new THREE.Vector3(0.32, 1.28, 0));
    this.kitePos.copy(playerPos).add(new THREE.Vector3(3.5, 11.5, -5.5));
    this.kiteVel.set(2.0, 2.5, -2.5);
    this.tetherLength = 15.0;
    this.tension = 0.25;
    this.cuttingPower = 0;
    this.wrapCharge = 0;

    this.kiteGroup.visible = true;
    this.spoolGroup.visible = true;
    this.spoolGroup.position.copy(this.anchorPos);
    this.stringLine.visible = true;
    this.kiteHud.classList.remove('hidden');
    this.setArenaVisible(true);
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
    this.keys.clear();
    this.kiteGroup.visible = false;
    this.spoolGroup.visible = false;
    this.stringLine.visible = false;
    this.kiteHud.classList.add('hidden');
    this.onExit();
  }

  private spawnSpark(pos: THREE.Vector3, colorHex: number): void {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    p.position.copy(pos);
    this.scene.add(p);
    this.sparks.push({
      mesh: p,
      vel: new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 4, (Math.random() - 0.5) * 6),
      life: 0.45,
    });
  }

  private spawnDriftingCutKite(skinId: KiteSkinId, startPos: THREE.Vector3): void {
    const mesh = this.createSimpleKiteMesh(skinId);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 18),
      new THREE.MeshBasicMaterial({ color: 0x82f0a5, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    this.scene.add(ring);

    this.driftingPickups.push({
      id: `cut-${Date.now()}-${Math.random()}`,
      skinId,
      mesh,
      position: startPos.clone(),
      vel: new THREE.Vector3((Math.random() - 0.5) * 2, -1.2, (Math.random() - 0.5) * 2),
      landed: false,
      beaconRing: ring,
    });
  }

  public updateBackground(
    dt: number,
    elapsed: number,
    platforms: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }[],
    showArena: boolean
  ): void {
    this.windField.windBaseSpeed = this.config.windBaseSpeed;
    this.windField.gustStrength = this.config.gustStrength;
    this.windField.update(dt, elapsed, showArena);

    const playerStringMid = this.anchorPos.clone().lerp(this.kitePos, 0.65);

    for (const r of this.rivals) {
      if (r.aiState === 'cut') {
        r.respawnTimer -= dt;
        if (r.respawnTimer <= 0) {
          r.aiState = 'patrol';
          r.aiMode = 'dheel';
          r.cutProgress = 0;
          r.telegraphWindup = 0;
          r.telegraphFired = false;
          r.kitePos.copy(r.anchorPos).add(new THREE.Vector3(0, 14, -4));
          r.mesh.visible = showArena;
          r.tetherLine.visible = showArena;
        }
        continue;
      }

      if (!showArena) continue;

      r.aiTimer -= dt;
      let desiredTarget: THREE.Vector3;

      if (r.aiState === 'patrol') {
        r.orbitPhase += dt * 0.42;
        desiredTarget = new THREE.Vector3(
          Math.sin(r.orbitPhase) * 14.5,
          15.5 + Math.sin(r.orbitPhase * 1.5) * 3.4,
          Math.cos(r.orbitPhase * 0.7) * 11 - 2
        );
        r.aiMode = 'dheel';
        r.telegraphHalo.visible = false;

        if (this.active && r.aiTimer <= 0 && r.kitePos.distanceTo(playerStringMid) < 26) {
          r.aiState = 'engage';
          r.aiTimer = 4.2;
        }
      } else if (r.aiState === 'engage') {
        desiredTarget = playerStringMid.clone().add(
          new THREE.Vector3(Math.sin(elapsed * 2 + r.orbitPhase) * 1.6, 0.8, Math.cos(elapsed * 2) * 1.6)
        );
        r.aiMode = 'dheel';
        r.telegraphHalo.visible = false;

        if (!this.active || r.aiTimer <= 0) {
          r.aiState = 'patrol';
          r.aiTimer = 3.0 + Math.random() * 2.5;
        }
      } else {
        desiredTarget = playerStringMid.clone().add(
          new THREE.Vector3(Math.sin(elapsed * 5 + r.orbitPhase) * 1.1, 1.5, Math.cos(elapsed * 5) * 1.1)
        );

        if (r.aiTimer <= 0) {
          if (r.aiMode === 'dheel') {
            r.telegraphWindup = 0.9;
            r.telegraphFired = false;
            r.aiMode = 'kheech';
            r.aiTimer = 2.6;
          } else {
            r.aiMode = 'dheel';
            r.aiTimer = 2.4;
            r.telegraphWindup = 0;
          }
        }

        if (r.telegraphWindup > 0) {
          r.telegraphWindup -= dt;
          if (!r.telegraphFired) {
            r.telegraphFired = true;
            dynamicSoundscape.playRivalTelegraph();
          }
          r.telegraphHalo.visible = true;
          r.telegraphHalo.scale.setScalar(1 + Math.sin(elapsed * 18) * 0.25);
        } else {
          r.telegraphHalo.visible = r.aiMode === 'kheech';
          r.telegraphHalo.scale.setScalar(1.0);
        }

        const segDist = closestSegmentPair(this.anchorPos, this.kitePos, r.anchorPos, r.kitePos).distance;
        if (!this.active || segDist > 5.5) {
          r.aiState = 'patrol';
          r.aiTimer = 2.5;
          r.telegraphHalo.visible = false;
        }
      }

      const steerGain = r.aiState === 'engage' ? 2.4 : r.aiState === 'tug' ? 2.8 : 1.4;
      r.kiteVel.lerp(desiredTarget.sub(r.kitePos).multiplyScalar(steerGain), dt * 2.5);
      r.kitePos.addScaledVector(r.kiteVel, dt);
      r.mesh.position.copy(r.kitePos);
      r.mesh.lookAt(r.anchorPos.x, r.anchorPos.y - 5, r.anchorPos.z);
      r.mesh.rotation.z += Math.sin(elapsed * 4 + r.orbitPhase) * 0.14;

      const rMat = r.tetherLine.material as THREE.LineBasicMaterial;
      if (r.telegraphWindup > 0) {
        rMat.color.setHex(Math.floor(elapsed * 16) % 2 === 0 ? 0xff2a2a : 0xffd166);
      } else {
        rMat.color.setHex(r.aiMode === 'kheech' ? 0xff4d4d : r.aiState === 'engage' ? 0xffb347 : 0x70c8ff);
      }

      const posAttr = r.tetherLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        const sag = r.aiMode === 'dheel' ? Math.sin(t * Math.PI) * 1.4 : 0.12;
        posAttr.setXYZ(
          i,
          THREE.MathUtils.lerp(r.anchorPos.x, r.kitePos.x, t),
          THREE.MathUtils.lerp(r.anchorPos.y, r.kitePos.y, t) - sag,
          THREE.MathUtils.lerp(r.anchorPos.z, r.kitePos.z, t)
        );
      }
      posAttr.needsUpdate = true;
    }

    for (const d of this.driftingPickups) {
      if (!d.landed) {
        const wind = this.windField.sampleWindField(d.position, elapsed).vector;
        d.vel.x = THREE.MathUtils.lerp(d.vel.x, wind.x * 0.16 + Math.sin(elapsed * 3) * 1.4, dt * 1.8);
        d.vel.z = THREE.MathUtils.lerp(d.vel.z, wind.z * 0.16 + Math.cos(elapsed * 2.7) * 1.4, dt * 1.8);
        d.vel.y = -2.2;
        d.position.addScaledVector(d.vel, dt);
        d.position.x = THREE.MathUtils.clamp(d.position.x, -18, 18);
        d.position.z = THREE.MathUtils.clamp(d.position.z, -21, 17);

        let floorY = 0.45;
        for (const p of platforms) {
          if (
            d.position.x >= p.minX &&
            d.position.x <= p.maxX &&
            d.position.z >= p.minZ &&
            d.position.z <= p.maxZ
          ) {
            floorY = Math.max(floorY, p.maxY + 0.45);
          }
        }
        if (d.position.y <= floorY) {
          d.position.y = floorY;
          d.landed = true;
          d.beaconRing.position.set(d.position.x, floorY - 0.4, d.position.z);
          d.beaconRing.visible = true;
        }
        d.mesh.position.copy(d.position);
        d.mesh.rotation.x = Math.PI / 3;
        d.mesh.rotation.y += dt * 2.2;
      } else {
        d.mesh.position.y = d.position.y + Math.sin(elapsed * 2.5) * 0.12;
        d.mesh.rotation.y += dt * 1.2;
        d.beaconRing.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.vel.y -= 9.5 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.scale.setScalar(Math.max(0.01, sp.life / 0.45));
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        sp.mesh.geometry.dispose();
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      }
    }
  }

  public update(dt: number, elapsed: number, buffs: BlessingBuffs, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;

    const targetPitch =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const targetBank =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    this.pitchInput = THREE.MathUtils.lerp(this.pitchInput, targetPitch, dt * 7);
    this.bankInput = THREE.MathUtils.lerp(this.bankInput, targetBank, dt * 7);

    this.isPulling = this.keys.has('Space') || this.keys.has('MouseLeft') || this.keys.has('KeyJ');
    this.isReleasing =
      !this.isPulling &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('MouseRight') || this.keys.has('KeyK'));

    if (this.isPulling) {
      this.tetherLength = Math.max(7.5, this.tetherLength - dt * 5.2);
      this.cuttingPower = Math.min(100, this.cuttingPower + dt * 55 + this.wrapCharge * 0.4);
      this.wrapCharge = Math.max(0, this.wrapCharge - dt * 25);
    } else if (this.isReleasing) {
      this.tetherLength = Math.min(this.config.maxTetherLength, this.tetherLength + dt * 13.5);
      this.cuttingPower = Math.max(0, this.cuttingPower - dt * 45);
    } else {
      this.cuttingPower = Math.max(0, this.cuttingPower - dt * 22);
    }

    const windSample = this.windField.sampleWindField(this.kitePos, elapsed);
    const wind = windSample.vector.clone();
    if (this.isReleasing) wind.multiplyScalar(this.config.dheelDriftMultiplier);

    const relAir = wind.sub(this.kiteVel);
    const airSpeed = relAir.length();

    const force = new THREE.Vector3(0, -this.config.gravity, 0);
    const pitchLiftFactor = 1.0 + this.pitchInput * 0.55;
    const liftMag = airSpeed * this.config.liftCoefficient * Math.max(0.35, pitchLiftFactor);
    const tetherDir = this.kitePos.clone().sub(this.anchorPos).normalize();
    const kiteRight = new THREE.Vector3().crossVectors(tetherDir, new THREE.Vector3(0, 1, 0)).normalize();

    force.y += liftMag;
    force.addScaledVector(relAir, 0.72);
    force.addScaledVector(kiteRight, this.bankInput * 18.5);
    force.y += this.pitchInput * 7.5;
    if (this.isPulling) force.y += this.config.pullClimbForce;

    const speedSq = this.kiteVel.lengthSq();
    if (speedSq > 0.001) {
      force.addScaledVector(this.kiteVel.clone().normalize(), -speedSq * this.config.airDrag);
    }

    const delta = this.kitePos.clone().sub(this.anchorPos);
    const dist = Math.max(0.1, delta.length());
    const dir = delta.clone().divideScalar(dist);
    let springLoad = 0;

    if (dist > this.tetherLength) {
      const stretch = dist - this.tetherLength;
      springLoad = stretch * this.config.stringStiffness;
      force.addScaledVector(dir, -springLoad);
      const radialSpeed = this.kiteVel.dot(dir);
      if (radialSpeed > 0) force.addScaledVector(dir, -radialSpeed * this.config.stringDamping);
    }

    this.kiteVel.addScaledVector(force, dt);
    this.kitePos.addScaledVector(this.kiteVel, dt);
    this.kitePos.y = Math.max(4.5, Math.min(46, this.kitePos.y));

    const postDist = this.kitePos.distanceTo(this.anchorPos);
    if (postDist > this.tetherLength + 2.5) {
      this.kitePos.copy(this.anchorPos).addScaledVector(
        this.kitePos.clone().sub(this.anchorPos).normalize(),
        this.tetherLength + 2.5
      );
    }

    const effectiveStrength = Math.max(0.35, this.config.stringStrength * buffs.kiteStringStrength);
    const aeroLoad = (airSpeed / 16) * 0.38;
    const pullLoad = this.isPulling ? 0.42 : this.isReleasing ? -0.18 : 0.05;
    const targetTension = Math.max(0.05, (aeroLoad + springLoad * 0.02 + pullLoad) / effectiveStrength);

    this.sparkCooldown = Math.max(0, this.sparkCooldown - dt);
    let clashStatusText = 'Orbiting Rival Kites — Cross lines to duel!';
    let clashTensionSpike = 0;

    for (const r of this.rivals) {
      if (r.aiState === 'cut') continue;
      const segHit = closestSegmentPair(this.anchorPos, this.kitePos, r.anchorPos, r.kitePos);
      const kiteHit = this.kitePos.distanceTo(r.kitePos);

      if (segHit.distance < 2.35 || kiteHit < 2.75) {
        if (r.aiState !== 'tug') {
          r.aiState = 'tug';
          r.aiMode = 'dheel';
          r.aiTimer = 1.1;
        }

        if (this.sparkCooldown <= 0) {
          this.sparkCooldown = 0.12;
          this.spawnSpark(segHit.midpoint, this.isPulling ? 0xffaa2b : 0x70c8ff);
          dynamicSoundscape.playLineSpark();
        }

        if (r.telegraphWindup > 0) {
          clashStatusText = `WARNING: ${r.name} winding up KHEECH slice! Tap DHEEL (Shift/Right Click) to slip!`;
        } else if (this.isReleasing) {
          this.wrapCharge = Math.min(100, this.wrapCharge + dt * 75);
          clashStatusText = `Wrapping ${r.name} [TUG] with Dheel! Now hold PULL (Kheech) to slice!`;
        } else if (this.isPulling) {
          const advantage = r.aiMode === 'dheel' ? 1.4 : 0.85;
          const cutRate = (0.58 + this.cuttingPower * 0.008) * advantage * effectiveStrength;
          r.cutProgress += dt * cutRate;
          clashTensionSpike = r.aiMode === 'kheech' ? 0.3 / effectiveStrength : 0.1 / effectiveStrength;
          clashStatusText = `TUG Clash vs ${r.name} (${r.aiMode.toUpperCase()}) — Cut ${Math.min(100, Math.round(r.cutProgress * 100))}%!`;

          if (r.cutProgress >= 1.0) {
            r.aiState = 'cut';
            r.respawnTimer = 18;
            r.telegraphHalo.visible = false;
            r.mesh.visible = false;
            r.tetherLine.visible = false;
            this.cutCount++;
            this.unlockedSkins.add(r.skinId);
            dynamicSoundscape.playKaiPoChe();
            this.spawnDriftingCutKite(r.skinId, r.kitePos.clone());
            this.onCutRival(r.skinId, r.name);
            break;
          }
        } else {
          clashStatusText = `TUG Engaged with ${r.name} [${r.aiMode.toUpperCase()}]! Pull (Kheech) or Release (Dheel)!`;
        }
      } else {
        r.cutProgress = Math.max(0, r.cutProgress - dt * 0.25);
      }
    }

    this.tension = THREE.MathUtils.lerp(this.tension, Math.min(1.08, targetTension + clashTensionSpike), dt * 4.5);
    if (this.tension >= 0.99) {
      this.stop();
      this.onSnap();
      return;
    }

    this.kiteGroup.position.copy(this.kitePos);
    this.kiteGroup.lookAt(this.anchorPos.x, this.anchorPos.y - 6, this.anchorPos.z);
    this.kiteGroup.rotation.z += -this.bankInput * 0.42 + Math.sin(elapsed * 3.5) * 0.07;
    this.kiteGroup.rotation.x += this.pitchInput * 0.25;

    for (let i = 0; i < this.tailSegments.length; i++) {
      this.tailSegments[i].position.x = Math.sin(elapsed * 9 + i * 0.85) * 0.14 * (i + 1) * 0.35;
    }

    this.spoolGroup.rotation.x += (this.isPulling ? -8 : this.isReleasing ? 11 : 0.4) * dt;

    const slack = Math.max(0, this.tetherLength - postDist);
    const sagAmount = slack * 0.35 + (1 - Math.min(1, this.tension)) * 1.15;
    const posAttr = this.stringLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      const px = THREE.MathUtils.lerp(this.anchorPos.x, this.kitePos.x, t);
      const py = THREE.MathUtils.lerp(this.anchorPos.y, this.kitePos.y, t) - Math.sin(t * Math.PI) * sagAmount;
      const pz = THREE.MathUtils.lerp(this.anchorPos.z, this.kitePos.z, t);
      posAttr.setXYZ(i, px, py, pz);
    }
    posAttr.needsUpdate = true;
    const strMat = this.stringLine.material as THREE.LineBasicMaterial;
    strMat.color.setHex(this.isPulling ? 0xffb347 : this.isReleasing ? 0x8ad8ff : 0xfaf3e3);

    const midFocus = this.anchorPos.clone().lerp(this.kitePos, 0.58);
    const camDesired = this.anchorPos
      .clone()
      .add(new THREE.Vector3(-this.bankInput * 2.5, 4.8, 9.5))
      .lerp(this.kitePos.clone().add(new THREE.Vector3(0, 2.5, 11)), 0.35);
    camera.position.lerp(camDesired, Math.min(1, dt * 4.5));
    camera.lookAt(midFocus);

    this.updateHUD(windSample.vector.length(), windSample.isGusting, clashStatusText);
  }

  private updateHUD(windSpeed: number, isGusting: boolean, clashStatus: string): void {
    this.altitudeEl.textContent = `${Math.round(this.kitePos.y)} m`;
    const pct = Math.min(100, Math.round(this.tension * 100));
    this.tensionFillEl.style.width = `${pct}%`;
    this.tensionPctEl.textContent = `${pct}%`;
    this.windSpeedEl.textContent = `${windSpeed.toFixed(1)} m/s${isGusting ? ' (GUST!)' : ''}`;
    this.cutPowerEl.textContent = `${Math.round(this.cuttingPower)}%`;
    this.rivalStatusEl.textContent = clashStatus;

    if (this.isPulling) {
      this.actionBadgeEl.textContent = 'KHEECH (Pulling)';
      this.actionBadgeEl.className = 'action-badge kheech';
    } else if (this.isReleasing) {
      this.actionBadgeEl.textContent = 'DHEEL (Releasing)';
      this.actionBadgeEl.className = 'action-badge dheel';
    } else {
      this.actionBadgeEl.textContent = 'GLIDING';
      this.actionBadgeEl.className = 'action-badge';
    }
  }
}
