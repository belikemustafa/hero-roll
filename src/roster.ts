import {
  ALL_UNIVERSES,
  STATS,
  type Alignment,
  type Character,
  type StatDef,
  type StatKey,
  type Universe,
} from "./types";
import { MOVIES_WWE_ROSTER } from "./data/moviesAndWwe";
import { POKEMON_ROSTER } from "./data/pokemon";

export { ALL_UNIVERSES, STATS, type Alignment, type Character, type StatDef, type StatKey, type Universe };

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
  // MARVEL (100 Main Characters)
  // =========================================================================
  ["namor", "NAMOR", "MARVEL", "ANTI-HERO", "#22d3ee", 113, 82, 17, 14, 6, 16, 10, 12, 15],
  ["speed", "SPEED", "MARVEL", "HERO", "#38bdf8", 105, 68, 8, 19, 7, 10, 7, 10, 12],
  ["sentry", "SENTRY", "MARVEL", "HERO", "#facc15", 120, 97, 20, 18, 9, 15, 6, 11, 20],
  ["janefoster", "JANE FOSTER", "MARVEL", "HERO", "#60a5fa", 113, 83, 16, 14, 11, 13, 10, 17, 16],
  ["wong", "WONG", "MARVEL", "HERO", "#a855f7", 111, 79, 8, 9, 18, 14, 6, 15, 15],
  ["shangchi", "SHANG-CHI", "MARVEL", "HERO", "#f97316", 112, 81, 12, 14, 11, 19, 7, 11, 15],
  ["starlord", "STAR-LORD", "MARVEL", "HERO", "#ec4899", 105, 67, 9, 10, 4, 12, 15, 11, 10],
  ["americachavez", "AMERICA CHAVEZ", "MARVEL", "HERO", "#f43f5e", 110, 77, 14, 12, 14, 11, 5, 10, 16],
  ["magneto", "MAGNETO", "MARVEL", "ANTI-HERO", "#e11d48", 117, 90, 10, 11, 9, 12, 14, 17, 19],
  ["hawkeye", "HAWKEYE", "MARVEL", "HERO", "#a855f7", 102, 62, 8, 10, 2, 16, 13, 12, 7],
  ["loki", "LOKI", "MARVEL", "ANTI-HERO", "#22c55e", 117, 89, 13, 12, 18, 14, 9, 18, 18],
  ["captainmarvel", "CAPTAIN MARVEL", "MARVEL", "HERO", "#f59e0b", 119, 95, 19, 19, 7, 15, 10, 13, 20],
  ["deadpool", "DEADPOOL", "MARVEL", "ANTI-HERO", "#ef4444", 110, 75, 11, 12, 3, 18, 10, 11, 13],
  ["doctorstrange", "DOCTOR STRANGE", "MARVEL", "HERO", "#f97316", 118, 93, 7, 10, 20, 12, 7, 19, 19],
  ["thanos", "THANOS", "MARVEL", "VILLAIN", "#a855f7", 123, 98, 20, 13, 13, 19, 15, 18, 20],
  ["ironman", "IRON MAN", "MARVEL", "HERO", "#ef4444", 115, 88, 15, 15, 3, 13, 20, 20, 16],
  ["spiderman", "SPIDER-MAN", "MARVEL", "HERO", "#dc2626", 112, 81, 15, 16, 3, 15, 16, 17, 13],
  ["scarletwitch", "SCARLET WITCH", "MARVEL", "ANTI-HERO", "#e11d48", 121, 97, 7, 11, 20, 10, 4, 13, 20],
  ["thor", "THOR", "MARVEL", "HERO", "#38bdf8", 119, 95, 19, 16, 13, 18, 8, 12, 19],
  ["captainamerica", "CAPTAIN AMERICA", "MARVEL", "HERO", "#3b82f6", 109, 76, 13, 13, 3, 19, 10, 14, 11],
  ["blackpanther", "BLACK PANTHER", "MARVEL", "HERO", "#a855f7", 112, 82, 13, 15, 8, 18, 18, 17, 13],
  ["hulk", "HULK", "MARVEL", "HERO", "#22c55e", 117, 92, 20, 13, 3, 15, 12, 16, 18],
  ["wolverine", "WOLVERINE", "MARVEL", "ANTI-HERO", "#facc15", 112, 80, 13, 13, 2, 19, 6, 11, 14],
  ["blackwidow", "BLACK WIDOW", "MARVEL", "HERO", "#ef4444", 103, 64, 9, 11, 2, 17, 13, 14, 7],
  ["doctordoom", "DOCTOR DOOM", "MARVEL", "VILLAIN", "#22c55e", 122, 96, 14, 12, 19, 15, 20, 20, 19],
  ["vision", "VISION", "MARVEL", "HERO", "#eab308", 115, 87, 16, 15, 8, 13, 18, 18, 17],
  ["antman", "ANT-MAN", "MARVEL", "HERO", "#ef4444", 108, 73, 14, 11, 3, 11, 17, 13, 12],
  ["ultron", "ULTRON", "MARVEL", "VILLAIN", "#f43f5e", 119, 89, 16, 14, 4, 14, 20, 19, 17],
  ["hela", "HELA", "MARVEL", "VILLAIN", "#10b981", 121, 94, 18, 15, 17, 19, 6, 14, 19],
  ["daredevil", "DAREDEVIL", "MARVEL", "HERO", "#dc2626", 105, 68, 10, 13, 2, 18, 8, 14, 8],
  ["moonknight", "MOON KNIGHT", "MARVEL", "ANTI-HERO", "#e2e8f0", 111, 77, 13, 12, 13, 16, 9, 11, 14],
  ["greengoblin", "GREEN GOBLIN", "MARVEL", "VILLAIN", "#4ade80", 114, 79, 15, 13, 2, 14, 17, 17, 13],
  ["rocket", "ROCKET", "MARVEL", "HERO", "#fb923c", 106, 70, 7, 11, 2, 13, 19, 17, 10],
  ["gamora", "GAMORA", "MARVEL", "HERO", "#22c55e", 109, 76, 13, 13, 3, 18, 11, 13, 11],
  ["wintersoldier", "BUCKY BARNES", "MARVEL", "ANTI-HERO", "#94a3b8", 109, 74, 13, 12, 2, 17, 12, 12, 10],
  ["venom", "VENOM", "MARVEL", "ANTI-HERO", "#cbd5e1", 114, 83, 17, 14, 4, 15, 5, 10, 16],
  ["groot", "GROOT", "MARVEL", "HERO", "#84cc16", 110, 77, 17, 9, 7, 13, 5, 8, 15],
  ["drax", "DRAX", "MARVEL", "HERO", "#ef4444", 108, 74, 16, 10, 2, 16, 6, 7, 12],
  ["nebula", "NEBULA", "MARVEL", "ANTI-HERO", "#38bdf8", 110, 75, 13, 12, 2, 17, 16, 13, 11],
  ["falcon", "SAM WILSON", "MARVEL", "HERO", "#3b82f6", 107, 72, 10, 14, 2, 16, 16, 13, 10],
  ["warmachine", "WAR MACHINE", "MARVEL", "HERO", "#94a3b8", 111, 80, 15, 14, 2, 14, 18, 14, 15],
  ["nickfury", "NICK FURY", "MARVEL", "HERO", "#64748b", 104, 65, 8, 9, 2, 15, 16, 18, 8],
  ["msmarvel", "MS. MARVEL", "MARVEL", "HERO", "#ec4899", 108, 74, 12, 12, 11, 11, 8, 12, 15],
  ["katebishop", "KATE BISHOP", "MARVEL", "HERO", "#a855f7", 102, 61, 8, 10, 2, 15, 12, 13, 7],
  ["shehulk", "SHE-HULK", "MARVEL", "HERO", "#22c55e", 114, 85, 18, 13, 3, 15, 8, 15, 16],
  ["professorx", "PROFESSOR X", "MARVEL", "HERO", "#facc15", 115, 88, 5, 6, 14, 6, 14, 20, 19],
  ["storm", "STORM", "MARVEL", "HERO", "#e0f2fe", 115, 87, 10, 14, 15, 14, 7, 14, 19],
  ["cyclops", "CYCLOPS", "MARVEL", "HERO", "#ef4444", 110, 77, 10, 11, 3, 16, 11, 15, 16],
  ["jeangrey", "JEAN GREY", "MARVEL", "HERO", "#f97316", 119, 96, 11, 13, 16, 11, 8, 15, 20],
  ["punisher", "PUNISHER", "MARVEL", "ANTI-HERO", "#94a3b8", 107, 69, 11, 10, 1, 18, 13, 13, 9],
  ["silversurfer", "SILVER SURFER", "MARVEL", "HERO", "#cbd5e1", 121, 96, 19, 20, 14, 15, 16, 17, 20],
  ["galactus", "GALACTUS", "MARVEL", "VILLAIN", "#a855f7", 126, 99, 20, 18, 19, 16, 20, 20, 20],
  ["ghostrider", "GHOST RIDER", "MARVEL", "ANTI-HERO", "#f97316", 119, 92, 18, 15, 19, 16, 8, 12, 19],
  ["blade", "BLADE", "MARVEL", "ANTI-HERO", "#dc2626", 111, 76, 13, 14, 7, 19, 13, 13, 11],
  ["misterfantastic", "MR. FANTASTIC", "MARVEL", "HERO", "#3b82f6", 114, 83, 12, 11, 5, 13, 20, 20, 14],
  ["invisiblewoman", "INVISIBLE WOMAN", "MARVEL", "HERO", "#38bdf8", 116, 88, 10, 12, 9, 14, 13, 16, 19],
  ["humantorch", "HUMAN TORCH", "MARVEL", "HERO", "#f97316", 114, 84, 12, 17, 5, 13, 9, 11, 18],
  ["thing", "THE THING", "MARVEL", "HERO", "#ea580c", 115, 85, 19, 10, 2, 17, 8, 12, 15],
  ["gambit", "GAMBIT", "MARVEL", "HERO", "#a855f7", 110, 77, 10, 14, 4, 17, 9, 13, 15],
  ["rogue", "ROGUE", "MARVEL", "HERO", "#22c55e", 117, 89, 18, 16, 8, 16, 6, 12, 19],
  ["nightcrawler", "NIGHTCRAWLER", "MARVEL", "HERO", "#3b82f6", 110, 76, 10, 17, 6, 17, 8, 13, 13],
  ["beast", "BEAST", "MARVEL", "HERO", "#2563eb", 111, 78, 14, 13, 3, 15, 18, 19, 10],
  ["colossus", "COLOSSUS", "MARVEL", "HERO", "#94a3b8", 114, 83, 19, 10, 2, 16, 6, 11, 15],
  ["iceman", "ICEMAN", "MARVEL", "HERO", "#38bdf8", 117, 89, 12, 15, 10, 13, 8, 13, 19],
  ["mystique", "MYSTIQUE", "MARVEL", "ANTI-HERO", "#3b82f6", 109, 73, 10, 13, 3, 18, 12, 16, 10],
  ["sabretooth", "SABRETOOTH", "MARVEL", "VILLAIN", "#eab308", 115, 79, 15, 14, 2, 18, 6, 10, 14],
  ["juggernaut", "JUGGERNAUT", "MARVEL", "VILLAIN", "#dc2626", 121, 91, 20, 12, 12, 16, 4, 9, 19],
  ["apocalypse", "APOCALYPSE", "MARVEL", "VILLAIN", "#6366f1", 124, 96, 19, 15, 16, 17, 19, 19, 20],
  ["cable", "CABLE", "MARVEL", "ANTI-HERO", "#64748b", 116, 86, 14, 13, 11, 18, 18, 16, 17],
  ["psylocke", "PSYLOCKE", "MARVEL", "HERO", "#c084fc", 112, 81, 11, 15, 13, 19, 8, 14, 15],
  ["emmafrost", "EMMA FROST", "MARVEL", "ANTI-HERO", "#e2e8f0", 115, 85, 14, 10, 13, 12, 11, 18, 18],
  ["x23", "X-23", "MARVEL", "HERO", "#facc15", 111, 78, 12, 15, 2, 19, 7, 12, 13],
  ["elektra", "ELEKTRA", "MARVEL", "ANTI-HERO", "#ef4444", 108, 70, 10, 13, 4, 19, 8, 14, 8],
  ["ironfist", "IRON FIST", "MARVEL", "HERO", "#22c55e", 112, 80, 13, 14, 12, 20, 6, 12, 15],
  ["kingpin", "KINGPIN", "MARVEL", "VILLAIN", "#e2e8f0", 111, 72, 15, 9, 1, 16, 12, 17, 9],
  ["bullseye", "BULLSEYE", "MARVEL", "VILLAIN", "#64748b", 109, 68, 9, 12, 1, 18, 10, 14, 8],
  ["carnage", "CARNAGE", "MARVEL", "VILLAIN", "#ef4444", 119, 88, 18, 16, 5, 17, 4, 10, 18],
  ["mysterio", "MYSTERIO", "MARVEL", "VILLAIN", "#22c55e", 111, 72, 7, 9, 9, 11, 19, 17, 12],
  ["doctoroctopus", "DOC OCK", "MARVEL", "VILLAIN", "#16a34a", 115, 80, 15, 12, 2, 14, 20, 19, 13],
  ["sandman", "SANDMAN", "MARVEL", "VILLAIN", "#eab308", 116, 82, 17, 12, 4, 14, 6, 9, 17],
  ["electro", "ELECTRO", "MARVEL", "VILLAIN", "#facc15", 116, 82, 11, 16, 4, 12, 11, 11, 18],
  ["vulture", "VULTURE", "MARVEL", "VILLAIN", "#4ade80", 110, 71, 12, 14, 1, 13, 17, 15, 10],
  ["kraven", "KRAVEN", "MARVEL", "VILLAIN", "#d97706", 112, 74, 14, 13, 3, 18, 10, 14, 10],
  ["rhino", "RHINO", "MARVEL", "VILLAIN", "#94a3b8", 114, 78, 18, 12, 1, 14, 8, 6, 14],
  ["lizard", "LIZARD", "MARVEL", "VILLAIN", "#22c55e", 114, 78, 16, 14, 2, 15, 14, 16, 13],
  ["spidergwen", "SPIDER-GWEN", "MARVEL", "HERO", "#ec4899", 112, 80, 14, 16, 3, 15, 13, 15, 13],
  ["blackcat", "BLACK CAT", "MARVEL", "ANTI-HERO", "#cbd5e1", 107, 68, 9, 13, 7, 16, 11, 14, 9],
  ["nova", "NOVA", "MARVEL", "HERO", "#f59e0b", 117, 89, 17, 18, 6, 15, 15, 14, 19],
  ["quicksilver", "QUICKSILVER", "MARVEL", "HERO", "#38bdf8", 113, 81, 11, 20, 4, 14, 7, 12, 14],
  ["taskmaster", "TASKMASTER", "MARVEL", "VILLAIN", "#f97316", 113, 76, 11, 14, 2, 20, 14, 16, 10],
  ["redskull", "RED SKULL", "MARVEL", "VILLAIN", "#dc2626", 111, 71, 12, 11, 4, 16, 15, 17, 10],
  ["redhulk", "RED HULK", "MARVEL", "ANTI-HERO", "#ef4444", 119, 91, 20, 13, 3, 17, 11, 14, 18],
  ["abomination", "ABOMINATION", "MARVEL", "VILLAIN", "#22c55e", 119, 89, 19, 12, 2, 16, 7, 11, 17],
  ["modok", "M.O.D.O.K.", "MARVEL", "VILLAIN", "#facc15", 115, 80, 9, 10, 8, 9, 20, 20, 16],
  ["dormammu", "DORMAMMU", "MARVEL", "VILLAIN", "#f97316", 125, 98, 18, 16, 20, 15, 9, 18, 20],
  ["mephisto", "MEPHISTO", "MARVEL", "VILLAIN", "#dc2626", 124, 96, 16, 15, 20, 14, 8, 19, 20],
  ["blackbolt", "BLACK BOLT", "MARVEL", "HERO", "#6366f1", 119, 92, 17, 16, 9, 16, 12, 15, 20],
  ["odin", "ODIN", "MARVEL", "HERO", "#facc15", 122, 97, 19, 16, 20, 18, 13, 19, 20],
  ["betaraybill", "BETA RAY BILL", "MARVEL", "HERO", "#f59e0b", 119, 93, 19, 16, 12, 18, 12, 13, 19],
  ["wasp", "WASP", "MARVEL", "HERO", "#eab308", 109, 74, 10, 14, 2, 13, 17, 15, 12],

  // =========================================================================
  // DC (100 Main Characters)
  // =========================================================================
  ["superman", "SUPERMAN", "DC", "HERO", "#3b82f6", 123, 98, 20, 20, 6, 16, 11, 16, 20],
  ["batman", "BATMAN", "DC", "HERO", "#64748b", 115, 82, 12, 12, 4, 20, 20, 20, 11],
  ["wonderwoman", "WONDER WOMAN", "DC", "HERO", "#facc15", 121, 94, 19, 17, 13, 20, 9, 15, 18],
  ["flash", "THE FLASH", "DC", "HERO", "#ef4444", 121, 93, 11, 20, 7, 13, 14, 17, 19],
  ["aquaman", "AQUAMAN", "DC", "HERO", "#22d3ee", 117, 85, 18, 15, 9, 17, 9, 12, 16],
  ["cyborg", "CYBORG", "DC", "HERO", "#38bdf8", 116, 83, 16, 13, 4, 13, 20, 18, 15],
  ["greenlantern", "GREEN LANTERN", "DC", "HERO", "#22c55e", 120, 91, 16, 17, 8, 14, 17, 14, 19],
  ["shazam", "SHAZAM", "DC", "HERO", "#ef4444", 120, 92, 19, 18, 17, 13, 6, 12, 19],
  ["supergirl", "SUPERGIRL", "DC", "HERO", "#3b82f6", 122, 95, 19, 19, 6, 15, 10, 15, 19],
  ["joker", "JOKER", "DC", "VILLAIN", "#a855f7", 112, 70, 8, 9, 2, 12, 14, 18, 9],
  ["harleyquinn", "HARLEY QUINN", "DC", "ANTI-HERO", "#ec4899", 108, 67, 9, 11, 2, 15, 10, 13, 8],
  ["lexluthor", "LEX LUTHOR", "DC", "VILLAIN", "#22c55e", 119, 83, 13, 11, 4, 11, 20, 20, 14],
  ["darkseid", "DARKSEID", "DC", "VILLAIN", "#ef4444", 126, 99, 20, 16, 14, 19, 17, 19, 20],
  ["blackadam", "BLACK ADAM", "DC", "ANTI-HERO", "#facc15", 123, 95, 20, 18, 17, 17, 7, 14, 19],
  ["deathstroke", "DEATHSTROKE", "DC", "VILLAIN", "#f97316", 117, 80, 14, 14, 2, 20, 15, 17, 12],
  ["nightwing", "NIGHTWING", "DC", "HERO", "#38bdf8", 111, 75, 11, 13, 2, 19, 15, 16, 10],
  ["redhood", "RED HOOD", "DC", "ANTI-HERO", "#dc2626", 112, 74, 12, 12, 4, 18, 14, 15, 10],
  ["batgirl", "BATGIRL", "DC", "HERO", "#a855f7", 109, 70, 9, 11, 2, 16, 17, 18, 9],
  ["greenarrow", "GREEN ARROW", "DC", "HERO", "#22c55e", 108, 68, 9, 11, 2, 17, 15, 14, 8],
  ["constantine", "CONSTANTINE", "DC", "ANTI-HERO", "#f59e0b", 117, 83, 7, 8, 20, 10, 9, 19, 16],
  ["zatanna", "ZATANNA", "DC", "HERO", "#c084fc", 119, 89, 7, 10, 20, 11, 6, 16, 18],
  ["martianmanhunter", "MARTIAN MANHUNTER", "DC", "HERO", "#10b981", 122, 95, 19, 18, 12, 16, 13, 18, 19],
  ["hawkman", "HAWKMAN", "DC", "HERO", "#eab308", 115, 81, 16, 14, 8, 18, 11, 13, 14],
  ["doctorfate", "DOCTOR FATE", "DC", "HERO", "#facc15", 122, 96, 12, 14, 20, 13, 9, 19, 20],
  ["peacemaker", "PEACEMAKER", "DC", "ANTI-HERO", "#ef4444", 108, 67, 11, 10, 1, 16, 13, 9, 9],
  ["bluebeetle", "BLUE BEETLE", "DC", "HERO", "#3b82f6", 116, 83, 15, 15, 6, 13, 19, 14, 17],
  ["robin", "ROBIN", "DC", "HERO", "#ef4444", 108, 68, 9, 12, 2, 17, 14, 15, 8],
  ["catwoman", "CATWOMAN", "DC", "ANTI-HERO", "#94a3b8", 106, 63, 8, 12, 1, 16, 11, 14, 7],
  ["bane", "BANE", "DC", "VILLAIN", "#78716c", 116, 78, 17, 11, 1, 18, 10, 16, 12],
  ["poisonivy", "POISON IVY", "DC", "VILLAIN", "#22c55e", 117, 80, 10, 10, 13, 11, 11, 17, 17],
  ["scarecrow", "SCARECROW", "DC", "VILLAIN", "#a16207", 108, 63, 7, 8, 3, 10, 15, 17, 9],
  ["reverseflash", "REVERSE-FLASH", "DC", "VILLAIN", "#facc15", 124, 94, 11, 20, 6, 14, 17, 19, 19],
  ["generalzod", "GENERAL ZOD", "DC", "VILLAIN", "#94a3b8", 125, 95, 20, 19, 5, 19, 13, 15, 19],
  ["doomsday", "DOOMSDAY", "DC", "VILLAIN", "#ef4444", 126, 97, 20, 16, 4, 18, 4, 7, 20],
  ["brainiac", "BRAINIAC", "DC", "VILLAIN", "#22c55e", 124, 94, 16, 14, 7, 13, 20, 20, 19],
  ["sinestro", "SINESTRO", "DC", "VILLAIN", "#facc15", 122, 90, 16, 17, 8, 15, 16, 17, 19],
  ["lobo", "LOBO", "DC", "ANTI-HERO", "#cbd5e1", 121, 91, 19, 15, 5, 18, 12, 13, 18],
  ["raven", "RAVEN", "DC", "HERO", "#a855f7", 120, 92, 9, 13, 20, 12, 6, 15, 19],
  ["starfire", "STARFIRE", "DC", "HERO", "#f97316", 117, 85, 17, 16, 7, 15, 9, 12, 17],
  ["beastboy", "BEAST BOY", "DC", "HERO", "#22c55e", 111, 75, 14, 13, 7, 13, 6, 10, 14],
  ["blackcanary", "BLACK CANARY", "DC", "HERO", "#38bdf8", 110, 73, 10, 12, 3, 19, 9, 13, 13],
  ["mera", "MERA", "DC", "HERO", "#06b6d4", 115, 82, 15, 14, 12, 16, 9, 14, 16],
  ["deadshot", "DEADSHOT", "DC", "VILLAIN", "#ef4444", 110, 67, 9, 10, 1, 17, 14, 13, 8],
  ["bloodsport", "BLOODSPORT", "DC", "ANTI-HERO", "#64748b", 110, 71, 11, 11, 1, 17, 16, 13, 10],
  ["kingshark", "KING SHARK", "DC", "ANTI-HERO", "#38bdf8", 113, 77, 18, 11, 5, 14, 3, 6, 14],
  ["riddler", "THE RIDDLER", "DC", "VILLAIN", "#22c55e", 107, 61, 6, 8, 1, 8, 16, 20, 7],
  ["penguin", "THE PENGUIN", "DC", "VILLAIN", "#64748b", 106, 59, 7, 7, 1, 10, 14, 16, 7],
  ["twoface", "TWO-FACE", "DC", "VILLAIN", "#f97316", 107, 61, 8, 8, 1, 12, 11, 15, 7],
  ["mrfreeze", "MR. FREEZE", "DC", "VILLAIN", "#38bdf8", 115, 76, 14, 9, 3, 11, 19, 18, 14],
  ["swampthing", "SWAMP THING", "DC", "HERO", "#16a34a", 120, 92, 19, 11, 19, 14, 7, 16, 19],
  ["powergirl", "POWER GIRL", "DC", "HERO", "#e2e8f0", 121, 95, 20, 19, 5, 16, 12, 16, 19],
  ["superboy", "SUPERBOY", "DC", "HERO", "#ef4444", 118, 90, 18, 17, 5, 15, 10, 13, 18],
  ["superboyprime", "SUPERBOY-PRIME", "DC", "VILLAIN", "#3b82f6", 126, 99, 20, 20, 6, 18, 9, 12, 20],
  ["cyborgsuperman", "CYBORG SUPERMAN", "DC", "VILLAIN", "#38bdf8", 124, 96, 20, 19, 6, 16, 20, 18, 20],
  ["steel", "STEEL", "DC", "HERO", "#94a3b8", 114, 83, 17, 13, 2, 14, 20, 19, 15],
  ["krypto", "KRYPTO", "DC", "HERO", "#f8fafc", 117, 89, 19, 19, 4, 15, 3, 9, 18],
  ["bizarro", "BIZARRO", "DC", "VILLAIN", "#6366f1", 121, 92, 20, 18, 4, 14, 4, 5, 19],
  ["metallo", "METALLO", "DC", "VILLAIN", "#22c55e", 117, 84, 18, 12, 3, 14, 19, 13, 16],
  ["mxyzptlk", "MR. MXYZPTLK", "DC", "VILLAIN", "#f97316", 126, 99, 9, 16, 20, 8, 15, 19, 20],
  ["kylerayner", "KYLE RAYNER", "DC", "HERO", "#22c55e", 120, 92, 16, 17, 10, 14, 17, 16, 20],
  ["guygardner", "GUY GARDNER", "DC", "HERO", "#16a34a", 118, 89, 16, 16, 8, 16, 16, 12, 18],
  ["jessicacruz", "JESSICA CRUZ", "DC", "HERO", "#4ade80", 117, 88, 15, 16, 8, 14, 16, 14, 18],
  ["kilowog", "KILOWOG", "DC", "HERO", "#22c55e", 118, 90, 19, 16, 7, 17, 16, 14, 18],
  ["alanscott", "ALAN SCOTT", "DC", "HERO", "#10b981", 120, 93, 16, 17, 19, 15, 12, 16, 20],
  ["firestorm", "FIRESTORM", "DC", "HERO", "#f97316", 120, 93, 16, 17, 12, 13, 17, 18, 20],
  ["captainatom", "CAPTAIN ATOM", "DC", "HERO", "#cbd5e1", 121, 95, 19, 18, 10, 16, 17, 16, 20],
  ["atom", "THE ATOM", "DC", "HERO", "#3b82f6", 112, 79, 10, 13, 3, 13, 20, 20, 14],
  ["plasticman", "PLASTIC MAN", "DC", "HERO", "#ef4444", 116, 86, 16, 14, 5, 14, 7, 13, 18],
  ["redtornado", "RED TORNADO", "DC", "HERO", "#dc2626", 116, 87, 16, 16, 5, 14, 19, 16, 18],
  ["batwoman", "BATWOMAN", "DC", "HERO", "#dc2626", 109, 73, 11, 12, 2, 18, 16, 16, 9],
  ["azrael", "AZRAEL", "DC", "ANTI-HERO", "#ef4444", 113, 78, 14, 14, 4, 19, 14, 13, 12],
  ["alfred", "ALFRED", "DC", "HERO", "#94a3b8", 103, 62, 7, 8, 1, 13, 16, 19, 6],
  ["rasalghul", "RA'S AL GHUL", "DC", "VILLAIN", "#10b981", 116, 81, 12, 13, 10, 20, 15, 20, 13],
  ["killercroc", "KILLER CROC", "DC", "VILLAIN", "#22c55e", 114, 77, 18, 11, 2, 16, 3, 7, 13],
  ["manbat", "MAN-BAT", "DC", "VILLAIN", "#78716c", 113, 75, 15, 14, 2, 14, 11, 14, 12],
  ["solomongrundy", "SOLOMON GRUNDY", "DC", "VILLAIN", "#94a3b8", 119, 88, 20, 10, 10, 15, 2, 5, 17],
  ["killerfrost", "KILLER FROST", "DC", "VILLAIN", "#38bdf8", 115, 81, 11, 12, 7, 12, 14, 16, 17],
  ["captaincold", "CAPTAIN COLD", "DC", "VILLAIN", "#60a5fa", 113, 76, 9, 11, 2, 14, 19, 17, 14],
  ["heatwave", "HEAT WAVE", "DC", "VILLAIN", "#f97316", 111, 72, 10, 10, 2, 13, 17, 13, 13],
  ["gorillagrodd", "GORILLA GRODD", "DC", "VILLAIN", "#a16207", 118, 86, 18, 12, 13, 16, 16, 19, 17],
  ["zoom", "ZOOM", "DC", "VILLAIN", "#facc15", 123, 94, 13, 20, 6, 16, 14, 16, 19],
  ["blackflash", "BLACK FLASH", "DC", "VILLAIN", "#dc2626", 124, 96, 14, 20, 13, 15, 5, 11, 20],
  ["kidflash", "KID FLASH", "DC", "HERO", "#facc15", 118, 89, 10, 20, 6, 13, 12, 15, 18],
  ["vixen", "VIXEN", "DC", "HERO", "#f59e0b", 114, 83, 16, 16, 13, 17, 7, 14, 16],
  ["hawkgirl", "HAWKGIRL", "DC", "HERO", "#eab308", 114, 82, 16, 15, 8, 19, 11, 14, 14],
  ["blacklightning", "BLACK LIGHTNING", "DC", "HERO", "#38bdf8", 115, 84, 13, 15, 4, 16, 12, 15, 18],
  ["static", "STATIC", "DC", "HERO", "#60a5fa", 114, 83, 11, 15, 4, 13, 16, 17, 18],
  ["vibe", "VIBE", "DC", "HERO", "#a855f7", 114, 82, 10, 13, 8, 12, 18, 18, 17],
  ["cheetah", "CHEETAH", "DC", "VILLAIN", "#f59e0b", 119, 88, 17, 19, 11, 19, 6, 14, 16],
  ["blackmanta", "BLACK MANTA", "DC", "VILLAIN", "#ef4444", 116, 82, 15, 13, 3, 18, 20, 17, 15],
  ["enchantress", "ENCHANTRESS", "DC", "VILLAIN", "#10b981", 121, 91, 11, 13, 20, 11, 5, 15, 19],
  ["aqualad", "AQUALAD", "DC", "HERO", "#22d3ee", 113, 81, 15, 14, 11, 17, 10, 15, 15],
  ["wondergirl", "WONDER GIRL", "DC", "HERO", "#f43f5e", 117, 88, 18, 16, 10, 18, 7, 13, 17],
  ["missmartian", "MISS MARTIAN", "DC", "HERO", "#22c55e", 119, 91, 18, 17, 12, 14, 11, 16, 19],
  ["bigbarda", "BIG BARDA", "DC", "HERO", "#3b82f6", 119, 92, 19, 16, 8, 20, 14, 15, 18],
  ["steppenwolf", "STEPPENWOLF", "DC", "VILLAIN", "#94a3b8", 121, 91, 19, 15, 9, 19, 15, 15, 18],
  ["antimonitor", "ANTI-MONITOR", "DC", "VILLAIN", "#facc15", 126, 100, 20, 18, 19, 16, 20, 20, 20],
  ["etrigan", "ETRIGAN", "DC", "ANTI-HERO", "#eab308", 119, 90, 19, 14, 19, 17, 5, 13, 19],
  ["drmanhattan", "DR. MANHATTAN", "DC", "ANTI-HERO", "#38bdf8", 125, 100, 18, 20, 20, 12, 20, 20, 20],
  ["rorschach", "RORSCHACH", "DC", "ANTI-HERO", "#cbd5e1", 106, 65, 10, 10, 1, 16, 10, 16, 7],

  // =========================================================================
  // ANIME (100 Main Characters)
  // =========================================================================
  ["goku", "GOKU", "ANIME", "HERO", "#f97316", 122, 99, 20, 20, 10, 20, 6, 11, 20],
  ["vegeta", "VEGETA", "ANIME", "ANTI-HERO", "#3b82f6", 123, 98, 20, 20, 9, 19, 8, 14, 20],
  ["gohan", "GOHAN", "ANIME", "HERO", "#a855f7", 121, 97, 20, 19, 9, 18, 8, 16, 20],
  ["frieza", "FRIEZA", "ANIME", "VILLAIN", "#c084fc", 125, 98, 20, 20, 10, 17, 15, 16, 20],
  ["piccolo", "PICCOLO", "ANIME", "HERO", "#22c55e", 118, 92, 19, 18, 14, 18, 7, 16, 19],
  ["naruto", "NARUTO", "ANIME", "HERO", "#f97316", 119, 94, 18, 19, 18, 18, 7, 13, 19],
  ["sasuke", "SASUKE", "ANIME", "ANTI-HERO", "#6366f1", 120, 94, 17, 19, 19, 19, 7, 17, 19],
  ["kakashi", "KAKASHI", "ANIME", "HERO", "#94a3b8", 113, 84, 13, 16, 17, 18, 8, 18, 15],
  ["itachi", "ITACHI", "ANIME", "ANTI-HERO", "#ef4444", 118, 91, 13, 17, 19, 18, 7, 19, 18],
  ["madara", "MADARA", "ANIME", "VILLAIN", "#dc2626", 123, 96, 18, 19, 20, 19, 8, 18, 20],
  ["luffy", "LUFFY", "ANIME", "HERO", "#ef4444", 118, 93, 19, 19, 14, 19, 5, 10, 19],
  ["zoro", "ZORO", "ANIME", "HERO", "#22c55e", 116, 89, 18, 17, 9, 20, 5, 9, 17],
  ["sanji", "SANJI", "ANIME", "HERO", "#facc15", 114, 86, 17, 18, 8, 18, 9, 14, 16],
  ["shanks", "SHANKS", "ANIME", "HERO", "#dc2626", 120, 95, 18, 19, 15, 20, 6, 16, 19],
  ["kaido", "KAIDO", "ANIME", "VILLAIN", "#a855f7", 123, 95, 20, 17, 14, 19, 7, 13, 19],
  ["ichigo", "ICHIGO", "ANIME", "HERO", "#f97316", 120, 96, 19, 20, 17, 19, 6, 13, 20],
  ["aizen", "AIZEN", "ANIME", "VILLAIN", "#c084fc", 124, 97, 17, 19, 20, 18, 15, 20, 20],
  ["kenpachi", "KENPACHI", "ANIME", "ANTI-HERO", "#facc15", 119, 92, 20, 17, 11, 20, 4, 9, 19],
  ["gojo", "GOJO SATORU", "ANIME", "HERO", "#38bdf8", 121, 97, 16, 19, 20, 19, 7, 18, 20],
  ["sukuna", "SUKUNA", "ANIME", "VILLAIN", "#ef4444", 124, 97, 18, 19, 20, 20, 6, 18, 20],
  ["yuji", "YUJI ITADORI", "ANIME", "HERO", "#f43f5e", 111, 82, 16, 16, 12, 18, 5, 11, 15],
  ["megumi", "MEGUMI", "ANIME", "HERO", "#3b82f6", 109, 79, 12, 14, 16, 15, 6, 16, 15],
  ["yuta", "YUTA OKKOTSU", "ANIME", "HERO", "#e2e8f0", 116, 90, 15, 17, 19, 17, 6, 15, 18],
  ["tanjiro", "TANJIRO", "ANIME", "HERO", "#10b981", 108, 77, 13, 15, 10, 18, 5, 13, 13],
  ["nezuko", "NEZUKO", "ANIME", "HERO", "#ec4899", 107, 76, 15, 15, 12, 14, 3, 9, 14],
  ["rengoku", "RENGOKU", "ANIME", "HERO", "#f97316", 110, 80, 14, 16, 10, 19, 5, 13, 14],
  ["muzan", "MUZAN", "ANIME", "VILLAIN", "#e11d48", 117, 87, 17, 18, 14, 16, 9, 16, 17],
  ["eren", "EREN YEAGER", "ANIME", "ANTI-HERO", "#10b981", 116, 88, 18, 13, 16, 15, 8, 16, 18],
  ["levi", "LEVI ACKERMAN", "ANIME", "HERO", "#64748b", 108, 77, 13, 17, 2, 20, 11, 15, 11],
  ["mikasa", "MIKASA", "ANIME", "HERO", "#dc2626", 106, 74, 13, 16, 2, 19, 10, 13, 10],
  ["deku", "DEKU", "ANIME", "HERO", "#22c55e", 115, 88, 18, 18, 6, 17, 10, 16, 18],
  ["bakugo", "BAKUGO", "ANIME", "HERO", "#f97316", 112, 83, 15, 17, 5, 17, 10, 15, 16],
  ["allmight", "ALL MIGHT", "ANIME", "HERO", "#facc15", 117, 91, 20, 18, 4, 18, 7, 13, 19],
  ["shigaraki", "SHIGARAKI", "ANIME", "VILLAIN", "#a855f7", 120, 91, 18, 17, 11, 15, 11, 14, 19],
  ["saitama", "SAITAMA", "ANIME", "HERO", "#facc15", 123, 100, 20, 20, 5, 18, 4, 9, 20],
  ["garou", "GAROU", "ANIME", "ANTI-HERO", "#ef4444", 122, 97, 20, 20, 12, 20, 7, 15, 20],
  ["gon", "GON FREECSS", "ANIME", "HERO", "#22c55e", 110, 80, 16, 15, 13, 16, 5, 11, 15],
  ["killua", "KILLUA", "ANIME", "HERO", "#38bdf8", 111, 82, 14, 19, 13, 18, 8, 16, 15],
  ["hisoka", "HISOKA", "ANIME", "VILLAIN", "#ec4899", 114, 81, 14, 16, 14, 18, 6, 17, 15],
  ["denji", "DENJI", "ANIME", "ANTI-HERO", "#f97316", 112, 82, 16, 15, 11, 17, 6, 8, 16],
  ["makima", "MAKIMA", "ANIME", "VILLAIN", "#dc2626", 120, 91, 13, 15, 19, 15, 8, 19, 19],
  ["jinwoo", "SUNG JINWOO", "ANIME", "HERO", "#6366f1", 121, 97, 19, 20, 20, 19, 8, 17, 20],
  ["edward", "EDWARD ELRIC", "ANIME", "HERO", "#ef4444", 109, 78, 11, 13, 16, 16, 14, 18, 13],
  ["light", "LIGHT YAGAMI", "ANIME", "VILLAIN", "#f59e0b", 109, 74, 6, 7, 16, 7, 13, 20, 14],
  ["lelouch", "LELOUCH", "ANIME", "ANTI-HERO", "#a855f7", 110, 79, 6, 7, 16, 8, 17, 20, 14],
  ["kaneki", "KEN KANEKI", "ANIME", "ANTI-HERO", "#e2e8f0", 112, 82, 16, 16, 9, 17, 6, 14, 16],
  ["guts", "GUTS", "ANIME", "ANTI-HERO", "#94a3b8", 114, 85, 18, 15, 6, 20, 10, 13, 16],
  ["jotaro", "JOTARO KUJO", "ANIME", "HERO", "#818cf8", 116, 89, 18, 19, 17, 18, 7, 16, 18],
  ["asta", "ASTA", "ANIME", "HERO", "#94a3b8", 115, 88, 18, 18, 16, 18, 5, 10, 18],
  ["frieren", "FRIEREN", "ANIME", "HERO", "#e0f2fe", 117, 91, 8, 12, 20, 13, 7, 19, 19],
  ["trunks", "TRUNKS", "ANIME", "HERO", "#a855f7", 119, 94, 19, 19, 9, 19, 12, 14, 19],
  ["broly", "BROLY", "ANIME", "ANTI-HERO", "#22c55e", 123, 98, 20, 20, 9, 18, 4, 8, 20],
  ["cell", "CELL", "ANIME", "VILLAIN", "#16a34a", 124, 96, 20, 19, 10, 19, 14, 16, 20],
  ["majinbuu", "MAJIN BUU", "ANIME", "VILLAIN", "#ec4899", 124, 96, 20, 19, 17, 17, 3, 7, 20],
  ["beerus", "BEERUS", "ANIME", "ANTI-HERO", "#a855f7", 125, 100, 20, 20, 18, 20, 7, 15, 20],
  ["jiraiya", "JIRAIYA", "ANIME", "HERO", "#ef4444", 115, 87, 15, 16, 18, 18, 7, 17, 17],
  ["minato", "MINATO", "ANIME", "HERO", "#facc15", 118, 92, 15, 20, 18, 19, 8, 19, 18],
  ["pain", "PAIN", "ANIME", "VILLAIN", "#f97316", 122, 93, 16, 17, 20, 18, 11, 18, 20],
  ["gaara", "GAARA", "ANIME", "HERO", "#dc2626", 114, 85, 13, 15, 17, 15, 6, 16, 17],
  ["obito", "OBITO UCHIHA", "ANIME", "VILLAIN", "#f97316", 123, 94, 16, 18, 20, 18, 8, 17, 20],
  ["rocklee", "ROCK LEE", "ANIME", "HERO", "#22c55e", 112, 82, 18, 19, 2, 20, 4, 10, 15],
  ["law", "TRAFALGAR LAW", "ANIME", "HERO", "#facc15", 116, 89, 15, 17, 18, 17, 11, 18, 18],
  ["ace", "PORTGAS D. ACE", "ANIME", "HERO", "#f97316", 115, 88, 16, 17, 14, 17, 6, 12, 18],
  ["whitebeard", "WHITEBEARD", "ANIME", "HERO", "#e2e8f0", 121, 96, 20, 16, 15, 20, 6, 15, 20],
  ["mihawk", "MIHAWK", "ANIME", "ANTI-HERO", "#eab308", 120, 94, 18, 19, 11, 20, 5, 15, 19],
  ["nami", "NAMI", "ANIME", "HERO", "#fb923c", 107, 72, 8, 12, 11, 12, 15, 18, 13],
  ["nicorobin", "NICO ROBIN", "ANIME", "HERO", "#8b5cf6", 112, 81, 14, 13, 14, 16, 9, 19, 15],
  ["doflamingo", "DOFLAMINGO", "ANIME", "VILLAIN", "#ec4899", 119, 89, 17, 17, 15, 18, 10, 18, 18],
  ["blackbeard", "BLACKBEARD", "ANIME", "VILLAIN", "#64748b", 123, 95, 19, 15, 18, 17, 8, 17, 20],
  ["byakuya", "BYAKUYA", "ANIME", "HERO", "#f472b6", 116, 89, 15, 19, 17, 19, 6, 17, 18],
  ["ulquiorra", "ULQUIORRA", "ANIME", "VILLAIN", "#22c55e", 121, 92, 17, 19, 16, 18, 6, 16, 19],
  ["rukia", "RUKIA KUCHIKI", "ANIME", "HERO", "#38bdf8", 113, 84, 13, 16, 17, 17, 6, 15, 17],
  ["toji", "TOJI FUSHIGURO", "ANIME", "VILLAIN", "#64748b", 118, 88, 19, 20, 2, 20, 12, 16, 16],
  ["nanami", "KENTO NANAMI", "ANIME", "HERO", "#eab308", 110, 79, 15, 14, 12, 18, 7, 17, 13],
  ["geto", "SUGURU GETO", "ANIME", "VILLAIN", "#a855f7", 120, 90, 14, 16, 19, 18, 7, 18, 19],
  ["nobara", "NOBARA", "ANIME", "HERO", "#f97316", 107, 74, 10, 13, 15, 15, 6, 14, 13],
  ["zenitsu", "ZENITSU", "ANIME", "HERO", "#facc15", 110, 79, 12, 19, 8, 18, 4, 10, 14],
  ["inosuke", "INOSUKE", "ANIME", "HERO", "#38bdf8", 109, 77, 15, 16, 5, 18, 4, 8, 13],
  ["giyu", "GIYU TOMIOKA", "ANIME", "HERO", "#3b82f6", 112, 82, 14, 17, 10, 19, 5, 14, 14],
  ["akaza", "AKAZA", "ANIME", "VILLAIN", "#f43f5e", 118, 87, 18, 18, 12, 20, 4, 12, 17],
  ["todoroki", "SHOTO TODOROKI", "ANIME", "HERO", "#38bdf8", 114, 85, 13, 15, 10, 16, 9, 16, 18],
  ["endeavor", "ENDEAVOR", "ANIME", "HERO", "#f97316", 116, 88, 17, 16, 7, 18, 9, 15, 19],
  ["dabi", "DABI", "ANIME", "VILLAIN", "#3b82f6", 117, 85, 12, 15, 8, 14, 7, 14, 19],
  ["genos", "GENOS", "ANIME", "HERO", "#facc15", 114, 85, 16, 18, 3, 16, 20, 14, 17],
  ["tatsumaki", "TATSUMAKI", "ANIME", "HERO", "#22c55e", 120, 95, 10, 18, 20, 14, 6, 15, 20],
  ["kurapika", "KURAPIKA", "ANIME", "HERO", "#facc15", 112, 82, 13, 16, 16, 17, 7, 19, 15],
  ["meruem", "MERUEM", "ANIME", "VILLAIN", "#10b981", 123, 95, 20, 20, 15, 19, 7, 20, 20],
  ["chrollo", "CHROLLO", "ANIME", "VILLAIN", "#6366f1", 117, 86, 14, 16, 18, 18, 8, 19, 17],
  ["power", "POWER", "ANIME", "ANTI-HERO", "#ef4444", 110, 77, 15, 15, 12, 15, 3, 7, 15],
  ["aki", "AKI HAYAKAWA", "ANIME", "HERO", "#38bdf8", 109, 76, 12, 15, 14, 17, 6, 15, 13],
  ["roy", "ROY MUSTANG", "ANIME", "HERO", "#f97316", 113, 83, 10, 13, 17, 15, 11, 19, 17],
  ["alphonse", "ALPHONSE ELRIC", "ANIME", "HERO", "#94a3b8", 111, 80, 16, 13, 15, 17, 10, 16, 13],
  ["dio", "DIO BRANDO", "ANIME", "VILLAIN", "#facc15", 122, 93, 19, 19, 18, 18, 8, 18, 19],
  ["giorno", "GIORNO GIOVANNA", "ANIME", "HERO", "#ec4899", 121, 97, 15, 18, 20, 16, 7, 18, 20],
  ["yami", "YAMI SUKEHIRO", "ANIME", "HERO", "#64748b", 117, 90, 18, 18, 18, 19, 5, 14, 19],
  ["mob", "MOB (SHIGEO)", "ANIME", "HERO", "#a855f7", 120, 95, 11, 16, 20, 13, 5, 12, 20],
  ["spike", "SPIKE SPIEGEL", "ANIME", "ANTI-HERO", "#3b82f6", 106, 68, 10, 13, 1, 19, 13, 15, 8],
  ["griffith", "GRIFFITH", "ANIME", "VILLAIN", "#e2e8f0", 123, 95, 16, 18, 20, 19, 7, 19, 20],
  ["thorfinn", "THORFINN", "ANIME", "HERO", "#d97706", 108, 74, 13, 17, 1, 20, 5, 14, 10],
  ["rimuru", "RIMURU TEMPEST", "ANIME", "HERO", "#38bdf8", 123, 99, 18, 20, 20, 18, 15, 20, 20],
];

