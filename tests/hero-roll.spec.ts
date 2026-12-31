import { expect, test, type Page } from "@playwright/test";
import { buildContentSecurityPolicy } from "../worker/index";

const STAT_KEYS = [
  "STRENGTH",
  "SPEED",
  "MAGIC",
  "COMBAT",
  "TECH",
  "INTELLIGENCE",
  "POWER",
] as const;

// Minimal valid 1x1 transparent PNG for deterministic offline sprite stubs
const STUB_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

interface GuardState {
  consoleErrors: string[];
  pageErrors: string[];
  cspViolations: string[];
}

async function setupDeterministicHardenedPage(page: Page): Promise<GuardState> {
  const guards: GuardState = {
    consoleErrors: [],
    pageErrors: [],
    cspViolations: [],
  };

  page.on("pageerror", (err) => {
    guards.pageErrors.push(err.message);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      guards.consoleErrors.push(msg.text());
    }
  });

  await page.addInitScript(() => {
    const violations: string[] = [];
    (window as unknown as { __cspViolations: string[] }).__cspViolations = violations;
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push(`${event.violatedDirective} -> ${event.blockedURI || "inline"}`);
    });
  });

  // Stub external fonts and Pokémon CDN sprites so tests are 100% deterministic offline
  await page.route(/^https:\/\/fonts\.googleapis\.com\/.*/i, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.route(/^https:\/\/fonts\.gstatic\.com\/.*/i, (route) =>
    route.fulfill({ status: 200, contentType: "font/woff2", body: Buffer.alloc(0) }),
  );
  await page.route(/^https:\/\/(cdn\.jsdelivr\.net|raw\.githubusercontent\.com)\/.*/i, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: STUB_PNG }),
  );

  // Inject the exact production CSP (HTTP variant for localhost preview) on document responses
  await page.route("http://127.0.0.1:4173/", async (route) => {
    const response = await route.fetch();
    const headers = {
      ...response.headers(),
      "content-security-policy": buildContentSecurityPolicy(false),
    };
    await route.fulfill({ response, headers });
  });

  return guards;
}

async function assertNoGuardsTripped(page: Page, guards: GuardState): Promise<void> {
  const domCspViolations = await page.evaluate(
    () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
  );
  guards.cspViolations.push(...domCspViolations);
  expect(guards.pageErrors, "Expected zero uncaught page errors").toEqual([]);
  expect(guards.consoleErrors, "Expected zero console errors").toEqual([]);
  expect(guards.cspViolations, "Expected zero CSP violations under strict zero-unsafe-inline policy").toEqual([]);
}

async function assertNoViewportOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    docScrollWidth: document.documentElement.scrollWidth,
    docClientWidth: document.documentElement.clientWidth,
    docScrollHeight: document.documentElement.scrollHeight,
    docClientHeight: document.documentElement.clientHeight,
  }));
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.docScrollHeight).toBeLessThanOrEqual(metrics.docClientHeight + 1);
}

async function pickMode(page: Page, mode: string): Promise<void> {
  await page.locator("#allModesBtn").click();
  await expect(page.locator("#modes-dialog")).toBeVisible();
  await page.locator(`[data-pick-mode="${mode}"]`).click();
  await expect(page.locator("#modes-dialog")).toBeHidden();
}

