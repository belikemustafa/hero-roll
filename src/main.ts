import "./styles.css";
import {
  getPool,
  STATS,
  shuffle,
  type Character,
  type StatKey,
  type UniverseFilter,
} from "./roster";
import { sound } from "./sound";
import { ComicFXEngine } from "./fx";

type GameMode = "stat" | "kp";
type KPSubMode = "roulette" | "blind";

interface StatSlotEntry {
  character: Character;
  score: number;
}

interface StatGameState {
  target: Character;
  deck: Character[];
  current: Character;
  rerollsLeft: number;
  slots: Partial<Record<StatKey, StatSlotEntry>>;
  spinning: boolean;
  tallying: boolean;
  complete: boolean;
  displayedPower: number;
  litSlot: StatKey | null;
  justSlammed: StatKey | null;
}

interface KPGameState {
  subMode: KPSubMode;
  slots: (Character | null)[]; // 0..4 KILL ME, 5..9 PROTECT ME
  usedIds: Set<string>;
  current: Character;
  spinning: boolean;
  autoRunning: boolean;
  complete: boolean;
  justSlammedIdx: number | null;
}

const bgCanvas = document.getElementById("bg-canvas") as HTMLCanvasElement;
const fxCanvas = document.getElementById("fx-canvas") as HTMLCanvasElement;
const stageMount = document.getElementById("stage-mount") as HTMLElement;
const flashBanner = document.getElementById("flash-banner") as HTMLElement;
const toastEl = document.getElementById("toast") as HTMLElement;
const camVideo = document.getElementById("cam-video") as HTMLVideoElement;
const camToggleBtn = document.getElementById("camToggleBtn") as HTMLButtonElement;
const sfxToggleBtn = document.getElementById("sfxToggleBtn") as HTMLButtonElement;
const sfxIcon = document.getElementById("sfxIcon") as HTMLElement;
const sfxText = document.getElementById("sfxText") as HTMLElement;
const modeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".mode-tab"));
const uniPills = Array.from(document.querySelectorAll<HTMLButtonElement>(".uni-pill"));

const fx = new ComicFXEngine(bgCanvas, fxCanvas);

let activeMode: GameMode = "stat";
let activeUniverse: UniverseFilter = "ALL";
let statSpinTimer = 0;
let kpSpinTimer = 0;
let kpAutoTimer = 0;
let toastTimer = 0;
let camStream: MediaStream | null = null;
const preloadedUrls = new Set<string>();

function preloadChars(chars: Character[], limit = 12): void {
  chars.slice(0, limit).forEach((c) => {
    if (preloadedUrls.has(c.portrait)) return;
    preloadedUrls.add(c.portrait);
    const img = new Image();
    img.decoding = "async";
    img.src = c.portrait;
  });
}

function activePool(): Character[] {
  return getPool(activeUniverse);
}

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2200);
}

function triggerFlashBanner(text: string): void {
  flashBanner.innerHTML = `<div class="flash-banner-inner">${text}</div>`;
  flashBanner.classList.remove("show");
  void flashBanner.offsetWidth;
  flashBanner.classList.add("show");
  window.setTimeout(() => flashBanner.classList.remove("show"), 1150);
}

function uniBadgeHTML(char: Character): string {
  const cls = char.universe === "DC" ? "dc" : char.universe === "ANIME" ? "anime" : "";
  return `<span class="uni-badge ${cls}">${char.universe}</span>`;
}

/* =========================================================
   GAME 1: 7-STAT ROLL STATE & CHOREOGRAPHY
========================================================= */
let statState: StatGameState = createFreshStatState();

function createFreshStatState(): StatGameState {
  const shuffled = shuffle(activePool());
  // Target can be ANYONE — hero, anti-hero, or villain from Marvel, DC, or Anime!
  const target = shuffled[0];
  const deck = shuffled.slice(1);
  const current = deck.shift()!;
  preloadChars([target, current, ...deck.slice(0, 12)]);
  return {
    target,
    deck,
    current,
    rerollsLeft: 1,
    slots: {},
    spinning: false,
    tallying: false,
    complete: false,
    displayedPower: 0,
    litSlot: null,
    justSlammed: null,
  };
}

function startNewStatGame(withSpin = true): void {
  window.clearTimeout(statSpinTimer);
  statState = createFreshStatState();
  fx.setAccent(statState.target.accent);
  render();
  if (withSpin) {
    runStatRoulette(statState.current, 540);
  }
}

