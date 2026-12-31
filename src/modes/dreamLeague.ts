import { getPokemonMatchup } from "../pokemonTypes";
import { drawDeck, getPool, type RngFn } from "../roster";
import {
  isPokemonOnly,
  type AppSettings,
  type Character,
  type PokeStatKey,
  type StatKey,
} from "../types";
import { escapeHTML, getCardTier, heroCardHTML, portraitImgHTML, updatePortraitImgEl, updateUniBadgeEl } from "../ui";

export interface LeagueHost {
  stageMount: HTMLElement;
  getSettings: () => AppSettings;
  getRng: (salt: string) => RngFn;
  rollHolo: (c: Character) => boolean;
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
  shareScore: (text: string) => void;
}

interface LeagueRoleDef {
  key: string;
  icon: string;
  label: string;
  stat: StatKey;
  statLabel: string;
  pokeIcon: string;
  pokeLabel: string;
  pokeStat: PokeStatKey;
  pokeStatLabel: string;
  color: string;
}

const LEAGUE_ROLES: LeagueRoleDef[] = [
  {
    key: "captain",
    icon: "👑",
    label: "CAPTAIN",
    stat: "INTELLIGENCE",
    statLabel: "INTELLIGENCE",
    pokeIcon: "❤️",
    pokeLabel: "TANK",
    pokeStat: "hp",
    pokeStatLabel: "HP",
    color: "#4ade80",
  },
  {
    key: "heavy",
    icon: "💪",
    label: "HEAVY HITTER",
    stat: "STRENGTH",
    statLabel: "STRENGTH",
    pokeIcon: "⚔️",
    pokeLabel: "SWEEPER",
    pokeStat: "atk",
    pokeStatLabel: "ATTACK",
    color: "#f59e0b",
  },
  {
    key: "speed",
    icon: "⚡",
    label: "SPEEDSTER",
    stat: "SPEED",
    statLabel: "SPEED",
    pokeIcon: "🛡️",
    pokeLabel: "WALL",
    pokeStat: "def",
    pokeStatLabel: "DEFENSE",
    color: "#38bdf8",
  },
  {
    key: "mystic",
    icon: "✨",
    label: "MYSTIC",
    stat: "MAGIC",
    statLabel: "MAGIC",
    pokeIcon: "✨",
    pokeLabel: "SP. ATTACKER",
    pokeStat: "spa",
    pokeStatLabel: "SP. ATK",
    color: "#c084fc",
  },
  {
    key: "brawler",
    icon: "🥊",
    label: "BRAWLER",
    stat: "COMBAT",
    statLabel: "COMBAT",
    pokeIcon: "💎",
    pokeLabel: "SP. WALL",
    pokeStat: "spd",
    pokeStatLabel: "SP. DEF",
    color: "#f97316",
  },
  {
    key: "finisher",
    icon: "🔥",
    label: "FINISHER",
    stat: "POWER",
    statLabel: "POWER",
    pokeIcon: "⚡",
    pokeLabel: "SPEEDSTER",
    pokeStat: "spe",
    pokeStatLabel: "SPEED",
    color: "#f43f5e",
  },
];

const TEAM_COLORS = [
  { dot: "🔵", hex: "#38bdf8", name: "PLAYER 1" },
  { dot: "🔴", hex: "#f43f5e", name: "PLAYER 2" },
  { dot: "🟢", hex: "#4ade80", name: "PLAYER 3" },
  { dot: "🟡", hex: "#facc15", name: "PLAYER 4" },
];

const CPU_NAMES = ["CPU TITANS", "CPU VIPERS", "CPU PHANTOMS", "CPU LEGENDS"];

interface LeagueTeam {
  id: number;
  name: string;
  dot: string;
  color: string;
  isCpu: boolean;
  slots: (Character | null)[];
  played: number;
  wins: number;
  draws: number;
  losses: number;
  rolesWon: number;
  rolesLost: number;
  totalPower: number;
  points: number;
}

interface LeagueClashRow {
  roleIdx: number;
  homeChar: Character;
  awayChar: Character;
  homeScore: number;
  awayScore: number;
  homeEff: string;
  homeTone: string;
  awayEff: string;
  awayTone: string;
  winner: "home" | "away" | "tie";
}

interface LeagueMatch {
  matchNum: number;
  round: number;
  homeId: number;
  awayId: number;
  rows: LeagueClashRow[];
  homeGoals: number;
  awayGoals: number;
  homePower: number;
  awayPower: number;
  done: boolean;
}

interface LeagueState {
  pokeMode: boolean;
  phase: "setup" | "draft" | "handoff" | "live" | "finished";
  humanCount: 1 | 2 | 3 | 4;
  fillWithCpu: boolean;
  customNames: string[];
  teams: LeagueTeam[];
  draftTeamIdx: number;
  deck: Character[];
  current: Character | null;
  rerollsLeft: number;
  spinning: boolean;
  justSlammedIdx: number;
  fixtures: LeagueMatch[];
  liveMatchIdx: number;
  liveRoleStep: number;
  matchBetweenPause: boolean;
  fastMode: boolean;
}

