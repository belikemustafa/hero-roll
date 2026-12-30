import type { Character, PokemonType } from "./types";

export interface PokeTypeMeta {
  label: string;
  short: string;
  bg: string;
  fg: string;
  icon: string;
}

export const ALL_POKE_TYPES: PokemonType[] = [
  "normal",
  "fire",
  "water",
  "electric",
  "grass",
  "ice",
  "fighting",
  "poison",
  "ground",
  "flying",
  "psychic",
  "bug",
  "rock",
  "ghost",
  "dragon",
  "dark",
  "steel",
  "fairy",
];

export const POKE_TYPE_META: Record<PokemonType, PokeTypeMeta> = {
  normal:   { label: "NORMAL",   short: "NRM", bg: "#9ca3af", fg: "#09090b", icon: "⚪" },
  fire:     { label: "FIRE",     short: "FIR", bg: "#f97316", fg: "#ffffff", icon: "🔥" },
  water:    { label: "WATER",    short: "WAT", bg: "#3b82f6", fg: "#ffffff", icon: "💧" },
  electric: { label: "ELECTRIC", short: "ELC", bg: "#facc15", fg: "#09090b", icon: "⚡" },
  grass:    { label: "GRASS",    short: "GRS", bg: "#22c55e", fg: "#09090b", icon: "🌿" },
  ice:      { label: "ICE",      short: "ICE", bg: "#38bdf8", fg: "#09090b", icon: "❄️" },
  fighting: { label: "FIGHTING", short: "FGT", bg: "#dc2626", fg: "#ffffff", icon: "🥊" },
  poison:   { label: "POISON",   short: "PSN", bg: "#a855f7", fg: "#ffffff", icon: "☠️" },
  ground:   { label: "GROUND",   short: "GRD", bg: "#d97706", fg: "#ffffff", icon: "⛰️" },
  flying:   { label: "FLYING",   short: "FLY", bg: "#818cf8", fg: "#ffffff", icon: "🪽" },
  psychic:  { label: "PSYCHIC",  short: "PSY", bg: "#ec4899", fg: "#ffffff", icon: "🔮" },
  bug:      { label: "BUG",      short: "BUG", bg: "#84cc16", fg: "#09090b", icon: "🪲" },
  rock:     { label: "ROCK",     short: "RCK", bg: "#a16207", fg: "#ffffff", icon: "🪨" },
  ghost:    { label: "GHOST",    short: "GHO", bg: "#6d28d9", fg: "#ffffff", icon: "👻" },
  dragon:   { label: "DRAGON",   short: "DRG", bg: "#4f46e5", fg: "#ffffff", icon: "🐉" },
  dark:     { label: "DARK",     short: "DRK", bg: "#334155", fg: "#ffffff", icon: "🌑" },
  steel:    { label: "STEEL",    short: "STL", bg: "#94a3b8", fg: "#09090b", icon: "⚙️" },
  fairy:    { label: "FAIRY",    short: "FAI", bg: "#f472b6", fg: "#09090b", icon: "✨" },
};

/**
 * Official Gen 6-9 18x18 Pokemon Type Effectiveness Chart.
 * Key = attacking type; value = map of defending types with non-1x multipliers.
 */
