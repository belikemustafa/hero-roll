import { STATS, drawDeck, type RngFn } from "../roster";
import type { AppSettings, Character, StatKey } from "../types";
import { escapeHTML, heroCardHTML, portraitImgHTML } from "../ui";

export interface ModeHost {
  stageMount: HTMLElement;
  getSettings: () => AppSettings;
  getRng: (salt: string) => RngFn;
  unlockCard: (c: Character) => boolean; // returns true if holo pull!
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
  recordHighScore: (key: "hiloBest" | "fraudBest", score: number) => number;
  getRecord: (key: "hiloBest" | "fraudBest") => number;
  shareScore: (text: string) => void;
}

const STAT_KEYS: StatKey[] = ["STRENGTH", "SPEED", "MAGIC", "COMBAT", "TECH", "INTELLIGENCE", "POWER"];

// =========================================================================
// 1) $15 DREAM TEAM (BUDGET DRAFT vs 3-BOSS RAID)
// =========================================================================
interface BudgetItem {
  char: Character;
  price: number; // 5..1
}

interface BudgetState {
  items: BudgetItem[];
  pickedIds: string[];
  bosses: Character[];
  raidPhase: "draft" | "fighting" | "done";
  raidStep: number; // 0..2
  raidResults: Array<{ boss: Character; teamPower: number; bossPower: number; won: boolean }>;
  holoIds: Set<string>;
}

// =========================================================================
// 2) 8-FIGHTER KNOCKOUT BRACKET
// =========================================================================
interface BracketMatch {
  a: Character;
  b: Character;
  stat: StatKey;
  winner: Character | null;
  aVal: number;
  bVal: number;
}

interface BracketState {
  fighters: Character[]; // 8
  pickedChampId: string | null;
  round: 0 | 1 | 2 | 3; // 0=pick champ, 1=QF done, 2=SF done, 3=Final done
  qf: BracketMatch[];
  sf: BracketMatch[];
  final: BracketMatch | null;
  holoIds: Set<string>;
}

// =========================================================================
// 3) HIGHER OR LOWER (STAT STREAK)
// =========================================================================
interface HiLoState {
  deck: Character[];
  left: Character;
  right: Character;
  stat: StatKey;
  streak: number;
  revealed: boolean;
  gameOver: boolean;
  lastCorrect: boolean;
  holoIds: Set<string>;
}

// =========================================================================
// 4) SURVIVAL CREW (6 VIRAL ROLES)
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
  slots: (Character | null)[]; // 6
  current: Character;
  skipsLeft: number;
  complete: boolean;
  justSlammed: number;
  holoIds: Set<string>;
}

// =========================================================================
// 5) SPOT THE FRAUD (ODD ONE OUT · 5s TIMER)
// =========================================================================
interface FraudState {
  deck: Character[];
  cards: Character[]; // 4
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
  private bracketState: BracketState | null = null;
  private hiloState: HiLoState | null = null;
  private crewState: CrewState | null = null;
  private fraudState: FraudState | null = null;
  private fraudTimer: number | null = null;
  private raidTimer: number | null = null;

  constructor(host: ModeHost) {
    this.host = host;
  }

  stopTimers(): void {
    if (this.fraudTimer !== null) {
      window.clearInterval(this.fraudTimer);
      this.fraudTimer = null;
    }
    if (this.raidTimer !== null) {
      window.clearTimeout(this.raidTimer);
      this.raidTimer = null;
    }
  }

  resetAll(): void {
    this.stopTimers();
    this.budgetState = null;
    this.bracketState = null;
    this.hiloState = null;
    this.crewState = null;
    this.fraudState = null;
  }

