import {
  ALL_POKE_TYPES,
  getPokemonMatchup,
  getTypeMultiplier,
  POKE_TYPE_META,
  typeBadgesHTML,
} from "../pokemonTypes";
import { drawDeck, type RngFn } from "../roster";
import {
  isPokemonOnly,
  POKE_STATS,
  statShort,
  type AppSettings,
  type Character,
  type PokeStatKey,
  type PokemonType,
  type StatKey,
} from "../types";
import { escapeHTML, heroCardHTML, portraitImgHTML, preloadPortraits } from "../ui";

function parseBoundedIndex(raw: string | undefined, maxExclusive: number): number | null {
  if (raw === undefined || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n < maxExclusive ? n : null;
}

export interface ModeHost {
  stageMount: HTMLElement;
  getSettings: () => AppSettings;
  getRng: (salt: string) => RngFn;
  rollHolo: (c: Character) => boolean;
  isHoloCard: (id: string) => boolean;
  sound: {
    click: () => void;
    reroll: () => void;
    lock: (crit?: boolean) => void;
    tick: (idx?: number) => void;
    victory: () => void;
    defeat: () => void;
  };
  fx: {
    boostSpeed: (amt: number) => void;
    burst: (x: number, y: number, color: string, count?: number) => void;
    confetti: () => void;
    popWord: (x: number, y: number, word: string, color: string, sub?: string) => void;
    shake: (heavy?: boolean) => void;
  };
  showToast: (msg: string) => void;
  showFlashBanner: (text: string) => void;
  recordFraudBest: (score: number) => number;
  getFraudBest: () => number;
  shareScore: (text: string) => void;
}

const STAT_KEYS: StatKey[] = ["STRENGTH", "SPEED", "MAGIC", "COMBAT", "TECH", "INTELLIGENCE", "POWER"];

// =========================================================================
// 1) $15 DREAM TEAM — 5 REQUIRED ROLES x 3 PRICE TIERS ($5, $3, $1)
// Mathematically impossible to cheese 3x$5 — you MUST fill all 5 roles on $15!
// Buying a $5 legend in one row forces a $1 value steal in another row!
// =========================================================================
interface BudgetRoleDef {
  key: string;
  icon: string;
  label: string;
  stat: StatKey;
  pokeLabel: string;
  pokeIcon: string;
  pokeStat: PokeStatKey;
  pokeShort: string;
}

const BUDGET_ROLES: BudgetRoleDef[] = [
  { key: "leader", icon: "🧠", label: "LEADER", stat: "INTELLIGENCE", pokeIcon: "❤️", pokeLabel: "TANK", pokeStat: "hp", pokeShort: "HP" },
  { key: "muscle", icon: "💪", label: "MUSCLE", stat: "STRENGTH", pokeIcon: "⚔️", pokeLabel: "SWEEPER", pokeStat: "atk", pokeShort: "ATK" },
  { key: "speed", icon: "⚡", label: "SPEED", stat: "SPEED", pokeIcon: "🛡️", pokeLabel: "WALL", pokeStat: "def", pokeShort: "DEF" },
  { key: "mystic", icon: "✨", label: "MYSTIC", stat: "MAGIC", pokeIcon: "✨", pokeLabel: "SP. ATK", pokeStat: "spa", pokeShort: "SP.A" },
  { key: "finisher", icon: "🔥", label: "FINISHER", stat: "POWER", pokeIcon: "⚡", pokeLabel: "SPEEDSTER", pokeStat: "spe", pokeShort: "SPD" },
];

interface BudgetOption {
  char: Character;
  price: 5 | 3 | 1;
}

interface BudgetClashRow {
  role: BudgetRoleDef;
  p1: BudgetOption;
  p2: BudgetOption;
  p1Score: number;
  p2Score: number;
  p1Eff: string;
  p1Tone: string;
  p2Eff: string;
  p2Tone: string;
  winner: "p1" | "p2" | "tie";
}

interface BudgetState {
  pokeMode: boolean;
  rows: BudgetOption[][]; // 5 roles x 3 price tiers ($5, $3, $1)
  picks: (number | null)[]; // active drafter's picks
  p1LockedPicks: (number | null)[] | null; // saved privately for 2P
  rivalPicks: BudgetOption[]; // rival $15 squad (VS CPU)
  is2P: boolean;
  phase: "p1_draft" | "handoff" | "p2_draft" | "clashing" | "done";
  clashRows: BudgetClashRow[];
  holoIds: Set<string>;
  boardEntering: boolean;
  justPickedKey: string;
}

// =========================================================================
// 2) SURVIVAL CREW (6 VIRAL ROLES)
// =========================================================================
interface CrewRoleDef {
  key: string;
  label: string;
  icon: string;
  side: "ally" | "threat";
  stat: StatKey;
  pokeStat: PokeStatKey;
  pokeShort: string;
  hint: string;
}

const CREW_ROLES: CrewRoleDef[] = [
  { key: "bodyguard", label: "BODYGUARD", icon: "🛡️", side: "ally", stat: "COMBAT", pokeStat: "atk", pokeShort: "ATK", hint: "Fights off threats" },
  { key: "driver", label: "GETAWAY DRIVER", icon: "🏎️", side: "ally", stat: "SPEED", pokeStat: "spe", pokeShort: "SPD", hint: "Escapes the ambush" },
  { key: "strategist", label: "STRATEGIST", icon: "🧠", side: "ally", stat: "INTELLIGENCE", pokeStat: "spd", pokeShort: "SP.D", hint: "Plans survival" },
  { key: "tech", label: "HEALER / TANK", icon: "🔧", side: "ally", stat: "TECH", pokeStat: "hp", pokeShort: "HP", hint: "Keeps crew alive" },
  { key: "betrayer", label: "THE BETRAYER", icon: "🐍", side: "threat", stat: "INTELLIGENCE", pokeStat: "spa", pokeShort: "SP.A", hint: "Backstabs you!" },
  { key: "assassin", label: "THE ASSASSIN", icon: "💀", side: "threat", stat: "POWER", pokeStat: "atk", pokeShort: "ATK", hint: "Hunting you down!" },
];

interface CrewState {
  pokeMode: boolean;
  deck: Character[];
  slots: (Character | null)[];
  current: Character;
  skipsLeft: number;
  complete: boolean;
  justSlammed: number;
  holoIds: Set<string>;
  boardEntering: boolean;
  cardSnap: boolean;
}

// =========================================================================
// 3) SPOT THE FRAUD (ODD ONE OUT · 5s TIMER)
// =========================================================================
interface FraudState {
  deck: Character[];
  cards: Character[];
  prompt: string;
  revealLabels: string[];
  hideTypes: boolean;
  correctIdx: number;
  streak: number;
  lives: number;
  timeLeftMs: number;
  answeredIdx: number | null;
  timedOut: boolean;
  gameOver: boolean;
  holoIds: Set<string>;
  questionEntering: boolean;
}

export class ExtraModesController {
  private host: ModeHost;
  private budgetState: BudgetState | null = null;
  private crewState: CrewState | null = null;
  private fraudState: FraudState | null = null;
  private fraudTimer: number | null = null;
  private stepTimer: number | null = null;

  constructor(host: ModeHost) {
    this.host = host;
  }

  stopTimers(): void {
    if (this.fraudTimer !== null) {
      window.clearInterval(this.fraudTimer);
      this.fraudTimer = null;
    }
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  resetAll(): void {
    this.stopTimers();
    this.budgetState = null;
    this.crewState = null;
    this.fraudState = null;
  }

  // =======================================================================
  // MODE: $15 DREAM TEAM (ORIGINAL 5-ROLE LAYOUT + 2P PASS & PLAY)
  // =======================================================================
  private budgetRankMetric(c: Character, role: BudgetRoleDef, pokeMode: boolean): number {
    if (pokeMode && c.pokemonStats) {
      return c.pokemonStats[role.pokeStat] * 2.2 + c.pokemonStats.bst * 0.45;
    }
    return c.stats[role.stat] * 3 + c.overall;
  }

  startBudget(forceNew = false, force2P?: boolean): void {
    this.stopTimers();
    if (!forceNew && this.budgetState) {
      this.renderBudget();
      return;
    }
    const s = this.host.getSettings();
    const pokeMode = isPokemonOnly(s.selectedUniverses);
    const prev2P = this.budgetState?.is2P;
    const is2P = force2P !== undefined ? force2P : prev2P !== undefined ? prev2P : s.twoPlayerMode;
    const rng = this.host.getRng(pokeMode ? "budget5role-poke" : "budget5role");
    const pool = drawDeck(s.selectedUniverses, 36, s.balancedMix, rng);
    const used = new Set<string>();
    const holoIds = new Set<string>();

    const buildRoleRow = (role: BudgetRoleDef): BudgetOption[] => {
      const avail = pool.filter((c) => !used.has(c.id));
      const sample = avail.slice(0, Math.min(6, avail.length));
      const ranked = [...sample].sort(
        (a, b) => this.budgetRankMetric(b, role, pokeMode) - this.budgetRankMetric(a, role, pokeMode)
      );
      const top = ranked[0] ?? pool[0];
      const mid = ranked[Math.floor(ranked.length / 2)] ?? ranked[1] ?? top;
      const low = ranked[ranked.length - 1] ?? mid;
      [top, mid, low].forEach((c) => {
        used.add(c.id);
        if (this.host.rollHolo(c)) holoIds.add(c.id);
      });
      return [
        { char: top, price: 5 },
        { char: mid, price: 3 },
        { char: low, price: 1 },
      ];
    };

    const rows = BUDGET_ROLES.map((role) => buildRoleRow(role));

    const validCombos: Array<Array<5 | 3 | 1>> = [
      [5, 5, 3, 1, 1],
      [5, 3, 3, 3, 1],
      [3, 3, 3, 3, 3],
      [5, 1, 5, 3, 1],
      [1, 5, 3, 5, 1],
    ];
    const rivalCombo = validCombos[Math.floor(rng() * validCombos.length)];
    const rivalPool = pool.filter((c) => !used.has(c.id));
    const rivalPicks: BudgetOption[] = BUDGET_ROLES.map((role, idx) => {
      const price = rivalCombo[idx];
      const sorted = [...rivalPool].sort(
        (a, b) => this.budgetRankMetric(b, role, pokeMode) - this.budgetRankMetric(a, role, pokeMode)
      );
      const pickIdx = price === 5 ? 0 : price === 3 ? Math.floor(sorted.length / 2) : sorted.length - 1;
      const chosen = sorted[Math.max(0, Math.min(sorted.length - 1, pickIdx))] ?? pool[idx];
      const removeIdx = rivalPool.findIndex((x) => x.id === chosen.id);
      if (removeIdx >= 0) rivalPool.splice(removeIdx, 1);
      return { char: chosen, price };
    });

    this.budgetState = {
      pokeMode,
      rows,
      picks: Array(5).fill(null),
      p1LockedPicks: null,
      rivalPicks,
      is2P,
      phase: "p1_draft",
      clashRows: [],
      holoIds,
      boardEntering: true,
      justPickedKey: "",
    };
    preloadPortraits(rows.flat().map((o) => o.char), 15);
    this.renderBudget();
  }

  private getBudgetSpent(st: BudgetState, picksArr: (number | null)[] = st.picks): number {
    return picksArr.reduce<number>((sum, col, rIdx) => {
      if (col === null) return sum;
      return sum + st.rows[rIdx][col].price;
    }, 0);
  }

  private canPickBudgetCell(st: BudgetState, rowIdx: number, col: number): boolean {
    const newPrice = st.rows[rowIdx][col].price;
    let spentOther = 0;
    let otherUnfilled = 0;
    for (let r = 0; r < 5; r++) {
      if (r === rowIdx) continue;
      const p = st.picks[r];
      if (p === null) otherUnfilled++;
      else spentOther += st.rows[r][p].price;
    }
    return spentOther + newPrice + otherUnfilled * 1 <= 15;
  }

  private renderBudget(): void {
    const st = this.budgetState;
    if (!st) return;

    if (st.phase === "handoff") {
      this.host.stageMount.innerHTML = `
        <section class="extra-stage budget-handoff-stage" aria-label="Pass phone to Player 2">
          <div class="handoff-card budget-handoff-card">
            <div class="handoff-lock-badge">🔒 ZERO-PEEK PRIVACY SHIELD</div>
            <div class="handoff-title">PLAYER 1 TEAM LOCKED!</div>
            <div class="handoff-sub">Player 1's picks are completely hidden.<br/>Pass the phone to <strong>PLAYER 2</strong> to draft their $15 team!</div>
            <button type="button" id="budgetStartP2Btn" class="comic-cta">▶ PLAYER 2 — BUILD YOUR $15 TEAM</button>
          </div>
        </section>
      `;
      document.getElementById("budgetStartP2Btn")?.addEventListener("click", () => {
        st.phase = "p2_draft";
        st.picks = Array(5).fill(null);
        st.boardEntering = true;
        st.justPickedKey = "";
        this.host.sound.click();
        this.renderBudget();
      });
      return;
    }

    if (st.phase === "clashing" || st.phase === "done") {
      const p1Wins = st.clashRows.filter((r) => r.winner === "p1").length;
      const p2Wins = st.clashRows.filter((r) => r.winner === "p2").length;
      const p1Total = st.clashRows.reduce((s, r) => s + r.p1Score, 0);
      const p2Total = st.clashRows.reduce((s, r) => s + r.p2Score, 0);
      const p1Spent = st.is2P && st.p1LockedPicks ? this.getBudgetSpent(st, st.p1LockedPicks) : this.getBudgetSpent(st);
      const p2Spent = st.is2P ? this.getBudgetSpent(st) : st.rivalPicks.reduce((s, o) => s + o.price, 0);
      const leftLabel = st.is2P ? `🔵 P1 ($${p1Spent})` : `💰 YOUR $${p1Spent} SQUAD`;
      const rightLabel = st.is2P ? `🔴 P2 ($${p2Spent})` : `🤖 RIVAL $15 SQUAD`;

      let finalWinner: "p1" | "p2" | "tie" = "tie";
      if (p1Wins > p2Wins) finalWinner = "p1";
      else if (p2Wins > p1Wins) finalWinner = "p2";
      else if (p1Total > p2Total) finalWinner = "p1";
      else if (p2Total > p1Total) finalWinner = "p2";

      const verdictText = st.is2P
        ? finalWinner === "p1"
          ? `🏆 PLAYER 1 WINS (${p1Wins}-${p2Wins} · ${p1Total} vs ${p2Total})!`
          : finalWinner === "p2"
          ? `🏆 PLAYER 2 WINS (${p2Wins}-${p1Wins} · ${p2Total} vs ${p1Total})!`
          : `🤝 DEAD HEAT TIE (${p1Total} vs ${p2Total})!`
        : finalWinner === "p1"
        ? `🏆 YOUR $${p1Spent} TEAM WINS ${p1Wins}-${p2Wins}!`
        : finalWinner === "p2"
        ? `💀 RIVAL WINS ${p2Wins}-${p1Wins}!`
        : `🤝 TIE GAME (${p1Total} vs ${p2Total})!`;

      this.host.stageMount.innerHTML = `
        <section class="extra-stage budget-clash-stage" aria-label="$15 Dream Team 5v5 Role Clash">
          <div class="kp-clash-panel budget-clash-panel">
            <div class="kp-clash-head">
              <span class="kp-score-pill prot">${leftLabel}: ${p1Wins}</span>
              <span class="kp-clash-title">⚔️ ${st.is2P ? "P1 vs P2" : st.pokeMode ? "TYPE CLASH" : "5-ROLE"} $15</span>
              <span class="kp-score-pill kill">${rightLabel}: ${p2Wins}</span>
            </div>

            <div class="kp-pair-list">
              ${BUDGET_ROLES.map((role, i) => {
                const row = st.clashRows[i];
                const rIcon = st.pokeMode ? role.pokeIcon : role.icon;
                const rLbl = st.pokeMode ? role.pokeLabel : role.label;
                const rStat = st.pokeMode ? role.pokeShort : statShort(role.stat);
                if (!row) {
                  return `<div class="kp-pair-row waiting"><span>${rIcon} ${rLbl} (${rStat}) — CLASHING...</span></div>`;
                }
                const rowCls = row.winner === "p1" ? "prot-win" : row.winner === "p2" ? "kill-win" : "tie-row";
                const badgeCls = row.winner === "p1" ? "prot" : row.winner === "p2" ? "kill" : "tie";
                const badgeLbl =
                  row.winner === "tie"
                    ? `${rIcon} TIE`
                    : st.is2P
                    ? `${rIcon} ${row.winner === "p1" ? "P1" : "P2"}`
                    : `${rIcon} ${row.winner === "p1" ? "WIN" : "LOSS"}`;
                return `
                  <div class="kp-pair-row ${rowCls}">
                    <div class="kp-pair-side">
                      <div class="kp-pair-img${row.p1.char.universe === "POKEMON" ? " poke-bg" : ""}" data-inspect-card="${escapeHTML(row.p1.char.id)}" title="Inspect ${escapeHTML(row.p1.char.name)}">${portraitImgHTML(row.p1.char)}</div>
                      <span class="kp-pair-name">$${row.p1.price} ${escapeHTML(row.p1.char.name)}</span>
                      ${row.p1Eff ? `<span class="kp-eff-tag eff-${row.p1Tone}">${row.p1Eff}</span>` : ""}
                      <strong class="kp-pair-pts">${row.p1Score}</strong>
                    </div>
                    <span class="kp-pair-badge ${badgeCls}">${badgeLbl}</span>
                    <div class="kp-pair-side right">
                      <strong class="kp-pair-pts">${row.p2Score}</strong>
                      ${row.p2Eff ? `<span class="kp-eff-tag eff-${row.p2Tone}">${row.p2Eff}</span>` : ""}
                      <span class="kp-pair-name">$${row.p2.price} ${escapeHTML(row.p2.char.name)}</span>
                      <div class="kp-pair-img${row.p2.char.universe === "POKEMON" ? " poke-bg" : ""}" data-inspect-card="${escapeHTML(row.p2.char.id)}" title="Inspect ${escapeHTML(row.p2.char.name)}">${portraitImgHTML(row.p2.char)}</div>
                    </div>
                  </div>`;
              }).join("")}
            </div>

            ${
              st.phase === "done"
                ? `<div class="kp-final-bar">
                    <div class="kp-final-verdict ${finalWinner === "p2" && !st.is2P ? "lose" : "win"}">${verdictText}</div>
                    <div class="extra-btn-row">
                      <button type="button" id="budgetShareBtn" class="comic-btn-sm">📋 COPY</button>
                      <button type="button" id="budgetAgainBtn" class="comic-btn-sm primary">↻ ${st.is2P ? "REMATCH" : "NEW $15 DRAFT"}</button>
                    </div>
                  </div>`
                : ""
            }
          </div>
        </section>
      `;

      document.getElementById("budgetAgainBtn")?.addEventListener("click", () => {
        this.host.sound.reroll();
        this.startBudget(true, st.is2P);
      });
      document.getElementById("budgetShareBtn")?.addEventListener("click", () => {
        const names = st.clashRows.map((r) => `$${r.p1.price} ${r.p1.char.name}`).join(", ");
        this.host.shareScore(`HERO ROLL 💰 ${st.is2P ? "2P " : ""}$15 Dream Team (${p1Wins}-${p2Wins}): ${names}`);
      });
      return;
    }

    const spent = this.getBudgetSpent(st);
    const remaining = 15 - spent;
    const filledCount = st.picks.filter((x) => x !== null).length;
    const canFight = filledCount === 5;
    const isP2Turn = st.is2P && st.phase === "p2_draft";
    const enteringCls = st.boardEntering ? "is-entering" : "";
    st.boardEntering = false;
    const justPickedKey = st.justPickedKey;
    st.justPickedKey = "";
    const fightBtnLabel = st.is2P
      ? isP2Turn
        ? `⚔️ FIGHT 5v5 ${canFight ? "!" : `(${filledCount}/5)`}`
        : `🔒 LOCK P1 ${canFight ? "!" : `(${filledCount}/5)`}`
      : `⚔️ FIGHT ${canFight ? "5v5!" : `(${filledCount}/5)`}`;

    this.host.stageMount.innerHTML = `
      <section class="extra-stage budget-role-stage ${enteringCls}" aria-label="$15 Dream Team 5-Role Draft">
        <div class="budget-hud">
          <div class="budget-wallet">
            <span class="wallet-label">${st.is2P ? (isP2Turn ? "🔴 P2" : "🔵 P1") : "BUDGET"}</span>
            <strong class="wallet-amt ${remaining === 0 ? "empty" : ""}">$${remaining}</strong>
            <span class="wallet-sub"><span class="wallet-sub-full">/ $15 · PICK 1 PER ROLE </span>(${filledCount}/5)</span>
          </div>
          <div class="budget-tools">
            ${
              !isP2Turn
                ? `<button type="button" id="budget2PToggle" class="comic-btn-sm ${st.is2P ? "primary" : ""}" aria-pressed="${st.is2P}">${st.is2P ? "👥 2P: ON" : "👥 2P"}</button>`
                : ""
            }
            <button type="button" id="budgetClearBtn" class="comic-btn-sm" ${filledCount === 0 ? "disabled" : ""}>CLEAR</button>
            ${!isP2Turn ? `<button type="button" id="budgetRerollBtn" class="comic-btn-sm">🎲 NEW</button>` : ""}
          </div>
          <button type="button" id="budgetFightBtn" class="comic-btn-sm primary budget-fight-btn" ${canFight ? "" : "disabled"}>
            ${fightBtnLabel}
          </button>
        </div>

        <div class="budget-role-board">
          ${BUDGET_ROLES.map((role, rIdx) => {
            const chosenCol = st.picks[rIdx];
            const rIcon = st.pokeMode ? role.pokeIcon : role.icon;
            const rLbl = st.pokeMode ? role.pokeLabel : role.label;
            const rStat = st.pokeMode ? role.pokeShort : statShort(role.stat);
            return `
              <div class="budget-role-row">
                <div class="budget-role-tag">
                  <span aria-hidden="true">${rIcon}</span>
                  <strong>${rLbl}</strong>
                  <small>${rStat}</small>
                </div>
                <div class="budget-role-opts">
                  ${st.rows[rIdx]
                    .map((opt, colIdx) => {
                      const picked = chosenCol === colIdx;
                      const justPicked = picked && justPickedKey === `${rIdx}-${colIdx}`;
                      const allowed = picked || this.canPickBudgetCell(st, rIdx, colIdx);
                      const statLine = st.pokeMode && opt.char.pokemonStats
                        ? `${role.pokeShort} ${opt.char.pokemonStats[role.pokeStat]} · BST ${opt.char.pokemonStats.bst}`
                        : `${statShort(role.stat)} ${opt.char.stats[role.stat]} · OVR ${opt.char.overall}`;
                      const typeStr = opt.char.pokemonTypes?.length
                        ? `<span class="bopt-types">${typeBadgesHTML(opt.char.pokemonTypes, true)}</span>`
                        : "";
                      return `
                        <button
                          type="button"
                          class="budget-opt-btn tier-${opt.price} ${picked ? "picked" : ""} ${justPicked ? "just-picked" : ""} ${!allowed ? "dimmed" : ""}"
                          data-brow="${rIdx}"
                          data-bcol="${colIdx}"
                          aria-pressed="${picked}"
                          ${allowed ? "" : "disabled"}
                        >
                          <div class="bopt-img${opt.char.universe === "POKEMON" ? " poke-bg" : ""}">
                            ${portraitImgHTML(opt.char)}
                            <span class="bcard-price">$${opt.price}</span>
                            ${picked ? `<span class="bcard-check">✓</span>` : ""}
                            ${typeStr}
                          </div>
                          <div class="bopt-info">
                            <span class="bopt-name">${escapeHTML(opt.char.name)}</span>
                            <span class="bopt-stat">${statLine}</span>
                          </div>
                        </button>`;
                    })
                    .join("")}
                </div>
              </div>`;
          }).join("")}
        </div>
      </section>
    `;

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-brow]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rIdx = parseBoundedIndex(btn.dataset.brow, st.rows.length);
        const colIdx = parseBoundedIndex(btn.dataset.bcol, 3);
        if (rIdx === null || colIdx === null || !st.rows[rIdx]?.[colIdx]) return;
        if (st.picks[rIdx] === colIdx) {
          st.picks[rIdx] = null;
          st.justPickedKey = "";
          this.host.sound.click();
        } else {
          if (!this.canPickBudgetCell(st, rIdx, colIdx)) return;
          st.picks[rIdx] = colIdx;
          st.justPickedKey = `${rIdx}-${colIdx}`;
          this.host.sound.lock(st.rows[rIdx][colIdx].price === 5);
        }
        this.renderBudget();
      });
    });

    document.getElementById("budget2PToggle")?.addEventListener("click", () => {
      st.is2P = !st.is2P;
      st.phase = "p1_draft";
      st.picks = Array(5).fill(null);
      st.p1LockedPicks = null;
      st.justPickedKey = "";
      this.host.sound.click();
      this.host.showToast(st.is2P ? "👥 2P Pass & Play ON — Player 1 drafts first!" : "🤖 Switched to VS CPU");
      this.renderBudget();
    });

    document.getElementById("budgetClearBtn")?.addEventListener("click", () => {
      st.picks = Array(5).fill(null);
      st.justPickedKey = "";
      this.host.sound.click();
      this.renderBudget();
    });
    document.getElementById("budgetRerollBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startBudget(true, st.is2P);
    });
    document.getElementById("budgetFightBtn")?.addEventListener("click", () => {
      if (st.picks.some((x) => x === null)) return;
      if (st.is2P && st.phase === "p1_draft") {
        st.p1LockedPicks = [...st.picks];
        st.picks = Array(5).fill(null);
        st.phase = "handoff";
        this.host.sound.lock(true);
        this.renderBudget();
      } else {
        this.runBudgetClash();
      }
    });
  }

  private runBudgetClash(): void {
    const st = this.budgetState;
    if (!st || st.picks.some((x) => x === null)) return;
    if (st.is2P && (!st.p1LockedPicks || st.p1LockedPicks.some((x) => x === null))) return;

    const p1Squad: BudgetOption[] = BUDGET_ROLES.map((_, i) =>
      st.is2P ? st.rows[i][st.p1LockedPicks![i]!] : st.rows[i][st.picks[i]!]
    );
    const p2Squad: BudgetOption[] = BUDGET_ROLES.map((_, i) =>
      st.is2P ? st.rows[i][st.picks[i]!] : st.rivalPicks[i]
    );

    st.phase = "clashing";
    st.clashRows = [];
    this.host.sound.click();
    this.renderBudget();

    const stepRole = (i: number) => {
      if (!this.budgetState || this.budgetState !== st) return;
      const role = BUDGET_ROLES[i];
      const p1 = p1Squad[i];
      const p2 = p2Squad[i];
      const m1 = getPokemonMatchup(p1.char, p2.char);
      const m2 = getPokemonMatchup(p2.char, p1.char);

      const p1Score = st.pokeMode && p1.char.pokemonStats
        ? Math.round((p1.char.pokemonStats[role.pokeStat] * 1.45 + p1.char.pokemonStats.bst * 0.22) * m1.factor)
        : Math.round((p1.char.stats[role.stat] * 3 + p1.char.overall * 0.45) * m1.factor);
      const p2Score = st.pokeMode && p2.char.pokemonStats
        ? Math.round((p2.char.pokemonStats[role.pokeStat] * 1.45 + p2.char.pokemonStats.bst * 0.22) * m2.factor)
        : Math.round((p2.char.stats[role.stat] * 3 + p2.char.overall * 0.45) * m2.factor);

      const winner: "p1" | "p2" | "tie" = p1Score > p2Score ? "p1" : p2Score > p1Score ? "p2" : "tie";

      st.clashRows.push({
        role,
        p1,
        p2,
        p1Score,
        p2Score,
        p1Eff: m1.short,
        p1Tone: m1.tone,
        p2Eff: m2.short,
        p2Tone: m2.tone,
        winner,
      });
      this.host.sound.lock(winner !== "p2");
      this.host.fx.shake(winner === "p2");
      this.renderBudget();

      if (i < 4) {
        this.stepTimer = window.setTimeout(() => stepRole(i + 1), 620);
      } else {
        st.phase = "done";
        const p1Wins = st.clashRows.filter((r) => r.winner === "p1").length;
        const p2Wins = st.clashRows.filter((r) => r.winner === "p2").length;
        const p1Tot = st.clashRows.reduce((s, r) => s + r.p1Score, 0);
        const p2Tot = st.clashRows.reduce((s, r) => s + r.p2Score, 0);
        const p1Champ = p1Wins > p2Wins || (p1Wins === p2Wins && p1Tot > p2Tot);
        const p2Champ = p2Wins > p1Wins || (p1Wins === p2Wins && p2Tot > p1Tot);

        if (st.is2P) {
          this.host.sound.victory();
          this.host.fx.confetti();
          this.host.showFlashBanner(p1Champ ? "🏆 PLAYER 1 WINS!" : p2Champ ? "🏆 PLAYER 2 WINS!" : "🤝 TIE GAME!");
        } else if (p1Champ) {
          this.host.sound.victory();
          this.host.fx.confetti();
          this.host.showFlashBanner(`💰 DREAM TEAM WINS ${p1Wins}-${p2Wins}!`);
        } else {
          this.host.sound.defeat();
        }
        this.renderBudget();
      }
    };

    this.stepTimer = window.setTimeout(() => stepRole(0), 340);
  }

  // =======================================================================
  // MODE: SURVIVAL CREW (6 VIRAL ROLES)
  // =======================================================================
  startCrew(forceNew = false): void {
    this.stopTimers();
    if (!forceNew && this.crewState) {
      this.renderCrew();
      return;
    }
    const s = this.host.getSettings();
    const pokeMode = isPokemonOnly(s.selectedUniverses);
    const rng = this.host.getRng(pokeMode ? "crew-poke" : "crew");
    const deck = drawDeck(s.selectedUniverses, 20, s.balancedMix, rng);
    const current = deck.pop()!;
    const holoIds = new Set<string>();
    if (this.host.rollHolo(current)) holoIds.add(current.id);

    this.crewState = {
      pokeMode,
      deck,
      slots: Array(6).fill(null),
      current,
      skipsLeft: 1,
      complete: false,
      justSlammed: -1,
      holoIds,
      boardEntering: true,
      cardSnap: false,
    };
    preloadPortraits([current, ...deck.slice(-12)], 13);
    this.renderCrew();
  }

  private lockCrewRole(idx: number): void {
    const st = this.crewState;
    if (!st || st.complete || st.slots[idx]) return;
    st.slots[idx] = st.current;
    st.justSlammed = idx;
    const role = CREW_ROLES[idx];
    this.host.sound.lock(st.current.overall >= 90);
    this.host.fx.boostSpeed(0.08);

    if (st.slots.every(Boolean)) {
      st.complete = true;
      st.cardSnap = false;
      const { survived } = this.scoreCrew(st);
      if (survived) {
        this.host.sound.victory();
        this.host.fx.confetti();
        this.host.showFlashBanner("🛡️ YOU SURVIVED!");
      } else {
        this.host.sound.defeat();
        this.host.fx.shake(true);
        this.host.showFlashBanner("💀 YOU'RE COOKED!");
      }
    } else {
      st.current = st.deck.pop()!;
      st.cardSnap = true;
      if (this.host.rollHolo(st.current)) st.holoIds.add(st.current.id);
      if (role.side === "threat" && st.slots[idx]!.overall >= 92) {
        this.host.showToast(`UH OH! ${st.slots[idx]!.name} is your ${role.label}!`);
      }
    }
    this.renderCrew();
  }

  private scoreCrew(st: CrewState): { allyScore: number; threatScore: number; survived: boolean; typeNote: string } {
    if (st.pokeMode) {
      const allies = st.slots.slice(0, 4).filter((c): c is Character => Boolean(c));
      const threats = st.slots.slice(4, 6).filter((c): c is Character => Boolean(c));
      let allyScore = 0;
      let threatScore = 0;
      let allyMultSum = 0;
      let threatMultSum = 0;

      allies.forEach((c, idx) => {
        const role = CREW_ROLES[idx];
        const avgEff = threats.reduce((acc, t) => acc + getPokemonMatchup(c, t).factor, 0) / Math.max(1, threats.length);
        allyMultSum += avgEff;
        const base = (c.pokemonStats?.bst ?? 450) * 0.28 + (c.pokemonStats?.[role.pokeStat] ?? 75) * 1.45;
        allyScore += Math.round(base * avgEff);
      });

      threats.forEach((c, tIdx) => {
        const role = CREW_ROLES[tIdx + 4];
        const avgEff = allies.reduce((acc, a) => acc + getPokemonMatchup(c, a).factor, 0) / Math.max(1, allies.length);
        threatMultSum += avgEff;
        const base = ((c.pokemonStats?.bst ?? 450) * 0.28 + (c.pokemonStats?.[role.pokeStat] ?? 75) * 1.45) * 1.92;
        threatScore += Math.round(base * avgEff);
      });

      const allyAvg = allyMultSum / Math.max(1, allies.length);
      const threatAvg = threatMultSum / Math.max(1, threats.length);
      const typeNote =
        allyAvg >= threatAvg + 0.1
          ? "🔥 TYPE ADVANTAGE!"
          : threatAvg >= allyAvg + 0.1
          ? "⚠️ THREATS COUNTERED YOUR TYPES!"
          : "18×18 TYPE MATCHUPS APPLIED";
      return { allyScore, threatScore, survived: allyScore >= threatScore, typeNote };
    }

    let allyScore = 0;
    let threatScore = 0;
    st.slots.forEach((c, idx) => {
      if (!c) return;
      const role = CREW_ROLES[idx];
      const val = Math.round(c.overall * 0.55 + c.stats[role.stat] * 2.5);
      if (role.side === "ally") allyScore += val;
      else threatScore += Math.round(val * 1.92);
    });
    return { allyScore, threatScore, survived: allyScore >= threatScore, typeNote: "" };
  }

  private renderCrew(): void {
    const st = this.crewState;
    if (!st) return;

    const verdict = st.complete ? this.scoreCrew(st) : null;
    const enteringCls = st.boardEntering ? "is-entering" : "";
    st.boardEntering = false;
    const cardSnapCls = st.cardSnap ? "snap-in" : "";
    st.cardSnap = false;
    const justSlammed = st.justSlammed;
    st.justSlammed = -1;

    this.host.stageMount.innerHTML = `
      <section class="extra-stage crew-stage ${enteringCls}" aria-label="Survival Crew">
        <div class="crew-top-dock">
          ${
            st.complete && verdict
              ? `<div class="outcome-banner crew-verdict-banner">
                  <div class="outcome-word ${verdict.survived ? "" : "defeat"}">${verdict.survived ? "🛡️ YOU SURVIVED!" : "💀 YOU'RE COOKED!"}</div>
                  <div class="outcome-sub">CREW ${verdict.allyScore} vs THREATS ${verdict.threatScore}${verdict.typeNote ? ` · ${verdict.typeNote}` : ""}</div>
                  <div class="extra-btn-row">
                    <button type="button" id="crewShareBtn" class="comic-cta secondary">📋 COPY CREW</button>
                    <button type="button" id="crewAgainBtn" class="comic-cta">↻ NEW CREW</button>
                  </div>
                </div>`
              : `<div class="crew-draw-bar">
                  ${heroCardHTML(st.current, {
                    size: "md",
                    isHolo: st.holoIds.has(st.current.id),
                    neutral: this.host.getSettings().hideRarityInBlind,
                    extraClass: cardSnapCls,
                  })}
                  <div class="crew-draw-meta">
                    <div class="action-ribbon">LOCK ${escapeHTML(st.current.name)} IN A ROLE!</div>
                    <button type="button" id="crewSkipBtn" class="comic-cta secondary" ${st.skipsLeft <= 0 ? "disabled" : ""}>
                      ⏭️ SKIP (${st.skipsLeft} LEFT)
                    </button>
                  </div>
                </div>`
          }
        </div>

        <div class="crew-grid">
          ${CREW_ROLES.map((role, idx) => {
            const c = st.slots[idx];
            const slam = justSlammed === idx ? "slam" : "";
            const blindInspect = this.host.getSettings().hideRarityInBlind && !st.complete;
            const statLine = c
              ? st.pokeMode && c.pokemonStats
                ? `${role.pokeShort} ${c.pokemonStats[role.pokeStat]} · BST ${c.pokemonStats.bst}`
                : `${statShort(role.stat)} ${c.stats[role.stat]} · OVR ${c.overall}`
              : "";
            return `
              <button
                type="button"
                class="crew-slot-btn ${role.side} ${c ? "filled" : "open"} ${slam}"
                data-crew-slot="${idx}"
                ${c ? `data-inspect-card="${escapeHTML(c.id)}"${blindInspect ? ' data-inspect-blind="1"' : ""} aria-label="${escapeHTML(`${role.label}: ${c.name} — tap to inspect`)}"` : st.complete ? "disabled" : ""}
              >
                <div class="crew-role-head">
                  <span>${role.icon} ${role.label}</span>
                  <span class="crew-side-tag ${role.side}">${role.side === "ally" ? "ALLY" : "THREAT"}</span>
                </div>
                ${
                  c
                    ? `<div class="crew-filled-row">
                        <div class="crew-thumb${c.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(c)}</div>
                        <div class="crew-char-meta">
                          <strong>${escapeHTML(c.name)}</strong>
                          <span>${statLine}</span>
                        </div>
                      </div>`
                    : `<div class="crew-empty-body">
                        <span class="crew-empty-emblem" aria-hidden="true">${role.icon}</span>
                        <span class="crew-empty-cta">TAP TO LOCK</span>
                        <span class="crew-empty-hint">${role.hint}</span>
                      </div>`
                }
              </button>`;
          }).join("")}
        </div>
      </section>
    `;

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-crew-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseBoundedIndex(btn.dataset.crewSlot, CREW_ROLES.length);
        if (idx !== null) this.lockCrewRole(idx);
      });
    });
    document.getElementById("crewSkipBtn")?.addEventListener("click", () => {
      if (st.skipsLeft <= 0 || st.complete) return;
      st.skipsLeft--;
      st.current = st.deck.pop()!;
      st.cardSnap = true;
      if (this.host.rollHolo(st.current)) st.holoIds.add(st.current.id);
      this.host.sound.reroll();
      this.renderCrew();
    });
    document.getElementById("crewAgainBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startCrew(true);
    });
    document.getElementById("crewShareBtn")?.addEventListener("click", () => {
      const bg = st.slots[0]?.name ?? "?";
      const assassin = st.slots[5]?.name ?? "?";
      this.host.shareScore(
        `HERO ROLL 🚨 Survival Crew: ${verdict?.survived ? "SURVIVED 🛡️" : "COOKED 💀"} (Bodyguard: ${bg} vs Assassin: ${assassin})`
      );
    });
  }

  // =======================================================================
  // MODE: SPOT THE FRAUD (ODD ONE OUT · 5s TIMER)
  // =======================================================================
  startFraud(forceNew = false): void {
    this.stopTimers();
    if (!forceNew && this.fraudState && !this.fraudState.gameOver) {
      this.renderFraud();
      this.startFraudClock();
      return;
    }
    const s = this.host.getSettings();
    const rng = this.host.getRng("fraud");
    const deck = drawDeck(s.selectedUniverses, 80, s.balancedMix, rng);
    this.fraudState = {
      deck,
      cards: [],
      prompt: "",
      revealLabels: [],
      hideTypes: false,
      correctIdx: 0,
      streak: 0,
      lives: 3,
      timeLeftMs: 5000,
      answeredIdx: null,
      timedOut: false,
      gameOver: false,
      holoIds: new Set<string>(),
      questionEntering: true,
    };
    this.nextFraudQuestion();
  }

  private nextFraudQuestion(): void {
    const st = this.fraudState;
    if (!st) return;
    this.stopTimers();
    const s = this.host.getSettings();
    const pokeMode = isPokemonOnly(s.selectedUniverses);
    if (st.deck.length < 6) {
      st.deck = drawDeck(s.selectedUniverses, 60, s.balancedMix, Math.random);
    }

    let cards: Character[] = [];
    let prompt = "";
    let revealLabels: string[] = [];
    let hideTypes = false;
    let correctIdx = 0;

    if (pokeMode) {
      for (let attempt = 0; attempt < 18; attempt++) {
        const sample = [st.deck.pop()!, st.deck.pop()!, st.deck.pop()!, st.deck.pop()!].filter(Boolean);
        if (sample.length < 4) {
          st.deck = drawDeck(s.selectedUniverses, 60, s.balancedMix, Math.random);
          continue;
        }
        const roll = Math.floor(Math.random() * 5);

        if (roll === 0) {
          // Highest / Lowest BST
          const wantMax = Math.random() > 0.5;
          const vals = sample.map((c) => c.pokemonStats?.bst ?? 400);
          const target = wantMax ? Math.max(...vals) : Math.min(...vals);
          if (vals.filter((v) => v === target).length === 1) {
            cards = sample;
            prompt = wantMax ? "WHO HAS THE HIGHEST BASE STAT TOTAL (BST)?" : "WHO HAS THE LOWEST BASE STAT TOTAL (BST)?";
            revealLabels = vals.map((v) => `BST ${v}`);
            correctIdx = vals.indexOf(target);
            break;
          }
        } else if (roll === 1 || roll === 2) {
          // Canonical 6 Pokémon base stats
          const pDef = POKE_STATS[Math.floor(Math.random() * POKE_STATS.length)];
          const wantMax = Math.random() > 0.45;
          const vals = sample.map((c) => c.pokemonStats?.[pDef.key] ?? 70);
          const target = wantMax ? Math.max(...vals) : Math.min(...vals);
          if (vals.filter((v) => v === target).length === 1) {
            cards = sample;
            prompt = wantMax ? `WHO HAS THE HIGHEST BASE ${pDef.label}?` : `WHO HAS THE LOWEST BASE ${pDef.label}?`;
            revealLabels = vals.map((v) => `${pDef.short} ${v}`);
            correctIdx = vals.indexOf(target);
            break;
          }
        } else if (roll === 3) {
          // Unique Pokémon type odd-one-out
          const typeFreq = new Map<PokemonType, number[]>();
          sample.forEach((c, idx) => {
            c.pokemonTypes?.forEach((t) => {
              const arr = typeFreq.get(t) ?? [];
              arr.push(idx);
              typeFreq.set(t, arr);
            });
          });
          const uniques = [...typeFreq.entries()].filter(([, idxs]) => idxs.length === 1);
          if (uniques.length > 0) {
            const [pickedType, idxs] = uniques[Math.floor(Math.random() * uniques.length)];
            const meta = POKE_TYPE_META[pickedType];
            cards = sample;
            prompt = `WHICH ONE IS THE ONLY ${meta.icon} ${meta.label} TYPE?`;
            revealLabels = sample.map((c) =>
              (c.pokemonTypes ?? []).map((t) => POKE_TYPE_META[t].short).join("/")
            );
            hideTypes = true;
            correctIdx = idxs[0];
            break;
          }
        } else {
          // Super effective vs a target type
          const targetType = ALL_POKE_TYPES[Math.floor(Math.random() * ALL_POKE_TYPES.length)];
          const mults = sample.map((c) =>
            Math.max(...(c.pokemonTypes ?? ["normal"]).map((t) => getTypeMultiplier(t, [targetType])))
          );
          const superIdxs = mults.map((m, i) => (m >= 2 ? i : -1)).filter((i) => i >= 0);
          if (superIdxs.length === 1) {
            const tm = POKE_TYPE_META[targetType];
            cards = sample;
            prompt = `WHO IS SUPER EFFECTIVE (2×) VS ${tm.icon} ${tm.label}?`;
            revealLabels = sample.map((c, idx) => {
              const m = mults[idx];
              const types = (c.pokemonTypes ?? []).map((t) => POKE_TYPE_META[t].short).join("/");
              return m >= 2 ? `🔥 ${m}× (${types})` : `${m}× (${types})`;
            });
            hideTypes = true;
            correctIdx = superIdxs[0];
            break;
          }
        }
      }

      if (cards.length < 4) {
        cards = drawDeck(s.selectedUniverses, 4, s.balancedMix, Math.random);
        const vals = cards.map((c) => c.pokemonStats?.bst ?? 400);
        correctIdx = vals.indexOf(Math.max(...vals));
        prompt = "WHO HAS THE HIGHEST BASE STAT TOTAL (BST)?";
        revealLabels = vals.map((v) => `BST ${v}`);
      }
    } else {
      for (let attempt = 0; attempt < 12; attempt++) {
        const sample = [st.deck.pop()!, st.deck.pop()!, st.deck.pop()!, st.deck.pop()!].filter(Boolean);
        if (sample.length < 4) {
          st.deck = drawDeck(s.selectedUniverses, 60, s.balancedMix, Math.random);
          continue;
        }
        const modeRoll = Math.floor(Math.random() * 4);
        if (modeRoll === 0) {
          const vals = sample.map((c) => c.overall);
          const min = Math.min(...vals);
          if (vals.filter((v) => v === min).length === 1) {
            cards = sample;
            prompt = "WHO HAS THE LOWEST OVERALL?";
            revealLabels = vals.map((v) => `OVR ${v}`);
            correctIdx = vals.indexOf(min);
            break;
          }
        } else if (modeRoll === 1) {
          const vals = sample.map((c) => c.overall);
          const max = Math.max(...vals);
          if (vals.filter((v) => v === max).length === 1) {
            cards = sample;
            prompt = "WHO HAS THE HIGHEST OVERALL?";
            revealLabels = vals.map((v) => `OVR ${v}`);
            correctIdx = vals.indexOf(max);
            break;
          }
        } else {
          const sk = STAT_KEYS[Math.floor(Math.random() * STAT_KEYS.length)];
          const wantMax = Math.random() > 0.5;
          const vals = sample.map((c) => c.stats[sk]);
          const target = wantMax ? Math.max(...vals) : Math.min(...vals);
          if (vals.filter((v) => v === target).length === 1) {
            cards = sample;
            prompt = wantMax ? `WHO HAS THE HIGHEST ${sk}?` : `WHO HAS THE LOWEST ${sk}?`;
            revealLabels = vals.map((v) => `${statShort(sk)} ${v}`);
            correctIdx = vals.indexOf(target);
            break;
          }
        }
      }

      if (cards.length < 4) {
        cards = drawDeck(s.selectedUniverses, 4, s.balancedMix, Math.random);
        const vals = cards.map((c) => c.overall);
        correctIdx = vals.indexOf(Math.min(...vals));
        prompt = "WHO HAS THE LOWEST OVERALL?";
        revealLabels = vals.map((v) => `OVR ${v}`);
      }
    }

    cards.forEach((c) => {
      if (this.host.rollHolo(c)) st.holoIds.add(c.id);
    });
    preloadPortraits(cards, 4);

    st.cards = cards;
    st.prompt = prompt;
    st.revealLabels = revealLabels;
    st.hideTypes = hideTypes;
    st.correctIdx = correctIdx;
    st.timeLeftMs = 5000;
    st.answeredIdx = null;
    st.timedOut = false;
    st.questionEntering = true;

    this.renderFraud();
    this.startFraudClock();
  }

  private startFraudClock(): void {
    const st = this.fraudState;
    if (!st || st.answeredIdx !== null || st.gameOver) return;
    this.stopTimers();
    this.fraudTimer = window.setInterval(() => {
      if (!this.fraudState || this.fraudState !== st || st.answeredIdx !== null) {
        this.stopTimers();
        return;
      }
      st.timeLeftMs = Math.max(0, st.timeLeftMs - 100);
      const ratio = Math.max(0, Math.min(1, st.timeLeftMs / 5000));
      const bar = document.getElementById("fraudFuseFill");
      const txt = document.getElementById("fraudFuseText");
      const wrap = document.getElementById("fraudFuseWrap");
      if (bar) bar.style.transform = `scaleX(${ratio})`;
      if (txt) txt.textContent = `${(st.timeLeftMs / 1000).toFixed(1)}s`;
      if (wrap) wrap.classList.toggle("is-urgent", st.timeLeftMs <= 1800 && st.timeLeftMs > 0);
      if (st.timeLeftMs <= 0) {
        this.stopTimers();
        st.timedOut = true;
        this.handleFraudAnswer(-1);
      }
    }, 100);
  }

  private handleFraudAnswer(idx: number): void {
    const st = this.fraudState;
    if (!st || st.answeredIdx !== null || st.gameOver) return;
    this.stopTimers();
    st.answeredIdx = idx;

    const correct = idx === st.correctIdx;
    if (correct) {
      st.streak++;
      this.host.recordFraudBest(st.streak);
      this.host.sound.lock(true);
      this.host.fx.burst(window.innerWidth * 0.5, window.innerHeight * 0.5, "#4ade80", 24);
      this.host.fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.36, "🕵️ CAUGHT!", "#4ade80", `STREAK ${st.streak}`);
    } else {
      st.lives--;
      this.host.sound.defeat();
      this.host.fx.shake(true);
      this.host.fx.popWord(
        window.innerWidth * 0.5,
        window.innerHeight * 0.36,
        st.timedOut ? "⏰ TIME'S UP!" : "❌ WRONG!",
        "#ef4444"
      );
      if (st.lives <= 0) st.gameOver = true;
    }

    this.renderFraud();

    if (!st.gameOver) {
      this.stepTimer = window.setTimeout(() => {
        if (this.fraudState === st && !st.gameOver) this.nextFraudQuestion();
      }, 1150);
    }
  }

  private renderFraud(): void {
    const st = this.fraudState;
    if (!st) return;

    const best = this.host.getFraudBest();
    const revealed = st.answeredIdx !== null || st.timedOut;
    const hearts = "❤️".repeat(Math.max(0, st.lives)) + "🖤".repeat(Math.max(0, 3 - st.lives));
    const enteringCls = st.questionEntering ? "is-entering" : "";
    st.questionEntering = false;
    const ratio = Math.max(0, Math.min(1, st.timeLeftMs / 5000));
    const urgentCls = !revealed && st.timeLeftMs <= 1800 && st.timeLeftMs > 0 ? "is-urgent" : "";

    this.host.stageMount.innerHTML = `
      <section class="extra-stage fraud-stage ${enteringCls}" aria-label="Spot the Fraud">
        <div class="gauntlet-top">
          <span class="streak-badge">🔥 STREAK: ${st.streak}</span>
          <span class="streak-badge best">${hearts}</span>
          <span class="streak-badge best">🏆 BEST: ${best}</span>
        </div>

        <div class="arena-stat-banner fraud-prompt">${st.prompt}</div>

        <div id="fraudFuseWrap" class="fraud-fuse-wrap ${urgentCls}">
          <div class="fraud-fuse-track">
            <div id="fraudFuseFill" class="fraud-fuse-fill"></div>
          </div>
          <span id="fraudFuseText" class="fraud-fuse-num">${(st.timeLeftMs / 1000).toFixed(1)}s</span>
        </div>

        <div class="fraud-grid">
          ${st.cards
            .map((c, idx) => {
              const isCorrect = idx === st.correctIdx;
              const isWrongPick = revealed && idx === st.answeredIdx && !isCorrect;
              const pill = revealed ? (st.revealLabels[idx] ?? "") : "";
              return `
                <button
                  type="button"
                  class="fraud-card-btn ${revealed && isCorrect ? "correct" : ""} ${isWrongPick ? "wrong" : ""}"
                  data-fraud-idx="${idx}"
                  ${revealed ? "disabled" : ""}
                >
                  ${heroCardHTML(c, {
                    size: "lg",
                    topRightPill: pill,
                    neutral: !revealed && this.host.getSettings().hideRarityInBlind,
                    hidePokeTypes: st.hideTypes && !revealed,
                  })}
                </button>`;
            })
            .join("")}
        </div>

        ${
          st.gameOver
            ? `<div class="extra-btn-row">
                <button type="button" id="fraudShareBtn" class="comic-cta secondary">📋 COPY SCORE (${st.streak})</button>
                <button type="button" id="fraudAgainBtn" class="comic-cta">↻ PLAY AGAIN</button>
              </div>`
            : ""
        }
      </section>
    `;

    const fuseFill = document.getElementById("fraudFuseFill");
    if (fuseFill) fuseFill.style.transform = `scaleX(${ratio})`;

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-fraud-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseBoundedIndex(btn.dataset.fraudIdx, st.cards.length);
        if (idx !== null) this.handleFraudAnswer(idx);
      });
    });
    document.getElementById("fraudAgainBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startFraud(true);
    });
    document.getElementById("fraudShareBtn")?.addEventListener("click", () => {
      this.host.shareScore(`HERO ROLL 🕵️ Spot the Fraud Streak: ${st.streak} (Best: ${best})!`);
    });
  }
}