const CORE_300: Character[] = RAW_ROSTER.map(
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

export const ROSTER: Character[] = [...CORE_300, ...MOVIES_WWE_ROSTER, ...POKEMON_ROSTER];

export const ROSTER_BY_ID: Map<string, Character> = new Map(ROSTER.map((c) => [c.id, c]));

export const ROSTER_BY_UNIVERSE: Record<Universe, Character[]> = {
  MARVEL: ROSTER.filter((c) => c.universe === "MARVEL"),
  DC: ROSTER.filter((c) => c.universe === "DC"),
  ANIME: ROSTER.filter((c) => c.universe === "ANIME"),
  MOVIES: ROSTER.filter((c) => c.universe === "MOVIES"),
  WWE: ROSTER.filter((c) => c.universe === "WWE"),
  POKEMON: ROSTER.filter((c) => c.universe === "POKEMON"),
};

export const UNIVERSE_COUNTS: Record<Universe, number> = {
  MARVEL: ROSTER_BY_UNIVERSE.MARVEL.length,
  DC: ROSTER_BY_UNIVERSE.DC.length,
  ANIME: ROSTER_BY_UNIVERSE.ANIME.length,
  MOVIES: ROSTER_BY_UNIVERSE.MOVIES.length,
  WWE: ROSTER_BY_UNIVERSE.WWE.length,
  POKEMON: ROSTER_BY_UNIVERSE.POKEMON.length,
};

export type RngFn = () => number;

/** Fast deterministic Mulberry32 PRNG seeded from any string (for Daily Challenge & 2P Pass-and-Play). */
export function createRng(seedStr: string): RngFn {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = (Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getPool(selected: readonly Universe[]): Character[] {
  const active = selected.length > 0 ? selected : ALL_UNIVERSES;
  if (active.length === ALL_UNIVERSES.length) return ROSTER;
  const set = new Set<Universe>(active);
  return ROSTER.filter((c) => set.has(c.universe));
}

export function shuffle<T>(arr: readonly T[], rng: RngFn = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Draws a shuffled deck of `count` unique characters from the selected universes.
 * When `balancedMix` is true and 2+ categories are selected, gives each selected category
 * an equal slice so Pokémon (1,025) doesn't drown out Marvel/DC/Anime/Movies/WWE!
 */
export function drawDeck(
  selected: readonly Universe[],
  count: number,
  balancedMix: boolean,
  rng: RngFn = Math.random,
  excludeIds?: ReadonlySet<string>
): Character[] {
  const active = selected.length > 0 ? selected : ALL_UNIVERSES;
  if (!balancedMix || active.length === 1) {
    const base = getPool(active).filter((c) => !excludeIds?.has(c.id));
    return shuffle(base, rng).slice(0, count);
  }

  // Shuffle each selected universe bucket independently, then round-robin draw
  const buckets = shuffle(active, rng).map((u) =>
    shuffle(
      ROSTER_BY_UNIVERSE[u].filter((c) => !excludeIds?.has(c.id)),
      rng
    )
  );
  const picked: Character[] = [];
  let cursor = 0;
  while (picked.length < count) {
    let addedAny = false;
    for (let i = 0; i < buckets.length && picked.length < count; i++) {
      const b = buckets[(i + cursor) % buckets.length];
      if (b.length > 0) {
        picked.push(b.pop()!);
        addedAny = true;
      }
    }
    cursor++;
    if (!addedAny) break;
  }
  return shuffle(picked, rng);
}