  // =======================================================================
  // MODE: $15 DREAM TEAM
  // =======================================================================
  startBudget(forceNew = false): void {
    this.stopTimers();
    if (!forceNew && this.budgetState) {
      this.renderBudget();
      return;
    }
    const s = this.host.getSettings();
    const rng = this.host.getRng("budget");
    const pool = drawDeck(s.selectedUniverses, 40, s.balancedMix, rng);
    const sorted = [...pool].sort((a, b) => b.overall - a.overall);
    // Pick 3 mythic raid bosses from top tier, then 15 fighters distributed across $5..$1
    const bosses = [sorted[6], sorted[3], sorted[0]].filter(Boolean);
    const bossIds = new Set(bosses.map((b) => b.id));
    const fighters = sorted.filter((c) => !bossIds.has(c.id)).slice(0, 15);
    const prices = [5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1];
    const items: BudgetItem[] = fighters.map((char, idx) => ({ char, price: prices[idx] ?? 1 }));
    const holoIds = new Set<string>();
    items.forEach((it) => {
      if (this.host.unlockCard(it.char)) holoIds.add(it.char.id);
    });
    bosses.forEach((b) => this.host.unlockCard(b));

    this.budgetState = {
      items,
      pickedIds: [],
      bosses,
      raidPhase: "draft",
      raidStep: 0,
      raidResults: [],
      holoIds,
    };
    this.renderBudget();
  }

