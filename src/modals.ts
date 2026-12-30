import { typeBadgesHTML } from "./pokemonTypes";
import { ROSTER, UNIVERSE_COUNTS } from "./roster";
import { getDailyIssueNumber, type PlayerRecords } from "./storage";
import {
  ALL_UNIVERSES,
  GAME_MODES,
  POKE_STATS,
  STATS,
  UNIVERSE_META,
  type AppSettings,
  type Character,
  type Difficulty,
  type GameMode,
  type KPVerdictMode,
  type PokeStatKey,
  type StatKey,
  type Universe,
} from "./types";
import { applyDataBarWidths, attachDialogLightDismiss, closeDialogAnimated, escapeHTML, getCardTier, portraitImgHTML } from "./ui";

type BooleanSettingKey =
  | "dailyMode"
  | "twoPlayerMode"
  | "balancedMix"
  | "holoEnabled"
  | "hideRarityInBlind"
  | "sfxEnabled";

type DexSortKey = "OVERALL" | "BST" | StatKey | `poke:${PokeStatKey}` | "NAME";

const BOOLEAN_SETTING_KEYS = new Set<string>([
  "dailyMode",
  "twoPlayerMode",
  "balancedMix",
  "holoEnabled",
  "hideRarityInBlind",
  "sfxEnabled",
]);
const DIFFICULTY_SET = new Set<string>(["NORMAL", "HARD", "NIGHTMARE"]);
const KP_VERDICT_SET = new Set<string>(["knockout", "total"]);
const UNIVERSE_SET = new Set<string>(ALL_UNIVERSES);
const GAME_MODE_SET = new Set<string>(GAME_MODES.map((m) => m.id));
const DEX_SORT_SET = new Set<string>([
  "OVERALL",
  "BST",
  "NAME",
  ...STATS.map((s) => s.key),
  ...POKE_STATS.map((s) => `poke:${s.key}`),
]);

function isBooleanSettingKey(v: string | undefined): v is BooleanSettingKey {
  return typeof v === "string" && BOOLEAN_SETTING_KEYS.has(v);
}

function isDifficulty(v: string | undefined): v is Difficulty {
  return typeof v === "string" && DIFFICULTY_SET.has(v);
}

function isKPVerdictMode(v: string | undefined): v is KPVerdictMode {
  return typeof v === "string" && KP_VERDICT_SET.has(v);
}

function isUniverse(v: string | undefined): v is Universe {
  return typeof v === "string" && UNIVERSE_SET.has(v);
}

function isGameMode(v: string | undefined): v is GameMode {
  return typeof v === "string" && GAME_MODE_SET.has(v);
}

function isDexSortKey(v: string | undefined): v is DexSortKey {
  return typeof v === "string" && DEX_SORT_SET.has(v);
}

export interface ModalCallbacks {
  getSettings: () => AppSettings;
  updateSettings: (patch: Partial<AppSettings>, resetRound?: boolean) => void;
  getRecords: () => PlayerRecords;
  resetProgress: () => void;
  selectMode: (mode: GameMode) => void;
  getActiveMode: () => GameMode;
}

export class ModalManager {
  private settingsDialog: HTMLDialogElement;
  private dexDialog: HTMLDialogElement;
  private catDialog: HTMLDialogElement;
  private modesDialog: HTMLDialogElement;
  private cb: ModalCallbacks;

  private dexSearch = "";
  private dexUnis = new Set<Universe>(ALL_UNIVERSES);
  private dexSort: DexSortKey = "OVERALL";
  private dexFiltered: Character[] = [];
  private dexShown = 0;
  private readonly DEX_PAGE = 48;

  constructor(cb: ModalCallbacks) {
    this.cb = cb;
    this.settingsDialog = document.getElementById("settings-dialog") as HTMLDialogElement;
    this.dexDialog = document.getElementById("dex-dialog") as HTMLDialogElement;
    this.catDialog = document.getElementById("cat-dialog") as HTMLDialogElement;
    this.modesDialog = document.getElementById("modes-dialog") as HTMLDialogElement;

    [this.settingsDialog, this.dexDialog, this.catDialog, this.modesDialog].forEach(attachDialogLightDismiss);
  }

  openSettings(): void {
    this.renderSettings();
    this.settingsDialog.removeAttribute("data-closing");
    if (!this.settingsDialog.open) this.settingsDialog.showModal();
  }

