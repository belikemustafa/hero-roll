import { createTypeBadgeNodes, getDefenseProfile, POKE_TYPE_META, typeBadgesHTML } from "./pokemonTypes";
import { POKE_STATS, UNIVERSE_META, type Character } from "./types";

export type CardTier = "common" | "rare" | "epic" | "legendary" | "mythic";

export interface TierMeta {
  id: CardTier;
  label: string;
  shortTag: string;
}

const LOCAL_PORTRAIT_RE = /^\/portraits\/[a-z0-9_-]+\.webp$/i;
const POKE_CDN_RE = /^https:\/\/cdn\.jsdelivr\.net\/gh\/PokeAPI\/sprites@master\/sprites\/pokemon\/other\/official-artwork\/\d+\.png$/;
const POKE_RAW_RE = /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/master\/sprites\/pokemon\/other\/official-artwork\/\d+\.png$/;

export function safePortraitUrl(url: string | undefined): string {
  if (!url) return "";
  if (LOCAL_PORTRAIT_RE.test(url) || POKE_CDN_RE.test(url) || POKE_RAW_RE.test(url)) {
    return url;
  }
  return "";
}

export function applyDataBarWidths(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-bar-pct]").forEach((el) => {
    const raw = Number(el.dataset.barPct);
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(0, Math.min(100, raw));
    el.style.inlineSize = `${clamped}%`;
  });
}

const loadedPortraitUrls = new Set<string>();
const preloadingPortraitUrls = new Set<string>();

export function isPortraitReady(c: Character): boolean {
  const src = safePortraitUrl(c.portrait);
  return Boolean(src) && loadedPortraitUrls.has(src);
}

/** Preloads candidate portrait URLs so card spins and roulette ticks stay portrait-accurate. */
export function preloadPortraits(chars: readonly Character[], limit = 16): void {
  let started = 0;
  for (const c of chars) {
    if (started >= limit) break;
    const src = safePortraitUrl(c.portrait);
    if (!src || loadedPortraitUrls.has(src) || preloadingPortraitUrls.has(src)) continue;
    preloadingPortraitUrls.add(src);
    started++;
    const img = new Image();
    img.decoding = "async";
    const fb = safePortraitUrl(c.fallbackPortrait);
    img.addEventListener(
      "load",
      () => {
        loadedPortraitUrls.add(src);
        preloadingPortraitUrls.delete(src);
      },
      { once: true },
    );
    img.addEventListener(
      "error",
      () => {
        if (fb && !loadedPortraitUrls.has(fb)) {
          const fbImg = new Image();
          fbImg.decoding = "async";
          fbImg.addEventListener(
            "load",
            () => {
              loadedPortraitUrls.add(fb);
              loadedPortraitUrls.add(src);
              preloadingPortraitUrls.delete(src);
            },
            { once: true },
          );
          fbImg.addEventListener(
            "error",
            () => {
              preloadingPortraitUrls.delete(src);
            },
            { once: true },
          );
          fbImg.src = fb;
        } else {
          preloadingPortraitUrls.delete(src);
        }
      },
      { once: true },
    );
    img.src = src;
  }
}

let imgFallbackBound = false;
export function initImageFallbackDelegation(): void {
  if (imgFallbackBound) return;
  imgFallbackBound = true;
  document.addEventListener(
    "load",
    (e) => {
      const target = e.target;
      if (!(target instanceof HTMLImageElement)) return;
      target.classList.remove("is-portrait-loading");
      const attrSrc = target.getAttribute("src");
      if (attrSrc) loadedPortraitUrls.add(attrSrc);
      if (target.currentSrc) loadedPortraitUrls.add(target.currentSrc);
    },
    true,
  );
  document.addEventListener(
    "error",
    (e) => {
      const target = e.target;
      if (!(target instanceof HTMLImageElement)) return;
      const fb = safePortraitUrl(target.dataset.fallbackSrc);
      if (!fb || target.dataset.fbApplied === "1") {
        target.classList.remove("is-portrait-loading");
        return;
      }
      target.dataset.fbApplied = "1";
      target.src = fb;
    },
    true,
  );
}

