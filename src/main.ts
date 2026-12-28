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

type GameMode = "stat" | "kp" | "rank" | "squad" | "gauntlet";
type KPSubMode = "roulette" | "blind";

/* =========================================================
   STATE INTERFACES FOR ALL 5 GAME MODES
========================================================= */
interface StatSlotEntry {
  character: Character;
  score: number;
}

interface StatGameState {
  target: Character;
  targetThreat: number;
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
  slots: (Character | null)[];
  usedIds: Set<string>;
  current: Character;
  spinning: boolean;
  autoRunning: boolean;
  complete: boolean;
  justSlammedIdx: number | null;
}

interface BlindRankState {
  deck: Character[];
  current: Character;
  slots: (Character | null)[]; // 0 = #1 GOAT ... 4 = #5
  skipsLeft: number;
  spinning: boolean;
  complete: boolean;
  justSlammedIdx: number | null;
}

interface SquadRoleDef {
  id: "leader" | "muscle" | "speedster" | "mystic" | "wildcard";
  label: string;
  icon: string;
  scoreOf: (c: Character) => number;
}

const SQUAD_ROLES: SquadRoleDef[] = [
  { id: "leader", label: "LEADER", icon: "👑", scoreOf: (c) => c.stats.INTELLIGENCE + c.stats.COMBAT },
  { id: "muscle", label: "MUSCLE", icon: "💪", scoreOf: (c) => c.stats.STRENGTH + c.stats.POWER },
  { id: "speedster", label: "SPEEDSTER", icon: "⚡", scoreOf: (c) => c.stats.SPEED * 2 },
  { id: "mystic", label: "MYSTIC/TECH", icon: "✨", scoreOf: (c) => Math.max(c.stats.MAGIC, c.stats.TECH) * 2 },
  { id: "wildcard", label: "WILD CARD", icon: "🃏", scoreOf: (c) => Math.round(Math.max(...Object.values(c.stats)) * 2.05) },
];

interface SquadGameState {
  deck: Character[];
  current: Character;
  rerollsLeft: number;
  mySquad: (Character | null)[];
  rivalSquad: Character[];
  revealedCount: number; // 0..5 during clash reveal
  spinning: boolean;
  clashing: boolean;
  complete: boolean;
  justSlammedIdx: number | null;
}

type GauntletArena = { key: StatKey | "OVERALL"; label: string };
const GAUNTLET_ARENAS: GauntletArena[] = [
  { key: "STRENGTH", label: "STRENGTH CLASH" },
  { key: "SPEED", label: "SPEED RACE" },
  { key: "MAGIC", label: "MAGIC DUEL" },
  { key: "COMBAT", label: "COMBAT BRAWL" },
  { key: "TECH", label: "TECH SHOWDOWN" },
  { key: "INTELLIGENCE", label: "BRAIN BATTLE" },
  { key: "POWER", label: "RAW POWER" },
  { key: "OVERALL", label: "ALL-OUT BATTLE" },
];

interface GauntletState {
  champion: Character;
  challenger: Character;
  arena: GauntletArena;
  streak: number;
  bestStreak: number;
  swapsLeft: number;
  spinning: boolean;
  resolved: boolean;
  playerWon: boolean;
  champScore: number;
  foeScore: number;
}

/* =========================================================
   DOM & ENGINE SETUP
========================================================= */
const bgCanvas = document.getElementById("bg-canvas") as HTMLCanvasElement;
const fxCanvas = document.getElementById("fx-canvas") as HTMLCanvasElement;
const stageMount = document.getElementById("stage-mount") as HTMLElement;
const flashBanner = document.getElementById("flash-banner") as HTMLElement;
const toastEl = document.getElementById("toast") as HTMLElement;
const sfxToggleBtn = document.getElementById("sfxToggleBtn") as HTMLButtonElement;
const sfxIcon = document.getElementById("sfxIcon") as HTMLElement;
const sfxText = document.getElementById("sfxText") as HTMLElement;
const modeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".mode-tab"));
const uniPills = Array.from(document.querySelectorAll<HTMLButtonElement>(".uni-pill"));

const fx = new ComicFXEngine(bgCanvas, fxCanvas);

let activeMode: GameMode = "stat";
let activeUniverse: UniverseFilter = "ALL";
let activeTimer = 0;
let kpSpinTimer = 0;
let kpAutoTimer = 0;
let toastTimer = 0;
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

function clearAllTimers(): void {
  window.clearTimeout(activeTimer);
  window.clearInterval(kpSpinTimer);
  window.clearTimeout(kpAutoTimer);
  activeTimer = 0;
  kpSpinTimer = 0;
  kpAutoTimer = 0;
}

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2000);
}

function triggerFlashBanner(text: string): void {
  flashBanner.innerHTML = `<div class="flash-banner-inner">${text}</div>`;
  flashBanner.classList.remove("show");
  void flashBanner.offsetWidth;
  flashBanner.classList.add("show");
  window.setTimeout(() => flashBanner.classList.remove("show"), 1100);
}

