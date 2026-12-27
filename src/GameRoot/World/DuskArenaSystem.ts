import * as THREE from 'three';
import { dynamicSoundscape } from '../Audio/DynamicSoundscape';

interface FestivalBull {
  id: string;
  name: string;
  group: THREE.Group;
  headGroup: THREE.Group;
  ribbonMesh: THREE.Mesh;
  chargeLaneMesh: THREE.Mesh;
  position: THREE.Vector3;
  facingYaw: number;
  orbitAngle: number;
  state: 'trotting' | 'telegraphing' | 'charging' | 'recovering';
  stateTimer: number;
  chargeDir: THREE.Vector3;
  hasRibbon: boolean;
  ribbonCooldown: number;
  hitCooldown: number;
}

export class DuskArenaSystem {
  public readonly hearthPosition = new THREE.Vector3(4.2, 0, -4.4);
  public pongalActive = false;
  public pongalCompleted = false;
  public ribbonsCollected = 0;

  private readonly scene: THREE.Scene;
  private readonly hearthGroup: THREE.Group;
  private readonly foamMesh: THREE.Mesh;
  private readonly hearthRing: THREE.Mesh;
  private readonly bulls: FestivalBull[] = [];

  private heat = 35;
  private boilProgress = 0;
  private crestAngle = 0;
  private isCresting = false;
  private crestAudioFired = false;

  private readonly pongalHud = document.getElementById('pongal-hud')!;
  private readonly heatFillEl = document.getElementById('pongal-heat-fill')!;
  private readonly boilFillEl = document.getElementById('pongal-boil-fill')!;
  private readonly dirBadgeEl = document.getElementById('pongal-dir-badge')!;
  private readonly statusEl = document.getElementById('pongal-status')!;

  private readonly onPongalSuccess: () => void;
  private readonly onPongalExit: () => void;
  private readonly onRibbonGrab: (bullName: string) => void;
  private readonly onBullBump: (pushVec: THREE.Vector3) => void;
  private readonly onToast: (msg: string) => void;

  constructor(
    scene: THREE.Scene,
    callbacks: {
      onPongalSuccess: () => void;
      onPongalExit: () => void;
      onRibbonGrab: (bullName: string) => void;
      onBullBump: (pushVec: THREE.Vector3) => void;
      onToast: (msg: string) => void;
    }
  ) {
    this.scene = scene;
    this.onPongalSuccess = callbacks.onPongalSuccess;
    this.onPongalExit = callbacks.onPongalExit;
    this.onRibbonGrab = callbacks.onRibbonGrab;
    this.onBullBump = callbacks.onBullBump;
    this.onToast = callbacks.onToast;

    this.hearthGroup = new THREE.Group();
    this.foamMesh = new THREE.Mesh();
    this.hearthRing = new THREE.Mesh();

    this.buildPongalHearth();
    this.buildFestivalBulls();
    this.bindPongalUI();
  }