export function getCardTier(overall: number): TierMeta {
  if (overall >= 95) return { id: "mythic", label: "MYTHIC", shortTag: "✨ MYTHIC" };
  if (overall >= 90) return { id: "legendary", label: "LEGENDARY", shortTag: "★ GOLD" };
  if (overall >= 80) return { id: "epic", label: "EPIC", shortTag: "◆ EPIC" };
  if (overall >= 70) return { id: "rare", label: "RARE", shortTag: "RARE" };
  return { id: "common", label: "COMMON", shortTag: "" };
}

export function escapeHTML(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Safe portrait img markup with delegated Pokémon raw-GitHub fallback and crisp framing. */
export function portraitImgHTML(c: Character, idAttr = "", cls = ""): string {
  const idPart = idAttr ? ` id="${escapeHTML(idAttr)}"` : "";
  const isPoke = c.universe === "POKEMON";
  const classes = [cls, isPoke ? "is-pokemon" : ""].filter(Boolean).join(" ");
  const clsPart = classes ? ` class="${escapeHTML(classes)}"` : "";
  const src = safePortraitUrl(c.portrait);
  const fb = safePortraitUrl(c.fallbackPortrait);
  const fallback = fb ? ` data-fallback-src="${escapeHTML(fb)}"` : "";
  return `<img${idPart}${clsPart} src="${escapeHTML(src)}" alt="${escapeHTML(c.name)}" loading="eager" decoding="async"${fallback} />`;
}

export function createPortraitImgEl(c: Character, cls = ""): HTMLImageElement {
  const img = document.createElement("img");
  const isPoke = c.universe === "POKEMON";
  const classes = [cls, isPoke ? "is-pokemon" : ""].filter(Boolean).join(" ");
  if (classes) img.className = classes;
  img.src = safePortraitUrl(c.portrait);
  img.alt = c.name;
  img.loading = "eager";
  img.decoding = "async";
  const fb = safePortraitUrl(c.fallbackPortrait);
  if (fb) img.dataset.fallbackSrc = fb;
  return img;
}

/** Updates a live spinning/roulette portrait image in-place while resetting delegated fallback state. */
export function updatePortraitImgEl(img: HTMLImageElement | null, c: Character): void {
  if (!img) return;
  delete img.dataset.fbApplied;
  const fb = safePortraitUrl(c.fallbackPortrait);
  if (fb) img.dataset.fallbackSrc = fb;
  else delete img.dataset.fallbackSrc;
  img.alt = c.name;
  img.classList.toggle("is-pokemon", c.universe === "POKEMON");
  const nextSrc = safePortraitUrl(c.portrait);
  if (img.getAttribute("src") !== nextSrc) {
    const seq = String((Number(img.dataset.loadSeq) || 0) + 1);
    img.dataset.loadSeq = seq;
    const ready = loadedPortraitUrls.has(nextSrc);
    if (!ready) img.classList.add("is-portrait-loading");
    else img.classList.remove("is-portrait-loading");

    const done = (ok: boolean) => {
      if (img.dataset.loadSeq !== seq) return;
      if (ok && nextSrc) loadedPortraitUrls.add(nextSrc);
      img.classList.remove("is-portrait-loading");
    };
    img.addEventListener("load", () => done(true), { once: true });
    img.addEventListener(
      "error",
      () => {
        if (img.dataset.loadSeq !== seq) return;
        if (!img.dataset.fbApplied && fb) return;
        done(false);
      },
      { once: true },
    );

    img.src = nextSrc;
    if (img.complete && img.naturalWidth > 0) {
      done(true);
    }
  }
}

export function uniBadgeHTML(c: Character, idAttr = "", hidePokeTypes = false): string {
  const idPart = idAttr ? ` id="${escapeHTML(idAttr)}"` : "";
  if (c.universe === "POKEMON" && c.pokemonTypes?.length && !hidePokeTypes) {
    return `<span${idPart} class="uni-badge-poke-stack">${typeBadgesHTML(c.pokemonTypes, true)}</span>`;
  }
  const meta = UNIVERSE_META[c.universe];
  return `<span${idPart} class="uni-badge uni-${c.universe.toLowerCase()}">${escapeHTML(meta.label)}</span>`;
}

/** Updates a live spinning card's universe/type badge element in-place without innerHTML or inline styles. */
export function updateUniBadgeEl(el: HTMLElement | null, c: Character, hidePokeTypes = false): void {
  if (!el) return;
  if (c.universe === "POKEMON" && c.pokemonTypes?.length && !hidePokeTypes) {
    el.className = "uni-badge-poke-stack";
    el.replaceChildren(...createTypeBadgeNodes(c.pokemonTypes, true));
  } else {
    const meta = UNIVERSE_META[c.universe];
    el.className = `uni-badge uni-${c.universe.toLowerCase()}`;
    el.textContent = meta.label;
  }
}

function mythicSparksHTML(): string {
  return `
    <span class="tier-spark tier-spark-1"></span>
    <span class="tier-spark tier-spark-2"></span>
    <span class="tier-spark tier-spark-3"></span>
    <span class="tier-spark tier-spark-4"></span>
  `;
}

/**
 * Option E (Hybrid Comic + Holo) Hero Card:
 * Unobstructed portrait + crisp nameplate BELOW + automatic 5-tier rarity escalation based on OVR.
 */
export function heroCardHTML(
  c: Character,
  opts: {
    size?: "xl" | "lg" | "md" | "sm";
    isHolo?: boolean;
    spinning?: boolean;
    frameId?: string;
    imgId?: string;
    nameId?: string;
    uniId?: string;
    topRightPill?: string;
    extraClass?: string;
    subline?: string;
    hideTierTag?: boolean;
    neutral?: boolean;
    hidePokeTypes?: boolean;
  } = {}
): string {
  const size = opts.size ?? "lg";
  const isNeutral = Boolean(opts.neutral);
  const tier = getCardTier(c.overall);
  const spin = opts.spinning ? " spinning" : "";
  const extra = opts.extraClass ? ` ${escapeHTML(opts.extraClass)}` : "";
  const frameId = opts.frameId ? ` id="${escapeHTML(opts.frameId)}"` : "";
  const nameId = opts.nameId ? ` id="${escapeHTML(opts.nameId)}"` : "";
  const pokeClass = c.universe === "POKEMON" ? " poke-bg" : "";
  const fxDisabled = isNeutral || document.documentElement.dataset.holoFx === "off";

  const showSweep = !fxDisabled && (tier.id === "epic" || tier.id === "legendary" || tier.id === "mythic");
  const showBurst = !fxDisabled && tier.id === "mythic";
  const showSparks = !fxDisabled && tier.id === "mythic";
  const showTilt = !fxDisabled && (tier.id === "epic" || tier.id === "legendary" || tier.id === "mythic");
  const tierTag = !isNeutral && !opts.hideTierTag && (tier.id === "legendary" || tier.id === "mythic")
    ? `<span class="tier-ribbon-tag tier-tag-${tier.id}">${escapeHTML(tier.shortTag)}</span>`
    : "";
  const tierCls = isNeutral ? "tier-neutral" : `tier-${tier.id}`;
  const showInspectHint = !opts.spinning && opts.frameId !== "kp-roulette-frame" && size !== "sm" && !opts.topRightPill;

  return `
    <div${frameId} class="hcard hcard-${size} ${tierCls}${spin}${extra}"${showTilt ? ' data-holo-tilt="1"' : ""} data-inspect-card="${escapeHTML(c.id)}"${isNeutral ? ' data-inspect-blind="1"' : ""}>
      <div class="hcard-inner">
        <div class="hcard-art${pokeClass}">
          ${showBurst ? `<div class="tier-sunburst" aria-hidden="true"></div>` : ""}
          ${portraitImgHTML(c, opts.imgId ?? "")}
          ${showSweep ? `<div class="tier-sweep" aria-hidden="true"></div>` : ""}
          ${showSparks ? mythicSparksHTML() : ""}
          ${showTilt ? `<div class="tier-foil-glint" aria-hidden="true"></div>` : ""}
          ${uniBadgeHTML(c, opts.uniId ?? "", Boolean(opts.hidePokeTypes))}
          ${showInspectHint ? `<span class="hcard-inspect-hint" aria-hidden="true">i</span>` : ""}
          ${tierTag}
          ${opts.topRightPill ? `<span class="hcard-pill">${escapeHTML(opts.topRightPill)}</span>` : ""}
        </div>
        <div class="hcard-footer">
          <div${nameId} class="hcard-name" title="${escapeHTML(c.name)}">${escapeHTML(c.name)}</div>
          ${opts.subline ? `<div class="hcard-sub">${escapeHTML(opts.subline)}</div>` : ""}
        </div>
      </div>
    </div>
  `;
}

/** Global delegated 3D tilt + specular foil light tracking for Epic/Legendary/Mythic cards. */
let tiltBound = false;
export function initHoloTiltDelegation(): void {
  if (tiltBound) return;
  tiltBound = true;
  let activeCard: HTMLElement | null = null;

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (document.documentElement.dataset.holoFx === "off") return;

    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-holo-tilt="1"]') ?? null;
    if (activeCard && activeCard !== target) {
      activeCard.style.transform = "";
      activeCard.style.willChange = "";
      activeCard = null;
    }
    if (!target || target.classList.contains("spinning")) return;

    activeCard = target;
    target.style.willChange = "transform";
    const r = target.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    const rx = (0.5 - py) * 14;
    const ry = (px - 0.5) * 14;
    target.style.transform = `perspective(700px) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) scale(1.03)`;
    const glint = target.querySelector<HTMLElement>(".tier-foil-glint");
    if (glint) {
      glint.style.opacity = "1";
      glint.style.background = `radial-gradient(circle at ${(px * 100).toFixed(0)}% ${(py * 100).toFixed(0)}%, rgba(255,255,255,0.58), rgba(250,204,21,0.22) 38%, transparent 70%)`;
    }
  });

  document.addEventListener("pointerout", (e) => {
    if (!activeCard) return;
    const rel = e.relatedTarget as HTMLElement | null;
    if (!rel || !activeCard.contains(rel)) {
      activeCard.style.transform = "";
      activeCard.style.willChange = "";
      const glint = activeCard.querySelector<HTMLElement>(".tier-foil-glint");
      if (glint) glint.style.opacity = "0";
      activeCard = null;
    }
  });
}

