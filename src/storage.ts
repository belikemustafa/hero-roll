import { ALL_UNIVERSES, type AppSettings, type Difficulty, type StatKey, type Universe } from "./types";

const SETTINGS_KEY = "heroroll_settings_v4";
const DEX_KEY = "heroroll_dex_v4";
const HOLO_KEY = "heroroll_holo_v4";
const STATS_KEY = "heroroll_records_v4";

export interface PlayerRecords {
  gauntletBest: number;
  hiloBest: number;
  fraudBest: number;
  rankBestStreak: number;
  dailyCompleted: Record<string, string>; // "YYYY-MM-DD:mode" -> summary
}

const DEFAULT_SETTINGS: AppSettings = {
  selectedUniverses: [...ALL_UNIVERSES],
  balancedMix: true,
  difficulty: "NORMAL",
  rankSize: 5,
  statRankStat: "STRENGTH",
  dailyMode: false,
  twoPlayerMode: false,
  holoEnabled: true,
  sfxEnabled: true,
};

const VALID_UNIS = new Set<string>(ALL_UNIVERSES);
const VALID_DIFFS = new Set<string>(["NORMAL", "HARD", "NIGHTMARE"]);
const VALID_STATS = new Set<string>([
  "STRENGTH", "SPEED", "MAGIC", "COMBAT", "TECH", "INTELLIGENCE", "POWER",
]);

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, selectedUniverses: [...ALL_UNIVERSES] };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const unis = Array.isArray(parsed.selectedUniverses)
      ? parsed.selectedUniverses.filter((u): u is Universe => typeof u === "string" && VALID_UNIS.has(u))
      : [...ALL_UNIVERSES];
    return {
      selectedUniverses: unis.length > 0 ? unis : [...ALL_UNIVERSES],
      balancedMix: typeof parsed.balancedMix === "boolean" ? parsed.balancedMix : true,
      difficulty: typeof parsed.difficulty === "string" && VALID_DIFFS.has(parsed.difficulty)
        ? (parsed.difficulty as Difficulty)
        : "NORMAL",
      rankSize: parsed.rankSize === 10 ? 10 : 5,
      statRankStat: typeof parsed.statRankStat === "string" && VALID_STATS.has(parsed.statRankStat)
        ? (parsed.statRankStat as StatKey)
        : "STRENGTH",
      dailyMode: Boolean(parsed.dailyMode),
      twoPlayerMode: Boolean(parsed.twoPlayerMode),
      holoEnabled: typeof parsed.holoEnabled === "boolean" ? parsed.holoEnabled : true,
      sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS, selectedUniverses: [...ALL_UNIVERSES] };
  }
}

export function saveSettings(s: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch { /* ignore */ }
}

export function loadUnlockedDex(): Set<string> {
  try {
    const raw = localStorage.getItem(DEX_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveUnlockedDex(set: Set<string>): void {
  try {
    localStorage.setItem(DEX_KEY, JSON.stringify([...set]));
  } catch { /* ignore */ }
}

export function loadHoloDex(): Set<string> {
  try {
    const raw = localStorage.getItem(HOLO_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveHoloDex(set: Set<string>): void {
  try {
    localStorage.setItem(HOLO_KEY, JSON.stringify([...set]));
  } catch { /* ignore */ }
}

export function loadRecords(): PlayerRecords {
  const legacyGauntlet = Number(localStorage.getItem("heroroll_gauntlet_best") || "0") || 0;
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) {
      return { gauntletBest: legacyGauntlet, hiloBest: 0, fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
    }
    const p = JSON.parse(raw) as Partial<PlayerRecords>;
    return {
      gauntletBest: Math.max(legacyGauntlet, Number(p.gauntletBest) || 0),
      hiloBest: Number(p.hiloBest) || 0,
      fraudBest: Number(p.fraudBest) || 0,
      rankBestStreak: Number(p.rankBestStreak) || 0,
      dailyCompleted: p.dailyCompleted && typeof p.dailyCompleted === "object" ? p.dailyCompleted : {},
    };
  } catch {
    return { gauntletBest: legacyGauntlet, hiloBest: 0, fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
  }
}

export function saveRecords(rec: PlayerRecords): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(rec));
    localStorage.setItem("heroroll_gauntlet_best", String(rec.gauntletBest));
  } catch { /* ignore */ }
}

export function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getDailyIssueNumber(): number {
  const start = Date.UTC(2026, 11, 25);
  const now = Date.now();
  return Math.max(1, Math.floor((now - start) / 86400000) + 1);
}
