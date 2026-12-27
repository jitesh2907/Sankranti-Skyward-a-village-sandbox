import * as THREE from 'three';
import type { PhaseIndex } from '../Core/types';

export interface ScheduledNPC {
  id: string;
  name: string;
  group: THREE.Group;
  position: THREE.Vector3;
  targetPos: THREE.Vector3;
  schedules: Record<PhaseIndex, THREE.Vector3>;
  greetings: Record<PhaseIndex, string>;
}

/**
 * Moves village NPCs across scheduled locations subscribed to TimeOfDayManager:
 * Dawn (Houses/Courtyards) → Noon (Rooftops) → Dusk (Village Square) → Night (Bhogi Bonfire).
 */
export class NPC_Scheduler {
  public readonly npcs: ScheduledNPC[] = [];
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildVillagers();
  }

  private createVillagerMesh(shirtHex: number, wrapHex: number): THREE.Group {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc58c5d, roughness: 0.78 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: wrapHex, roughness: 0.85 });

    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.68, 8), wrapMat);
    legs.position.y = 0.34;
    legs.castShadow = true;
    g.add(legs);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.65, 8), shirtMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), skinMat);
    head.position.y = 1.48;
    head.castShadow = true;
    g.add(head);

    return g;
  }

  private buildVillagers(): void {
    const specs: {
      id: string;
      name: string;
      shirt: number;
      wrap: number;
      schedules: Record<PhaseIndex, THREE.Vector3>;
      greetings: Record<PhaseIndex, string>;
    }[] = [
      {
        id: 'npc-lakshmi',
        name: 'Lakshmi Akka',
        shirt: 0xd93829,
        wrap: 0xf4b41a,
        schedules: {
          0: new THREE.Vector3(10.8, 0, 3.0),
          1: new THREE.Vector3(14.5, 3.58, 1.8),
          2: new THREE.Vector3(6.2, 0, -4.4),
          3: new THREE.Vector3(2.8, 0, 2.5),
        },
        greetings: {
          0: 'Lakshmi: "Draw symmetrical Muggu on the courtyard with colored powders for Blessings!"',
          1: 'Lakshmi: "Look how high the patangs fly from Kaveri Illam rooftop!"',
          2: 'Lakshmi: "Watch the Pongal pot closely—catch it the moment it crests East!"',
          3: 'Lakshmi: "Let old worries turn to warm light in the Bhogi bonfire."',
        },
      },
      {
        id: 'npc-raju',
        name: 'Raju',
        shirt: 0x2b59c3,
        wrap: 0xfaf3e3,
        schedules: {
          0: new THREE.Vector3(-10.5, 0, -3.2),
          1: new THREE.Vector3(-14.5, 3.58, -1.6),
          2: new THREE.Vector3(-4.5, 0, 5.2),
          3: new THREE.Vector3(-2.6, 0, 2.4),
        },
        greetings: {
          0: 'Raju: "You can find bright turmeric and kumkum powders up on the West terraces!"',
          1: 'Raju: "Use Dheel (Shift/Right Click) to wrap lines before pulling Kheech!"',
          2: 'Raju: "Time your Spacebar jump to vault right over Vellai for his golden ribbon!"',
          3: 'Raju: "Grab the lantern-kite by the rack and fly through the golden night rings!"',
        },
      },
      {
        id: 'npc-meera',
        name: 'Meera',
        shirt: 0x3aa655,
        wrap: 0xffd166,
        schedules: {
          0: new THREE.Vector3(-2.8, 0, -13.2),
          1: new THREE.Vector3(0, 3.58, -16.8),
          2: new THREE.Vector3(2.8, 0, 5.8),
          3: new THREE.Vector3(2.6, 0, -2.6),
        },
        greetings: {
          0: 'Meera: "Try 6-Way or 8-Way radial symmetry in the Muggu studio!"',
          1: 'Meera: "Grapple across rooftops with G to chase cut kites quickly!"',
          2: 'Meera: "When the bull paws the ground and lights the lane, prepare to leap!"',
          3: 'Meera: "Look at the fireworks reflecting across the village roofs!"',
        },
      },
      {
        id: 'npc-sundar',
        name: 'Elder Sundar',
        shirt: 0xfaf3e3,
        wrap: 0xc45130,
        schedules: {
          0: new THREE.Vector3(3.0, 0, 9.8),
          1: new THREE.Vector3(0, 3.58, 13.5),
          2: new THREE.Vector3(1.8, 0, -6.2),
          3: new THREE.Vector3(-2.8, 0, -2.5),
        },
        greetings: {
          0: 'Elder Sundar: "Welcome to Makar Sankranti! Fill the Spirit Meter to welcome Noon."',
          1: 'Elder Sundar: "Your Muggu Blessing Buffs strengthen your kite twine in high gusts!"',
          2: 'Elder Sundar: "Pongalo Pongal! May the harvest overflow bring prosperity!"',
          3: 'Elder Sundar: "Every regret burned tonight rises as a sky lantern of hope."',
        },
      },
    ];

    for (const s of specs) {
      const mesh = this.createVillagerMesh(s.shirt, s.wrap);
      const start = s.schedules[0].clone();
      mesh.position.copy(start);
      this.scene.add(mesh);

      this.npcs.push({
        id: s.id,
        name: s.name,
        group: mesh,
        position: start.clone(),
        targetPos: start.clone(),
        schedules: s.schedules,
        greetings: s.greetings,
      });
    }
  }

  public onPhaseChanged(phase: PhaseIndex): void {
    for (const npc of this.npcs) {
      npc.targetPos.copy(npc.schedules[phase]);
    }
  }

  public update(dt: number, elapsed: number): void {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const delta = npc.targetPos.clone().sub(npc.position);
      const dist = delta.length();
      if (dist > 0.15) {
        const step = Math.min(dist, dt * 4.5);
        delta.normalize();
        npc.position.addScaledVector(delta, step);
        npc.group.rotation.y = Math.atan2(delta.x, delta.z);
        npc.group.position.copy(npc.position);
        npc.group.position.y += Math.abs(Math.sin(elapsed * 9 + i)) * 0.08;
      } else {
        npc.group.position.copy(npc.position);
        npc.group.lookAt(0, npc.position.y, 0);
      }
    }
  }
}