// =========================================================================
// TAP-TO-EXPAND CARD INFO MODAL (ZERO VISUAL CLUTTER ON BOARD CARDS)
// =========================================================================
const UNIVERSE_DESC: Record<string, string> = {
  MARVEL: "Marvel Comics & MCU",
  DC: "DC Comics & DC Universe",
  ANIME: "Japanese Anime & Manga",
  MOVIES: "Cinema & Blockbuster Films",
  WWE: "WWE Wrestling Superstar",
  POKEMON: "Pokémon Creature (Gen 1–9)",
};

const STAT_META_LIST: Array<{ key: keyof Character["stats"]; short: string; label: string; color: string }> = [
  { key: "STRENGTH", short: "STR", label: "Strength", color: "#f97316" },
  { key: "SPEED", short: "SPD", label: "Speed", color: "#38bdf8" },
  { key: "MAGIC", short: "MAG", label: "Magic", color: "#c084fc" },
  { key: "COMBAT", short: "CMB", label: "Combat", color: "#fb923c" },
  { key: "TECH", short: "TEC", label: "Tech", color: "#22d3ee" },
  { key: "INTELLIGENCE", short: "INT", label: "Intelligence", color: "#4ade80" },
  { key: "POWER", short: "PWR", label: "Power", color: "#f43f5e" },
];