test.describe("Hero Roll — 7-Stat Roll & 1–10 Kill Me / Protect Me", () => {
  test("7-Stat Roll full round: reroll, fill all 7 stat slots, tally outcome, play again", async ({
    page,
  }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.goto("/");

    await expect(page.locator(".stat-game-v4")).toBeVisible();
    await assertNoViewportOverflow(page);

    // Reroll once and verify button decrements and disables
    const rerollBtn = page.locator("#statRerollBtn");
    await expect(rerollBtn).toBeEnabled();
    await expect(rerollBtn).toContainText("(1)");
    await rerollBtn.click();
    await expect(rerollBtn).toContainText("(0)");
    await expect(rerollBtn).toBeDisabled();

    // Fill all 7 stat slots waiting cleanly for each card spin to settle
    for (const statKey of STAT_KEYS) {
      const slot = page.locator(`[data-stat-slot="${statKey}"]`);
      await expect(slot).toBeEnabled({ timeout: 10_000 });
      await slot.click();
      await expect(slot).toHaveClass(/filled/);
    }

    // Verify filled card stays crisp (opacity 1) and opens Card Inspector on click
    const filledStr = page.locator('[data-stat-slot="STRENGTH"]');
    const filledOpacity = await filledStr.evaluate((el) => getComputedStyle(el).opacity);
    expect(filledOpacity).toBe("1");

    // Verify tally completes and outcome banner renders
    const outcomeBanner = page.locator(".outcome-banner");
    await expect(outcomeBanner).toBeVisible({ timeout: 15_000 });
    await expect(outcomeBanner.locator(".outcome-word")).toContainText(/VICTORY!|DEFEATED!/);
    await assertNoViewportOverflow(page);

    // Tap filled card after tally to inspect its details
    await filledStr.click();
    await expect(page.locator("#cardInspectDialog")).toBeVisible();
    await page.locator("#closeInspectBtn").click();
    await expect(page.locator("#cardInspectDialog")).toBeHidden();

    // Play Again resets board cleanly and keeps live score visible (even on mobile)
    await page.locator("#statPlayAgain").click();
    await expect(page.locator(".stat-slot.open")).toHaveCount(7);
    await expect(page.locator(".score-compact")).toBeVisible();
    await expect(page.locator("#statRerollBtn")).toBeEnabled({ timeout: 10_000 });
    await expect(page.locator("#statRerollBtn")).toContainText("(1)");

    await assertNoGuardsTripped(page, guards);
  });

  test("1–10 Kill Me / Protect Me — Roulette (1→10) + 1v1 Knockout Clash", async ({ page }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.goto("/");

    await pickMode(page, "kp");
    await expect(page.locator(".kp-game")).toBeVisible();
    await assertNoViewportOverflow(page);

    // Verify 5 Kill slots + 5 Protect slots in separate groups
    await expect(page.locator(".kp-group-kill .kp-slot")).toHaveCount(5);
    await expect(page.locator(".kp-group-protect .kp-slot")).toHaveCount(5);
    await expect(page.locator('[data-kp-sub="roulette"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-kp-verdict="knockout"]')).toHaveAttribute("aria-pressed", "true");

    // Verify roulette card stays neutral (no stale Legendary Gold badge while spinning)
    const rouletteFrame = page.locator("#kp-roulette-frame");
    await expect(rouletteFrame).toHaveClass(/tier-neutral/);
    await expect(rouletteFrame.locator(".tier-ribbon-tag")).toHaveCount(0);

    // Lock slot #1 via keyboard Enter on roulette frame (accessibility check)
    await rouletteFrame.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-kp-slot="0"]')).toHaveClass(/filled/);

    const kpSlot0Opacity = await page
      .locator('[data-kp-slot="0"]')
      .evaluate((el) => getComputedStyle(el).opacity);
    expect(kpSlot0Opacity).toBe("1");

    // Lock remaining slots 2..10 via Lock button
    const lockBtn = page.locator("#kpLockBtn");
    for (let slotNum = 2; slotNum <= 10; slotNum++) {
      await expect(lockBtn).toContainText(`LOCK #${slotNum}!`);
      await lockBtn.click();
      await expect(page.locator(`[data-kp-slot="${slotNum - 1}"]`)).toHaveClass(/filled/);
    }

    // Wait for all 5 knockout clash pairs to resolve and final verdict to render
    const clashPanel = page.locator(".kp-clash-panel");
    await expect(clashPanel).toBeVisible();
    const clashBox = await clashPanel.boundingBox();
    expect(clashBox?.width ?? 0).toBeGreaterThanOrEqual(300);
    await expect(page.locator(".kp-pair-row:not(.waiting)")).toHaveCount(5, { timeout: 15_000 });
    await expect(page.locator(".kp-final-verdict")).toContainText(/YOU SURVIVED!|ELIMINATED!/);
    await assertNoViewportOverflow(page);

    // Play Again resets ladder back to 10 empty slots
    await page.locator("#kpPlayAgainBtn").click();
    await expect(page.locator(".kp-slot.filled")).toHaveCount(0);
    await expect(page.locator("#kpLockBtn")).toContainText("LOCK #1!");

    await assertNoGuardsTripped(page, guards);
  });

  test("1–10 Kill Me / Protect Me — Blind Pick out-of-order + Total Score meter", async ({
    page,
  }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.goto("/");

    await pickMode(page, "kp");
    await expect(page.locator(".kp-game")).toBeVisible();

    // Switch to Blind Pick + Total Score verdict
    await page.locator('[data-kp-sub="blind"]').click();
    await expect(page.locator('[data-kp-sub="blind"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-kp-verdict="total"]').click();
    await expect(page.locator('[data-kp-verdict="total"]')).toHaveAttribute("aria-pressed", "true");

    // Pick all 10 slots out-of-order
    const order = [9, 0, 5, 4, 7, 2, 8, 1, 6, 3];
    for (const idx of order) {
      const slot = page.locator(`[data-kp-slot="${idx}"]`);
      await expect(slot).toBeEnabled({ timeout: 10_000 });
      await slot.click();
      await expect(slot).toHaveClass(/filled/);
    }

    // Verify Total Score verdict box & CSSOM-hydrated clash meter widths (zero inline style attr)
    const verdictBox = page.locator(".kp-verdict-box");
    await expect(verdictBox).toBeVisible({ timeout: 10_000 });
    await expect(verdictBox.locator(".outcome-word")).toContainText(/YOU SURVIVED!|ELIMINATED!/);
    await expect(verdictBox.locator(".kp-mvp-pill")).toHaveCount(2);

    const barSizes = await page.evaluate(() => {
      const kill = document.querySelector<HTMLElement>(".kp-bar-kill");
      const prot = document.querySelector<HTMLElement>(".kp-bar-protect");
      return {
        killInline: kill?.style.inlineSize ?? "",
        protInline: prot?.style.inlineSize ?? "",
      };
    });
    expect(barSizes.killInline).toMatch(/^\d+(\.\d+)?%$/);
    expect(barSizes.protInline).toMatch(/^\d+(\.\d+)?%$/);
    await assertNoViewportOverflow(page);

    await assertNoGuardsTripped(page, guards);
  });

  test("prefers-reduced-motion: suppresses spatial animations while keeping cards visible and playable", async ({
    page,
  }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page.locator(".stat-game-v4")).toBeVisible();

    const statMotion = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>("#stat-draw-frame");
      const slot = document.querySelector<HTMLElement>('[data-stat-slot="STRENGTH"]');
      return {
        cardAnim: card ? getComputedStyle(card).animationName : null,
        cardOpacity: card ? getComputedStyle(card).opacity : null,
        slotOpacity: slot ? getComputedStyle(slot).opacity : null,
      };
    });
    expect(statMotion.cardAnim).toBe("none");
    expect(statMotion.cardOpacity).toBe("1");
    expect(statMotion.slotOpacity).toBe("1");

    // Lock one 7-Stat slot and confirm reduced-motion reveal settles quickly
    await page.locator('[data-stat-slot="STRENGTH"]').click();
    await expect(page.locator('[data-stat-slot="STRENGTH"]')).toHaveClass(/filled/);
    await expect(page.locator('[data-stat-slot="SPEED"]')).toBeEnabled({ timeout: 5_000 });

    // Switch to Kill / Protect and verify target slot has no infinite pulse animation
    await pickMode(page, "kp");
    await expect(page.locator(".kp-game")).toBeVisible();

    const kpMotion = await page.evaluate(() => {
      const target = document.querySelector<HTMLElement>(".kp-slot.active-target");
      const frame = document.querySelector<HTMLElement>("#kp-roulette-frame");
      return {
        targetAnim: target ? getComputedStyle(target).animationName : null,
        frameAnim: frame ? getComputedStyle(frame).animationName : null,
        frameOpacity: frame ? getComputedStyle(frame).opacity : null,
      };
    });
    expect(kpMotion.targetAnim).toBe("none");
    expect(kpMotion.frameAnim).toBe("none");
    expect(kpMotion.frameOpacity).toBe("1");

    await page.locator("#kpLockBtn").click();
    await expect(page.locator('[data-kp-slot="0"]')).toHaveClass(/filled/);

    await assertNoGuardsTripped(page, guards);
  });

  test("client storage hardening sanitizes poisoned records and prevents prototype pollution", async ({
    page,
  }) => {
    const guards = await setupDeterministicHardenedPage(page);

    await page.addInitScript(() => {
      localStorage.setItem(
        "heroroll_records_v5",
        '{"fraudBest":-999,"rankBestStreak":1e30,"dailyCompleted":{"__proto__":{"polluted":"yes"},"bad-key":"x","2026-12-30":"ok"}}',
      );
      localStorage.setItem(
        "heroroll_settings_v5",
        '{"difficulty":"INVALID","kpVerdictMode":"bogus","selectedUniverses":["HACKED","MARVEL","MARVEL"]}',
      );
    });

    await page.goto("/");
    await expect(page.locator(".stat-game-v4")).toBeVisible();

    const prototypePolluted = await page.evaluate(
      () => ({} as Record<string, unknown>).polluted !== undefined,
    );
    expect(prototypePolluted).toBe(false);

    // Open Sidebar drawer and check sanitized Spot the Fraud record is 0 (not -999)
    await page.locator("#settingsBtn").click();
    const settingsDialog = page.locator("#settings-dialog");
    await expect(settingsDialog).toBeVisible();
    await expect(settingsDialog.locator(".records-strip")).toContainText("0");
    await expect(settingsDialog.locator(".records-strip")).not.toContainText("-999");

    await assertNoGuardsTripped(page, guards);
  });

  test("choreography & dialog animations across Blind Rank, $15 Dream Team, Survival Crew, Spot the Fraud, and Card Inspector", async ({
    page,
  }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.goto("/");

    // Open Card Inspector from active draw card and close via animated close button
    await page.locator("#stat-draw-frame").click();
    const inspectDialog = page.locator("#cardInspectDialog");
    await expect(inspectDialog).toBeVisible();
    await expect(inspectDialog).toHaveClass(/comic-dialog/);
    await inspectDialog.locator("#closeInspectBtn").click();
    await expect(inspectDialog).toBeHidden();

    // Blind Rank: verify entrance & lock slot + no redundant Rank #1 label in Rank 10
    await pickMode(page, "rank");
    await expect(page.locator(".rank-game")).toBeVisible();
    await assertNoViewportOverflow(page);
    const firstRankSlot = page.locator('[data-rank-slot="0"]');
    await expect(firstRankSlot).toBeEnabled({ timeout: 10_000 });
    await firstRankSlot.click();
    await expect(firstRankSlot).toHaveClass(/filled/);
    await page.locator('[data-rank-size="10"]').click();
    await expect(page.locator(".rank-ladder.ladder-10")).toBeVisible();
    await expect(page.locator(".rank-ladder.ladder-10")).not.toContainText("RANK #1");

    // $15 Dream Team: verify pick animation class, canonical stat labels & zero overflow
    await pickMode(page, "budget");
    await expect(page.locator(".budget-role-stage")).toBeVisible();
    await assertNoViewportOverflow(page);
    const budgetText = await page.locator(".budget-role-board").innerText();
    expect(budgetText).not.toMatch(/\b(SPE|POW|COM)\b/);
    const firstPick = page.locator('[data-brow="0"][data-bcol="1"]');
    await firstPick.click();
    await expect(firstPick).toHaveClass(/picked/);

    // Survival Crew: lock first role, verify opaque filled card, canonical labels & tap-to-inspect
    await pickMode(page, "crew");
    await expect(page.locator(".crew-stage")).toBeVisible();
    await assertNoViewportOverflow(page);
    const firstCrew = page.locator('[data-crew-slot="0"]');
    await firstCrew.click();
    await expect(firstCrew).toHaveClass(/filled/);
    const crewOpacity = await firstCrew.evaluate((el) => getComputedStyle(el).opacity);
    expect(crewOpacity).toBe("1");
    const crewText = await page.locator(".crew-grid").innerText();
    expect(crewText).not.toMatch(/\b(SPE|POW|COM)\b/);
    await firstCrew.click();
    await expect(inspectDialog).toBeVisible();
    await inspectDialog.locator("#closeInspectBtn").click();
    await expect(inspectDialog).toBeHidden();

    // Spot the Fraud: verify compositor-only transform: scaleX fuse bar (no inlineSize layout transition)
    await pickMode(page, "fraud");
    await expect(page.locator(".fraud-stage")).toBeVisible();
    await assertNoViewportOverflow(page);
    const fuseStyle = await page.evaluate(() => {
      const el = document.getElementById("fraudFuseFill");
      return {
        transform: el?.style.transform ?? "",
        inlineSize: el?.style.inlineSize ?? "",
      };
    });
    expect(fuseStyle.transform).toMatch(/^scaleX\(/);
    expect(fuseStyle.inlineSize).toBe("");

    await assertNoGuardsTripped(page, guards);
  });

  test("Dream League: 2P Pass & Play draft with 5 rerolls, zero-peek handoff, automated live round-robin league & podium", async ({
    page,
  }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.goto("/");

    await pickMode(page, "league");
    await expect(page.locator(".league-setup-stage")).toBeVisible();
    await assertNoViewportOverflow(page);

    // Select 2 players and start draft
    await page.locator('[data-league-pcount="2"]').click();
    await page.locator("#leagueStartDraftBtn").click();
    await expect(page.locator(".league-draft-stage")).toBeVisible();
    await assertNoViewportOverflow(page);

    // Use 1 of 5 rerolls
    const rerollBtn = page.locator("#leagueRerollBtn");
    await expect(rerollBtn).toContainText("5 LEFT");
    await rerollBtn.click();
    await expect(rerollBtn).toContainText("4 LEFT");

    // Draft all 6 roles for Player 1
    for (let i = 0; i < 6; i++) {
      const slot = page.locator(`[data-league-role="${i}"]`);
      await expect(slot).toBeEnabled({ timeout: 5_000 });
      await slot.click();
    }

    // Zero-peek Pass-the-Phone handoff to Player 2
    await expect(page.locator("#leagueNextPlayerBtn")).toBeVisible();
    await assertNoViewportOverflow(page);
    await page.locator("#leagueNextPlayerBtn").click();
    await expect(page.locator(".league-draft-stage")).toBeVisible();

    // Draft all 6 roles for Player 2
    for (let i = 0; i < 6; i++) {
      const slot = page.locator(`[data-league-role="${i}"]`);
      await expect(slot).toBeEnabled({ timeout: 5_000 });
      await slot.click();
    }

    // Live automated round-robin broadcast starts
    await expect(page.locator(".league-live-stage")).toBeVisible({ timeout: 10_000 });
    await assertNoViewportOverflow(page);

    // Toggle 2x speed and skip through all 6 league fixtures to reach the Champion Podium
    await page.locator("#leagueSpeedBtn").click();
    for (let m = 0; m < 14; m++) {
      const podium = page.locator(".league-final-stage");
      if (await podium.isVisible()) break;
      const skipBtn = page.locator("#leagueSkipMatchBtn");
      if (await skipBtn.isVisible()) {
        await skipBtn.click();
      }
      await page.waitForTimeout(200);
    }

    await expect(page.locator(".league-final-stage")).toBeVisible({ timeout: 15_000 });
    await assertNoViewportOverflow(page);

    // Universal Restart button resets back to League setup cleanly
    await page.locator("#globalRestartBtn").click();
    await expect(page.locator(".league-setup-stage")).toBeVisible();

    await assertNoGuardsTripped(page, guards);
  });

  test("small phone (375x667): zero viewport overflow across all 8 modes", async ({ page }) => {
    const guards = await setupDeterministicHardenedPage(page);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const modes = ["stat", "kp", "rank", "statrank", "budget", "crew", "fraud", "league"] as const;
    for (const mode of modes) {
      await pickMode(page, mode);
      await page.waitForTimeout(120);
      await assertNoViewportOverflow(page);
    }

    await assertNoGuardsTripped(page, guards);
  });
});