function uniBadgeHTML(char: Character, idAttr = ""): string {
  const cls = char.universe === "DC" ? "dc" : char.universe === "ANIME" ? "anime" : "";
  return `<span ${idAttr ? `id="${idAttr}"` : ""} class="uni-badge ${cls}">${char.universe}</span>`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

function runCardSpin(
  imgId: string,
  nameId: string,
  uniId: string,
  frameId: string,
  finalChar: Character,
  modeGuard: GameMode,
  onDone: () => void,
  durationMs = 480
): void {
  window.clearTimeout(activeTimer);
  fx.boostSpeed(0.06);
  const pool = activePool();
  const start = performance.now();
  let step = 0;

  const tick = () => {
    const elapsed = performance.now() - start;
    if (elapsed >= durationMs || activeMode !== modeGuard) {
      sound.tick(1.45);
      onDone();
      const frame = document.getElementById(frameId);
      if (frame) {
        frame.classList.add("landed");
        window.setTimeout(() => frame.classList.remove("landed"), 360);
      }
      return;
    }
    const rand = pool[Math.floor(Math.random() * pool.length)];
    const img = document.getElementById(imgId) as HTMLImageElement | null;
    const name = document.getElementById(nameId);
    const uni = document.getElementById(uniId);
    if (img) img.src = rand.portrait;
    if (name) name.textContent = rand.name;
    if (uni) {
      uni.textContent = rand.universe;
      uni.className = `uni-badge ${rand.universe === "DC" ? "dc" : rand.universe === "ANIME" ? "anime" : ""}`;
    }
    sound.tick(0.82 + (elapsed / durationMs) * 0.52);
    step++;
    const delay = 42 + Math.pow(elapsed / durationMs, 2) * 90;
    activeTimer = window.setTimeout(tick, Math.min(delay, 125 + step));
  };
  tick();
}

/* =========================================================
   MODE 1: 7-STAT ROLL (REBALANCED SO VILLAINS ARE TOUGH!)
========================================================= */
let statState: StatGameState = createFreshStatState();

function computeTargetThreat(target: Character): number {
  // In ALL-150 crossover mode, players draft higher peaks across 3 universes, so add +4 challenge scaling
  const bonus = activeUniverse === "ALL" ? 4 : 0;
  return Math.min(132, target.threatLevel + bonus);
}

function createFreshStatState(): StatGameState {
  const shuffled = shuffle(activePool());
  const target = shuffled[0];
  const deck = shuffled.slice(1);
  const current = deck.shift()!;
  preloadChars([target, current, ...deck.slice(0, 10)]);
  return {
    target,
    targetThreat: computeTargetThreat(target),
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
  clearAllTimers();
  statState = createFreshStatState();
  fx.setAccent(statState.target.accent);
  render();
  if (withSpin) {
    statState.spinning = true;
    render();
    runCardSpin("stat-draw-img", "stat-draw-name", "stat-draw-uni", "stat-draw-frame", statState.current, "stat", () => {
      statState.spinning = false;
      render();
    });
  }
}

function rerollStatCard(): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.rerollsLeft <= 0) return;
  statState.rerollsLeft -= 1;
  const pool = activePool();
  const next = statState.deck.shift() ?? pool[Math.floor(Math.random() * pool.length)];
  statState.current = next;
  preloadChars([next, ...statState.deck.slice(0, 5)]);
  sound.reroll();

  const frame = document.getElementById("stat-draw-frame");
  if (frame) {
    const r = frame.getBoundingClientRect();
    fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, "#facc15", 0.9);
    fx.popWord(r.left + r.width / 2, r.top + 8, "REROLL!", "#facc15");
  }
  statState.spinning = true;
  render();
  runCardSpin("stat-draw-img", "stat-draw-name", "stat-draw-uni", "stat-draw-frame", next, "stat", () => {
    statState.spinning = false;
    render();
  }, 540);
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

  sound.lockIn(score / 20);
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
      score >= 7 ? "ZAP!" : "OOF!";
    const color = score >= 16 ? "#facc15" : score >= 11 ? "#38bdf8" : "#f87171";
    fx.burstImpact(cx, cy, color, score >= 16 ? 1.3 : 0.9);
    fx.popWord(cx, cy - 10, word, color, `+${score} ${statKey}`);
  }

  if (Object.keys(statState.slots).length >= STATS.length) {
    render();
    runStatTallyFinale();
  } else {
    const pool = activePool();
    const next = statState.deck.shift() ?? pool[Math.floor(Math.random() * pool.length)];
    statState.current = next;
    render();
    window.setTimeout(() => {
      statState.justSlammed = null;
      statState.spinning = true;
      render();
      runCardSpin("stat-draw-img", "stat-draw-name", "stat-draw-uni", "stat-draw-frame", next, "stat", () => {
        statState.spinning = false;
        render();
      }, 420);
    }, 100);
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
    await sleep(150);
  }

  statState.litSlot = null;
  statState.tallying = false;
  statState.complete = true;
  render();

  const won = runningTotal >= statState.targetThreat;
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
   MODE 2: KILL ME / PROTECT ME
========================================================= */
let kpState: KPGameState = createFreshKPState("roulette");

function createFreshKPState(subMode: KPSubMode): KPGameState {
  const pool = shuffle(activePool());
  preloadChars(pool, 14);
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
  clearAllTimers();
  kpState = createFreshKPState(subMode);
  render();
  if (activeMode === "kp") {
    if (subMode === "roulette") startKPRouletteLoop();
    else rollBlindKPChar();
  }
}

function startKPRouletteLoop(): void {
  clearAllTimers();
  if (kpState.complete || activeMode !== "kp") return;
  kpState.spinning = true;
  fx.boostSpeed(0.04);
  render();

  let ticks = 0;
  kpSpinTimer = window.setInterval(() => {
    if (activeMode !== "kp" || !kpState.spinning) {
      clearAllTimers();
      return;
    }
    const c = pickUnusedKPChar();
    kpState.current = c;
    const img = document.getElementById("kp-card-img") as HTMLImageElement | null;
    const label = document.getElementById("kp-card-name");
    const uni = document.getElementById("kp-card-uni");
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
  clearAllTimers();
  const target = pickUnusedKPChar();
  kpState.current = target;
  kpState.spinning = true;
  render();
  runCardSpin("kp-card-img", "kp-card-name", "kp-card-uni", "kp-roulette-card", target, "kp", () => {
    kpState.spinning = false;
    render();
  }, 380);
}

async function lockCurrentKPIntoSlot(slotIdx: number): Promise<void> {
  if (kpState.complete || kpState.slots[slotIdx] !== null) return;
  clearAllTimers();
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
    const word = isKill ? (chosen.overall >= 90 ? "UH OH!!" : "HUNTER!") : (chosen.overall >= 90 ? "CLUTCH!!" : "GUARD!");
    const color = isKill ? "#ef4444" : chosen.overall >= 90 ? "#facc15" : "#38bdf8";
    fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, color, chosen.overall >= 90 ? 1.2 : 0.8);
    fx.popWord(r.left + r.width / 2 + 24, r.top + r.height / 2, word, color, chosen.name);
  }
  render();

  const nextIdx = getNextOpenKPSlot();
  if (nextIdx === -1) {
    kpState.complete = true;
    kpState.autoRunning = false;
    await sleep(300);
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
    await sleep(800);
  } else {
    await sleep(200);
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
      }, 560);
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
      if (idx !== -1 && kpState.autoRunning && activeMode === "kp") lockCurrentKPIntoSlot(idx);
    }, 480);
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
   MODE 3: BLIND RANK 5 (1 = STRONGEST -> 5 = WEAKEST)
