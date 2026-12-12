/**
 * Procedural Web Audio API Retro Arcade SFX Engine.
 * Zero external audio assets — works 100% offline with crisp synthesized tones.
 */

class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
    endFreq?: number,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /** Crisp retro pop with slight pentatonic lift based on paint streak */
  public playPixelPop(streakIndex = 0) {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const base = pentatonic[streakIndex % pentatonic.length];
    const jitter = 0.97 + Math.random() * 0.06;
    this.playTone(base * jitter, 0.065, 'triangle', 0.11, 0, base * 1.18);
  }

  /** Subtle muted low woodblock feedback for wrong-color tap */
  public playWrongTap() {
    this.playTone(155, 0.075, 'sawtooth', 0.055, 0, 92);
  }

  /** Paint bucket flood-fill splash shimmer */
  public playBucketSplash() {
    this.playTone(392.0, 0.09, 'triangle', 0.11, 0, 523.25);
    this.playTone(523.25, 0.1, 'triangle', 0.11, 0.045, 659.25);
    this.playTone(783.99, 0.14, 'sine', 0.12, 0.09, 1046.5);
  }

  /** Sonar radar double-blip for Hint */
  public playHintPing() {
    this.playTone(880, 0.09, 'sine', 0.09, 0);
    this.playTone(1318.5, 0.15, 'sine', 0.1, 0.09);
  }

  /** Bright 4-note arcade chime when a color code reaches 100% */
  public playColorComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.14, 'square', 0.06, idx * 0.06);
      this.playTone(n * 0.5, 0.14, 'triangle', 0.07, idx * 0.06);
    });
  }

  /** Subtle UI button tactile click */
  public playButtonClick() {
    this.playTone(620, 0.03, 'triangle', 0.06, 0, 480);
  }

  /** Classic retro arcade victory fanfare on 100% puzzle completion */
  public playVictoryFanfare() {
    const melody = [
      { f: 523.25, d: 0.11, t: 0.0 },
      { f: 659.25, d: 0.11, t: 0.11 },
      { f: 783.99, d: 0.11, t: 0.22 },
      { f: 1046.5, d: 0.24, t: 0.33 },
      { f: 783.99, d: 0.11, t: 0.58 },
      { f: 1046.5, d: 0.42, t: 0.7 },
    ];
    for (const note of melody) {
      this.playTone(note.f, note.d, 'square', 0.065, note.t);
      this.playTone(note.f * 0.5, note.d, 'triangle', 0.08, note.t);
    }
  }
}

export const soundEngine = new RetroSoundEngine();
