import type * as THREE from 'three';

export type PowderColor = 'white' | 'yellow' | 'red' | 'green' | 'blue';

export type CollectibleKind =
  | 'powder_white'
  | 'powder_yellow'
  | 'powder_red'
  | 'powder_green'
  | 'powder_blue'
  | 'sugarcane'
  | 'marigold';

export type PhaseIndex = 0 | 1 | 2 | 3;

export interface PhaseConfig {
  index: PhaseIndex;
  name: string;
  title: string;
  subtitle: string;
  spiritGoal: number;
}

export const PHASES: PhaseConfig[] = [
  {
    index: 0,
    name: 'Dawn',
    title: 'Phase 1: Dawn — The Rangoli & Harvest',
    subtitle: 'Platform through fields for powders, sugarcane & marigolds; draw symmetrical Muggu in courtyards',
    spiritGoal: 100,
  },
  {
    index: 1,
    name: 'Noon',
    title: 'Phase 2: Noon — The Rooftop Arena',
    subtitle: 'Vault & grapple across terraced rooftops, ride wind-streams, and slice rival kites!',
    spiritGoal: 100,
  },
  {
    index: 2,
    name: 'Dusk',
    title: 'Phase 3: Dusk — The Pongal Hearth & Bull Run',
    subtitle: 'Boil the ceremonial Pongal pot East and vault festival bulls for golden ribbons',
    spiritGoal: 100,
  },
  {
    index: 3,
    name: 'Night',
    title: 'Phase 4: Night — Bhogi Bonfire & Sky Lantern Finale',
    subtitle: 'Burn wooden regret tokens in the bonfire, trigger fireworks, and glide on a lantern-kite!',
    spiritGoal: 100,
  },
];

export const POWDER_HEX: Record<PowderColor, string> = {
  white: '#f8f4e8',
  yellow: '#f4b41a',
  red: '#d93829',
  green: '#3aa655',
  blue: '#2b59c3',
};

export interface InventoryState {
  powders: Record<PowderColor, number>;
  sugarcane: number;
  marigold: number;
}

export interface BlessingBuffs {
  moveSpeedMultiplier: number;
  jumpMultiplier: number;
  kiteStringStrength: number;
  bestSymmetry: number;
  blessedCourtyards: number;
}

export interface MugguEvaluation {
  symmetryScore: number;
  colorCount: number;
  coverageScore: number;
  rankLabel: string;
  speedBonusPct: number;
  jumpBonusPct: number;
  stringBonusPct: number;
  spiritReward: number;
}

export interface PlatformBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  solidSide: boolean;
}

export interface GrappleAnchor {
  id: string;
  label: string;
  position: THREE.Vector3;
  mesh: THREE.Mesh;
}

export interface CourtyardPad {
  id: string;
  houseName: string;
  center: THREE.Vector3;
  size: number;
  mesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  diyaFlames: THREE.Mesh[];
  powderGroup: THREE.Group;
  completed: boolean;
  evaluation: MugguEvaluation | null;
}

export interface CollectibleItem {
  id: string;
  kind: CollectibleKind;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
  respawnTimer: number;
  baseY: number;
}

export interface RooftopLaunchPad {
  id: string;
  name: string;
  position: THREE.Vector3;
  ringMesh: THREE.Mesh;
}

export type KiteSkinId = 'surya_gold' | 'peacock_emerald' | 'agni_crimson' | 'nila_twilight';

export interface KiteSkin {
  id: KiteSkinId;
  name: string;
  primaryHex: number;
  accentHex: number;
  tailHex: number;
  loreNote: string;
}

export const KITE_SKINS: Record<KiteSkinId, KiteSkin> = {
  surya_gold: {
    id: 'surya_gold',
    name: 'Surya Dawn',
    primaryHex: 0xf4b41a,
    accentHex: 0xd93829,
    tailHex: 0x2b59c3,
    loreNote: 'Starter village patang crafted from bamboo splits and saffron tissue.',
  },
  peacock_emerald: {
    id: 'peacock_emerald',
    name: 'Mayura Emerald',
    primaryHex: 0x2da868,
    accentHex: 0xf4b41a,
    tailHex: 0x1e5aa8,
    loreNote: 'Lore: Elders say the first Sankranti wind carries the warmth of Uttarayana northward.',
  },
  agni_crimson: {
    id: 'agni_crimson',
    name: 'Agni Manja',
    primaryHex: 0xdf3a2c,
    accentHex: 0xffd166,
    tailHex: 0xf8f4e8,
    loreNote: 'Lore: Traditional kite-makers coat cotton twine in rice starch and fine glass dust for clean duels.',
  },
  nila_twilight: {
    id: 'nila_twilight',
    name: 'Nila Horizon',
    primaryHex: 0x3562d4,
    accentHex: 0xff9f1c,
    tailHex: 0xe63946,
    loreNote: 'Lore: In rooftop patang battles, Dheel (release) wraps the slack before a decisive Kheech (pull)!',
  },
};

export interface KitePhysicsConfig {
  gravity: number;
  airDrag: number;
  liftCoefficient: number;
  stringStrength: number;
  stringStiffness: number;
  stringDamping: number;
  maxTetherLength: number;
  windBaseSpeed: number;
  gustStrength: number;
  pullClimbForce: number;
  dheelDriftMultiplier: number;
}

export interface InteractableTarget {
  type:
    | 'courtyard'
    | 'kite_launch'
    | 'bonfire'
    | 'diya_cluster'
    | 'pongal_hearth'
    | 'lantern_glide'
    | 'npc';
  id: string;
  label: string;
  position: THREE.Vector3;
  radius: number;
  courtyard?: CourtyardPad;
}