========================================================= */
let rankState: BlindRankState = createFreshRankState();

function createFreshRankState(): BlindRankState {
  const deck = shuffle(activePool());
  const current = deck.shift()!;
  preloadChars([current, ...deck.slice(0, 8)]);
  return {
    deck,
    current,
    slots: Array(5).fill(null),
    skipsLeft: 1,
    spinning: false,
    complete: false,
    justSlammedIdx: null,
  };
}

function startNewRankGame(withSpin = true): void {
  clearAllTimers();
  rankState = createFreshRankState();
  render();
  if (withSpin && activeMode === "rank") {
    rankState.spinning = true;
    render();
    runCardSpin("rank-draw-img", "rank-draw-name", "rank-draw-uni", "rank-draw-frame", rankState.current, "rank", () => {
      rankState.spinning = false;
      render();
    }, 440);
  }
}

function skipRankCard(): void {
  if (rankState.spinning || rankState.complete || rankState.skipsLeft <= 0) return;
  rankState.skipsLeft -= 1;
  const next = rankState.deck.shift() ?? activePool()[0];
  rankState.current = next;
  sound.reroll();
  const frame = document.getElementById("rank-draw-frame");
  if (frame) {
    const r = frame.getBoundingClientRect();
    fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, "#38bdf8", 0.9);
    fx.popWord(r.left + r.width / 2, r.top + 8, "SKIPPED!", "#38bdf8");
  }
  rankState.spinning = true;
  render();
  runCardSpin("rank-draw-img", "rank-draw-name", "rank-draw-uni", "rank-draw-frame", next, "rank", () => {
    rankState.spinning = false;
    render();
  }, 460);
}

async function placeBlindRank(idx: number): Promise<void> {
  if (rankState.spinning || rankState.complete || rankState.slots[idx] !== null) return;
  const char = rankState.current;
  const fromEl = document.getElementById("rank-draw-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-rank-slot="${idx}"]`);

  rankState.spinning = true;
  await fx.flyCard(fromEl, toEl, char.portrait);

  rankState.slots[idx] = char;
  rankState.justSlammedIdx = idx;
  rankState.spinning = false;
  sound.lockIn(0.75);
  fx.shakeStage(false);

  if (toEl) {
    const r = toEl.getBoundingClientRect();
    fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, "#facc15", 0.9);
    fx.popWord(r.left + r.width / 2, r.top + r.height / 2, `RANK #${idx + 1}!`, "#facc15");
  }

  if (rankState.slots.every((s) => s !== null)) {
    rankState.complete = true;
    render();
    const { accuracy } = computeRankAccuracy();
    fx.shakeStage(true);
    if (accuracy >= 70) {
      sound.victory();
      fx.victoryExplosion();
    } else {
      sound.defeat();
      fx.defeatShatter();
    }
  } else {
    const next = rankState.deck.shift() ?? activePool()[0];
    rankState.current = next;
    render();
    window.setTimeout(() => {
      rankState.justSlammedIdx = null;
      rankState.spinning = true;
      render();
      runCardSpin("rank-draw-img", "rank-draw-name", "rank-draw-uni", "rank-draw-frame", next, "rank", () => {
        rankState.spinning = false;
        render();
      }, 400);
    }, 90);
  }
}

function computeRankAccuracy() {
  const placed = rankState.slots.filter((c): c is Character => Boolean(c));
  const sorted = [...placed].sort((a, b) => b.overall - a.overall);
  let totalErr = 0;
  const trueRankMap = new Map<string, number>();
  sorted.forEach((c, i) => trueRankMap.set(c.id, i + 1));
  placed.forEach((c, i) => {
    const trueRank = trueRankMap.get(c.id) ?? i + 1;
    totalErr += Math.abs(i + 1 - trueRank);
  });
  // Max Manhattan error for 5 items is 12
  const accuracy = Math.max(0, Math.round(((12 - totalErr) / 12) * 100));
  return { accuracy, trueRankMap };
}

/* =========================================================
   MODE 4: SQUAD 5 (BUILD A 5-ROLE TEAM VS RIVAL SQUAD)
========================================================= */
let squadState: SquadGameState = createFreshSquadState();

function createFreshSquadState(): SquadGameState {
  const deck = shuffle(activePool());
  const rivalSquad = deck.splice(0, 5);
  const current = deck.shift()!;
  preloadChars([current, ...rivalSquad, ...deck.slice(0, 8)]);
  return {
    deck,
    current,
    rerollsLeft: 1,
    mySquad: Array(5).fill(null),
    rivalSquad,
    revealedCount: 0,
    spinning: false,
    clashing: false,
    complete: false,
    justSlammedIdx: null,
  };
}

function startNewSquadGame(withSpin = true): void {
  clearAllTimers();
  squadState = createFreshSquadState();
  render();
  if (withSpin && activeMode === "squad") {
    squadState.spinning = true;
    render();
    runCardSpin("squad-draw-img", "squad-draw-name", "squad-draw-uni", "squad-draw-frame", squadState.current, "squad", () => {
      squadState.spinning = false;
      render();
    }, 440);
  }
}

function rerollSquadCard(): void {
  if (squadState.spinning || squadState.clashing || squadState.complete || squadState.rerollsLeft <= 0) return;
  squadState.rerollsLeft -= 1;
  const next = squadState.deck.shift() ?? activePool()[0];
  squadState.current = next;
  sound.reroll();
  const frame = document.getElementById("squad-draw-frame");
  if (frame) {
    const r = frame.getBoundingClientRect();
    fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, "#facc15", 0.9);
    fx.popWord(r.left + r.width / 2, r.top + 8, "REROLL!", "#facc15");
  }
  squadState.spinning = true;
  render();
  runCardSpin("squad-draw-img", "squad-draw-name", "squad-draw-uni", "squad-draw-frame", next, "squad", () => {
    squadState.spinning = false;
    render();
  }, 460);
}

