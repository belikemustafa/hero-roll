import { UNIVERSE_META, type Character } from "./types";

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
  const clsPart = cls ? ` class="${cls}"` : "";
  const isPoke = c.universe === "POKEMON";
  const pokeCls = isPoke ? " is-pokemon" : "";
  const fallback = c.fallbackPortrait
    ? ` onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${c.fallbackPortrait}';}"`
    : "";
  return `<img${idPart}${clsPart ? ` class="${cls}${pokeCls}"` : pokeCls ? ` class="${pokeCls.trim()}"` : ""} src="${c.portrait}" alt="${escapeHTML(c.name)}" loading="eager" decoding="async"${fallback} />`;
}

export function uniBadgeHTML(c: Character, idAttr = ""): string {
  const meta = UNIVERSE_META[c.universe];
  const idPart = idAttr ? ` id="${idAttr}"` : "";
  return `<span${idPart} class="uni-badge uni-${c.universe.toLowerCase()}" style="--uni-bg:${meta.bg};--uni-fg:${meta.color}">${meta.label}</span>`;
}

/**
 * Hero card component with portrait unobstructed and crisp nameplate BELOW the artwork.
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
  } = {}
): string {
  const size = opts.size ?? "lg";
  const holo = opts.isHolo ? " is-holo" : "";
  const spin = opts.spinning ? " spinning" : "";
  const extra = opts.extraClass ? ` ${opts.extraClass}` : "";
  const frameId = opts.frameId ? ` id="${opts.frameId}"` : "";
  const nameId = opts.nameId ? ` id="${opts.nameId}"` : "";
  const pokeClass = c.universe === "POKEMON" ? " poke-bg" : "";

  return `
    <div${frameId} class="hcard hcard-${size}${holo}${spin}${extra}">
      <div class="hcard-art${pokeClass}">
        ${portraitImgHTML(c, opts.imgId ?? "")}
        ${uniBadgeHTML(c, opts.uniId ?? "")}
        ${opts.isHolo ? `<span class="holo-tag" aria-label="Holo Gold">✨ HOLO</span>` : ""}
        ${opts.topRightPill ? `<span class="hcard-pill">${opts.topRightPill}</span>` : ""}
        ${opts.isHolo ? `<div class="holo-sheen" aria-hidden="true"></div>` : ""}
      </div>
      <div class="hcard-footer">
        <div${nameId} class="hcard-name" title="${escapeHTML(c.name)}">${escapeHTML(c.name)}</div>
        ${opts.subline ? `<div class="hcard-sub">${opts.subline}</div>` : ""}
      </div>
    </div>
  `;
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
