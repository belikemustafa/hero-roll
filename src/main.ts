import "./styles.css";
import { ComicFXEngine } from "./fx";
import { ModalManager } from "./modals";
import { ExtraModesController } from "./modes/extraModes";
import {
  ALL_UNIVERSES,
  ROSTER,
  ROSTER_BY_ID,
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
  loadRecords,
  loadSettings,
  saveRecords,
  saveSettings,
  type PlayerRecords,
} from "./storage";
import {
  getDefenseProfile,
  getPokemonMatchup,
  POKE_TYPE_META,
} from "./pokemonTypes";
import {
  GAME_MODES,
  isPokemonOnly,
  POKE_STATS,
  statShort,
  UNIVERSE_META,
  type AppSettings,
  type Difficulty,
  type GameMode,
  type KPVerdictMode,
  type PokeStatKey,
  type PokemonType,
} from "./types";
import {
  applyDataBarWidths,
  copyToClipboard,
  createPortraitImgEl,
  escapeHTML,
  getCardTier,
  heroCardHTML,
  initCardInspector,
  initHoloTiltDelegation,
  initImageFallbackDelegation,
  isPortraitReady,
  portraitImgHTML,
  preloadPortraits,
  updatePortraitImgEl,
  updateUniBadgeEl,
} from "./ui";

const staleModes = new Set<GameMode>();

type KPSubMode = "roulette" | "blind";

const VALID_UNIVERSES = new Set<string>(ALL_UNIVERSES);
const VALID_MODES = new Set<string>(GAME_MODES.map((m) => m.id));
const VALID_DIFFICULTIES = new Set<string>(["NORMAL", "HARD", "NIGHTMARE"]);
const VALID_STAT_KEYS = new Set<string>(STATS.map((s) => s.key));
const VALID_POKE_STAT_KEYS = new Set<string>(POKE_STATS.map((s) => s.key));
const VALID_KP_SUBMODES = new Set<string>(["roulette", "blind"]);
const VALID_KP_VERDICTS = new Set<string>(["knockout", "total"]);

function isUniverse(v: string | undefined): v is Universe {
  return typeof v === "string" && VALID_UNIVERSES.has(v);
}

function isGameMode(v: string | undefined): v is GameMode {
  return typeof v === "string" && VALID_MODES.has(v);
}

function isDifficulty(v: string | undefined): v is Difficulty {
  return typeof v === "string" && VALID_DIFFICULTIES.has(v);
}

function isStatKey(v: string | undefined): v is StatKey {
  return typeof v === "string" && VALID_STAT_KEYS.has(v);
}

function isPokeStatKey(v: string | undefined): v is PokeStatKey {
  return typeof v === "string" && VALID_POKE_STAT_KEYS.has(v);
}

function isKPSubMode(v: string | undefined): v is KPSubMode {
  return typeof v === "string" && VALID_KP_SUBMODES.has(v);
}

function isKPVerdictMode(v: string | undefined): v is KPVerdictMode {
  return typeof v === "string" && VALID_KP_VERDICTS.has(v);
}

function parseSlotIndex(raw: string | undefined, maxExclusive: number): number | null {
  if (raw === undefined || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n < maxExclusive ? n : null;
}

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
  click: () => rawSound.tick(1.05),
  reroll: () => rawSound.reroll(),
  lock: (crit = false) => rawSound.lockIn(crit ? 0.96 : 0.6),
  tick: (idx = 0) => rawSound.tick(0.92 + (idx % 6) * 0.05),
  tally: (idx: number) => rawSound.tallyStep(idx),
  victory: () => rawSound.victory(),
  defeat: () => rawSound.defeat(),
};

let settings: AppSettings = loadSettings();
sound.syncMute(settings.sfxEnabled);
document.documentElement.dataset.holoFx = settings.holoEnabled ? "on" : "off";
initHoloTiltDelegation();
initImageFallbackDelegation();

let records: PlayerRecords = loadRecords();

let activeMode: GameMode = "stat";
let roundEpoch = 0;
let activeSpinTimer: number | null = null;
let delayedSpinTimer: number | null = null;
let kpAutoInterval: number | null = null;
let kpClashTimer: number | null = null;
let toastTimer: number | null = null;
let flashTimer: number | null = null;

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
  const inner = document.createElement("div");
  inner.className = "flash-banner-inner";
  inner.textContent = text;
  flashBanner.replaceChildren(inner);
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

function rollHolo(c: Character): boolean {
  if (settings.holoEnabled && c.overall >= 95) {
    sessionHoloIds.add(c.id);
    return true;
  }
  return false;
}

function isHoloCard(id: string): boolean {
  return settings.holoEnabled && sessionHoloIds.has(id);
}

async function shareScore(text: string): Promise<void> {
  const ok = await copyToClipboard(text);
  showToast(ok ? "📋 Score copied to clipboard!" : text);
}