async function placeSquadRole(idx: number): Promise<void> {
  if (squadState.spinning || squadState.clashing || squadState.complete || squadState.mySquad[idx] !== null) return;
  const char = squadState.current;
  const role = SQUAD_ROLES[idx];
  const fromEl = document.getElementById("squad-draw-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-squad-slot="${idx}"]`);

  squadState.spinning = true;
  await fx.flyCard(fromEl, toEl, char.portrait);

  squadState.mySquad[idx] = char;
  squadState.justSlammedIdx = idx;
  squadState.spinning = false;
  const score = role.scoreOf(char);
  sound.lockIn(score / 40);
  fx.shakeStage(score >= 36);

  if (toEl) {
    const r = toEl.getBoundingClientRect();
    fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, score >= 34 ? "#facc15" : "#38bdf8", 0.95);
    fx.popWord(r.left + r.width / 2, r.top + r.height / 2, score >= 36 ? "ELITE!!" : "LOCKED!", "#facc15", `${score} PTS`);
  }

  if (squadState.mySquad.every((s) => s !== null)) {
    render();
    runSquadClashFinale();
  } else {
    const next = squadState.deck.shift() ?? activePool()[0];
    squadState.current = next;
    render();
    window.setTimeout(() => {
      squadState.justSlammedIdx = null;
      squadState.spinning = true;
      render();
      runCardSpin("squad-draw-img", "squad-draw-name", "squad-draw-uni", "squad-draw-frame", next, "squad", () => {
        squadState.spinning = false;
        render();
      }, 400);
    }, 90);
  }
}

async function runSquadClashFinale(): Promise<void> {
  squadState.clashing = true;
  squadState.revealedCount = 0;
  triggerFlashBanner("⚔️ RIVAL SQUAD AMBUSH! ⚔️");
  sound.switchSides();
  render();
  await sleep(650);

  let myWins = 0;
  for (let i = 0; i < 5; i++) {
    if (activeMode !== "squad") return;
    squadState.revealedCount = i + 1;
    const role = SQUAD_ROLES[i];
    const mine = role.scoreOf(squadState.mySquad[i]!);
    const foe = role.scoreOf(squadState.rivalSquad[i]);
    if (mine >= foe) myWins++;
    sound.tallyStep(i + 2);
    render();
    const slotEl = document.querySelector<HTMLElement>(`[data-squad-slot="${i}"]`);
    if (slotEl) {
      const r = slotEl.getBoundingClientRect();
      fx.burstImpact(r.left + r.width / 2, r.top + r.height / 2, mine >= foe ? "#22c55e" : "#ef4444", 0.85);
    }
    await sleep(310);
  }

  squadState.clashing = false;
  squadState.complete = true;
  render();
  fx.shakeStage(true);
  if (myWins >= 3) {
    sound.victory();
    fx.victoryExplosion();
  } else {
    sound.defeat();
    fx.defeatShatter();
  }
}

/* =========================================================
   MODE 5: SURVIVAL GAUNTLET (1v1 STREAK CLASH)
========================================================= */
function loadBestStreak(): number {
  try {
    return Number(localStorage.getItem("hero-roll-best-streak") || "0") || 0;
  } catch {
    return 0;
  }
}

function saveBestStreak(n: number): void {
  try {
    localStorage.setItem("hero-roll-best-streak", String(n));
  } catch {
    // ignore
  }
}

let gauntletState: GauntletState = createFreshGauntletState();

function pickArena(): GauntletArena {
  return GAUNTLET_ARENAS[Math.floor(Math.random() * GAUNTLET_ARENAS.length)];
}

function arenaScore(c: Character, arena: GauntletArena): number {
  if (arena.key === "OVERALL") return c.overall;
  return c.stats[arena.key] * 5;
}

function createFreshGauntletState(keepChamp?: Character, streak = 0, swapsLeft = 1): GauntletState {
  const pool = shuffle(activePool());
  const champion = keepChamp ?? pool[0];
  const challenger = pool.find((c) => c.id !== champion.id) ?? pool[1];
  preloadChars([champion, challenger, ...pool.slice(0, 6)]);
  return {
    champion,
    challenger,
    arena: pickArena(),
    streak,
    bestStreak: loadBestStreak(),
    swapsLeft,
    spinning: false,
    resolved: false,
    playerWon: false,
    champScore: 0,
    foeScore: 0,
  };
}

function startFreshGauntlet(withSpin = true): void {
  clearAllTimers();
  gauntletState = createFreshGauntletState();
  render();
  if (withSpin && activeMode === "gauntlet") {
    gauntletState.spinning = true;
    render();
    runCardSpin("g-foe-img", "g-foe-name", "g-foe-uni", "g-foe-card", gauntletState.challenger, "gauntlet", () => {
      gauntletState.spinning = false;
      render();
    }, 440);
  }
}

function swapGauntletChampion(): void {
  if (gauntletState.spinning || gauntletState.resolved || gauntletState.swapsLeft <= 0) return;
  gauntletState.swapsLeft -= 1;
  const pool = shuffle(activePool()).filter((c) => c.id !== gauntletState.champion.id && c.id !== gauntletState.challenger.id);
  const nextChamp = pool[0] ?? activePool()[0];
  gauntletState.champion = nextChamp;
  sound.reroll();
  gauntletState.spinning = true;
  render();
  runCardSpin("g-you-img", "g-you-name", "g-you-uni", "g-you-card", nextChamp, "gauntlet", () => {
    gauntletState.spinning = false;
    render();
  }, 460);
}

function fightGauntletRound(): void {
  if (gauntletState.spinning || gauntletState.resolved) return;
  const cs = arenaScore(gauntletState.champion, gauntletState.arena);
  const fs = arenaScore(gauntletState.challenger, gauntletState.arena);
  // Slight tie-breaker goes to higher overall, then player
  const playerWon = cs > fs || (cs === fs && gauntletState.champion.overall >= gauntletState.challenger.overall);

  gauntletState.champScore = cs;
  gauntletState.foeScore = fs;
  gauntletState.playerWon = playerWon;
  gauntletState.resolved = true;

  if (playerWon) {
    gauntletState.streak += 1;
    if (gauntletState.streak > gauntletState.bestStreak) {
      gauntletState.bestStreak = gauntletState.streak;
      saveBestStreak(gauntletState.bestStreak);
    }
    sound.victory();
    fx.victoryExplosion();
  } else {
    sound.defeat();
    fx.defeatShatter();
  }
  fx.shakeStage(true);
  const midX = window.innerWidth / 2;
  const midY = window.innerHeight * 0.46;
  fx.burstImpact(midX, midY, playerWon ? "#facc15" : "#ef4444", 1.35);
  fx.popWord(midX, midY - 14, playerWon ? "K.O.!!" : "DEFEATED!", playerWon ? "#facc15" : "#ef4444", `${cs} VS ${fs}`);
  render();
}

