export type StatKey =
  | "STRENGTH"
  | "SPEED"
  | "MAGIC"
  | "COMBAT"
  | "TECH"
  | "INTELLIGENCE"
  | "POWER";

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
  portrait: string;
  alignment: Alignment;
  accent: string;
  /** Threat / target score when this character is rolled as the target in 7-Stat Roll */
  threatLevel: number;
  /** Overall combat rating (1-100) for Kill Me / Protect Me showdown */
  overall: number;
  stats: Record<StatKey, number>;
}

export const ROSTER: Character[] = [
  {
    id: "namor",
    name: "NAMOR",
    portrait: "/portraits/namor.webp",
    alignment: "ANTI-HERO",
    accent: "#22d3ee",
    threatLevel: 76,
    overall: 82,
    stats: { STRENGTH: 17, SPEED: 14, MAGIC: 6, COMBAT: 16, TECH: 10, INTELLIGENCE: 12, POWER: 15 },
  },
  {
    id: "speed",
    name: "SPEED",
    portrait: "/portraits/speed.webp",
    alignment: "HERO",
    accent: "#38bdf8",
    threatLevel: 68,
    overall: 68,
    stats: { STRENGTH: 8, SPEED: 19, MAGIC: 7, COMBAT: 10, TECH: 7, INTELLIGENCE: 10, POWER: 12 },
  },
  {
    id: "sentry",
    name: "SENTRY",
    portrait: "/portraits/sentry.webp",
    alignment: "HERO",
    accent: "#facc15",
    threatLevel: 92,
    overall: 97,
    stats: { STRENGTH: 20, SPEED: 18, MAGIC: 9, COMBAT: 15, TECH: 6, INTELLIGENCE: 11, POWER: 20 },
  },
  {
    id: "janefoster",
    name: "JANE FOSTER",
    portrait: "/portraits/janefoster.webp",
    alignment: "HERO",
    accent: "#60a5fa",
    threatLevel: 78,
    overall: 83,
    stats: { STRENGTH: 16, SPEED: 14, MAGIC: 11, COMBAT: 13, TECH: 10, INTELLIGENCE: 17, POWER: 16 },
  },
  {
    id: "wong",
    name: "WONG",
    portrait: "/portraits/wong.webp",
    alignment: "HERO",
    accent: "#a855f7",
    threatLevel: 74,
    overall: 79,
    stats: { STRENGTH: 8, SPEED: 9, MAGIC: 18, COMBAT: 14, TECH: 6, INTELLIGENCE: 15, POWER: 15 },
  },
  {
    id: "shangchi",
    name: "SHANG-CHI",
    portrait: "/portraits/shangchi.webp",
    alignment: "HERO",
    accent: "#f97316",
    threatLevel: 75,
    overall: 81,
    stats: { STRENGTH: 12, SPEED: 14, MAGIC: 11, COMBAT: 19, TECH: 7, INTELLIGENCE: 11, POWER: 15 },
  },
  {
    id: "starlord",
    name: "STAR-LORD",
    portrait: "/portraits/starlord.webp",
    alignment: "HERO",
    accent: "#ec4899",
    threatLevel: 66,
    overall: 67,
    stats: { STRENGTH: 9, SPEED: 10, MAGIC: 4, COMBAT: 12, TECH: 15, INTELLIGENCE: 11, POWER: 10 },
  },
  {
    id: "americachavez",
    name: "AMERICA CHAVEZ",
    portrait: "/portraits/americachavez.webp",
    alignment: "HERO",
    accent: "#f43f5e",
    threatLevel: 73,
    overall: 77,
    stats: { STRENGTH: 14, SPEED: 12, MAGIC: 14, COMBAT: 11, TECH: 5, INTELLIGENCE: 10, POWER: 16 },
  },
  {
    id: "magneto",
    name: "MAGNETO",
    portrait: "/portraits/magneto.webp",
    alignment: "ANTI-HERO",
    accent: "#e11d48",
    threatLevel: 85,
    overall: 90,
    stats: { STRENGTH: 10, SPEED: 11, MAGIC: 9, COMBAT: 12, TECH: 14, INTELLIGENCE: 17, POWER: 19 },
  },
  {
    id: "hawkeye",
    name: "HAWKEYE",
    portrait: "/portraits/hawkeye.webp",
    alignment: "HERO",
    accent: "#a855f7",
    threatLevel: 64,
    overall: 62,
    stats: { STRENGTH: 8, SPEED: 10, MAGIC: 2, COMBAT: 16, TECH: 13, INTELLIGENCE: 12, POWER: 7 },
  },
  {
    id: "loki",
    name: "LOKI",
    portrait: "/portraits/loki.webp",
    alignment: "ANTI-HERO",
    accent: "#22c55e",
    threatLevel: 84,
    overall: 89,
    stats: { STRENGTH: 13, SPEED: 12, MAGIC: 18, COMBAT: 14, TECH: 9, INTELLIGENCE: 18, POWER: 18 },
  },
  {
    id: "captainmarvel",
    name: "CAPTAIN MARVEL",
    portrait: "/portraits/captainmarvel.webp",
    alignment: "HERO",
    accent: "#f59e0b",
    threatLevel: 89,
    overall: 95,
    stats: { STRENGTH: 19, SPEED: 19, MAGIC: 7, COMBAT: 15, TECH: 10, INTELLIGENCE: 13, POWER: 20 },
  },
  {
    id: "deadpool",
    name: "DEADPOOL",
    portrait: "/portraits/deadpool.webp",
    alignment: "ANTI-HERO",
    accent: "#ef4444",
    threatLevel: 71,
    overall: 75,
    stats: { STRENGTH: 11, SPEED: 12, MAGIC: 3, COMBAT: 18, TECH: 10, INTELLIGENCE: 11, POWER: 13 },
  },
  {
    id: "doctorstrange",
    name: "DOCTOR STRANGE",
    portrait: "/portraits/doctorstrange.webp",
    alignment: "HERO",
    accent: "#f97316",
    threatLevel: 87,
    overall: 93,
    stats: { STRENGTH: 7, SPEED: 10, MAGIC: 20, COMBAT: 12, TECH: 7, INTELLIGENCE: 19, POWER: 19 },
  },
  {
    id: "thanos",
    name: "THANOS",
    portrait: "/portraits/thanos.webp",
    alignment: "VILLAIN",
    accent: "#a855f7",
    threatLevel: 93,
    overall: 98,
    stats: { STRENGTH: 20, SPEED: 13, MAGIC: 13, COMBAT: 19, TECH: 15, INTELLIGENCE: 18, POWER: 20 },
  },
  {
    id: "ironman",
    name: "IRON MAN",
    portrait: "/portraits/ironman.webp",
    alignment: "HERO",
    accent: "#ef4444",
    threatLevel: 84,
    overall: 88,
    stats: { STRENGTH: 15, SPEED: 15, MAGIC: 3, COMBAT: 13, TECH: 20, INTELLIGENCE: 20, POWER: 16 },
  },
  {
    id: "spiderman",
    name: "SPIDER-MAN",
    portrait: "/portraits/spiderman.webp",
    alignment: "HERO",
    accent: "#dc2626",
    threatLevel: 76,
    overall: 81,
    stats: { STRENGTH: 15, SPEED: 16, MAGIC: 3, COMBAT: 15, TECH: 16, INTELLIGENCE: 17, POWER: 13 },
  },
  {
    id: "scarletwitch",
    name: "SCARLET WITCH",
    portrait: "/portraits/scarletwitch.webp",
    alignment: "ANTI-HERO",
    accent: "#e11d48",
    threatLevel: 92,
    overall: 97,
    stats: { STRENGTH: 7, SPEED: 11, MAGIC: 20, COMBAT: 10, TECH: 4, INTELLIGENCE: 13, POWER: 20 },
  },
  {
    id: "thor",
    name: "THOR",
    portrait: "/portraits/thor.webp",
    alignment: "HERO",
    accent: "#38bdf8",
    threatLevel: 90,
    overall: 95,
    stats: { STRENGTH: 19, SPEED: 16, MAGIC: 13, COMBAT: 18, TECH: 8, INTELLIGENCE: 12, POWER: 19 },
  },
  {
    id: "captainamerica",
    name: "CAPTAIN AMERICA",
    portrait: "/portraits/captainamerica.webp",
    alignment: "HERO",
    accent: "#3b82f6",
    threatLevel: 72,
    overall: 76,
    stats: { STRENGTH: 13, SPEED: 13, MAGIC: 3, COMBAT: 19, TECH: 10, INTELLIGENCE: 14, POWER: 11 },
  },
  {
    id: "blackpanther",
    name: "BLACK PANTHER",
    portrait: "/portraits/blackpanther.webp",
    alignment: "HERO",
    accent: "#a855f7",
    threatLevel: 77,
    overall: 82,
    stats: { STRENGTH: 13, SPEED: 15, MAGIC: 8, COMBAT: 18, TECH: 18, INTELLIGENCE: 17, POWER: 13 },
  },
  {
    id: "hulk",
    name: "HULK",
    portrait: "/portraits/hulk.webp",
    alignment: "HERO",
    accent: "#22c55e",
    threatLevel: 87,
    overall: 92,
    stats: { STRENGTH: 20, SPEED: 13, MAGIC: 3, COMBAT: 15, TECH: 12, INTELLIGENCE: 16, POWER: 18 },
  },
  {
    id: "wolverine",
    name: "WOLVERINE",
    portrait: "/portraits/wolverine.webp",
    alignment: "ANTI-HERO",
    accent: "#facc15",
    threatLevel: 74,
    overall: 80,
    stats: { STRENGTH: 13, SPEED: 13, MAGIC: 2, COMBAT: 19, TECH: 6, INTELLIGENCE: 11, POWER: 14 },
  },
  {
    id: "blackwidow",
    name: "BLACK WIDOW",
    portrait: "/portraits/blackwidow.webp",
    alignment: "HERO",
    accent: "#ef4444",
    threatLevel: 65,
    overall: 64,
    stats: { STRENGTH: 9, SPEED: 11, MAGIC: 2, COMBAT: 17, TECH: 13, INTELLIGENCE: 14, POWER: 7 },
  },
  {
    id: "doctordoom",
    name: "DOCTOR DOOM",
    portrait: "/portraits/doctordoom.webp",
    alignment: "VILLAIN",
    accent: "#22c55e",
    threatLevel: 91,
    overall: 96,
    stats: { STRENGTH: 14, SPEED: 12, MAGIC: 19, COMBAT: 15, TECH: 20, INTELLIGENCE: 20, POWER: 19 },
  },
  {
    id: "vision",
    name: "VISION",
    portrait: "/portraits/vision.webp",
    alignment: "HERO",
    accent: "#eab308",
    threatLevel: 83,
    overall: 87,
    stats: { STRENGTH: 16, SPEED: 15, MAGIC: 8, COMBAT: 13, TECH: 18, INTELLIGENCE: 18, POWER: 17 },
  },
  {
    id: "antman",
    name: "ANT-MAN",
    portrait: "/portraits/antman.webp",
    alignment: "HERO",
    accent: "#ef4444",
    threatLevel: 70,
    overall: 73,
    stats: { STRENGTH: 14, SPEED: 11, MAGIC: 3, COMBAT: 11, TECH: 17, INTELLIGENCE: 13, POWER: 12 },
  },
  {
    id: "ultron",
    name: "ULTRON",
    portrait: "/portraits/ultron.webp",
    alignment: "VILLAIN",
    accent: "#f43f5e",
    threatLevel: 85,
    overall: 89,
    stats: { STRENGTH: 16, SPEED: 14, MAGIC: 4, COMBAT: 14, TECH: 20, INTELLIGENCE: 19, POWER: 17 },
  },
  {
    id: "hela",
    name: "HELA",
    portrait: "/portraits/hela.webp",
    alignment: "VILLAIN",
    accent: "#10b981",
    threatLevel: 89,
    overall: 94,
    stats: { STRENGTH: 18, SPEED: 15, MAGIC: 17, COMBAT: 19, TECH: 6, INTELLIGENCE: 14, POWER: 19 },
  },
  {
    id: "daredevil",
    name: "DAREDEVIL",
    portrait: "/portraits/daredevil.webp",
    alignment: "HERO",
    accent: "#dc2626",
    threatLevel: 66,
    overall: 68,
    stats: { STRENGTH: 10, SPEED: 13, MAGIC: 2, COMBAT: 18, TECH: 8, INTELLIGENCE: 14, POWER: 8 },
  },
  {
    id: "moonknight",
    name: "MOON KNIGHT",
    portrait: "/portraits/moonknight.webp",
    alignment: "ANTI-HERO",
    accent: "#e2e8f0",
    threatLevel: 73,
    overall: 77,
    stats: { STRENGTH: 13, SPEED: 12, MAGIC: 13, COMBAT: 16, TECH: 9, INTELLIGENCE: 11, POWER: 14 },
  },
  {
    id: "greengoblin",
    name: "GREEN GOBLIN",
    portrait: "/portraits/greengoblin.webp",
    alignment: "VILLAIN",
    accent: "#4ade80",
    threatLevel: 75,
    overall: 79,
    stats: { STRENGTH: 15, SPEED: 13, MAGIC: 2, COMBAT: 14, TECH: 17, INTELLIGENCE: 17, POWER: 13 },
  },
  {
    id: "rocket",
    name: "ROCKET",
    portrait: "/portraits/rocket.webp",
    alignment: "HERO",
    accent: "#fb923c",
    threatLevel: 67,
    overall: 70,
    stats: { STRENGTH: 7, SPEED: 11, MAGIC: 2, COMBAT: 13, TECH: 19, INTELLIGENCE: 17, POWER: 10 },
  },
  {
    id: "gamora",
    name: "GAMORA",
    portrait: "/portraits/gamora.webp",
    alignment: "HERO",
    accent: "#22c55e",
    threatLevel: 72,
    overall: 76,
    stats: { STRENGTH: 13, SPEED: 13, MAGIC: 3, COMBAT: 18, TECH: 11, INTELLIGENCE: 13, POWER: 11 },
  },
  {
    id: "wintersoldier",
    name: "BUCKY BARNES",
    portrait: "/portraits/wintersoldier.webp",
    alignment: "ANTI-HERO",
    accent: "#94a3b8",
    threatLevel: 70,
    overall: 74,
    stats: { STRENGTH: 13, SPEED: 12, MAGIC: 2, COMBAT: 17, TECH: 12, INTELLIGENCE: 12, POWER: 10 },
  },
  {
    id: "venom",
    name: "VENOM",
    portrait: "/portraits/venom.webp",
    alignment: "ANTI-HERO",
    accent: "#cbd5e1",
    threatLevel: 78,
    overall: 83,
    stats: { STRENGTH: 17, SPEED: 14, MAGIC: 4, COMBAT: 15, TECH: 5, INTELLIGENCE: 10, POWER: 16 },
  },
];

export function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getCharacterById(id: string): Character {
  return ROSTER.find((c) => c.id === id) ?? ROSTER[0];
}
