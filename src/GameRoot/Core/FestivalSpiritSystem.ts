import { PHASES, type PhaseIndex } from './types';

/**
 * Tracks Festival Spirit progression per phase, gates phase unlocks,
 * and signals completion toward the Night True Ending.
 */
export class FestivalSpiritSystem {
  public spirit = 0;
  public phase: PhaseIndex = 0;
  public unlockedEnding = false;

  private readonly onUpdate?: () => void;
  private readonly onPhaseReady?: (phase: PhaseIndex) => void;

  constructor(callbacks?: {
    onUpdate?: () => void;
    onPhaseReady?: (phase: PhaseIndex) => void;
  }) {
    this.onUpdate = callbacks?.onUpdate;
    this.onPhaseReady = callbacks?.onPhaseReady;
  }

  public getGoal(): number {
    return PHASES[this.phase].spiritGoal;
  }

  public canAdvance(): boolean {
    return this.phase < 3 && this.spirit >= this.getGoal();
  }

  public addSpirit(amount: number): void {
    const goal = this.getGoal();
    const prev = this.spirit;
    this.spirit = Math.min(goal, this.spirit + Math.max(0, amount));
    if (prev < goal && this.spirit >= goal) {
      this.onPhaseReady?.(this.phase);
    }
    this.onUpdate?.();
  }

  public setPhase(phase: PhaseIndex, initialSpirit = 0): void {
    this.phase = phase;
    this.spirit = Math.min(this.getGoal(), Math.max(0, initialSpirit));
    this.onUpdate?.();
  }
}