function stopAllTimers(): void {
  roundEpoch++;
  if (activeSpinTimer !== null) {
    window.clearTimeout(activeSpinTimer);
    activeSpinTimer = null;
  }
  if (delayedSpinTimer !== null) {
    window.clearTimeout(delayedSpinTimer);
    delayedSpinTimer = null;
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
  if (rawFx.isReducedMotion()) return;
  const r1 = fromEl.getBoundingClientRect();
  const r2 = toEl.getBoundingClientRect();
  if (r1.width === 0 || r2.width === 0) return;

  const ghost = document.createElement("div");
  ghost.className = "flying-card-ghost";
  ghost.style.left = `${r1.left}px`;
  ghost.style.top = `${r1.top}px`;
  ghost.style.width = `${r1.width}px`;
  ghost.style.height = `${r1.height}px`;
  ghost.appendChild(createPortraitImgEl(char));
  document.body.appendChild(ghost);

  const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
  const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
  const scale = Math.max(0.28, r2.width / r1.width);

  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    ghost.remove();
  };

  if (typeof ghost.animate === "function") {
    const anim = ghost.animate(
      [
        { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 32}px) scale(${(1 + scale) * 0.52}) rotate(-9deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(4deg)`, opacity: 0.9 },
      ],
      { duration: 340, easing: "cubic-bezier(0.22, 1.12, 0.36, 1)", fill: "forwards" }
    );
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
  }
  window.setTimeout(cleanup, 500);
}

function runCardSpin(
  imgId: string,
  nameId: string,
  uniId: string,
  frameId: string,
  finalChar: Character,
  onDone: () => void,
  epoch: number = roundEpoch
): void {
  if (activeSpinTimer !== null) {
    window.clearTimeout(activeSpinTimer);
    activeSpinTimer = null;
  }

  preloadPortraits([finalChar], 1);

  const finishReveal = () => {
    if (epoch !== roundEpoch) return;
    const img = document.getElementById(imgId) as HTMLImageElement | null;
    const nameEl = document.getElementById(nameId);
    const uniEl = document.getElementById(uniId);
    const frame = document.getElementById(frameId);
    updatePortraitImgEl(img, finalChar);
    if (nameEl) nameEl.textContent = finalChar.name;
    updateUniBadgeEl(uniEl, finalChar);
    frame?.classList.remove("spinning");
    if (!rawFx.isReducedMotion()) {
      frame?.classList.add("snap-in");
      window.setTimeout(() => frame?.classList.remove("snap-in"), 340);
    }
    sound.lock(false);
    activeSpinTimer = null;
    onDone();
  };

  if (rawFx.isReducedMotion()) {
    activeSpinTimer = window.setTimeout(finishReveal, 16);
    return;
  }

  const pool = getSelectedPool();
  const readyPool = pool.filter((c) => isPortraitReady(c));
  const localPool = pool.filter((c) => c.portrait.startsWith("/portraits/"));
  if (readyPool.length < 8) {
    const sampleSource = localPool.length >= 8 ? localPool : pool;
    const sample: Character[] = [];
    for (let i = 0; i < Math.min(12, sampleSource.length); i++) {
      sample.push(sampleSource[Math.floor(Math.random() * sampleSource.length)]);
    }
    preloadPortraits(sample, 12);
  }
  const totalFlashes = 10;
  let step = 0;

  const pickFlashChar = (): Character => {
    const loadedNow = pool.filter((c) => isPortraitReady(c));
    if (loadedNow.length >= 4) {
      return loadedNow[Math.floor(Math.random() * loadedNow.length)];
    }
    if (localPool.length > 0) {
      return localPool[Math.floor(Math.random() * localPool.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const tick = () => {
    if (epoch !== roundEpoch) {
      activeSpinTimer = null;
      return;
    }
    const img = document.getElementById(imgId) as HTMLImageElement | null;
    const nameEl = document.getElementById(nameId);
    const uniEl = document.getElementById(uniId);
    if (!img || !nameEl) {
      activeSpinTimer = null;
      onDone();
      return;
    }

    if (step < totalFlashes) {
      const rnd = pickFlashChar();
      updatePortraitImgEl(img, rnd);
      nameEl.textContent = rnd.name;
      updateUniBadgeEl(uniEl, rnd);
      sound.tick(step);
      step++;
      activeSpinTimer = window.setTimeout(tick, 38 + step * 7);
    } else {
      finishReveal();
    }
  };
  tick();
}

// =========================================================================
// EXTRA MODES CONTROLLER ($15 DREAM TEAM, SURVIVAL CREW, SPOT THE FRAUD)
// =========================================================================
const extraModes = new ExtraModesController({
  stageMount,
  getSettings: () => settings,
  getRng: getRoundRng,
  rollHolo,
  isHoloCard,
  sound,
  fx,
  showToast,
  showFlashBanner,
  recordFraudBest: (score) => {
    if (score > records.fraudBest) {
      records.fraudBest = score;
      saveRecords(records);
    }
    return records.fraudBest;
  },
  getFraudBest: () => records.fraudBest,
  shareScore,
});

// =========================================================================
// MODALS MANAGER (SETTINGS, ALL CARDS & STATS, MULTI-SELECT CATEGORIES)
// =========================================================================
const modals = new ModalManager({
  getSettings: () => settings,
  updateSettings: (patch, resetRound = false) => {
    settings = { ...settings, ...patch };
    sound.syncMute(settings.sfxEnabled);
    document.documentElement.dataset.holoFx = settings.holoEnabled ? "on" : "off";
    saveSettings(settings);
    renderHeaderBars();
    if (resetRound) {
      initTwoPForCurrentMode();
      restartActiveMode(true);
    } else {
      render();
    }
  },
  getRecords: () => records,
  resetProgress: () => {
    sessionHoloIds = new Set();
    records = { fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
    saveRecords(records);
    showToast("Records reset");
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
// HEADER & MODE BAR RENDERING (MULTI-SELECT CATEGORIES + 7 MODES)
// =========================================================================
function renderHeaderBars(): void {
  const sel = new Set(settings.selectedUniverses);
  const totalCount = settings.selectedUniverses.reduce((s, u) => s + UNIVERSE_COUNTS[u], 0);
  const allOn = sel.size === ALL_UNIVERSES.length;
  const pokeOnly = isPokemonOnly(settings.selectedUniverses);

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
      return `<button type="button" class="uni-pill uni-cat-pill uni-${u.toLowerCase()} ${on ? "active" : ""}" data-uni="${u}" aria-pressed="${on}">${m.label}</button>`;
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
      const u = btn.dataset.uni;
      if (!isUniverse(u)) return;
      const cur = new Set(settings.selectedUniverses);
      if (cur.size === ALL_UNIVERSES.length) {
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
      if (isPokemonOnly(settings.selectedUniverses)) {
        showToast(`🔴 Pokémon Mode — Original Base Stats & 18×18 Type Matchups active!`);
      } else {
        showToast(`Pool: ${settings.selectedUniverses.join(" + ")} (${cnt.toLocaleString()} cards)`);
      }
      renderHeaderBars();
      initTwoPForCurrentMode();
      restartActiveMode(true);
    });
  });

  modeSwitcher.innerHTML = GAME_MODES.map((m) => {
    const label = pokeOnly && m.id === "stat" ? "6-STAT RAID" : m.label;
    return `
      <button type="button" role="tab" class="mode-tab" aria-selected="${m.id === activeMode}" data-mode="${m.id}">
        <span class="tab-ico" aria-hidden="true">${m.icon}</span>
        <span class="tab-lbl">${label}</span>
        ${m.badge ? `<span class="tab-new-dot">${m.badge}</span>` : ""}
      </button>`;
  }).join("");

  modeSwitcher.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.mode;
      if (isGameMode(mode)) switchMode(mode);
    });
  });

  const activeTab = modeSwitcher.querySelector<HTMLElement>('[aria-selected="true"]');
  activeTab?.scrollIntoView({
    block: "nearest",
    inline: "center",
    behavior: rawFx.isReducedMotion() ? "auto" : "smooth",
  });
  syncModeSwitcherFades();
}

function syncModeSwitcherFades(): void {
  const maxScroll = modeSwitcher.scrollWidth - modeSwitcher.clientWidth;
  modeSwitcher.classList.toggle("fade-left", modeSwitcher.scrollLeft > 4);
  modeSwitcher.classList.toggle("fade-right", maxScroll > 4 && modeSwitcher.scrollLeft < maxScroll - 4);
}

// =========================================================================
// MODE 1: 7-STAT ROLL (OR 6-STAT POKÉMON BOSS RAID WITH TYPE EFFECTIVENESS!)
// =========================================================================
interface StatGameState {
  pokeMode: boolean;
  target: Character;
  targetThreat: number;
  deck: Character[];
  current: Character;
  assigned: Partial<Record<StatKey, Character>>;
  assignedPoke: Partial<Record<PokeStatKey, Character>>;
  rerollsLeft: number;
  spinning: boolean;
  tallying: boolean;
  complete: boolean;
  synergyBonus: number;
  synergyLabel: string;
  displayedScore: number;
  tallyActiveStat: StatKey | null;
  justSlammedStat: StatKey | null;
  tallyActivePoke: PokeStatKey | null;
  justSlammedPoke: PokeStatKey | null;
  boardEntering: boolean;
}

function computeThreat(target: Character, diff: Difficulty, pokeMode: boolean): number {
  if (pokeMode && target.pokemonStats) {
    const base = Math.round(Math.max(480, Math.min(610, target.pokemonStats.bst * 0.96)));
    const diffBoost = diff === "NIGHTMARE" ? 95 : diff === "HARD" ? 45 : 0;
    return base + diffBoost;
  }
  const multiBoost = settings.selectedUniverses.length >= 2 ? 4 : 0;
  const diffBoost = diff === "NIGHTMARE" ? 12 : diff === "HARD" ? 6 : 0;
  return target.threatLevel + multiBoost + diffBoost;
}

function getPokeSlotEffective(c: Character, stat: PokeStatKey, boss: Character) {
  const raw = c.pokemonStats?.[stat] ?? 75;
  const matchup = getPokemonMatchup(c, boss);
  const effective = Math.round(raw * matchup.factor);
  return { raw, effective, matchup };
}

function createFreshStatState(): StatGameState {
  const pokeMode = isPokemonOnly(settings.selectedUniverses);
  const rng = getRoundRng(pokeMode ? "stat-poke" : "stat");
  const deck = drawDeck(settings.selectedUniverses, 44, settings.balancedMix, rng);
  let targetPool = deck;
  if (pokeMode) {
    const minBst = settings.difficulty === "NIGHTMARE" ? 580 : settings.difficulty === "HARD" ? 520 : 460;
    const bosses = deck.filter((c) => (c.pokemonStats?.bst ?? 0) >= minBst);
    if (bosses.length) targetPool = bosses;
  } else if (settings.difficulty === "NIGHTMARE") {
    const titans = deck.filter((c) => c.overall >= 90);
    if (titans.length) targetPool = titans;
  } else if (settings.difficulty === "HARD") {
    const elites = deck.filter((c) => c.overall >= 82);
    if (elites.length) targetPool = elites;
  }
  const target = targetPool[Math.floor(rng() * targetPool.length)] ?? deck[0];
  const rest = deck.filter((c) => c.id !== target.id);
  const current = rest.pop()!;
  rollHolo(current);
  preloadPortraits([target, current, ...rest.slice(-14)], 16);

  return {
    pokeMode,
    target,
    targetThreat: computeThreat(target, settings.difficulty, pokeMode),
    deck: rest,
    current,
    assigned: {},
    assignedPoke: {},
    rerollsLeft: pokeMode ? 2 : 1,
    spinning: false,
    tallying: false,
    complete: false,
    synergyBonus: 0,
    synergyLabel: "",
    displayedScore: 0,
    tallyActiveStat: null,
    justSlammedStat: null,
    tallyActivePoke: null,
    justSlammedPoke: null,
    boardEntering: true,
  };
}

let statState: StatGameState = createFreshStatState();

function startNewStatGame(animate = true): void {
  stopAllTimers();
  const epoch = roundEpoch;
  statState = createFreshStatState();
  if (animate) {
    statState.spinning = true;
    render();
    runCardSpin(
      "stat-draw-img",
      "stat-draw-name",
      "stat-draw-uni",
      "stat-draw-frame",
      statState.current,
      () => {
        if (epoch !== roundEpoch) return;
        statState.spinning = false;
        render();
      },
      epoch
    );
  } else {
    render();
  }
}

function drawNextStatCard(): Character {
  if (statState.deck.length === 0) {
    const assignedChars = statState.pokeMode ? Object.values(statState.assignedPoke) : Object.values(statState.assigned);
    const used = new Set<string>([statState.target.id, ...assignedChars.map((c) => c!.id)]);
    statState.deck = drawDeck(settings.selectedUniverses, 20, settings.balancedMix, Math.random, used);
  }
  const next = statState.deck.pop()!;
  rollHolo(next);
  return next;
}

function rerollStatCard(): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.rerollsLeft <= 0) return;
  const epoch = roundEpoch;
  statState.rerollsLeft--;
  statState.spinning = true;
  sound.reroll();
  fx.boostSpeed(0.12);
  const next = drawNextStatCard();
  statState.current = next;
  render();
  runCardSpin(
    "stat-draw-img",
    "stat-draw-name",
    "stat-draw-uni",
    "stat-draw-frame",
    next,
    () => {
      if (epoch !== roundEpoch) return;
      statState.spinning = false;
      render();
    },
    epoch
  );
}

function lockPokeStatSlot(stat: PokeStatKey): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.assignedPoke[stat]) return;
  const epoch = roundEpoch;
  const char = statState.current;
  const { effective, matchup } = getPokeSlotEffective(char, stat, statState.target);
  const statDef = POKE_STATS.find((x) => x.key === stat)!;
  const fromEl = document.getElementById("stat-draw-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-poke-slot="${stat}"]`);
  flyCardTo(fromEl, toEl, char);

  statState.assignedPoke[stat] = char;
  statState.justSlammedPoke = stat;
  const isCrit = matchup.raw >= 2 || effective >= 125;
  sound.lock(isCrit);
  fx.boostSpeed(isCrit ? 0.16 : 0.08);
  fx.shake(isCrit || matchup.raw === 0);

  if (toEl) {
    const r = toEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const burstColor = matchup.raw >= 4 ? "#facc15" : matchup.raw >= 2 ? "#4ade80" : matchup.raw === 0 ? "#ef4444" : char.accent;
    fx.burst(cx, cy, burstColor, isCrit ? 32 : 16);
    if (matchup.raw >= 4) fx.popWord(cx, r.top, "⚡ 4× ULTRA!", "#facc15", `+${effective} ${statDef.short}`);
    else if (matchup.raw >= 2) fx.popWord(cx, r.top, "🔥 2× SUPER!", "#4ade80", `+${effective} ${statDef.short}`);
    else if (matchup.raw === 0) fx.popWord(cx, r.top, "🚫 0× IMMUNE!", "#ef4444", `+${effective} ${statDef.short}`);
    else if (matchup.raw < 1) fx.popWord(cx, r.top, "🛡️ RESISTED", "#fb923c", `+${effective} ${statDef.short}`);
    else if (effective >= 125) fx.popWord(cx, r.top, "BOOM!", "#facc15", `+${effective} ${statDef.short}`);
  }

  const filled = Object.keys(statState.assignedPoke).length;
  if (filled === POKE_STATS.length) {
    statState.tallying = true;
    render();
    void runStatTally(epoch);
  } else {
    statState.current = drawNextStatCard();
    statState.spinning = true;
    render();
    delayedSpinTimer = window.setTimeout(() => {
      delayedSpinTimer = null;
      if (activeMode !== "stat" || epoch !== roundEpoch) return;
      runCardSpin(
        "stat-draw-img",
        "stat-draw-name",
        "stat-draw-uni",
        "stat-draw-frame",
        statState.current,
        () => {
          if (epoch !== roundEpoch) return;
          statState.spinning = false;
          statState.justSlammedPoke = null;
          render();
        },
        epoch
      );
    }, rawFx.isReducedMotion() ? 16 : 100);
  }
}

function lockStatSlot(stat: StatKey): void {
  if (statState.spinning || statState.tallying || statState.complete || statState.assigned[stat]) return;
  const epoch = roundEpoch;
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
    if (isCrit) fx.popWord(r.left + r.width / 2, r.top, "BOOM!", "#facc15", `+${val} ${statShort(stat)}`);
  }

  const filled = Object.keys(statState.assigned).length;
  if (filled === STATS.length) {
    statState.tallying = true;
    render();
    void runStatTally(epoch);
  } else {
    statState.current = drawNextStatCard();
    statState.spinning = true;
    render();
    delayedSpinTimer = window.setTimeout(() => {
      delayedSpinTimer = null;
      if (activeMode !== "stat" || epoch !== roundEpoch) return;
      runCardSpin(
        "stat-draw-img",
        "stat-draw-name",
        "stat-draw-uni",
        "stat-draw-frame",
        statState.current,
        () => {
          if (epoch !== roundEpoch) return;
          statState.spinning = false;
          statState.justSlammedStat = null;
          render();
        },
        epoch
      );
    }, rawFx.isReducedMotion() ? 16 : 100);
  }
}

async function runStatTally(epoch: number): Promise<void> {
  statState.displayedScore = 0;
  const stepMs = rawFx.isReducedMotion() ? 85 : 170;
  const bonusMs = rawFx.isReducedMotion() ? 130 : 260;

  if (statState.pokeMode) {
    let superCount = 0;
    const typeCounts: Partial<Record<PokemonType, number>> = {};

    for (let i = 0; i < POKE_STATS.length; i++) {
      const s = POKE_STATS[i];
      if (activeMode !== "stat" || epoch !== roundEpoch) return;
      const c = statState.assignedPoke[s.key];
      if (!c) continue;
      const { effective, matchup } = getPokeSlotEffective(c, s.key, statState.target);
      if (matchup.raw >= 2) superCount++;
      c.pokemonTypes?.forEach((t) => {
        typeCounts[t] = (typeCounts[t] ?? 0) + 1;
      });
      statState.tallyActivePoke = s.key;
      statState.displayedScore += effective;
      sound.tally(i);
      render();
      await sleep(stepMs);
    }

    if (activeMode !== "stat" || epoch !== roundEpoch) return;

    const bonuses: string[] = [];
    if (superCount >= 3) {
      statState.synergyBonus += 40;
      statState.displayedScore += 40;
      bonuses.push(`🔥 ${superCount}× TYPE COUNTER (+40)`);
    }
    let gymType: PokemonType | null = null;
    for (const [t, cnt] of Object.entries(typeCounts)) {
      if ((cnt ?? 0) >= 3) {
        gymType = t as PokemonType;
        break;
      }
    }
    if (gymType) {
      statState.synergyBonus += 35;
      statState.displayedScore += 35;
      bonuses.push(`${POKE_TYPE_META[gymType].icon} ${POKE_TYPE_META[gymType].label} GYM (+35)`);
    }
    if (bonuses.length > 0) {
      statState.synergyLabel = bonuses.join(" · ");
      fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.4, `⚡ BONUS +${statState.synergyBonus}!`, "#38bdf8", statState.synergyLabel);
      await sleep(bonusMs);
    }

    statState.tallyActivePoke = null;
  } else {
    for (let i = 0; i < STATS.length; i++) {
      const s = STATS[i];
      if (activeMode !== "stat" || epoch !== roundEpoch) return;
      const c = statState.assigned[s.key];
      if (!c) continue;
      statState.tallyActiveStat = s.key;
      statState.displayedScore += c.stats[s.key];
      sound.tally(i);
      render();
      await sleep(stepMs);
    }

    if (activeMode !== "stat" || epoch !== roundEpoch) return;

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
      await sleep(bonusMs);
    }

    statState.tallyActiveStat = null;
  }

  if (activeMode !== "stat" || epoch !== roundEpoch) return;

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
  const pokeMode = statState.pokeMode;
  const enteringCls = statState.boardEntering ? "is-entering" : "";
  statState.boardEntering = false;

  const renderSlotRow = (row: 1 | 2) => {
    if (pokeMode) {
      return POKE_STATS.filter((s) => s.row === row)
        .map((s) => {
          const c = statState.assignedPoke[s.key];
          const slam = statState.justSlammedPoke === s.key ? "slam" : "";
          const lit = statState.tallyActivePoke === s.key ? "tally-lit" : "";
          const tierCls = c ? `slot-tier-${getCardTier(c.overall).id}` : "";
          const calc = c ? getPokeSlotEffective(c, s.key, statState.target) : null;
          const slotAria = c && calc
            ? `${s.label}: ${c.name}, ${calc.effective} points — tap to inspect`
            : `Place in ${s.label}`;
          const disableAttr = c
            ? statState.spinning || statState.tallying
              ? "disabled"
              : ""
            : statState.spinning || statState.tallying || statState.complete
            ? "disabled"
            : "";
          return `
            <div class="stat-col stat-c-${s.key.toLowerCase()}">
              <div class="stat-col-label stat-c-${s.key.toLowerCase()}">${s.short}</div>
              <button
                type="button"
                class="stat-slot ${c ? `filled ${tierCls}` : "open"} ${slam} ${lit}"
                data-poke-slot="${s.key}"
                ${c ? `data-inspect-card="${escapeHTML(c.id)}"` : ""}
                aria-label="${escapeHTML(slotAria)}"
                ${disableAttr}
              >
                ${
                  c && calc
                    ? `<div class="slot-art poke-bg">
                        ${portraitImgHTML(c)}
                        ${calc.matchup.short ? `<span class="slot-eff-tag eff-${calc.matchup.tone}">${calc.matchup.short}</span>` : ""}
                        <span class="slot-score ${calc.matchup.raw >= 2 || calc.effective >= 125 ? "crit" : ""}">${calc.effective}</span>
                      </div>
                      <div class="slot-footer-name">${escapeHTML(c.name)}</div>`
                    : `<span class="slot-plus">+</span><span class="slot-empty-lbl">${s.label}</span>`
                }
              </button>
            </div>`;
        })
        .join("");
    }
    return STATS.filter((s) => s.row === row)
      .map((s) => {
        const c = statState.assigned[s.key];
        const slam = statState.justSlammedStat === s.key ? "slam" : "";
        const lit = statState.tallyActiveStat === s.key ? "tally-lit" : "";
        const tierCls = c ? `slot-tier-${getCardTier(c.overall).id}` : "";
        const slotAria = c
          ? `${s.label}: ${c.name}, ${c.stats[s.key]} points — tap to inspect`
          : `Place in ${s.label}`;
        const disableAttr = c
          ? statState.spinning || statState.tallying
            ? "disabled"
            : ""
          : statState.spinning || statState.tallying || statState.complete
          ? "disabled"
          : "";
        return `
          <div class="stat-col stat-c-${s.key.toLowerCase()}">
            <div class="stat-col-label stat-c-${s.key.toLowerCase()}">${s.short}</div>
            <button
              type="button"
              class="stat-slot ${c ? `filled ${tierCls}` : "open"} ${slam} ${lit}"
              data-stat-slot="${s.key}"
              ${c ? `data-inspect-card="${escapeHTML(c.id)}"` : ""}
              aria-label="${escapeHTML(slotAria)}"
              ${disableAttr}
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
  };

  let ribbonHTML = `<div class="action-ribbon compact-ribbon">TAP A STAT SLOT BELOW!</div>`;
  const curMatchup = pokeMode ? getPokemonMatchup(statState.current, statState.target) : null;
  if (pokeMode && !statState.complete && curMatchup) {
    if (statState.spinning) {
      ribbonHTML = `<div class="action-ribbon compact-ribbon poke-match-ribbon">ROLLING POKÉMON...</div>`;
    } else if (curMatchup.tone !== "neutral") {
      ribbonHTML = `<div class="action-ribbon compact-ribbon poke-match-ribbon eff-${curMatchup.tone}">${curMatchup.label} VS ${escapeHTML(statState.target.name)}!</div>`;
    } else {
      ribbonHTML = `<div class="action-ribbon compact-ribbon poke-match-ribbon">1× NEUTRAL VS ${escapeHTML(statState.target.name)}</div>`;
    }
  }

  let bossSubline = `BOSS · ${settings.difficulty}`;
  if (pokeMode && statState.target.pokemonTypes?.length) {
    const def = getDefenseProfile(statState.target.pokemonTypes);
    const weaks = [...def.weak4x, ...def.weak2x].slice(0, 4);
    bossSubline = weaks.length
      ? `WEAK: ${weaks.map((t) => POKE_TYPE_META[t].icon + POKE_TYPE_META[t].short).join(" ")}`
      : `BOSS · BST ${statState.target.pokemonStats?.bst ?? ""}`;
  }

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
          neutral: statState.spinning,
          spinning: statState.spinning,
          frameId: "stat-draw-frame",
          imgId: "stat-draw-img",
          nameId: "stat-draw-name",
          uniId: "stat-draw-uni",
          topRightPill: pokeMode && !statState.spinning && curMatchup ? (curMatchup.short || "1×") : undefined,
        })}
        <div class="draw-dock-controls">
          <div class="diff-mini-bar" role="group" aria-label="Difficulty">
            ${(["NORMAL", "HARD", "NIGHTMARE"] as Difficulty[])
              .map(
                (d) => `<button type="button" class="diff-mini-btn diff-${d.toLowerCase()}" data-stat-diff="${d}" aria-pressed="${settings.difficulty === d}">${d === "NIGHTMARE" ? "🔥 NIGHTMARE" : d}</button>`
              )
              .join("")}
          </div>
          ${ribbonHTML}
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
    <section class="stat-game-v4 ${enteringCls}" aria-label="${pokeMode ? "6-Stat Pokémon Boss Raid" : "7-Stat Roll"}">
      <div class="stat-top-bar">
        <div class="boss-compact">
          ${heroCardHTML(statState.target, {
            size: "md",
            topRightPill: `⚡ ${statState.targetThreat}`,
            subline: bossSubline,
          })}
        </div>
        <div class="stat-center-dock">${centerAction}</div>
        <div class="score-compact">
          <div class="score-tile">
            <span class="score-big">${statState.targetThreat}</span>
            <span class="score-ribbon threat">${pokeMode ? "RAID GOAL" : "THREAT"}</span>
          </div>
          <span class="score-vs-badge" aria-hidden="true">VS</span>
          <div class="score-tile">
            <span class="score-big">${statState.displayedScore}</span>
            <span class="score-ribbon yours">YOURS</span>
          </div>
        </div>
      </div>

      <div class="stat-board-v4">
        <div class="stat-row ${pokeMode ? "row-3" : "row-4"}">${renderSlotRow(1)}</div>
        <div class="stat-row row-3">${renderSlotRow(2)}</div>
      </div>
    </section>
  `;

  stageMount.querySelectorAll<HTMLButtonElement>("[data-stat-slot]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const sk = btn.dataset.statSlot;
      if (isStatKey(sk)) lockStatSlot(sk);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-poke-slot]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const pk = btn.dataset.pokeSlot;
      if (isPokeStatKey(pk)) lockPokeStatSlot(pk);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-stat-diff]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const d = btn.dataset.statDiff;
      if (!isDifficulty(d) || d === settings.difficulty) return;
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
    const modeLabel = pokeMode ? "6-Stat Pokémon Raid" : "7-Stat Roll";
    void shareScore(
      `HERO ROLL ${prefix}⚡ ${modeLabel} (${settings.difficulty}): ${won ? "VICTORY 🏆" : "DEFEAT 💀"} ${statState.displayedScore} vs ${statState.target.name} (${statState.targetThreat})`
    );
  });
}

