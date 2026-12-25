export type StatKey =
  | "STRENGTH"
  | "SPEED"
  | "MAGIC"
  | "COMBAT"
  | "TECH"
  | "INTELLIGENCE"
  | "POWER";

export type Universe = "MARVEL" | "DC" | "ANIME";
export type UniverseFilter = "ALL" | Universe;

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
  alignment: Alignment;
  accent: string;
  threatLevel: number;
  overall: number;
  stats: Record<StatKey, number>;
}

type RawChar = [
  id: string,
  name: string,
  universe: Universe,
  alignment: Alignment,
  accent: string,
  threatLevel: number,
  overall: number,
  str: number,
  spd: number,
  mag: number,
  cmb: number,
  tec: number,
  intel: number,
  pwr: number,
];

const RAW_ROSTER: RawChar[] = [
  // =========================================================================
  // MARVEL (50 Main Characters)
  // =========================================================================
  ["namor", "NAMOR", "MARVEL", "ANTI-HERO", "#22d3ee", 76, 82, 17, 14, 6, 16, 10, 12, 15],
  ["speed", "SPEED", "MARVEL", "HERO", "#38bdf8", 68, 68, 8, 19, 7, 10, 7, 10, 12],
  ["sentry", "SENTRY", "MARVEL", "HERO", "#facc15", 92, 97, 20, 18, 9, 15, 6, 11, 20],
  ["janefoster", "JANE FOSTER", "MARVEL", "HERO", "#60a5fa", 78, 83, 16, 14, 11, 13, 10, 17, 16],
  ["wong", "WONG", "MARVEL", "HERO", "#a855f7", 74, 79, 8, 9, 18, 14, 6, 15, 15],
  ["shangchi", "SHANG-CHI", "MARVEL", "HERO", "#f97316", 75, 81, 12, 14, 11, 19, 7, 11, 15],
  ["starlord", "STAR-LORD", "MARVEL", "HERO", "#ec4899", 66, 67, 9, 10, 4, 12, 15, 11, 10],
  ["americachavez", "AMERICA CHAVEZ", "MARVEL", "HERO", "#f43f5e", 73, 77, 14, 12, 14, 11, 5, 10, 16],
  ["magneto", "MAGNETO", "MARVEL", "ANTI-HERO", "#e11d48", 85, 90, 10, 11, 9, 12, 14, 17, 19],
  ["hawkeye", "HAWKEYE", "MARVEL", "HERO", "#a855f7", 64, 62, 8, 10, 2, 16, 13, 12, 7],
  ["loki", "LOKI", "MARVEL", "ANTI-HERO", "#22c55e", 84, 89, 13, 12, 18, 14, 9, 18, 18],
  ["captainmarvel", "CAPTAIN MARVEL", "MARVEL", "HERO", "#f59e0b", 89, 95, 19, 19, 7, 15, 10, 13, 20],
  ["deadpool", "DEADPOOL", "MARVEL", "ANTI-HERO", "#ef4444", 71, 75, 11, 12, 3, 18, 10, 11, 13],
  ["doctorstrange", "DOCTOR STRANGE", "MARVEL", "HERO", "#f97316", 87, 93, 7, 10, 20, 12, 7, 19, 19],
  ["thanos", "THANOS", "MARVEL", "VILLAIN", "#a855f7", 93, 98, 20, 13, 13, 19, 15, 18, 20],
  ["ironman", "IRON MAN", "MARVEL", "HERO", "#ef4444", 84, 88, 15, 15, 3, 13, 20, 20, 16],
  ["spiderman", "SPIDER-MAN", "MARVEL", "HERO", "#dc2626", 76, 81, 15, 16, 3, 15, 16, 17, 13],
  ["scarletwitch", "SCARLET WITCH", "MARVEL", "ANTI-HERO", "#e11d48", 92, 97, 7, 11, 20, 10, 4, 13, 20],
  ["thor", "THOR", "MARVEL", "HERO", "#38bdf8", 90, 95, 19, 16, 13, 18, 8, 12, 19],
  ["captainamerica", "CAPTAIN AMERICA", "MARVEL", "HERO", "#3b82f6", 72, 76, 13, 13, 3, 19, 10, 14, 11],
  ["blackpanther", "BLACK PANTHER", "MARVEL", "HERO", "#a855f7", 77, 82, 13, 15, 8, 18, 18, 17, 13],
  ["hulk", "HULK", "MARVEL", "HERO", "#22c55e", 87, 92, 20, 13, 3, 15, 12, 16, 18],
  ["wolverine", "WOLVERINE", "MARVEL", "ANTI-HERO", "#facc15", 74, 80, 13, 13, 2, 19, 6, 11, 14],
  ["blackwidow", "BLACK WIDOW", "MARVEL", "HERO", "#ef4444", 65, 64, 9, 11, 2, 17, 13, 14, 7],
  ["doctordoom", "DOCTOR DOOM", "MARVEL", "VILLAIN", "#22c55e", 91, 96, 14, 12, 19, 15, 20, 20, 19],
  ["vision", "VISION", "MARVEL", "HERO", "#eab308", 83, 87, 16, 15, 8, 13, 18, 18, 17],
  ["antman", "ANT-MAN", "MARVEL", "HERO", "#ef4444", 70, 73, 14, 11, 3, 11, 17, 13, 12],
  ["ultron", "ULTRON", "MARVEL", "VILLAIN", "#f43f5e", 85, 89, 16, 14, 4, 14, 20, 19, 17],
  ["hela", "HELA", "MARVEL", "VILLAIN", "#10b981", 89, 94, 18, 15, 17, 19, 6, 14, 19],
  ["daredevil", "DAREDEVIL", "MARVEL", "HERO", "#dc2626", 66, 68, 10, 13, 2, 18, 8, 14, 8],
  ["moonknight", "MOON KNIGHT", "MARVEL", "ANTI-HERO", "#e2e8f0", 73, 77, 13, 12, 13, 16, 9, 11, 14],
  ["greengoblin", "GREEN GOBLIN", "MARVEL", "VILLAIN", "#4ade80", 75, 79, 15, 13, 2, 14, 17, 17, 13],
  ["rocket", "ROCKET", "MARVEL", "HERO", "#fb923c", 67, 70, 7, 11, 2, 13, 19, 17, 10],
  ["gamora", "GAMORA", "MARVEL", "HERO", "#22c55e", 72, 76, 13, 13, 3, 18, 11, 13, 11],
  ["wintersoldier", "BUCKY BARNES", "MARVEL", "ANTI-HERO", "#94a3b8", 70, 74, 13, 12, 2, 17, 12, 12, 10],
  ["venom", "VENOM", "MARVEL", "ANTI-HERO", "#cbd5e1", 78, 83, 17, 14, 4, 15, 5, 10, 16],
  ["groot", "GROOT", "MARVEL", "HERO", "#84cc16", 73, 77, 17, 9, 7, 13, 5, 8, 15],
  ["drax", "DRAX", "MARVEL", "HERO", "#ef4444", 71, 74, 16, 10, 2, 16, 6, 7, 12],
  ["nebula", "NEBULA", "MARVEL", "ANTI-HERO", "#38bdf8", 72, 75, 13, 12, 2, 17, 16, 13, 11],
  ["falcon", "SAM WILSON", "MARVEL", "HERO", "#3b82f6", 69, 72, 10, 14, 2, 16, 16, 13, 10],
  ["warmachine", "WAR MACHINE", "MARVEL", "HERO", "#94a3b8", 76, 80, 15, 14, 2, 14, 18, 14, 15],
  ["nickfury", "NICK FURY", "MARVEL", "HERO", "#64748b", 65, 65, 8, 9, 2, 15, 16, 18, 8],
  ["msmarvel", "MS. MARVEL", "MARVEL", "HERO", "#ec4899", 71, 74, 12, 12, 11, 11, 8, 12, 15],
  ["katebishop", "KATE BISHOP", "MARVEL", "HERO", "#a855f7", 63, 61, 8, 10, 2, 15, 12, 13, 7],
  ["shehulk", "SHE-HULK", "MARVEL", "HERO", "#22c55e", 81, 85, 18, 13, 3, 15, 8, 15, 16],
  ["professorx", "PROFESSOR X", "MARVEL", "HERO", "#facc15", 83, 88, 5, 6, 14, 6, 14, 20, 19],
  ["storm", "STORM", "MARVEL", "HERO", "#e0f2fe", 82, 87, 10, 14, 15, 14, 7, 14, 19],
  ["cyclops", "CYCLOPS", "MARVEL", "HERO", "#ef4444", 73, 77, 10, 11, 3, 16, 11, 15, 16],
  ["jeangrey", "JEAN GREY", "MARVEL", "HERO", "#f97316", 91, 96, 11, 13, 16, 11, 8, 15, 20],
  ["punisher", "PUNISHER", "MARVEL", "ANTI-HERO", "#94a3b8", 67, 69, 11, 10, 1, 18, 13, 13, 9],

  // =========================================================================
  // DC (50 Main Characters)
  // =========================================================================
  ["superman", "SUPERMAN", "DC", "HERO", "#3b82f6", 94, 98, 20, 20, 6, 16, 11, 16, 20],
  ["batman", "BATMAN", "DC", "HERO", "#64748b", 76, 82, 12, 12, 4, 20, 20, 20, 11],
  ["wonderwoman", "WONDER WOMAN", "DC", "HERO", "#facc15", 89, 94, 19, 17, 13, 20, 9, 15, 18],
  ["flash", "THE FLASH", "DC", "HERO", "#ef4444", 88, 93, 11, 20, 7, 13, 14, 17, 19],
  ["aquaman", "AQUAMAN", "DC", "HERO", "#22d3ee", 80, 85, 18, 15, 9, 17, 9, 12, 16],
  ["cyborg", "CYBORG", "DC", "HERO", "#38bdf8", 79, 83, 16, 13, 4, 13, 20, 18, 15],
  ["greenlantern", "GREEN LANTERN", "DC", "HERO", "#22c55e", 86, 91, 16, 17, 8, 14, 17, 14, 19],
  ["shazam", "SHAZAM", "DC", "HERO", "#ef4444", 87, 92, 19, 18, 17, 13, 6, 12, 19],
  ["supergirl", "SUPERGIRL", "DC", "HERO", "#3b82f6", 90, 95, 19, 19, 6, 15, 10, 15, 19],
  ["joker", "JOKER", "DC", "VILLAIN", "#a855f7", 68, 70, 8, 9, 2, 12, 14, 18, 9],
  ["harleyquinn", "HARLEY QUINN", "DC", "ANTI-HERO", "#ec4899", 66, 67, 9, 11, 2, 15, 10, 13, 8],
  ["lexluthor", "LEX LUTHOR", "DC", "VILLAIN", "#22c55e", 79, 83, 13, 11, 4, 11, 20, 20, 14],
  ["darkseid", "DARKSEID", "DC", "VILLAIN", "#ef4444", 95, 99, 20, 16, 14, 19, 17, 19, 20],
  ["blackadam", "BLACK ADAM", "DC", "ANTI-HERO", "#facc15", 90, 95, 20, 18, 17, 17, 7, 14, 19],
  ["deathstroke", "DEATHSTROKE", "DC", "VILLAIN", "#f97316", 75, 80, 14, 14, 2, 20, 15, 17, 12],
  ["nightwing", "NIGHTWING", "DC", "HERO", "#38bdf8", 71, 75, 11, 13, 2, 19, 15, 16, 10],
  ["redhood", "RED HOOD", "DC", "ANTI-HERO", "#dc2626", 71, 74, 12, 12, 4, 18, 14, 15, 10],
  ["batgirl", "BATGIRL", "DC", "HERO", "#a855f7", 68, 70, 9, 11, 2, 16, 17, 18, 9],
  ["greenarrow", "GREEN ARROW", "DC", "HERO", "#22c55e", 67, 68, 9, 11, 2, 17, 15, 14, 8],
  ["constantine", "CONSTANTINE", "DC", "ANTI-HERO", "#f59e0b", 78, 83, 7, 8, 20, 10, 9, 19, 16],
  ["zatanna", "ZATANNA", "DC", "HERO", "#c084fc", 84, 89, 7, 10, 20, 11, 6, 16, 18],
  ["martianmanhunter", "MARTIAN MANHUNTER", "DC", "HERO", "#10b981", 90, 95, 19, 18, 12, 16, 13, 18, 19],
  ["hawkman", "HAWKMAN", "DC", "HERO", "#eab308", 77, 81, 16, 14, 8, 18, 11, 13, 14],
  ["doctorfate", "DOCTOR FATE", "DC", "HERO", "#facc15", 91, 96, 12, 14, 20, 13, 9, 19, 20],
  ["peacemaker", "PEACEMAKER", "DC", "ANTI-HERO", "#ef4444", 66, 67, 11, 10, 1, 16, 13, 9, 9],
  ["bluebeetle", "BLUE BEETLE", "DC", "HERO", "#3b82f6", 79, 83, 15, 15, 6, 13, 19, 14, 17],
  ["robin", "ROBIN", "DC", "HERO", "#ef4444", 67, 68, 9, 12, 2, 17, 14, 15, 8],
  ["catwoman", "CATWOMAN", "DC", "ANTI-HERO", "#94a3b8", 64, 63, 8, 12, 1, 16, 11, 14, 7],
  ["bane", "BANE", "DC", "VILLAIN", "#78716c", 74, 78, 17, 11, 1, 18, 10, 16, 12],
  ["poisonivy", "POISON IVY", "DC", "VILLAIN", "#22c55e", 76, 80, 10, 10, 13, 11, 11, 17, 17],
  ["scarecrow", "SCARECROW", "DC", "VILLAIN", "#a16207", 64, 63, 7, 8, 3, 10, 15, 17, 9],
  ["reverseflash", "REVERSE-FLASH", "DC", "VILLAIN", "#facc15", 89, 94, 11, 20, 6, 14, 17, 19, 19],
  ["generalzod", "GENERAL ZOD", "DC", "VILLAIN", "#94a3b8", 91, 95, 20, 19, 5, 19, 13, 15, 19],
  ["doomsday", "DOOMSDAY", "DC", "VILLAIN", "#ef4444", 93, 97, 20, 16, 4, 18, 4, 7, 20],
  ["brainiac", "BRAINIAC", "DC", "VILLAIN", "#22c55e", 90, 94, 16, 14, 7, 13, 20, 20, 19],
  ["sinestro", "SINESTRO", "DC", "VILLAIN", "#facc15", 86, 90, 16, 17, 8, 15, 16, 17, 19],
  ["lobo", "LOBO", "DC", "ANTI-HERO", "#cbd5e1", 86, 91, 19, 15, 5, 18, 12, 13, 18],
  ["raven", "RAVEN", "DC", "HERO", "#a855f7", 87, 92, 9, 13, 20, 12, 6, 15, 19],
  ["starfire", "STARFIRE", "DC", "HERO", "#f97316", 81, 85, 17, 16, 7, 15, 9, 12, 17],
  ["beastboy", "BEAST BOY", "DC", "HERO", "#22c55e", 72, 75, 14, 13, 7, 13, 6, 10, 14],
  ["blackcanary", "BLACK CANARY", "DC", "HERO", "#38bdf8", 70, 73, 10, 12, 3, 19, 9, 13, 13],
  ["mera", "MERA", "DC", "HERO", "#06b6d4", 78, 82, 15, 14, 12, 16, 9, 14, 16],
  ["deadshot", "DEADSHOT", "DC", "VILLAIN", "#ef4444", 66, 67, 9, 10, 1, 17, 14, 13, 8],
  ["bloodsport", "BLOODSPORT", "DC", "ANTI-HERO", "#64748b", 69, 71, 11, 11, 1, 17, 16, 13, 10],
  ["kingshark", "KING SHARK", "DC", "ANTI-HERO", "#38bdf8", 74, 77, 18, 11, 5, 14, 3, 6, 14],
  ["riddler", "THE RIDDLER", "DC", "VILLAIN", "#22c55e", 63, 61, 6, 8, 1, 8, 16, 20, 7],
  ["penguin", "THE PENGUIN", "DC", "VILLAIN", "#64748b", 62, 59, 7, 7, 1, 10, 14, 16, 7],
  ["twoface", "TWO-FACE", "DC", "VILLAIN", "#f97316", 63, 61, 8, 8, 1, 12, 11, 15, 7],
  ["mrfreeze", "MR. FREEZE", "DC", "VILLAIN", "#38bdf8", 73, 76, 14, 9, 3, 11, 19, 18, 14],
  ["swampthing", "SWAMP THING", "DC", "HERO", "#16a34a", 88, 92, 19, 11, 19, 14, 7, 16, 19],

  // =========================================================================
  // ANIME (50 Main Characters)
  // =========================================================================
  ["goku", "GOKU", "ANIME", "HERO", "#f97316", 95, 99, 20, 20, 10, 20, 6, 11, 20],
  ["vegeta", "VEGETA", "ANIME", "ANTI-HERO", "#3b82f6", 94, 98, 20, 20, 9, 19, 8, 14, 20],
  ["gohan", "GOHAN", "ANIME", "HERO", "#a855f7", 93, 97, 20, 19, 9, 18, 8, 16, 20],
  ["frieza", "FRIEZA", "ANIME", "VILLAIN", "#c084fc", 94, 98, 20, 20, 10, 17, 15, 16, 20],
  ["piccolo", "PICCOLO", "ANIME", "HERO", "#22c55e", 88, 92, 19, 18, 14, 18, 7, 16, 19],
  ["naruto", "NARUTO", "ANIME", "HERO", "#f97316", 89, 94, 18, 19, 18, 18, 7, 13, 19],
  ["sasuke", "SASUKE", "ANIME", "ANTI-HERO", "#6366f1", 89, 94, 17, 19, 19, 19, 7, 17, 19],
  ["kakashi", "KAKASHI", "ANIME", "HERO", "#94a3b8", 80, 84, 13, 16, 17, 18, 8, 18, 15],
  ["itachi", "ITACHI", "ANIME", "ANTI-HERO", "#ef4444", 86, 91, 13, 17, 19, 18, 7, 19, 18],
  ["madara", "MADARA", "ANIME", "VILLAIN", "#dc2626", 92, 96, 18, 19, 20, 19, 8, 18, 20],
  ["luffy", "LUFFY", "ANIME", "HERO", "#ef4444", 88, 93, 19, 19, 14, 19, 5, 10, 19],
  ["zoro", "ZORO", "ANIME", "HERO", "#22c55e", 84, 89, 18, 17, 9, 20, 5, 9, 17],
  ["sanji", "SANJI", "ANIME", "HERO", "#facc15", 81, 86, 17, 18, 8, 18, 9, 14, 16],
  ["shanks", "SHANKS", "ANIME", "HERO", "#dc2626", 90, 95, 18, 19, 15, 20, 6, 16, 19],
  ["kaido", "KAIDO", "ANIME", "VILLAIN", "#a855f7", 91, 95, 20, 17, 14, 19, 7, 13, 19],
  ["ichigo", "ICHIGO", "ANIME", "HERO", "#f97316", 91, 96, 19, 20, 17, 19, 6, 13, 20],
  ["aizen", "AIZEN", "ANIME", "VILLAIN", "#c084fc", 92, 97, 17, 19, 20, 18, 15, 20, 20],
  ["kenpachi", "KENPACHI", "ANIME", "ANTI-HERO", "#facc15", 88, 92, 20, 17, 11, 20, 4, 9, 19],
  ["gojo", "GOJO SATORU", "ANIME", "HERO", "#38bdf8", 92, 97, 16, 19, 20, 19, 7, 18, 20],
  ["sukuna", "SUKUNA", "ANIME", "VILLAIN", "#ef4444", 92, 97, 18, 19, 20, 20, 6, 18, 20],
  ["yuji", "YUJI ITADORI", "ANIME", "HERO", "#f43f5e", 77, 82, 16, 16, 12, 18, 5, 11, 15],
  ["megumi", "MEGUMI", "ANIME", "HERO", "#3b82f6", 75, 79, 12, 14, 16, 15, 6, 16, 15],
  ["yuta", "YUTA OKKOTSU", "ANIME", "HERO", "#e2e8f0", 85, 90, 15, 17, 19, 17, 6, 15, 18],
  ["tanjiro", "TANJIRO", "ANIME", "HERO", "#10b981", 73, 77, 13, 15, 10, 18, 5, 13, 13],
  ["nezuko", "NEZUKO", "ANIME", "HERO", "#ec4899", 72, 76, 15, 15, 12, 14, 3, 9, 14],
  ["rengoku", "RENGOKU", "ANIME", "HERO", "#f97316", 76, 80, 14, 16, 10, 19, 5, 13, 14],
  ["muzan", "MUZAN", "ANIME", "VILLAIN", "#e11d48", 82, 87, 17, 18, 14, 16, 9, 16, 17],
  ["eren", "EREN YEAGER", "ANIME", "ANTI-HERO", "#10b981", 84, 88, 18, 13, 16, 15, 8, 16, 18],
  ["levi", "LEVI ACKERMAN", "ANIME", "HERO", "#64748b", 73, 77, 13, 17, 2, 20, 11, 15, 11],
  ["mikasa", "MIKASA", "ANIME", "HERO", "#dc2626", 71, 74, 13, 16, 2, 19, 10, 13, 10],
  ["deku", "DEKU", "ANIME", "HERO", "#22c55e", 84, 88, 18, 18, 6, 17, 10, 16, 18],
  ["bakugo", "BAKUGO", "ANIME", "HERO", "#f97316", 79, 83, 15, 17, 5, 17, 10, 15, 16],
  ["allmight", "ALL MIGHT", "ANIME", "HERO", "#facc15", 87, 91, 20, 18, 4, 18, 7, 13, 19],
  ["shigaraki", "SHIGARAKI", "ANIME", "VILLAIN", "#a855f7", 87, 91, 18, 17, 11, 15, 11, 14, 19],
  ["saitama", "SAITAMA", "ANIME", "HERO", "#facc15", 96, 100, 20, 20, 5, 18, 4, 9, 20],
  ["garou", "GAROU", "ANIME", "ANTI-HERO", "#ef4444", 93, 97, 20, 20, 12, 20, 7, 15, 20],
  ["gon", "GON FREECSS", "ANIME", "HERO", "#22c55e", 76, 80, 16, 15, 13, 16, 5, 11, 15],
  ["killua", "KILLUA", "ANIME", "HERO", "#38bdf8", 78, 82, 14, 19, 13, 18, 8, 16, 15],
  ["hisoka", "HISOKA", "ANIME", "VILLAIN", "#ec4899", 77, 81, 14, 16, 14, 18, 6, 17, 15],
  ["denji", "DENJI", "ANIME", "ANTI-HERO", "#f97316", 77, 82, 16, 15, 11, 17, 6, 8, 16],
  ["makima", "MAKIMA", "ANIME", "VILLAIN", "#dc2626", 86, 91, 13, 15, 19, 15, 8, 19, 19],
  ["jinwoo", "SUNG JINWOO", "ANIME", "HERO", "#6366f1", 93, 97, 19, 20, 20, 19, 8, 17, 20],
  ["edward", "EDWARD ELRIC", "ANIME", "HERO", "#ef4444", 74, 78, 11, 13, 16, 16, 14, 18, 13],
  ["light", "LIGHT YAGAMI", "ANIME", "VILLAIN", "#f59e0b", 71, 74, 6, 7, 16, 7, 13, 20, 14],
  ["lelouch", "LELOUCH", "ANIME", "ANTI-HERO", "#a855f7", 75, 79, 6, 7, 16, 8, 17, 20, 14],
  ["kaneki", "KEN KANEKI", "ANIME", "ANTI-HERO", "#e2e8f0", 78, 82, 16, 16, 9, 17, 6, 14, 16],
  ["guts", "GUTS", "ANIME", "ANTI-HERO", "#94a3b8", 80, 85, 18, 15, 6, 20, 10, 13, 16],
  ["jotaro", "JOTARO KUJO", "ANIME", "HERO", "#818cf8", 84, 89, 18, 19, 17, 18, 7, 16, 18],
  ["asta", "ASTA", "ANIME", "HERO", "#94a3b8", 83, 88, 18, 18, 16, 18, 5, 10, 18],
  ["frieren", "FRIEREN", "ANIME", "HERO", "#e0f2fe", 86, 91, 8, 12, 20, 13, 7, 19, 19],
];

export const ROSTER: Character[] = RAW_ROSTER.map(
  ([id, name, universe, alignment, accent, threatLevel, overall, STRENGTH, SPEED, MAGIC, COMBAT, TECH, INTELLIGENCE, POWER]) => ({
    id,
    name,
    universe,
    portrait: `/portraits/${id}.webp`,
    alignment,
    accent,
    threatLevel,
    overall,
    stats: { STRENGTH, SPEED, MAGIC, COMBAT, TECH, INTELLIGENCE, POWER },
  })
);

export function getPool(filter: UniverseFilter): Character[] {
  if (filter === "ALL") return ROSTER;
  return ROSTER.filter((c) => c.universe === filter);
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