export class DreamLeagueController {
  private host: LeagueHost;
  private state: LeagueState | null = null;
  private spinTimer: number | null = null;
  private matchTimer: number | null = null;

  constructor(host: LeagueHost) {
    this.host = host;
  }

  stopTimers(): void {
    if (this.spinTimer !== null) {
      window.clearTimeout(this.spinTimer);
      this.spinTimer = null;
    }
    if (this.matchTimer !== null) {
      window.clearTimeout(this.matchTimer);
      this.matchTimer = null;
    }
  }

  reset(): void {
    this.stopTimers();
    this.state = null;
  }

  start(forceNew = false): void {
    this.stopTimers();
    if (!forceNew && this.state) {
      this.render();
      if (this.state.phase === "live") this.scheduleLiveStep(450);
      return;
    }
    const prevHumans = this.state?.humanCount ?? 2;
    const prevFill = this.state?.fillWithCpu ?? true;
    const prevNames = this.state?.customNames ?? TEAM_COLORS.map((t) => t.name);
    const s = this.host.getSettings();
    this.state = {
      pokeMode: isPokemonOnly(s.selectedUniverses),
      phase: "setup",
      humanCount: prevHumans,
      fillWithCpu: prevHumans === 1 ? true : prevHumans === 4 ? false : prevFill,
      customNames: [...prevNames],
      teams: [],
      draftTeamIdx: 0,
      deck: [],
      current: null,
      rerollsLeft: 5,
      spinning: false,
      justSlammedIdx: -1,
      fixtures: [],
      liveMatchIdx: 0,
      liveRoleStep: 0,
      matchBetweenPause: false,
      fastMode: false,
    };
    this.render();
  }

  private getEffectiveTotalTeams(st: LeagueState): number {
    if (st.humanCount === 1) return 4;
    if (st.humanCount === 4) return 4;
    return st.fillWithCpu ? 4 : st.humanCount;
  }

  private beginDraft(): void {
    const st = this.state;
    if (!st) return;
    const s = this.host.getSettings();
    st.pokeMode = isPokemonOnly(s.selectedUniverses);
    const totalTeams = this.getEffectiveTotalTeams(st);
    const rng = this.host.getRng("dreamleague");

    st.teams = Array.from({ length: totalTeams }, (_, i) => {
      const isCpu = i >= st.humanCount;
      const meta = TEAM_COLORS[i];
      const cleanedName = (st.customNames[i] ?? "").trim().toUpperCase().slice(0, 14);
      return {
        id: i,
        name: isCpu ? CPU_NAMES[i] : cleanedName || meta.name,
        dot: isCpu ? "🤖" : meta.dot,
        color: meta.hex,
        isCpu,
        slots: Array(6).fill(null),
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        rolesWon: 0,
        rolesLost: 0,
        totalPower: 0,
        points: 0,
      };
    });

    st.deck = drawDeck(s.selectedUniverses, 120, s.balancedMix, rng);
    st.draftTeamIdx = 0;
    st.phase = "draft";
    st.rerollsLeft = 5;
    st.justSlammedIdx = -1;
    st.current = this.drawNextCardForTeam(st, st.teams[0]);
    this.spinCurrentCard(false);
  }

  private drawNextCardForTeam(st: LeagueState, team: LeagueTeam): Character {
    const usedInTeam = new Set(team.slots.filter(Boolean).map((c) => c!.id));
    if (st.current) usedInTeam.add(st.current.id);
    const s = this.host.getSettings();

    while (st.deck.length > 0) {
      const cand = st.deck.pop()!;
      if (!usedInTeam.has(cand.id)) {
        this.host.rollHolo(cand);
        return cand;
      }
    }
    st.deck = drawDeck(s.selectedUniverses, 80, s.balancedMix, Math.random, usedInTeam);
    const picked = st.deck.pop() ?? getPool(s.selectedUniverses)[0];
    this.host.rollHolo(picked);
    return picked;
  }

  private spinCurrentCard(animate = true): void {
    const st = this.state;
    if (!st || !st.current) return;
    if (this.spinTimer !== null) {
      window.clearTimeout(this.spinTimer);
      this.spinTimer = null;
    }
    if (!animate) {
      st.spinning = false;
      this.render();
      return;
    }
    const finalChar = st.current;
    st.spinning = true;
    this.render();

    const pool = getPool(this.host.getSettings().selectedUniverses);
    const totalFlashes = 8;
    let step = 0;

    const tick = () => {
      if (!this.state || this.state !== st || st.phase !== "draft") return;
      const img = document.getElementById("league-draw-img") as HTMLImageElement | null;
      const nameEl = document.getElementById("league-draw-name");
      const uniEl = document.getElementById("league-draw-uni");
      const frame = document.getElementById("league-draw-frame");
      if (!img || !nameEl) {
        st.spinning = false;
        this.render();
        return;
      }
      if (step < totalFlashes) {
        const rnd = pool[Math.floor(Math.random() * pool.length)];
        updatePortraitImgEl(img, rnd);
        nameEl.textContent = rnd.name;
        updateUniBadgeEl(uniEl, rnd);
        this.host.sound.tick(step);
        step++;
        this.spinTimer = window.setTimeout(tick, 34 + step * 6);
      } else {
        updatePortraitImgEl(img, finalChar);
        nameEl.textContent = finalChar.name;
        updateUniBadgeEl(uniEl, finalChar);
        frame?.classList.remove("spinning");
        frame?.classList.add("snap-in");
        this.host.sound.lock(false);
        this.spinTimer = null;
        st.spinning = false;
        st.justSlammedIdx = -1;
        this.render();
      }
    };
    this.spinTimer = window.setTimeout(tick, 50);
  }