  private renderBudget(): void {
    const st = this.budgetState;
    if (!st) return;

    const spent = st.pickedIds.reduce((sum, id) => {
      const it = st.items.find((x) => x.char.id === id);
      return sum + (it?.price ?? 0);
    }, 0);
    const remaining = 15 - spent;

    if (st.raidPhase !== "draft") {
      const wins = st.raidResults.filter((r) => r.won).length;
      const pickedChars = st.pickedIds
        .map((id) => st.items.find((x) => x.char.id === id)?.char)
        .filter((x): x is Character => Boolean(x));

      this.host.stageMount.innerHTML = `
        <section class="extra-stage budget-raid-stage" aria-label="$15 Dream Team Boss Raid">
          <div class="extra-top-bar">
            <span class="mode-pill-tag">💰 YOUR $${spent} DREAM TEAM (${pickedChars.length} FIGHTERS)</span>
            <span class="mode-pill-tag ${wins >= 2 ? "win" : "lose"}">RAID SCORE: ${wins} / 3</span>
          </div>

          <div class="raid-squad-strip">
            ${pickedChars
              .map((c) => heroCardHTML(c, { size: "sm", isHolo: st.holoIds.has(c.id), topRightPill: `${c.overall}` }))
              .join("")}
          </div>

          <div class="raid-boss-grid">
            ${st.bosses
              .map((boss, i) => {
                const res = st.raidResults[i];
                const stateCls = !res ? "pending" : res.won ? "won" : "lost";
                return `
                  <div class="raid-boss-card ${stateCls}">
                    <div class="raid-boss-label">BOSS ${i + 1}${i === 2 ? " · MYTHIC" : ""}</div>
                    ${heroCardHTML(boss, {
                      size: "sm",
                      topRightPill: res ? `${res.bossPower}` : `OVR ${boss.overall}`,
                    })}
                    <div class="raid-verdict ${stateCls}">
                      ${res ? (res.won ? `💥 KO! (${res.teamPower} vs ${res.bossPower})` : `💀 WIPED (${res.teamPower} vs ${res.bossPower})`) : "WAITING..."}
                    </div>
                  </div>`;
              })
              .join("")}
          </div>

          ${
            st.raidPhase === "done"
              ? `<div class="extra-outcome-row">
                  <div class="extra-verdict-text ${wins >= 2 ? "win" : "lose"}">${wins === 3 ? "🏆 FLAWLESS RAID CLEAR!" : wins === 2 ? "⚡ RAID CLEARED (2/3)!" : "💀 BOSSES CRUSHED YOUR SQUAD!"}</div>
                  <div class="extra-btn-row">
                    <button type="button" id="budgetShareBtn" class="comic-cta secondary">📋 COPY SCORE</button>
                    <button type="button" id="budgetAgainBtn" class="comic-cta">↻ NEW $15 DRAFT</button>
                  </div>
                </div>`
              : `<div class="action-ribbon">⚔️ CLASHING AGAINST BOSS ${Math.min(3, st.raidResults.length + 1)}...</div>`
          }
        </section>
      `;

      document.getElementById("budgetAgainBtn")?.addEventListener("click", () => {
        this.host.sound.reroll();
        this.startBudget(true);
      });
      document.getElementById("budgetShareBtn")?.addEventListener("click", () => {
        const names = pickedChars.map((c) => c.name).join(", ");
        this.host.shareScore(`HERO ROLL 💰 $15 Dream Team: ${wins}/3 Bosses Defeated! Squad ($${spent}): ${names}`);
      });
      return;
    }

    const canFight = st.pickedIds.length >= 3;
    this.host.stageMount.innerHTML = `
      <section class="extra-stage budget-stage" aria-label="$15 Dream Team Draft">
        <div class="budget-hud">
          <div class="budget-wallet">
            <span class="wallet-label">BUDGET LEFT</span>
            <strong class="wallet-amt ${remaining === 0 ? "empty" : ""}">$${remaining}</strong>
            <span class="wallet-sub">/ $15 · ${st.pickedIds.length}/5 PICKS</span>
          </div>
          <div class="budget-actions">
            <button type="button" id="budgetClearBtn" class="comic-btn-sm" ${st.pickedIds.length === 0 ? "disabled" : ""}>CLEAR</button>
            <button type="button" id="budgetRerollBtn" class="comic-btn-sm">🎲 NEW GRID</button>
            <button type="button" id="budgetFightBtn" class="comic-btn-sm primary" ${canFight ? "" : "disabled"}>
              ⚔️ FIGHT 3 BOSSES ${canFight ? "" : "(MIN 3)"}
            </button>
          </div>
        </div>

        <div class="budget-grid">
          ${st.items
            .map((it) => {
              const picked = st.pickedIds.includes(it.char.id);
              const tooExpensive = !picked && (it.price > remaining || st.pickedIds.length >= 5);
              return `
                <button
                  type="button"
                  class="budget-card-btn tier-${it.price} ${picked ? "picked" : ""} ${tooExpensive ? "dimmed" : ""}"
                  data-budget-id="${it.char.id}"
                  aria-pressed="${picked}"
                  ${tooExpensive ? "disabled" : ""}
                >
                  <div class="bcard-art${it.char.universe === "POKEMON" ? " poke-bg" : ""}">
                    ${portraitImgHTML(it.char)}
                    <span class="bcard-price">$${it.price}</span>
                    ${picked ? `<span class="bcard-check">✓</span>` : ""}
                  </div>
                  <div class="bcard-name">${escapeHTML(it.char.name)}</div>
                </button>`;
            })
            .join("")}
        </div>
      </section>
    `;

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-budget-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.budgetId!;
        const idx = st.pickedIds.indexOf(id);
        if (idx >= 0) {
          st.pickedIds.splice(idx, 1);
          this.host.sound.click();
        } else {
          const it = st.items.find((x) => x.char.id === id);
          if (!it || it.price > remaining || st.pickedIds.length >= 5) return;
          st.pickedIds.push(id);
          this.host.sound.lock(it.price >= 4);
        }
        this.renderBudget();
      });
    });

    document.getElementById("budgetClearBtn")?.addEventListener("click", () => {
      st.pickedIds = [];
      this.host.sound.click();
      this.renderBudget();
    });
    document.getElementById("budgetRerollBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startBudget(true);
    });
    document.getElementById("budgetFightBtn")?.addEventListener("click", () => this.runBudgetRaid());
  }

  private runBudgetRaid(): void {
    const st = this.budgetState;
    if (!st || st.pickedIds.length < 3) return;
    st.raidPhase = "fighting";
    st.raidResults = [];
    this.host.sound.click();
    this.renderBudget();

    const picked = st.pickedIds
      .map((id) => st.items.find((x) => x.char.id === id)?.char)
      .filter((x): x is Character => Boolean(x));

    const avgOvr = picked.reduce((s, c) => s + c.overall, 0) / picked.length;
    const sumTop = picked.reduce((s, c) => s + c.overall, 0);
    // Team raid score scales nicely with squad synergy & quality
    const baseTeamScore = Math.round(sumTop * 0.42 + avgOvr * 0.65);

    const stepRaid = (i: number) => {
      if (!this.budgetState || this.budgetState !== st) return;
      const boss = st.bosses[i];
      const bossScale = i === 0 ? 1.55 : i === 1 ? 1.82 : 2.08;
      const bossPower = Math.round(boss.overall * bossScale);
      const teamPower = baseTeamScore + (i === 0 ? 14 : i === 1 ? 6 : 0);
      const won = teamPower >= bossPower;
      st.raidResults.push({ boss, teamPower, bossPower, won });
      this.host.fx.shake(!won);
      if (won) this.host.sound.lock(true);
      else this.host.sound.tick(i);
      this.renderBudget();

      if (i < 2) {
        this.raidTimer = window.setTimeout(() => stepRaid(i + 1), 650);
      } else {
        st.raidPhase = "done";
        const wins = st.raidResults.filter((r) => r.won).length;
        if (wins >= 2) {
          this.host.sound.victory();
          this.host.fx.confetti();
        } else {
          this.host.sound.defeat();
        }
        this.renderBudget();
      }
    };

    this.raidTimer = window.setTimeout(() => stepRaid(0), 350);
  }

  // =======================================================================
  // MODE: 8-FIGHTER KNOCKOUT BRACKET
  // =======================================================================
  startBracket(forceNew = false): void {
    this.stopTimers();
    if (!forceNew && this.bracketState) {
      this.renderBracket();
      return;
    }
    const s = this.host.getSettings();
    const rng = this.host.getRng("bracket");
    const fighters = drawDeck(s.selectedUniverses, 8, s.balancedMix, rng);
    const holoIds = new Set<string>();
    fighters.forEach((f) => {
      if (this.host.unlockCard(f)) holoIds.add(f.id);
    });

    const pickStat = () => STAT_KEYS[Math.floor(rng() * STAT_KEYS.length)];
    const qf: BracketMatch[] = [0, 2, 4, 6].map((idx) => ({
      a: fighters[idx],
      b: fighters[idx + 1],
      stat: pickStat(),
      winner: null,
      aVal: 0,
      bVal: 0,
    }));

    this.bracketState = {
      fighters,
      pickedChampId: null,
      round: 0,
      qf,
      sf: [],
      final: null,
      holoIds,
    };
    this.renderBracket();
  }

  private resolveMatch(m: BracketMatch): Character {
    m.aVal = m.a.stats[m.stat];
    m.bVal = m.b.stats[m.stat];
    if (m.aVal !== m.bVal) {
      m.winner = m.aVal > m.bVal ? m.a : m.b;
    } else {
      m.winner = m.a.overall >= m.b.overall ? m.a : m.b;
    }
    return m.winner;
  }

  private advanceBracketRound(): void {
    const st = this.bracketState;
    if (!st || !st.pickedChampId) return;
    const rng = this.host.getRng(`bracket-r${st.round}`);
    const pickStat = () => STAT_KEYS[Math.floor(rng() * STAT_KEYS.length)];

    if (st.round === 0) {
      const qfWinners = st.qf.map((m) => this.resolveMatch(m));
      st.sf = [
        { a: qfWinners[0], b: qfWinners[1], stat: pickStat(), winner: null, aVal: 0, bVal: 0 },
        { a: qfWinners[2], b: qfWinners[3], stat: pickStat(), winner: null, aVal: 0, bVal: 0 },
      ];
      st.round = 1;
      this.host.sound.lock(true);
      this.host.fx.shake(false);
    } else if (st.round === 1) {
      const sfWinners = st.sf.map((m) => this.resolveMatch(m));
      st.final = { a: sfWinners[0], b: sfWinners[1], stat: pickStat(), winner: null, aVal: 0, bVal: 0 };
      st.round = 2;
      this.host.sound.lock(true);
      this.host.fx.shake(true);
    } else if (st.round === 2 && st.final) {
      const champ = this.resolveMatch(st.final);
      st.round = 3;
      if (champ.id === st.pickedChampId) {
        this.host.sound.victory();
        this.host.fx.confetti();
        this.host.showFlashBanner(`🏆 ${champ.name} WINS!`);
      } else {
        this.host.sound.defeat();
        this.host.fx.shake(true);
      }
    }
    this.renderBracket();
  }

  private renderBracket(): void {
    const st = this.bracketState;
    if (!st) return;

    const champ = st.final?.winner ?? null;
    const pickedFighter = st.fighters.find((f) => f.id === st.pickedChampId);
    const roundTitle =
      st.round === 0
        ? st.pickedChampId
          ? `CHAMPION PICKED: ${pickedFighter?.name} — READY FOR QUARTERFINALS!`
          : "TAP ANY OF THE 8 FIGHTERS TO BACK AS YOUR CHAMPION!"
        : st.round === 1
        ? "QUARTERFINALS COMPLETE — READY FOR SEMIFINALS!"
        : st.round === 2
        ? "SEMIFINALS COMPLETE — CHAMPIONSHIP FINAL!"
        : champ?.id === st.pickedChampId
        ? `🏆 YOUR PICK ${champ?.name} WON THE TOURNAMENT!`
        : `💥 UPSET! ${champ?.name} WON THE TOURNAMENT!`;

    const renderMatchCard = (m: BracketMatch, label: string) => {
      const statDef = STATS.find((x) => x.key === m.stat)!;
      const renderSide = (c: Character, val: number) => {
        const isChampPick = c.id === st.pickedChampId;
        const isWin = m.winner?.id === c.id;
        const isLose = m.winner !== null && m.winner.id !== c.id;
        const clickable = st.round === 0;
        return `
          <button
            type="button"
            class="brk-fighter ${isChampPick ? "backed" : ""} ${isWin ? "won" : ""} ${isLose ? "lost" : ""}"
            data-brk-pick="${c.id}"
            ${clickable ? "" : "disabled"}
          >
            <div class="brk-thumb${c.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(c)}</div>
            <div class="brk-info">
              <span class="brk-name">${escapeHTML(c.name)}</span>
              <span class="brk-sub">${isChampPick ? "⭐ YOUR PICK" : c.universe}</span>
            </div>
            ${m.winner ? `<span class="brk-val ${isWin ? "win" : ""}">${val}</span>` : ""}
          </button>`;
      };
      return `
        <div class="brk-match">
          <div class="brk-match-head">
            <span>${label}</span>
            <span class="brk-stat" style="color:${statDef.color}">${statDef.short}</span>
          </div>
          ${renderSide(m.a, m.aVal)}
          ${renderSide(m.b, m.bVal)}
        </div>`;
    };

    const nextBtnLabel =
      st.round === 0
        ? "⚔️ FIGHT QUARTERFINALS"
        : st.round === 1
        ? "🔥 FIGHT SEMIFINALS"
        : st.round === 2
        ? "🏆 FIGHT CHAMPIONSHIP FINAL"
        : "";

    this.host.stageMount.innerHTML = `
      <section class="extra-stage bracket-stage" aria-label="8-Fighter Knockout Bracket">
        <div class="action-ribbon bracket-ribbon">${roundTitle}</div>

        <div class="bracket-cols">
          <div class="brk-col">
            <div class="brk-col-title">QUARTERFINALS</div>
            ${st.qf.map((m, i) => renderMatchCard(m, `QF ${i + 1}`)).join("")}
          </div>
          <div class="brk-col">
            <div class="brk-col-title">SEMIFINALS</div>
            ${
              st.sf.length
                ? st.sf.map((m, i) => renderMatchCard(m, `SF ${i + 1}`)).join("")
                : `<div class="brk-placeholder">Fight Quarterfinals to unlock Semis!</div>`
            }
          </div>
          <div class="brk-col">
            <div class="brk-col-title">FINAL</div>
            ${
              st.final
                ? `${renderMatchCard(st.final, "🏆 FINAL")}
                   ${
                     champ
                       ? `<div class="brk-champ-wrap">${heroCardHTML(champ, {
                           size: "sm",
                           isHolo: st.holoIds.has(champ.id),
                           topRightPill: "🏆 CHAMP",
                         })}</div>`
                       : ""
                   }`
                : `<div class="brk-placeholder">Finalists clash here!</div>`
            }
          </div>
        </div>

        <div class="extra-btn-row">
          ${
            st.round < 3
              ? `<button type="button" id="brkFightBtn" class="comic-cta" ${st.pickedChampId ? "" : "disabled"}>${nextBtnLabel}</button>`
              : `<button type="button" id="brkShareBtn" class="comic-cta secondary">📋 COPY RESULT</button>
                 <button type="button" id="brkAgainBtn" class="comic-cta">↻ NEW BRACKET</button>`
          }
          ${st.round < 3 ? `<button type="button" id="brkRerollBtn" class="comic-cta secondary">🎲 NEW 8</button>` : ""}
        </div>
      </section>
    `;

    this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-brk-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (st.round !== 0) return;
        st.pickedChampId = btn.dataset.brkPick!;
        this.host.sound.lock(false);
        this.renderBracket();
      });
    });

    document.getElementById("brkFightBtn")?.addEventListener("click", () => this.advanceBracketRound());
    document.getElementById("brkRerollBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startBracket(true);
    });
    document.getElementById("brkAgainBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startBracket(true);
    });
    document.getElementById("brkShareBtn")?.addEventListener("click", () => {
      const won = champ?.id === st.pickedChampId;
      this.host.shareScore(
        `HERO ROLL 🏅 8-Man Bracket: ${champ?.name} took the crown! My pick (${pickedFighter?.name}) ${won ? "WON 🏆" : "got upset 💥"}`
      );
    });
  }

  // =======================================================================
  // MODE: HIGHER OR LOWER (STAT STREAK)
  // =======================================================================
  startHiLo(forceNew = false): void {
    this.stopTimers();
    if (!forceNew && this.hiloState) {
      this.renderHiLo();
      return;
    }
    const s = this.host.getSettings();
    const rng = this.host.getRng("hilo");
    const deck = drawDeck(s.selectedUniverses, 60, s.balancedMix, rng);
    const left = deck.pop()!;
    const right = deck.pop()!;
    const stat = STAT_KEYS[Math.floor(rng() * STAT_KEYS.length)];
    const holoIds = new Set<string>();
    if (this.host.unlockCard(left)) holoIds.add(left.id);
    if (this.host.unlockCard(right)) holoIds.add(right.id);

    this.hiloState = {
      deck,
      left,
      right,
      stat,
      streak: 0,
      revealed: false,
      gameOver: false,
      lastCorrect: false,
      holoIds,
    };
    this.renderHiLo();
  }

  private guessHiLo(dir: "higher" | "lower"): void {
    const st = this.hiloState;
    if (!st || st.revealed || st.gameOver) return;

    const lv = st.left.stats[st.stat];
    const rv = st.right.stats[st.stat];
    const correct = dir === "higher" ? rv >= lv : rv <= lv;
    st.revealed = true;
    st.lastCorrect = correct;

    if (correct) {
      st.streak++;
      this.host.recordHighScore("hiloBest", st.streak);
      this.host.sound.lock(st.streak % 5 === 0);
      this.host.fx.boostSpeed(0.08);
      this.host.fx.burst(window.innerWidth * 0.65, window.innerHeight * 0.45, "#4ade80", 24);
      this.host.fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.36, st.streak >= 5 ? `🔥 STREAK x${st.streak}!` : "POW! CORRECT!", "#4ade80", `${rv} vs ${lv}`);
      this.renderHiLo();

      this.raidTimer = window.setTimeout(() => {
        if (!this.hiloState || this.hiloState !== st) return;
        const s = this.host.getSettings();
        if (st.deck.length < 3) {
          st.deck = drawDeck(s.selectedUniverses, 50, s.balancedMix, Math.random, new Set([st.right.id]));
        }
        st.left = st.right;
        st.right = st.deck.pop()!;
        if (this.host.unlockCard(st.right)) st.holoIds.add(st.right.id);
        st.stat = STAT_KEYS[Math.floor(Math.random() * STAT_KEYS.length)];
        st.revealed = false;
        this.renderHiLo();
      }, 950);
    } else {
      st.gameOver = true;
      this.host.sound.defeat();
      this.host.fx.shake(true);
      this.host.fx.popWord(window.innerWidth * 0.5, window.innerHeight * 0.36, "KO! WRONG!", "#ef4444", `${rv} vs ${lv}`);
      this.renderHiLo();
    }
  }

  private renderHiLo(): void {
    const st = this.hiloState;
    if (!st) return;

    const statDef = STATS.find((x) => x.key === st.stat)!;
    const lv = st.left.stats[st.stat];
    const rv = st.right.stats[st.stat];
    const best = this.host.getRecord("hiloBest");

    this.host.stageMount.innerHTML = `
      <section class="extra-stage hilo-stage" aria-label="Higher or Lower Stat Streak">
        <div class="gauntlet-top">
          <span class="streak-badge">🔥 STREAK: ${st.streak}</span>
          <span class="streak-badge best">🏆 BEST: ${best}</span>
        </div>

        <div class="arena-stat-banner" style="background:${statDef.color};color:#09090b">
          WHO HAS HIGHER ${statDef.label}?
        </div>

        <div class="hilo-arena">
          <div class="hilo-side">
            ${heroCardHTML(st.left, {
              size: "xl",
              isHolo: st.holoIds.has(st.left.id),
              topRightPill: `${statDef.short} ${lv}`,
            })}
            <div class="hilo-big-num">${lv}</div>
          </div>

          <div class="gauntlet-vs">VS</div>

          <div class="hilo-side">
            ${heroCardHTML(st.right, {
              size: "xl",
              isHolo: st.holoIds.has(st.right.id),
              extraClass: st.revealed ? (st.lastCorrect ? "winner-glow" : "loser-dim") : "",
              topRightPill: st.revealed ? `${statDef.short} ${rv}` : `${statDef.short} ?`,
            })}
            <div class="hilo-big-num ${st.revealed ? (st.lastCorrect ? "win" : "lose") : "mystery"}">
              ${st.revealed ? rv : "?"}
            </div>
          </div>
        </div>

        ${
          st.gameOver
            ? `<div class="extra-btn-row">
                <button type="button" id="hiloShareBtn" class="comic-cta secondary">📋 COPY STREAK (${st.streak})</button>
                <button type="button" id="hiloAgainBtn" class="comic-cta">↻ PLAY AGAIN</button>
              </div>`
            : `<div class="hilo-controls">
                <button type="button" id="hiloHighBtn" class="comic-cta hilo-up" ${st.revealed ? "disabled" : ""}>▲ HIGHER OR EQUAL</button>
                <button type="button" id="hiloLowBtn" class="comic-cta hilo-down" ${st.revealed ? "disabled" : ""}>▼ LOWER OR EQUAL</button>
              </div>`
        }
      </section>
    `;

    document.getElementById("hiloHighBtn")?.addEventListener("click", () => this.guessHiLo("higher"));
    document.getElementById("hiloLowBtn")?.addEventListener("click", () => this.guessHiLo("lower"));
    document.getElementById("hiloAgainBtn")?.addEventListener("click", () => {
      this.host.sound.reroll();
      this.startHiLo(true);
    });
    document.getElementById("hiloShareBtn")?.addEventListener("click", () => {
      this.host.shareScore(`HERO ROLL 📈 Higher or Lower Streak: ${st.streak} (Best: ${best})!`);
    });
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
    if (this.host.unlockCard(current)) holoIds.add(current.id);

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

    const allFilled = st.slots.every(Boolean);
    if (allFilled) {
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
      if (this.host.unlockCard(st.current)) st.holoIds.add(st.current.id);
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
      else threatScore += Math.round(val * 1.92); // 2 threats vs 4 allies balanced head-to-head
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
      if (this.host.unlockCard(st.current)) st.holoIds.add(st.current.id);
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

    // Pick 4 cards with a clear unique winner/loser for the chosen prompt!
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
        // Lowest Overall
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
        // Highest Overall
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
        // Highest or Lowest specific stat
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
      if (this.host.unlockCard(c)) st.holoIds.add(c.id);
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
      this.host.recordHighScore("fraudBest", st.streak);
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
      this.raidTimer = window.setTimeout(() => {
        if (this.fraudState === st && !st.gameOver) this.nextFraudQuestion();
      }, 1150);
    }
  }

  private renderFraud(): void {
    const st = this.fraudState;
    if (!st) return;

    const best = this.host.getRecord("fraudBest");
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
                    isHolo: st.holoIds.has(c.id),
                    topRightPill: pill,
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