function nextGauntletChallenger(): void {
  if (!gauntletState.resolved || !gauntletState.playerWon) {
    startFreshGauntlet(true);
    return;
  }
  clearAllTimers();
  gauntletState = createFreshGauntletState(gauntletState.champion, gauntletState.streak, gauntletState.swapsLeft);
  gauntletState.spinning = true;
  render();
  runCardSpin("g-foe-img", "g-foe-name", "g-foe-uni", "g-foe-card", gauntletState.challenger, "gauntlet", () => {
    gauntletState.spinning = false;
    render();
  }, 440);
}

/* =========================================================
   RENDERERS FOR ALL 5 MODES
========================================================= */
function starburstSVG(colorA = "#facc15", colorB = "#fb923c"): string {
  const polys = Array.from({ length: 16 }, (_, i) => {
    const a = (i * 360) / 16;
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
  const won = currentTotal >= statState.targetThreat;
  const alignClass = t.alignment === "VILLAIN" ? "villain" : t.alignment === "ANTI-HERO" ? "anti-hero" : "";

  const renderSlot = (stat: (typeof STATS)[number]) => {
    const entry = statState.slots[stat.key];
    const lit = statState.litSlot === stat.key ? "tally-lit" : "";
    const slam = statState.justSlammed === stat.key ? "slam" : "";
    if (entry) {
      return `
        <div class="stat-cell">
          <span class="stat-caption">${stat.label}</span>
          <button type="button" class="stat-slot filled ${slam} ${lit}" data-stat-slot="${stat.key}" disabled>
            <img src="${entry.character.portrait}" alt="${entry.character.name}" />
            <span class="slot-score ${entry.score >= 17 ? "crit" : ""}">+${entry.score}</span>
            <span class="slot-name">${entry.character.name}</span>
          </button>
        </div>`;
    }
    return `
      <div class="stat-cell">
        <span class="stat-caption">${stat.label}</span>
        <button type="button" class="stat-slot open" data-stat-slot="${stat.key}" ${statState.spinning || statState.tallying || statState.complete ? "disabled" : ""}>
          <span class="slot-plus" aria-hidden="true">+</span>
        </button>
      </div>`;
  };

  let topHTML = "";
  if (statState.complete) {
    const margin = Math.abs(currentTotal - statState.targetThreat);
    topHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${won ? "" : "defeat"}">${won ? "VICTORY!" : "DEFEAT!"}</div>
        <div class="outcome-sub">${won ? `BEAT ${t.name} BY +${margin}` : `${t.name} WINS BY ${margin}`}</div>
        <button type="button" id="statPlayAgain" class="comic-cta">↻ ROLL AGAIN!</button>
      </div>`;
  } else if (statState.tallying) {
    topHTML = `<div class="outcome-banner"><div class="outcome-word" style="font-size:clamp(2rem,5.5dvh,3rem)">TALLYING...</div></div>`;
  } else {
    topHTML = `
      <div class="draw-zone">
        <div class="draw-row">
          <button type="button" id="statRerollBtn" class="reroll-btn" ${statState.rerollsLeft <= 0 || statState.spinning ? "disabled" : ""}>
            <span class="r-main">🎲 REROLL</span>
            <span class="r-sub">${statState.rerollsLeft} LEFT</span>
          </button>
          <div id="stat-draw-frame" class="draw-card-frame ${statState.spinning ? "spinning" : ""}">
            <img id="stat-draw-img" src="${statState.current.portrait}" alt="${statState.current.name}" />
            ${uniBadgeHTML(statState.current, "stat-draw-uni")}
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
          <div class="stat-row row-1">${STATS.filter((s) => s.row === 1).map(renderSlot).join("")}</div>
          <div class="stat-row row-2">${STATS.filter((s) => s.row === 2).map(renderSlot).join("")}</div>
        </div>
      </div>

      <div class="stat-bottom-mobile">
        <aside class="stat-target-col">
          <div class="target-starburst">
            ${starburstSVG("#facc15", t.accent)}
            <div class="target-card">
              <img src="${t.portrait}" alt="${t.name}" />
              <span class="alignment-tag ${alignClass}">${t.alignment}</span>
              ${uniBadgeHTML(t)}
            </div>
            <div class="target-nameplate">${t.name}</div>
          </div>
          ${filledCount === 0 && !statState.complete ? `<button type="button" id="swapTargetBtn" class="swap-target-btn">🎲 NEW TARGET</button>` : ""}
        </aside>

        <aside class="stat-score-col">
          ${currentTotal > 0 || statState.complete || statState.tallying ? `
            <div class="score-tile">
              <div class="score-big ${statState.tallying ? "bump" : ""}">${currentTotal}</div>
              <div class="score-ribbon yours">YOUR POWER</div>
            </div>` : ""}
          <div class="score-tile">
            <div class="score-big">${statState.targetThreat}</div>
            <div class="score-ribbon threat">THREAT LEVEL</div>
          </div>
        </aside>
      </div>
    </section>
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-stat-slot]").forEach((btn) =>
    btn.addEventListener("click", () => placeStatCard(btn.dataset.statSlot as StatKey))
  );
  document.getElementById("statRerollBtn")?.addEventListener("click", rerollStatCard);
  document.getElementById("statPlayAgain")?.addEventListener("click", () => startNewStatGame(true));
  document.getElementById("swapTargetBtn")?.addEventListener("click", () => {
    sound.reroll();
    startNewStatGame(true);
  });
}

function renderKPMode(): void {
  const nextIdx = getNextOpenKPSlot();
  const isKillPhase = nextIdx !== -1 && nextIdx < 5;

  const renderSlot = (idx: number) => {
    const char = kpState.slots[idx];
    const isKill = idx < 5;
    const isNext = kpState.subMode === "roulette" && idx === nextIdx;
    const isPickable = kpState.subMode === "blind" && !char && !kpState.spinning && !kpState.complete;
    const slam = kpState.justSlammedIdx === idx ? "slam" : "";
    return `
      <div class="kp-slot-row">
        <span class="kp-num ${isKill ? "kill" : "protect"}">${idx + 1}</span>
        <button type="button" class="kp-slot ${char ? "filled" : ""} ${isNext ? "active-target" : ""} ${isPickable ? "pickable" : ""} ${slam}" data-kp-slot="${idx}" ${!isPickable ? "disabled" : ""}>
          ${char ? `<img src="${char.portrait}" alt="${char.name}" />` : `<span class="kp-slot-num-inside">${idx + 1}</span>`}
        </button>
        ${char ? `<span class="kp-mini-name">${char.name}</span>` : ""}
      </div>`;
  };

  let rightHTML = "";
  if (kpState.complete) {
    const { killPower, protectPower, topKiller, topProtector } = computeKPScores();
    const diff = protectPower - killPower;
    const survived = diff >= 0;
    const verdict = diff >= 35 ? "YOU SURVIVED!" : diff >= 0 ? "BARELY MADE IT!" : "YOU'RE COOKED!";
    const total = killPower + protectPower || 1;
    const killPct = Math.round((killPower / total) * 100);

    rightHTML = `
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
            <div class="kp-bar-protect" style="inline-size:${100 - killPct}%"></div>
          </div>
        </div>
        <div class="kp-mvp-row">
          <div class="kp-mvp-pill"><span>BIGGEST THREAT</span><strong>${topKiller?.name ?? "—"} (${topKiller?.overall ?? 0})</strong></div>
          <div class="kp-mvp-pill"><span>MVP PROTECTOR</span><strong>${topProtector?.name ?? "—"} (${topProtector?.overall ?? 0})</strong></div>
        </div>
        <button type="button" id="kpPlayAgain" class="comic-cta">↻ ROLL AGAIN!</button>
      </div>`;
  } else {
    const phaseLabel =
      kpState.subMode === "blind"
        ? "TAP ANY SLOT 1–5 (KILL) OR 6–10 (PROTECT)!"
        : isKillPhase
          ? `SLOT #${nextIdx + 1} — TRYING TO KILL YOU!`
          : `SLOT #${nextIdx + 1} — PROTECTING YOU!`;
    rightHTML = `
      <div class="kp-submode-bar">
        <button type="button" class="submode-pill" data-kp-sub="roulette" aria-pressed="${kpState.subMode === "roulette"}">🎰 ROULETTE (1→10)</button>
        <button type="button" class="submode-pill" data-kp-sub="blind" aria-pressed="${kpState.subMode === "blind"}">🎯 BLIND PICK</button>
      </div>
      <div class="kp-phase-tag ${isKillPhase ? "kill" : "protect"}">${phaseLabel}</div>
      <div id="kp-roulette-card" class="kp-roulette-card ${kpState.spinning ? "spinning" : ""}" role="button" tabindex="0">
        <img id="kp-card-img" src="${kpState.current.portrait}" alt="${kpState.current.name}" />
        ${uniBadgeHTML(kpState.current, "kp-card-uni")}
        <div id="kp-card-name" class="card-nameplate">${kpState.current.name}</div>
      </div>
      ${kpState.subMode === "roulette" ? `
        <div class="kp-controls">
          <button type="button" id="kpStopBtn" class="comic-cta ${isKillPhase ? "danger" : "blue"}" ${!kpState.spinning ? "disabled" : ""}>
            ✋ STOP! (SLOT #${nextIdx + 1})
          </button>
          <button type="button" id="kpAutoBtn" class="comic-cta secondary">
            ${kpState.autoRunning ? "⏸ PAUSE AUTO" : "⚡ AUTO FILTER"}
          </button>
        </div>` : `<div class="action-ribbon">TAP A NUMBER ON THE LEFT!</div>`}
    `;
  }

  stageMount.innerHTML = `
    <section class="kp-game" aria-label="Kill Me or Protect Me">
      <div class="kp-ladder">
        ${[0, 1, 2, 3, 4].map(renderSlot).join("")}
        <div class="kp-divider" aria-hidden="true">
          <span class="kp-divider-top">KILL ME ▲</span>
          <div class="kp-divider-beam"></div>
          <span class="kp-divider-bot">PROTECT ME ▼</span>
        </div>
        ${[5, 6, 7, 8, 9].map(renderSlot).join("")}
      </div>
      <div class="kp-stage">${rightHTML}</div>
    </section>
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-kp-sub]").forEach((btn) =>
    btn.addEventListener("click", () => startNewKPGame(btn.dataset.kpSub as KPSubMode))
  );
  document.querySelectorAll<HTMLButtonElement>("[data-kp-slot]").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (kpState.subMode === "blind") lockCurrentKPIntoSlot(Number(btn.dataset.kpSlot));
    })
  );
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

function renderRankMode(): void {
  const { accuracy, trueRankMap } = rankState.complete ? computeRankAccuracy() : { accuracy: 0, trueRankMap: new Map<string, number>() };
  const medals = ["1", "2", "3", "4", "5"];
  const rankLabels = ["GOAT (#1)", "ELITE (#2)", "SOLID (#3)", "MID (#4)", "WEAKEST (#5)"];

  const ladderHTML = [0, 1, 2, 3, 4]
    .map((idx) => {
      const c = rankState.slots[idx];
      const slam = rankState.justSlammedIdx === idx ? "slam" : "";
      if (c) {
        let pillHTML = "";
        if (rankState.complete) {
          const trueR = trueRankMap.get(c.id) ?? idx + 1;
          const diff = Math.abs(trueR - (idx + 1));
          const cls = diff === 0 ? "exact" : diff === 1 ? "close" : "miss";
          pillHTML = `<span class="rank-verdict-pill ${cls}">TRUE #${trueR} · ${c.overall}</span>`;
        }
        return `
          <button type="button" class="rank-slot-btn filled ${slam}" data-rank-slot="${idx}" disabled>
            <span class="rank-medal r${idx + 1}">#${medals[idx]}</span>
            <img class="rank-thumb" src="${c.portrait}" alt="${c.name}" />
            <div class="rank-slot-info">
              <span class="rank-slot-title">${c.name}</span>
              <span class="rank-slot-sub">${c.universe} · ${c.alignment}</span>
            </div>
            ${pillHTML}
          </button>`;
      }
      return `
        <button type="button" class="rank-slot-btn open" data-rank-slot="${idx}" ${rankState.spinning || rankState.complete ? "disabled" : ""}>
          <span class="rank-medal r${idx + 1}">#${medals[idx]}</span>
          <div class="rank-slot-info">
            <span class="rank-slot-title">${rankLabels[idx]}</span>
            <span class="rank-slot-sub">TAP TO LOCK ${rankState.current.name} HERE</span>
          </div>
        </button>`;
    })
    .join("");

  let rightHTML = "";
  if (rankState.complete) {
    const title =
      accuracy >= 92 ? "S-TIER ORACLE!" :
      accuracy >= 70 ? "SHARP EYE!" :
      accuracy >= 45 ? "DECENT CALL!" : "PURE CHAOS!";
    rightHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${accuracy < 50 ? "defeat" : ""}">${title}</div>
        <div class="outcome-sub">BLIND RANK ACCURACY: ${accuracy}%</div>
        <button type="button" id="rankPlayAgain" class="comic-cta">↻ BLIND RANK AGAIN!</button>
      </div>`;
  } else {
    rightHTML = `
      <div id="rank-draw-frame" class="kp-roulette-card rank-draw-card ${rankState.spinning ? "spinning" : ""}" style="cursor:default">
        <img id="rank-draw-img" src="${rankState.current.portrait}" alt="${rankState.current.name}" />
        ${uniBadgeHTML(rankState.current, "rank-draw-uni")}
        <div id="rank-draw-name" class="card-nameplate">${rankState.current.name}</div>
      </div>
      <div class="rank-right-meta">
        <div class="action-ribbon rank-ribbon">BLIND RANK 1 (STRONGEST) → 5 (WEAKEST)</div>
        <button type="button" id="rankSkipBtn" class="comic-cta secondary rank-skip-btn" ${rankState.skipsLeft <= 0 || rankState.spinning ? "disabled" : ""}>
          ⏭️ SKIP (${rankState.skipsLeft} LEFT)
        </button>
      </div>`;
  }

  stageMount.innerHTML = `
    <section class="rank-game" aria-label="Blind Rank 5">
      <div class="rank-ladder">${ladderHTML}</div>
      <div class="rank-right">${rightHTML}</div>
    </section>
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-rank-slot]").forEach((btn) =>
    btn.addEventListener("click", () => placeBlindRank(Number(btn.dataset.rankSlot)))
  );
  document.getElementById("rankSkipBtn")?.addEventListener("click", skipRankCard);
  document.getElementById("rankPlayAgain")?.addEventListener("click", () => startNewRankGame(true));
}

