// Out-of-this-world Comic Book Canvas Background + Particle VFX + Flying Card Engine

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  stroke: string;
  life: number;
  maxLife: number;
  shape: "star" | "dot" | "shard" | "confetti" | "ring";
  gravity: number;
}

interface AmbientSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  color: string;
}

const COMIC_COLORS = ["#facc15", "#ef4444", "#38bdf8", "#fb923c", "#ffffff", "#a855f7"];

const HEX_COLOR_RE = /^#[0-9a-f]{3,8}$/i;

function safeHexColor(color: string, fallback = "#facc15"): string {
  return HEX_COLOR_RE.test(color) ? color : fallback;
}

function isSafeImageSrc(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  return (
    src.startsWith("https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/") ||
    src.startsWith("https://raw.githubusercontent.com/PokeAPI/sprites/master/")
  );
}

export class ComicFXEngine {
  private bgCanvas: HTMLCanvasElement;
  private fxCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D | null;
  private fxCtx: CanvasRenderingContext2D | null;
  private particles: Particle[] = [];
  private sparks: AmbientSpark[] = [];
  private rafId = 0;
  private running = false;
  private angle = 0;
  private speedBoost = 0;
  private accent = "#facc15";
  private reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  private reducedMotion = this.reducedMotionQuery.matches;
  private width = window.innerWidth;
  private height = window.innerHeight;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);
  private readonly onResize = () => this.resize();
  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.stopLoop();
    } else if (!this.reducedMotion) {
      this.start();
    }
  };
  private readonly onMotionPreferenceChange = (event: MediaQueryListEvent) => {
    this.reducedMotion = event.matches;
    if (this.reducedMotion) {
      this.stopLoop();
      this.particles = [];
      this.fxCtx?.clearRect(0, 0, this.width, this.height);
      this.drawBackground(0, performance.now());
    } else if (!document.hidden) {
      this.start();
    }
  };

  constructor(bgCanvas: HTMLCanvasElement, fxCanvas: HTMLCanvasElement) {
    this.bgCanvas = bgCanvas;
    this.fxCanvas = fxCanvas;
    this.bgCtx = bgCanvas.getContext("2d");
    this.fxCtx = fxCanvas.getContext("2d");
    this.resize();
    this.seedAmbient();
    window.addEventListener("resize", this.onResize, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.reducedMotionQuery.addEventListener("change", this.onMotionPreferenceChange);
    if (this.reducedMotion) {
      this.drawBackground(0, performance.now());
    } else if (!document.hidden) {
      this.start();
    }
  }

  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  setAccent(hex: string): void {
    this.accent = safeHexColor(hex);
    if (this.reducedMotion) {
      this.drawBackground(0, performance.now());
    }
  }

  boostSpeed(amount = 0.08): void {
    if (this.reducedMotion) return;
    this.speedBoost = Math.min(0.16, this.speedBoost + amount);
  }

  private resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.bgCanvas, this.fxCanvas]) {
      c.width = Math.round(this.width * this.dpr);
      c.height = Math.round(this.height * this.dpr);
      c.style.width = `${this.width}px`;
      c.style.height = `${this.height}px`;
    }
    this.bgCtx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.fxCtx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.reducedMotion) {
      this.drawBackground(0, performance.now());
    }
  }

  private seedAmbient(): void {
    this.sparks = Array.from({ length: 34 }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      vx: (Math.random() - 0.5) * 0.55,
      vy: -0.35 - Math.random() * 0.8,
      r: 1.8 + Math.random() * 3.4,
      alpha: 0.25 + Math.random() * 0.55,
      color: COMIC_COLORS[Math.floor(Math.random() * COMIC_COLORS.length)],
    }));
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const loop = (now: number) => {
      if (!this.running || this.reducedMotion) {
        this.running = false;
        this.rafId = 0;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.drawBackground(dt, now);
      this.drawFX(dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private stopLoop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  destroy(): void {
    this.stopLoop();
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.reducedMotionQuery.removeEventListener("change", this.onMotionPreferenceChange);
  }

  private drawBackground(dt: number, now: number): void {
    const ctx = this.bgCtx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.44;
    const maxR = Math.hypot(w, h) * 0.9;

    // Deep comic navy-to-crimson base gradient
    const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, maxR);
    grad.addColorStop(0, "#b91c1c");
    grad.addColorStop(0.45, "#4c1d3d");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Dynamic rotating comic speedlines
    if (!this.reducedMotion) {
      this.angle += (0.045 + this.speedBoost * 8) * dt;
      this.speedBoost *= Math.pow(0.06, dt);
    }

    const rays = 28;
    const step = (Math.PI * 2) / rays;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.angle);
    for (let i = 0; i < rays; i++) {
      const a0 = i * step;
      const spread = step * (i % 2 === 0 ? 0.42 : 0.22);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a0 + spread);
      ctx.closePath();
      ctx.fillStyle =
        i % 4 === 0
          ? "rgba(250, 204, 21, 0.14)"
          : i % 2 === 0
            ? "rgba(9, 9, 11, 0.28)"
            : "rgba(56, 189, 248, 0.08)";
      ctx.fill();
    }
    ctx.restore();

    // Accent halo pulse in bottom-left / center
    const pulse = this.reducedMotion ? 1 : 0.9 + Math.sin(now * 0.0022) * 0.12;
    const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.min(w, h) * 0.55 * pulse);
    glow.addColorStop(0, `${this.accent}33`);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Ambient floating comic halftone embers
    if (!this.reducedMotion) {
      for (const s of this.sparks) {
        s.x += s.vx * (1 + this.speedBoost * 25);
        s.y += s.vy * (1 + this.speedBoost * 25);
        if (s.y < -12) {
          s.y = h + 12;
          s.x = Math.random() * w;
        }
        if (s.x < -12) s.x = w + 12;
        if (s.x > w + 12) s.x = -12;

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = s.alpha;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "#09090b";
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawFX(dt: number): void {
    const ctx = this.fxCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.particles.length) return;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const progress = p.life / p.maxLife;
      const alpha = progress < 0.72 ? 1 : 1 - (progress - 0.72) / 0.28;

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.shape === "ring") {
        const radius = p.size * (0.6 + progress * 2.8);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 6 * (1 - progress));
        ctx.stroke();
      } else if (p.shape === "star") {
        this.drawStar(ctx, 0, 0, 5, p.size, p.size * 0.45);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.stroke;
        ctx.stroke();
      } else if (p.shape === "shard") {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.5, 0);
        ctx.lineTo(0, p.size * 0.85);
        ctx.lineTo(-p.size * 0.45, 0);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = p.stroke;
        ctx.stroke();
      } else if (p.shape === "confetti") {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.32, p.size * 1.2, p.size * 0.64);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = "#09090b";
        ctx.strokeRect(-p.size * 0.6, -p.size * 0.32, p.size * 1.2, p.size * 0.64);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = p.stroke;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, outerR: number, innerR: number): void {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  burstImpact(x: number, y: number, primaryColor = "#facc15", intensity = 1): void {
    if (this.reducedMotion) return;
    const color = safeHexColor(primaryColor);
    this.boostSpeed(0.05 * intensity);
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 28 * intensity,
      rot: 0,
      vrot: 0,
      color,
      stroke: "#09090b",
      life: 0,
      maxLife: 0.42,
      shape: "ring",
      gravity: 0,
    });

    const count = Math.round(24 * intensity);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = (150 + Math.random() * 340) * intensity;
      const shapes: Particle["shape"][] = ["star", "shard", "dot"];
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        size: 6 + Math.random() * 10 * intensity,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: i % 3 === 0 ? color : COMIC_COLORS[i % COMIC_COLORS.length],
        stroke: "#09090b",
        life: 0,
        maxLife: 0.48 + Math.random() * 0.36,
        shape: shapes[i % shapes.length],
        gravity: 560,
      });
    }
  }

  victoryExplosion(): void {
    if (this.reducedMotion) return;
    this.boostSpeed(0.14);
    const origins = [
      [this.width * 0.2, this.height * 0.35],
      [this.width * 0.5, this.height * 0.25],
      [this.width * 0.8, this.height * 0.35],
    ];
    for (const [ox, oy] of origins) {
      for (let i = 0; i < 42; i++) {
        const a = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
        const spd = 220 + Math.random() * 480;
        this.particles.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * spd + (Math.random() - 0.5) * 160,
          vy: Math.sin(a) * spd - 80,
          size: 8 + Math.random() * 10,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          color: COMIC_COLORS[i % COMIC_COLORS.length],
          stroke: "#09090b",
          life: 0,
          maxLife: 1.2 + Math.random() * 0.9,
          shape: i % 4 === 0 ? "star" : "confetti",
          gravity: 520,
        });
      }
    }
  }

  defeatShatter(): void {
    if (this.reducedMotion) return;
    this.boostSpeed(0.1);
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    for (let i = 0; i < 55; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 160 + Math.random() * 420;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 50,
        size: 8 + Math.random() * 14,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: i % 2 === 0 ? "#ef4444" : i % 3 === 0 ? "#09090b" : "#f97316",
        stroke: "#09090b",
        life: 0,
        maxLife: 0.9 + Math.random() * 0.65,
        shape: "shard",
        gravity: 680,
      });
    }
  }

  popWord(x: number, y: number, word: string, color = "#facc15", subText?: string): void {
    const el = document.createElement("div");
    el.className = "comic-pop-word";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty("--pop-color", safeHexColor(color));
    const span = document.createElement("span");
    span.textContent = word;
    if (subText) {
      const small = document.createElement("small");
      small.textContent = subText;
      el.replaceChildren(span, small);
    } else {
      el.replaceChildren(span);
    }
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), this.reducedMotion ? 650 : 920);
  }

  shakeStage(heavy = false): void {
    if (this.reducedMotion) return;
    const root = document.getElementById("app-shell");
    if (!root) return;
    root.classList.remove("shake-light", "shake-heavy");
    void root.offsetWidth;
    root.classList.add(heavy ? "shake-heavy" : "shake-light");
    window.setTimeout(() => root.classList.remove("shake-light", "shake-heavy"), 420);
  }

  flyCard(fromEl: HTMLElement | null, toEl: HTMLElement | null, imgSrc: string): Promise<void> {
    if (this.reducedMotion || !fromEl || !toEl || !isSafeImageSrc(imgSrc)) {
      return Promise.resolve();
    }
    const r1 = fromEl.getBoundingClientRect();
    const r2 = toEl.getBoundingClientRect();
    if (!r1.width || !r2.width) return Promise.resolve();

    return new Promise((resolve) => {
      const ghost = document.createElement("div");
      ghost.className = "flying-card-ghost";
      ghost.style.left = `${r1.left}px`;
      ghost.style.top = `${r1.top}px`;
      ghost.style.width = `${r1.width}px`;
      ghost.style.height = `${r1.height}px`;
      const img = document.createElement("img");
      img.src = imgSrc;
      img.alt = "";
      ghost.appendChild(img);
      document.body.appendChild(ghost);

      const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
      const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
      const scale = r2.width / r1.width;

      let settled = false;
      let timer = 0;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        ghost.remove();
        resolve();
      };

      timer = window.setTimeout(cleanup, 500);

      const anim = ghost.animate(
        [
          { transform: "translate(0px, 0px) scale(1) rotate(-4deg)" },
          {
            transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 42}px) scale(${(1 + scale) * 0.58}) rotate(10deg)`,
          },
          { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(0deg)` },
        ],
        {
          duration: 310,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        }
      );

      anim.onfinish = cleanup;
      anim.oncancel = cleanup;
    });
  }
}