// =========================================================================
// MODE 2: KILL / PROTECT — WITH KNOCKOUT CLASH OR TOTAL SCORE OPTION!
// =========================================================================
interface KPPairResult {
  round: number;
  killer: Character;
  protector: Character;
  statLabel: string;
  killScore: number;
  protScore: number;
  killEff: string;
  killTone: string;
  protEff: string;
  protTone: string;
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
  boardEntering: boolean;
}

function createFreshKPState(subMode: KPSubMode): KPGameState {
  const rng = getRoundRng("kp");
  const deck = drawDeck(settings.selectedUniverses, 32, settings.balancedMix, rng);
  const current = deck.pop()!;
  rollHolo(current);
  preloadPortraits([current, ...deck.slice(-16)], 17);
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
    boardEntering: true,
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
  if (kpAutoInterval !== null) {
    window.clearInterval(kpAutoInterval);
    kpAutoInterval = null;
  }
  const epoch = roundEpoch;
  const pool = getSelectedPool();
  const localPool = pool.filter((c) => c.portrait.startsWith("/portraits/"));
  const seedPool = localPool.length >= 10 ? localPool : pool;
  const preloadSlice: Character[] = [];
  for (let i = 0; i < Math.min(20, seedPool.length); i++) {
    preloadSlice.push(seedPool[Math.floor(Math.random() * seedPool.length)]);
  }
  preloadPortraits(preloadSlice, 20);

  const intervalMs = rawFx.isReducedMotion() ? 360 : 95;
  kpAutoInterval = window.setInterval(() => {
    if (
      epoch !== roundEpoch ||
      activeMode !== "kp" ||
      kpState.subMode !== "roulette" ||
      kpState.complete ||
      kpState.clashing ||
      kpState.spinning
    ) {
      return;
    }
    const readyNow = pool.filter((c) => isPortraitReady(c));
    const pickFrom = readyNow.length >= 6 ? readyNow : localPool.length >= 6 ? localPool : pool;
    const rnd = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    kpState.current = rnd;
    const img = document.getElementById("kp-roulette-img") as HTMLImageElement | null;
    const nameEl = document.getElementById("kp-roulette-name");
    const uniEl = document.getElementById("kp-roulette-uni");
    updatePortraitImgEl(img, rnd);
    if (nameEl) nameEl.textContent = rnd.name;
    updateUniBadgeEl(uniEl, rnd);
  }, intervalMs);
}

