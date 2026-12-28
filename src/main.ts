import "./styles.css";
import { ComicFXEngine } from "./fx";
import { ModalManager } from "./modals";
import { ExtraModesController } from "./modes/extraModes";
import {
  ALL_UNIVERSES,
  ROSTER,
  STATS,
  UNIVERSE_COUNTS,
  createRng,
  drawDeck,
  getPool,
  type Character,
  type RngFn,
  type StatKey,
  type Universe,
} from "./roster";
import { sound as rawSound } from "./sound";
import {
  getDailyIssueNumber,
  getTodayKey,
  loadHoloDex,
  loadRecords,
  loadSettings,
  loadUnlockedDex,
  saveHoloDex,
  saveRecords,
  saveSettings,
  saveUnlockedDex,
  type PlayerRecords,
} from "./storage";
import {
  GAME_MODES,
  UNIVERSE_META,
  type AppSettings,
  type Difficulty,
  type GameMode,
} from "./types";
import { copyToClipboard, escapeHTML, heroCardHTML, portraitImgHTML } from "./ui";

type KPSubMode = "roulette" | "blind";

interface TwoPlayerTracker {
  seed: string;
  turn: 1 | 2;
  handoff: boolean;
  p1Score: number;
  p1Label: string;
  p2Score: number | null;
  p2Label: string;
}

// =========================================================================
// BOOTSTRAP & GLOBAL STATE
// =========================================================================
const rawFx = new ComicFXEngine(
  document.getElementById("bg-canvas") as HTMLCanvasElement,
  document.getElementById("fx-canvas") as HTMLCanvasElement
);

const fx = {
  boostSpeed: (amt: number) => rawFx.boostSpeed(amt),
  burst: (x: number, y: number, color: string, count = 20) =>
    rawFx.burstImpact(x, y, color, Math.max(0.6, count / 22)),
  confetti: () => rawFx.victoryExplosion(),
  popWord: (x: number, y: number, word: string, color: string, sub?: string) =>
    rawFx.popWord(x, y, word, color, sub),
  shake: (heavy = false) => rawFx.shakeStage(heavy),
};

const sound = {
  syncMute: (enabled: boolean) => {
    if (rawSound.isMuted() === enabled) rawSound.toggleMute();
  },
  click: () => rawSound.tick(1.15),
  reroll: () => rawSound.reroll(),
  lock: (crit = false) => rawSound.lockIn(crit ? 0.98 : 0.65),
  tick: (idx = 0) => rawSound.tick(0.9 + (idx % 8) * 0.06),
  victory: () => rawSound.victory(),
  defeat: () => rawSound.defeat(),
};

let settings: AppSettings = loadSettings();
sound.syncMute(settings.sfxEnabled);

let unlockedDex: Set<string> = loadUnlockedDex();
let holoDex: Set<string> = loadHoloDex();
let records: PlayerRecords = loadRecords();

let activeMode: GameMode = "stat";
let activeSpinTimer: number | null = null;
let kpAutoInterval: number | null = null;
let kpClashTimer: number | null = null;
let toastTimer: number | null = null;
let flashTimer: number | null = null;

// Per-session 2-player state (used by 7-Stat Roll, Blind Rank, Stat Blind Rank, Squad 5)
let twoP: TwoPlayerTracker | null = null;
let sessionHoloIds = new Set<string>();

const stageMount = document.getElementById("stage-mount")!;
const universeBar = document.getElementById("universeBar")!;
const modeSwitcher = document.getElementById("modeSwitcher")!;
const catSummaryText = document.getElementById("catSummaryText")!;
const liveModeBadge = document.getElementById("liveModeBadge")!;
const flashBanner = document.getElementById("flash-banner")!;
const toastEl = document.getElementById("toast")!;

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2300);
}

function showFlashBanner(text: string): void {
  flashBanner.innerHTML = `<div class="flash-banner-inner">${escapeHTML(text)}</div>`;
  flashBanner.classList.remove("show");
  void flashBanner.offsetWidth;
  flashBanner.classList.add("show");
  if (flashTimer !== null) window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => flashBanner.classList.remove("show"), 1150);
}

function getSelectedPool(): Character[] {
  return getPool(settings.selectedUniverses);
}

function getRoundRng(salt: string): RngFn {
  if (settings.dailyMode) {
    const unis = settings.selectedUniverses.join(",");
    return createRng(`daily:${getTodayKey()}:${salt}:${unis}:${settings.difficulty}:${settings.rankSize}:${settings.statRankStat}`);
  }
  if (settings.twoPlayerMode && twoP) {
    return createRng(`2p:${twoP.seed}:${salt}`);
  }
  return Math.random;
}

function unlockCard(c: Character): boolean {
  let changed = false;
  if (!unlockedDex.has(c.id)) {
    unlockedDex.add(c.id);
    changed = true;
  }
  if (changed) saveUnlockedDex(unlockedDex);

  // 1-in-20 rare Holo Gold Foil pull!
  let pulledHolo = false;
  if (settings.holoEnabled && Math.random() < 0.05) {
    pulledHolo = true;
    sessionHoloIds.add(c.id);
    if (!holoDex.has(c.id)) {
      holoDex.add(c.id);
      saveHoloDex(holoDex);
    }
    fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.25, "✨ HOLO GOLD!", "#facc15", c.name);
  }
  return pulledHolo;
}

function isHoloCard(id: string): boolean {
  return settings.holoEnabled && sessionHoloIds.has(id);
}

async function shareScore(text: string): Promise<void> {
  const ok = await copyToClipboard(text);
  showToast(ok ? "📋 Score copied to clipboard!" : text);
}

function stopAllTimers(): void {
  if (activeSpinTimer !== null) {
    window.clearTimeout(activeSpinTimer);
    activeSpinTimer = null;
  }
  if (kpAutoInterval !== null) {
    window.clearInterval(kpAutoInterval);
    kpAutoInterval = null;
  }
  if (kpClashTimer !== null) {
    window.clearTimeout(kpClashTimer);
    kpClashTimer = null;
  }
  extraModes.stopTimers();
}

