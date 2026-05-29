/**
 * Procedural ambient music synthesizer for SealedBid.
 * Creates a slow, dreamy retro-futuristic soundscape dynamically in the browser.
 * Keeps memory/bundle footprint at exactly 0kb and supports local storage preferences.
 */

class AmbientMusicGenerator {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayGain: GainNode | null = null;
  private isRunning: boolean = false;
  private timerIds: any[] = [];
  private currentChordIndex = 0;
  private volumeVal = 0.15; // default low volume

  // Chord progression (Am9 -> FM7 -> Cmaj7 -> Em7/G)
  private chords = [
    [110.00, 220.00, 261.63, 329.63, 392.00, 493.88], // Am9 (A2, A3, C4, E4, G4, B4)
    [87.31, 174.61, 261.63, 329.63, 440.00, 523.25],  // FM9 (F2, F3, C4, E4, A4, C5)
    [130.81, 261.63, 329.63, 392.00, 493.88, 587.33], // Cmaj9 (C3, C4, E4, G4, B4, D5)
    [98.00, 196.00, 246.94, 293.66, 392.00, 440.00]   // G6/add9 (G2, G3, B3, D4, G4, A4)
  ];

  // Dreamy pentatonic notes for melody swells (A4, B4, C5, E5, G5, A5, B5, C6)
  private melodyNotes = [440.00, 493.88, 523.25, 659.25, 783.99, 880.00, 987.77, 1046.50];

  constructor() {
    if (typeof window !== "undefined") {
      const savedVolume = localStorage.getItem("sealedbid:music-volume");
      if (savedVolume !== null) {
        this.volumeVal = parseFloat(savedVolume);
      }
    }
  }

  public async start() {
    if (this.isRunning) return;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    this.ctx = new AudioContextClass();
    
    // Resume context if suspended by browser auto-play policy
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    this.isRunning = true;

    // Filter to sweep away harsh high frequencies (creating a warm, cinematic pad)
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.setValueAtTime(550, this.ctx.currentTime);
    this.filter.Q.setValueAtTime(1.0, this.ctx.currentTime);

    // Master volume control
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.volumeVal, this.ctx.currentTime);

    // Delay/Echo unit to give spatial width
    this.delayNode = this.ctx.createDelay(2.0);
    this.delayGain = this.ctx.createGain();

    this.delayNode.delayTime.setValueAtTime(0.75, this.ctx.currentTime); // 750ms echo
    this.delayGain.gain.setValueAtTime(0.35, this.ctx.currentTime);     // Feedback decay

    // Feedback path: Delay -> Gain -> Delay
    this.delayNode.connect(this.delayGain);
    this.delayGain.connect(this.delayNode);

    // Main dry path: Filter -> Master Gain -> Out
    this.filter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Wet/Echo path: Filter -> Delay -> Master Gain
    this.filter.connect(this.delayNode);
    this.delayGain.connect(this.masterGain);

    // Run loops
    this.playChordLoop();
    this.playMelodyLoop();
  }

  public setVolume(vol: number) {
    this.volumeVal = vol;
    if (typeof window !== "undefined") {
      localStorage.setItem("sealedbid:music-volume", vol.toString());
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.linearRampToValueAtTime(vol, this.ctx.currentTime + 0.15);
    }
  }

  public getVolume() {
    return this.volumeVal;
  }

  public stop() {
    this.isRunning = false;
    this.timerIds.forEach((id) => clearTimeout(id));
    this.timerIds = [];

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.delayNode = null;
    this.delayGain = null;
    this.filter = null;
  }

  public isPlaying() {
    return this.isRunning;
  }

  private playChordLoop() {
    if (!this.isRunning || !this.ctx || !this.filter) return;

    const time = this.ctx.currentTime;
    const chord = this.chords[this.currentChordIndex];

    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.filter) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      // Soft triangle wave for backing pads
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, time);

      // Muted levels for balanced harmony
      const noteVol = idx === 0 ? 0.05 : 0.025; // Bass is slightly heavier

      gain.gain.setValueAtTime(0, time);
      // Soft swelling attack (3.5 seconds)
      gain.gain.linearRampToValueAtTime(noteVol, time + 3.0 + idx * 0.15);
      // Long sustain and release
      gain.gain.setValueAtTime(noteVol, time + 6.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 9.8);

      osc.connect(gain);
      gain.connect(this.filter);

      osc.start(time);
      osc.stop(time + 10.0);
    });

    this.currentChordIndex = (this.currentChordIndex + 1) % this.chords.length;

    // Chord triggers every 8 seconds, creating an overlapping swell
    const timer = setTimeout(() => {
      this.playChordLoop();
    }, 8000);

    this.timerIds.push(timer);
  }

  private playMelodyLoop() {
    if (!this.isRunning || !this.ctx || !this.filter) return;

    const time = this.ctx.currentTime;

    // Pick a random frequency from our pentatonic set
    const freq = this.melodyNotes[Math.floor(Math.random() * this.melodyNotes.length)];

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    // Pure sine waves to mimic high-tech chime/whistles
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0, time);
    // Medium-soft attack
    gain.gain.linearRampToValueAtTime(0.015, time + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 2.5);

    osc.connect(gain);
    gain.connect(this.filter);

    osc.start(time);
    osc.stop(time + 2.8);

    // Random spacing between notes (2.2s to 4.8s) for a natural, non-repetitive feeling
    const delay = 2200 + Math.random() * 2600;
    const timer = setTimeout(() => {
      this.playMelodyLoop();
    }, delay);

    this.timerIds.push(timer);
  }
}

// Global ambient music singleton helper
export const ambientMusic = typeof window !== "undefined" ? new AmbientMusicGenerator() : null;
export default ambientMusic;