function renderSquadMode(): void {
  const filledCount = squadState.mySquad.filter(Boolean).length;
  let myWins = 0;
  let foeWins = 0;

  const colsHTML = SQUAD_ROLES.map((role, idx) => {
    const mine = squadState.mySquad[idx];
    const rival = squadState.rivalSquad[idx];
    const revealed = idx < squadState.revealedCount;
    const myScore = mine ? role.scoreOf(mine) : 0;
    const rivalScore = role.scoreOf(rival);
    let outcomeCls = "";
    if (revealed && mine) {
      if (myScore >= rivalScore) {
        myWins++;
        outcomeCls = "win";
      } else {
        foeWins++;
        outcomeCls = "lose";
      }
    }
    const slam = squadState.justSlammedIdx === idx ? "slam" : "";
    return `
      <div class="squad-col">
        <span class="role-header">${role.icon} ${role.label}</span>
        <button type="button" class="squad-card-btn ${mine ? "filled" : "open"} ${outcomeCls} ${slam}" data-squad-slot="${idx}" ${mine || squadState.spinning || squadState.clashing || squadState.complete ? "disabled" : ""}>
          ${mine ? `
            <img src="${mine.portrait}" alt="${mine.name}" />
            <span class="slot-score ${myScore >= 36 ? "crit" : ""}">${myScore}</span>
            <span class="slot-name">${mine.name}</span>` : `<span class="slot-plus">+</span>`}
        </button>
        ${revealed ? `
          <span class="vs-chip ${outcomeCls}">${outcomeCls === "win" ? "WIN!" : "LOSS"}</span>
          <div class="rival-mini-card">
            <img src="${rival.portrait}" alt="${rival.name}" />
            <div class="rival-mini-meta">
              <strong>${rival.name}</strong>
              <span>${rivalScore} PTS</span>
            </div>
          </div>` : ""}
      </div>`;
  }).join("");

  let topHTML = "";
  if (squadState.complete) {
    const won = myWins >= 3;
    topHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${won ? "" : "defeat"}">${won ? "SQUAD VICTORY!" : "OUTCLASSED!"}</div>
        <div class="outcome-sub">YOUR SQUAD ${myWins} – ${foeWins} RIVAL SQUAD</div>
        <button type="button" id="squadPlayAgain" class="comic-cta">↻ DRAFT NEW SQUAD!</button>
      </div>`;
  } else if (squadState.clashing) {
    topHTML = `<div class="outcome-banner"><div class="outcome-word" style="font-size:clamp(2rem,5.5dvh,3rem)">SQUAD CLASH! ${myWins} – ${foeWins}</div></div>`;
  } else {
    topHTML = `
      <div class="draw-zone">
        <div class="draw-row">
          <button type="button" id="squadRerollBtn" class="reroll-btn" ${squadState.rerollsLeft <= 0 || squadState.spinning ? "disabled" : ""}>
            <span class="r-main">🎲 REROLL</span>
            <span class="r-sub">${squadState.rerollsLeft} LEFT</span>
          </button>
          <div id="squad-draw-frame" class="draw-card-frame ${squadState.spinning ? "spinning" : ""}">
            <img id="squad-draw-img" src="${squadState.current.portrait}" alt="${squadState.current.name}" />
            ${uniBadgeHTML(squadState.current, "squad-draw-uni")}
            <div id="squad-draw-name" class="card-nameplate">${squadState.current.name}</div>
          </div>
        </div>
        <div class="action-ribbon">ASSIGN TO A SQUAD ROLE! (${filledCount}/5)</div>
      </div>`;
  }

  stageMount.innerHTML = `
    <section class="squad-game" aria-label="Build a 5-Role Squad">
      ${topHTML}
      <div class="squad-roles-row">${colsHTML}</div>
    </section>
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-squad-slot]").forEach((btn) =>
    btn.addEventListener("click", () => placeSquadRole(Number(btn.dataset.squadSlot)))
  );
  document.getElementById("squadRerollBtn")?.addEventListener("click", rerollSquadCard);
  document.getElementById("squadPlayAgain")?.addEventListener("click", () => startNewSquadGame(true));
}

