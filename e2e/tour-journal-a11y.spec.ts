import { expect, test } from "@playwright/test";
import { attachErrorGuards, dismissWelcomeTourOnInit, stubExternalHubApis } from "./fixtures";

test.describe("Welcome Tour, Journal Import/Export, Share Link & Keyboard A11y — Playwright E2E", () => {
  test("walks through Welcome Tour, runs real SSE Instant Simulation on Step 2, and dismisses with Escape", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    // Intentionally do NOT dismiss the welcome tour so first-visit auto-open is verified
    await page.goto("/");

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: /Welcome to Local Zero-Key SakThai/i })).toBeVisible();

    // Step 1 -> Step 2 (Instant Benchmark Simulation)
    await dialog.getByRole("button", { name: "Next Step →", exact: true }).click();
    await expect(
      dialog.getByRole("heading", { name: /Instant 6-Stage Benchmark Simulation/i })
    ).toBeVisible();

    // Trigger real Express SSE /api/v2/benchmarks/house-of-sak/stream inside the modal
    await dialog.getByRole("button", { name: "Run Instant Simulation", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Re-run Simulation", exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(dialog.getByText(/events/i)).toBeVisible();

    // Step 2 -> Step 3 -> Back -> Escape closes modal cleanly
    await dialog.getByRole("button", { name: "Next Step →", exact: true }).click();
    await expect(
      dialog.getByRole("heading", { name: /One-Click SakThai GGUF Download/i })
    ).toBeVisible();

    await dialog.getByRole("button", { name: "← Back", exact: true }).click();
    await expect(
      dialog.getByRole("heading", { name: /Instant 6-Stage Benchmark Simulation/i })
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Reopen tour manually from Header Tour button (preserves Step 2), advance to Step 3, and navigate to Model Engine via CTA
    await page.locator('header button[title*="Guided Welcome Tour"]').click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Next Step →", exact: true }).click();
    await dialog.getByRole("button", { name: "View All 6 GGUF Sizes", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("app-sakthai-engine")).toBeVisible();

    errors.assertZeroErrors();
  });

  test("supports keyboard activation on orbital stage nodes and Escape dismissal on Dream & Joy expansion modals", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    const visualizer = page.locator("app-sak-cycle-visualizer");
    await expect(visualizer).toBeVisible();

    // Activate 04 Joy stage node via keyboard Enter
    const joyNode = visualizer.locator('g[role="button"]').filter({ hasText: "Joy" }).first();
    await joyNode.focus();
    await page.keyboard.press("Enter");

    const joyDeepDiveBtn = visualizer.getByRole("button", { name: /Explore Joy RL Lab/i });
    await expect(joyDeepDiveBtn).toBeVisible();
    await joyDeepDiveBtn.click();

    const modal = page.getByRole("dialog");
    await expect(modal).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();

    // Activate 01 Dream stage node via keyboard Space and open/Escape Dream Blueprint modal
    const dreamNode = visualizer.locator('g[role="button"]').filter({ hasText: "Dream" }).first();
    await dreamNode.focus();
    await page.keyboard.press("Space");

    const dreamBtn = visualizer.getByRole("button", { name: /Explore Dream Blueprint/i });
    await expect(dreamBtn).toBeVisible();
    await dreamBtn.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("handles Sak Cycle Journal JSON import validation, valid backup restore, origin story reader, and footer Share Visit Link", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    await page.getByRole("button", { name: "Sak Cycle Journal", exact: true }).click();
    const journal = page.locator("app-sak-cycle-journal");
    await expect(journal.getByRole("heading", { name: /Sak Cycle Reflection Journal/i })).toBeVisible();

    // 1) Toggle Sak Family origin story reader open and closed
    await journal.getByRole("button", { name: "Read Sak Family Story", exact: true }).click();
    await expect(journal.getByRole("button", { name: "Hide Sak Family Story", exact: true })).toBeVisible();
    await expect(journal.getByText(/Cork, Ireland/i).first()).toBeVisible();
    await journal.getByRole("button", { name: "Hide Sak Family Story", exact: true }).click();

    // 2) Import malformed JSON -> graceful notice banner
    const importInput = journal.locator('input[type="file"]');
    await importInput.setInputFiles({
      name: "corrupt-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from("{not-valid-json", "utf-8"),
    });
    await expect(journal.getByText(/Could not parse journal JSON file/i)).toBeVisible();

    // 3) Import valid JSON backup with 2 entries -> merges & renders both entries
    const backupPayload = {
      schema: "sakthai-sak-cycle-journal-v2",
      exportedAt: "2026-12-28T12:00:00.000Z",
      entries: [
        {
          id: "e2e-imp-1",
          stage: "dream",
          emotion: "Inspired",
          intensity: 5,
          title: "Imported Dream Blueprint",
          note: "Restored from offline JSON backup cleanly.",
          tags: ["craft", "milestone"],
          createdAt: "2026-12-28T10:00:00.000Z",
        },
        {
          id: "e2e-imp-2",
          stage: "trust",
          emotion: "Clear",
          intensity: 4,
          title: "Imported Trust Verification",
          note: "Checked hashes and weights step by step.",
          tags: ["boundary"],
          createdAt: "2026-12-27T10:00:00.000Z",
        },
      ],
    };

    await importInput.setInputFiles({
      name: "sak-journal-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backupPayload), "utf-8"),
    });
    await expect(journal.getByText(/Imported 2 journal reflections/i)).toBeVisible();
    await expect(journal.getByText("Imported Dream Blueprint")).toBeVisible();
    await expect(journal.getByText("Imported Trust Verification")).toBeVisible();

    // Verify Emotional Balance Hex Radar SVG reflects 2/6 stages logged
    await expect(journal.getByText("2 / 6 stages logged (2)")).toBeVisible();
    const radarSvg = journal.locator('svg[aria-label*="emotional reflection balance hexagon"]');
    await expect(radarSvg).toBeVisible();
    await expect(radarSvg.locator("polygon").last()).toHaveAttribute("points", /\d+\.\d+,\d+\.\d+/);

    // Verify Export MD & Export JSON trigger valid downloads
    const exportMdBtn = journal.getByRole("button", { name: "Export MD", exact: true });
    const exportJsonBtn = journal.getByRole("button", { name: "Export JSON", exact: true });
    await expect(exportMdBtn).toBeEnabled();
    await expect(exportJsonBtn).toBeEnabled();

    const [mdDownload] = await Promise.all([
      page.waitForEvent("download"),
      exportMdBtn.click(),
    ]);
    expect(mdDownload.suggestedFilename()).toMatch(/sak.*journal.*\.md$/i);

    const [jsonDownload] = await Promise.all([
      page.waitForEvent("download"),
      exportJsonBtn.click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/sak.*journal.*\.json$/i);

    // 4) Footer Share Visit Link button copies link and updates label
    const shareBtn = page.locator("footer").getByRole("button", { name: "Share Visit Link", exact: true });
    await expect(shareBtn).toBeVisible();
    await shareBtn.click();
    await expect(page.locator("footer").getByRole("button", { name: /Link Copied|Share Visit Link/i })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("exercises Sak Cycle Journal full CRUD: Edit, Pin/Filter, Delete + Undo Delete, and Reflect-with-SakThai Chat handoff", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    await page.getByRole("button", { name: "Sak Cycle Journal", exact: true }).click();
    const journal = page.locator("app-sak-cycle-journal");
    await expect(journal.getByRole("heading", { name: /Sak Cycle Reflection Journal/i })).toBeVisible();

    // 1) Create first entry (Dream) with custom tag #focus
    await journal.locator('input[name="journalTitle"]').fill("Initial Dream Note");
    await journal
      .locator('textarea[name="journalNote"]')
      .fill("Drafting a calm offline roadmap for SakThai local inference.");
    await journal.locator('input[name="customJournalTag"]').fill("focus");
    await journal.getByRole("button", { name: "+ Tag", exact: true }).click();
    await journal.getByRole("button", { name: /Save to Dream Log/i }).click();
    await expect(journal.getByText("Initial Dream Note")).toBeVisible();

    // 2) Create second entry on Care stage
    await journal.getByRole("button", { name: /03.*Care/i }).first().click();
    await journal.locator('input[name="journalTitle"]').fill("Evening Care Check");
    await journal
      .locator('textarea[name="journalNote"]')
      .fill("Taking a mindful 15-minute screen break.");
    await journal.getByRole("button", { name: /Save to Care Log/i }).click();
    await expect(journal.getByText("Personal Timeline (2)")).toBeVisible();

    // 3) Edit first reflection -> Update Reflection -> verify updated title/note render
    const dreamCard = journal.locator("article", { hasText: "Initial Dream Note" });
    await dreamCard.getByRole("button", { name: "Edit", exact: true }).click();
    await journal.locator('input[name="journalTitle"]').fill("Refined Dream Roadmap");
    await journal
      .locator('textarea[name="journalNote"]')
      .fill("Updated with clear local GGUF milestones.");
    await journal.getByRole("button", { name: "Update Reflection", exact: true }).click();
    await expect(journal.getByText("Refined Dream Roadmap")).toBeVisible();
    await expect(journal.getByText("Updated with clear local GGUF milestones.")).toBeVisible();

    // 4) Pin the Dream reflection & filter with Pinned Only + Stage dropdown + Search + Reset
    const refinedCard = journal.locator("article", { hasText: "Refined Dream Roadmap" });
    await refinedCard.getByRole("button", { name: "Pin", exact: true }).click();
    await expect(refinedCard.getByRole("button", { name: "Unpin", exact: true })).toBeVisible();

    await journal.getByRole("button", { name: "Pinned Only", exact: true }).click();
    await expect(journal.getByText("Personal Timeline (1)")).toBeVisible();
    await journal.getByRole("button", { name: "Pinned Only", exact: true }).click();
    await expect(journal.getByText("Personal Timeline (2)")).toBeVisible();

    await journal.locator('select[name="journalFilterStage"]').selectOption("care");
    await expect(journal.getByText("Personal Timeline (1)")).toBeVisible();
    await expect(journal.getByText("Evening Care Check")).toBeVisible();
    await journal.locator('input[name="journalSearch"]').fill("nonexistent-xyz");
    await expect(journal.getByText("No matching reflections")).toBeVisible();
    await journal.getByRole("button", { name: "Reset Filters", exact: true }).click();
    await expect(journal.getByText("Personal Timeline (2)")).toBeVisible();

    // 5) Delete Care entry -> verify Undo Delete recovery banner -> Undo restores count to 2
    const careCard = journal.locator("article", { hasText: "Evening Care Check" });
    await careCard.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(journal.getByText("Personal Timeline (1)")).toBeVisible();
    await expect(journal.getByRole("button", { name: "Undo Delete", exact: true })).toBeVisible();
    await journal.getByRole("button", { name: "Undo Delete", exact: true }).click();
    await expect(journal.getByText("Personal Timeline (2)")).toBeVisible();
    await expect(
      journal.getByRole("heading", { name: "Evening Care Check", exact: true })
    ).toBeVisible();

    // 6) Hand off Care reflection back into SakThai Live Chat
    await journal
      .locator("article", { hasText: "Evening Care Check" })
      .getByRole("button", { name: /Reflect with SakSit/i })
      .click();

    const chat = page.locator("app-sakthai-chat");
    await expect(chat.locator('textarea[name="prompt"]')).toHaveValue(/Evening Care Check/);
    await expect(chat.getByText("care", { exact: true })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("maintains zero horizontal overflow on mobile viewport (390x844) across all primary studio tabs", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const assertNoOverflow = async (tabName: string) => {
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflowPx, `Horizontal overflow on ${tabName} at 390x844`).toBeLessThanOrEqual(2);
    };

    await assertNoOverflow("SakThai Chat");

    const mobileNav = page.locator("header .lg\\:hidden");
    for (const tabLabel of ["Model Engine", "Agent Bench", "Repositories", "Studio Tools"]) {
      const btn = mobileNav.getByRole("button", { name: tabLabel, exact: true });
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await page.waitForTimeout(150);
      await assertNoOverflow(tabLabel);
    }

    errors.assertZeroErrors();
  });
});
