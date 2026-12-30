import { ALL_UNIVERSES, type AppSettings, type Difficulty, type KPVerdictMode, type PokeStatKey, type StatKey, type Universe } from "./types";

const SETTINGS_KEY = "heroroll_settings_v5";
const STATS_KEY = "heroroll_records_v5";

export interface PlayerRecords {
  fraudBest: number;
  rankBestStreak: number;
  dailyCompleted: Record<string, string>;
}

const DEFAULT_SETTINGS: AppSettings = {
  selectedUniverses: [...ALL_UNIVERSES],
  balancedMix: true,
  difficulty: "NORMAL",
  kpVerdictMode: "knockout",
  rankSize: 5,
  statRankStat: "STRENGTH",
  pokeStatRankStat: "atk",
  dailyMode: false,
  twoPlayerMode: false,
  holoEnabled: true,
  hideRarityInBlind: true,
  sfxEnabled: true,
};

const VALID_UNIS = new Set<string>(ALL_UNIVERSES);
const VALID_DIFFS = new Set<string>(["NORMAL", "HARD", "NIGHTMARE"]);
const VALID_STATS = new Set<string>([
  "STRENGTH", "SPEED", "MAGIC", "COMBAT", "TECH", "INTELLIGENCE", "POWER",
]);
const VALID_POKE_STATS = new Set<string>(["hp", "atk", "def", "spa", "spd", "spe"]);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RECORD_SCORE = 999_999;

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function sanitizeScore(val: unknown): number {
  if (typeof val !== "number" || !Number.isSafeInteger(val) || val < 0) return 0;
  return Math.min(val, MAX_RECORD_SCORE);
}

function sanitizeDailyCompleted(val: unknown): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!isPlainRecord(val)) return clean;
  let count = 0;
  for (const key of Object.keys(val)) {
    if (count >= 366) break;
    if (!DATE_KEY_RE.test(key)) continue;
    const entry = val[key];
    if (typeof entry === "string" && entry.length <= 120) {
      clean[key] = entry;
      count++;
    }
  }
  return clean;
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, selectedUniverses: [...ALL_UNIVERSES] };
    const parsedRaw: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsedRaw)) {
      return { ...DEFAULT_SETTINGS, selectedUniverses: [...ALL_UNIVERSES] };
    }
    const parsed = parsedRaw as Partial<AppSettings>;
    const unis = Array.isArray(parsed.selectedUniverses)
      ? parsed.selectedUniverses.filter((u): u is Universe => typeof u === "string" && VALID_UNIS.has(u))
      : [...ALL_UNIVERSES];
    const dedupedUnis = ALL_UNIVERSES.filter((u) => unis.includes(u));
    return {
      selectedUniverses: dedupedUnis.length > 0 ? dedupedUnis : [...ALL_UNIVERSES],
      balancedMix: typeof parsed.balancedMix === "boolean" ? parsed.balancedMix : true,
      difficulty: typeof parsed.difficulty === "string" && VALID_DIFFS.has(parsed.difficulty)
        ? (parsed.difficulty as Difficulty)
        : "NORMAL",
      kpVerdictMode: parsed.kpVerdictMode === "total" ? "total" : ("knockout" as KPVerdictMode),
      rankSize: parsed.rankSize === 10 ? 10 : 5,
      statRankStat: typeof parsed.statRankStat === "string" && VALID_STATS.has(parsed.statRankStat)
        ? (parsed.statRankStat as StatKey)
        : "STRENGTH",
      pokeStatRankStat: typeof parsed.pokeStatRankStat === "string" && VALID_POKE_STATS.has(parsed.pokeStatRankStat)
        ? (parsed.pokeStatRankStat as PokeStatKey)
        : "atk",
      dailyMode: typeof parsed.dailyMode === "boolean" ? parsed.dailyMode : false,
      twoPlayerMode: typeof parsed.twoPlayerMode === "boolean" ? parsed.twoPlayerMode : false,
      holoEnabled: typeof parsed.holoEnabled === "boolean" ? parsed.holoEnabled : true,
      hideRarityInBlind: typeof parsed.hideRarityInBlind === "boolean" ? parsed.hideRarityInBlind : true,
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

export function loadRecords(): PlayerRecords {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
    const parsedRaw: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsedRaw)) {
      return { fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
    }
    return {
      fraudBest: sanitizeScore(parsedRaw.fraudBest),
      rankBestStreak: sanitizeScore(parsedRaw.rankBestStreak),
      dailyCompleted: sanitizeDailyCompleted(parsedRaw.dailyCompleted),
    };
  } catch {
    return { fraudBest: 0, rankBestStreak: 0, dailyCompleted: {} };
  }
}

export function saveRecords(rec: PlayerRecords): void {
  try {
    const safe: PlayerRecords = {
      fraudBest: sanitizeScore(rec.fraudBest),
      rankBestStreak: sanitizeScore(rec.rankBestStreak),
      dailyCompleted: sanitizeDailyCompleted(rec.dailyCompleted),
    };
    localStorage.setItem(STATS_KEY, JSON.stringify(safe));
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