function flyCardTo(fromEl: HTMLElement | null, toEl: HTMLElement | null, char: Character): void {
  if (!fromEl || !toEl) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r1 = fromEl.getBoundingClientRect();
  const r2 = toEl.getBoundingClientRect();
  if (r1.width === 0 || r2.width === 0) return;

  const ghost = document.createElement("div");
  ghost.className = "flying-card-ghost";
  ghost.style.left = `${r1.left}px`;
  ghost.style.top = `${r1.top}px`;
  ghost.style.width = `${r1.width}px`;
  ghost.style.height = `${r1.height}px`;
  ghost.innerHTML = portraitImgHTML(char);
  document.body.appendChild(ghost);

  const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
  const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
  const scale = Math.max(0.28, r2.width / r1.width);

  const anim = ghost.animate(
    [
      { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 32}px) scale(${(1 + scale) * 0.52}) rotate(-9deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(4deg)`, opacity: 0.9 },
    ],
    { duration: 340, easing: "cubic-bezier(0.22, 1.12, 0.36, 1)", fill: "forwards" }
  );
  anim.onfinish = () => ghost.remove();
}

function runCardSpin(
  imgId: string,
  nameId: string,
  uniId: string,
  frameId: string,
  finalChar: Character,
  onDone: () => void
): void {
  if (activeSpinTimer !== null) window.clearTimeout(activeSpinTimer);
  const pool = getSelectedPool();
  const totalFlashes = 10;
  let step = 0;

  const tick = () => {
    const img = document.getElementById(imgId) as HTMLImageElement | null;
    const nameEl = document.getElementById(nameId);
    const uniEl = document.getElementById(uniId);
    const frame = document.getElementById(frameId);
    if (!img || !nameEl) {
      onDone();
      return;
    }

    if (step < totalFlashes) {
      const rnd = pool[Math.floor(Math.random() * pool.length)];
      img.src = rnd.portrait;
      img.classList.toggle("is-pokemon", rnd.universe === "POKEMON");
      nameEl.textContent = rnd.name;
      if (uniEl) {
        const meta = UNIVERSE_META[rnd.universe];
        uniEl.textContent = meta.label;
        uniEl.setAttribute("style", `--uni-bg:${meta.bg};--uni-fg:${meta.color}`);
      }
      sound.tick(step);
      step++;
      activeSpinTimer = window.setTimeout(tick, 38 + step * 7);
    } else {
      img.src = finalChar.portrait;
      img.classList.toggle("is-pokemon", finalChar.universe === "POKEMON");
      nameEl.textContent = finalChar.name;
      if (uniEl) {
        const meta = UNIVERSE_META[finalChar.universe];
        uniEl.textContent = meta.label;
        uniEl.setAttribute("style", `--uni-bg:${meta.bg};--uni-fg:${meta.color}`);
      }
      frame?.classList.remove("spinning");
      frame?.classList.add("snap-in");
      window.setTimeout(() => frame?.classList.remove("snap-in"), 340);
      sound.lock(false);
      activeSpinTimer = null;
      onDone();
    }
  };
  tick();
}

// =========================================================================
// EXTRA MODES CONTROLLER (5 NEW MODES)
// =========================================================================
const extraModes = new ExtraModesController({
  stageMount,
  getSettings: () => settings,
  getRng: getRoundRng,
  unlockCard,
  isHoloCard,
  sound,
  fx,
  showToast,
  showFlashBanner,
  recordHighScore: (key, score) => {
    if (score > records[key]) {
      records[key] = score;
      saveRecords(records);
    }
    return records[key];
  },
  getRecord: (key) => records[key],
  shareScore,
});

// =========================================================================
// MODALS MANAGER (SETTINGS, ALL CARDS & STATS DEX, MULTI-SELECT CATEGORIES)
// =========================================================================
const modals = new ModalManager({
  getSettings: () => settings,
  updateSettings: (patch, resetRound = false) => {
    settings = { ...settings, ...patch };
    sound.syncMute(settings.sfxEnabled);
    saveSettings(settings);
    renderHeaderBars();
    if (resetRound) {
      initTwoPForCurrentMode();
      restartActiveMode(true);
    } else {
      render();
    }
  },
  getUnlocked: () => unlockedDex,
  getHolos: () => holoDex,
  getRecords: () => records,
  resetProgress: () => {
    unlockedDex = new Set();
    holoDex = new Set();
    sessionHoloIds = new Set();
    records = { gauntletBest: 0, hiloBest: 0, fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
    saveUnlockedDex(unlockedDex);
    saveHoloDex(holoDex);
    saveRecords(records);
    showToast("Records & Card Dex cleared");
  },
  selectMode: (mode) => switchMode(mode),
  getActiveMode: () => activeMode,
});

function initTwoPForCurrentMode(): void {
  if (!settings.twoPlayerMode) {
    twoP = null;
    return;
  }
  twoP = {
    seed: `${Date.now()}-${Math.floor(Math.random() * 99999)}`,
    turn: 1,
    handoff: false,
    p1Score: 0,
    p1Label: "",
    p2Score: null,
    p2Label: "",
  };
}

// =========================================================================
// HEADER & MODE BAR RENDERING (MULTI-SELECT CATEGORIES + 11 MODES)
// =========================================================================
function renderHeaderBars(): void {
  const sel = new Set(settings.selectedUniverses);
  const totalCount = settings.selectedUniverses.reduce((s, u) => s + UNIVERSE_COUNTS[u], 0);
  const allOn = sel.size === ALL_UNIVERSES.length;

  catSummaryText.textContent = allOn
    ? `ALL · ${ROSTER.length.toLocaleString()}`
    : sel.size === 1
    ? `${UNIVERSE_META[settings.selectedUniverses[0]].label} · ${totalCount.toLocaleString()}`
    : `${sel.size} CATS · ${totalCount.toLocaleString()}`;

  if (settings.dailyMode) {
    liveModeBadge.textContent = `🔥 DAILY #${getDailyIssueNumber()}`;
    liveModeBadge.className = "live-mode-badge daily";
  } else if (settings.twoPlayerMode) {
    liveModeBadge.textContent = twoP ? `👥 2P · P${twoP.turn}` : "👥 2P";
    liveModeBadge.className = "live-mode-badge twop";
  } else {
    liveModeBadge.className = "live-mode-badge is-hidden";
  }

  universeBar.innerHTML = `
    <button type="button" class="uni-pill ${allOn ? "active" : ""}" data-uni-all="1" aria-pressed="${allOn}">
      ALL · ${ROSTER.length.toLocaleString()}
    </button>
    ${ALL_UNIVERSES.map((u) => {
      const m = UNIVERSE_META[u];
      const on = sel.has(u);
      return `<button type="button" class="uni-pill uni-cat-pill ${on ? "active" : ""}" data-uni="${u}" aria-pressed="${on}" style="--u-bg:${m.bg};--u-fg:${m.color}">${m.label}</button>`;
    }).join("")}
  `;

  universeBar.querySelector("[data-uni-all]")?.addEventListener("click", () => {
    settings.selectedUniverses = [...ALL_UNIVERSES];
    saveSettings(settings);
    sound.reroll();
    showToast(`All 6 categories active (${ROSTER.length.toLocaleString()} cards!)`);
    renderHeaderBars();
    initTwoPForCurrentMode();
    restartActiveMode(true);
  });

  universeBar.querySelectorAll<HTMLButtonElement>("[data-uni]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const u = btn.dataset.uni as Universe;
      const cur = new Set(settings.selectedUniverses);
      if (cur.size === ALL_UNIVERSES.length) {
        // First tap from ALL isolates that category for quick filtering; tapping more adds them!
        settings.selectedUniverses = [u];
      } else if (cur.has(u)) {
        if (cur.size === 1) {
          settings.selectedUniverses = [...ALL_UNIVERSES];
        } else {
          cur.delete(u);
          settings.selectedUniverses = ALL_UNIVERSES.filter((x) => cur.has(x));
        }
      } else {
        cur.add(u);
        settings.selectedUniverses = ALL_UNIVERSES.filter((x) => cur.has(x));
      }
      saveSettings(settings);
      sound.reroll();
      const cnt = settings.selectedUniverses.reduce((s, x) => s + UNIVERSE_COUNTS[x], 0);
      showToast(`Pool: ${settings.selectedUniverses.join(" + ")} (${cnt.toLocaleString()} cards)`);
      renderHeaderBars();
      initTwoPForCurrentMode();
      restartActiveMode(true);
    });
  });

  modeSwitcher.innerHTML = GAME_MODES.map(
    (m) => `
      <button type="button" role="tab" class="mode-tab" aria-selected="${m.id === activeMode}" data-mode="${m.id}">
        <span>${m.icon} ${m.label}</span>
        ${m.badge ? `<span class="tab-new-dot">${m.badge}</span>` : ""}
      </button>`
  ).join("");

  modeSwitcher.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((tab) => {
    tab.addEventListener("click", () => switchMode(tab.dataset.mode as GameMode));
  });

  // Scroll active tab into view smoothly on mobile
  const activeTab = modeSwitcher.querySelector<HTMLElement>('[aria-selected="true"]');
  activeTab?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
}

// =========================================================================
// MODE 1: 7-STAT ROLL (WITH DIFFICULTY TOGGLE + SYNERGY + 2P + DAILY)
// =========================================================================
interface StatGameState {
  target: Character;
  targetThreat: number;
  deck: Character[];
  current: Character;
  assigned: Partial<Record<StatKey, Character>>;
  rerollsLeft: number;
  spinning: boolean;
  tallying: boolean;
  complete: boolean;
  synergyBonus: number;
  synergyLabel: string;
  displayedScore: number;
  tallyActiveStat: StatKey | null;
  justSlammedStat: StatKey | null;
}

function computeThreat(target: Character, diff: Difficulty): number {
  const multiBoost = settings.selectedUniverses.length >= 2 ? 4 : 0;
  const diffBoost = diff === "NIGHTMARE" ? 12 : diff === "HARD" ? 6 : 0;
  return target.threatLevel + multiBoost + diffBoost;
}

function createFreshStatState(): StatGameState {
  const rng = getRoundRng("stat");
  const deck = drawDeck(settings.selectedUniverses, 40, settings.balancedMix, rng);
  // Pick target based on Difficulty
  let targetPool = deck;
  if (settings.difficulty === "NIGHTMARE") {
    const titans = deck.filter((c) => c.overall >= 90);
    if (titans.length) targetPool = titans;
  } else if (settings.difficulty === "HARD") {
    const elites = deck.filter((c) => c.overall >= 82);
    if (elites.length) targetPool = elites;
  }
  const target = targetPool[Math.floor(rng() * targetPool.length)] ?? deck[0];
  const rest = deck.filter((c) => c.id !== target.id);
  const current = rest.pop()!;
  unlockCard(target);
  unlockCard(current);

  return {
    target,
    targetThreat: computeThreat(target, settings.difficulty),
    deck: rest,
    current,
    assigned: {},
    rerollsLeft: 1,
    spinning: false,
    tallying: false,
    complete: false,
    synergyBonus: 0,
    synergyLabel: "",
    displayedScore: 0,
    tallyActiveStat: null,
    justSlammedStat: null,
  };
}

let statState: StatGameState = createFreshStatState();

function startNewStatGame(animate = true): void {
  stopAllTimers();
  statState = createFreshStatState();
  if (animate) {
    statState.spinning = true;
    render();
    runCardSpin("stat-draw-img", "stat-draw-name", "stat-draw-uni", "stat-draw-frame", statState.current, () => {
      statState.spinning = false;
      render();
    });
  } else {
    render();
  }
}

function drawNextStatCard(): Character {
  if (statState.deck.length === 0) {
    const used = new Set<string>([statState.target.id, ...Object.values(statState.assigned).map((c) => c!.id)]);
    statState.deck = drawDeck(settings.selectedUniverses, 20, settings.balancedMix, Math.random, used);
  }
  const next = statState.deck.pop()!;
  unlockCard(next);
  return next;
}

function rerollStatCard(): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.rerollsLeft <= 0) return;
  statState.rerollsLeft--;
  statState.spinning = true;
  sound.reroll();
  fx.boostSpeed(0.12);
  const next = drawNextStatCard();
  statState.current = next;
  render();
  runCardSpin("stat-draw-img", "stat-draw-name", "stat-draw-uni", "stat-draw-frame", next, () => {
    statState.spinning = false;
    render();
  });
}

