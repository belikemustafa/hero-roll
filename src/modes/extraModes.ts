import { drawDeck, type RngFn } from "../roster";
import type { AppSettings, Character, StatKey } from "../types";
import { escapeHTML, heroCardHTML, portraitImgHTML } from "../ui";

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
}

const BUDGET_ROLES: BudgetRoleDef[] = [
  { key: "leader", icon: "🧠", label: "LEADER", stat: "INTELLIGENCE" },
  { key: "muscle", icon: "💪", label: "MUSCLE", stat: "STRENGTH" },
  { key: "speed", icon: "⚡", label: "SPEED", stat: "SPEED" },
  { key: "mystic", icon: "✨", label: "MYSTIC", stat: "MAGIC" },
  { key: "finisher", icon: "🔥", label: "FINISHER", stat: "POWER" },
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
  winner: "p1" | "p2" | "tie";
}

interface BudgetState {
  rows: BudgetOption[][]; // 5 roles x 3 price tiers ($5, $3, $1)
  picks: (number | null)[]; // active drafter's picks
  p1LockedPicks: (number | null)[] | null; // saved privately for 2P
  rivalPicks: BudgetOption[]; // rival $15 squad (VS CPU)
  is2P: boolean;
  phase: "p1_draft" | "handoff" | "p2_draft" | "clashing" | "done";
  clashRows: BudgetClashRow[];
  holoIds: Set<string>;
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
  hint: string;
}

const CREW_ROLES: CrewRoleDef[] = [
  { key: "bodyguard", label: "BODYGUARD", icon: "🛡️", side: "ally", stat: "COMBAT", hint: "Fights off threats" },
  { key: "driver", label: "GETAWAY DRIVER", icon: "🏎️", side: "ally", stat: "SPEED", hint: "Escapes the ambush" },
  { key: "strategist", label: "STRATEGIST", icon: "🧠", side: "ally", stat: "INTELLIGENCE", hint: "Plans survival" },
  { key: "tech", label: "HEALER / TECH", icon: "🔧", side: "ally", stat: "TECH", hint: "Keeps crew alive" },
  { key: "betrayer", label: "THE BETRAYER", icon: "🐍", side: "threat", stat: "INTELLIGENCE", hint: "Backstabs you!" },
  { key: "assassin", label: "THE ASSASSIN", icon: "💀", side: "threat", stat: "POWER", hint: "Hunting you down!" },
];

interface CrewState {
  deck: Character[];
  slots: (Character | null)[];
  current: Character;
  skipsLeft: number;
  complete: boolean;
  justSlammed: number;
  holoIds: Set<string>;
}

// =========================================================================
// 3) SPOT THE FRAUD (ODD ONE OUT · 5s TIMER)
// =========================================================================
interface FraudState {
  deck: Character[];
  cards: Character[];
  prompt: string;
  statKey: StatKey | "OVERALL" | "ALIGNMENT";
  correctIdx: number;
  streak: number;
  lives: number;
  timeLeftMs: number;
  answeredIdx: number | null;
  timedOut: boolean;
  gameOver: boolean;
  holoIds: Set<string>;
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
  startBudget(forceNew = false, force2P?: boolean): void {
    this.stopTimers();
    if (!forceNew && this.budgetState) {
      this.renderBudget();
      return;
    }
    const s = this.host.getSettings();
    const prev2P = this.budgetState?.is2P;
    const is2P = force2P !== undefined ? force2P : prev2P !== undefined ? prev2P : s.twoPlayerMode;
    const rng = this.host.getRng("budget5role");
    const pool = drawDeck(s.selectedUniverses, 36, s.balancedMix, rng);
    const used = new Set<string>();
    const holoIds = new Set<string>();

    const buildRoleRow = (role: BudgetRoleDef): BudgetOption[] => {
      const avail = pool.filter((c) => !used.has(c.id));
      const sample = avail.slice(0, Math.min(6, avail.length));
      const ranked = [...sample].sort(
        (a, b) => (b.stats[role.stat] * 3 + b.overall) - (a.stats[role.stat] * 3 + a.overall)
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
        (a, b) => (b.stats[role.stat] * 3 + b.overall) - (a.stats[role.stat] * 3 + a.overall)
      );
      const pickIdx = price === 5 ? 0 : price === 3 ? Math.floor(sorted.length / 2) : sorted.length - 1;
      const chosen = sorted[Math.max(0, Math.min(sorted.length - 1, pickIdx))] ?? pool[idx];
      const removeIdx = rivalPool.findIndex((x) => x.id === chosen.id);
      if (removeIdx >= 0) rivalPool.splice(removeIdx, 1);
      return { char: chosen, price };
    });