  private rerollDraftCard(): void {
    const st = this.state;
    if (!st || st.phase !== "draft" || st.spinning || st.rerollsLeft <= 0) return;
    st.rerollsLeft--;
    const team = st.teams[st.draftTeamIdx];
    this.host.sound.reroll();
    this.host.fx.boostSpeed(0.1);
    st.current = this.drawNextCardForTeam(st, team);
    this.spinCurrentCard(true);
  }

  private placeDraftCard(roleIdx: number): void {
    const st = this.state;
    if (!st || st.phase !== "draft" || st.spinning || !st.current) return;
    const team = st.teams[st.draftTeamIdx];
    if (team.slots[roleIdx]) return;

    const char = st.current;
    team.slots[roleIdx] = char;
    st.justSlammedIdx = roleIdx;
    const role = LEAGUE_ROLES[roleIdx];
    const isStrong = st.pokeMode && char.pokemonStats
      ? char.pokemonStats[role.pokeStat] >= 115
      : char.stats[role.stat] >= 18;
    this.host.sound.lock(isStrong);
    this.host.fx.boostSpeed(isStrong ? 0.14 : 0.07);

    if (team.slots.every(Boolean)) {
      const nextIdx = st.draftTeamIdx + 1;
      if (nextIdx < st.humanCount) {
        st.draftTeamIdx = nextIdx;
        st.phase = "handoff";
        st.current = null;
        this.host.sound.lock(true);
        this.render();
      } else {
        this.autoDraftCpuTeams(st);
        this.startLiveLeague(st);
      }
    } else {
      st.current = this.drawNextCardForTeam(st, team);
      this.spinCurrentCard(true);
    }
  }

  private autoDraftCpuTeams(st: LeagueState): void {
    const s = this.host.getSettings();
    for (const team of st.teams) {
      if (!team.isCpu) continue;
      const sample = drawDeck(s.selectedUniverses, 11, s.balancedMix, Math.random);
      const remaining = [...sample];
      LEAGUE_ROLES.forEach((role, rIdx) => {
        let bestIdx = 0;
        let bestVal = -1;
        remaining.forEach((c, idx) => {
          const val = st.pokeMode && c.pokemonStats
            ? c.pokemonStats[role.pokeStat] * 1.45 + c.pokemonStats.bst * 0.22
            : c.stats[role.stat] * 3 + c.overall * 0.45;
          if (val > bestVal) {
            bestVal = val;
            bestIdx = idx;
          }
        });
        const chosen = remaining.splice(bestIdx, 1)[0] ?? sample[rIdx];
        team.slots[rIdx] = chosen;
      });
    }
  }

  private buildFixtures(teams: LeagueTeam[]): LeagueMatch[] {
    const pairs: Array<{ round: number; home: number; away: number }> = [];
    if (teams.length === 4) {
      pairs.push(
        { round: 1, home: 0, away: 1 },
        { round: 1, home: 2, away: 3 },
        { round: 2, home: 0, away: 2 },
        { round: 2, home: 1, away: 3 },
        { round: 3, home: 0, away: 3 },
        { round: 3, home: 1, away: 2 }
      );
    } else if (teams.length === 3) {
      pairs.push(
        { round: 1, home: 0, away: 1 },
        { round: 2, home: 1, away: 2 },
        { round: 3, home: 0, away: 2 }
      );
    } else {
      pairs.push(
        { round: 1, home: 0, away: 1 },
        { round: 2, home: 1, away: 0 },
        { round: 3, home: 0, away: 1 }
      );
    }

    return pairs.map((p, idx) => ({
      matchNum: idx + 1,
      round: p.round,
      homeId: p.home,
      awayId: p.away,
      rows: [],
      homeGoals: 0,
      awayGoals: 0,
      homePower: 0,
      awayPower: 0,
      done: false,
    }));
  }

  private startLiveLeague(st: LeagueState): void {
    st.fixtures = this.buildFixtures(st.teams);
    st.liveMatchIdx = 0;
    st.liveRoleStep = 0;
    st.matchBetweenPause = false;
    st.phase = "live";
    this.host.showFlashBanner("🏟️ LEAGUE KICKOFF!");
    this.render();
    this.scheduleLiveStep(700);
  }