function lockStatSlot(stat: StatKey): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.assigned[stat]) return;
  const char = statState.current;
  const val = char.stats[stat];
  const fromEl = document.getElementById("stat-draw-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-stat-slot="${stat}"]`);
  flyCardTo(fromEl, toEl, char);

  statState.assigned[stat] = char;
  statState.justSlammedStat = stat;
  const isCrit = val >= 19;
  sound.lock(isCrit);
  fx.boostSpeed(isCrit ? 0.16 : 0.08);
  fx.shake(isCrit);

  if (toEl) {
    const r = toEl.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height / 2, isCrit ? "#facc15" : char.accent, isCrit ? 32 : 16);
    if (isCrit) fx.popWord(r.left + r.width / 2, r.top, "BOOM!", "#facc15", `+${val} ${stat.slice(0, 3)}`);
  }

  const filled = Object.keys(statState.assigned).length;
  if (filled === STATS.length) {
    statState.tallying = true;
    render();
    void runStatTally();
  } else {
    statState.current = drawNextStatCard();
    statState.spinning = true;
    render();
    window.setTimeout(() => {
      if (activeMode !== "stat") return;
      runCardSpin("stat-draw-img", "stat-draw-name", "stat-draw-uni", "stat-draw-frame", statState.current, () => {
        statState.spinning = false;
        statState.justSlammedStat = null;
        render();
      });
    }, 100);
  }
}

async function runStatTally(): Promise<void> {
  statState.displayedScore = 0;
  for (const s of STATS) {
    if (activeMode !== "stat") return;
    const c = statState.assigned[s.key];
    if (!c) continue;
    statState.tallyActiveStat = s.key;
    statState.displayedScore += c.stats[s.key];
    sound.tick(3);
    render();
    await sleep(170);
  }

  // Universe Synergy Bonus (+6 if 3+ picks share a universe!)
  const uniCounts: Partial<Record<Universe, number>> = {};
  Object.values(statState.assigned).forEach((c) => {
    if (c) uniCounts[c.universe] = (uniCounts[c.universe] ?? 0) + 1;
  });
  let synUni: Universe | null = null;
  for (const [u, cnt] of Object.entries(uniCounts)) {
    if ((cnt ?? 0) >= 3) {
      synUni = u as Universe;
      break;
    }
  }
  if (synUni) {
    statState.synergyBonus = 6;
    statState.synergyLabel = `${UNIVERSE_META[synUni].label} x${uniCounts[synUni]} SYNERGY (+6)`;
    statState.displayedScore += 6;
    fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.4, "⚡ SYNERGY +6!", "#38bdf8", statState.synergyLabel);
    await sleep(260);
  }

  statState.tallyActiveStat = null;
  statState.tallying = false;
  statState.complete = true;
  const won = statState.displayedScore >= statState.targetThreat;
  if (won) {
    sound.victory();
    fx.confetti();
    showFlashBanner(`${statState.target.name} DEFEATED!`);
  } else {
    sound.defeat();
    fx.shake(true);
    showFlashBanner(`${statState.target.name} WINS!`);
  }
  handleTwoPlayerCompletion(statState.displayedScore, `${statState.displayedScore} vs ${statState.targetThreat}`);
  render();
}

function renderStatMode(): void {
  if (renderTwoPHandoffIfNeeded(() => startNewStatGame(true))) return;

  const won = statState.displayedScore >= statState.targetThreat;
  const renderSlotRow = (row: 1 | 2) =>
    STATS.filter((s) => s.row === row)
      .map((s) => {
        const c = statState.assigned[s.key];
        const slam = statState.justSlammedStat === s.key ? "slam" : "";
        const lit = statState.tallyActiveStat === s.key ? "tally-lit" : "";
        return `
          <div class="stat-col">
            <div class="stat-col-label" style="--stat-c:${s.color}">${s.short}</div>
            <button
              type="button"
              class="stat-slot ${c ? "filled" : "open"} ${slam} ${lit}"
              data-stat-slot="${s.key}"
              ${c || statState.spinning || statState.tallying || statState.complete ? "disabled" : ""}
            >
              ${
                c
                  ? `<div class="slot-art${c.universe === "POKEMON" ? " poke-bg" : ""}">
                      ${portraitImgHTML(c)}
                      <span class="slot-score ${c.stats[s.key] >= 19 ? "crit" : ""}">${c.stats[s.key]}</span>
                    </div>
                    <div class="slot-footer-name">${escapeHTML(c.name)}</div>`
                  : `<span class="slot-plus">+</span><span class="slot-empty-lbl">${s.label}</span>`
              }
            </button>
          </div>`;
      })
      .join("");

  const centerAction = statState.complete
    ? `<div class="outcome-banner">
        <div class="outcome-word ${won ? "" : "defeat"}">${won ? "🏆 VICTORY!" : "💀 DEFEATED!"}</div>
        <div class="outcome-sub">${statState.displayedScore} vs ${statState.targetThreat}${statState.synergyLabel ? ` · ${statState.synergyLabel}` : ""}</div>
        ${renderTwoPResultPill()}
        <div class="extra-btn-row">
          <button type="button" id="statShareBtn" class="comic-cta secondary">📋 COPY</button>
          <button type="button" id="statPlayAgain" class="comic-cta">↻ PLAY AGAIN</button>
        </div>
      </div>`
    : `<div class="draw-dock-row">
        ${heroCardHTML(statState.current, {
          size: "lg",
          isHolo: isHoloCard(statState.current.id),
          spinning: statState.spinning,
          frameId: "stat-draw-frame",
          imgId: "stat-draw-img",
          nameId: "stat-draw-name",
          uniId: "stat-draw-uni",
        })}
        <div class="draw-dock-controls">
          <div class="diff-mini-bar" role="group" aria-label="Difficulty">
            ${(["NORMAL", "HARD", "NIGHTMARE"] as Difficulty[])
              .map(
                (d) => `<button type="button" class="diff-mini-btn diff-${d.toLowerCase()}" data-stat-diff="${d}" aria-pressed="${settings.difficulty === d}">${d === "NIGHTMARE" ? "🔥 NIGHTMARE" : d}</button>`
              )
              .join("")}
          </div>
          <div class="action-ribbon compact-ribbon">TAP A STAT SLOT BELOW!</div>
          <div class="dock-btn-pair">
            <button type="button" id="statRerollBtn" class="comic-btn-sm primary" ${statState.rerollsLeft <= 0 || statState.spinning || statState.tallying ? "disabled" : ""}>
              🎲 REROLL (${statState.rerollsLeft})
            </button>
            <button type="button" id="statSwapBossBtn" class="comic-btn-sm">
              🎯 NEW BOSS
            </button>
          </div>
        </div>
      </div>`;

  stageMount.innerHTML = `
    <section class="stat-game-v4" aria-label="7-Stat Roll">
      <div class="stat-top-bar">
        <div class="boss-compact">
          ${heroCardHTML(statState.target, {
            size: "md",
            topRightPill: `⚡ ${statState.targetThreat}`,
            subline: `BOSS · ${settings.difficulty}`,
          })}
        </div>
        <div class="stat-center-dock">${centerAction}</div>
        <div class="score-compact">
          <div class="score-tile">
            <span class="score-big">${statState.targetThreat}</span>
            <span class="score-ribbon threat">THREAT</span>
          </div>
          <div class="score-tile">
            <span class="score-big">${statState.displayedScore}</span>
            <span class="score-ribbon yours">YOURS</span>
          </div>
        </div>
      </div>

      <div class="stat-board-v4">
        <div class="stat-row row-4">${renderSlotRow(1)}</div>
        <div class="stat-row row-3">${renderSlotRow(2)}</div>
      </div>
    </section>
  `;

  stageMount.querySelectorAll<HTMLButtonElement>("[data-stat-slot]").forEach((btn) =>
    btn.addEventListener("click", () => lockStatSlot(btn.dataset.statSlot as StatKey))
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-stat-diff]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const d = btn.dataset.statDiff as Difficulty;
      if (d === settings.difficulty) return;
      settings.difficulty = d;
      saveSettings(settings);
      sound.click();
      showToast(`Difficulty: ${d}`);
      startNewStatGame(true);
    })
  );
  document.getElementById("statRerollBtn")?.addEventListener("click", rerollStatCard);
  document.getElementById("statSwapBossBtn")?.addEventListener("click", () => {
    sound.reroll();
    startNewStatGame(true);
  });
  document.getElementById("statPlayAgain")?.addEventListener("click", () => {
    initTwoPForCurrentMode();
    sound.reroll();
    startNewStatGame(true);
  });
  document.getElementById("statShareBtn")?.addEventListener("click", () => {
    const prefix = settings.dailyMode ? `Daily #${getDailyIssueNumber()} ` : "";
    void shareScore(
      `HERO ROLL ${prefix}⚡ 7-Stat Roll (${settings.difficulty}): ${won ? "VICTORY 🏆" : "DEFEAT 💀"} ${statState.displayedScore} vs ${statState.target.name} (${statState.targetThreat})`
    );
  });
}