function renderGauntletMode(): void {
  const g = gauntletState;
  const champCls = g.resolved ? (g.playerWon ? "winner" : "loser") : "";
  const foeCls = g.resolved ? (g.playerWon ? "loser" : "winner") : "";

  stageMount.innerHTML = `
    <section class="gauntlet-game" aria-label="Survival Gauntlet">
      <div class="gauntlet-top-bar">
        <span class="streak-badge">🔥 STREAK: ${g.streak}</span>
        <span class="arena-stat-banner">⚡ ${g.arena.label} ⚡</span>
        <span class="streak-badge best">👑 BEST: ${g.bestStreak}</span>
      </div>

      <div class="gauntlet-arena">
        <div class="fighter-side">
          <span class="fighter-role-tag you">YOUR FIGHTER</span>
          <div id="g-you-card" class="fighter-card ${g.spinning ? "spinning" : ""} ${champCls}">
            <img id="g-you-img" src="${g.champion.portrait}" alt="${g.champion.name}" />
            ${uniBadgeHTML(g.champion, "g-you-uni")}
            <div id="g-you-name" class="card-nameplate">${g.champion.name}</div>
          </div>
          ${g.resolved ? `<span class="fighter-score-pill">${g.champScore}</span>` : ""}
        </div>

        <div class="gauntlet-vs">VS</div>

        <div class="fighter-side">
          <span class="fighter-role-tag foe">CHALLENGER</span>
          <div id="g-foe-card" class="fighter-card ${g.spinning ? "spinning" : ""} ${foeCls}">
            <img id="g-foe-img" src="${g.challenger.portrait}" alt="${g.challenger.name}" />
            ${uniBadgeHTML(g.challenger, "g-foe-uni")}
            <div id="g-foe-name" class="card-nameplate">${g.challenger.name}</div>
          </div>
          ${g.resolved ? `<span class="fighter-score-pill">${g.foeScore}</span>` : ""}
        </div>
      </div>

      <div class="gauntlet-actions">
        ${g.resolved ? `
          <button type="button" id="gNextBtn" class="comic-cta ${g.playerWon ? "" : "danger"}">
            ${g.playerWon ? "⚡ NEXT CHALLENGER!" : "↻ NEW GAUNTLET RUN!"}
          </button>` : `
          <button type="button" id="gFightBtn" class="comic-cta danger" ${g.spinning ? "disabled" : ""}>
            ⚔️ FIGHT!
          </button>
          <button type="button" id="gSwapBtn" class="comic-cta secondary" ${g.swapsLeft <= 0 || g.spinning ? "disabled" : ""}>
            🔄 SWAP FIGHTER (${g.swapsLeft} LEFT)
          </button>`}
      </div>
    </section>
  `;

  document.getElementById("gFightBtn")?.addEventListener("click", fightGauntletRound);
  document.getElementById("gSwapBtn")?.addEventListener("click", swapGauntletChampion);
  document.getElementById("gNextBtn")?.addEventListener("click", nextGauntletChallenger);
}