function pickUniqueKPChar(): Character {
  const used = new Set(kpState.slots.filter(Boolean).map((c) => c!.id));
  while (kpState.deck.length > 0) {
    const c = kpState.deck.pop()!;
    if (!used.has(c.id)) {
      rollHolo(c);
      return c;
    }
  }
  const fresh = drawDeck(settings.selectedUniverses, 10, settings.balancedMix, Math.random, used);
  const picked = fresh[0] ?? ROSTER[0];
  rollHolo(picked);
  return picked;
}

function computeKPPairs(): KPPairResult[] {
  const pokeMode = isPokemonOnly(settings.selectedUniverses);
  const statPool: StatKey[] = ["COMBAT", "POWER", "STRENGTH", "SPEED", "MAGIC"];
  const pokePool: PokeStatKey[] = ["atk", "spa", "def", "spd", "spe"];
  const pokeLabels = ["ATK", "SP.A", "DEF", "SP.D", "SPD"];

  return [0, 1, 2, 3, 4].map((i) => {
    const killer = kpState.slots[i]!;
    const protector = kpState.slots[i + 5]!;
    const killMatch = getPokemonMatchup(killer, protector);
    const protMatch = getPokemonMatchup(protector, killer);

    let killScore: number;
    let protScore: number;
    let statLabel: string;

    if (pokeMode && killer.pokemonStats && protector.pokemonStats) {
      const pk = pokePool[i];
      statLabel = pokeLabels[i];
      killScore = Math.round((killer.pokemonStats.bst * 0.22 + killer.pokemonStats[pk] * 1.45) * killMatch.factor);
      protScore = Math.round((protector.pokemonStats.bst * 0.22 + protector.pokemonStats[pk] * 1.45) * protMatch.factor);
    } else {
      const stat = statPool[i];
      statLabel = statShort(stat);
      killScore = Math.round((killer.overall * 0.65 + killer.stats[stat] * 1.9) * killMatch.factor);
      protScore = Math.round((protector.overall * 0.65 + protector.stats[stat] * 1.9) * protMatch.factor);
    }

    return {
      round: i + 1,
      killer,
      protector,
      statLabel,
      killScore,
      protScore,
      killEff: killMatch.short,
      killTone: killMatch.tone,
      protEff: protMatch.short,
      protTone: protMatch.tone,
      protectedWon: protScore >= killScore,
    };
  });
}