// =========================================================================
// MODE 2: KILL / PROTECT (WITH ANIMATED BATTLE PLAY-BY-PLAY CLASH!)
// =========================================================================
interface KPPairResult {
  round: number;
  killer: Character;
  protector: Character;
  stat: StatKey;
  killScore: number;
  protScore: number;
  protectedWon: boolean;
}

interface KPGameState {
  subMode: KPSubMode;
  slots: (Character | null)[]; // 0..4 KILL, 5..9 PROTECT
  deck: Character[];
  current: Character;
  nextIdx: number;
  spinning: boolean;
  autoRunning: boolean;
  clashing: boolean;
  clashPairs: KPPairResult[];
  complete: boolean;
  justSlammedIdx: number;
}

function createFreshKPState(subMode: KPSubMode): KPGameState {
  const rng = getRoundRng("kp");
  const deck = drawDeck(settings.selectedUniverses, 32, settings.balancedMix, rng);
  const current = deck.pop()!;
  unlockCard(current);
  return {
    subMode,
    slots: Array(10).fill(null),
    deck,
    current,
    nextIdx: 0,
    spinning: false,
    autoRunning: false,
    clashing: false,
    clashPairs: [],
    complete: false,
    justSlammedIdx: -1,
  };
}

let kpState: KPGameState = createFreshKPState("roulette");

function startNewKPGame(subMode: KPSubMode): void {
  stopAllTimers();
  kpState = createFreshKPState(subMode);
  render();
  if (subMode === "roulette") startKPRouletteLoop();
}

function startKPRouletteLoop(): void {
  if (kpAutoInterval !== null) window.clearInterval(kpAutoInterval);
  const pool = getSelectedPool();
  kpAutoInterval = window.setInterval(() => {
    if (activeMode !== "kp" || kpState.subMode !== "roulette" || kpState.complete || kpState.clashing || kpState.spinning) {
      return;
    }
    const rnd = pool[Math.floor(Math.random() * pool.length)];
    kpState.current = rnd;
    const img = document.getElementById("kp-roulette-img") as HTMLImageElement | null;
    const nameEl = document.getElementById("kp-roulette-name");
    const uniEl = document.getElementById("kp-roulette-uni");
    if (img) {
      img.src = rnd.portrait;
      img.classList.toggle("is-pokemon", rnd.universe === "POKEMON");
    }
    if (nameEl) nameEl.textContent = rnd.name;
    if (uniEl) {
      const m = UNIVERSE_META[rnd.universe];
      uniEl.textContent = m.label;
      uniEl.setAttribute("style", `--uni-bg:${m.bg};--uni-fg:${m.color}`);
    }
  }, 95);
}

function pickUniqueKPChar(): Character {
  const used = new Set(kpState.slots.filter(Boolean).map((c) => c!.id));
  while (kpState.deck.length > 0) {
    const c = kpState.deck.pop()!;
    if (!used.has(c.id)) {
      unlockCard(c);
      return c;
    }
  }
  const fresh = drawDeck(settings.selectedUniverses, 10, settings.balancedMix, Math.random, used);
  const picked = fresh[0] ?? ROSTER[0];
  unlockCard(picked);
  return picked;
}

function beginKPPlayByPlayClash(): void {
  if (kpAutoInterval !== null) {
    window.clearInterval(kpAutoInterval);
    kpAutoInterval = null;
  }
  kpState.clashing = true;
  kpState.clashPairs = [];
  render();

  const statPool: StatKey[] = ["COMBAT", "POWER", "STRENGTH", "SPEED", "MAGIC"];
  const stepPair = (i: number) => {
    if (activeMode !== "kp") return;
    const killer = kpState.slots[i]!;
    const protector = kpState.slots[i + 5]!;
    const stat = statPool[i % statPool.length];
    const killScore = Math.round(killer.overall * 0.65 + killer.stats[stat] * 1.9);
    const protScore = Math.round(protector.overall * 0.65 + protector.stats[stat] * 1.9);
    const protectedWon = protScore >= killScore;

    kpState.clashPairs.push({ round: i + 1, killer, protector, stat, killScore, protScore, protectedWon });
    sound.lock(protectedWon);
    fx.shake(!protectedWon);
    fx.popWord(
      window.innerWidth * 0.5,
      window.innerHeight * 0.36,
      protectedWon ? `🛡️ PAIR ${i + 1}: SAVED!` : `💀 PAIR ${i + 1}: KO!`,
      protectedWon ? "#38bdf8" : "#ef4444",
      `${protector.name} vs ${killer.name}`
    );
    render();

    if (i < 4) {
      kpClashTimer = window.setTimeout(() => stepPair(i + 1), 780);
    } else {
      kpState.clashing = false;
      kpState.complete = true;
      const protWins = kpState.clashPairs.filter((p) => p.protectedWon).length;
      if (protWins >= 3) {
        sound.victory();
        fx.confetti();
        showFlashBanner(`🛡️ SURVIVED ${protWins}-to-${5 - protWins}!`);
      } else {
        sound.defeat();
        fx.shake(true);
        showFlashBanner(`💀 WIPED ${5 - protWins}-to-${protWins}!`);
      }
      render();
    }
  };

  kpClashTimer = window.setTimeout(() => stepPair(0), 420);
}

function lockNextKPRoulette(): void {
  if (kpState.complete || kpState.clashing || kpState.nextIdx >= 10) return;
  const idx = kpState.nextIdx;
  const chosen = pickUniqueKPChar();
  kpState.current = chosen;
  kpState.slots[idx] = chosen;
  kpState.justSlammedIdx = idx;
  kpState.nextIdx++;
  sound.lock(idx === 4 || idx === 9);
  fx.boostSpeed(0.1);

  if (kpState.nextIdx >= 10) {
    kpState.autoRunning = false;
    beginKPPlayByPlayClash();
  } else {
    render();
  }
}

async function runKPAutoFilter(): Promise<void> {
  if (kpState.autoRunning || kpState.complete || kpState.clashing) return;
  kpState.autoRunning = true;
  render();
  while (kpState.autoRunning && !kpState.complete && !kpState.clashing && activeMode === "kp") {
    lockNextKPRoulette();
    if (kpState.nextIdx >= 10) break;
    await sleep(340);
  }
  kpState.autoRunning = false;
}

function lockBlindKPSlot(idx: number): void {
  if (kpState.complete || kpState.clashing || kpState.spinning || kpState.slots[idx]) return;
  kpState.slots[idx] = kpState.current;
  kpState.justSlammedIdx = idx;
  sound.lock(false);
  fx.boostSpeed(0.08);
  const allFilled = kpState.slots.every(Boolean);
  if (allFilled) {
    beginKPPlayByPlayClash();
  } else {
    kpState.current = pickUniqueKPChar();
    kpState.spinning = true;
    render();
    window.setTimeout(() => {
      if (activeMode !== "kp") return;
      runCardSpin("kp-roulette-img", "kp-roulette-name", "kp-roulette-uni", "kp-roulette-frame", kpState.current, () => {
        kpState.spinning = false;
        render();
      });
    }, 80);
  }
}

