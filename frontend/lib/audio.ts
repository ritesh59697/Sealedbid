/**
 * Web Audio API synthesizer for SealedBid.
 * Generates custom, premium audio cues and fanfares dynamically in the browser
 * with zero external assets, ensuring high performance and instant loading.
 */

class WebAudioSynth {
  private getAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return null;
    return new AudioContextClass();
  }

  /**
   * Plays a triumphant, rich transaction success arpeggio and chord swell.
   */
  public playSuccessChime() {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const startTime = ctx.currentTime;

    // Master volume to prevent clipping
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.2, startTime);
    masterGain.connect(ctx.destination);

    // Warm Lowpass Filter
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1200, startTime);
    filter.connect(masterGain);

    // Note frequencies for a gorgeous ascending Major 7th arpeggio (C major 9)
    // C4 (261.63), E4 (329.63), G4 (392.00), B4 (493.88), D5 (587.33), G5 (783.99)
    const arpeggio = [261.63, 329.63, 392.00, 493.88, 587.33, 783.99];

    // Play arpeggio notes
    arpeggio.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Alternating sine and triangle waves for texturing
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, startTime + idx * 0.07);

      gain.gain.setValueAtTime(0, startTime + idx * 0.07);
      gain.gain.linearRampToValueAtTime(0.15, startTime + idx * 0.07 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + idx * 0.07 + 0.5);

      osc.connect(gain);
      gain.connect(filter);

      osc.start(startTime + idx * 0.07);
      osc.stop(startTime + idx * 0.07 + 0.6);
    });

    // Play a background warm pad chord underneath to glue it together
    const chord = [130.81, 196.00, 261.63, 329.63]; // C3, G3, C4, E4
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.08, startTime + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.9);

      osc.connect(gain);
      gain.connect(filter);

      osc.start(startTime);
      osc.stop(startTime + 1.0);
    });
  }

  /**
   * Plays a subtle, short click sound for UI buttons and card hovers.
   */
  public playTick() {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const time = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(1500, time);
    osc.frequency.exponentialRampToValueAtTime(600, time + 0.02);

    gain.gain.setValueAtTime(0.02, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + 0.05);
  }

  /**
   * Plays a warm, descending warning chime on transaction failure.
   */
  public playFailureChime() {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const time = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.linearRampToValueAtTime(146.83, time + 0.25); // descend to D3

    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.12, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.4);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + 0.45);
  }
}

export const webAudioSynth = new WebAudioSynth();