  openDex(): void {
    if (this.settingsDialog.open) this.settingsDialog.close();
    this.renderDexShell();
    this.applyDexFilter();
    this.dexDialog.removeAttribute("data-closing");
    if (!this.dexDialog.open) this.dexDialog.showModal();
  }

  openCategories(): void {
    this.renderCategories();
    this.catDialog.removeAttribute("data-closing");
    if (!this.catDialog.open) this.catDialog.showModal();
  }

  openModes(): void {
    this.renderModes();
    this.modesDialog.removeAttribute("data-closing");
    if (!this.modesDialog.open) this.modesDialog.showModal();
  }

  private renderSettings(): void {
    const s = this.cb.getSettings();
    const rec = this.cb.getRecords();
    const issueNum = getDailyIssueNumber();

    this.settingsDialog.innerHTML = `
      <div class="modal-head">
        <h2>⚙️ HERO ROLL SETTINGS</h2>
        <button type="button" class="modal-close-btn" id="closeSettingsBtn" aria-label="Close settings">✕</button>
      </div>
      <div class="modal-body settings-body">
        <button type="button" id="openDexFromSettings" class="dex-launch-btn">
          <span class="dex-launch-left">
            <strong>📚 VIEW ALL CARDS &amp; STATS</strong>
            <small>All ${ROSTER.length.toLocaleString()} characters unlocked · Search, filter &amp; inspect every stat</small>
          </span>
          <span class="dex-launch-arrow">→</span>
        </button>

        <div class="settings-section">
          <div class="settings-label">GAMEPLAY MODIFIERS</div>
          <div class="settings-grid">
            <button type="button" class="set-toggle" data-toggle="dailyMode" aria-pressed="${s.dailyMode}">
              <span>🔥 DAILY CHALLENGE (#${issueNum})<small>Same seeded spins for everyone today</small></span>
              <span class="set-pill">${s.dailyMode ? "ON" : "OFF"}</span>
            </button>
            <button type="button" class="set-toggle" data-toggle="twoPlayerMode" aria-pressed="${s.twoPlayerMode}">
              <span>👥 2-PLAYER PASS &amp; PLAY<small>P1 vs P2 on same device &amp; same cards</small></span>
              <span class="set-pill">${s.twoPlayerMode ? "ON" : "OFF"}</span>
            </button>
            <button type="button" class="set-toggle" data-toggle="balancedMix" aria-pressed="${s.balancedMix}">
              <span>⚖️ BALANCED CATEGORY MIX<small>Equal odds per selected category (stops Pokémon crowding)</small></span>
              <span class="set-pill">${s.balancedMix ? "ON" : "OFF"}</span>
            </button>
            <button type="button" class="set-toggle" data-toggle="holoEnabled" aria-pressed="${s.holoEnabled}">
              <span>✨ HOLO &amp; RARITY FX<small>Hybrid Comic + Holo foil sweeps, 3D tilt, sparks &amp; auras</small></span>
              <span class="set-pill">${s.holoEnabled ? "ON" : "OFF"}</span>
            </button>
            <button type="button" class="set-toggle" data-toggle="hideRarityInBlind" aria-pressed="${s.hideRarityInBlind}">
              <span>🙈 HIDE RARITY IN BLIND MODES<small>No glow, foil, badges, or tilt hints while picking blindly</small></span>
              <span class="set-pill">${s.hideRarityInBlind ? "ON" : "OFF"}</span>
            </button>
            <button type="button" class="set-toggle" data-toggle="sfxEnabled" aria-pressed="${s.sfxEnabled}">
              <span>🔊 CARD FOLEY SOUND FX<small>Crisp tactile cardstock snaps &amp; table slaps</small></span>
              <span class="set-pill">${s.sfxEnabled ? "ON" : "OFF"}</span>
            </button>
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-label">7-STAT ROLL DIFFICULTY</div>
          <div class="diff-row">
            ${(["NORMAL", "HARD", "NIGHTMARE"] as Difficulty[])
              .map(
                (d) => `<button type="button" class="diff-btn diff-${d.toLowerCase()}" data-diff="${d}" aria-pressed="${s.difficulty === d}">${d}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-label">KILL / PROTECT VERDICT STYLE</div>
          <div class="diff-row diff-row--two">
            ${([
              ["knockout", "⚔️ 1v1 KNOCKOUT"],
              ["total", "📊 TOTAL SCORE"],
            ] as Array<[KPVerdictMode, string]>)
              .map(
                ([m, lbl]) => `<button type="button" class="diff-btn diff-normal" data-kpv="${m}" aria-pressed="${s.kpVerdictMode === m}">${lbl}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-label">YOUR RECORDS</div>
          <div class="records-strip records-strip--two">
            <div class="rec-box"><span>ALL CARDS</span><strong>${ROSTER.length.toLocaleString()} UNLOCKED</strong></div>
            <div class="rec-box"><span>SPOT THE FRAUD BEST</span><strong>${rec.fraudBest}</strong></div>
          </div>
        </div>

        <div class="settings-footer-row">
          <button type="button" id="openCatFromSettings" class="comic-btn-sm">🌐 EDIT CATEGORIES (${s.selectedUniverses.length}/6)</button>
          <button type="button" id="resetProgressBtn" class="comic-btn-sm danger">🗑️ RESET RECORDS</button>
        </div>
      </div>
    `;

    this.settingsDialog.querySelector("#closeSettingsBtn")?.addEventListener("click", () => void closeDialogAnimated(this.settingsDialog));
    this.settingsDialog.querySelector("#openDexFromSettings")?.addEventListener("click", () => this.openDex());
    this.settingsDialog.querySelector("#openCatFromSettings")?.addEventListener("click", () => {
      this.settingsDialog.close();
      this.openCategories();
    });
    this.settingsDialog.querySelectorAll<HTMLButtonElement>("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggle;
        if (!isBooleanSettingKey(key)) return;
        const cur = this.cb.getSettings();
        const nextVal = !cur[key];
        const patch: Partial<AppSettings> = { [key]: nextVal };
        if (key === "dailyMode" && nextVal) patch.twoPlayerMode = false;
        if (key === "twoPlayerMode" && nextVal) patch.dailyMode = false;
        const shouldReset = key === "dailyMode" || key === "twoPlayerMode" || key === "balancedMix";
        this.cb.updateSettings(patch, shouldReset);
        this.renderSettings();
      });
    });
    this.settingsDialog.querySelectorAll<HTMLButtonElement>("[data-diff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const diff = btn.dataset.diff;
        if (!isDifficulty(diff)) return;
        this.cb.updateSettings({ difficulty: diff }, true);
        this.renderSettings();
      });
    });
    this.settingsDialog.querySelectorAll<HTMLButtonElement>("[data-kpv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.kpv;
        if (!isKPVerdictMode(mode)) return;
        this.cb.updateSettings({ kpVerdictMode: mode }, false);
        this.renderSettings();
      });
    });
    this.settingsDialog.querySelector("#resetProgressBtn")?.addEventListener("click", () => {
      if (confirm("Reset your best streaks?")) {
        this.cb.resetProgress();
        this.renderSettings();
      }
    });
  }

  private renderCategories(): void {
    const s = this.cb.getSettings();
    const sel = new Set<Universe>(s.selectedUniverses);
    const totalSelected = [...sel].reduce((sum, u) => sum + UNIVERSE_COUNTS[u], 0);
    const allOn = sel.size === ALL_UNIVERSES.length;

    this.catDialog.innerHTML = `
      <div class="modal-head">
        <h2>🌐 PICK CATEGORIES (MULTI-SELECT)</h2>
        <button type="button" class="modal-close-btn" id="closeCatBtn" aria-label="Close categories">✕</button>
      </div>
      <div class="modal-body cat-body">
        <p class="cat-hint">Tap any combo of categories! Active pool: <strong>${totalSelected.toLocaleString()} characters</strong> across <strong>${sel.size}</strong> ${sel.size === 1 ? "category" : "categories"}.</p>
        <div class="cat-grid">
          ${ALL_UNIVERSES.map((u) => {
            const meta = UNIVERSE_META[u];
            const active = sel.has(u);
            return `
              <button type="button" class="cat-tile uni-${u.toLowerCase()} ${active ? "active" : ""}" data-cat="${u}" aria-pressed="${active}">
                <span class="cat-check">${active ? "✓" : "+"}</span>
                <span class="cat-icon">${meta.icon}</span>
                <strong class="cat-name">${meta.label}</strong>
                <span class="cat-count">${UNIVERSE_COUNTS[u].toLocaleString()} CARDS</span>
              </button>`;
          }).join("")}
        </div>
        <div class="cat-actions">
          <button type="button" id="catSelectAllBtn" class="comic-btn-sm">${allOn ? "ONLY MARVEL + DC + ANIME" : `SELECT ALL (${ROSTER.length.toLocaleString()})`}</button>
          <button type="button" id="catDoneBtn" class="comic-btn-sm primary">✓ PLAY WITH SELECTED</button>
        </div>
      </div>
    `;

    this.catDialog.querySelector("#closeCatBtn")?.addEventListener("click", () => void closeDialogAnimated(this.catDialog));
    this.catDialog.querySelector("#catDoneBtn")?.addEventListener("click", () => void closeDialogAnimated(this.catDialog));
    this.catDialog.querySelector("#catSelectAllBtn")?.addEventListener("click", () => {
      const next: Universe[] = allOn ? ["MARVEL", "DC", "ANIME"] : [...ALL_UNIVERSES];
      this.cb.updateSettings({ selectedUniverses: next }, true);
      this.renderCategories();
    });
    this.catDialog.querySelectorAll<HTMLButtonElement>("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const u = btn.dataset.cat;
        if (!isUniverse(u)) return;
        const cur = new Set(this.cb.getSettings().selectedUniverses);
        if (cur.has(u)) {
          if (cur.size === 1) return;
          cur.delete(u);
        } else {
          cur.add(u);
        }
        this.cb.updateSettings({ selectedUniverses: ALL_UNIVERSES.filter((x) => cur.has(x)) }, true);
        this.renderCategories();
      });
    });
  }

  private renderModes(): void {
    const active = this.cb.getActiveMode();
    this.modesDialog.innerHTML = `
      <div class="modal-head">
        <h2>🎮 ALL 7 GAME MODES</h2>
        <button type="button" class="modal-close-btn" id="closeModesBtn" aria-label="Close modes">✕</button>
      </div>
      <div class="modal-body modes-sheet-body">
        <div class="modes-sheet-grid">
          ${GAME_MODES.map(
            (m) => `
            <button type="button" class="mode-sheet-card ${m.id === active ? "active" : ""}" data-pick-mode="${m.id}">
              <div class="mode-sheet-top">
                <span class="mode-sheet-icon">${m.icon}</span>
                <strong>${m.label}</strong>
                ${m.badge ? `<span class="mode-new-tag">${m.badge}</span>` : ""}
              </div>
              <span class="mode-sheet-desc">${m.desc}</span>
            </button>`
          ).join("")}
        </div>
      </div>
    `;
    this.modesDialog.querySelector("#closeModesBtn")?.addEventListener("click", () => void closeDialogAnimated(this.modesDialog));
    this.modesDialog.querySelectorAll<HTMLButtonElement>("[data-pick-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.pickMode;
        if (!isGameMode(mode)) return;
        void closeDialogAnimated(this.modesDialog);
        this.cb.selectMode(mode);
      });
    });
  }

  private renderDexShell(): void {
    this.dexDialog.innerHTML = `
      <div class="modal-head dex-head">
        <div>
          <h2>📚 ALL CARDS &amp; STATS</h2>
          <div class="dex-sub-stats">ALL ${ROSTER.length.toLocaleString()} CHARACTERS UNLOCKED · 6 CATEGORIES</div>
        </div>
        <button type="button" class="modal-close-btn" id="closeDexBtn" aria-label="Close card viewer">✕</button>
      </div>
      <div class="dex-controls">
        <div class="dex-search-row">
          <input type="search" id="dexSearchInput" class="dex-search" placeholder="Search card or Pokémon type (e.g. Goku, Pikachu, Dragon, Fire)..." value="${escapeHTML(this.dexSearch)}" autocomplete="off" />
          <select id="dexSortSelect" class="dex-select" aria-label="Sort cards">
            <option value="OVERALL" ${this.dexSort === "OVERALL" ? "selected" : ""}>SORT: OVERALL ↓</option>
            <option value="BST" ${this.dexSort === "BST" ? "selected" : ""}>SORT: POKÉMON BST ↓</option>
            ${POKE_STATS.map((st) => `<option value="poke:${st.key}" ${this.dexSort === `poke:${st.key}` ? "selected" : ""}>SORT: PKM ${st.label} ↓</option>`).join("")}
            ${STATS.map((st) => `<option value="${st.key}" ${this.dexSort === st.key ? "selected" : ""}>SORT: ${st.label} ↓</option>`).join("")}
            <option value="NAME" ${this.dexSort === "NAME" ? "selected" : ""}>SORT: NAME A–Z</option>
          </select>
        </div>
        <div class="dex-chip-row" id="dexChips">
          <button type="button" class="dex-chip ${this.dexUnis.size === ALL_UNIVERSES.length ? "active" : ""}" data-dex-all="1">ALL (${ROSTER.length})</button>
          ${ALL_UNIVERSES.map((u) => {
            const m = UNIVERSE_META[u];
            return `<button type="button" class="dex-chip uni-${u.toLowerCase()} ${this.dexUnis.has(u) ? "active" : ""}" data-dex-uni="${u}">${m.label} (${UNIVERSE_COUNTS[u]})</button>`;
          }).join("")}
        </div>
        <div class="dex-count-line" id="dexCountLine"></div>
      </div>
      <div class="dex-scroll" id="dexScroll">
        <div class="dex-grid" id="dexGrid"></div>
        <div class="dex-more-wrap" id="dexMoreWrap">
          <button type="button" id="dexLoadMoreBtn" class="comic-btn-sm primary">LOAD MORE CARDS</button>
        </div>
      </div>
    `;

    this.dexDialog.querySelector("#closeDexBtn")?.addEventListener("click", () => void closeDialogAnimated(this.dexDialog));

    const searchEl = this.dexDialog.querySelector<HTMLInputElement>("#dexSearchInput");
    searchEl?.addEventListener("input", () => {
      this.dexSearch = searchEl.value.trim();
      this.applyDexFilter();
    });

    const sortEl = this.dexDialog.querySelector<HTMLSelectElement>("#dexSortSelect");
    sortEl?.addEventListener("change", () => {
      if (!isDexSortKey(sortEl.value)) return;
      this.dexSort = sortEl.value;
      this.applyDexFilter();
    });

    this.dexDialog.querySelector("[data-dex-all]")?.addEventListener("click", () => {
      this.dexUnis = new Set(ALL_UNIVERSES);
      this.syncDexChips();
      this.applyDexFilter();
    });

    this.dexDialog.querySelectorAll<HTMLButtonElement>("[data-dex-uni]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const u = btn.dataset.dexUni;
        if (!isUniverse(u)) return;
        if (this.dexUnis.size === ALL_UNIVERSES.length) {
          this.dexUnis = new Set([u]);
        } else if (this.dexUnis.has(u)) {
          if (this.dexUnis.size > 1) this.dexUnis.delete(u);
          else this.dexUnis = new Set(ALL_UNIVERSES);
        } else {
          this.dexUnis.add(u);
        }
        this.syncDexChips();
        this.applyDexFilter();
      });
    });

    this.dexDialog.querySelector("#dexLoadMoreBtn")?.addEventListener("click", () => this.appendDexBatch());

    const scroller = this.dexDialog.querySelector<HTMLElement>("#dexScroll");
    scroller?.addEventListener("scroll", () => {
      if (this.dexShown < this.dexFiltered.length) {
        if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 280) {
          this.appendDexBatch();
        }
      }
    });
  }

  private syncDexChips(): void {
    const allBtn = this.dexDialog.querySelector("[data-dex-all]");
    allBtn?.classList.toggle("active", this.dexUnis.size === ALL_UNIVERSES.length);
    this.dexDialog.querySelectorAll<HTMLButtonElement>("[data-dex-uni]").forEach((b) => {
      const u = b.dataset.dexUni;
      b.classList.toggle("active", isUniverse(u) && this.dexUnis.has(u));
    });
  }

  private applyDexFilter(): void {
    const q = this.dexSearch.toLowerCase();
    const list = ROSTER.filter((c) => {
      if (!this.dexUnis.has(c.universe)) return false;
      if (q) {
        const matchType = c.pokemonTypes?.some((t) => t.includes(q)) ?? false;
        if (!c.name.toLowerCase().includes(q) && !c.universe.toLowerCase().includes(q) && !c.alignment.toLowerCase().includes(q) && !matchType) {
          return false;
        }
      }
      return true;
    });

    const sort = this.dexSort;
    list.sort((a, b) => {
      if (sort === "NAME") return a.name.localeCompare(b.name);
      if (sort === "OVERALL") return b.overall - a.overall || a.name.localeCompare(b.name);
      if (sort === "BST") return (b.pokemonStats?.bst ?? b.overall * 5) - (a.pokemonStats?.bst ?? a.overall * 5) || a.name.localeCompare(b.name);
      if (sort.startsWith("poke:")) {
        const pk = sort.slice(5) as PokeStatKey;
        return (b.pokemonStats?.[pk] ?? 0) - (a.pokemonStats?.[pk] ?? 0) || (b.pokemonStats?.bst ?? 0) - (a.pokemonStats?.bst ?? 0);
      }
      return b.stats[sort as StatKey] - a.stats[sort as StatKey] || b.overall - a.overall;
    });

    this.dexFiltered = list;
    this.dexShown = 0;

    const countEl = this.dexDialog.querySelector("#dexCountLine");
    if (countEl) countEl.textContent = `Showing ${list.length.toLocaleString()} cards (all unlocked)`;

    const grid = this.dexDialog.querySelector("#dexGrid");
    if (grid) grid.textContent = "";

    const scroller = this.dexDialog.querySelector<HTMLElement>("#dexScroll");
    if (scroller) scroller.scrollTop = 0;

    this.appendDexBatch();
  }

  private appendDexBatch(): void {
    const grid = this.dexDialog.querySelector("#dexGrid");
    const moreWrap = this.dexDialog.querySelector<HTMLElement>("#dexMoreWrap");
    if (!grid) return;

    const slice = this.dexFiltered.slice(this.dexShown, this.dexShown + this.DEX_PAGE);
    if (slice.length === 0 && this.dexShown === 0) {
      grid.innerHTML = `<div class="dex-empty">No cards match that filter. Try clearing the search!</div>`;
      if (moreWrap) moreWrap.style.display = "none";
      return;
    }

    const frag = document.createDocumentFragment();
    const wrapper = document.createElement("div");

    wrapper.innerHTML = slice
      .map((c, idx) => {
        const meta = UNIVERSE_META[c.universe];
        const tier = getCardTier(c.overall);
        const deferCls = this.dexShown + idx >= 12 ? " dex-deferred" : "";
        const isPoke = c.universe === "POKEMON" && Boolean(c.pokemonStats && c.pokemonTypes?.length);
        const statsMarkup = isPoke && c.pokemonStats
          ? POKE_STATS.map((st) => {
              const pct = Math.min(100, Math.round((c.pokemonStats![st.key] / 180) * 100));
              return `
              <div class="dex-stat-cell">
                <span class="dex-st-lbl">${st.short}</span>
                <div class="dex-st-bar"><span class="stat-bg-${st.key.toLowerCase()}" data-bar-pct="${pct}"></span></div>
                <strong class="dex-st-val">${c.pokemonStats![st.key]}</strong>
              </div>`;
            }).join("")
          : STATS.map(
              (st) => `
              <div class="dex-stat-cell">
                <span class="dex-st-lbl">${st.short}</span>
                <div class="dex-st-bar"><span class="stat-bg-${st.key.toLowerCase()}" data-bar-pct="${c.stats[st.key] * 5}"></span></div>
                <strong class="dex-st-val">${c.stats[st.key]}</strong>
              </div>`
            ).join("");
        return `
          <article class="dex-card dex-tier-${tier.id}${deferCls}" data-inspect-card="${escapeHTML(c.id)}">
            <div class="dex-card-top">
              <div class="dex-art${c.universe === "POKEMON" ? " poke-bg" : ""}">
                ${portraitImgHTML(c)}
                <span class="dex-ovr">${isPoke && c.pokemonStats ? c.pokemonStats.bst : c.overall}</span>
              </div>
              <div class="dex-meta">
                <div class="dex-name" title="${escapeHTML(c.name)}">${escapeHTML(c.name)}</div>
                <div class="dex-tags">
                  <span class="dex-uni uni-${c.universe.toLowerCase()}">${escapeHTML(meta.label)}</span>
                  ${isPoke && c.pokemonTypes ? typeBadgesHTML(c.pokemonTypes, true) : `<span class="dex-tier-pill tier-pill-${tier.id}">${escapeHTML(tier.shortTag || tier.label)}</span>`}
                  ${!isPoke ? `<span class="dex-align">${escapeHTML(c.alignment)}</span>` : ""}
                </div>
                <div class="dex-threat">${isPoke && c.pokemonStats ? `BST ${c.pokemonStats.bst} · ${tier.label}` : `THREAT ${c.threatLevel}`}</div>
              </div>
            </div>
            <div class="dex-stats">${statsMarkup}</div>
          </article>`;
      })
      .join("");

    applyDataBarWidths(wrapper);
    while (wrapper.firstChild) frag.appendChild(wrapper.firstChild);
    grid.appendChild(frag);
    this.dexShown += slice.length;

    if (moreWrap) {
      const rem = this.dexFiltered.length - this.dexShown;
      moreWrap.style.display = rem > 0 ? "flex" : "none";
      const btn = moreWrap.querySelector<HTMLButtonElement>("#dexLoadMoreBtn");
      if (btn && rem > 0) btn.textContent = `LOAD MORE (${rem.toLocaleString()} LEFT)`;
    }
  }
}