function renderKPMode(): void {
  const renderSlot = (idx: number, side: "kill" | "protect") => {
    const c = kpState.slots[idx];
    const isActive = kpState.subMode === "roulette" && !kpState.complete && !kpState.clashing && kpState.nextIdx === idx;
    const pickable = kpState.subMode === "blind" && !c && !kpState.spinning && !kpState.complete && !kpState.clashing;
    const slam = kpState.justSlammedIdx === idx ? "slam" : "";
    return `
      <div class="kp-slot-row">
        <span class="kp-num ${side}">${idx + 1}</span>
        <button
          type="button"
          class="kp-slot ${c ? "filled" : ""} ${isActive ? "active-target" : ""} ${pickable ? "pickable" : ""} ${slam}"
          data-kp-slot="${idx}"
          ${pickable ? "" : "disabled"}
        >
          ${c ? portraitImgHTML(c) : `<span class="kp-slot-num-inside">${idx + 1}</span>`}
        </button>
        <span class="kp-mini-name">${c ? escapeHTML(c.name) : side === "kill" ? "Killer" : "Protector"}</span>
      </div>`;
  };

  const ladderHTML = `
    <div class="kp-ladder">
      ${[0, 1, 2, 3, 4].map((i) => renderSlot(i, "kill")).join("")}
      <div class="kp-divider">
        <div class="kp-divider-top">💀 TRYING TO KILL YOU</div>
        <div class="kp-divider-beam"></div>
        <div class="kp-divider-bot">🛡️ PROTECTING YOU</div>
      </div>
      ${[5, 6, 7, 8, 9].map((i) => renderSlot(i, "protect")).join("")}
    </div>`;

  let rightHTML = "";
  if (kpState.clashing || kpState.complete) {
    const protWins = kpState.clashPairs.filter((p) => p.protectedWon).length;
    const killWins = kpState.clashPairs.length - protWins;
    const survived = protWins >= 3;
    rightHTML = `
      <div class="kp-clash-panel">
        <div class="kp-clash-head">
          <span class="kp-score-pill kill">💀 KILLERS: ${killWins}</span>
          <span class="kp-clash-title">⚔️ 5v5 PLAY-BY-PLAY CLASH</span>
          <span class="kp-score-pill prot">🛡️ PROTECTORS: ${protWins}</span>
        </div>
        <div class="kp-pair-list">
          ${[0, 1, 2, 3, 4]
            .map((i) => {
              const p = kpState.clashPairs[i];
              if (!p) {
                return `<div class="kp-pair-row waiting"><span>ROUND ${i + 1}: #${i + 1} vs #${i + 6} — CLASHING...</span></div>`;
              }
              return `
                <div class="kp-pair-row ${p.protectedWon ? "prot-win" : "kill-win"}">
                  <div class="kp-pair-side">
                    <div class="kp-pair-img">${portraitImgHTML(p.killer)}</div>
                    <span class="kp-pair-name">${escapeHTML(p.killer.name)}</span>
                    <strong class="kp-pair-pts">${p.killScore}</strong>
                  </div>
                  <span class="kp-pair-badge ${p.protectedWon ? "prot" : "kill"}">${p.protectedWon ? "🛡️ SAVED" : "💀 KO!"}</span>
                  <div class="kp-pair-side right">
                    <strong class="kp-pair-pts">${p.protScore}</strong>
                    <span class="kp-pair-name">${escapeHTML(p.protector.name)}</span>
                    <div class="kp-pair-img">${portraitImgHTML(p.protector)}</div>
                  </div>
                </div>`;
            })
            .join("")}
        </div>
        ${
          kpState.complete
            ? `<div class="kp-final-bar">
                <div class="kp-final-verdict ${survived ? "win" : "lose"}">${survived ? "🛡️ YOU SURVIVED!" : "💀 ELIMINATED!"}</div>
                <div class="extra-btn-row">
                  <button type="button" id="kpShareBtn" class="comic-btn-sm">📋 COPY</button>
                  <button type="button" id="kpPlayAgainBtn" class="comic-btn-sm primary">↻ PLAY AGAIN</button>
                </div>
              </div>`
            : ""
        }
      </div>`;
  } else {
    const isKillPhase = kpState.subMode === "roulette" && kpState.nextIdx < 5;
    rightHTML = `
      <div class="kp-submode-bar" role="group" aria-label="Kill/Protect mode">
        <button type="button" class="submode-pill" data-kp-sub="roulette" aria-pressed="${kpState.subMode === "roulette"}">⚡ ROULETTE (1→10)</button>
        <button type="button" class="submode-pill" data-kp-sub="blind" aria-pressed="${kpState.subMode === "blind"}">🎯 BLIND PICK</button>
      </div>
      <div class="kp-phase-tag ${kpState.subMode === "blind" ? "protect" : isKillPhase ? "kill" : "protect"}">
        ${kpState.subMode === "blind" ? "TAP ANY OPEN SLOT 1–10 TO LOCK CARD!" : isKillPhase ? `SLOT #${kpState.nextIdx + 1} · TRYING TO KILL YOU!` : `SLOT #${kpState.nextIdx + 1} · PROTECTING YOU!`}
      </div>
      ${heroCardHTML(kpState.current, {
        size: "xl",
        isHolo: isHoloCard(kpState.current.id),
        spinning: kpState.subMode === "roulette" || kpState.spinning,
        frameId: "kp-roulette-frame",
        imgId: "kp-roulette-img",
        nameId: "kp-roulette-name",
        uniId: "kp-roulette-uni",
      })}
      ${
        kpState.subMode === "roulette"
          ? `<div class="kp-controls">
              <button type="button" id="kpLockBtn" class="comic-cta" ${kpState.autoRunning ? "disabled" : ""}>💥 LOCK #${kpState.nextIdx + 1}!</button>
              <button type="button" id="kpAutoBtn" class="comic-cta secondary" ${kpState.autoRunning ? "disabled" : ""}>🎬 AUTO FILTER</button>
            </div>`
          : ""
      }`;
  }

  stageMount.innerHTML = `
    <section class="kp-game" aria-label="Kill or Protect">
      ${ladderHTML}
      <div class="kp-stage">${rightHTML}</div>
    </section>
  `;

  stageMount.querySelectorAll<HTMLButtonElement>("[data-kp-sub]").forEach((b) =>
    b.addEventListener("click", () => {
      sound.click();
      startNewKPGame(b.dataset.kpSub as KPSubMode);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-kp-slot]").forEach((b) =>
    b.addEventListener("click", () => {
      if (kpState.subMode === "blind") lockBlindKPSlot(Number(b.dataset.kpSlot));
    })
  );
  document.getElementById("kpLockBtn")?.addEventListener("click", lockNextKPRoulette);
  document.getElementById("kp-roulette-frame")?.addEventListener("click", () => {
    if (kpState.subMode === "roulette" && !kpState.autoRunning) lockNextKPRoulette();
  });
  document.getElementById("kpAutoBtn")?.addEventListener("click", () => void runKPAutoFilter());
  document.getElementById("kpPlayAgainBtn")?.addEventListener("click", () => {
    sound.reroll();
    startNewKPGame(kpState.subMode);
  });
  document.getElementById("kpShareBtn")?.addEventListener("click", () => {
    const pw = kpState.clashPairs.filter((p) => p.protectedWon).length;
    void shareScore(`HERO ROLL 🛡️ Kill / Protect 5v5 Clash: ${pw >= 3 ? "SURVIVED 🛡️" : "WIPED 💀"} (${pw}-${5 - pw})`);
  });
}

// =========================================================================
// MODE 3 & MODE 4: BLIND RANK (5 OR 10) + STAT-SPECIFIC BLIND RANK (5 OR 10)
// =========================================================================
interface RankGameState {
  isStatMode: boolean;
  statKey: StatKey;
  size: 5 | 10;
  slots: (Character | null)[];
  deck: Character[];
  current: Character;
  skipsLeft: number;
  spinning: boolean;
  complete: boolean;
  justSlammedIdx: number;
}

function createFreshRankState(isStatMode: boolean): RankGameState {
  const size = settings.rankSize;
  const statKey = settings.statRankStat;
  const rng = getRoundRng(isStatMode ? `statrank-${statKey}-${size}` : `rank-${size}`);
  const deck = drawDeck(settings.selectedUniverses, size + 8, settings.balancedMix, rng);
  const current = deck.pop()!;
  unlockCard(current);
  return {
    isStatMode,
    statKey,
    size,
    slots: Array(size).fill(null),
    deck,
    current,
    skipsLeft: size === 10 ? 2 : 1,
    spinning: false,
    complete: false,
    justSlammedIdx: -1,
  };
}

let rankState: RankGameState = createFreshRankState(false);

function startNewRankGame(isStatMode: boolean, animate = true): void {
  stopAllTimers();
  rankState = createFreshRankState(isStatMode);
  if (animate) {
    rankState.spinning = true;
    render();
    runCardSpin("rank-draw-img", "rank-draw-name", "rank-draw-uni", "rank-draw-frame", rankState.current, () => {
      rankState.spinning = false;
      render();
    });
  } else {
    render();
  }
}

function rankValue(c: Character, st: RankGameState): number {
  return st.isStatMode ? c.stats[st.statKey] : c.overall;
}

function computeRankAccuracy(st: RankGameState): { accuracy: number; trueRankMap: Map<string, number> } {
  const chars = st.slots.filter((c): c is Character => Boolean(c));
  const sorted = [...chars].sort((a, b) => rankValue(b, st) - rankValue(a, st) || b.overall - a.overall);
  const trueRankMap = new Map<string, number>();
  sorted.forEach((c, idx) => trueRankMap.set(c.id, idx + 1));

  const maxErr = st.size === 10 ? 50 : 12;
  let totalErr = 0;
  st.slots.forEach((c, idx) => {
    if (!c) return;
    totalErr += Math.abs((trueRankMap.get(c.id) ?? idx + 1) - (idx + 1));
  });
  const accuracy = Math.max(0, Math.round((1 - totalErr / maxErr) * 100));
  return { accuracy, trueRankMap };
}

function placeBlindRank(idx: number): void {
  if (rankState.spinning || rankState.complete || rankState.slots[idx]) return;
  const char = rankState.current;
  const fromEl = document.getElementById("rank-draw-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-rank-slot="${idx}"]`);
  flyCardTo(fromEl, toEl, char);

  rankState.slots[idx] = char;
  rankState.justSlammedIdx = idx;
  sound.lock(idx === 0);
  fx.boostSpeed(0.08);

  if (rankState.slots.every(Boolean)) {
    rankState.complete = true;
    const { accuracy } = computeRankAccuracy(rankState);
    if (accuracy >= 70) {
      sound.victory();
      fx.confetti();
      showFlashBanner(`🏆 ${accuracy}% ACCURACY!`);
    } else {
      sound.defeat();
      fx.shake(true);
    }
    handleTwoPlayerCompletion(accuracy, `${accuracy}% accuracy`);
    render();
  } else {
    const next = rankState.deck.pop()!;
    unlockCard(next);
    rankState.current = next;
    rankState.spinning = true;
    render();
    window.setTimeout(() => {
      if (activeMode !== "rank" && activeMode !== "statrank") return;
      runCardSpin("rank-draw-img", "rank-draw-name", "rank-draw-uni", "rank-draw-frame", next, () => {
        rankState.spinning = false;
        rankState.justSlammedIdx = -1;
        render();
      });
    }, 90);
  }
}

