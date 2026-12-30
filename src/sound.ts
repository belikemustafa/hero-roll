// SFX Kit (CC0, wyzowl/sfx-kit) Web Audio engine with eager preloading and procedural fallback
type SfxKey =
  | "click"
  | "card-tick"
  | "card-flip"
  | "card-lock"
  | "crit-shimmer"
  | "tally-1"
  | "tally-2"
  | "tally-3"
  | "tally-4"
  | "tally-5"
  | "victory"
  | "defeat";

const SFX_KEYS: readonly SfxKey[] = [
  "click",
  "card-tick",
  "card-flip",
  "card-lock",
  "crit-shimmer",
  "tally-1",
  "tally-2",
  "tally-3",
  "tally-4",
  "tally-5",
  "victory",
  "defeat",
];

const TALLY_KEYS: readonly SfxKey[] = [
  "tally-1",
  "tally-2",
  "tally-3",
  "tally-4",
  "tally-5",
];

// Semitone pitch multipliers above tally-5 (C5) for steps 5+ (D5, E5, F5, G5)
const TALLY_OVERFLOW_RATES = [1.1225, 1.2599, 1.3348, 1.4983];

function sfxUrl(key: SfxKey): string {
  return `/sfx/${key}.mp3`;
}

class TactileFoleyEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private rawBytes = new Map<SfxKey, ArrayBuffer>();
  private buffers = new Map<SfxKey, AudioBuffer>();
  private decoding = new Set<SfxKey>();
  private fetchStarted = false;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem("hero-roll-muted") === "1";
    } catch {
      this.muted = false;
    }
    if (!this.muted) {
      this.prefetchAll();
    }
  }

  /** Fetch compressed MP3 bytes in the background without touching AudioContext yet */
  private prefetchAll(): void {
    if (this.fetchStarted || typeof fetch !== "function") return;
    this.fetchStarted = true;
    for (const key of SFX_KEYS) {
      fetch(sfxUrl(key))
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => {
          if (!arr) return;
          this.rawBytes.set(key, arr);
          if (this.ctx) {
            this.decodeKey(this.ctx, key, arr);
          }
        })
        .catch(() => {
          // Offline or blocked — procedural fallback will handle playback
        });
    }
  }

  private decodeKey(ctx: AudioContext, key: SfxKey, arr: ArrayBuffer): void {
    if (this.buffers.has(key) || this.decoding.has(key)) return;
    this.decoding.add(key);
    ctx
      .decodeAudioData(arr.slice(0))
      .then((decoded) => {
        this.buffers.set(key, decoded);
      })
      .catch(() => {
        // Keep fallback active if decode fails
      })
      .finally(() => {
        this.decoding.delete(key);
      });
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.fetchStarted) {
      this.prefetchAll();
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      // Decode any bytes that finished fetching before first interaction
      for (const [key, arr] of this.rawBytes) {
        this.decodeKey(this.ctx, key, arr);
      }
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

  private playSample(
    ctx: AudioContext,
    key: SfxKey,
    gain = 0.75,
    playbackRate = 1,
    delay = 0
  ): boolean {
    const buf = this.buffers.get(key);
    if (!buf) {
      const raw = this.rawBytes.get(key);
      if (raw) this.decodeKey(ctx, key, raw);
      return false;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(playbackRate, ctx.currentTime + delay);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime + delay);

    src.connect(g).connect(ctx.destination);
    src.start(ctx.currentTime + delay);
    return true;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem("hero-roll-muted", this.muted ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (!this.muted) {
      this.prefetchAll();
      this.click();
    }
    return this.muted;
  }

  /** Clean UI button press */
  click(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.playSample(ctx, "click", 0.55)) return;
    this.fallbackTick(ctx, 1.05);
  }

  /** Crisp cardstock flick / roulette step */
  tick(pitchScale = 1): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const clampedRate = Math.max(0.75, Math.min(1.45, pitchScale));
    if (this.playSample(ctx, "card-tick", 0.52, clampedRate)) return;
    this.fallbackTick(ctx, pitchScale);
  }

  /** Card slap onto table, layered with sparkle shimmer on high/crit pulls */
  lockIn(powerRatio = 0.65): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const playedBase = this.playSample(ctx, "card-lock", 0.8);
    if (playedBase) {
      if (powerRatio >= 0.85) {
        this.playSample(ctx, "crit-shimmer", 0.62, 1, 0.025);
      }
      return;
    }
    this.fallbackLockIn(ctx, powerRatio);
  }

  /** Quick card flip / deal shuffle */
  reroll(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.playSample(ctx, "card-flip", 0.68)) return;
    this.fallbackReroll(ctx);
  }

  /** Rising marimba tally note for stat reveals */
  tallyStep(index: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const key = index < TALLY_KEYS.length ? TALLY_KEYS[index] : "tally-5";
    const rate =
      index < TALLY_KEYS.length
        ? 1
        : TALLY_OVERFLOW_RATES[(index - TALLY_KEYS.length) % TALLY_OVERFLOW_RATES.length];
    if (this.playSample(ctx, key, 0.65, rate)) return;
    this.fallbackTallyStep(ctx, index);
  }

  /** Upbeat marimba victory fanfare */
  victory(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.playSample(ctx, "victory", 0.78)) return;
    this.fallbackVictory(ctx);
  }

  /** Soft minor marimba defeat cue */
  defeat(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.playSample(ctx, "defeat", 0.75)) return;
    this.fallbackDefeat(ctx);
  }

  // --- Lightweight procedural fallbacks (used only before MP3 decode finishes or if offline) ---

  private fallbackTick(ctx: AudioContext, pitchScale: number): void {
    if (!this.noiseBuf) return;
    const now = ctx.currentTime;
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

  private fallbackLockIn(ctx: AudioContext, powerRatio: number): void {
    if (!this.noiseBuf) return;
    const now = ctx.currentTime;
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

  private fallbackReroll(ctx: AudioContext): void {
    if (!this.noiseBuf) return;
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

  private fallbackTallyStep(ctx: AudioContext, index: number): void {
    const now = ctx.currentTime;
    const scale = [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(scale[index % scale.length], now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private fallbackVictory(ctx: AudioContext): void {
    const now = ctx.currentTime;
    [261.63, 329.63, 392.0, 493.88, 587.33].forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  private fallbackDefeat(ctx: AudioContext): void {
    const now = ctx.currentTime;
    [
      { f: 196.0, t: 0, d: 0.16 },
      { f: 146.83, t: 0.13, d: 0.28 },
    ].forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + t + d);
      g.gain.setValueAtTime(0.11, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + d);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + d + 0.02);
    });
  }
}

export const sound = new TactileFoleyEngine();
