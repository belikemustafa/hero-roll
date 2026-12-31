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

export const STAT_SHORT_MAP: Record<StatKey, string> = {
  STRENGTH: "STR",
  SPEED: "SPD",
  MAGIC: "MAG",
  COMBAT: "CMB",
  TECH: "TEC",
  INTELLIGENCE: "INT",
  POWER: "PWR",
};

export function statShort(key: StatKey): string {
  return STAT_SHORT_MAP[key];
}

export type PokemonType =
  | "normal"
  | "fire"
  | "water"
  | "electric"
  | "grass"
  | "ice"
  | "fighting"
  | "poison"
  | "ground"
  | "flying"
  | "psychic"
  | "bug"
  | "rock"
  | "ghost"
  | "dragon"
  | "dark"
  | "steel"
  | "fairy";

export type PokeStatKey = "hp" | "atk" | "def" | "spa" | "spd" | "spe";

export interface PokemonBaseStats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
  bst: number;
}

export interface PokeStatDef {
  key: PokeStatKey;
  label: string;
  short: string;
  row: 1 | 2;
  color: string;
}

export const POKE_STATS: PokeStatDef[] = [
  { key: "hp", label: "HP", short: "HP", row: 1, color: "#ef4444" },
  { key: "atk", label: "ATTACK", short: "ATK", row: 1, color: "#f97316" },
  { key: "def", label: "DEFENSE", short: "DEF", row: 1, color: "#facc15" },
  { key: "spa", label: "SP. ATK", short: "SP.A", row: 2, color: "#38bdf8" },
  { key: "spd", label: "SP. DEF", short: "SP.D", row: 2, color: "#4ade80" },
  { key: "spe", label: "SPEED", short: "SPD", row: 2, color: "#ec4899" },
];

export function isPokemonOnly(selected: readonly Universe[]): boolean {
  return selected.length === 1 && selected[0] === "POKEMON";
}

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
  pokemonTypes?: PokemonType[];
  pokemonStats?: PokemonBaseStats;
}

export type GameMode =
  | "stat"
  | "kp"
  | "rank"
  | "statrank"
  | "budget"
  | "league"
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
  { id: "stat", icon: "⚡", label: "7-STAT ROLL", short: "7-STAT", desc: "Beat a boss's threat across 7 stats (6 Base Stats + Types for Pokémon)" },
  { id: "kp", icon: "🛡️", label: "KILL / PROTECT", short: "KILL/PROT", desc: "5v5 Knockout Clash or Total Score verdict" },
  { id: "rank", icon: "🏆", label: "BLIND RANK", short: "BLIND RANK", desc: "Blind rank 5 or 10 cards by Overall / BST" },
  { id: "statrank", icon: "🎯", label: "STAT BLIND RANK", short: "STAT RANK", desc: "Blind rank 5 or 10 cards by 1 stat" },
  { id: "budget", icon: "💰", label: "$15 DREAM TEAM", short: "$15 TEAM", desc: "Fill all 5 roles on $15 ($5/$3/$1) vs Rival Squad or 2P" },
  { id: "league", icon: "🏟️", label: "DREAM LEAGUE", short: "LEAGUE", desc: "1–4P pass & play · 5 rerolls · 6 roles · live automated league", badge: "NEW" },
  { id: "crew", icon: "🚨", label: "SURVIVAL CREW", short: "CREW", desc: "6 viral roles — survive or get wiped" },
  { id: "fraud", icon: "🕵️", label: "SPOT THE FRAUD", short: "FRAUD", desc: "5s timer — tap the odd card out" },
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
  pokeStatRankStat: PokeStatKey;
  dailyMode: boolean;
  twoPlayerMode: boolean;
  holoEnabled: boolean;
  hideRarityInBlind: boolean;
  sfxEnabled: boolean;
}