function skipRankCard(): void {
  if (rankState.spinning || rankState.complete || rankState.skipsLeft <= 0) return;
  rankState.skipsLeft--;
  const next = rankState.deck.pop()!;
  unlockCard(next);
  rankState.current = next;
  rankState.spinning = true;
  sound.reroll();
  render();
  runCardSpin("rank-draw-img", "rank-draw-name", "rank-draw-uni", "rank-draw-frame", next, () => {
    rankState.spinning = false;
    render();
  });
}

function renderRankMode(): void {
  if (renderTwoPHandoffIfNeeded(() => startNewRankGame(rankState.isStatMode, true))) return;

  const { accuracy, trueRankMap } = rankState.complete
    ? computeRankAccuracy(rankState)
    : { accuracy: 0, trueRankMap: new Map<string, number>() };

  const statDef = STATS.find((x) => x.key === rankState.statKey)!;
  const isTen = rankState.size === 10;
  const rankLabels5 = ["GOAT (#1)", "ELITE (#2)", "SOLID (#3)", "MID (#4)", "WEAKEST (#5)"];

  const ladderHTML = Array.from({ length: rankState.size }, (_, idx) => {
    const c = rankState.slots[idx];
    const slam = rankState.justSlammedIdx === idx ? "slam" : "";
    const medalCls = idx < 5 ? `r${idx + 1}` : "rlow";
    if (c) {
      let pillHTML = "";
      if (rankState.complete) {
        const trueR = trueRankMap.get(c.id) ?? idx + 1;
        const diff = Math.abs(trueR - (idx + 1));
        const cls = diff === 0 ? "exact" : diff <= 1 ? "close" : "miss";
        const metric = rankState.isStatMode ? `${statDef.short} ${c.stats[rankState.statKey]}` : `OVR ${c.overall}`;
        pillHTML = `<span class="rank-verdict-pill ${cls}">#${trueR} · ${metric}</span>`;
      }
      return `
        <button type="button" class="rank-slot-btn filled ${isTen ? "compact-10" : ""} ${slam}" data-rank-slot="${idx}" disabled>
          <span class="rank-medal ${medalCls}">#${idx + 1}</span>
          <div class="rank-thumb-wrap${c.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(c, "", "rank-thumb")}</div>
          <div class="rank-slot-info">
            <span class="rank-slot-title">${escapeHTML(c.name)}</span>
            <span class="rank-slot-sub">${c.universe}</span>
          </div>
          ${pillHTML}
        </button>`;
    }
    return `
      <button type="button" class="rank-slot-btn open ${isTen ? "compact-10" : ""}" data-rank-slot="${idx}" ${rankState.spinning || rankState.complete ? "disabled" : ""}>
        <span class="rank-medal ${medalCls}">#${idx + 1}</span>
        <div class="rank-slot-info">
          <span class="rank-slot-title">${isTen ? `RANK #${idx + 1}` : rankLabels5[idx]}</span>
          <span class="rank-slot-sub">TAP TO LOCK ${escapeHTML(rankState.current.name)}</span>
        </div>
      </button>`;
  }).join("");

  const statSelectorHTML = rankState.isStatMode
    ? `<div class="statrank-pills" role="group" aria-label="Select ranking stat">
        ${STATS.map(
          (st) =>
            `<button type="button" class="sr-pill" data-sr-stat="${st.key}" aria-pressed="${rankState.statKey === st.key}" style="--sr-c:${st.color}">${st.short}</button>`
        ).join("")}
      </div>`
    : "";

  const sizeToggleHTML = `
    <div class="rank-size-bar" role="group" aria-label="Blind rank slot count">
      <button type="button" class="size-pill" data-rank-size="5" aria-pressed="${rankState.size === 5}">RANK 5</button>
      <button type="button" class="size-pill" data-rank-size="10" aria-pressed="${rankState.size === 10}">RANK 10</button>
    </div>`;

  const titleText = rankState.isStatMode
    ? `RANK BY ${statDef.label} (1 BEST → ${rankState.size} LOWEST)`
    : `BLIND RANK 1 (STRONGEST) → ${rankState.size} (WEAKEST)`;

  let rightHTML = "";
  if (rankState.complete) {
    const grade = accuracy >= 92 ? "S+" : accuracy >= 78 ? "A" : accuracy >= 60 ? "B" : accuracy >= 40 ? "C" : "F";
    rightHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${accuracy < 50 ? "defeat" : ""}">GRADE ${grade} · ${accuracy}%</div>
        <div class="outcome-sub">${rankState.isStatMode ? `${statDef.label} BLIND RANK ${rankState.size}` : `BLIND RANK ${rankState.size}`}</div>
        ${renderTwoPResultPill()}
        <div class="extra-btn-row">
          <button type="button" id="rankShareBtn" class="comic-cta secondary">📋 COPY</button>
          <button type="button" id="rankPlayAgain" class="comic-cta">↻ AGAIN</button>
        </div>
      </div>`;
  } else {
    rightHTML = `
      ${heroCardHTML(rankState.current, {
        size: isTen ? "md" : "lg",
        isHolo: isHoloCard(rankState.current.id),
        spinning: rankState.spinning,
        frameId: "rank-draw-frame",
        imgId: "rank-draw-img",
        nameId: "rank-draw-name",
        uniId: "rank-draw-uni",
      })}
      <div class="rank-right-meta">
        ${sizeToggleHTML}
        ${statSelectorHTML}
        <div class="action-ribbon rank-ribbon">${titleText}</div>
        <button type="button" id="rankSkipBtn" class="comic-cta secondary rank-skip-btn" ${rankState.skipsLeft <= 0 || rankState.spinning ? "disabled" : ""}>
          ⏭️ SKIP (${rankState.skipsLeft} LEFT)
        </button>
      </div>`;
  }

  stageMount.innerHTML = `
    <section class="rank-game ${isTen ? "is-rank-10" : ""}" aria-label="${rankState.isStatMode ? "Stat Blind Rank" : "Blind Rank"}">
      <div class="rank-ladder ${isTen ? "ladder-10" : ""}">${ladderHTML}</div>
      <div class="rank-right">${rightHTML}</div>
    </section>
  `;

  stageMount.querySelectorAll<HTMLButtonElement>("[data-rank-slot]").forEach((btn) =>
    btn.addEventListener("click", () => placeBlindRank(Number(btn.dataset.rankSlot)))
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-rank-size]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const sz = Number(btn.dataset.rankSize) as 5 | 10;
      if (sz === settings.rankSize) return;
      settings.rankSize = sz;
      saveSettings(settings);
      sound.click();
      initTwoPForCurrentMode();
      startNewRankGame(rankState.isStatMode, true);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-sr-stat]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const sk = btn.dataset.srStat as StatKey;
      if (sk === settings.statRankStat) return;
      settings.statRankStat = sk;
      saveSettings(settings);
      sound.click();
      initTwoPForCurrentMode();
      startNewRankGame(true, true);
    })
  );
  document.getElementById("rankSkipBtn")?.addEventListener("click", skipRankCard);
  document.getElementById("rankPlayAgain")?.addEventListener("click", () => {
    initTwoPForCurrentMode();
    sound.reroll();
    startNewRankGame(rankState.isStatMode, true);
  });
  document.getElementById("rankShareBtn")?.addEventListener("click", () => {
    const modeName = rankState.isStatMode ? `${statDef.label} Blind Rank ${rankState.size}` : `Blind Rank ${rankState.size}`;
    const prefix = settings.dailyMode ? `Daily #${getDailyIssueNumber()} ` : "";
    void shareScore(`HERO ROLL ${prefix}🏆 ${modeName}: ${accuracy}% Accuracy!`);
  });
}

// =========================================================================
// MODE 5: SQUAD 5 (BIGGER CARDS + NAMES BELOW + 2P + SHARE)
// =========================================================================
const SQUAD_ROLES: Array<{ label: string; stat: StatKey; icon: string }> = [
  { label: "LEADER", stat: "INTELLIGENCE", icon: "🧠" },
  { label: "MUSCLE", stat: "STRENGTH", icon: "💪" },
  { label: "SPEEDSTER", stat: "SPEED", icon: "⚡" },
  { label: "MYSTIC", stat: "MAGIC", icon: "✨" },
  { label: "WILD CARD", stat: "POWER", icon: "🔥" },
];

interface SquadGameState {
  mySquad: (Character | null)[];
  rivalSquad: Character[];
  deck: Character[];
  current: Character;
  rerollsLeft: number;
  spinning: boolean;
  complete: boolean;
  justSlammedIdx: number;
}

function createFreshSquadState(): SquadGameState {
  const rng = getRoundRng("squad");
  const deck = drawDeck(settings.selectedUniverses, 20, settings.balancedMix, rng);
  const rivalSquad = deck.splice(0, 5);
  const current = deck.pop()!;
  rivalSquad.forEach((c) => unlockCard(c));
  unlockCard(current);
  return {
    mySquad: Array(5).fill(null),
    rivalSquad,
    deck,
    current,
    rerollsLeft: 1,
    spinning: false,
    complete: false,
    justSlammedIdx: -1,
  };
}

let squadState: SquadGameState = createFreshSquadState();