const TYPE_CHART: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
  fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison:   { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground:   { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying:   { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost:    { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
  dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy:    { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

/** Exact offensive multiplier of a single attacking type against a defender's 1 or 2 types. */
export function getTypeMultiplier(atkType: PokemonType, defTypes: readonly PokemonType[]): number {
  const row = TYPE_CHART[atkType];
  let mult = 1;
  for (const dt of defTypes) {
    const m = row[dt];
    if (m !== undefined) mult *= m;
  }
  return mult;
}

export type MatchupTone = "ultra" | "super" | "neutral" | "resist" | "immune";

export interface PokemonMatchup {
  /** Raw best STAB multiplier: 4, 2, 1, 0.5, 0.25, or 0 */
  raw: number;
  /** Balanced arcade combat score multiplier */
  factor: number;
  tone: MatchupTone;
  /** Short badge text e.g. "⚡ 4×", "🔥 2×", "🛡️ ½×", "🚫 0×", or "" for neutral */
  short: string;
  /** Verbose matchup banner text */
  label: string;
  /** Best attacking STAB type used */
  bestType: PokemonType | null;
}

const NEUTRAL_MATCHUP: PokemonMatchup = {
  raw: 1,
  factor: 1,
  tone: "neutral",
  short: "",
  label: "1× NEUTRAL",
  bestType: null,
};

/**
 * Evaluates attacker Pokemon's best STAB type effectiveness against defender Pokemon.
 * Returns neutral if either character is not a Pokemon.
 */
export function getPokemonMatchup(attacker: Character, defender: Character): PokemonMatchup {
  const atkTypes = attacker.pokemonTypes;
  const defTypes = defender.pokemonTypes;
  if (!atkTypes?.length || !defTypes?.length) return NEUTRAL_MATCHUP;

  let bestRaw = -1;
  let bestType: PokemonType = atkTypes[0];
  for (const at of atkTypes) {
    const m = getTypeMultiplier(at, defTypes);
    if (m > bestRaw) {
      bestRaw = m;
      bestType = at;
    }
  }

  if (bestRaw >= 4) {
    return {
      raw: 4,
      factor: 1.5,
      tone: "ultra",
      short: "⚡ 4×",
      label: "⚡ 4× ULTRA EFFECTIVE (+50%)",
      bestType,
    };
  }
  if (bestRaw >= 2) {
    return {
      raw: 2,
      factor: 1.28,
      tone: "super",
      short: "🔥 2×",
      label: "🔥 2× SUPER EFFECTIVE (+28%)",
      bestType,
    };
  }
  if (bestRaw === 0) {
    return {
      raw: 0,
      factor: 0.5,
      tone: "immune",
      short: "🚫 0×",
      label: "🚫 0× IMMUNE (-50%)",
      bestType,
    };
  }
  if (bestRaw <= 0.25) {
    return {
      raw: 0.25,
      factor: 0.65,
      tone: "resist",
      short: "🛡️ ¼×",
      label: "🛡️ ¼× DOUBLE RESIST (-35%)",
      bestType,
    };
  }
  if (bestRaw < 1) {
    return {
      raw: 0.5,
      factor: 0.78,
      tone: "resist",
      short: "🛡️ ½×",
      label: "🛡️ ½× NOT VERY EFFECTIVE (-22%)",
      bestType,
    };
  }
  return {
    raw: 1,
    factor: 1,
    tone: "neutral",
    short: "",
    label: "1× NEUTRAL",
    bestType,
  };
}

export interface DefenseProfile {
  weak4x: PokemonType[];
  weak2x: PokemonType[];
  resist: PokemonType[];
  immune: PokemonType[];
}

export function getDefenseProfile(defTypes: readonly PokemonType[]): DefenseProfile {
  const weak4x: PokemonType[] = [];
  const weak2x: PokemonType[] = [];
  const resist: PokemonType[] = [];
  const immune: PokemonType[] = [];
  for (const atk of ALL_POKE_TYPES) {
    const m = getTypeMultiplier(atk, defTypes);
    if (m >= 4) weak4x.push(atk);
    else if (m >= 2) weak2x.push(atk);
    else if (m === 0) immune.push(atk);
    else if (m < 1) resist.push(atk);
  }
  return { weak4x, weak2x, resist, immune };
}

export function typePillHTML(t: PokemonType, compact = false): string {
  const m = POKE_TYPE_META[t];
  return `<span class="poke-type-pill pt-${t}${compact ? " compact" : ""}">${compact ? m.short : `${m.icon} ${m.label}`}</span>`;
}

export function typeBadgesHTML(types?: readonly PokemonType[], compact = false): string {
  if (!types?.length) return "";
  return types.map((t) => typePillHTML(t, compact)).join("");
}

export function createTypeBadgeNodes(types?: readonly PokemonType[], compact = false): HTMLSpanElement[] {
  if (!types?.length) return [];
  return types.map((t) => {
    const m = POKE_TYPE_META[t];
    const span = document.createElement("span");
    span.className = `poke-type-pill pt-${t}${compact ? " compact" : ""}`;
    span.textContent = compact ? m.short : `${m.icon} ${m.label}`;
    return span;
  });
}

export function effPillHTML(m: PokemonMatchup, verbose = false): string {
  if (m.tone === "neutral" && !verbose) return "";
  return `<span class="poke-eff-pill eff-${m.tone}">${verbose ? m.label : m.short}</span>`;
}