function computeKPTotalScore(): {
  killTotal: number;
  protTotal: number;
  killMVP: Character;
  protMVP: Character;
  survived: boolean;
  isPoke: boolean;
  typeNote: string;
} {
  const killers = kpState.slots.slice(0, 5).filter((c): c is Character => Boolean(c));
  const protectors = kpState.slots.slice(5, 10).filter((c): c is Character => Boolean(c));
  const isPoke = isPokemonOnly(settings.selectedUniverses);

  if (isPoke) {
    let killEffSum = 0;
    let protEffSum = 0;
    killers.forEach((k) => {
      const avg = protectors.reduce((acc, p) => acc + getPokemonMatchup(k, p).factor, 0) / Math.max(1, protectors.length);
      killEffSum += Math.round((k.pokemonStats?.bst ?? 450) * avg);
    });
    protectors.forEach((p) => {
      const avg = killers.reduce((acc, k) => acc + getPokemonMatchup(p, k).factor, 0) / Math.max(1, killers.length);
      protEffSum += Math.round((p.pokemonStats?.bst ?? 450) * avg);
    });
    const killMVP = [...killers].sort((a, b) => (b.pokemonStats?.bst ?? 0) - (a.pokemonStats?.bst ?? 0))[0] ?? ROSTER[0];
    const protMVP = [...protectors].sort((a, b) => (b.pokemonStats?.bst ?? 0) - (a.pokemonStats?.bst ?? 0))[0] ?? ROSTER[0];
    const typeNote = "BST × 18×18 Type Matchups";
    return { killTotal: killEffSum, protTotal: protEffSum, killMVP, protMVP, survived: protEffSum >= killEffSum, isPoke, typeNote };
  }

  const killTotal = killers.reduce((s, c) => s + c.overall, 0);
  const protTotal = protectors.reduce((s, c) => s + c.overall, 0);
  const killMVP = [...killers].sort((a, b) => b.overall - a.overall)[0] ?? ROSTER[0];
  const protMVP = [...protectors].sort((a, b) => b.overall - a.overall)[0] ?? ROSTER[0];
  return { killTotal, protTotal, killMVP, protMVP, survived: protTotal >= killTotal, isPoke: false, typeNote: "" };
}

function finishKPByMode(): void {
  const epoch = roundEpoch;
  if (kpAutoInterval !== null) {
    window.clearInterval(kpAutoInterval);
    kpAutoInterval = null;
  }

  // Option A: Classic Total Score verdict!
  if (settings.kpVerdictMode === "total") {
    kpState.clashPairs = computeKPPairs();
    kpState.clashing = false;
    kpState.complete = true;
    const { survived, protTotal, killTotal } = computeKPTotalScore();
    if (survived) {
      sound.victory();
      fx.confetti();
      showFlashBanner(`🛡️ SURVIVED (${protTotal} vs ${killTotal})!`);
    } else {
      sound.defeat();
      fx.shake(true);
      showFlashBanner(`💀 ELIMINATED (${killTotal} vs ${protTotal})!`);
    }
    render();
    return;
  }

  // Option B: Animated 1v1 Knockout Clash!
  kpState.clashing = true;
  kpState.clashPairs = [];
  render();

  const allPairs = computeKPPairs();
  const initialDelay = rawFx.isReducedMotion() ? 120 : 380;
  const pairDelay = rawFx.isReducedMotion() ? 220 : 720;

  const stepPair = (i: number) => {
    if (activeMode !== "kp" || epoch !== roundEpoch) return;
    const pair = allPairs[i];
    kpState.clashPairs.push(pair);
    sound.lock(pair.protectedWon);
    fx.shake(!pair.protectedWon);
    const effSub = pair.protectedWon
      ? pair.protEff ? `${pair.protEff} ${pair.protector.name} vs ${pair.killer.name}` : `${pair.protector.name} vs ${pair.killer.name}`
      : pair.killEff ? `${pair.killEff} ${pair.killer.name} vs ${pair.protector.name}` : `${pair.protector.name} vs ${pair.killer.name}`;
    fx.popWord(
      window.innerWidth * 0.5,
      window.innerHeight * 0.36,
      pair.protectedWon ? `🛡️ PAIR ${i + 1}: SAVED!` : `💀 PAIR ${i + 1}: KO!`,
      pair.protectedWon ? "#38bdf8" : "#ef4444",
      effSub
    );
    render();

    if (i < 4) {
      kpClashTimer = window.setTimeout(() => stepPair(i + 1), pairDelay);
    } else {
      kpState.clashing = false;
      kpState.complete = true;
      const protWins = kpState.clashPairs.filter((p) => p.protectedWon).length;
      if (protWins >= 3) {
        sound.victory();
        fx.confetti();
        showFlashBanner(`🛡️ SURVIVED ${protWins}-${5 - protWins}!`);
      } else {
        sound.defeat();
        fx.shake(true);
        showFlashBanner(`💀 WIPED ${5 - protWins}-${protWins}!`);
      }
      render();
    }
  };

  kpClashTimer = window.setTimeout(() => stepPair(0), initialDelay);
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
    finishKPByMode();
  } else {
    render();
  }
}

async function runKPAutoFilter(): Promise<void> {
  if (kpState.autoRunning || kpState.complete || kpState.clashing) return;
  const epoch = roundEpoch;
  const stepMs = rawFx.isReducedMotion() ? 160 : 320;
  kpState.autoRunning = true;
  render();
  while (
    epoch === roundEpoch &&
    kpState.autoRunning &&
    !kpState.complete &&
    !kpState.clashing &&
    activeMode === "kp"
  ) {
    lockNextKPRoulette();
    if (kpState.nextIdx >= 10) break;
    await sleep(stepMs);
  }
  if (epoch === roundEpoch) {
    kpState.autoRunning = false;
  }
}

function lockBlindKPSlot(idx: number): void {
  if (kpState.complete || kpState.clashing || kpState.spinning || kpState.slots[idx]) return;
  const epoch = roundEpoch;
  const fromEl = document.getElementById("kp-roulette-frame");
  const toEl = document.querySelector<HTMLElement>(`[data-kp-slot="${idx}"]`);
  flyCardTo(fromEl, toEl, kpState.current);
  kpState.slots[idx] = kpState.current;
  kpState.justSlammedIdx = idx;
  sound.lock(false);
  fx.boostSpeed(0.08);
  if (kpState.slots.every(Boolean)) {
    finishKPByMode();
  } else {
    kpState.current = pickUniqueKPChar();
    kpState.spinning = true;
    render();
    delayedSpinTimer = window.setTimeout(() => {
      delayedSpinTimer = null;
      if (activeMode !== "kp" || epoch !== roundEpoch) return;
      runCardSpin(
        "kp-roulette-img",
        "kp-roulette-name",
        "kp-roulette-uni",
        "kp-roulette-frame",
        kpState.current,
        () => {
          if (epoch !== roundEpoch) return;
          kpState.spinning = false;
          kpState.justSlammedIdx = -1;
          render();
        },
        epoch
      );
    }, rawFx.isReducedMotion() ? 16 : 80);
  }
}