function startNewSquadGame(animate = true): void {
  stopAllTimers();
  squadState = createFreshSquadState();
  if (animate) {
    squadState.spinning = true;
    render();
    runCardSpin("squad-draw-img", "squad-draw-name", "squad-draw-uni", "squad-draw-frame", squadState.current, () => {
      squadState.spinning = false;
      render();
    });
  } else {
    render();
  }
}

function lockSquadRole(idx: number): void {
  if (squadState.spinning || squadState.complete || squadState.mySquad[idx]) return;
  squadState.mySquad[idx] = squadState.current;
  squadState.justSlammedIdx = idx;
  sound.lock(false);
  fx.boostSpeed(0.09);

  if (squadState.mySquad.every(Boolean)) {
    squadState.complete = true;
    let wins = 0;
    SQUAD_ROLES.forEach((r, i) => {
      if (squadState.mySquad[i]!.stats[r.stat] >= squadState.rivalSquad[i].stats[r.stat]) wins++;
    });
    if (wins >= 3) {
      sound.victory();
      fx.confetti();
      showFlashBanner(`🔥 SQUAD WINS ${wins}-${5 - wins}!`);
    } else {
      sound.defeat();
      fx.shake(true);
    }
    handleTwoPlayerCompletion(wins, `${wins}/5 roles won`);
    render();
  } else {
    const next = squadState.deck.pop()!;
    unlockCard(next);
    squadState.current = next;
    squadState.spinning = true;
    render();
    window.setTimeout(() => {
      if (activeMode !== "squad") return;
      runCardSpin("squad-draw-img", "squad-draw-name", "squad-draw-uni", "squad-draw-frame", next, () => {
        squadState.spinning = false;
        squadState.justSlammedIdx = -1;
        render();
      });
    }, 80);
  }
}

function renderSquadMode(): void {
  if (renderTwoPHandoffIfNeeded(() => startNewSquadGame(true))) return;

  let myWins = 0;
  let foeWins = 0;
  if (squadState.complete) {
    SQUAD_ROLES.forEach((r, i) => {
      if (squadState.mySquad[i]!.stats[r.stat] >= squadState.rivalSquad[i].stats[r.stat]) myWins++;
      else foeWins++;
    });
  }

  const rolesHTML = SQUAD_ROLES.map((role, idx) => {
    const mine = squadState.mySquad[idx];
    const foe = squadState.rivalSquad[idx];
    const slam = squadState.justSlammedIdx === idx ? "slam" : "";
    const myVal = mine ? mine.stats[role.stat] : 0;
    const foeVal = foe.stats[role.stat];
    const winCls = squadState.complete ? (myVal >= foeVal ? "win" : "lose") : "";

    return `
      <div class="squad-col">
        <div class="squad-role-label">${role.icon} ${role.label}</div>
        <button
          type="button"
          class="squad-slot ${mine ? "filled" : "open"} ${winCls} ${slam}"
          data-squad-slot="${idx}"
          ${mine || squadState.spinning || squadState.complete ? "disabled" : ""}
        >
          ${
            mine
              ? `<div class="slot-art${mine.universe === "POKEMON" ? " poke-bg" : ""}">
                  ${portraitImgHTML(mine)}
                  <span class="slot-score">${myVal}</span>
                </div>
                <div class="slot-footer-name">${escapeHTML(mine.name)}</div>`
              : `<span class="slot-plus">+</span><span class="slot-empty-lbl">${role.stat.slice(0, 3)}</span>`
          }
        </button>
        ${
          squadState.complete
            ? `<div class="squad-rival-mini">
                <div class="rival-mini-img">${portraitImgHTML(foe)}</div>
                <span class="rival-mini-name">${escapeHTML(foe.name)}</span>
                <strong class="rival-mini-val">${foeVal}</strong>
              </div>`
            : ""
        }
      </div>`;
  }).join("");

  stageMount.innerHTML = `
    <section class="squad-game" aria-label="Squad 5">
      <div class="squad-top-dock">
        ${
          squadState.complete
            ? `<div class="outcome-banner">
                <div class="outcome-word ${myWins >= 3 ? "" : "defeat"}">${myWins >= 3 ? `🔥 VICTORY ${myWins}-${foeWins}!` : `💀 RIVAL WINS ${foeWins}-${myWins}!`}</div>
                ${renderTwoPResultPill()}
                <div class="extra-btn-row">
                  <button type="button" id="squadShareBtn" class="comic-cta secondary">📋 COPY</button>
                  <button type="button" id="squadPlayAgain" class="comic-cta">↻ DRAFT AGAIN</button>
                </div>
              </div>`
            : `<div class="draw-dock-row">
                ${heroCardHTML(squadState.current, {
                  size: "lg",
                  isHolo: isHoloCard(squadState.current.id),
                  spinning: squadState.spinning,
                  frameId: "squad-draw-frame",
                  imgId: "squad-draw-img",
                  nameId: "squad-draw-name",
                  uniId: "squad-draw-uni",
                })}
                <div class="draw-dock-controls">
                  <div class="action-ribbon compact-ribbon">DRAFT YOUR 5-ROLE DREAM SQUAD!</div>
                  <button type="button" id="squadRerollBtn" class="comic-btn-sm primary" ${squadState.rerollsLeft <= 0 || squadState.spinning ? "disabled" : ""}>
                    🎲 REROLL (${squadState.rerollsLeft})
                  </button>
                </div>
              </div>`
        }
      </div>
      <div class="squad-roles-row">${rolesHTML}</div>
    </section>
  `;

  stageMount.querySelectorAll<HTMLButtonElement>("[data-squad-slot]").forEach((btn) =>
    btn.addEventListener("click", () => lockSquadRole(Number(btn.dataset.squadSlot)))
  );
  document.getElementById("squadRerollBtn")?.addEventListener("click", () => {
    if (squadState.rerollsLeft <= 0 || squadState.spinning) return;
    squadState.rerollsLeft--;
    const next = squadState.deck.pop()!;
    unlockCard(next);
    squadState.current = next;
    squadState.spinning = true;
    sound.reroll();
    render();
    runCardSpin("squad-draw-img", "squad-draw-name", "squad-draw-uni", "squad-draw-frame", next, () => {
      squadState.spinning = false;
      render();
    });
  });
  document.getElementById("squadPlayAgain")?.addEventListener("click", () => {
    initTwoPForCurrentMode();
    sound.reroll();
    startNewSquadGame(true);
  });
  document.getElementById("squadShareBtn")?.addEventListener("click", () => {
    void shareScore(`HERO ROLL 🔥 Squad 5: ${myWins >= 3 ? "VICTORY" : "DEFEAT"} (${myWins}-${foeWins})!`);
  });
}

// =========================================================================
// MODE 6: SURVIVAL GAUNTLET (BIGGER CARDS + BOSS EVERY 5TH ROUND!)
// =========================================================================
interface GauntletState {
  you: Character;
  foe: Character;
  stat: StatKey;
  streak: number;
  swapsLeft: number;
  resolved: boolean;
  wonRound: boolean;
  isBossRound: boolean;
}

function createFreshGauntletState(): GauntletState {
  const deck = drawDeck(settings.selectedUniverses, 10, settings.balancedMix, Math.random);
  const you = deck[0];
  const foe = deck[1];
  unlockCard(you);
  unlockCard(foe);
  return {
    you,
    foe,
    stat: STATS[Math.floor(Math.random() * STATS.length)].key,
    streak: 0,
    swapsLeft: 1,
    resolved: false,
    wonRound: false,
    isBossRound: false,
  };
}

let gauntletState: GauntletState = createFreshGauntletState();

function startFreshGauntlet(): void {
  stopAllTimers();
  gauntletState = createFreshGauntletState();
  render();
}

function nextGauntletOpponent(): void {
  const isBoss = (gauntletState.streak + 1) % 5 === 0;
  const deck = drawDeck(settings.selectedUniverses, 20, settings.balancedMix, Math.random, new Set([gauntletState.you.id]));
  const foe = isBoss
    ? [...deck].sort((a, b) => b.overall - a.overall)[0]
    : deck[0];
  unlockCard(foe);
  gauntletState.foe = foe;
  gauntletState.stat = STATS[Math.floor(Math.random() * STATS.length)].key;
  gauntletState.resolved = false;
  gauntletState.isBossRound = isBoss;
  if (isBoss) showFlashBanner("⚠️ BOSS ROUND (+2 STREAK)!");
  render();
}

function fightGauntlet(): void {
  if (gauntletState.resolved) return;
  const yv = gauntletState.you.stats[gauntletState.stat];
  const fv = gauntletState.foe.stats[gauntletState.stat];
  gauntletState.resolved = true;
  gauntletState.wonRound = yv >= fv;

  if (gauntletState.wonRound) {
    gauntletState.streak += gauntletState.isBossRound ? 2 : 1;
    if (gauntletState.streak > records.gauntletBest) {
      records.gauntletBest = gauntletState.streak;
      saveRecords(records);
    }
    if (gauntletState.streak % 3 === 0) {
      gauntletState.swapsLeft++;
      showToast("⚡ 3-WIN BONUS: +1 SWAP EARNED!");
    }
    sound.lock(true);
    fx.confetti();
    fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.36, "💥 KO!", "#4ade80", `STREAK ${gauntletState.streak}`);
  } else {
    sound.defeat();
    fx.shake(true);
    fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.36, "💀 DEFEATED!", "#ef4444");
  }
  render();
}