    this.budgetState = {
      rows,
      picks: Array(5).fill(null),
      p1LockedPicks: null,
      rivalPicks,
      is2P,
      phase: "p1_draft",
      clashRows: [],
      holoIds,
    };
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
              <span class="kp-clash-title">⚔️ ${st.is2P ? "P1 vs P2" : "5-ROLE"} $15 CLASH</span>
              <span class="kp-score-pill kill">${rightLabel}: ${p2Wins}</span>
            </div>

            <div class="kp-pair-list">
              ${BUDGET_ROLES.map((role, i) => {
                const row = st.clashRows[i];
                if (!row) {
                  return `<div class="kp-pair-row waiting"><span>${role.icon} ${role.label} (${role.stat.slice(0, 3)}) — CLASHING...</span></div>`;
                }
                const rowCls = row.winner === "p1" ? "prot-win" : row.winner === "p2" ? "kill-win" : "tie-row";
                const badgeCls = row.winner === "p1" ? "prot" : row.winner === "p2" ? "kill" : "tie";
                const badgeLbl =
                  row.winner === "tie"
                    ? `${role.icon} TIE`
                    : st.is2P
                    ? `${role.icon} ${row.winner === "p1" ? "P1" : "P2"}`
                    : `${role.icon} ${row.winner === "p1" ? "WIN" : "LOSS"}`;
                return `
                  <div class="kp-pair-row ${rowCls}">
                    <div class="kp-pair-side">
                      <div class="kp-pair-img${row.p1.char.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(row.p1.char)}</div>
                      <span class="kp-pair-name">$${row.p1.price} ${escapeHTML(row.p1.char.name)}</span>
                      <strong class="kp-pair-pts">${row.p1Score}</strong>
                    </div>
                    <span class="kp-pair-badge ${badgeCls}">${badgeLbl}</span>
                    <div class="kp-pair-side right">
                      <strong class="kp-pair-pts">${row.p2Score}</strong>
                      <span class="kp-pair-name">$${row.p2.price} ${escapeHTML(row.p2.char.name)}</span>
                      <div class="kp-pair-img${row.p2.char.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(row.p2.char)}</div>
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
    const fightBtnLabel = st.is2P
      ? isP2Turn
        ? `⚔️ FIGHT 5v5 ${canFight ? "!" : `(${filledCount}/5)`}`
        : `🔒 LOCK P1 ${canFight ? "!" : `(${filledCount}/5)`}`
      : `⚔️ FIGHT 5v5 ${canFight ? "!" : `(${filledCount}/5)`}`;

    this.host.stageMount.innerHTML = `
      <section class="extra-stage budget-role-stage" aria-label="$15 Dream Team 5-Role Draft">
        <div class="budget-hud">
          <div class="budget-wallet">
            <span class="wallet-label">${st.is2P ? (isP2Turn ? "🔴 P2" : "🔵 P1") : "BUDGET"}</span>
            <strong class="wallet-amt ${remaining === 0 ? "empty" : ""}">$${remaining}</strong>
            <span class="wallet-sub">/ $15 · PICK 1 PER ROLE (${filledCount}/5)</span>
          </div>
          <div class="budget-actions">
            ${
              !isP2Turn
                ? `<button type="button" id="budget2PToggle" class="comic-btn-sm ${st.is2P ? "primary" : ""}" aria-pressed="${st.is2P}">${st.is2P ? "👥 2P: ON" : "👥 2P"}</button>`
                : ""
            }
            <button type="button" id="budgetClearBtn" class="comic-btn-sm" ${filledCount === 0 ? "disabled" : ""}>CLEAR</button>
            ${!isP2Turn ? `<button type="button" id="budgetRerollBtn" class="comic-btn-sm">🎲 NEW BOARD</button>` : ""}
            <button type="button" id="budgetFightBtn" class="comic-btn-sm primary" ${canFight ? "" : "disabled"}>
              ${fightBtnLabel}
            </button>
          </div>
        </div>

        <div class="budget-role-board">
          ${BUDGET_ROLES.map((role, rIdx) => {
            const chosenCol = st.picks[rIdx];
            return `
              <div class="budget-role-row">
                <div class="budget-role-tag">
                  <span>${role.icon}</span>
                  <strong>${role.label}</strong>
                  <small>${role.stat.slice(0, 3)}</small>
                </div>
                <div class="budget-role-opts">
                  ${st.rows[rIdx]
                    .map((opt, colIdx) => {
                      const picked = chosenCol === colIdx;
                      const allowed = picked || this.canPickBudgetCell(st, rIdx, colIdx);
                      return `
                        <button
                          type="button"
                          class="budget-opt-btn tier-${opt.price} ${picked ? "picked" : ""} ${!allowed ? "dimmed" : ""}"
                          data-brow="${rIdx}"
                          data-bcol="${colIdx}"
                          aria-pressed="${picked}"
                          ${allowed ? "" : "disabled"}
                        >
                          <div class="bopt-img${opt.char.universe === "POKEMON" ? " poke-bg" : ""}">
                            ${portraitImgHTML(opt.char)}
                            <span class="bcard-price">$${opt.price}</span>
                            ${picked ? `<span class="bcard-check">✓</span>` : ""}
                          </div>
                          <div class="bopt-info">
                            <span class="bopt-name">${escapeHTML(opt.char.name)}</span>
                            <span class="bopt-stat">${role.stat.slice(0, 3)} ${opt.char.stats[role.stat]} · OVR ${opt.char.overall}</span>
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
        const rIdx = Number(btn.dataset.brow);
        const colIdx = Number(btn.dataset.bcol);
        if (st.picks[rIdx] === colIdx) {
          st.picks[rIdx] = null;
          this.host.sound.click();
        } else {
          if (!this.canPickBudgetCell(st, rIdx, colIdx)) return;
          st.picks[rIdx] = colIdx;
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
      this.host.sound.click();
      this.host.showToast(st.is2P ? "👥 2P Pass & Play ON — Player 1 drafts first!" : "🤖 Switched to VS CPU");
      this.renderBudget();
    });

    document.getElementById("budgetClearBtn")?.addEventListener("click", () => {
      st.picks = Array(5).fill(null);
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
      const p1Score = Math.round(p1.char.stats[role.stat] * 3 + p1.char.overall * 0.45);
      const p2Score = Math.round(p2.char.stats[role.stat] * 3 + p2.char.overall * 0.45);
      const winner: "p1" | "p2" | "tie" = p1Score > p2Score ? "p1" : p2Score > p1Score ? "p2" : "tie";

      st.clashRows.push({ role, p1, p2, p1Score, p2Score, winner });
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
    const rng = this.host.getRng("crew");
    const deck = drawDeck(s.selectedUniverses, 20, s.balancedMix, rng);
    const current = deck.pop()!;
    const holoIds = new Set<string>();
    if (this.host.rollHolo(current)) holoIds.add(current.id);

    this.crewState = {
      deck,
      slots: Array(6).fill(null),
      current,
      skipsLeft: 1,
      complete: false,
      justSlammed: -1,
      holoIds,
    };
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
      if (this.host.rollHolo(st.current)) st.holoIds.add(st.current.id);
      if (role.side === "threat" && st.slots[idx]!.overall >= 92) {
        this.host.showToast(`UH OH! ${st.slots[idx]!.name} is your ${role.label}!`);
      }
    }
    this.renderCrew();
  }

  private scoreCrew(st: CrewState): { allyScore: number; threatScore: number; survived: boolean } {
    let allyScore = 0;
    let threatScore = 0;
    st.slots.forEach((c, idx) => {
      if (!c) return;
      const role = CREW_ROLES[idx];
      const val = Math.round(c.overall * 0.55 + c.stats[role.stat] * 2.5);
      if (role.side === "ally") allyScore += val;
      else threatScore += Math.round(val * 1.92);
    });
    return { allyScore, threatScore, survived: allyScore >= threatScore };
  }

  private renderCrew(): void {
    const st = this.crewState;
    if (!st) return;

    const verdict = st.complete ? this.scoreCrew(st) : null;

    this.host.stageMount.innerHTML = `
      <section class="extra-stage crew-stage" aria-label="Survival Crew">
        <div class="crew-top-dock">
          ${
            st.complete && verdict
              ? `<div class="outcome-banner crew-verdict-banner">
                  <div class="outcome-word ${verdict.survived ? "" : "defeat"}">${verdict.survived ? "🛡️ YOU SURVIVED!" : "💀 YOU'RE COOKED!"}</div>
                  <div class="outcome-sub">CREW ${verdict.allyScore} vs THREATS ${verdict.threatScore}</div>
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
                  })}
                  <div class="crew-draw-meta">
                    <div class="action-ribbon">LOCK ${escapeHTML(st.current.name)} INTO A SURVIVAL ROLE!</div>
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
            const slam = st.justSlammed === idx ? "slam" : "";
            return `
              <button
                type="button"
                class="crew-slot-btn ${role.side} ${c ? "filled" : "open"} ${slam}"
                data-crew-slot="${idx}"
                ${c || st.complete ? "disabled" : ""}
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
                          <span>${role.stat.slice(0, 3)} ${c.stats[role.stat]} · OVR ${c.overall}</span>
                        </div>
                      </div>`
                    : `<div class="crew-empty-hint">TAP TO LOCK HERE · ${role.hint}</div>`
                }
              </button>`;
          }).join("")}
        </div>
      </section>
    `;

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-crew-slot]").forEach((btn) => {
      btn.addEventListener("click", () => this.lockCrewRole(Number(btn.dataset.crewSlot)));
    });
    document.getElementById("crewSkipBtn")?.addEventListener("click", () => {
      if (st.skipsLeft <= 0 || st.complete) return;
      st.skipsLeft--;
      st.current = st.deck.pop()!;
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
      statKey: "OVERALL",
      correctIdx: 0,
      streak: 0,
      lives: 3,
      timeLeftMs: 5000,
      answeredIdx: null,
      timedOut: false,
      gameOver: false,
      holoIds: new Set<string>(),
    };
    this.nextFraudQuestion();
  }

  private nextFraudQuestion(): void {
    const st = this.fraudState;
    if (!st) return;
    this.stopTimers();
    const s = this.host.getSettings();
    if (st.deck.length < 6) {
      st.deck = drawDeck(s.selectedUniverses, 60, s.balancedMix, Math.random);
    }

    let cards: Character[] = [];
    let prompt = "";
    let statKey: StatKey | "OVERALL" | "ALIGNMENT" = "OVERALL";
    let correctIdx = 0;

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
          statKey = "OVERALL";
          correctIdx = vals.indexOf(min);
          break;
        }
      } else if (modeRoll === 1) {
        const vals = sample.map((c) => c.overall);
        const max = Math.max(...vals);
        if (vals.filter((v) => v === max).length === 1) {
          cards = sample;
          prompt = "WHO HAS THE HIGHEST OVERALL?";
          statKey = "OVERALL";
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
          statKey = sk;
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
      statKey = "OVERALL";
    }

    cards.forEach((c) => {
      if (this.host.rollHolo(c)) st.holoIds.add(c.id);
    });

    st.cards = cards;
    st.prompt = prompt;
    st.statKey = statKey;
    st.correctIdx = correctIdx;
    st.timeLeftMs = 5000;
    st.answeredIdx = null;
    st.timedOut = false;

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
      const bar = document.getElementById("fraudFuseFill");
      const txt = document.getElementById("fraudFuseText");
      if (bar) bar.style.inlineSize = `${(st.timeLeftMs / 5000) * 100}%`;
      if (txt) txt.textContent = `${(st.timeLeftMs / 1000).toFixed(1)}s`;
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

    this.host.stageMount.innerHTML = `
      <section class="extra-stage fraud-stage" aria-label="Spot the Fraud">
        <div class="gauntlet-top">
          <span class="streak-badge">🔥 STREAK: ${st.streak}</span>
          <span class="streak-badge best">${hearts}</span>
          <span class="streak-badge best">🏆 BEST: ${best}</span>
        </div>

        <div class="arena-stat-banner fraud-prompt">${st.prompt}</div>

        <div class="fraud-fuse-wrap">
          <div class="fraud-fuse-track">
            <div id="fraudFuseFill" class="fraud-fuse-fill" style="inline-size:${(st.timeLeftMs / 5000) * 100}%"></div>
          </div>
          <span id="fraudFuseText" class="fraud-fuse-num">${(st.timeLeftMs / 1000).toFixed(1)}s</span>
        </div>

        <div class="fraud-grid">
          ${st.cards
            .map((c, idx) => {
              const val = st.statKey === "OVERALL" ? c.overall : st.statKey === "ALIGNMENT" ? c.alignment : c.stats[st.statKey];
              const isCorrect = idx === st.correctIdx;
              const isWrongPick = revealed && idx === st.answeredIdx && !isCorrect;
              const pill = revealed ? `${st.statKey === "OVERALL" ? "OVR" : st.statKey.slice(0, 3)} ${val}` : "";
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

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-fraud-idx]").forEach((btn) => {
      btn.addEventListener("click", () => this.handleFraudAnswer(Number(btn.dataset.fraudIdx)));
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