function render(): void {
  if (activeMode === "stat") renderStatMode();
  else if (activeMode === "kp") renderKPMode();
  else if (activeMode === "rank") renderRankMode();
  else if (activeMode === "squad") renderSquadMode();
  else renderGauntletMode();
}

/* =========================================================
   NAVIGATION, UNIVERSE SWITCHING, SFX & SHORTCUTS
========================================================= */
function switchMode(mode: GameMode): void {
  if (activeMode === mode) return;
  activeMode = mode;
  clearAllTimers();

  modeTabs.forEach((tab) => {
    const selected = tab.dataset.mode === mode;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected) tab.scrollIntoView({ block: "nearest", inline: "nearest" });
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
  const label = uni === "ALL" ? "ALL 300 (MARVEL + DC + ANIME)" : `${uni} (100 CHARACTERS)`;
  showToast(`Roster: ${label}`);

  // Reset every mode cleanly to the newly selected universe pool
  statState = createFreshStatState();
  kpState = createFreshKPState(kpState.subMode);
  rankState = createFreshRankState();
  squadState = createFreshSquadState();
  gauntletState = createFreshGauntletState();

  if (activeMode === "stat") startNewStatGame(true);
  else if (activeMode === "kp") startNewKPGame(kpState.subMode);
  else if (activeMode === "rank") startNewRankGame(true);
  else if (activeMode === "squad") startNewSquadGame(true);
  else startFreshGauntlet(true);
}

modeTabs.forEach((tab) => tab.addEventListener("click", () => switchMode(tab.dataset.mode as GameMode)));
uniPills.forEach((pill) => pill.addEventListener("click", () => switchUniverse(pill.dataset.universe as UniverseFilter)));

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
  if (key === "1") return switchMode("stat");
  if (key === "2") return switchMode("kp");
  if (key === "3") return switchMode("rank");
  if (key === "4") return switchMode("squad");
  if (key === "5") return switchMode("gauntlet");
  if (key === "r") {
    if (activeMode === "stat") rerollStatCard();
    else if (activeMode === "rank") skipRankCard();
    else if (activeMode === "squad") rerollSquadCard();
    else if (activeMode === "gauntlet") swapGauntletChampion();
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (activeMode === "stat" && statState.complete) startNewStatGame(true);
    else if (activeMode === "kp") {
      if (kpState.complete) startNewKPGame(kpState.subMode);
      else if (kpState.subMode === "roulette" && kpState.spinning) {
        const idx = getNextOpenKPSlot();
        if (idx !== -1) lockCurrentKPIntoSlot(idx);
      }
    } else if (activeMode === "rank" && rankState.complete) startNewRankGame(true);
    else if (activeMode === "squad" && squadState.complete) startNewSquadGame(true);
    else if (activeMode === "gauntlet") {
      if (gauntletState.resolved) nextGauntletChallenger();
      else fightGauntletRound();
    }
  }
});

// Start initial round!
fx.setAccent(statState.target.accent);
startNewStatGame(true);
