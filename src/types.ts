export type StatKey =
  | "STRENGTH"
  | "SPEED"
  | "MAGIC"
  | "COMBAT"
  | "TECH"
  | "INTELLIGENCE"
  | "POWER";

export type Universe = "MARVEL" | "DC" | "ANIME" | "MOVIES" | "WWE" | "POKEMON";

export const ALL_UNIVERSES: Universe[] = [
  "MARVEL",
  "DC",
  "ANIME",
  "MOVIES",
  "WWE",
  "POKEMON",
];

export const UNIVERSE_META: Record<
  Universe,
  { label: string; short: string; color: string; bg: string; icon: string }
> = {
  MARVEL: { label: "MARVEL", short: "MRV", color: "#fff", bg: "#dc2626", icon: "🦸" },
  DC: { label: "DC", short: "DC", color: "#fff", bg: "#2563eb", icon: "🦇" },
  ANIME: { label: "ANIME", short: "ANI", color: "#fff", bg: "#9333ea", icon: "⚡" },
  MOVIES: { label: "MOVIES", short: "MOV", color: "#09090b", bg: "#f59e0b", icon: "🎬" },
  WWE: { label: "WWE", short: "WWE", color: "#fff", bg: "#e11d48", icon: "🤼" },
  POKEMON: { label: "POKÉMON", short: "PKM", color: "#09090b", bg: "#22c55e", icon: "🔴" },
};

export interface StatDef {
  key: StatKey;
  label: string;
  short: string;
  row: 1 | 2;
  color: string;
}

export const STATS: StatDef[] = [
  { key: "STRENGTH", label: "STRENGTH", short: "STR", row: 1, color: "#f59e0b" },
  { key: "SPEED", label: "SPEED", short: "SPD", row: 1, color: "#38bdf8" },
  { key: "MAGIC", label: "MAGIC", short: "MAG", row: 1, color: "#c084fc" },
  { key: "COMBAT", label: "COMBAT", short: "CMB", row: 1, color: "#f97316" },
  { key: "TECH", label: "TECH", short: "TEC", row: 2, color: "#22d3ee" },
  { key: "INTELLIGENCE", label: "INTELLIGENCE", short: "INT", row: 2, color: "#4ade80" },
  { key: "POWER", label: "POWER", short: "PWR", row: 2, color: "#f43f5e" },
];

export type Alignment = "HERO" | "VILLAIN" | "ANTI-HERO";

export interface Character {
  id: string;
  name: string;
  universe: Universe;
  portrait: string;
  fallbackPortrait?: string;
  alignment: Alignment;
  accent: string;
  threatLevel: number;
  overall: number;
  stats: Record<StatKey, number>;
}

export type GameMode =
  | "stat"
  | "kp"
  | "rank"
  | "statrank"
  | "budget"
  | "crew"
  | "fraud";

export interface ModeMeta {
  id: GameMode;
  icon: string;
  label: string;
  short: string;
  desc: string;
  badge?: string;
}

export const GAME_MODES: ModeMeta[] = [
  { id: "stat", icon: "⚡", label: "7-STAT ROLL", short: "7-STAT", desc: "Beat a boss's threat across 7 stats" },
  { id: "kp", icon: "🛡️", label: "KILL / PROTECT", short: "KILL/PROT", desc: "5v5 Knockout Clash or Total Score verdict" },
  { id: "rank", icon: "🏆", label: "BLIND RANK", short: "BLIND RANK", desc: "Blind rank 5 or 10 cards by Overall" },
  { id: "statrank", icon: "🎯", label: "STAT BLIND RANK", short: "STAT RANK", desc: "Blind rank 5 or 10 cards by 1 stat", badge: "NEW" },
  { id: "budget", icon: "💰", label: "$15 DREAM TEAM", short: "$15 TEAM", desc: "Fill all 5 roles on $15 ($5/$3/$1) vs Rival Squad", badge: "NEW" },
  { id: "crew", icon: "🚨", label: "SURVIVAL CREW", short: "CREW", desc: "6 viral roles — survive or get wiped", badge: "NEW" },
  { id: "fraud", icon: "🕵️", label: "SPOT THE FRAUD", short: "FRAUD", desc: "5s timer — tap the odd card out", badge: "NEW" },
];

export type Difficulty = "NORMAL" | "HARD" | "NIGHTMARE";
export type KPVerdictMode = "knockout" | "total";

export interface AppSettings {
  selectedUniverses: Universe[];
  balancedMix: boolean;
  difficulty: Difficulty;
  kpVerdictMode: KPVerdictMode;
  rankSize: 5 | 10;
  statRankStat: StatKey;
  dailyMode: boolean;
  twoPlayerMode: boolean;
  holoEnabled: boolean;
  hideRarityInBlind: boolean;
  sfxEnabled: boolean;
}