function buildCardSummary(c: Character, blind: boolean): string {
  if (c.universe === "POKEMON" && c.pokemonStats && c.pokemonTypes?.length) {
    const typeStr = c.pokemonTypes.map((t) => POKE_TYPE_META[t].label).join(" / ");
    if (blind) {
      return `${typeStr}-type Pokémon. Exact base stats & rarity tier stay hidden while Hide Tiers is ON in Blind Mode.`;
    }
    const ranked = [...POKE_STATS].sort((a, b) => c.pokemonStats![b.key] - c.pokemonStats![a.key]);
    const top1 = ranked[0];
    const top2 = ranked[1];
    const tier = getCardTier(c.overall);
    return `${typeStr}-type Pokémon (${tier.label} · BST ${c.pokemonStats.bst}). Top base stats: ${top1.label} (${c.pokemonStats[top1.key]}) & ${top2.label} (${c.pokemonStats[top2.key]}).`;
  }
  const origin = UNIVERSE_DESC[c.universe] ?? c.universe;
  const alignLabel = c.alignment === "ANTI-HERO" ? "Anti-Hero" : c.alignment === "VILLAIN" ? "Villain" : "Hero";
  if (blind) {
    return `${origin} ${alignLabel}. Exact stats & rarity tier stay hidden while Hide Tiers is ON in Blind Mode.`;
  }
  const ranked = [...STAT_META_LIST].sort((a, b) => c.stats[b.key] - c.stats[a.key]);
  const top1 = ranked[0];
  const top2 = ranked[1];
  const tier = getCardTier(c.overall);
  return `${origin} ${alignLabel} (${tier.label} · OVR ${c.overall}). Top stats: ${top1.label} (${c.stats[top1.key]}/20) & ${top2.label} (${c.stats[top2.key]}/20).`;
}

