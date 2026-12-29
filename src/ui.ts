import { UNIVERSE_META, type Character } from "./types";

export type CardTier = "common" | "rare" | "epic" | "legendary" | "mythic";

export interface TierMeta {
  id: CardTier;
  label: string;
  shortTag: string;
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
    .replace(/"/g, "&quot;");
}

/** Safe portrait img markup with Pokémon raw-GitHub fallback and crisp framing. */
export function portraitImgHTML(c: Character, idAttr = "", cls = ""): string {
  const idPart = idAttr ? ` id="${idAttr}"` : "";
  const isPoke = c.universe === "POKEMON";
  const classes = [cls, isPoke ? "is-pokemon" : ""].filter(Boolean).join(" ");
  const clsPart = classes ? ` class="${classes}"` : "";
  const fallback = c.fallbackPortrait
    ? ` onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${c.fallbackPortrait}';}"`
    : "";
  return `<img${idPart}${clsPart} src="${c.portrait}" alt="${escapeHTML(c.name)}" loading="eager" decoding="async"${fallback} />`;
}

export function uniBadgeHTML(c: Character, idAttr = ""): string {
  const meta = UNIVERSE_META[c.universe];
  const idPart = idAttr ? ` id="${idAttr}"` : "";
  return `<span${idPart} class="uni-badge uni-${c.universe.toLowerCase()}" style="--uni-bg:${meta.bg};--uni-fg:${meta.color}">${meta.label}</span>`;
}

function mythicSparksHTML(): string {
  return `
    <span class="tier-spark" style="left:14%;bottom:10%;animation-delay:0s"></span>
    <span class="tier-spark" style="left:46%;bottom:8%;animation-delay:0.55s"></span>
    <span class="tier-spark" style="left:78%;bottom:14%;animation-delay:1.1s"></span>
    <span class="tier-spark" style="left:28%;bottom:20%;animation-delay:1.55s"></span>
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
  } = {}
): string {
  const size = opts.size ?? "lg";
  const isNeutral = Boolean(opts.neutral);
  const tier = getCardTier(c.overall);
  const spin = opts.spinning ? " spinning" : "";
  const extra = opts.extraClass ? ` ${opts.extraClass}` : "";
  const frameId = opts.frameId ? ` id="${opts.frameId}"` : "";
  const nameId = opts.nameId ? ` id="${opts.nameId}"` : "";
  const pokeClass = c.universe === "POKEMON" ? " poke-bg" : "";
  const fxDisabled = isNeutral || document.documentElement.dataset.holoFx === "off";

  const showSweep = !fxDisabled && (tier.id === "epic" || tier.id === "legendary" || tier.id === "mythic");
  const showBurst = !fxDisabled && tier.id === "mythic";
  const showSparks = !fxDisabled && tier.id === "mythic";
  const showTilt = !fxDisabled && (tier.id === "epic" || tier.id === "legendary" || tier.id === "mythic");
  const tierTag = !isNeutral && !opts.hideTierTag && (tier.id === "legendary" || tier.id === "mythic")
    ? `<span class="tier-ribbon-tag tier-tag-${tier.id}">${tier.shortTag}</span>`
    : "";
  const tierCls = isNeutral ? "tier-neutral" : `tier-${tier.id}`;

  return `
    <div${frameId} class="hcard hcard-${size} ${tierCls}${spin}${extra}"${showTilt ? ' data-holo-tilt="1"' : ""}>
      <div class="hcard-inner">
        <div class="hcard-art${pokeClass}">
          ${showBurst ? `<div class="tier-sunburst" aria-hidden="true"></div>` : ""}
          ${portraitImgHTML(c, opts.imgId ?? "")}
          ${showSweep ? `<div class="tier-sweep" aria-hidden="true"></div>` : ""}
          ${showSparks ? mythicSparksHTML() : ""}
          ${showTilt ? `<div class="tier-foil-glint" aria-hidden="true"></div>` : ""}
          ${uniBadgeHTML(c, opts.uniId ?? "")}
          ${tierTag}
          ${opts.topRightPill ? `<span class="hcard-pill">${opts.topRightPill}</span>` : ""}
        </div>
        <div class="hcard-footer">
          <div${nameId} class="hcard-name" title="${escapeHTML(c.name)}">${escapeHTML(c.name)}</div>
          ${opts.subline ? `<div class="hcard-sub">${opts.subline}</div>` : ""}
        </div>
      </div>
    </div>
  `;
}

/**
 * Option C Flush Banner Card:
 * Big unobstructed square portrait on the left + category/tier badges, bold name,
 * subtitle, and action slot cleanly stacked on the right (zero overlays on face).
 */
export function heroBannerCardHTML(
  c: Character,
  opts: {
    neutral?: boolean;
    spinning?: boolean;
    frameId?: string;
    imgId?: string;
    nameId?: string;
    uniId?: string;
    subline?: string;
    actionHTML?: string;
  } = {}
): string {
  const isNeutral = Boolean(opts.neutral);
  const tier = getCardTier(c.overall);
  const spin = opts.spinning ? " spinning" : "";
  const frameId = opts.frameId ? ` id="${opts.frameId}"` : "";
  const nameId = opts.nameId ? ` id="${opts.nameId}"` : "";
  const pokeClass = c.universe === "POKEMON" ? " poke-bg" : "";
  const fxDisabled = isNeutral || document.documentElement.dataset.holoFx === "off";

  const showSweep = !fxDisabled && (tier.id === "epic" || tier.id === "legendary" || tier.id === "mythic");
  const showBurst = !fxDisabled && tier.id === "mythic";
  const showSparks = !fxDisabled && tier.id === "mythic";
  const showTilt = !fxDisabled && (tier.id === "epic" || tier.id === "legendary" || tier.id === "mythic");
  const tierTag = !isNeutral && (tier.id === "legendary" || tier.id === "mythic")
    ? `<span class="tier-ribbon-tag inline-tier-tag tier-tag-${tier.id}">${tier.shortTag}</span>`
    : "";
  const tierCls = isNeutral ? "tier-neutral" : `tier-${tier.id}`;

  return `
    <div${frameId} class="hcard rank-banner-card ${tierCls}${spin}"${showTilt ? ' data-holo-tilt="1"' : ""}>
      <div class="rank-banner-inner">
        <div class="rank-banner-art${pokeClass}">
          ${showBurst ? `<div class="tier-sunburst" aria-hidden="true"></div>` : ""}
          ${portraitImgHTML(c, opts.imgId ?? "")}
          ${showSweep ? `<div class="tier-sweep" aria-hidden="true"></div>` : ""}
          ${showSparks ? mythicSparksHTML() : ""}
          ${showTilt ? `<div class="tier-foil-glint" aria-hidden="true"></div>` : ""}
        </div>
        <div class="rank-banner-body">
          <div class="rank-banner-badges">
            ${uniBadgeHTML(c, opts.uniId ?? "")}
            ${tierTag}
          </div>
          <div${nameId} class="rank-banner-name" title="${escapeHTML(c.name)}">${escapeHTML(c.name)}</div>
          ${opts.subline ? `<div class="rank-banner-sub">${opts.subline}</div>` : ""}
          ${opts.actionHTML ?? ""}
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
      activeCard = null;
    }
    if (!target || target.classList.contains("spinning")) return;

    activeCard = target;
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
      const glint = activeCard.querySelector<HTMLElement>(".tier-foil-glint");
      if (glint) glint.style.opacity = "0";
      activeCard = null;
    }
  });
}

/**
 * Light-dismiss fallback for browsers without native <dialog closedby="any"> support (e.g. Safari).
 */
export function attachDialogLightDismiss(dialog: HTMLDialogElement): void {
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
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