function renderKPMode(): void {
  const enteringCls = kpState.boardEntering ? "is-entering" : "";
  kpState.boardEntering = false;

  const renderSlot = (idx: number, side: "kill" | "protect") => {
    const c = kpState.slots[idx];
    const isActive = kpState.subMode === "roulette" && !kpState.complete && !kpState.clashing && kpState.nextIdx === idx;
    const pickable = kpState.subMode === "blind" && !c && !kpState.spinning && !kpState.complete && !kpState.clashing;
    const slam = kpState.justSlammedIdx === idx ? "slam" : "";
    const sideLabel = side === "kill" ? "Kill Me" : "Protect Me";
    const slotAria = c
      ? `Slot ${idx + 1} (${sideLabel}): ${c.name} — tap to inspect`
      : `Slot ${idx + 1} (${sideLabel})`;
    const blindInspect = kpState.subMode === "blind" && settings.hideRarityInBlind && !kpState.complete;
    const disableAttr = c
      ? kpState.spinning
        ? "disabled"
        : ""
      : pickable
      ? ""
      : "disabled";
    return `
      <div class="kp-slot-row">
        <span class="kp-num ${side}">${idx + 1}</span>
        <button
          type="button"
          class="kp-slot ${c ? "filled" : ""} ${isActive ? "active-target" : ""} ${pickable ? "pickable" : ""} ${slam}"
          data-kp-slot="${idx}"
          ${c ? `data-inspect-card="${escapeHTML(c.id)}"${blindInspect ? ' data-inspect-blind="1"' : ""}` : ""}
          aria-label="${escapeHTML(slotAria)}"
          ${disableAttr}
        >
          ${c ? portraitImgHTML(c) : `<span class="kp-slot-num-inside">${idx + 1}</span>`}
        </button>
        <span class="kp-mini-name">${c ? escapeHTML(c.name) : side === "kill" ? "Killer" : "Protector"}</span>
      </div>`;
  };

  const ladderHTML = `
    <div class="kp-ladder">
      <div class="kp-group kp-group-kill">
        ${[0, 1, 2, 3, 4].map((i) => renderSlot(i, "kill")).join("")}
      </div>
      <div class="kp-divider">
        <div class="kp-divider-top"><span class="kp-div-full">💀 TRYING TO KILL YOU</span><span class="kp-div-short">💀 KILLERS</span></div>
        <div class="kp-divider-beam"></div>
        <div class="kp-divider-bot"><span class="kp-div-full">🛡️ PROTECTING YOU</span><span class="kp-div-short">🛡️ PROTECT</span></div>
      </div>
      <div class="kp-group kp-group-protect">
        ${[5, 6, 7, 8, 9].map((i) => renderSlot(i, "protect")).join("")}
      </div>
    </div>`;

  const verdictToggleHTML = `
    <div class="kp-verdict-toggle" role="group" aria-label="Kill/Protect scoring mode">
      <button type="button" class="verdict-pill" data-kp-verdict="knockout" aria-pressed="${settings.kpVerdictMode === "knockout"}">⚔️ 1v1 KNOCKOUT</button>
      <button type="button" class="verdict-pill" data-kp-verdict="total" aria-pressed="${settings.kpVerdictMode === "total"}">📊 TOTAL SCORE</button>
    </div>`;

  let rightHTML = "";
  if (kpState.clashing || kpState.complete) {
    if (settings.kpVerdictMode === "total" && kpState.complete) {
      const { killTotal, protTotal, killMVP, protMVP, survived, isPoke, typeNote } = computeKPTotalScore();
      const total = Math.max(1, killTotal + protTotal);
      const killPct = Math.round((killTotal / total) * 100);
      const protPct = 100 - killPct;

      rightHTML = `
        ${verdictToggleHTML}
        <div class="kp-verdict-box">
          <div class="outcome-word ${survived ? "" : "defeat"}">${survived ? "🛡️ YOU SURVIVED!" : "💀 ELIMINATED!"}</div>
          ${typeNote ? `<div class="outcome-sub">${typeNote}</div>` : ""}
          <div class="kp-clash-meter">
            <div class="kp-bar-nums">
              <span class="kp-bar-num-kill">💀 KILLERS: ${killTotal}</span>
              <span class="kp-bar-num-protect">🛡️ PROTECTORS: ${protTotal}</span>
            </div>
            <div class="kp-bar-track">
              <div class="kp-bar-kill" data-bar-pct="${killPct}"></div>
              <div class="kp-bar-protect" data-bar-pct="${protPct}"></div>
            </div>
          </div>
          <div class="kp-mvp-row">
            <div class="kp-mvp-pill">
              <small>💀 TOP KILLER MVP</small>
              <strong>${escapeHTML(killMVP.name)} (${isPoke && killMVP.pokemonStats ? `BST ${killMVP.pokemonStats.bst}` : killMVP.overall})</strong>
            </div>
            <div class="kp-mvp-pill">
              <small>🛡️ TOP PROTECTOR MVP</small>
              <strong>${escapeHTML(protMVP.name)} (${isPoke && protMVP.pokemonStats ? `BST ${protMVP.pokemonStats.bst}` : protMVP.overall})</strong>
            </div>
          </div>
          <div class="extra-btn-row">
            <button type="button" id="kpShareBtn" class="comic-btn-sm">📋 COPY SCORE</button>
            <button type="button" id="kpPlayAgainBtn" class="comic-btn-sm primary">↻ PLAY AGAIN</button>
          </div>
        </div>`;
    } else {
      const protWins = kpState.clashPairs.filter((p) => p.protectedWon).length;
      const killWins = kpState.clashPairs.length - protWins;
      const survived = protWins >= 3;
      rightHTML = `
        ${kpState.complete ? verdictToggleHTML : ""}
        <div class="kp-clash-panel">
          <div class="kp-clash-head">
            <span class="kp-score-pill kill">💀 KILLERS: ${killWins}</span>
            <span class="kp-clash-title">⚔️ 5v5 KNOCKOUT CLASH</span>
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
                      <div class="kp-pair-img${p.killer.universe === "POKEMON" ? " poke-bg" : ""}" data-inspect-card="${escapeHTML(p.killer.id)}" title="Inspect ${escapeHTML(p.killer.name)}">${portraitImgHTML(p.killer)}</div>
                      <span class="kp-pair-name">${escapeHTML(p.killer.name)}</span>
                      ${p.killEff ? `<span class="kp-eff-tag eff-${p.killTone}">${p.killEff}</span>` : ""}
                      <strong class="kp-pair-pts">${p.killScore}</strong>
                    </div>
                    <span class="kp-pair-badge ${p.protectedWon ? "prot" : "kill"}">${p.protectedWon ? "🛡️ SAVED" : "💀 KO!"}</span>
                    <div class="kp-pair-side right">
                      <strong class="kp-pair-pts">${p.protScore}</strong>
                      ${p.protEff ? `<span class="kp-eff-tag eff-${p.protTone}">${p.protEff}</span>` : ""}
                      <span class="kp-pair-name">${escapeHTML(p.protector.name)}</span>
                      <div class="kp-pair-img${p.protector.universe === "POKEMON" ? " poke-bg" : ""}" data-inspect-card="${escapeHTML(p.protector.id)}" title="Inspect ${escapeHTML(p.protector.name)}">${portraitImgHTML(p.protector)}</div>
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
    }
  } else {
    const isKillPhase = kpState.subMode === "roulette" && kpState.nextIdx < 5;
    rightHTML = `
      <div class="kp-top-toggles">
        <div class="kp-submode-bar" role="group" aria-label="Kill/Protect pick style">
          <button type="button" class="submode-pill" data-kp-sub="roulette" aria-pressed="${kpState.subMode === "roulette"}">⚡ ROULETTE</button>
          <button type="button" class="submode-pill" data-kp-sub="blind" aria-pressed="${kpState.subMode === "blind"}">🎯 BLIND PICK</button>
        </div>
        ${verdictToggleHTML}
      </div>
      <div class="kp-phase-tag ${kpState.subMode === "blind" ? "protect" : isKillPhase ? "kill" : "protect"}">
        ${kpState.subMode === "blind" ? "TAP ANY OPEN SLOT 1–10 TO LOCK CARD!" : isKillPhase ? `SLOT #${kpState.nextIdx + 1} · TRYING TO KILL YOU!` : `SLOT #${kpState.nextIdx + 1} · PROTECTING YOU!`}
      </div>
      ${heroCardHTML(kpState.current, {
        size: "xl",
        isHolo: isHoloCard(kpState.current.id),
        neutral: kpState.subMode === "roulette" || kpState.spinning || (kpState.subMode === "blind" && settings.hideRarityInBlind),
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

  const clashCls = kpState.clashing || kpState.complete ? "is-clash-phase" : "";
  stageMount.innerHTML = `
    <section class="kp-game ${clashCls} ${enteringCls}" aria-label="Kill or Protect">
      ${ladderHTML}
      <div class="kp-stage">${rightHTML}</div>
    </section>
  `;

  applyDataBarWidths(stageMount);

  stageMount.querySelectorAll<HTMLButtonElement>("[data-kp-sub]").forEach((b) =>
    b.addEventListener("click", () => {
      const sub = b.dataset.kpSub;
      if (!isKPSubMode(sub)) return;
      sound.click();
      startNewKPGame(sub);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-kp-verdict]").forEach((b) =>
    b.addEventListener("click", () => {
      const m = b.dataset.kpVerdict;
      if (!isKPVerdictMode(m) || m === settings.kpVerdictMode) return;
      settings.kpVerdictMode = m;
      saveSettings(settings);
      sound.click();
      showToast(m === "knockout" ? "Verdict: ⚔️ 1v1 Knockout Clash" : "Verdict: 📊 Total Score");
      render();
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-kp-slot]").forEach((b) =>
    b.addEventListener("click", () => {
      const idx = parseSlotIndex(b.dataset.kpSlot, 10);
      if (kpState.subMode === "blind" && idx !== null) lockBlindKPSlot(idx);
    })
  );
  document.getElementById("kpLockBtn")?.addEventListener("click", lockNextKPRoulette);
  const rouletteFrame = document.getElementById("kp-roulette-frame");
  if (rouletteFrame) {
    if (kpState.subMode === "roulette") {
      rouletteFrame.setAttribute("tabindex", "0");
      rouletteFrame.setAttribute("role", "button");
      rouletteFrame.setAttribute("aria-label", `Lock current hero into slot ${kpState.nextIdx + 1}`);
    }
    rouletteFrame.addEventListener("click", () => {
      if (kpState.subMode === "roulette" && !kpState.autoRunning) lockNextKPRoulette();
    });
    rouletteFrame.addEventListener("keydown", (e) => {
      if (kpState.subMode === "roulette" && !kpState.autoRunning && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        lockNextKPRoulette();
      }
    });
  }
  document.getElementById("kpAutoBtn")?.addEventListener("click", () => void runKPAutoFilter());
  document.getElementById("kpPlayAgainBtn")?.addEventListener("click", () => {
    sound.reroll();
    startNewKPGame(kpState.subMode);
  });
  document.getElementById("kpShareBtn")?.addEventListener("click", () => {
    if (settings.kpVerdictMode === "total") {
      const t = computeKPTotalScore();
      void shareScore(`HERO ROLL 🛡️ Kill / Protect (Total Score): ${t.survived ? "SURVIVED 🛡️" : "WIPED 💀"} (${t.protTotal} vs ${t.killTotal})`);
    } else {
      const pw = kpState.clashPairs.filter((p) => p.protectedWon).length;
      void shareScore(`HERO ROLL 🛡️ Kill / Protect (1v1 KO): ${pw >= 3 ? "SURVIVED 🛡️" : "WIPED 💀"} (${pw}-${5 - pw})`);
    }
  });
}

// =========================================================================
// MODE 3 & MODE 4: BLIND RANK (5 OR 10) + STAT-SPECIFIC BLIND RANK (5 OR 10)
// =========================================================================
interface RankGameState {
  pokeMode: boolean;
  isStatMode: boolean;
  statKey: StatKey;
  pokeStatKey: PokeStatKey;
  size: 5 | 10;
  slots: (Character | null)[];
  deck: Character[];
  current: Character;
  skipsLeft: number;
  spinning: boolean;
  complete: boolean;
  justSlammedIdx: number;
  boardEntering: boolean;
}

function createFreshRankState(isStatMode: boolean): RankGameState {
  const pokeMode = isPokemonOnly(settings.selectedUniverses);
  const size = settings.rankSize;
  const statKey = settings.statRankStat;
  const pokeStatKey = settings.pokeStatRankStat;
  const saltStat = pokeMode ? pokeStatKey : statKey;
  const rng = getRoundRng(isStatMode ? `statrank-${saltStat}-${size}` : `rank-${pokeMode ? "bst-" : ""}${size}`);
  const deck = drawDeck(settings.selectedUniverses, size + 8, settings.balancedMix, rng);
  const current = deck.pop()!;
  rollHolo(current);
  preloadPortraits([current, ...deck.slice(-14)], 15);
  return {
    pokeMode,
    isStatMode,
    statKey,
    pokeStatKey,
    size,
    slots: Array(size).fill(null),
    deck,
    current,
    skipsLeft: size === 10 ? 2 : 1,
    spinning: false,
    complete: false,
    justSlammedIdx: -1,
    boardEntering: true,
  };
}

let rankState: RankGameState = createFreshRankState(false);

function startNewRankGame(isStatMode: boolean, animate = true): void {
  stopAllTimers();
  const epoch = roundEpoch;
  rankState = createFreshRankState(isStatMode);
  if (animate) {
    rankState.spinning = true;
    render();
    runCardSpin(
      "rank-draw-img",
      "rank-draw-name",
      "rank-draw-uni",
      "rank-draw-frame",
      rankState.current,
      () => {
        if (epoch !== roundEpoch) return;
        rankState.spinning = false;
        render();
      },
      epoch
    );
  } else {
    render();
  }
}

function rankValue(c: Character, st: RankGameState): number {
  if (st.pokeMode && c.pokemonStats) {
    return st.isStatMode ? c.pokemonStats[st.pokeStatKey] : c.pokemonStats.bst;
  }
  return st.isStatMode ? c.stats[st.statKey] : c.overall;
}

function computeRankAccuracy(st: RankGameState): { accuracy: number; trueRankMap: Map<string, number> } {
  const chars = st.slots.filter((c): c is Character => Boolean(c));
  const sorted = [...chars].sort(
    (a, b) => rankValue(b, st) - rankValue(a, st) || (b.pokemonStats?.bst ?? b.overall) - (a.pokemonStats?.bst ?? a.overall)
  );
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
  const epoch = roundEpoch;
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
    rollHolo(next);
    rankState.current = next;
    rankState.spinning = true;
    render();
    delayedSpinTimer = window.setTimeout(() => {
      delayedSpinTimer = null;
      if ((activeMode !== "rank" && activeMode !== "statrank") || epoch !== roundEpoch) return;
      runCardSpin(
        "rank-draw-img",
        "rank-draw-name",
        "rank-draw-uni",
        "rank-draw-frame",
        next,
        () => {
          if (epoch !== roundEpoch) return;
          rankState.spinning = false;
          rankState.justSlammedIdx = -1;
          render();
        },
        epoch
      );
    }, rawFx.isReducedMotion() ? 16 : 90);
  }
}

function skipRankCard(): void {
  if (rankState.spinning || rankState.complete || rankState.skipsLeft <= 0) return;
  const epoch = roundEpoch;
  rankState.skipsLeft--;
  const next = rankState.deck.pop()!;
  rollHolo(next);
  rankState.current = next;
  rankState.spinning = true;
  sound.reroll();
  render();
  runCardSpin(
    "rank-draw-img",
    "rank-draw-name",
    "rank-draw-uni",
    "rank-draw-frame",
    next,
    () => {
      if (epoch !== roundEpoch) return;
      rankState.spinning = false;
      render();
    },
    epoch
  );
}

function renderRankMode(): void {
  if (renderTwoPHandoffIfNeeded(() => startNewRankGame(rankState.isStatMode, true))) return;

  const { accuracy, trueRankMap } = rankState.complete
    ? computeRankAccuracy(rankState)
    : { accuracy: 0, trueRankMap: new Map<string, number>() };

  const statDef = STATS.find((x) => x.key === rankState.statKey)!;
  const pokeStatDef = POKE_STATS.find((x) => x.key === rankState.pokeStatKey)!;
  const activeStatLabel = rankState.pokeMode ? pokeStatDef.label : statDef.label;
  const activeStatShort = rankState.pokeMode ? pokeStatDef.short : statDef.short;
  const isTen = rankState.size === 10;
  const rankLabels5 = ["GOAT (#1)", "ELITE (#2)", "SOLID (#3)", "MID (#4)", "WEAKEST (#5)"];
  const rankLabels10 = ["GOAT", "ICON", "ELITE", "STAR", "SOLID", "MID", "BENCH", "WEAK", "FODDER", "COOKED"];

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
        const metric = rankState.pokeMode && c.pokemonStats
          ? rankState.isStatMode
            ? `${activeStatShort} ${c.pokemonStats[rankState.pokeStatKey]}`
            : `BST ${c.pokemonStats.bst}`
          : rankState.isStatMode
          ? `${activeStatShort} ${c.stats[rankState.statKey]}`
          : `OVR ${c.overall}`;
        pillHTML = `<span class="rank-verdict-pill ${cls}">#${trueR} · ${metric}</span>`;
      }
      const subText = c.pokemonTypes?.length
        ? c.pokemonTypes.map((t) => POKE_TYPE_META[t].label).join(" / ")
        : c.universe;
      const blindInspect = settings.hideRarityInBlind && !rankState.complete;
      return `
        <button type="button" class="rank-slot-btn filled ${isTen ? "compact-10" : ""} ${slam}" data-rank-slot="${idx}" data-inspect-card="${escapeHTML(c.id)}"${blindInspect ? ' data-inspect-blind="1"' : ""} aria-label="${escapeHTML(`Rank #${idx + 1}: ${c.name} — tap to inspect`)}" ${rankState.spinning ? "disabled" : ""}>
          <span class="rank-medal ${medalCls}">#${idx + 1}</span>
          <div class="rank-thumb-wrap${c.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(c, "", "rank-thumb")}</div>
          <div class="rank-slot-info">
            <span class="rank-slot-title">${escapeHTML(c.name)}</span>
            <span class="rank-slot-sub">${subText}</span>
          </div>
          ${pillHTML}
        </button>`;
    }
    return `
      <button type="button" class="rank-slot-btn open ${isTen ? "compact-10" : ""}" data-rank-slot="${idx}" ${rankState.spinning || rankState.complete ? "disabled" : ""}>
        <span class="rank-medal ${medalCls}">#${idx + 1}</span>
        <div class="rank-slot-info">
          <span class="rank-slot-title">${isTen ? rankLabels10[idx] : rankLabels5[idx]}</span>
          <span class="rank-slot-sub">TAP TO LOCK ${escapeHTML(rankState.current.name)}</span>
        </div>
      </button>`;
  }).join("");

  const statSelectorHTML = rankState.isStatMode
    ? rankState.pokeMode
      ? `<div class="statrank-pills" role="group" aria-label="Select Pokémon base stat">
          ${POKE_STATS.map(
            (st) =>
              `<button type="button" class="sr-pill stat-c-${st.key.toLowerCase()}" data-sr-poke-stat="${st.key}" aria-pressed="${rankState.pokeStatKey === st.key}">${st.short}</button>`
          ).join("")}
        </div>`
      : `<div class="statrank-pills" role="group" aria-label="Select ranking stat">
          ${STATS.map(
            (st) =>
              `<button type="button" class="sr-pill stat-c-${st.key.toLowerCase()}" data-sr-stat="${st.key}" aria-pressed="${rankState.statKey === st.key}">${st.short}</button>`
          ).join("")}
        </div>`
    : "";

  const sizeToggleHTML = `
    <div class="rank-size-bar" role="group" aria-label="Blind rank controls">
      <button type="button" class="size-pill" data-rank-size="5" aria-pressed="${rankState.size === 5}">RANK 5</button>
      <button type="button" class="size-pill" data-rank-size="10" aria-pressed="${rankState.size === 10}">RANK 10</button>
      <button type="button" class="size-pill" id="rankBlindFxToggle" aria-pressed="${settings.hideRarityInBlind}" title="Toggle rarity animations and glow hints in blind modes">${settings.hideRarityInBlind ? "🙈 HIDE TIERS" : "✨ SHOW TIERS"}</button>
    </div>`;

  const titleText = rankState.isStatMode
    ? `RANK BY ${activeStatLabel} (1 BEST → ${rankState.size} LOWEST)`
    : rankState.pokeMode
    ? `BLIND RANK BY BST: 1 (HIGHEST) → ${rankState.size} (LOWEST)`
    : `BLIND RANK 1 (STRONGEST) → ${rankState.size} (WEAKEST)`;

  let rightHTML = "";
  if (rankState.complete) {
    const grade = accuracy >= 92 ? "S+" : accuracy >= 78 ? "A" : accuracy >= 60 ? "B" : accuracy >= 40 ? "C" : "F";
    rightHTML = `
      <div class="outcome-banner">
        <div class="outcome-word ${accuracy < 50 ? "defeat" : ""}">GRADE ${grade} · ${accuracy}%</div>
        <div class="outcome-sub">${rankState.isStatMode ? `${activeStatLabel} BLIND RANK ${rankState.size}` : `${rankState.pokeMode ? "BST " : ""}BLIND RANK ${rankState.size}`}</div>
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
        neutral: settings.hideRarityInBlind || rankState.spinning,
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

  const enteringCls = rankState.boardEntering ? "is-entering" : "";
  rankState.boardEntering = false;

  stageMount.innerHTML = `
    <section class="rank-game ${isTen ? "is-rank-10" : ""} ${enteringCls}" aria-label="${rankState.isStatMode ? "Stat Blind Rank" : "Blind Rank"}">
      <div class="rank-ladder ${isTen ? "ladder-10" : ""}">${ladderHTML}</div>
      <div class="rank-right">${rightHTML}</div>
    </section>
  `;

  stageMount.querySelectorAll<HTMLButtonElement>("[data-rank-slot]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const idx = parseSlotIndex(btn.dataset.rankSlot, rankState.size);
      if (idx !== null) placeBlindRank(idx);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-rank-size]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const raw = btn.dataset.rankSize;
      const sz = raw === "5" ? 5 : raw === "10" ? 10 : null;
      if (sz === null || sz === settings.rankSize) return;
      settings.rankSize = sz;
      saveSettings(settings);
      sound.click();
      initTwoPForCurrentMode();
      startNewRankGame(rankState.isStatMode, true);
    })
  );
  document.getElementById("rankBlindFxToggle")?.addEventListener("click", () => {
    settings.hideRarityInBlind = !settings.hideRarityInBlind;
    saveSettings(settings);
    sound.click();
    showToast(settings.hideRarityInBlind ? "🙈 Rarity FX hidden in blind modes" : "✨ Rarity FX shown in blind modes");
    render();
  });
  stageMount.querySelectorAll<HTMLButtonElement>("[data-sr-stat]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const sk = btn.dataset.srStat;
      if (!isStatKey(sk) || sk === settings.statRankStat) return;
      settings.statRankStat = sk;
      saveSettings(settings);
      sound.click();
      initTwoPForCurrentMode();
      startNewRankGame(true, true);
    })
  );
  stageMount.querySelectorAll<HTMLButtonElement>("[data-sr-poke-stat]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const pk = btn.dataset.srPokeStat;
      if (!isPokeStatKey(pk) || pk === settings.pokeStatRankStat) return;
      settings.pokeStatRankStat = pk;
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
    const modeName = rankState.isStatMode ? `${activeStatLabel} Blind Rank ${rankState.size}` : `${rankState.pokeMode ? "BST " : ""}Blind Rank ${rankState.size}`;
    const prefix = settings.dailyMode ? `Daily #${getDailyIssueNumber()} ` : "";
    void shareScore(`HERO ROLL ${prefix}🏆 ${modeName}: ${accuracy}% Accuracy!`);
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
  else if (activeMode === "budget") extraModes.startBudget(false);
  else if (activeMode === "crew") extraModes.startCrew(false);
  else if (activeMode === "fraud") extraModes.startFraud(false);
}

function restartActiveMode(forceNew: boolean): void {
  stopAllTimers();
  if (forceNew) {
    extraModes.resetAll();
    (["stat", "kp", "rank", "statrank"] as GameMode[]).forEach((m) => staleModes.add(m));
  }
  staleModes.delete(activeMode);
  if (activeMode === "stat") startNewStatGame(false);
  else if (activeMode === "kp") startNewKPGame(kpState.subMode);
  else if (activeMode === "rank") startNewRankGame(false, false);
  else if (activeMode === "statrank") startNewRankGame(true, false);
  else if (activeMode === "budget") extraModes.startBudget(forceNew);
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

  const wasStale = staleModes.delete(mode);
  if (mode === "stat") {
    if (wasStale) startNewStatGame(false);
    else render();
  } else if (mode === "rank") startNewRankGame(false, false);
  else if (mode === "statrank") startNewRankGame(true, false);
  else if (mode === "kp") {
    if (wasStale) startNewKPGame(kpState.subMode);
    else {
      render();
      if (!kpState.complete && !kpState.clashing && kpState.subMode === "roulette") startKPRouletteLoop();
    }
  } else {
    render();
  }
}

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

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.key.toLowerCase() === "m") {
    settings.sfxEnabled = !settings.sfxEnabled;
    sound.syncMute(settings.sfxEnabled);
    saveSettings(settings);
    showToast(settings.sfxEnabled ? "🔊 Sound FX ON" : "🔇 Sound FX MUTED");
  }
});

modeSwitcher.addEventListener("scroll", syncModeSwitcherFades, { passive: true });
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(syncModeSwitcherFades).observe(modeSwitcher);
}

initCardInspector((id) => ROSTER_BY_ID.get(id), () => sound.click());
initTwoPForCurrentMode();
renderHeaderBars();
render();