let inspectorDialog: HTMLDialogElement | null = null;
let inspectorBound = false;

function ensureInspectorDialog(): HTMLDialogElement {
  if (inspectorDialog) return inspectorDialog;
  const dlg = document.createElement("dialog");
  dlg.id = "cardInspectDialog";
  dlg.className = "comic-dialog comic-modal card-inspect-modal";
  dlg.setAttribute("closedby", "any");
  dlg.setAttribute("aria-label", "Expanded Card Details");
  document.body.appendChild(dlg);
  attachDialogLightDismiss(dlg);
  inspectorDialog = dlg;
  return dlg;
}

export function openCardInspector(c: Character, blind = false): void {
  const dlg = ensureInspectorDialog();
  const meta = UNIVERSE_META[c.universe];
  const tier = getCardTier(c.overall);
  const tierCls = blind ? "tier-neutral" : `tier-${tier.id}`;
  const alignCls = c.alignment.toLowerCase().replace(/[^a-z]/g, "");
  const isPoke = c.universe === "POKEMON" && Boolean(c.pokemonStats && c.pokemonTypes?.length);
  const pokeClass = c.universe === "POKEMON" ? " poke-bg" : "";

  let pokeMatchupHTML = "";
  if (isPoke && c.pokemonTypes) {
    const def = getDefenseProfile(c.pokemonTypes);
    const weakList = [
      ...def.weak4x.map((t) => `<span class="poke-type-pill pt-${t} compact">${POKE_TYPE_META[t].short} 4×</span>`),
      ...def.weak2x.map((t) => `<span class="poke-type-pill pt-${t} compact">${POKE_TYPE_META[t].short} 2×</span>`),
    ];
    const immList = def.immune.map((t) => `<span class="poke-type-pill pt-${t} compact">${POKE_TYPE_META[t].short} 0×</span>`);
    pokeMatchupHTML = `
      <div class="inspect-type-box">
        <div class="inspect-type-row">
          <span class="itr-lbl">WEAK TO:</span>
          <div class="itr-pills">${weakList.length ? weakList.join("") : `<span class="itr-none">None</span>`}</div>
        </div>
        ${
          immList.length
            ? `<div class="inspect-type-row">
                 <span class="itr-lbl">IMMUNE:</span>
                 <div class="itr-pills">${immList.join("")}</div>
               </div>`
            : ""
        }
      </div>`;
  }

  const statsHTML = blind
    ? `<div class="inspect-blind-lock">
         <span>🙈 STATS &amp; RARITY HIDDEN IN BLIND MODE</span>
         <small>Turn off Hide Tiers to reveal ratings while picking.</small>
       </div>`
    : isPoke && c.pokemonStats
    ? `<div class="inspect-stats-list">
         ${POKE_STATS.map((st) => {
           const val = c.pokemonStats![st.key];
           const pct = Math.min(100, Math.round((val / 180) * 100));
           const sk = st.key.toLowerCase();
           return `
             <div class="inspect-stat-row">
               <span class="isr-lbl stat-c-${sk}">${st.short}</span>
               <div class="isr-track"><div class="isr-fill stat-bg-${sk}" data-bar-pct="${pct}"></div></div>
               <strong class="isr-val ${val >= 120 ? "crit" : ""}">${val}</strong>
             </div>`;
         }).join("")}
         <div class="inspect-bst-line"><span>BASE STAT TOTAL (BST)</span><strong>${c.pokemonStats.bst}</strong></div>
       </div>`
    : `<div class="inspect-stats-list">
         ${STAT_META_LIST.map((st) => {
           const val = c.stats[st.key];
           const pct = Math.round((val / 20) * 100);
           const sk = st.key.toLowerCase();
           return `
             <div class="inspect-stat-row">
               <span class="isr-lbl stat-c-${sk}">${st.short}</span>
               <div class="isr-track"><div class="isr-fill stat-bg-${sk}" data-bar-pct="${pct}"></div></div>
               <strong class="isr-val ${val >= 19 ? "crit" : ""}">${val}</strong>
             </div>`;
         }).join("")}
       </div>`;

  dlg.innerHTML = `
    <div class="modal-head">
      <div class="inspect-head-badges">
        <span class="uni-badge uni-${c.universe.toLowerCase()} inline-uni">${meta.icon} ${escapeHTML(meta.label)}</span>
        ${isPoke && c.pokemonTypes ? typeBadgesHTML(c.pokemonTypes, false) : `<span class="inspect-align-pill align-${alignCls}">${escapeHTML(c.alignment)}</span>`}
        ${!blind ? `<span class="dex-tier-pill tier-pill-${tier.id}">${escapeHTML(tier.shortTag || tier.label)} · ${isPoke && c.pokemonStats ? `BST ${c.pokemonStats.bst}` : `OVR ${c.overall}`}</span>` : ""}
      </div>
      <button type="button" class="modal-close-btn" id="closeInspectBtn" aria-label="Close card details">✕</button>
    </div>
    <div class="modal-body inspect-body">
      <div class="inspect-hero-top">
        <div class="hcard inspect-art-frame ${tierCls}">
          <div class="hcard-inner">
            <div class="hcard-art${pokeClass}">${portraitImgHTML(c)}</div>
          </div>
        </div>
        <div class="inspect-hero-meta">
          <h3 class="inspect-name">${escapeHTML(c.name)}</h3>
          <div class="inspect-origin">${escapeHTML(UNIVERSE_DESC[c.universe] ?? c.universe)}</div>
          <p class="inspect-bio">${escapeHTML(buildCardSummary(c, blind))}</p>
        </div>
      </div>
      ${pokeMatchupHTML}
      ${statsHTML}
    </div>
  `;

  applyDataBarWidths(dlg);
  dlg.querySelector("#closeInspectBtn")?.addEventListener("click", () => void closeDialogAnimated(dlg));
  dlg.removeAttribute("data-closing");
  if (!dlg.open) dlg.showModal();
}

