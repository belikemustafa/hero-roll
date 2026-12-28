// Tactile Card-Game Foley Engine (filtered cardstock snaps, warm wood/sub thumps, soft bell harmonics — zero harsh sawtooth/square buzz)
class TactileFoleyEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem("hero-roll-muted") === "1";
    } catch {
      this.muted = false;
    }
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuf) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * 0.25), sr);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.04));
      }
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem("hero-roll-muted", this.muted ? "1" : "0");
    } catch { /* ignore */ }
    if (!this.muted) this.tick(1.0);
    return this.muted;
  }

  /** Crisp cardstock flick / subtle wooden click */
  tick(pitchScale = 1): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    // Bandpass-filtered paper snap (no synth beep!)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1600 * pitchScale, now);
    bp.Q.setValueAtTime(2.6, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.032);
  }

  /** Card slap onto table: muted warm thump + papery snap + soft harmonic glint for high rolls */
  lockIn(powerRatio = 0.65): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;

    // 1. Soft damped table thud (low-pass sine drop)
    const thud = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(240, now);
    const tg = ctx.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(115, now);
    thud.frequency.exponentialRampToValueAtTime(44, now + 0.09);
    tg.gain.setValueAtTime(0.22, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thud.connect(lp).connect(tg).connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.12);

    // 2. Cardstock slap transient
    const snap = ctx.createBufferSource();
    snap.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.setValueAtTime(2200, now);
    hp.Q.setValueAtTime(1.4, now);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.14, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    snap.connect(hp).connect(sg).connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.048);

    // 3. Subtle warm crystalline bell only on big/crit pulls
    if (powerRatio >= 0.85) {
      [587.33, 880].forEach((freq, i) => {
        const bell = ctx.createOscillator();
        const bg = ctx.createGain();
        bell.type = "sine";
        bell.frequency.setValueAtTime(freq, now + i * 0.03);
        bg.gain.setValueAtTime(0.055, now + i * 0.03);
        bg.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.03 + 0.24);
        bell.connect(bg).connect(ctx.destination);
        bell.start(now + i * 0.03);
        bell.stop(now + i * 0.03 + 0.26);
      });
    }
  }

  /** Fast 3-card riffle shuffle sound */
  reroll(): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.034;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1250 + i * 320, t);
      bp.Q.setValueAtTime(2.0, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.035);
    }
  }

  /** Warm marimba-like wooden tally pluck */
  tallyStep(index: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0];
    const freq = scale[index % scale.length];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Warm clean Rhodes-style major 9th swell (understated, classy win chime) */
  victory(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    chord.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1400, t);
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  /** Short muted low two-note thump (clean loss feedback, zero harsh buzz) */
  defeat(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [
      { f: 196.0, t: 0, d: 0.16 },
      { f: 146.83, t: 0.13, d: 0.28 },
    ].forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(380, now + t);
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + t + d);
      g.gain.setValueAtTime(0.11, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + d);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + d + 0.02);
    });
  }
}

export const sound = new TactileFoleyEngine();
