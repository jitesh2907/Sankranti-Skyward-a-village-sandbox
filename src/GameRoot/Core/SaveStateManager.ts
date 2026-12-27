import type { BlessingBuffs, KiteSkinId, MugguEvaluation, PhaseIndex } from './types';

export interface SavedGameState {
  phase: PhaseIndex;
  spirit: number;
  unlockedSkins: KiteSkinId[];
  equippedSkin: KiteSkinId;
  rangoliPatterns: Record<string, { dataUrl: string; evaluation: MugguEvaluation | null }>;
  npcTrust: Record<string, number>;
  buffs: BlessingBuffs;
}

const STORAGE_KEY = 'sankranti_skyward_save_v1';

/**
 * Persists unlocked kites, courtyard Rangoli/Muggu decal snapshots,
 * NPC trust scores, and phase progression in localStorage.
 */
export class SaveStateManager {
  public state: SavedGameState;

  constructor() {
    this.state = this.load();
  }

  private defaultState(): SavedGameState {
    return {
      phase: 0,
      spirit: 0,
      unlockedSkins: ['surya_gold'],
      equippedSkin: 'surya_gold',
      rangoliPatterns: {},
      npcTrust: {
        'npc-lakshmi': 10,
        'npc-raju': 5,
        'npc-meera': 5,
        'npc-sundar': 15,
      },
      buffs: {
        moveSpeedMultiplier: 1.0,
        jumpMultiplier: 1.0,
        kiteStringStrength: 1.0,
        bestSymmetry: 0,
        blessedCourtyards: 0,
      },
    };
  }

  public load(): SavedGameState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.defaultState();
      const parsed = JSON.parse(raw) as Partial<SavedGameState>;
      const def = this.defaultState();
      return {
        phase: parsed.phase ?? def.phase,
        spirit: parsed.spirit ?? def.spirit,
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
          ? parsed.unlockedSkins
          : def.unlockedSkins,
        equippedSkin: parsed.equippedSkin ?? def.equippedSkin,
        rangoliPatterns: parsed.rangoliPatterns ?? def.rangoliPatterns,
        npcTrust: { ...def.npcTrust, ...(parsed.npcTrust ?? {}) },
        buffs: { ...def.buffs, ...(parsed.buffs ?? {}) },
      };
    } catch {
      return this.defaultState();
    }
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota or storage restriction errors cleanly
    }
  }

  public reset(): void {
    this.state = this.defaultState();
    this.save();
  }

  public addNpcTrust(npcId: string, delta: number): number {
    const next = Math.min(100, (this.state.npcTrust[npcId] ?? 0) + delta);
    this.state.npcTrust[npcId] = next;
    this.save();
    return next;
  }

  public getTotalTrust(): number {
    return Object.values(this.state.npcTrust).reduce((sum, v) => sum + v, 0);
  }
}
