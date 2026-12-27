/**
 * Centralized stylized low-poly art palette & PBR material property definitions
 * for the Makar Sankranti village across Dawn, Noon, Dusk, and Night.
 */
export const SANKRANTI_PALETTE = {
  terracottaRoofs: ['#B84A2F', '#C45130', '#A63F2A'] as const,
  limeWalls: ['#F4E3C1', '#F6D8B8', '#FAEBD2'] as const,
  earthGround: '#9B7952',
  plazaSand: '#C8AA7E',
  courtyardSlate: '#3F352F',
  teakWood: '#5D371E',

  marigoldGold: '#F4B41A',
  marigoldSaffron: '#FF9F1C',
  marigoldDeep: '#FF7B1A',
  sugarcaneStalk: '#73A942',
  sugarcaneLeaf: '#4D8A2D',
  mangoCanopy: '#3B7A36',

  powderWhite: '#F8F4E8',
  powderTurmeric: '#F4B41A',
  powderKumkum: '#D93829',
  powderGreen: '#3AA655',
  powderIndigo: '#2B59C3',

  nightSkyTop: '#070B1F',
  nightSkyHorizon: '#1B2147',
  nightFog: '#121633',
  lanternPaper: '#FFB347',
  lanternEmissive: '#FF6A1A',
  diyaFlame: '#FFD25A',
  dustMote: '#FFE5A3',
} as const;

export const MATERIAL_PRESETS = {
  terracottaRoof: { roughness: 0.86, metalness: 0.02, flatShading: true },
  limeWall: { roughness: 0.92, metalness: 0.0, flatShading: true },
  courtyardPad: { roughness: 0.94, metalness: 0.0 },
  foliage: { roughness: 0.74, metalness: 0.0, flatShading: true },
  marigoldPetal: { roughness: 0.52, metalness: 0.0, emissive: 0xd96b00, emissiveIntensity: 0.22 },
  emissiveLantern: { roughness: 0.45, metalness: 0.0, emissive: 0xff6a1a, emissiveIntensity: 1.65 },
  emissiveDiya: { roughness: 0.35, metalness: 0.0, emissive: 0xff9f1c, emissiveIntensity: 2.0 },
} as const;