function renderGauntletMode(): void {
  const stDef = STATS.find((x) => x.key === gauntletState.stat)!;
  const yv = gauntletState.you.stats[gauntletState.stat];
  const fv = gauntletState.foe.stats[gauntletState.stat];

  stageMount.innerHTML = `
    <section class="extra-stage gauntlet-game" aria-label="Survival Gauntlet">
      <div class="gauntlet-top">
        <span class="streak-badge">🔥 STREAK: ${gauntletState.streak}</span>
        <span class="streak-badge best">🏆 BEST: ${records.gauntletBest}</span>
      </div>

      <div class="arena-stat-banner ${gauntletState.isBossRound ? "boss-alert" : ""}">
        ${gauntletState.isBossRound ? "⚠️ BOSS CLASH: " : "CLASH STAT: "}${stDef.label}
      </div>

      <div class="hilo-arena">
        <div class="hilo-side">
          <span class="fighter-role-tag you">YOUR FIGHTER</span>
          ${heroCardHTML(gauntletState.you, {
            size: "xl",
            isHolo: isHoloCard(gauntletState.you.id),
            extraClass: gauntletState.resolved ? (gauntletState.wonRound ? "winner-glow" : "loser-dim") : "",
            topRightPill: gauntletState.resolved ? `${stDef.short} ${yv}` : "",
          })}
        </div>

        <div class="gauntlet-vs">VS</div>

        <div class="hilo-side">
          <span class="fighter-role-tag foe">${gauntletState.isBossRound ? "⚠️ BOSS" : "CHALLENGER"}</span>
          ${heroCardHTML(gauntletState.foe, {
            size: "xl",
            isHolo: isHoloCard(gauntletState.foe.id),
            extraClass: gauntletState.resolved ? (!gauntletState.wonRound ? "winner-glow" : "loser-dim") : "",
            topRightPill: gauntletState.resolved ? `${stDef.short} ${fv}` : "",
          })}
        </div>
      </div>

      <div class="gauntlet-actions">
        ${
          !gauntletState.resolved
            ? `<button type="button" id="gauntletFightBtn" class="comic-cta">⚔️ CLASH NOW!</button>
               <button type="button" id="gauntletSwapBtn" class="comic-cta secondary" ${gauntletState.swapsLeft <= 0 ? "disabled" : ""}>
                 🔄 SWAP FIGHTER (${gauntletState.swapsLeft})
               </button>`
            : gauntletState.wonRound
            ? `<button type="button" id="gauntletNextBtn" class="comic-cta">▶ NEXT CHALLENGER</button>`
            : `<button type="button" id="gauntletShareBtn" class="comic-cta secondary">📋 COPY STREAK (${gauntletState.streak})</button>
               <button type="button" id="gauntletResetBtn" class="comic-cta">↻ NEW GAUNTLET</button>`
        }
      </div>
    </section>
  `;

  document.getElementById("gauntletFightBtn")?.addEventListener("click", fightGauntlet);
  document.getElementById("gauntletSwapBtn")?.addEventListener("click", () => {
    if (gauntletState.swapsLeft <= 0 || gauntletState.resolved) return;
    gauntletState.swapsLeft--;
    const fresh = drawDeck(settings.selectedUniverses, 4, settings.balancedMix, Math.random, new Set([gauntletState.you.id, gauntletState.foe.id]));
    gauntletState.you = fresh[0] ?? ROSTER[0];
    unlockCard(gauntletState.you);
    sound.reroll();
    render();
  });
  document.getElementById("gauntletNextBtn")?.addEventListener("click", () => {
    sound.click();
    nextGauntletOpponent();
  });
  document.getElementById("gauntletResetBtn")?.addEventListener("click", () => {
    sound.reroll();
    startFreshGauntlet();
  });
  document.getElementById("gauntletShareBtn")?.addEventListener("click", () => {
    void shareScore(`HERO ROLL ⚔️ Survival Gauntlet Streak: ${gauntletState.streak} (Best: ${records.gauntletBest})!`);
  });
}

// =========================================================================
// 2-PLAYER PASS & PLAY HELPERS
// =========================================================================
function handleTwoPlayerCompletion(score: number, label: string): void {
  if (!settings.twoPlayerMode || !twoP) return;
  if (twoP.turn === 1) {
    twoP.p1Score = score;
    twoP.p1Label = label;
    twoP.turn = 2;
    twoP.handoff = true;
    renderHeaderBars();
  } else {
    twoP.p2Score = score;
    twoP.p2Label = label;
  }
}

function renderTwoPHandoffIfNeeded(onStartP2: () => void): boolean {
  if (!settings.twoPlayerMode || !twoP || !twoP.handoff) return false;
  stageMount.innerHTML = `
    <section class="twop-handoff-stage" aria-label="Pass device to Player 2">
      <div class="twop-card">
        <div class="twop-kicker">👥 2-PLAYER PASS &amp; PLAY</div>
        <h2 class="twop-title">PLAYER 1 LOCKED IN!</h2>
        <div class="twop-score-pill">PLAYER 1 RESULT: ${escapeHTML(twoP.p1Label)}</div>
        <p class="twop-sub">Hand the phone/screen to <strong>PLAYER 2</strong> — they'll play the exact same seeded run!</p>
        <button type="button" id="startP2Btn" class="comic-cta">▶ START PLAYER 2 TURN!</button>
      </div>
    </section>
  `;
  document.getElementById("startP2Btn")?.addEventListener("click", () => {
    if (twoP) twoP.handoff = false;
    sound.click();
    onStartP2();
  });
  return true;
}

function renderTwoPResultPill(): string {
  if (!settings.twoPlayerMode || !twoP || twoP.p2Score === null) return "";
  const winner =
    twoP.p1Score > twoP.p2Score
      ? "🏆 PLAYER 1 WINS!"
      : twoP.p2Score > twoP.p1Score
      ? "🏆 PLAYER 2 WINS!"
      : "🤝 IT'S A TIE!";
  return `<div class="twop-final-pill">${winner} (P1: ${twoP.p1Score} vs P2: ${twoP.p2Score})</div>`;
}

// =========================================================================
// MAIN ROUTER & LIFECYCLE
// =========================================================================
function render(): void {
  if (activeMode === "stat") renderStatMode();
  else if (activeMode === "kp") renderKPMode();
  else if (activeMode === "rank" || activeMode === "statrank") renderRankMode();
  else if (activeMode === "squad") renderSquadMode();
  else if (activeMode === "gauntlet") renderGauntletMode();
  else if (activeMode === "budget") extraModes.startBudget(false);
  else if (activeMode === "bracket") extraModes.startBracket(false);
  else if (activeMode === "hilo") extraModes.startHiLo(false);
  else if (activeMode === "crew") extraModes.startCrew(false);
  else if (activeMode === "fraud") extraModes.startFraud(false);
}

function restartActiveMode(forceNew: boolean): void {
  stopAllTimers();
  if (forceNew) extraModes.resetAll();
  if (activeMode === "stat") startNewStatGame(false);
  else if (activeMode === "kp") startNewKPGame(kpState.subMode);
  else if (activeMode === "rank") startNewRankGame(false, false);
  else if (activeMode === "statrank") startNewRankGame(true, false);
  else if (activeMode === "squad") startNewSquadGame(false);
  else if (activeMode === "gauntlet") startFreshGauntlet();
  else if (activeMode === "budget") extraModes.startBudget(forceNew);
  else if (activeMode === "bracket") extraModes.startBracket(forceNew);
  else if (activeMode === "hilo") extraModes.startHiLo(forceNew);
  else if (activeMode === "crew") extraModes.startCrew(forceNew);
  else if (activeMode === "fraud") extraModes.startFraud(forceNew);
}

function switchMode(mode: GameMode): void {
  if (activeMode === mode) return;
  stopAllTimers();
  activeMode = mode;
  sound.click();
  fx.boostSpeed(0.08);
  initTwoPForCurrentMode();
  renderHeaderBars();

  if (mode === "rank") startNewRankGame(false, false);
  else if (mode === "statrank") startNewRankGame(true, false);
  else if (mode === "kp") {
    render();
    if (!kpState.complete && !kpState.clashing && kpState.subMode === "roulette") startKPRouletteLoop();
  } else {
    render();
  }
}

// Top-bar triggers
document.getElementById("settingsBtn")?.addEventListener("click", () => {
  sound.click();
  modals.openSettings();
});
document.getElementById("dexQuickBtn")?.addEventListener("click", () => {
  sound.click();
  modals.openDex();
});
document.getElementById("catPickerBtn")?.addEventListener("click", () => {
  sound.click();
  modals.openCategories();
});
document.getElementById("allModesBtn")?.addEventListener("click", () => {
  sound.click();
  modals.openModes();
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.key.toLowerCase() === "m") {
    settings.sfxEnabled = !settings.sfxEnabled;
    sound.syncMute(settings.sfxEnabled);
    saveSettings(settings);
    showToast(settings.sfxEnabled ? "🔊 Sound FX ON" : "🔇 Sound FX MUTED");
  }
});

// Initial Boot
initTwoPForCurrentMode();
renderHeaderBars();
render();