function swapStatTarget(): void {
  if (Object.keys(statState.slots).length > 0 || statState.spinning) return;
  sound.reroll();
  fx.boostSpeed(0.08);
  startNewStatGame(true);
}

function runStatRoulette(finalChar: Character, durationMs = 520): void {
  window.clearTimeout(statSpinTimer);
  statState.spinning = true;
  fx.boostSpeed(0.06);
  render();

  const pool = activePool();
  const cardImg = document.getElementById("stat-draw-img") as HTMLImageElement | null;
  const cardName = document.getElementById("stat-draw-name") as HTMLElement | null;
  const cardUni = document.getElementById("stat-draw-uni") as HTMLElement | null;
  const start = performance.now();
  let step = 0;

  const tick = () => {
    const elapsed = performance.now() - start;
    if (elapsed >= durationMs || activeMode !== "stat") {
      statState.spinning = false;
      statState.current = finalChar;
      sound.tick(1.45);
      render();
      const frame = document.getElementById("stat-draw-frame");
      if (frame) {
        frame.classList.add("landed");
        window.setTimeout(() => frame.classList.remove("landed"), 400);
      }
      return;
    }
    const rand = pool[Math.floor(Math.random() * pool.length)];
    if (cardImg) cardImg.src = rand.portrait;
    if (cardName) cardName.textContent = rand.name;
    if (cardUni) {
      cardUni.textContent = rand.universe;
      cardUni.className = `uni-badge ${rand.universe === "DC" ? "dc" : rand.universe === "ANIME" ? "anime" : ""}`;
    }
    sound.tick(0.8 + (elapsed / durationMs) * 0.55);
    step++;
    const delay = 44 + Math.pow(elapsed / durationMs, 2) * 95;
    statSpinTimer = window.setTimeout(tick, Math.min(delay, 130 + step));
  };
  tick();
}

function rerollStatCard(): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.rerollsLeft <= 0) return;
  statState.rerollsLeft -= 1;
  const pool = activePool();
  const next = statState.deck.shift() ?? pool[Math.floor(Math.random() * pool.length)];
  statState.current = next;
  preloadChars([next, ...statState.deck.slice(0, 6)]);
  sound.reroll();

  const frame = document.getElementById("stat-draw-frame");
  if (frame) {
    const rect = frame.getBoundingClientRect();
    fx.burstImpact(rect.left + rect.width / 2, rect.top + rect.height / 2, "#facc15", 0.9);
    fx.popWord(rect.left + rect.width / 2, rect.top + 10, "REROLL!", "#facc15");
  }
  runStatRoulette(next, 600);
}

async function placeStatCard(statKey: StatKey): Promise<void> {
  if (statState.spinning || statState.tallying || statState.complete || statState.slots[statKey]) return;

  const char = statState.current;
  const score = char.stats[statKey];
  const fromEl = document.getElementById("stat-draw-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-stat-slot="${statKey}"]`);

  statState.spinning = true;
  await fx.flyCard(fromEl, toEl, char.portrait);

  statState.slots[statKey] = { character: char, score };
  statState.justSlammed = statKey;
  statState.spinning = false;

  const ratio = score / 20;
  sound.lockIn(ratio);
  fx.shakeStage(score >= 17);

  if (toEl) {
    const r = toEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const word =
      score >= 19 ? "CRITICAL!!" :
      score >= 16 ? "KRAKOOM!" :
      score >= 13 ? "POW!" :
      score >= 10 ? "BAM!" :
      score >= 7 ? "ZAP!" :
      "OOF!";
    const color =
      score >= 16 ? "#facc15" :
      score >= 11 ? "#38bdf8" :
      "#f87171";
    fx.burstImpact(cx, cy, color, score >= 16 ? 1.35 : 0.95);
    fx.popWord(cx, cy - 12, word, color, `+${score} ${statKey}`);
  }

  const filled = Object.keys(statState.slots).length;
  if (filled >= STATS.length) {
    render();
    runStatTallyFinale();
  } else {
    const pool = activePool();
    const next = statState.deck.shift() ?? pool[Math.floor(Math.random() * pool.length)];
    statState.current = next;
    render();
    window.setTimeout(() => {
      statState.justSlammed = null;
      runStatRoulette(next, 460);
    }, 120);
  }
}

async function runStatTallyFinale(): Promise<void> {
  statState.tallying = true;
  statState.displayedPower = 0;
  render();

  let runningTotal = 0;
  for (let i = 0; i < STATS.length; i++) {
    const stat = STATS[i];
    const entry = statState.slots[stat.key];
    if (!entry) continue;
    statState.litSlot = stat.key;
    runningTotal += entry.score;
    statState.displayedPower = runningTotal;
    sound.tallyStep(i);
    render();

    const slotEl = document.querySelector<HTMLElement>(`[data-stat-slot="${stat.key}"]`);
    if (slotEl) {
      const r = slotEl.getBoundingClientRect();
      fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, stat.color, 0.55);
    }
    await sleep(165);
  }

  statState.litSlot = null;
  statState.tallying = false;
  statState.complete = true;
  render();

  const won = runningTotal >= statState.target.threatLevel;
  fx.shakeStage(true);
  if (won) {
    sound.victory();
    fx.victoryExplosion();
  } else {
    sound.defeat();
    fx.defeatShatter();
  }
}

