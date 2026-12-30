import { expect, test, type Page } from "@playwright/test";

const MOCK_HUB_PROFILE = {
  schemaVersion: "2.0",
  source: "playwright-stub",
  fetchedAt: "2026-12-30T00:00:00.000Z",
  fromCache: false,
  data: {
    author: "Nanthasit",
    fetchedAt: "2026-12-30T00:00:00.000Z",
    stats: {
      totalRepos: 2,
      modelsCount: 2,
      datasetsCount: 0,
      spacesCount: 0,
      totalDownloads: 1240,
      totalLikes: 42,
    },
    repos: [
      {
        id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        shortName: "sakthai-context-0.5b-merged-v9-GGUF",
        kind: "model",
        family: "SakThai Family",
        pipelineTag: "text-generation",
        downloads: 820,
        likes: 28,
        tags: ["sakthai", "gguf", "th", "en"],
        lastModified: "2026-12-20T00:00:00.000Z",
        url: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      },
      {
        id: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
        shortName: "sakthai-context-3b-merged-v8.1-GGUF",
        kind: "model",
        family: "SakThai Family",
        pipelineTag: "text-generation",
        downloads: 420,
        likes: 14,
        tags: ["sakthai", "gguf", "house-of-sak"],
        lastModified: "2026-12-18T00:00:00.000Z",
        url: "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
      },
    ],
    models: [],
    datasets: [],
    spaces: [],
  },
};

async function stubExternalHubApis(page: Page) {
  await page.route("**/api/v2/hub/profile*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_HUB_PROFILE),
    });
  });

  await page.route("**/api/v2/hub/readme*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        schemaVersion: "2.0",
        source: "playwright-stub",
        fetchedAt: "2026-12-30T00:00:00.000Z",
        data: {
          id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          kind: "model",
          markdown: "# SakThai Context 0.5B v9\n\nLocal bilingual tool-calling GGUF model.",
        },
      }),
    });
  });
}

async function dismissWelcomeTourOnInit(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("sakthai_welcome_tour_modal_v1", "seen");
  });
}

test.describe("SakThai Hub Studio — Playwright E2E Smoke Suite", () => {
  test("boots cleanly and navigates across all primary tabs and Studio Tools with zero console/page errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await expect(primaryNav).toBeVisible();
    await expect(page.getByText("Sak Cycle Interactive Visualizer")).toBeVisible();

    // Navigate through all 5 top-level tabs
    await primaryNav.getByRole("button", { name: "Model Engine" }).click();
    await expect(page.getByText(/SakThai Context 0\.5B v9/i).first()).toBeVisible();

    await primaryNav.getByRole("button", { name: "Agent Bench" }).click();
    await expect(page.getByRole("heading", { name: /Agent Latency/i })).toBeVisible();

    await primaryNav.getByRole("button", { name: "Repositories" }).click();
    await expect(page.getByText("sakthai-context-0.5b-merged-v9-GGUF").first()).toBeVisible();

    await primaryNav.getByRole("button", { name: "Studio Tools" }).click();
    await expect(page.getByRole("heading", { name: "SakThai Studio Tools" })).toBeVisible();

    // Switch through all 4 Studio Tools sub-tabs
    for (const subTab of ["Rubric Judge", "Deep Reasoner", "Diagram Studio", "Doc Analyzer"]) {
      await page.getByRole("button", { name: subTab, exact: true }).click();
    }

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join("; ")}`).toEqual([]);
    expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });

  test("streams real SSE Agent Benchmark logs with typewriter controls, glowing status badge, and Regression Diff", async ({
    page,
  }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Agent Bench" }).click();

    await expect(page.getByRole("heading", { name: "Live Execution Terminal" })).toBeVisible();
    const statusBadge = page.locator("app-benchmark-terminal [role='status']").first();
    await expect(statusBadge).toContainText("Standby");

    // Run live SSE benchmark against Express /api/v2/benchmarks/house-of-sak/stream
    const runBtn = page.getByRole("button", { name: /Run Agent Benchmark/i });
    await runBtn.click();

    // Live token ribbon should appear and terminal should finish cleanly
    await expect(page.locator("app-benchmark-terminal .terminal-token-ribbon")).toBeVisible();
    await expect(statusBadge).toContainText("Cycle Complete", { timeout: 15_000 });

    // Toggle typewriter mode between Smooth and Instant
    const typeToggle = page.getByRole("button", { name: /^Type:/ });
    await expect(typeToggle).toBeVisible();
    await typeToggle.click();
    await expect(typeToggle).toContainText("Instant");

    // Run a second pass so Regression Diff unlocks with 2 saved runs
    await runBtn.click();
    await expect(statusBadge).toContainText("Cycle Complete", { timeout: 15_000 });

    await page.getByRole("button", { name: /Regression Diff \(2\)/ }).click();
    await expect(page.getByText(/\$ sakthai-bench diff --baseline/)).toBeVisible();
  });

  test("creates a Sak Cycle Journal reflection and persists it across full page reload", async ({
    page,
  }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    await page.getByRole("button", { name: "Sak Cycle Journal" }).click();
    await expect(page.getByText("Choose a Sak Family Stage to Check In")).toBeVisible();

    // Select Hope stage (SakKing)
    await page.getByRole("button", { name: /Hope/i }).first().click();

    const headline = "Playwright Smoke Reflection";
    const note = "วันนี้มีหวังและพร้อมก้าวต่อ — verifying localStorage persistence across reload.";
    await page.locator('input[name="journalTitle"]').fill(headline);
    await page.locator('textarea[name="journalNote"]').fill(note);
    await page.getByRole("button", { name: /Save to Hope Log/i }).click();

    await expect(page.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(page.getByText(headline)).toBeVisible();
    await expect(page.getByText("1 / 6 stages logged (1)")).toBeVisible();

    // Reload browser and confirm reflection persisted from localStorage
    await page.reload();
    await page.getByRole("button", { name: "Sak Cycle Journal" }).click();
    await expect(page.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(page.getByText(headline)).toBeVisible();
  });

  test("steps through the 6-stage Sak Cycle Visualizer and switches Orbital/Timeline views", async ({
    page,
  }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    await expect(page.getByText("Sak Cycle Interactive Visualizer")).toBeVisible();
    await expect(page.getByText("1 / 6 stages explored")).toBeVisible();

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("2 / 6 stages explored")).toBeVisible();

    await page.getByRole("button", { name: "Timeline", exact: true }).click();
    await page.getByRole("button", { name: "Orbital", exact: true }).click();
    await page.getByRole("button", { name: "Previous Sak Cycle stage" }).click();
    await expect(page.getByText("2 / 6 stages explored")).toBeVisible();
  });

  test("toggles single-track background audio preference and opens/closes the Guided Welcome Tour", async ({
    page,
  }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    // Toggle header audio control and verify localStorage persistence
    const audioBtn = page.locator("header button[data-audio-toggle='true']");
    await expect(audioBtn).toBeVisible();
    await audioBtn.click();
    const afterFirstClick = await page.evaluate(() =>
      window.localStorage.getItem("sakthai_bg_music_enabled_v1")
    );
    expect(afterFirstClick).toMatch(/^(true|false)$/);

    await audioBtn.click();
    const afterSecondClick = await page.evaluate(() =>
      window.localStorage.getItem("sakthai_bg_music_enabled_v1")
    );
    expect(afterSecondClick).not.toBe(afterFirstClick);

    // Open and close the Guided Welcome Tour modal
    await page.getByRole("button", { name: "Tour", exact: true }).click();
    const tourDialog = page.locator("[role='dialog']");
    await expect(tourDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tourDialog).toBeHidden();
  });
});