  private computeRoleClash(st: LeagueState, roleIdx: number, homeChar: Character, awayChar: Character): LeagueClashRow {
    const role = LEAGUE_ROLES[roleIdx];
    const mHome = getPokemonMatchup(homeChar, awayChar);
    const mAway = getPokemonMatchup(awayChar, homeChar);

    const homeScore = st.pokeMode && homeChar.pokemonStats
      ? Math.round((homeChar.pokemonStats[role.pokeStat] * 1.45 + homeChar.pokemonStats.bst * 0.22) * mHome.factor)
      : Math.round((homeChar.stats[role.stat] * 3 + homeChar.overall * 0.45) * mHome.factor);

    const awayScore = st.pokeMode && awayChar.pokemonStats
      ? Math.round((awayChar.pokemonStats[role.pokeStat] * 1.45 + awayChar.pokemonStats.bst * 0.22) * mAway.factor)
      : Math.round((awayChar.stats[role.stat] * 3 + awayChar.overall * 0.45) * mAway.factor);

    const winner: "home" | "away" | "tie" =
      homeScore > awayScore ? "home" : awayScore > homeScore ? "away" : "tie";

    return {
      roleIdx,
      homeChar,
      awayChar,
      homeScore,
      awayScore,
      homeEff: mHome.short,
      homeTone: mHome.tone,
      awayEff: mAway.short,
      awayTone: mAway.tone,
      winner,
    };
  }

  private scheduleLiveStep(delayMs: number): void {
    if (this.matchTimer !== null) window.clearTimeout(this.matchTimer);
    this.matchTimer = window.setTimeout(() => this.advanceLiveLeague(), delayMs);
  }

  private applyMatchToStandings(st: LeagueState, match: LeagueMatch): void {
    const home = st.teams[match.homeId];
    const away = st.teams[match.awayId];
    home.played++;
    away.played++;
    home.rolesWon += match.homeGoals;
    home.rolesLost += match.awayGoals;
    away.rolesWon += match.awayGoals;
    away.rolesLost += match.homeGoals;
    home.totalPower += match.homePower;
    away.totalPower += match.awayPower;

    if (match.homeGoals > match.awayGoals) {
      home.wins++;
      home.points += 3;
      away.losses++;
    } else if (match.awayGoals > match.homeGoals) {
      away.wins++;
      away.points += 3;
      home.losses++;
    } else {
      home.draws++;
      away.draws++;
      home.points += 1;
      away.points += 1;
    }
  }

  private advanceLiveLeague(): void {
    const st = this.state;
    if (!st || st.phase !== "live") return;
    const match = st.fixtures[st.liveMatchIdx];
    if (!match) {
      this.finishLeague(st);
      return;
    }

    if (st.matchBetweenPause) {
      st.matchBetweenPause = false;
      st.liveMatchIdx++;
      st.liveRoleStep = 0;
      if (st.liveMatchIdx >= st.fixtures.length) {
        this.finishLeague(st);
        return;
      }
      this.render();
      this.scheduleLiveStep(st.fastMode ? 280 : 520);
      return;
    }

    const home = st.teams[match.homeId];
    const away = st.teams[match.awayId];
    const rIdx = st.liveRoleStep;
    const row = this.computeRoleClash(st, rIdx, home.slots[rIdx]!, away.slots[rIdx]!);
    match.rows.push(row);
    match.homePower += row.homeScore;
    match.awayPower += row.awayScore;
    if (row.winner === "home") match.homeGoals++;
    else if (row.winner === "away") match.awayGoals++;

    this.host.sound.lock(row.winner !== "tie");
    this.host.fx.shake(false);
    st.liveRoleStep++;

    if (st.liveRoleStep >= LEAGUE_ROLES.length) {
      match.done = true;
      this.applyMatchToStandings(st, match);
      st.matchBetweenPause = true;
      this.render();
      this.scheduleLiveStep(st.fastMode ? 650 : 1450);
    } else {
      this.render();
      this.scheduleLiveStep(st.fastMode ? 260 : 620);
    }
  }

  private skipCurrentMatch(): void {
    const st = this.state;
    if (!st || st.phase !== "live") return;
    if (this.matchTimer !== null) {
      window.clearTimeout(this.matchTimer);
      this.matchTimer = null;
    }
    const match = st.fixtures[st.liveMatchIdx];
    if (!match) return;

    if (!match.done) {
      const home = st.teams[match.homeId];
      const away = st.teams[match.awayId];
      while (st.liveRoleStep < LEAGUE_ROLES.length) {
        const rIdx = st.liveRoleStep;
        const row = this.computeRoleClash(st, rIdx, home.slots[rIdx]!, away.slots[rIdx]!);
        match.rows.push(row);
        match.homePower += row.homeScore;
        match.awayPower += row.awayScore;
        if (row.winner === "home") match.homeGoals++;
        else if (row.winner === "away") match.awayGoals++;
        st.liveRoleStep++;
      }
      match.done = true;
      this.applyMatchToStandings(st, match);
      st.matchBetweenPause = true;
      this.host.sound.lock(true);
      this.render();
      this.scheduleLiveStep(st.fastMode ? 450 : 950);
    } else {
      this.advanceLiveLeague();
    }
  }

  private finishLeague(st: LeagueState): void {
    this.stopTimers();
    st.phase = "finished";
    const ranked = this.getRankedStandings(st);
    const champ = ranked[0];
    this.host.sound.victory();
    this.host.fx.confetti();
    if (champ) {
      this.host.showFlashBanner(`🏆 ${champ.name} WINS THE LEAGUE!`);
    }
    this.render();
  }