/* =========================================================
   GAME 2: KILL ME / PROTECT ME (1–5 vs 6–10 FILTER)
========================================================= */
let kpState: KPGameState = createFreshKPState("roulette");

function createFreshKPState(subMode: KPSubMode): KPGameState {
  const pool = shuffle(activePool());
  preloadChars(pool, 16);
  return {
    subMode,
    slots: Array(10).fill(null),
    usedIds: new Set<string>(),
    current: pool[0],
    spinning: false,
    autoRunning: false,
    complete: false,
    justSlammedIdx: null,
  };
}

function getNextOpenKPSlot(): number {
  return kpState.slots.findIndex((s) => s === null);
}

function pickUnusedKPChar(): Character {
  const pool = activePool().filter((c) => !kpState.usedIds.has(c.id));
  if (!pool.length) {
    const full = activePool();
    return full[Math.floor(Math.random() * full.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function startNewKPGame(subMode: KPSubMode = kpState.subMode): void {
  stopKPTimers();
  kpState = createFreshKPState(subMode);
  render();
  if (activeMode === "kp") {
    if (subMode === "roulette") {
      startKPRouletteLoop();
    } else {
      rollBlindKPChar();
    }
  }
}

function stopKPTimers(): void {
  window.clearInterval(kpSpinTimer);
  window.clearTimeout(kpAutoTimer);
  kpSpinTimer = 0;
  kpAutoTimer = 0;
}

function startKPRouletteLoop(): void {
  stopKPTimers();
  if (kpState.complete || activeMode !== "kp") return;
  kpState.spinning = true;
  fx.boostSpeed(0.04);
  render();

  let ticks = 0;
  kpSpinTimer = window.setInterval(() => {
    if (activeMode !== "kp" || !kpState.spinning) {
      stopKPTimers();
      return;
    }
    const c = pickUnusedKPChar();
    kpState.current = c;
    const img = document.getElementById("kp-card-img") as HTMLImageElement | null;
    const label = document.getElementById("kp-card-name") as HTMLElement | null;
    const uni = document.getElementById("kp-card-uni") as HTMLElement | null;
    if (img) img.src = c.portrait;
    if (label) label.textContent = c.name;
    if (uni) {
      uni.textContent = c.universe;
      uni.className = `uni-badge ${c.universe === "DC" ? "dc" : c.universe === "ANIME" ? "anime" : ""}`;
    }
    if (ticks % 2 === 0) sound.tick(0.95 + (ticks % 5) * 0.08);
    ticks++;
  }, 62);
}

function rollBlindKPChar(): void {
  stopKPTimers();
  const target = pickUnusedKPChar();
  kpState.spinning = true;
  render();
  const img = document.getElementById("kp-card-img") as HTMLImageElement | null;
  const label = document.getElementById("kp-card-name") as HTMLElement | null;
  const uni = document.getElementById("kp-card-uni") as HTMLElement | null;
  const start = performance.now();
  const duration = 420;

  const step = () => {
    const elapsed = performance.now() - start;
    if (elapsed >= duration || activeMode !== "kp") {
      kpState.spinning = false;
      kpState.current = target;
      sound.tick(1.4);
      render();
      return;
    }
    const r = pickUnusedKPChar();
    if (img) img.src = r.portrait;
    if (label) label.textContent = r.name;
    if (uni) {
      uni.textContent = r.universe;
      uni.className = `uni-badge ${r.universe === "DC" ? "dc" : r.universe === "ANIME" ? "anime" : ""}`;
    }
    sound.tick(0.9 + (elapsed / duration) * 0.4);
    kpAutoTimer = window.setTimeout(step, 52);
  };
  step();
}

async function lockCurrentKPIntoSlot(slotIdx: number): Promise<void> {
  if (kpState.complete || kpState.slots[slotIdx] !== null) return;
  stopKPTimers();
  kpState.spinning = false;

  const chosen = kpState.usedIds.has(kpState.current.id) ? pickUnusedKPChar() : kpState.current;
  kpState.current = chosen;
  kpState.usedIds.add(chosen.id);

  const fromEl = document.getElementById("kp-roulette-card");
  const toEl = document.querySelector<HTMLElement>(`[data-kp-slot="${slotIdx}"]`);

  await fx.flyCard(fromEl, toEl, chosen.portrait);

  kpState.slots[slotIdx] = chosen;
  kpState.justSlammedIdx = slotIdx;

  const isKill = slotIdx < 5;
  sound.lockIn(chosen.overall / 100);
  fx.shakeStage(chosen.overall >= 90);

  if (toEl) {
    const r = toEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let word = isKill ? "HUNTER!" : "GUARD!";
    let color = isKill ? "#ef4444" : "#38bdf8";
    if (isKill && chosen.overall >= 90) {
      word = "UH OH!!";
      color = "#ef4444";
    } else if (!isKill && chosen.overall >= 90) {
      word = "CLUTCH!!";
      color = "#facc15";
    }
    fx.burstImpact(cx, cy, color, chosen.overall >= 90 ? 1.25 : 0.85);
    fx.popWord(cx + 28, cy, word, color, chosen.name);
  }

  render();

  const nextIdx = getNextOpenKPSlot();
  if (nextIdx === -1) {
    kpState.complete = true;
    kpState.autoRunning = false;
    await sleep(340);
    render();
    const { killPower, protectPower } = computeKPScores();
    fx.shakeStage(true);
    if (protectPower >= killPower) {
      sound.victory();
      fx.victoryExplosion();
    } else {
      sound.defeat();
      fx.defeatShatter();
    }
    return;
  }

  if (kpState.subMode === "roulette" && slotIdx === 4 && nextIdx === 5) {
    sound.switchSides();
    fx.shakeStage(true);
    triggerFlashBanner("⚡ NOW ROLLING: PROTECT ME! ⚡");
    await sleep(850);
  } else {
    await sleep(240);
  }

  if (activeMode !== "kp" || kpState.complete) return;
  kpState.justSlammedIdx = null;

  if (kpState.subMode === "roulette") {
    startKPRouletteLoop();
    if (kpState.autoRunning) {
      kpAutoTimer = window.setTimeout(() => {
        if (kpState.autoRunning && activeMode === "kp" && !kpState.complete) {
          const idx = getNextOpenKPSlot();
          if (idx !== -1) lockCurrentKPIntoSlot(idx);
        }
      }, 620);
    }
  } else {
    rollBlindKPChar();
  }
}

function toggleKPAutoFilter(): void {
  if (kpState.complete || kpState.subMode !== "roulette") return;
  kpState.autoRunning = !kpState.autoRunning;
  render();
  if (kpState.autoRunning) {
    if (!kpState.spinning) startKPRouletteLoop();
    kpAutoTimer = window.setTimeout(() => {
      const idx = getNextOpenKPSlot();
      if (idx !== -1 && kpState.autoRunning && activeMode === "kp") {
        lockCurrentKPIntoSlot(idx);
      }
    }, 520);
  } else {
    window.clearTimeout(kpAutoTimer);
  }
}

function computeKPScores() {
  const killers = kpState.slots.slice(0, 5).filter((c): c is Character => Boolean(c));
  const protectors = kpState.slots.slice(5, 10).filter((c): c is Character => Boolean(c));
  const killPower = killers.reduce((s, c) => s + c.overall, 0);
  const protectPower = protectors.reduce((s, c) => s + c.overall, 0);
  const topKiller = [...killers].sort((a, b) => b.overall - a.overall)[0];
  const topProtector = [...protectors].sort((a, b) => b.overall - a.overall)[0];
  return { killPower, protectPower, topKiller, topProtector };
}

/* =========================================================
   RENDERING
========================================================= */
function starburstSVG(colorA = "#facc15", colorB = "#fb923c"): string {
  const spikes = 16;
  const polys = Array.from({ length: spikes }, (_, i) => {
    const a = (i * 360) / spikes;
    return `<polygon points="0,0 130,-14 130,14" fill="${i % 2 === 0 ? colorA : colorB}" transform="rotate(${a})"/>`;
  }).join("");
  return `<svg class="target-burst-bg" viewBox="-135 -135 270 270" aria-hidden="true">${polys}</svg>`;
}

function renderStatMode(): void {
  const t = statState.target;
  const filledCount = Object.keys(statState.slots).length;
  const currentTotal =
    statState.tallying || statState.complete
      ? statState.displayedPower
      : Object.values(statState.slots).reduce((s, e) => s + (e?.score ?? 0), 0);
  const won = currentTotal >= t.threatLevel;

  const alignClass = t.alignment === "VILLAIN" ? "villain" : t.alignment === "ANTI-HERO" ? "anti-hero" : "";

  const row1 = STATS.filter((s) => s.row === 1);
  const row2 = STATS.filter((s) => s.row === 2);

  const renderSlot = (stat: (typeof STATS)[number]) => {
    const entry = statState.slots[stat.key];
    const lit = statState.litSlot === stat.key ? "tally-lit" : "";
    const slam = statState.justSlammed === stat.key ? "slam" : "";
    if (entry) {
      const isCrit = entry.score >= 17;
      return `
        <div class="stat-cell">
          <span class="stat-caption">${stat.label}</span>
          <button type="button" class="stat-slot filled ${slam} ${lit}" data-stat-slot="${stat.key}" disabled aria-label="${stat.label}: ${entry.character.name}, +${entry.score}">
            <img src="${entry.character.portrait}" alt="${entry.character.name}" />
            <span class="slot-score ${isCrit ? "crit" : ""}">+${entry.score}</span>
            <span class="slot-name">${entry.character.name}</span>
          </button>
        </div>`;
    }
    return `
      <div class="stat-cell">
        <span class="stat-caption">${stat.label}</span>
        <button type="button" class="stat-slot open" data-stat-slot="${stat.key}" ${statState.spinning || statState.tallying || statState.complete ? "disabled" : ""} aria-label="Place ${statState.current.name} in ${stat.label}">
          <span class="slot-plus" aria-hidden="true">+</span>
        </button>
      </div>`;
  };

  let topHTML = "";
  if (statState.complete) {
    const margin = Math.abs(currentTotal - t.threatLevel);
    topHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${won ? "" : "defeat"}">${won ? "VICTORY!" : "DEFEAT!"}</div>
        <div class="outcome-sub">${won ? `BEAT ${t.name} BY +${margin} POWER` : `${t.name} WINS BY ${margin} POWER`}</div>
        <button type="button" id="statPlayAgain" class="play-again-btn">↻ ROLL AGAIN!</button>
      </div>`;
  } else if (statState.tallying) {
    topHTML = `
      <div class="outcome-banner">
        <div class="outcome-word" style="font-size:clamp(2.2rem,6cqi,3.3rem)">TALLYING POWER...</div>
      </div>`;
  } else {
    const curUniCls = statState.current.universe === "DC" ? "dc" : statState.current.universe === "ANIME" ? "anime" : "";
    topHTML = `
      <div class="draw-zone">
        <div class="draw-row">
          <button type="button" id="statRerollBtn" class="reroll-btn" ${statState.rerollsLeft <= 0 || statState.spinning ? "disabled" : ""}>
            <span class="r-main"><span aria-hidden="true">🎲</span> REROLL</span>
            <span class="r-sub">${statState.rerollsLeft} LEFT</span>
          </button>
          <div id="stat-draw-frame" class="draw-card-frame ${statState.spinning ? "spinning" : ""}">
            <img id="stat-draw-img" src="${statState.current.portrait}" alt="${statState.current.name}" />
            <span id="stat-draw-uni" class="uni-badge ${curUniCls}">${statState.current.universe}</span>
            <div id="stat-draw-name" class="card-nameplate">${statState.current.name}</div>
          </div>
        </div>
        <div class="action-ribbon">TAP A STAT TO PLACE! (${filledCount}/7)</div>
      </div>`;
  }

  stageMount.innerHTML = `
    <section class="stat-game" aria-label="7-Stat Roll Game">
      <div class="stat-center-col">
        ${topHTML}
        <div class="stat-grid-wrap">
          <div class="stat-row row-1">${row1.map(renderSlot).join("")}</div>
          <div class="stat-row row-2">${row2.map(renderSlot).join("")}</div>
        </div>
      </div>

      <div class="stat-bottom-mobile">
        <aside class="stat-target-col" aria-label="Random target character">
          <div class="target-starburst">
            ${starburstSVG("#facc15", t.accent)}
            <div class="target-card">
              <img src="${t.portrait}" alt="${t.name}" />
              <span class="alignment-tag ${alignClass}">${t.alignment}</span>
              ${uniBadgeHTML(t)}
            </div>
            <div class="target-nameplate">${t.name}</div>
          </div>
          ${filledCount === 0 && !statState.complete ? `<button type="button" id="swapTargetBtn" class="swap-target-btn">🎲 NEW RANDOM TARGET</button>` : ""}
        </aside>

        <aside class="stat-score-col" aria-label="Power scores">
          ${currentTotal > 0 || statState.complete || statState.tallying ? `
            <div class="score-tile">
              <div class="score-big ${statState.tallying ? "bump" : ""}">${currentTotal}</div>
              <div class="score-ribbon yours">YOUR POWER</div>
            </div>` : ""}
          <div class="score-tile">
            <div class="score-big">${t.threatLevel}</div>
            <div class="score-ribbon threat">THREAT LEVEL</div>
          </div>
        </aside>
      </div>
    </section>
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-stat-slot]").forEach((btn) => {
    btn.addEventListener("click", () => placeStatCard(btn.dataset.statSlot as StatKey));
  });
  document.getElementById("statRerollBtn")?.addEventListener("click", rerollStatCard);
  document.getElementById("statPlayAgain")?.addEventListener("click", () => startNewStatGame(true));
  document.getElementById("swapTargetBtn")?.addEventListener("click", swapStatTarget);
}

function renderKPMode(): void {
  const nextIdx = getNextOpenKPSlot();
  const isKillPhase = nextIdx !== -1 && nextIdx < 5;

  const renderKPSlot = (idx: number) => {
    const char = kpState.slots[idx];
    const isKill = idx < 5;
    const isNext = kpState.subMode === "roulette" && idx === nextIdx;
    const isPickable = kpState.subMode === "blind" && !char && !kpState.spinning && !kpState.complete;
    const slam = kpState.justSlammedIdx === idx ? "slam" : "";
    return `
      <div class="kp-slot-row">
        <span class="kp-num ${isKill ? "kill" : "protect"}">${idx + 1}</span>
        <button
          type="button"
          class="kp-slot ${char ? "filled" : ""} ${isNext ? "active-target" : ""} ${isPickable ? "pickable" : ""} ${slam}"
          data-kp-slot="${idx}"
          ${!isPickable ? "disabled" : ""}
          aria-label="Slot ${idx + 1} (${isKill ? "Kill Me" : "Protect Me"}): ${char ? char.name : "empty"}"
        >
          ${char ? `<img src="${char.portrait}" alt="${char.name}" />` : `<span class="kp-slot-num-inside">${idx + 1}</span>`}
        </button>
        ${char ? `<span class="kp-mini-name">${char.name}</span>` : ""}
      </div>`;
  };

  let rightStageHTML = "";
  if (kpState.complete) {
    const { killPower, protectPower, topKiller, topProtector } = computeKPScores();
    const diff = protectPower - killPower;
    const survived = diff >= 0;
    const verdict =
      diff >= 35 ? "YOU SURVIVED!" :
      diff >= 0 ? "BARELY MADE IT!" :
      "YOU'RE COOKED!";
    const total = killPower + protectPower || 1;
    const killPct = Math.round((killPower / total) * 100);
    const protectPct = 100 - killPct;

    rightStageHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${survived ? "" : "defeat"}">${verdict}</div>
      </div>
      <div class="kp-verdict-box">
        <div class="kp-clash-meter">
          <div class="kp-bar-nums">
            <span style="color:#fca5a5">KILL ME: ${killPower}</span>
            <span style="color:#7dd3fc">PROTECT ME: ${protectPower}</span>
          </div>
          <div class="kp-bar-track">
            <div class="kp-bar-kill" style="inline-size:${killPct}%"></div>
            <div class="kp-bar-protect" style="inline-size:${protectPct}%"></div>
          </div>
        </div>
        <div class="kp-mvp-row">
          <div class="kp-mvp-pill">
            <span>BIGGEST THREAT</span>
            <strong>${topKiller?.name ?? "—"} (${topKiller?.overall ?? 0})</strong>
          </div>
          <div class="kp-mvp-pill">
            <span>MVP PROTECTOR</span>
            <strong>${topProtector?.name ?? "—"} (${topProtector?.overall ?? 0})</strong>
          </div>
        </div>
        <button type="button" id="kpPlayAgain" class="play-again-btn">↻ ROLL AGAIN!</button>
      </div>`;
  } else {
    const phaseLabel =
      kpState.subMode === "blind"
        ? "TAP ANY SLOT 1–5 (KILL) OR 6–10 (PROTECT)!"
        : isKillPhase
          ? `SLOT #${nextIdx + 1} — TRYING TO KILL YOU!`
          : `SLOT #${nextIdx + 1} — PROTECTING YOU!`;
    const curUniCls = kpState.current.universe === "DC" ? "dc" : kpState.current.universe === "ANIME" ? "anime" : "";

    rightStageHTML = `
      <div class="kp-submode-bar" role="group" aria-label="Filter style">
        <button type="button" class="submode-pill" data-kp-sub="roulette" aria-pressed="${kpState.subMode === "roulette"}">🎰 ROULETTE (1→10)</button>
        <button type="button" class="submode-pill" data-kp-sub="blind" aria-pressed="${kpState.subMode === "blind"}">🎯 BLIND PICK</button>
      </div>

      <div class="kp-phase-tag ${isKillPhase ? "kill" : "protect"}">${phaseLabel}</div>

      <div id="kp-roulette-card" class="kp-roulette-card ${kpState.spinning ? "spinning" : ""}" role="button" tabindex="0" aria-label="Stop roulette card">
        <img id="kp-card-img" src="${kpState.current.portrait}" alt="${kpState.current.name}" />
        <span id="kp-card-uni" class="uni-badge ${curUniCls}">${kpState.current.universe}</span>
        <div id="kp-card-name" class="card-nameplate">${kpState.current.name}</div>
      </div>

      ${kpState.subMode === "roulette" ? `
        <div class="kp-controls">
          <button type="button" id="kpStopBtn" class="comic-cta ${isKillPhase ? "danger" : ""}" ${!kpState.spinning ? "disabled" : ""}>
            ✋ STOP! (SLOT #${nextIdx + 1})
          </button>
          <button type="button" id="kpAutoBtn" class="comic-cta secondary">
            ${kpState.autoRunning ? "⏸ PAUSE AUTO" : "⚡ AUTO FILTER"}
          </button>
        </div>` : `
        <div class="action-ribbon">PICK A SLOT ON THE LEFT!</div>`}
    `;
  }

  stageMount.innerHTML = `
    <section class="kp-game" aria-label="Kill Me or Protect Me Filter Game">
      <div class="kp-ladder" aria-label="Slots 1 to 10">
        ${[0, 1, 2, 3, 4].map(renderKPSlot).join("")}
        <div class="kp-divider" aria-hidden="true">
          <span class="kp-divider-top">KILL ME ▲</span>
          <div class="kp-divider-beam"></div>
          <span class="kp-divider-bot">PROTECT ME ▼</span>
        </div>
        ${[5, 6, 7, 8, 9].map(renderKPSlot).join("")}
      </div>

      <div class="kp-stage">
        ${rightStageHTML}
      </div>
    </section>
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-kp-sub]").forEach((btn) => {
    btn.addEventListener("click", () => startNewKPGame(btn.dataset.kpSub as KPSubMode));
  });
  document.querySelectorAll<HTMLButtonElement>("[data-kp-slot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (kpState.subMode === "blind") {
        lockCurrentKPIntoSlot(Number(btn.dataset.kpSlot));
      }
    });
  });

  const stopAction = () => {
    if (kpState.subMode === "roulette" && kpState.spinning && !kpState.complete) {
      const idx = getNextOpenKPSlot();
      if (idx !== -1) lockCurrentKPIntoSlot(idx);
    }
  };
  document.getElementById("kpStopBtn")?.addEventListener("click", stopAction);
  document.getElementById("kp-roulette-card")?.addEventListener("click", stopAction);
  document.getElementById("kpAutoBtn")?.addEventListener("click", toggleKPAutoFilter);
  document.getElementById("kpPlayAgain")?.addEventListener("click", () => startNewKPGame(kpState.subMode));
}

function render(): void {
  if (activeMode === "stat") renderStatMode();
  else renderKPMode();
}

/* =========================================================
   MODE & UNIVERSE SWITCHING, CAM FILTER, SFX & SHORTCUTS
========================================================= */
function switchMode(mode: GameMode): void {
  if (activeMode === mode) return;
  activeMode = mode;
  window.clearTimeout(statSpinTimer);
  stopKPTimers();

  modeTabs.forEach((tab) => {
    const selected = tab.dataset.mode === mode;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });

  sound.tick(1.25);
  fx.boostSpeed(0.07);
  render();

  if (mode === "kp" && !kpState.complete && kpState.subMode === "roulette") {
    startKPRouletteLoop();
  }
}

function switchUniverse(uni: UniverseFilter): void {
  if (activeUniverse === uni) return;
  activeUniverse = uni;
  uniPills.forEach((pill) => {
    pill.setAttribute("aria-pressed", String(pill.dataset.universe === uni));
  });
  sound.reroll();
  fx.boostSpeed(0.09);
  const label = uni === "ALL" ? "ALL 150 (MARVEL + DC + ANIME)" : `${uni} (50 CHARACTERS)`;
  showToast(`Switched roster: ${label}`);
  if (activeMode === "stat") {
    startNewStatGame(true);
  } else {
    startNewKPGame(kpState.subMode);
  }
}

modeTabs.forEach((tab) => {
  tab.addEventListener("click", () => switchMode(tab.dataset.mode as GameMode));
});

uniPills.forEach((pill) => {
  pill.addEventListener("click", () => switchUniverse(pill.dataset.universe as UniverseFilter));
});

async function toggleCamFilter(): Promise<void> {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
    camVideo.srcObject = null;
    document.body.classList.remove("cam-active");
    fx.setCamActive(false);
    camToggleBtn.setAttribute("aria-pressed", "false");
    camToggleBtn.classList.remove("cam-live");
    showToast("Back to Comic Splash backdrop!");
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("Camera not available in this browser.");
    return;
  }

  try {
    camStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false,
    });
    camVideo.srcObject = camStream;
    await camVideo.play();
    document.body.classList.add("cam-active");
    fx.setCamActive(true);
    camToggleBtn.setAttribute("aria-pressed", "true");
    camToggleBtn.classList.add("cam-live");
    showToast("Live Cam Filter ON — tap CAM again to switch back!");
  } catch {
    showToast("Camera permission denied — staying on Comic Splash!");
  }
}

camToggleBtn.addEventListener("click", toggleCamFilter);

function syncSfxUI(): void {
  const muted = sound.isMuted();
  sfxToggleBtn.setAttribute("aria-pressed", String(!muted));
  sfxIcon.textContent = muted ? "🔇" : "🔊";
  sfxText.textContent = muted ? "MUTE" : "SFX";
}

sfxToggleBtn.addEventListener("click", () => {
  sound.toggleMute();
  syncSfxUI();
});
syncSfxUI();

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "m") {
    sound.toggleMute();
    syncSfxUI();
    return;
  }
  if (key === "1") {
    switchMode("stat");
    return;
  }
  if (key === "2") {
    switchMode("kp");
    return;
  }
  if (key === "r" && activeMode === "stat") {
    rerollStatCard();
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (activeMode === "stat" && statState.complete) {
      startNewStatGame(true);
    } else if (activeMode === "kp") {
      if (kpState.complete) {
        startNewKPGame(kpState.subMode);
      } else if (kpState.subMode === "roulette" && kpState.spinning) {
        const idx = getNextOpenKPSlot();
        if (idx !== -1) lockCurrentKPIntoSlot(idx);
      }
    }
  }
});

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

// Kick off initial round!
fx.setAccent(statState.target.accent);
render();
runStatRoulette(statState.current, 540);
