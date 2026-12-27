import * as THREE from 'three';
import { dynamicSoundscape } from '../Audio/DynamicSoundscape';

interface RegretToken {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
}

interface FireworkStar {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface GoldSkyRing {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  collected: boolean;
}

interface AshGust {
  group: THREE.Group;
  basePos: THREE.Vector3;
  position: THREE.Vector3;
  phase: number;
}

export class NightFinaleSystem {
  public tokensHeld = 0;
  public tokensBurned = 0;
  public readonly totalTokens = 4;
  public glideActive = false;
  public ringsCleared = 0;
  public readonly ringGoal = 6;
  public cinematicActive = false;

  private readonly scene: THREE.Scene;
  private readonly tokens: RegretToken[] = [];
  private readonly fireworks: FireworkStar[] = [];
  private readonly goldRings: GoldSkyRing[] = [];
  private readonly ashGusts: AshGust[] = [];
  private readonly gliderGroup: THREE.Group;
  private readonly keys = new Set<string>();

  private gliderPos = new THREE.Vector3(0, 22, 16);
  private gliderYaw = 0;
  private gliderPitch = 0;
  private gliderSpeed = 13.5;
  private ashCooldown = 0;
  private fireworkTimer = 0;
  private cinematicTimer = 0;

  private readonly nightHud = document.getElementById('night-hud')!;
  private readonly ringsEl = document.getElementById('night-rings')!;
  private readonly altEl = document.getElementById('night-alt')!;
  private readonly statusEl = document.getElementById('night-status')!;

  private readonly onBurnTokens: (burnedNow: number) => void;
  private readonly onRingPass: () => void;
  private readonly onTrueEnding: () => void;
  private readonly onExitGlide: () => void;
  private readonly onLaunchLantern: () => void;
  private readonly onToast: (msg: string) => void;

  constructor(
    scene: THREE.Scene,
    callbacks: {
      onBurnTokens: (burnedNow: number) => void;
      onRingPass: () => void;
      onTrueEnding: () => void;
      onExitGlide: () => void;
      onLaunchLantern: () => void;
      onToast: (msg: string) => void;
    }
  ) {
    this.scene = scene;
    this.onBurnTokens = callbacks.onBurnTokens;
    this.onRingPass = callbacks.onRingPass;
    this.onTrueEnding = callbacks.onTrueEnding;
    this.onExitGlide = callbacks.onExitGlide;
    this.onLaunchLantern = callbacks.onLaunchLantern;
    this.onToast = callbacks.onToast;

    this.gliderGroup = this.buildLanternKiteGlider();
    this.buildRegretTokens();
    this.buildSkyCourse();
    this.bindInputs();
  }

  private buildLanternKiteGlider(): THREE.Group {
    const g = new THREE.Group();
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.08, 1.8),
      new THREE.MeshStandardMaterial({
        color: 0xffb347,
        emissive: 0xff6a1a,
        emissiveIntensity: 0.9,
        roughness: 0.45,
      })
    );
    g.add(wing);

