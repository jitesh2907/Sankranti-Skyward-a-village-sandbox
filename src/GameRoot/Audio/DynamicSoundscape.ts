import type { PhaseIndex } from '../Core/types';

/**
 * Procedural Web Audio soundscape & SFX engine.
 * Blends ambient phase layers (Dawn flute, Noon dhol/crowd rhythm,
 * Dusk hearth bells, Night bonfire crackle & firework pops) alongside
 * responsive gameplay cue hooks.
 */
export class DynamicSoundscape {
  public muted = false;
  private ctx: AudioContext | null = null;
  private phase: PhaseIndex = 0;
  private ambientTimer = 0;
  private noteIndex = 0;
  private started = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.started = true;
    this.ensureContext();
  }

  public setPhase(phase: PhaseIndex): void {
    this.phase = phase;
    this.ambientTimer = 0.25;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    slideTo?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /**
   * Called every frame to gently schedule phase-appropriate ambient phrases:
   * Dawn: Bansuri flute pentatonic notes
   * Noon: Rhythmic dhol bass/snare pulse + rooftop wind shimmer
   * Dusk: Temple brass chime + warm hearth hum
   * Night: Soft bonfire crackle & distant celebratory cracker pops
   */
  public update(dt: number): void {
    if (!this.started || this.muted) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;

    if (this.phase === 0) {
      // Morning bamboo flute (Raga Bhupali pentatonic: C5, D5, E5, G5, A5)
      const fluteNotes = [523.25, 587.33, 659.25, 783.99, 880.0];
      const f = fluteNotes[this.noteIndex % fluteNotes.length];
      this.noteIndex++;
      this.playTone(f, 0.75, 'sine', 0.022, f * 1.015);
      this.ambientTimer = 1.6 + Math.random() * 1.2;
    } else if (this.phase === 1) {
      // Noon festival dhol beat + crowd energy
      const isDownbeat = this.noteIndex % 2 === 0;
      this.noteIndex++;
      this.playTone(isDownbeat ? 115 : 175, 0.14, 'triangle', 0.028, 72);
      this.ambientTimer = isDownbeat ? 0.45 : 0.75;
    } else if (this.phase === 2) {
      // Dusk temple bell & warm hearth pulse
      const bell = this.noteIndex % 2 === 0 ? 440 : 554.37;
      this.noteIndex++;
      this.playTone(bell, 0.55, 'sine', 0.018);
      this.ambientTimer = 2.2 + Math.random() * 1.1;
    } else {
      // Night distant crackers / spark pops
      this.noteIndex++;
      if (this.noteIndex % 3 === 0) {
        this.playTone(260 + Math.random() * 220, 0.12, 'sawtooth', 0.015, 90);
      } else {
        this.playTone(660 + Math.random() * 240, 0.08, 'triangle', 0.012, 420);
      }
      this.ambientTimer = 1.4 + Math.random() * 1.8;
    }
  }

  public playRivalTelegraph(): void {
    this.playTone(540, 0.14, 'triangle', 0.09, 880);
  }

  public playLineSpark(): void {
    this.playTone(1150, 0.06, 'sawtooth', 0.04, 620);
  }

  public playKaiPoChe(): void {
    this.playTone(523.25, 0.22, 'triangle', 0.1, 659.25);
    setTimeout(() => this.playTone(783.99, 0.28, 'triangle', 0.1), 85);
  }

  public playPongalCrest(): void {
    this.playTone(440, 0.18, 'sine', 0.08, 587);
  }

  public playBullTelegraph(): void {
    this.playTone(145, 0.25, 'sawtooth', 0.08, 95);
  }

  public playRibbonGrab(): void {
    this.playTone(659.25, 0.16, 'sine', 0.1, 987.77);
  }

  public playFireworkBurst(): void {
    this.playTone(180, 0.22, 'triangle', 0.09, 65);
    setTimeout(() => this.playTone(880, 0.2, 'sine', 0.06, 1320), 90);
  }

  public playGoldRing(): void {
    this.playTone(740, 0.18, 'sine', 0.09, 1108.73);
  }

  public playGrappleHook(): void {
    this.playTone(320, 0.14, 'triangle', 0.06, 680);
  }
}

export const dynamicSoundscape = new DynamicSoundscape();
