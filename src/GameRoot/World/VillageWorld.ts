import * as THREE from 'three';
import { MATERIAL_PRESETS, SANKRANTI_PALETTE } from '../Core/artPalette';
import {
  POWDER_HEX,
  type CollectibleItem,
  type CollectibleKind,
  type CourtyardPad,
  type GrappleAnchor,
  type PlatformBox,
  type RooftopLaunchPad,
} from '../Core/types';

interface AnimatedStalk {
  mesh: THREE.Object3D;
  phase: number;
}

interface AmbientMote {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  speed: number;
  phase: number;
  isPetal: boolean;
}

export class VillageWorld {
  public readonly platforms: PlatformBox[] = [];
  public readonly courtyards: CourtyardPad[] = [];
  public readonly rooftopPads: RooftopLaunchPad[] = [];
  public readonly grappleAnchors: GrappleAnchor[] = [];
  public readonly collectibles: CollectibleItem[] = [];
  public readonly pandalPosition = new THREE.Vector3(0, 0, -9.2);
  public readonly bonfirePosition = new THREE.Vector3(0, 0, 0);
  public readonly lanternRackPosition = new THREE.Vector3(7.5, 0, -6.5);
  public readonly diyaClusters: { id: string; position: THREE.Vector3; lit: boolean; flames: THREE.Mesh[] }[] = [];
  public readonly pandalPongalPot: THREE.Group;
  public readonly pandalKiteDisplay: THREE.Group;
  public readonly bonfireFlames: THREE.Mesh[] = [];
  public readonly bonfireLight: THREE.PointLight;
  public readonly pandalToranam: THREE.Group;

  private readonly scene: THREE.Scene;
  private readonly stalks: AnimatedStalk[] = [];
  private readonly ambientMotes: AmbientMote[] = [];
  private readonly pickupBursts: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.pandalPongalPot = new THREE.Group();
    this.pandalKiteDisplay = new THREE.Group();
    this.pandalToranam = new THREE.Group();
    this.bonfireLight = new THREE.PointLight(0xff8a30, 0, 24, 1.5);