    const lanternCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.25, 0.65, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffe39e,
        emissive: 0xffaa2b,
        emissiveIntensity: 1.4,
      })
    );
    lanternCore.position.set(0, -0.45, 0);
    g.add(lanternCore);

    g.add(new THREE.PointLight(0xff9f38, 2.5, 18));
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  private buildRegretTokens(): void {
    const coords: [number, number, number][] = [
      [8.0, 0.65, 6.5],
      [-8.0, 0.65, 6.5],
      [11.0, 0.65, -7.5],
      [-11.0, 0.65, -7.5],
    ];
    coords.forEach(([x, y, z], idx) => {
      const g = new THREE.Group();
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.85, 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x7b4c28,
          emissive: 0x4f230e,
          emissiveIntensity: 0.45,
          roughness: 0.85,
        })
      );
      g.add(slab);

      const trim = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.04, 6, 14),
        new THREE.MeshBasicMaterial({ color: 0xff9f43 })
      );
      g.add(trim);

      g.position.set(x, y, z);
      g.visible = false;
      this.scene.add(g);
      this.tokens.push({ id: `regret-${idx}`, mesh: g, position: new THREE.Vector3(x, y, z), collected: false });
    });
  }

  private buildSkyCourse(): void {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = 21 + (i % 2) * 4;
      const pos = new THREE.Vector3(Math.cos(ang) * r, 21 + Math.sin(ang * 2) * 5, Math.sin(ang) * r);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.8, 0.24, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          emissive: 0xf4b41a,
          emissiveIntensity: 0.95,
        })
      );
      ring.position.copy(pos);
      ring.lookAt(Math.cos(ang + 0.4) * r, pos.y, Math.sin(ang + 0.4) * r);
      ring.visible = false;
      this.scene.add(ring);
      this.goldRings.push({ mesh: ring, position: pos, collected: false });
    }

    for (let i = 0; i < 6; i++) {
      const ang = ((i + 0.5) / 6) * Math.PI * 2;
      const basePos = new THREE.Vector3(Math.cos(ang) * 22, 22 + (i % 2) * 4, Math.sin(ang) * 22);
      const g = new THREE.Group();
      for (let p = 0; p < 5; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.95 - p * 0.1, 8, 8),
          new THREE.MeshStandardMaterial({
            color: p % 2 === 0 ? 0x2c282b : 0x453430,
            emissive: 0x6b220d,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.85,
          })
        );
        puff.position.set(Math.cos(p * 1.3) * 0.9, Math.sin(p * 1.1) * 0.5, Math.sin(p * 1.3) * 0.9);
        g.add(puff);
      }
      g.position.copy(basePos);
      g.visible = false;
      this.scene.add(g);
      this.ashGusts.push({ group: g, basePos, position: basePos.clone(), phase: i * 1.1 });
    }
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      if (this.glideActive) this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    document.getElementById('stop-night-glide-btn')!.addEventListener('click', () => this.stopGlide());
  }

  public setPhaseVisible(visible: boolean): void {
    for (const t of this.tokens) t.mesh.visible = visible && !t.collected;
    if (!visible) {
      for (const r of this.goldRings) r.mesh.visible = false;
      for (const a of this.ashGusts) a.group.visible = false;
      this.stopGlide();
      this.cinematicActive = false;
    }
  }

  public spawnFireworkExplosion(center?: THREE.Vector3): void {
    const origin =
      center ??
      new THREE.Vector3((Math.random() - 0.5) * 34, 24 + Math.random() * 14, (Math.random() - 0.5) * 34);
    const palette = [0xffd166, 0xff595e, 0x8ac926, 0x4cc9f0, 0xff9f1c];
    const col = palette[Math.floor(Math.random() * palette.length)];

    dynamicSoundscape.playFireworkBurst();
    for (let i = 0; i < 20; i++) {
      const star = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 6, 6),
        new THREE.MeshBasicMaterial({ color: col })
      );
      star.position.copy(origin);
      this.scene.add(star);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 5.5 + Math.random() * 5.0;
      this.fireworks.push({
        mesh: star,
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 1.5,
          Math.sin(phi) * Math.sin(theta) * speed
        ),
        life: 1.4,
        maxLife: 1.4,
      });
    }
  }

  public burnHeldTokens(): boolean {
    if (this.tokensHeld <= 0) return false;
    const count = this.tokensHeld;
    this.tokensHeld = 0;
    this.tokensBurned += count;

    for (let i = 0; i < count + 1; i++) {
      setTimeout(() => {
        this.spawnFireworkExplosion();
        this.onLaunchLantern();
      }, i * 320);
    }
    this.onBurnTokens(count);
    return true;
  }

  public startLanternGlide(): void {
    this.glideActive = true;
    this.gliderPos.set(0, 22, 21);
    this.gliderYaw = Math.PI * 0.5;
    this.gliderPitch = 0;
    this.gliderGroup.visible = true;
    this.nightHud.classList.remove('hidden');

    for (const r of this.goldRings) r.mesh.visible = !r.collected;
    for (const a of this.ashGusts) a.group.visible = true;
    this.updateHUD();
  }

  public stopGlide(): void {
    if (!this.glideActive) return;
    this.glideActive = false;
    this.keys.clear();
    this.gliderGroup.visible = false;
    this.nightHud.classList.add('hidden');
    for (const r of this.goldRings) r.mesh.visible = false;
    for (const a of this.ashGusts) a.group.visible = false;
    this.onExitGlide();
  }

  public triggerTrueEndingCinematic(): void {
    this.stopGlide();
    this.cinematicActive = true;
    this.cinematicTimer = 0;
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        this.spawnFireworkExplosion();
        this.onLaunchLantern();
      }, i * 450);
    }
    this.onTrueEnding();
  }

  public update(
    dt: number,
    elapsed: number,
    nightActive: boolean,
    playerPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera
  ): void {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const f = this.fireworks[i];
      f.life -= dt;
      f.vel.y -= 5.2 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.scale.setScalar(Math.max(0.01, f.life / f.maxLife));
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
        this.fireworks.splice(i, 1);
      }
    }

    if (!nightActive) return;

    if (this.tokensBurned > 0 || this.glideActive || this.cinematicActive) {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = this.cinematicActive ? 0.9 : 2.6;
        this.spawnFireworkExplosion();
      }
    }

    if (!this.glideActive && !this.cinematicActive) {
      for (const t of this.tokens) {
        if (t.collected) continue;
        t.mesh.position.y = t.position.y + Math.sin(elapsed * 2.5 + t.position.x) * 0.14;
        t.mesh.rotation.y += dt * 1.8;

        const d = Math.hypot(playerPos.x - t.position.x, playerPos.z - t.position.z);
        if (d < 1.5 && Math.abs(playerPos.y + 0.6 - t.position.y) < 1.6) {
          t.collected = true;
          t.mesh.visible = false;
          this.tokensHeld++;
          dynamicSoundscape.playGoldRing();
          this.onToast(`Picked up Wooden Regret Token (${this.tokensHeld} held). Burn it in the Bhogi Bonfire!`);
        }
      }
    }

    if (this.glideActive) {
      for (const a of this.ashGusts) {
        a.position.x = a.basePos.x + Math.sin(elapsed * 0.9 + a.phase) * 3.5;
        a.position.y = a.basePos.y + Math.cos(elapsed * 1.2 + a.phase) * 1.6;
        a.group.position.copy(a.position);
        a.group.rotation.y += dt * 2.2;
      }

      const yawInput =
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
      const pitchInput =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

      this.gliderYaw += yawInput * dt * 1.55;
      this.gliderPitch = THREE.MathUtils.lerp(this.gliderPitch, pitchInput * 0.48, dt * 5);

      const boost = this.keys.has('Space') ? 3.5 : 0;
      const forward = new THREE.Vector3(
        Math.sin(this.gliderYaw) * Math.cos(this.gliderPitch),
        Math.sin(this.gliderPitch),
        Math.cos(this.gliderYaw) * Math.cos(this.gliderPitch)
      );
      this.gliderPos.addScaledVector(forward, (this.gliderSpeed + boost) * dt);
      this.gliderPos.y = THREE.MathUtils.clamp(this.gliderPos.y, 12, 42);

      if (Math.hypot(this.gliderPos.x, this.gliderPos.z) > 42) {
        const toCenter = Math.atan2(-this.gliderPos.x, -this.gliderPos.z);
        this.gliderYaw = THREE.MathUtils.lerp(this.gliderYaw, toCenter, dt * 1.5);
      }

      this.gliderGroup.position.copy(this.gliderPos);
      this.gliderGroup.rotation.set(this.gliderPitch, this.gliderYaw, yawInput * 0.35);

      for (const r of this.goldRings) {
        if (r.collected) continue;
        r.mesh.rotation.z += dt * 1.3;
        if (this.gliderPos.distanceTo(r.position) < 3.4) {
          r.collected = true;
          r.mesh.visible = false;
          this.ringsCleared++;
          dynamicSoundscape.playGoldRing();
          this.onRingPass();
          if (this.ringsCleared >= this.ringGoal) {
            this.triggerTrueEndingCinematic();
            return;
          }
        }
      }

      this.ashCooldown = Math.max(0, this.ashCooldown - dt);
      if (this.ashCooldown <= 0) {
        for (const a of this.ashGusts) {
          if (this.gliderPos.distanceTo(a.position) < 2.6) {
            this.ashCooldown = 1.4;
            this.gliderPos.y = Math.max(12, this.gliderPos.y - 2.6);
            this.gliderYaw += 0.55;
            dynamicSoundscape.playBullTelegraph();
            this.statusEl.textContent = 'Ash Gust hit! Steer clear of dark ember clouds!';
            break;
          }
        }
      }

      const camBack = new THREE.Vector3(-Math.sin(this.gliderYaw) * 8.5, 3.2, -Math.cos(this.gliderYaw) * 8.5);
      camera.position.lerp(this.gliderPos.clone().add(camBack), Math.min(1, dt * 6));
      camera.lookAt(this.gliderPos.x, this.gliderPos.y, this.gliderPos.z);
      this.updateHUD();
    } else if (this.cinematicActive) {
      this.cinematicTimer += dt;
      const ang = this.cinematicTimer * 0.25;
      const desired = new THREE.Vector3(Math.cos(ang) * 28, 17 + Math.sin(ang * 2) * 3, Math.sin(ang) * 28);
      camera.position.lerp(desired, Math.min(1, dt * 2.5));
      camera.lookAt(0, 6, 0);
    }
  }

  private updateHUD(): void {
    this.ringsEl.textContent = `${this.ringsCleared} / ${this.ringGoal}`;
    this.altEl.textContent = `${Math.round(this.gliderPos.y)} m`;
    if (this.ashCooldown <= 0) {
      this.statusEl.textContent = 'Pass through Golden Rings while avoiding Ash Gusts!';
    }
  }
}