  private buildPongalHearth(): void {
    this.hearthGroup.position.copy(this.hearthPosition);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.05, 0.48, 12),
      new THREE.MeshStandardMaterial({ color: 0x8a472b, roughness: 0.9 })
    );
    base.position.y = 0.24;
    base.castShadow = true;
    this.hearthGroup.add(base);

    const embers = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.14, 12),
      new THREE.MeshBasicMaterial({ color: 0xff5e1a })
    );
    embers.position.y = 0.46;
    this.hearthGroup.add(embers);

    const pot = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xc25b32, roughness: 0.72 })
    );
    pot.scale.set(1, 0.88, 1);
    pot.position.y = 0.92;
    pot.castShadow = true;
    this.hearthGroup.add(pot);

    const caneMat = new THREE.MeshStandardMaterial({ color: 0x73a942, roughness: 0.65 });
    for (const sx of [-0.9, 0.9]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8), caneMat);
      stalk.position.set(sx, 1.1, 0);
      stalk.rotation.z = sx > 0 ? 0.18 : -0.18;
      this.hearthGroup.add(stalk);
    }

    this.foamMesh.geometry = new THREE.SphereGeometry(0.38, 12, 10);
    this.foamMesh.material = new THREE.MeshStandardMaterial({
      color: 0xfff8ea,
      emissive: 0xffdf9e,
      emissiveIntensity: 0.25,
    });
    this.foamMesh.position.set(0, 1.38, 0);
    this.foamMesh.scale.set(0.7, 0.4, 0.7);
    this.hearthGroup.add(this.foamMesh);

    const eastMarker = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.5, 4),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    eastMarker.rotation.z = -Math.PI / 2;
    eastMarker.position.set(1.45, 0.18, 0);
    this.hearthGroup.add(eastMarker);

    this.hearthRing.geometry = new THREE.RingGeometry(1.45, 1.68, 24);
    this.hearthRing.material = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    this.hearthRing.rotation.x = -Math.PI / 2;
    this.hearthRing.position.y = 0.04;
    this.hearthGroup.add(this.hearthRing);

    this.scene.add(this.hearthGroup);
  }

  private buildFestivalBulls(): void {
    const bullSpecs = [
      { id: 'bull-1', name: 'Vellai (White Bull)', bodyColor: 0xf4eee1, hornColor: 0xd93829, angle: 0.4 },
      { id: 'bull-2', name: 'Mayil (Golden Bull)', bodyColor: 0xc9965b, hornColor: 0x2b59c3, angle: 3.5 },
    ];

    for (const bs of bullSpecs) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: bs.bodyColor, roughness: 0.78 });
      const hornMat = new THREE.MeshStandardMaterial({ color: bs.hornColor, roughness: 0.5 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 1.95), bodyMat);
      body.position.y = 0.95;
      body.castShadow = true;
      group.add(body);

      const hump = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bodyMat);
      hump.position.set(0, 1.48, 0.42);
      group.add(hump);

      const garland = new THREE.Mesh(
        new THREE.TorusGeometry(0.54, 0.09, 8, 14),
        new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.6 })
      );
      garland.position.set(0, 1.15, 0.78);
      group.add(garland);

      for (const [lx, lz] of [
        [-0.36, 0.68],
        [0.36, 0.68],
        [-0.36, -0.68],
        [0.36, -0.68],
      ]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.7, 8), bodyMat);
        leg.position.set(lx, 0.35, lz);
        group.add(leg);
      }

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.2, 1.05);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 0.72), bodyMat);
      snout.position.z = 0.22;
      headGroup.add(snout);

      for (const hx of [-0.3, 0.3]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.62, 8), hornMat);
        horn.position.set(hx, 0.34, 0.15);
        horn.rotation.z = hx > 0 ? -0.5 : 0.5;
        horn.rotation.x = 0.4;
        headGroup.add(horn);
      }
      group.add(headGroup);

      const ribbonMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.09, 8, 18),
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          emissive: 0xf4b41a,
          emissiveIntensity: 0.75,
        })
      );
      ribbonMesh.position.set(0, 2.05, 0.2);
      group.add(ribbonMesh);

      const laneMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 13),
        new THREE.MeshBasicMaterial({
          color: 0xff5e1a,
          transparent: true,
          opacity: 0.38,
          side: THREE.DoubleSide,
        })
      );
      laneMesh.rotation.x = -Math.PI / 2;
      laneMesh.visible = false;
      this.scene.add(laneMesh);

      group.visible = false;
      this.scene.add(group);

      const startPos = new THREE.Vector3(Math.cos(bs.angle) * 8.2, 0, Math.sin(bs.angle) * 8.2);
      group.position.copy(startPos);

      this.bulls.push({
        id: bs.id,
        name: bs.name,
        group,
        headGroup,
        ribbonMesh,
        chargeLaneMesh: laneMesh,
        position: startPos,
        facingYaw: bs.angle + Math.PI / 2,
        orbitAngle: bs.angle,
        state: 'trotting',
        stateTimer: 2.5,
        chargeDir: new THREE.Vector3(1, 0, 0),
        hasRibbon: true,
        ribbonCooldown: 0,
        hitCooldown: 0,
      });
    }
  }

  private bindPongalUI(): void {
    document.getElementById('pongal-stoke-btn')!.addEventListener('click', () => this.stokeFire());
    document.getElementById('pongal-cool-btn')!.addEventListener('click', () => this.coolStir());
    document.getElementById('pongal-catch-btn')!.addEventListener('click', () => this.catchOverflow());
    document.getElementById('pongal-exit-btn')!.addEventListener('click', () => this.closePongal());

    window.addEventListener('keydown', (e) => {
      if (!this.pongalActive) return;
      if (e.code === 'KeyF') this.stokeFire();
      else if (e.code === 'KeyC') this.coolStir();
      else if (e.code === 'Space') {
        e.preventDefault();
        this.catchOverflow();
      } else if (e.code === 'Escape') {
        this.closePongal();
      }
    });
  }

  public setPhaseVisible(visible: boolean): void {
    this.hearthRing.visible = visible;
    for (const b of this.bulls) {
      b.group.visible = visible;
      if (!visible) b.chargeLaneMesh.visible = false;
    }
  }

  public openPongal(): void {
    this.pongalActive = true;
    this.heat = 42;
    this.boilProgress = 0;
    this.isCresting = false;
    this.crestAudioFired = false;
    this.pongalHud.classList.remove('hidden');
  }

  public closePongal(): void {
    if (!this.pongalActive) return;
    this.pongalActive = false;
    this.pongalHud.classList.add('hidden');
    this.onPongalExit();
  }

  private stokeFire(): void {
    if (!this.pongalActive) return;
    this.heat = Math.min(100, this.heat + 18);
  }

  private coolStir(): void {
    if (!this.pongalActive) return;
    this.heat = Math.max(10, this.heat - 16);
  }

  private catchOverflow(): void {
    if (!this.pongalActive) return;
    if (!this.isCresting) {
      this.onToast('Wait for Boil Progress to reach 100% and crest toward the EAST!');
      return;
    }
    const normAngle = Math.atan2(Math.sin(this.crestAngle), Math.cos(this.crestAngle));
    if (Math.abs(normAngle) < 0.72) {
      this.pongalCompleted = true;
      this.foamMesh.position.set(0.35, 1.48, 0);
      this.foamMesh.scale.set(1.25, 0.7, 1.25);
      dynamicSoundscape.playKaiPoChe();
      this.closePongal();
      this.onPongalSuccess();
    } else {
      this.boilProgress = 72;
      this.isCresting = false;
      this.crestAudioFired = false;
      this.onToast('Not East yet! Wait until the milk crest leans toward EAST (+X)!');
    }
  }

  private getCompassDir(angle: number): string {
    const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (a < Math.PI / 4 || a > (7 * Math.PI) / 4) return 'EAST (Catch Now!)';
    if (a < (3 * Math.PI) / 4) return 'SOUTH';
    if (a < (5 * Math.PI) / 4) return 'WEST';
    return 'NORTH';
  }

  public update(
    dt: number,
    elapsed: number,
    duskActive: boolean,
    playerPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera
  ): void {
    if (this.pongalActive) {
      this.heat = Math.max(15, Math.min(100, this.heat - dt * 3.5));

      if (this.heat >= 95) {
        this.boilProgress = Math.max(0, this.boilProgress - 28);
        this.heat = 62;
        this.isCresting = false;
        this.onToast('Boiled over too early! Use Cool Stir (C) to keep heat in the Simmer Zone.');
      } else if (this.heat >= 52 && this.heat <= 88) {
        this.boilProgress = Math.min(100, this.boilProgress + dt * 22);
      } else {
        this.boilProgress = Math.max(0, this.boilProgress - dt * 5);
      }

      this.isCresting = this.boilProgress >= 100;
      if (this.isCresting) {
        this.crestAngle += dt * 1.45;
        const dirText = this.getCompassDir(this.crestAngle);
        const isEast = dirText.startsWith('EAST');
        if (isEast && !this.crestAudioFired) {
          this.crestAudioFired = true;
          dynamicSoundscape.playPongalCrest();
        } else if (!isEast) {
          this.crestAudioFired = false;
        }
        this.dirBadgeEl.textContent = dirText;
        this.dirBadgeEl.className = isEast ? 'action-badge kheech' : 'action-badge';
        this.statusEl.textContent = isEast
          ? 'Cresting EAST! Press SPACE or Catch East Overflow now!'
          : 'Pot cresting! Wait for the foam to tilt EAST...';
        this.foamMesh.position.set(Math.cos(this.crestAngle) * 0.28, 1.5, Math.sin(this.crestAngle) * 0.28);
        this.foamMesh.scale.set(1.1, 0.72, 1.1);
      } else {
        this.dirBadgeEl.textContent = 'SIMMERING';
        this.dirBadgeEl.className = 'action-badge';
        this.statusEl.textContent = 'Keep Heat inside 52%–88% until Boil reaches 100%!';
        const s = 0.65 + (this.boilProgress / 100) * 0.4;
        this.foamMesh.position.set(0, 1.38 + (this.boilProgress / 100) * 0.12, 0);
        this.foamMesh.scale.set(s, 0.45, s);
      }

      this.heatFillEl.style.width = `${Math.round(this.heat)}%`;
      this.boilFillEl.style.width = `${Math.round(this.boilProgress)}%`;

      const desiredCam = this.hearthPosition.clone().add(new THREE.Vector3(0, 3.1, 4.3));
      camera.position.lerp(desiredCam, Math.min(1, dt * 6));
      camera.lookAt(this.hearthPosition.x, 1.0, this.hearthPosition.z);
    }

    if (!duskActive) return;

    this.hearthRing.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);

    for (const b of this.bulls) {
      b.hitCooldown = Math.max(0, b.hitCooldown - dt);
      if (!b.hasRibbon) {
        b.ribbonCooldown -= dt;
        if (b.ribbonCooldown <= 0) b.hasRibbon = true;
      }
      b.ribbonMesh.visible = b.hasRibbon;
      if (b.hasRibbon) b.ribbonMesh.rotation.y += dt * 3.2;

      b.stateTimer -= dt;

      if (b.state === 'trotting') {
        b.orbitAngle += dt * 0.55;
        const target = new THREE.Vector3(Math.cos(b.orbitAngle) * 8.6, 0, Math.sin(b.orbitAngle) * 8.6);
        const delta = target.sub(b.position);
        b.position.addScaledVector(delta, Math.min(1, dt * 3.5));
        b.facingYaw = Math.atan2(delta.x, delta.z);
        b.headGroup.rotation.x = 0;
        b.chargeLaneMesh.visible = false;

        if (!this.pongalActive && b.stateTimer <= 0 && playerPos.length() < 16) {
          b.state = 'telegraphing';
          b.stateTimer = 1.4;
          const toPlayer = playerPos.clone().sub(b.position);
          toPlayer.y = 0;
          if (toPlayer.lengthSq() < 0.1) toPlayer.set(1, 0, 0);
          b.chargeDir.copy(toPlayer.normalize());
          b.facingYaw = Math.atan2(b.chargeDir.x, b.chargeDir.z);

          b.chargeLaneMesh.position.copy(b.position).addScaledVector(b.chargeDir, 6.5);
          b.chargeLaneMesh.position.y = 0.05;
          b.chargeLaneMesh.rotation.y = b.facingYaw;
          b.chargeLaneMesh.visible = true;
          dynamicSoundscape.playBullTelegraph();
        }
      } else if (b.state === 'telegraphing') {
        b.headGroup.rotation.x = 0.45 + Math.sin(elapsed * 16) * 0.12;
        const laneMat = b.chargeLaneMesh.material as THREE.MeshBasicMaterial;
        laneMat.opacity = 0.3 + Math.sin(elapsed * 18) * 0.18;

        if (b.stateTimer <= 0) {
          b.state = 'charging';
          b.stateTimer = 0.92;
        }
      } else if (b.state === 'charging') {
        b.position.addScaledVector(b.chargeDir, dt * 13.5);
        if (b.position.length() > 13.5) {
          b.position.setLength(13.5);
          b.stateTimer = 0;
        }
        b.headGroup.rotation.x = 0.35;
        if (b.stateTimer <= 0) {
          b.state = 'recovering';
          b.stateTimer = 1.5;
          b.chargeLaneMesh.visible = false;
        }
      } else {
        b.headGroup.rotation.x *= 0.85;
        if (b.stateTimer <= 0) {
          b.state = 'trotting';
          b.stateTimer = 2.6 + Math.random() * 1.4;
          b.orbitAngle = Math.atan2(b.position.z, b.position.x);
        }
      }

      b.group.position.copy(b.position);
      b.group.rotation.y = b.facingYaw;

      if (!this.pongalActive) {
        const horizDist = Math.hypot(playerPos.x - b.position.x, playerPos.z - b.position.z);
        if (horizDist < 2.25 && playerPos.y >= 0.95 && b.hasRibbon) {
          b.hasRibbon = false;
          b.ribbonCooldown = 7.5;
          this.ribbonsCollected++;
          dynamicSoundscape.playRibbonGrab();
          this.onRibbonGrab(b.name);
        } else if (b.state === 'charging' && horizDist < 1.3 && playerPos.y < 0.85 && b.hitCooldown <= 0) {
          b.hitCooldown = 1.2;
          const sidePush = new THREE.Vector3(-b.chargeDir.z, 0, b.chargeDir.x).multiplyScalar(7.5);
          this.onBullBump(sidePush);
        }
      }
    }
  }
}