export function initCardInspector(lookupById: (id: string) => Character | undefined, onOpenSound?: () => void): void {
  if (inspectorBound) return;
  inspectorBound = true;

  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const cardEl = target.closest<HTMLElement>("[data-inspect-card]");
    if (!cardEl) return;
    if (cardEl.classList.contains("spinning")) return;
    if (cardEl.id === "kp-roulette-frame") return; // Roulette tap locks card
    if (target.closest("button") && target.closest("button") !== cardEl) return;
    const id = cardEl.dataset.inspectCard;
    if (!id) return;
    const char = lookupById(id);
    if (char) {
      onOpenSound?.();
      openCardInspector(char, cardEl.dataset.inspectBlind === "1");
    }
  });
}

let supportsDisplayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.transitionProperty = "display";
  probe.style.transitionDuration = "1s";
  probe.style.transitionBehavior = "allow-discrete";
  probe.style.display = "block";
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.("overlay", "auto")) && canTransitionDisplay();
}

/**
 * Animates top-layer <dialog> exit natively where `overlay` + discrete `display`
 * transitions are supported, or via `data-closing` + `getAnimations()` fallback.
 */
export async function closeDialogAnimated(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute("data-closing")) return;
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => window.setTimeout(r, 320)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }
  if (dialog.open) dialog.close();
}

/**
 * Light-dismiss fallback for browsers without native <dialog closedby="any"> support (e.g. Safari),
 * plus cancel-event interception for smooth top-layer exit animations.
 */
export function attachDialogLightDismiss(dialog: HTMLDialogElement): void {
  dialog.addEventListener("cancel", (event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      void closeDialogAnimated(dialog);
    }
  });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) void closeDialogAnimated(dialog);
    });
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    return true;
  } catch {
    return false;
  }
}