  private getRankedStandings(st: LeagueState): LeagueTeam[] {
    return [...st.teams].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const diffA = a.rolesWon - a.rolesLost;
      const diffB = b.rolesWon - b.rolesLost;
      if (diffB !== diffA) return diffB - diffA;
      return b.totalPower - a.totalPower;
    });
  }

  private getLeagueMVP(st: LeagueState): { char: Character; teamName: string; avgScore: number } | null {
    const sums = new Map<string, { char: Character; teamName: string; total: number; count: number }>();
    for (const f of st.fixtures) {
      const hTeam = st.teams[f.homeId];
      const aTeam = st.teams[f.awayId];
      for (const r of f.rows) {
        const hk = `${f.homeId}:${r.homeChar.id}`;
        const hPrev = sums.get(hk) ?? { char: r.homeChar, teamName: hTeam.name, total: 0, count: 0 };
        hPrev.total += r.homeScore;
        hPrev.count++;
        sums.set(hk, hPrev);

        const ak = `${f.awayId}:${r.awayChar.id}`;
        const aPrev = sums.get(ak) ?? { char: r.awayChar, teamName: aTeam.name, total: 0, count: 0 };
        aPrev.total += r.awayScore;
        aPrev.count++;
        sums.set(ak, aPrev);
      }
    }
    let best: { char: Character; teamName: string; avgScore: number } | null = null;
    for (const entry of sums.values()) {
      const avg = Math.round(entry.total / Math.max(1, entry.count));
      if (!best || avg > best.avgScore) {
        best = { char: entry.char, teamName: entry.teamName, avgScore: avg };
      }
    }
    return best;
  }

  private renderStandingsTableHTML(st: LeagueState, activeHomeId = -1, activeAwayId = -1): string {
    const ranked = this.getRankedStandings(st);
    const medals = ["🥇", "🥈", "🥉", "4"];
    return `
      <div class="league-table-card">
        <div class="league-table-head">
          <span>🏆 LEAGUE TABLE</span>
          <small>W=3 · D=1 · L=0</small>
        </div>
        <table class="league-table">
          <thead>
            <tr>
              <th>#</th>
              <th class="lt-team-col">TEAM</th>
              <th>P</th>
              <th>W-D-L</th>
              <th>+/-</th>
              <th>PTS</th>
            </tr>
          </thead>
          <tbody>
            ${ranked
              .map((t, idx) => {
                const diff = t.rolesWon - t.rolesLost;
                const diffStr = diff > 0 ? `+${diff}` : `${diff}`;
                const playing = t.id === activeHomeId || t.id === activeAwayId;
                return `
                  <tr class="${playing ? "is-playing" : ""} ${st.phase === "finished" && idx === 0 ? "is-champ" : ""}">
                    <td class="lt-pos">${st.phase === "finished" ? medals[idx] ?? idx + 1 : idx + 1}</td>
                    <td class="lt-team-col"><span class="lt-dot">${t.dot}</span> <span>${escapeHTML(t.name)}</span></td>
                    <td>${t.played}</td>
                    <td class="lt-wdl">${t.wins}-${t.draws}-${t.losses}</td>
                    <td class="lt-diff ${diff > 0 ? "pos" : diff < 0 ? "neg" : ""}">${diffStr}</td>
                    <td class="lt-pts">${t.points}</td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  private render(): void {
    const st = this.state;
    if (!st) return;

    // ------------------------------------------------------------------
    // PHASE 1: SETUP LOBBY (1–4 PLAYERS + TEAM NAMES + LEAGUE FORMAT)
    // ------------------------------------------------------------------
    if (st.phase === "setup") {
      const totalTeams = this.getEffectiveTotalTeams(st);
      const matchCount = totalTeams === 4 ? 6 : 3;
      const showCpuToggle = st.humanCount === 2 || st.humanCount === 3;

      this.host.stageMount.innerHTML = `
        <section class="extra-stage league-setup-stage" aria-label="Dream League Setup">
          <div class="league-setup-card">
            <div class="league-setup-kicker">🏟️ 1–4 PLAYER PASS &amp; PLAY · 5 REROLLS EACH</div>
            <h2 class="league-setup-title">DREAM LEAGUE</h2>
            <p class="league-setup-sub">
              Draft 6 random ${st.pokeMode ? "Pokémon" : "characters"} into 6 tactical roles (5 rerolls per player), pass the phone, then watch the <strong>live automated league</strong> crown the champion!
            </p>

            <div class="league-setup-block">
              <div class="league-setup-lbl">HOW MANY PLAYERS?</div>
              <div class="league-pcount-row" role="group" aria-label="Player count">
                ${([1, 2, 3, 4] as const)
                  .map(
                    (n) => `<button type="button" class="league-pcount-btn" data-league-pcount="${n}" aria-pressed="${st.humanCount === n}">${n}P</button>`
                  )
                  .join("")}
              </div>
            </div>

            ${
              showCpuToggle
                ? `<button type="button" id="leagueCpuToggle" class="league-cpu-toggle" aria-pressed="${st.fillWithCpu}">
                     <span>🤖 FILL TO 4 TEAMS WITH CPU (${4 - st.humanCount} CPU)</span>
                     <span class="set-pill">${st.fillWithCpu ? "ON" : "OFF"}</span>
                   </button>`
                : ""
            }

            <div class="league-setup-block">
              <div class="league-setup-lbl">TEAM NAMES (${totalTeams}-TEAM LEAGUE · ${matchCount} LIVE MATCHES)</div>
              <div class="league-names-grid">
                ${Array.from({ length: st.humanCount }, (_, i) => {
                  const meta = TEAM_COLORS[i];
                  return `
                    <label class="league-name-field team-c-${i}">
                      <span>${meta.dot}</span>
                      <input type="text" maxlength="14" data-league-name="${i}" value="${escapeHTML(st.customNames[i] ?? meta.name)}" placeholder="${meta.name}" />
                    </label>`;
                }).join("")}
              </div>
            </div>

            <button type="button" id="leagueStartDraftBtn" class="comic-cta league-go-btn">
              🏟️ START DRAFT (5 REROLLS EACH)
            </button>
          </div>
        </section>
      `;

      this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-league-pcount]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const n = Number(btn.dataset.leaguePcount) as 1 | 2 | 3 | 4;
          st.humanCount = n;
          if (n === 1) st.fillWithCpu = true;
          else if (n === 4) st.fillWithCpu = false;
          else if (n === 2) st.fillWithCpu = true;
          else if (n === 3) st.fillWithCpu = false;
          this.host.sound.click();
          this.render();
        });
      });

      document.getElementById("leagueCpuToggle")?.addEventListener("click", () => {
        st.fillWithCpu = !st.fillWithCpu;
        this.host.sound.click();
        this.render();
      });

      this.host.stageMount.querySelectorAll<HTMLInputElement>("[data-league-name]").forEach((inp) => {
        inp.addEventListener("input", () => {
          st.customNames[Number(inp.dataset.leagueName)] = inp.value;
        });
      });

      document.getElementById("leagueStartDraftBtn")?.addEventListener("click", () => {
        this.host.sound.lock(true);
        this.beginDraft();
      });
      return;
    }

    // ------------------------------------------------------------------
    // PHASE 2: ZERO-PEEK PASS-THE-PHONE HANDOFF
    // ------------------------------------------------------------------
    if (st.phase === "handoff") {
      const nextTeam = st.teams[st.draftTeamIdx];
      const prevTeam = st.teams[st.draftTeamIdx - 1];
      this.host.stageMount.innerHTML = `
        <section class="extra-stage budget-handoff-stage" aria-label="Pass phone to next player">
          <div class="handoff-card budget-handoff-card">
            <div class="handoff-lock-badge">🔒 ZERO-PEEK PASS THE PHONE</div>
            <div class="handoff-title">${escapeHTML(prevTeam.dot + " " + prevTeam.name)} LOCKED IN!</div>
            <div class="handoff-sub">
              Squad is sealed until League Kickoff.<br/>
              Pass the phone to <strong class="team-txt-${nextTeam.id}">${escapeHTML(nextTeam.dot + " " + nextTeam.name)}</strong> to draft their 6-role team!
            </div>
            <button type="button" id="leagueNextPlayerBtn" class="comic-cta">
              ▶ START ${escapeHTML(nextTeam.name)} DRAFT (5 REROLLS)
            </button>
          </div>
        </section>
      `;
      document.getElementById("leagueNextPlayerBtn")?.addEventListener("click", () => {
        st.phase = "draft";
        st.rerollsLeft = 5;
        st.justSlammedIdx = -1;
        st.current = this.drawNextCardForTeam(st, nextTeam);
        this.host.sound.click();
        this.spinCurrentCard(true);
      });
      return;
    }

    // ------------------------------------------------------------------
    // PHASE 3: RANDOM 6-ROLE DRAFT WITH 5 REROLLS
    // ------------------------------------------------------------------
    if (st.phase === "draft" && st.current) {
      const team = st.teams[st.draftTeamIdx];
      const filled = team.slots.filter(Boolean).length;

      this.host.stageMount.innerHTML = `
        <section class="extra-stage league-draft-stage" aria-label="Dream League Draft">
          <div class="league-draft-top">
            <div class="league-draft-card-wrap">
              ${heroCardHTML(st.current, {
                size: "lg",
                spinning: st.spinning,
                neutral: st.spinning,
                frameId: "league-draw-frame",
                imgId: "league-draw-img",
                nameId: "league-draw-name",
                uniId: "league-draw-uni",
              })}
            </div>
            <div class="league-draft-hud">
              <div class="league-turn-pill team-c-${team.id}">
                ${team.dot} ${escapeHTML(team.name)} · ${filled}/6 ROLES
              </div>
              <div class="action-ribbon compact-ribbon">TAP A ROLE SLOT BELOW TO PLACE!</div>
              <div class="league-draft-btns">
                <button type="button" id="leagueRerollBtn" class="comic-cta" ${st.rerollsLeft <= 0 || st.spinning ? "disabled" : ""}>
                  🎲 REROLL (${st.rerollsLeft} LEFT)
                </button>
              </div>
            </div>
          </div>

          <div class="league-roles-grid">
            ${LEAGUE_ROLES.map((role, idx) => {
              const c = team.slots[idx];
              const slam = st.justSlammedIdx === idx ? "slam" : "";
              const tierCls = c ? `slot-tier-${getCardTier(c.overall).id}` : "";
              const rIcon = st.pokeMode ? role.pokeIcon : role.icon;
              const rLabel = st.pokeMode ? role.pokeLabel : role.label;
              const rStat = st.pokeMode ? role.pokeStatLabel : role.statLabel;
              const statCls = `stat-c-${(st.pokeMode ? role.pokeStat : role.stat).toLowerCase()}`;
              const val = c
                ? st.pokeMode && c.pokemonStats
                  ? c.pokemonStats[role.pokeStat]
                  : c.stats[role.stat]
                : 0;
              return `
                <div class="stat-col league-role-col ${statCls}">
                  <div class="stat-col-label ${statCls}">${rIcon} ${rLabel}</div>
                  <button
                    type="button"
                    class="stat-slot ${c ? `filled ${tierCls}` : "open"} ${slam}"
                    data-league-role="${idx}"
                    ${c ? `data-inspect-card="${escapeHTML(c.id)}"` : ""}
                    ${c || st.spinning ? "disabled" : ""}
                  >
                    ${
                      c
                        ? `<div class="slot-art${c.universe === "POKEMON" ? " poke-bg" : ""}">
                            ${portraitImgHTML(c)}
                            <span class="slot-score ${st.pokeMode ? (val >= 115 ? "crit" : "") : (val >= 19 ? "crit" : "")}">${val}</span>
                          </div>
                          <div class="slot-footer-name">${escapeHTML(c.name)}</div>`
                        : `<span class="slot-plus">+</span><span class="slot-empty-lbl">${rStat}</span>`
                    }
                  </button>
                </div>`;
            }).join("")}
          </div>
        </section>
      `;

      this.host.stageMount.querySelectorAll<HTMLButtonElement>("[data-league-role]").forEach((btn) => {
        btn.addEventListener("click", () => this.placeDraftCard(Number(btn.dataset.leagueRole)));
      });
      document.getElementById("leagueRerollBtn")?.addEventListener("click", () => this.rerollDraftCard());
      return;
    }

    // ------------------------------------------------------------------
    // PHASE 4: LIVE AUTOMATED LEAGUE BROADCAST
    // ------------------------------------------------------------------
    if (st.phase === "live") {
      const match = st.fixtures[st.liveMatchIdx];
      const home = st.teams[match.homeId];
      const away = st.teams[match.awayId];

      const fullTimeBanner = match.done
        ? `<div class="league-ft-banner">
             ${
               match.homeGoals > match.awayGoals
                 ? `🏆 FULL TIME: ${escapeHTML(home.name)} WINS ${match.homeGoals}–${match.awayGoals} (+3 PTS)!`
                 : match.awayGoals > match.homeGoals
                 ? `🏆 FULL TIME: ${escapeHTML(away.name)} WINS ${match.awayGoals}–${match.homeGoals} (+3 PTS)!`
                 : `🤝 FULL TIME: ${match.homeGoals}–${match.awayGoals} DRAW (+1 PT EACH)!`
             }
           </div>`
        : "";

      this.host.stageMount.innerHTML = `
        <section class="extra-stage league-live-stage" aria-label="Dream League Live Match">
          <div class="league-live-layout">
            <div class="league-live-left">
              ${this.renderStandingsTableHTML(st, match.homeId, match.awayId)}
              <div class="league-fixture-strip">
                ${st.fixtures
                  .map((f, idx) => {
                    const ht = st.teams[f.homeId];
                    const at = st.teams[f.awayId];
                    const cls = idx === st.liveMatchIdx ? "active" : f.done ? "done" : "";
                    const sc = f.done || idx === st.liveMatchIdx ? `${f.homeGoals}-${f.awayGoals}` : "vs";
                    return `<span class="lf-chip ${cls}">${ht.dot}${escapeHTML(ht.name.slice(0, 6))} <strong>${sc}</strong> ${at.dot}${escapeHTML(at.name.slice(0, 6))}</span>`;
                  })
                  .join("")}
              </div>
            </div>

            <div class="league-broadcast-panel">
              <div class="league-bc-top">
                <span class="league-live-pill">🔴 LIVE · MATCH ${match.matchNum}/${st.fixtures.length}</span>
                <div class="league-bc-btns">
                  <button type="button" id="leagueSpeedBtn" class="comic-btn-sm ${st.fastMode ? "primary" : ""}">⏩ ${st.fastMode ? "2×" : "1×"}</button>
                  <button type="button" id="leagueSkipMatchBtn" class="comic-btn-sm">⏭️ SKIP</button>
                </div>
              </div>

              <div class="league-scoreboard">
                <div class="lsb-team team-txt-${home.id}">
                  <span>${home.dot}</span>
                  <strong>${escapeHTML(home.name)}</strong>
                </div>
                <div class="lsb-score">
                  <span>${match.homeGoals}</span>
                  <small>—</small>
                  <span>${match.awayGoals}</span>
                </div>
                <div class="lsb-team right team-txt-${away.id}">
                  <strong>${escapeHTML(away.name)}</strong>
                  <span>${away.dot}</span>
                </div>
              </div>

              <div class="kp-pair-list league-clash-rows">
                ${LEAGUE_ROLES.map((role, i) => {
                  const row = match.rows[i];
                  const rIcon = st.pokeMode ? role.pokeIcon : role.icon;
                  const rLbl = st.pokeMode ? role.pokeLabel : role.label;
                  if (!row) {
                    return `<div class="kp-pair-row waiting"><span>${rIcon} ${rLbl} — NEXT UP...</span></div>`;
                  }
                  const rowCls = row.winner === "home" ? "prot-win" : row.winner === "away" ? "kill-win" : "tie-row";
                  const badgeCls = row.winner === "home" ? "prot" : row.winner === "away" ? "kill" : "tie";
                  return `
                    <div class="kp-pair-row ${rowCls}">
                      <div class="kp-pair-side">
                        <div class="kp-pair-img${row.homeChar.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(row.homeChar)}</div>
                        <span class="kp-pair-name">${escapeHTML(row.homeChar.name)}</span>
                        ${row.homeEff ? `<span class="kp-eff-tag eff-${row.homeTone}">${row.homeEff}</span>` : ""}
                        <strong class="kp-pair-pts">${row.homeScore}</strong>
                      </div>
                      <span class="kp-pair-badge ${badgeCls}">${rIcon} ${rLbl.slice(0, 7)}</span>
                      <div class="kp-pair-side right">
                        <strong class="kp-pair-pts">${row.awayScore}</strong>
                        ${row.awayEff ? `<span class="kp-eff-tag eff-${row.awayTone}">${row.awayEff}</span>` : ""}
                        <span class="kp-pair-name">${escapeHTML(row.awayChar.name)}</span>
                        <div class="kp-pair-img${row.awayChar.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(row.awayChar)}</div>
                      </div>
                    </div>`;
                }).join("")}
              </div>

              ${fullTimeBanner}
            </div>
          </div>
        </section>
      `;

      document.getElementById("leagueSpeedBtn")?.addEventListener("click", () => {
        st.fastMode = !st.fastMode;
        this.host.sound.click();
        this.render();
      });
      document.getElementById("leagueSkipMatchBtn")?.addEventListener("click", () => {
        this.skipCurrentMatch();
      });
      return;
    }

    // ------------------------------------------------------------------
    // PHASE 5: FINAL STANDINGS & LEAGUE CHAMPION PODIUM
    // ------------------------------------------------------------------
    if (st.phase === "finished") {
      const ranked = this.getRankedStandings(st);
      const champ = ranked[0];
      const mvp = this.getLeagueMVP(st);

      this.host.stageMount.innerHTML = `
        <section class="extra-stage league-final-stage" aria-label="Dream League Final Standings">
          <div class="league-final-card">
            <div class="league-champ-banner">
              <div class="outcome-word">🏆 ${escapeHTML(champ.name)} WINS!</div>
              <div class="outcome-sub">${champ.dot} ${champ.points} PTS · ${champ.wins}W-${champ.draws}D-${champ.losses}L · ROLE DIFF ${champ.rolesWon - champ.rolesLost >= 0 ? "+" : ""}${champ.rolesWon - champ.rolesLost}</div>
            </div>

            ${this.renderStandingsTableHTML(st)}

            ${
              mvp
                ? `<div class="league-mvp-bar">
                     <div class="kp-pair-img${mvp.char.universe === "POKEMON" ? " poke-bg" : ""}">${portraitImgHTML(mvp.char)}</div>
                     <div class="league-mvp-info">
                       <small>🌟 LEAGUE MVP</small>
                       <strong>${escapeHTML(mvp.char.name)} (${escapeHTML(mvp.teamName)}) · AVG ${mvp.avgScore}</strong>
                     </div>
                   </div>`
                : ""
            }

            <div class="league-fixture-strip final">
              ${st.fixtures
                .map((f) => {
                  const ht = st.teams[f.homeId];
                  const at = st.teams[f.awayId];
                  return `<span class="lf-chip done">${ht.dot}${escapeHTML(ht.name)} <strong>${f.homeGoals}–${f.awayGoals}</strong> ${at.dot}${escapeHTML(at.name)}</span>`;
                })
                .join("")}
            </div>

            <div class="extra-btn-row">
              <button type="button" id="leagueShareBtn" class="comic-cta secondary">📋 COPY TABLE</button>
              <button type="button" id="leagueAgainBtn" class="comic-cta">↻ NEW LEAGUE</button>
            </div>
          </div>
        </section>
      `;

      document.getElementById("leagueAgainBtn")?.addEventListener("click", () => {
        this.host.sound.reroll();
        this.start(true);
      });
      document.getElementById("leagueShareBtn")?.addEventListener("click", () => {
        const lines = ranked
          .map((t, i) => `${i + 1}. ${t.name} — ${t.points}pts (${t.wins}W-${t.draws}D-${t.losses}L)`)
          .join(" | ");
        this.host.shareScore(`HERO ROLL 🏟️ Dream League Champion: ${champ.name}! ${lines}`);
      });
    }
  }
}