    this.buildTerrain();
    this.buildCentralPlaza();
    this.buildCourtyardHouses();
    this.buildSugarcaneFields();
    this.buildMarigoldTerraces();
    this.buildRooftopLookout();
    this.buildPerimeterTreesAndHills();
    this.populateCollectibles();
    this.buildAmbientMotes();
  }

  private buildAmbientMotes(): void {
    const dustGeo = new THREE.OctahedronGeometry(0.06, 0);
    const petalGeo = new THREE.PlaneGeometry(0.16, 0.11);
    const dustMat = new THREE.MeshBasicMaterial({
      color: SANKRANTI_PALETTE.dustMote,
      transparent: true,
      opacity: 0.52,
    });
    const petalGoldMat = new THREE.MeshStandardMaterial({
      color: SANKRANTI_PALETTE.marigoldGold,
      ...MATERIAL_PRESETS.marigoldPetal,
      side: THREE.DoubleSide,
    });
    const petalAmberMat = new THREE.MeshStandardMaterial({
      color: SANKRANTI_PALETTE.marigoldDeep,
      ...MATERIAL_PRESETS.marigoldPetal,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < 64; i++) {
      const isPetal = i % 2 === 0;
      const mesh = new THREE.Mesh(
        isPetal ? petalGeo : dustGeo,
        isPetal ? (i % 4 === 0 ? petalAmberMat : petalGoldMat) : dustMat
      );
      const basePos = new THREE.Vector3(
        (Math.random() - 0.5) * 52,
        0.8 + Math.random() * 7.5,
        (Math.random() - 0.5) * 52
      );
      mesh.position.copy(basePos);
      this.scene.add(mesh);
      this.ambientMotes.push({
        mesh,
        basePos,
        speed: 0.45 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        isPetal,
      });
    }
  }

  private addBoxPlatform(
    id: string,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    color: number,
    solidSide = true
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0.04 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    this.platforms.push({
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      minY: cy - h / 2,
      maxY: cy + h / 2,
      solidSide,
    });
    return mesh;
  }

  private addGrapplePost(id: string, label: string, x: number, y: number, z: number): void {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x5d371e, roughness: 0.85 })
    );
    pole.position.set(x, y + 0.9, z);
    pole.castShadow = true;
    this.scene.add(pole);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.9,
      })
    );
    orb.position.set(x, y + 1.9, z);
    this.scene.add(orb);

    this.grappleAnchors.push({
      id,
      label,
      position: new THREE.Vector3(x, y + 1.9, z),
      mesh: orb,
    });
  }

  private buildTerrain(): void {
    const groundGeo = new THREE.CircleGeometry(95, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ color: 0x9b7952, roughness: 0.96 })
    );
    ground.receiveShadow = true;
    this.scene.add(ground);

    const plazaGeo = new THREE.CircleGeometry(15.5, 48);
    plazaGeo.rotateX(-Math.PI / 2);
    const plaza = new THREE.Mesh(
      plazaGeo,
      new THREE.MeshStandardMaterial({ color: 0xc8aa7e, roughness: 0.92 })
    );
    plaza.position.y = 0.015;
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const eastSoil = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 34),
      new THREE.MeshStandardMaterial({ color: 0x624d34, roughness: 0.95 })
    );
    eastSoil.rotation.x = -Math.PI / 2;
    eastSoil.position.set(27, 0.01, 3);
    eastSoil.receiveShadow = true;
    this.scene.add(eastSoil);

    const westMeadow = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 34),
      new THREE.MeshStandardMaterial({ color: 0x5c7d42, roughness: 0.94 })
    );
    westMeadow.rotation.x = -Math.PI / 2;
    westMeadow.position.set(-27, 0.01, -1);
    westMeadow.receiveShadow = true;
    this.scene.add(westMeadow);
  }

  private buildCentralPlaza(): void {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.24, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x6b6057, roughness: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    ring.receiveShadow = true;
    this.scene.add(ring);

    const logMat = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 8), logMat);
      log.position.set(Math.cos(a) * 0.45, 0.42, Math.sin(a) * 0.45);
      log.rotation.z = Math.cos(a) * 0.55;
      log.rotation.x = Math.sin(a) * 0.55;
      log.castShadow = true;
      this.scene.add(log);
    }

    const flameColors = [0xff6a1a, 0xffaa2b, 0xffdf5c];
    for (let i = 0; i < 5; i++) {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.32 - i * 0.03, 1.15 - i * 0.1, 8),
        new THREE.MeshBasicMaterial({ color: flameColors[i % flameColors.length], transparent: true, opacity: 0.85 })
      );
      flame.position.set(Math.cos(i * 1.4) * 0.25, 0.7, Math.sin(i * 1.4) * 0.25);
      flame.visible = false;
      this.bonfireFlames.push(flame);
      this.scene.add(flame);
    }
    this.bonfireLight.position.set(0, 1.8, 0);
    this.scene.add(this.bonfireLight);

    const pandalGroup = new THREE.Group();
    pandalGroup.position.copy(this.pandalPosition);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x7b4c28, roughness: 0.85 });
    for (const [px, pz] of [
      [-2.2, -1.6],
      [2.2, -1.6],
      [-2.2, 1.6],
      [2.2, 1.6],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 8), poleMat);
      pole.position.set(px, 1.6, pz);
      pole.castShadow = true;
      pandalGroup.add(pole);
    }

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(5.0, 0.2, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xd95f2b, roughness: 0.8 })
    );
    canopy.position.set(0, 3.2, 0);
    canopy.castShadow = true;
    pandalGroup.add(canopy);

    const table = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.75, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x8f5d34, roughness: 0.85 })
    );
    table.position.set(0, 0.375, 0);
    table.castShadow = true;
    table.receiveShadow = true;
    pandalGroup.add(table);

    for (let i = -4; i <= 4; i++) {
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf7a41d : 0xd93829, roughness: 0.6 })
      );
      bloom.position.set(i * 0.45, 2.9 - Math.cos(i * 0.3) * 0.15, 1.75);
      this.pandalToranam.add(bloom);
    }
    pandalGroup.add(this.pandalToranam);
    this.scene.add(pandalGroup);

    const rack = new THREE.Group();
    rack.position.copy(this.lanternRackPosition);
    const rPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), poleMat);
    rPole.position.y = 1.3;
    rack.add(rPole);
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), poleMat);
    rBar.position.y = 2.5;
    rack.add(rBar);
    for (const lx of [-0.6, 0, 0.6]) {
      const lantern = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.18, 0.46, 10),
        new THREE.MeshStandardMaterial({ color: 0xffb347, ...MATERIAL_PRESETS.emissiveLantern })
      );
      lantern.position.set(lx, 2.1, 0);
      rack.add(lantern);
    }
    this.scene.add(rack);

    const diyaCoords = [
      { id: 'diya-east', pos: new THREE.Vector3(6.2, 0, 5.8) },
      { id: 'diya-west', pos: new THREE.Vector3(-6.2, 0, 5.8) },
      { id: 'diya-south', pos: new THREE.Vector3(-6.5, 0, -5.5) },
    ];
    for (const dc of diyaCoords) {
      const flames: THREE.Mesh[] = [];
      for (let i = -1; i <= 1; i++) {
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.11, 0.1, 10),
          new THREE.MeshStandardMaterial({ color: 0xb65c36, roughness: 0.85 })
        );
        bowl.position.set(dc.pos.x + i * 0.55, 0.06, dc.pos.z);
        this.scene.add(bowl);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, 0.24, 8),
          new THREE.MeshBasicMaterial({ color: 0xffcf54 })
        );
        flame.position.set(dc.pos.x + i * 0.55, 0.22, dc.pos.z);
        flame.visible = false;
        flames.push(flame);
        this.scene.add(flame);
      }
      this.diyaClusters.push({ id: dc.id, position: dc.pos, lit: false, flames });
    }
  }

  private buildCourtyardHouses(): void {
    const specs = [
      {
        id: 'courtyard-east',
        houseName: 'Kaveri Illam (East Courtyard)',
        housePos: new THREE.Vector3(14.5, 0, 0),
        rotY: -Math.PI / 2,
        padCenter: new THREE.Vector3(9.4, 0.03, 0),
        wallColor: 0xf4e3c1,
        roofColor: 0xb84a2f,
      },
      {
        id: 'courtyard-west',
        houseName: 'Marigold House (West Courtyard)',
        housePos: new THREE.Vector3(-14.5, 0, 0),
        rotY: Math.PI / 2,
        padCenter: new THREE.Vector3(-9.4, 0.03, 0),
        wallColor: 0xf6d8b8,
        roofColor: 0xc25b38,
      },
      {
        id: 'courtyard-north',
        houseName: 'Surya Illam (North Courtyard)',
        housePos: new THREE.Vector3(0, 0, -18.5),
        rotY: 0,
        padCenter: new THREE.Vector3(0, 0.03, -13.4),
        wallColor: 0xfaebd2,
        roofColor: 0xa63f2a,
      },
      {
        id: 'courtyard-south',
        houseName: 'Nila Illam (South Courtyard)',
        housePos: new THREE.Vector3(0, 0, 14.8),
        rotY: Math.PI,
        padCenter: new THREE.Vector3(0, 0.03, 9.7),
        wallColor: 0xefe0ca,
        roofColor: 0xc45130,
      },
    ];

    for (const s of specs) {
      const house = new THREE.Group();
      house.position.copy(s.housePos);
      house.rotation.y = s.rotY;

      const walls = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 3.3, 4.8),
        new THREE.MeshStandardMaterial({ color: s.wallColor, ...MATERIAL_PRESETS.limeWall })
      );
      walls.position.y = 1.65;
      walls.castShadow = true;
      walls.receiveShadow = true;
      house.add(walls);

      const terrace = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.28, 5.2),
        new THREE.MeshStandardMaterial({ color: s.roofColor, ...MATERIAL_PRESETS.terracottaRoof })
      );
      terrace.position.y = 3.44;
      terrace.castShadow = true;
      terrace.receiveShadow = true;
      house.add(terrace);

      const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6d2b5, roughness: 0.88 });
      const rimBack = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 0.22), rimMat);
      rimBack.position.set(0, 3.74, -2.45);
      house.add(rimBack);

      const porch = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.35, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x9c6e46, roughness: 0.9 })
      );
      porch.position.set(0, 0.175, 2.8);
      porch.receiveShadow = true;
      house.add(porch);

      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d371e, roughness: 0.85 });
      for (const px of [-2.4, -0.9, 0.9, 2.4]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.7, 8), woodMat);
        pillar.position.set(px, 1.5, 3.25);
        pillar.castShadow = true;
        house.add(pillar);
      }
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.16), woodMat);
      door.position.set(0, 1.4, 2.42);
      house.add(door);

      this.scene.add(house);

      const isEW = Math.abs(Math.sin(s.rotY)) > 0.5;
      const hx = isEW ? 5.2 : 7.2;
      const hz = isEW ? 7.2 : 5.2;
      this.platforms.push({
        id: `${s.id}-walls`,
        minX: s.housePos.x - hx / 2,
        maxX: s.housePos.x + hx / 2,
        minZ: s.housePos.z - hz / 2,
        maxZ: s.housePos.z + hz / 2,
        minY: 0,
        maxY: 3.58,
        solidSide: true,
      });

      const launchRing = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.42, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffd166,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      );
      launchRing.rotation.x = -Math.PI / 2;
      launchRing.position.set(s.housePos.x, 3.61, s.housePos.z);
      launchRing.visible = false;
      this.scene.add(launchRing);
      const shortName = `${s.houseName.split('(')[0].trim()} Rooftop`;
      this.rooftopPads.push({
        id: `${s.id}-roof`,
        name: shortName,
        position: new THREE.Vector3(s.housePos.x, 3.58, s.housePos.z),
        ringMesh: launchRing,
      });

      // Add Grapple Anchor Post at edge of each rooftop
      this.addGrapplePost(
        `grapple-${s.id}`,
        shortName,
        s.housePos.x + (s.housePos.x > 0 ? -1.8 : s.housePos.x < 0 ? 1.8 : 2.2),
        3.58,
        s.housePos.z + (s.housePos.z > 0 ? -1.8 : s.housePos.z < 0 ? 1.8 : 0)
      );

      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#3f352f';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(248, 244, 232, 0.18)';
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, 476, 476);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;

      const padSize = 4.4;
      const padGeo = new THREE.PlaneGeometry(padSize, padSize);
      padGeo.rotateX(-Math.PI / 2);
      const padMesh = new THREE.Mesh(
        padGeo,
        new THREE.MeshStandardMaterial({ map: texture, ...MATERIAL_PRESETS.courtyardPad })
      );
      padMesh.position.copy(s.padCenter);
      padMesh.receiveShadow = true;
      this.scene.add(padMesh);

      const ringGeo = new THREE.RingGeometry(2.55, 2.75, 4);
      ringGeo.rotateX(-Math.PI / 2);
      ringGeo.rotateY(Math.PI / 4);
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf4b41a,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      ringMesh.position.set(s.padCenter.x, 0.04, s.padCenter.z);
      this.scene.add(ringMesh);

      const diyaFlames: THREE.Mesh[] = [];
      const cornerOff = padSize / 2 + 0.15;
      for (const [dx, dz] of [
        [-cornerOff, -cornerOff],
        [cornerOff, -cornerOff],
        [-cornerOff, cornerOff],
        [cornerOff, cornerOff],
      ]) {
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.09, 0.09, 8),
          new THREE.MeshStandardMaterial({ color: 0xb65c36, roughness: 0.85 })
        );
        bowl.position.set(s.padCenter.x + dx, 0.05, s.padCenter.z + dz);
        this.scene.add(bowl);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.07, 0.22, 8),
          new THREE.MeshBasicMaterial({ color: 0xffd25a })
        );
        flame.position.set(s.padCenter.x + dx, 0.2, s.padCenter.z + dz);
        flame.visible = false;
        diyaFlames.push(flame);
        this.scene.add(flame);
      }

      const powderGroup = new THREE.Group();
      powderGroup.position.set(s.padCenter.x, 0.045, s.padCenter.z);
      this.scene.add(powderGroup);

      this.courtyards.push({
        id: s.id,
        houseName: s.houseName,
        center: s.padCenter.clone(),
        size: padSize,
        mesh: padMesh,
        ringMesh,
        canvas,
        texture,
        diyaFlames,
        powderGroup,
        completed: false,
        evaluation: null,
      });
    }
  }

  private buildSugarcaneFields(): void {
    this.addBoxPlatform('sc-step-1', 20.5, 0.45, -3.5, 3.4, 0.9, 3.4, 0x8b6742);
    this.addBoxPlatform('sc-step-2', 23.8, 0.95, -1.0, 3.0, 1.9, 3.0, 0xd8a84e);
    this.addBoxPlatform('sc-step-3', 27.2, 1.45, 1.8, 3.2, 2.9, 3.2, 0xc7953c);
    this.addBoxPlatform('sc-cart', 24.5, 0.65, 8.2, 3.8, 1.3, 2.6, 0x7d4c2a);
    this.addBoxPlatform('sc-ridge', 31.0, 0.7, 9.5, 4.4, 1.4, 4.4, 0x785b3b);

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.9 });
    for (const wz of [6.8, 9.6]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 14), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(24.5, 0.75, wz);
      this.scene.add(wheel);
    }

    const caneMat = new THREE.MeshStandardMaterial({ color: 0x73a942, ...MATERIAL_PRESETS.foliage });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d8a2d, ...MATERIAL_PRESETS.foliage });
    for (let gx = 19; gx <= 35; gx += 2.6) {
      for (let gz = -11; gz <= 15; gz += 2.8) {
        if (Math.abs(gx - 24) < 2.2 && Math.abs(gz - 0) < 2.5) continue;
        if (Math.abs(gx - 24.5) < 2.5 && Math.abs(gz - 8.2) < 2) continue;

        const cluster = new THREE.Group();
        cluster.position.set(gx + Math.sin(gz) * 0.4, 0, gz + Math.cos(gx) * 0.4);
        for (let s = 0; s < 3; s++) {
          const stalk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.07, 0.09, 3.4 + (s % 2) * 0.6, 7),
            caneMat
          );
          stalk.position.set((s - 1) * 0.18, 1.7, (s % 2) * 0.14);
          stalk.castShadow = true;
          cluster.add(stalk);

          const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 6), leafMat);
          tuft.position.set((s - 1) * 0.18, 3.5, (s % 2) * 0.14);
          cluster.add(tuft);
        }
        this.scene.add(cluster);
        this.stalks.push({ mesh: cluster, phase: gx * 0.3 + gz * 0.5 });
      }
    }
  }

  private buildMarigoldTerraces(): void {
    this.addBoxPlatform('mg-terrace-1', -20.5, 0.45, 3.5, 3.6, 0.9, 4.2, 0x9c8b75);
    this.addBoxPlatform('mg-terrace-2', -24.5, 0.95, 0.5, 3.8, 1.9, 4.2, 0x8f7e68);
    this.addBoxPlatform('mg-terrace-3', -28.5, 1.45, -2.5, 3.8, 2.9, 4.2, 0x84735e);
    this.addBoxPlatform('mg-pergola', -25.0, 2.0, -9.0, 4.4, 0.4, 4.4, 0x8b5630);
    this.addBoxPlatform('mg-step-north', -21.2, 1.0, -8.5, 2.8, 2.0, 2.8, 0xd8a84e);

    const pMat = new THREE.MeshStandardMaterial({ color: 0x6c4223, roughness: 0.88 });
    for (const [px, pz] of [
      [-26.9, -10.9],
      [-23.1, -10.9],
      [-26.9, -7.1],
      [-23.1, -7.1],
    ]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.0, 8), pMat);
      col.position.set(px, 1.0, pz);
      col.castShadow = true;
      this.scene.add(col);
    }

    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b6e28, ...MATERIAL_PRESETS.foliage });
    const petalColors = [0xf7a41d, 0xff7b1a, 0xffcf40];
    for (let i = 0; i < 24; i++) {
      const bx = -19 - (i % 4) * 4.5 + Math.sin(i) * 0.7;
      const bz = -13 + Math.floor(i / 4) * 5.0;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), bushMat);
      bush.scale.set(1.2, 0.65, 1.2);
      bush.position.set(bx, 0.25, bz);
      this.scene.add(bush);

      for (let f = 0; f < 3; f++) {
        const bloom = new THREE.Mesh(
          new THREE.SphereGeometry(0.15, 8, 8),
          new THREE.MeshStandardMaterial({
            color: petalColors[(i + f) % petalColors.length],
            ...MATERIAL_PRESETS.marigoldPetal,
          })
        );
        bloom.position.set(bx + (f - 1) * 0.25, 0.58, bz + (f % 2) * 0.2);
        this.scene.add(bloom);
      }
    }
  }

  private buildRooftopLookout(): void {
    this.addBoxPlatform('north-bale-1', 4.8, 0.55, -17.5, 2.4, 1.1, 2.4, 0xd8a84e);
    this.addBoxPlatform('north-bale-2', 4.8, 1.15, -20.2, 2.4, 2.3, 2.4, 0xc7953c);
    this.addBoxPlatform('east-bale-1', 15.2, 0.6, 5.2, 2.4, 1.2, 2.4, 0xd8a84e);
    this.addBoxPlatform('east-bale-2', 17.5, 1.2, 4.8, 2.4, 2.4, 2.4, 0xc7953c);
    this.addBoxPlatform('west-bale-1', -15.2, 0.6, -5.2, 2.4, 1.2, 2.4, 0xd8a84e);
    this.addBoxPlatform('west-bale-2', -17.5, 1.2, -4.8, 2.4, 2.4, 2.4, 0xc7953c);
    this.addBoxPlatform('south-bale-1', -5.2, 0.6, 15.2, 2.4, 1.2, 2.4, 0xd8a84e);
    this.addBoxPlatform('south-bale-2', -5.2, 1.2, 17.6, 2.4, 2.4, 2.4, 0xc7953c);

    this.addBoxPlatform('roof-terrace-ne', 8.2, 3.4, -10.8, 4.6, 0.35, 4.6, 0xb86f3e);
    this.addBoxPlatform('roof-terrace-nw', -8.2, 3.4, -10.8, 4.6, 0.35, 4.6, 0xb86f3e);
    this.addBoxPlatform('roof-terrace-se', 8.2, 3.4, 9.2, 4.6, 0.35, 4.6, 0xb86f3e);
    this.addBoxPlatform('roof-terrace-sw', -8.2, 3.4, 9.2, 4.6, 0.35, 4.6, 0xb86f3e);

    this.addBoxPlatform('lookout-step', 0, 2.0, -23.8, 3.4, 4.0, 3.4, 0x9b866e);
    this.addBoxPlatform('lookout-top', 0, 2.55, -28.0, 4.8, 5.1, 4.8, 0x87725c);

    const lookoutRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.42, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    lookoutRing.rotation.x = -Math.PI / 2;
    lookoutRing.position.set(0, 5.13, -28.0);
    lookoutRing.visible = false;
    this.scene.add(lookoutRing);
    this.rooftopPads.push({
      id: 'lookout-roof',
      name: 'Lookout Tower Terrace',
      position: new THREE.Vector3(0, 5.1, -28.0),
      ringMesh: lookoutRing,
    });
    this.addGrapplePost('grapple-lookout', 'Lookout Tower', 0, 5.1, -26.4);
  }

  private buildPerimeterTreesAndHills(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a36, ...MATERIAL_PRESETS.foliage });
    const palmMat = new THREE.MeshStandardMaterial({ color: 0x4d8e3e, ...MATERIAL_PRESETS.foliage });

    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const dist = 42 + (i % 3) * 5;
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;

      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);

      if (i % 2 === 0) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.4, 8), trunkMat);
        trunk.position.y = 1.7;
        trunk.castShadow = true;
        tree.add(trunk);

        const crown = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), leafMat);
        crown.position.y = 4.2;
        crown.castShadow = true;
        tree.add(crown);
      } else {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 6.2, 8), trunkMat);
        trunk.position.y = 3.1;
        trunk.rotation.z = 0.08;
        trunk.castShadow = true;
        tree.add(trunk);

        for (let f = 0; f < 5; f++) {
          const fa = (f / 5) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.4, 5), palmMat);
          frond.position.set(Math.cos(fa) * 0.9 + 0.25, 6.0, Math.sin(fa) * 0.9);
          frond.rotation.z = -Math.PI / 2.6;
          frond.rotation.y = -fa;
          tree.add(frond);
        }
      }
      this.scene.add(tree);
    }

    const hillMat = new THREE.MeshStandardMaterial({ color: 0x6b7c59, ...MATERIAL_PRESETS.foliage });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(22 + (i % 3) * 6, 16, 12), hillMat);
      hill.scale.set(1.6, 0.55, 1.4);
      hill.position.set(Math.cos(a) * 82, -2, Math.sin(a) * 82);
      this.scene.add(hill);
    }
  }

  private createCollectibleMesh(kind: CollectibleKind): THREE.Group {
    const g = new THREE.Group();
    if (kind.startsWith('powder_')) {
      const colorKey = kind.replace('powder_', '') as keyof typeof POWDER_HEX;
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.22, 0.24, 12),
        new THREE.MeshStandardMaterial({ color: 0xb65c36, roughness: 0.85 })
      );
      g.add(bowl);

      const mound = new THREE.Mesh(
        new THREE.ConeGeometry(0.31, 0.28, 12),
        new THREE.MeshStandardMaterial({
          color: POWDER_HEX[colorKey],
          emissive: POWDER_HEX[colorKey],
          emissiveIntensity: 0.22,
          roughness: 0.65,
        })
      );
      mound.position.y = 0.2;
      g.add(mound);
    } else if (kind === 'sugarcane') {
      const caneMat = new THREE.MeshStandardMaterial({
        color: 0x86c949,
        emissive: 0x355e18,
        emissiveIntensity: 0.2,
        roughness: 0.6,
      });
      for (let i = -1; i <= 1; i++) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.25, 8), caneMat);
        stalk.position.set(i * 0.14, 0.2, 0);
        stalk.rotation.z = i * 0.14;
        g.add(stalk);
      }
      const ribbon = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.04, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xd93829 })
      );
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.y = 0.2;
      g.add(ribbon);
    } else {
      const basket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.22, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: 0xa47441, roughness: 0.9 })
      );
      g.add(basket);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const flower = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0xf7a41d : 0xff7b1a,
            ...MATERIAL_PRESETS.marigoldPetal,
          })
        );
        flower.position.set(Math.cos(a) * 0.13, 0.18, Math.sin(a) * 0.13);
        g.add(flower);
      }
    }
    return g;
  }

  private addCollectible(id: string, kind: CollectibleKind, x: number, y: number, z: number): void {
    const mesh = this.createCollectibleMesh(kind);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.collectibles.push({
      id,
      kind,
      position: new THREE.Vector3(x, y, z),
      mesh,
      collected: false,
      respawnTimer: 0,
      baseY: y,
    });
  }

  private populateCollectibles(): void {
    const sugarcaneSpots: [number, number, number][] = [
      [19.5, 0.65, -7.0],
      [20.5, 1.5, -3.5],
      [23.8, 2.5, -1.0],
      [27.2, 3.5, 1.8],
      [24.5, 1.9, 8.2],
      [31.0, 2.0, 9.5],
      [28.5, 0.65, -6.5],
      [22.0, 0.65, 12.5],
    ];
    sugarcaneSpots.forEach(([x, y, z], idx) => this.addCollectible(`sc-${idx}`, 'sugarcane', x, y, z));

    const marigoldSpots: [number, number, number][] = [
      [-18.5, 0.65, 6.5],
      [-20.5, 1.5, 3.5],
      [-24.5, 2.5, 0.5],
      [-28.5, 3.5, -2.5],
      [-25.0, 2.8, -9.0],
      [-22.0, 0.65, -11.5],
      [-29.5, 0.65, 8.5],
    ];
    marigoldSpots.forEach(([x, y, z], idx) => this.addCollectible(`mg-${idx}`, 'marigold', x, y, z));

    const powderSpots: [CollectibleKind, number, number, number][] = [
      ['powder_yellow', -20.5, 1.5, 4.9],
      ['powder_yellow', 21.8, 0.65, 3.2],
      ['powder_yellow', -15.5, 0.65, -10.0],
      ['powder_red', -24.5, 2.5, 1.8],
      ['powder_red', 24.5, 1.9, 7.0],
      ['powder_red', 4.8, 1.7, -17.5],
      ['powder_green', -28.5, 3.5, -1.2],
      ['powder_green', 27.2, 3.5, 3.0],
      ['powder_green', 4.8, 2.9, -20.2],
      ['powder_blue', -25.0, 2.8, -10.4],
      ['powder_blue', 0.0, 4.2, -18.5],
      ['powder_blue', 0.0, 5.7, -28.0],
      ['powder_white', 12.0, 0.65, 7.0],
      ['powder_white', -12.0, 0.65, -7.0],
      ['powder_white', 0.0, 4.6, -24.0],
    ];
    powderSpots.forEach(([kind, x, y, z], idx) => this.addCollectible(`pw-${idx}`, kind, x, y, z));
  }

  public spawnPickupBurst(pos: THREE.Vector3, colorHex: number): void {
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      p.position.copy(pos);
      this.scene.add(p);
      const a = (i / 8) * Math.PI * 2;
      this.pickupBursts.push({
        mesh: p,
        vel: new THREE.Vector3(Math.cos(a) * 2.2, 2.8 + Math.random() * 1.4, Math.sin(a) * 2.2),
        life: 0.55,
      });
    }
  }

  public update(
    dt: number,
    elapsed: number,
    nightGlow: number,
    bonfireActive: boolean,
    showRooftopPads = false
  ): void {
    for (const pad of this.rooftopPads) {
      pad.ringMesh.visible = showRooftopPads;
      if (showRooftopPads) {
        pad.ringMesh.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);
      }
    }

    for (const a of this.grappleAnchors) {
      a.mesh.rotation.y += dt * 1.6;
    }

    for (const s of this.stalks) {
      s.mesh.rotation.z = Math.sin(elapsed * 1.6 + s.phase) * 0.05;
    }

    for (const m of this.ambientMotes) {
      m.mesh.position.x = m.basePos.x + Math.sin(elapsed * m.speed + m.phase) * 1.8;
      m.mesh.position.y = m.basePos.y + Math.sin(elapsed * m.speed * 0.7 + m.phase) * 0.9;
      m.mesh.position.z = m.basePos.z + Math.cos(elapsed * m.speed * 0.8 + m.phase) * 1.8;
      if (m.isPetal) {
        m.mesh.rotation.x += dt * 1.4;
        m.mesh.rotation.y += dt * 1.1;
      }
    }

    for (const c of this.collectibles) {
      if (c.collected) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.collected = false;
          c.mesh.visible = true;
        }
      } else {
        c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.5 + c.position.x) * 0.14;
        c.mesh.rotation.y += dt * 1.4;
      }
    }

    for (const pad of this.courtyards) {
      const mat = pad.ringMesh.material as THREE.MeshBasicMaterial;
      if (pad.completed) {
        mat.color.setHex(0x6de395);
        mat.opacity = 0.4;
      } else {
        mat.color.setHex(0xf4b41a);
        mat.opacity = 0.4 + Math.sin(elapsed * 3.0) * 0.2;
      }
      const showDiyas = pad.completed || nightGlow > 0.55;
      for (let i = 0; i < pad.diyaFlames.length; i++) {
        const f = pad.diyaFlames[i];
        f.visible = showDiyas;
        if (showDiyas) f.scale.y = 0.85 + Math.sin(elapsed * 11 + i) * 0.22;
      }
    }

    for (let i = 0; i < this.bonfireFlames.length; i++) {
      const f = this.bonfireFlames[i];
      f.visible = bonfireActive;
      if (bonfireActive) {
        f.scale.y = 0.9 + Math.sin(elapsed * 10 + i * 1.7) * 0.28;
        f.rotation.y = elapsed * 2 + i;
      }
    }
    this.bonfireLight.intensity = bonfireActive
      ? 3.8 + Math.sin(elapsed * 12) * 0.7
      : nightGlow > 0.5
        ? 0.8
        : 0;

    for (let i = this.pickupBursts.length - 1; i >= 0; i--) {
      const b = this.pickupBursts[i];
      b.life -= dt;
      b.vel.y -= 8.0 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.scale.setScalar(Math.max(0.01, b.life / 0.55));
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.pickupBursts.splice(i, 1);
      }
    }
  }
}
