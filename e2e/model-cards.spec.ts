import { expect, test } from "@playwright/test";
import {
  attachErrorGuards,
  dismissWelcomeTourOnInit,
  MOCK_HUB_REPOS,
  stubExternalHubApis,
} from "./fixtures";

test.describe("Model Card Filtering, Semantic Search & README Inspector — Playwright E2E", () => {
  test.beforeEach(async ({ page }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Repositories" }).click();
    await expect(
      page.locator("app-repositories").getByText(MOCK_HUB_REPOS[0].shortName).first()
    ).toBeVisible();
  });

  test("displays accurate KPI strip counts and filters model cards by Kind, Collection, Keyword, and empty-state reset", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const repoView = page.locator("app-repositories");
    const tableRows = repoView.locator("tbody tr");

    // Verify KPI strip matches stubbed Hub stats (3 models, 1 dataset, 1 space)
    const kpiCards = repoView.locator("section", { hasText: "Total Downloads" });
    await expect(kpiCards).toContainText("Models");
    await expect(kpiCards).toContainText("3");
    await expect(kpiCards).toContainText("Datasets");
    await expect(kpiCards).toContainText("Spaces");

    // All 5 stubbed repos render initially
    await expect(tableRows).toHaveCount(MOCK_HUB_REPOS.length);

    // Filter by Kind: Models (3)
    await repoView.getByRole("button", { name: /^models$/i }).click();
    await expect(tableRows).toHaveCount(3);
    await expect(repoView.getByText("sakthai-context-0.5b-merged-v9-GGUF")).toBeVisible();
    await expect(repoView.getByText("sakthai-cycle-bilingual-sft-v4")).toBeHidden();

    // Filter by Kind: Datasets (1)
    await repoView.getByRole("button", { name: /^datasets$/i }).click();
    await expect(tableRows).toHaveCount(1);
    await expect(repoView.getByText("sakthai-cycle-bilingual-sft-v4")).toBeVisible();

    // Filter by Kind: Spaces (1)
    await repoView.getByRole("button", { name: /^spaces$/i }).click();
    await expect(tableRows).toHaveCount(1);
    await expect(repoView.getByText("sakthai-atelier-live-demo")).toBeVisible();

    // Back to All Kinds -> 5 rows
    await repoView.getByRole("button", { name: /^All Kinds$/i }).click();
    await expect(tableRows).toHaveCount(5);

    // Filter by Collection dropdown: House of Sak (1)
    await repoView.locator('select[name="familyFilter"]').selectOption("House of Sak");
    await expect(tableRows).toHaveCount(1);
    await expect(repoView.getByText("house-of-sak-router-1.5b-GGUF")).toBeVisible();

    // Filter by Collection dropdown: SakThai Family (2), then narrow by tag keyword "reasoning"
    await repoView.locator('select[name="familyFilter"]').selectOption("SakThai Family");
    await expect(tableRows).toHaveCount(2);

    await repoView.locator('input[name="keywordFilter"]').fill("reasoning");
    await expect(tableRows).toHaveCount(1);
    await expect(repoView.getByText("sakthai-context-3b-merged-v8.1-GGUF")).toBeVisible();

    // Non-matching keyword shows empty state; Reset Filters restores all 5 rows
    await repoView.locator('input[name="keywordFilter"]').fill("nonexistent-model-xyz");
    await expect(repoView.getByText("No matching repositories found")).toBeVisible();
    await repoView.getByRole("button", { name: "Reset Filters" }).click();
    await expect(tableRows).toHaveCount(5);

    errors.assertZeroErrors();
  });

  test("ranks model cards via real Express bilingual Semantic Search (manual & quick preset) and clears match scores", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const repoView = page.locator("app-repositories");
    const matchHeader = repoView.locator("thead th", { hasText: "Match" });

    await expect(matchHeader).toBeHidden();

    // Manual semantic search query
    await repoView
      .locator('input[name="semanticQuery"]')
      .fill("bilingual tool-calling GGUF model for Sak Cycle");
    await repoView.getByRole("button", { name: "Rank Matches" }).click();

    await expect(matchHeader).toBeVisible({ timeout: 10_000 });
    await expect(repoView.getByRole("button", { name: "Clear", exact: true })).toBeVisible();
    await expect(repoView.locator("tbody td", { hasText: /\d+\.\d+%/ }).first()).toBeVisible();

    // Clear removes scores
    await repoView.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(matchHeader).toBeHidden();

    // Quick query preset button also populates & ranks matches cleanly
    const quickQueryBtn = repoView
      .locator("section")
      .filter({ hasText: "Quick queries:" })
      .locator("button")
      .filter({ hasNotText: /Rank Matches|Clear/ })
      .first();
    await quickQueryBtn.click();
    await expect(matchHeader).toBeVisible({ timeout: 10_000 });
    await expect(repoView.locator("tbody td", { hasText: /\d+\.\d+%/ }).first()).toBeVisible();

    errors.assertZeroErrors();
  });

  test("inspects a model card README drawer, handles README fetch errors gracefully, compares models, and hands off to Studio Tools", async ({
    page,
  }) => {
    const repoView = page.locator("app-repositories");

    // 1. Inspect the 0.5B model card -> renders Markdown README
    const firstRow = repoView.locator("tbody tr", {
      hasText: "sakthai-context-0.5b-merged-v9-GGUF",
    });
    await firstRow.getByRole("button", { name: "Inspect", exact: true }).click();

    await expect(
      repoView.getByRole("heading", { name: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF" })
    ).toBeVisible();
    await expect(repoView.getByText("SakThai Context 0.5B v9")).toBeVisible();
    await expect(repoView.getByText(/Zero-key offline inference/i)).toBeVisible();

    // Close drawer via accessible close button
    await repoView.getByRole("button", { name: "Close repository card" }).click();
    await expect(
      repoView.getByRole("heading", { name: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF" })
    ).toBeHidden();

    // 2. Click Compare on a model card -> opens Benchmarks comparison view
    await firstRow.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(page.locator("app-model-benchmark")).toBeVisible();

    // Return to Catalog view
    await repoView.getByRole("button", { name: /^Repository Catalog/i }).click();
    await expect(repoView.locator("tbody tr")).toHaveCount(MOCK_HUB_REPOS.length);

    // 3. README error fallback state when upstream returns 502
    await page.route("**/api/v2/hub/readme*", async (route) => {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ error: "Upstream Hugging Face README temporarily unreachable." }),
      });
    });

    const routerRow = repoView.locator("tbody tr", {
      hasText: "house-of-sak-router-1.5b-GGUF",
    });
    await routerRow.getByRole("button", { name: "Inspect", exact: true }).click();
    await expect(repoView.getByText("README Card Unavailable")).toBeVisible();
    await expect(repoView.getByText(/temporarily unreachable/i)).toBeVisible();
    await repoView.getByRole("button", { name: "Close repository card" }).click();

    // 4. Restore stubbed README route and verify Analyze Card -> Doc Analyzer handoff
    await stubExternalHubApis(page);
    const secondRow = repoView.locator("tbody tr", {
      hasText: "sakthai-context-3b-merged-v8.1-GGUF",
    });
    await secondRow.getByRole("button", { name: "Inspect", exact: true }).click();
    await expect(repoView.getByText("SakThai Context 3B v8.1")).toBeVisible();

    await repoView.getByRole("button", { name: "Analyze Card" }).click();
    await expect(page.getByRole("heading", { name: "SakThai Studio Tools" })).toBeVisible();
    await expect(page.locator("app-doc-analyzer textarea").first()).toHaveValue(
      /SakThai Context 3B v8\.1/
    );
  });

  test("switches Hugging Face author handle, triggers cache-busting Refresh, and hands off model cards to Rubric Judge & Deep Reasoner", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const repoView = page.locator("app-repositories");
    const requestedProfileUrls: string[] = [];

    await page.route("**/api/v2/hub/profile*", async (route) => {
      const url = route.request().url();
      requestedProfileUrls.push(url);
      if (url.includes("author=CustomLab")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            schemaVersion: "2.0",
            source: "huggingface-hub-v2",
            fetchedAt: new Date().toISOString(),
            fromCache: false,
            data: {
              author: "CustomLab",
              syncedAt: new Date().toISOString(),
              profile: {
                username: "CustomLab",
                fullname: "Custom Thai AI Lab",
                avatarUrl: null,
                bio: "Open-weight Thai research collective.",
                followers: 128,
              },
              stats: {
                totalRepos: 1,
                models: 1,
                datasets: 0,
                spaces: 0,
                totalDownloads: 750,
                totalLikes: 34,
              },
              repos: [
                {
                  id: "CustomLab/thai-micro-0.5b-GGUF",
                  shortName: "thai-micro-0.5b-GGUF",
                  kind: "model",
                  family: "Open Releases",
                  pipelineTag: "text-generation",
                  libraryName: "gguf",
                  downloads: 750,
                  likes: 34,
                  tags: ["gguf", "thai"],
                  lastModified: "2026-12-22T00:00:00.000Z",
                  url: "https://huggingface.co/CustomLab/thai-micro-0.5b-GGUF",
                },
              ],
            },
          }),
        });
        return;
      }
      await route.fallback();
    });

    // 1) Switch author handle -> Load Hub
    await repoView.locator('input[name="handleInput"]').fill("CustomLab");
    await repoView.getByRole("button", { name: "Load Hub", exact: true }).click();
    await expect(repoView.getByRole("heading", { name: "Custom Thai AI Lab" })).toBeVisible();
    await expect(repoView.getByText("thai-micro-0.5b-GGUF")).toBeVisible();

    // 2) Click Refresh -> verify refresh=true query parameter is sent
    await repoView.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect
      .poll(() => requestedProfileUrls.some((u) => u.includes("author=CustomLab") && u.includes("refresh=true")))
      .toBe(true);

    // 3) Inspect README -> hand off to Rubric Judge ("Score Readiness")
    await repoView.getByRole("button", { name: "Inspect", exact: true }).first().click();
    await expect(repoView.getByRole("button", { name: "Score Readiness", exact: true })).toBeVisible();
    await repoView.getByRole("button", { name: "Score Readiness", exact: true }).click();

    await expect(page.locator("app-rubric-judge")).toBeVisible();
    await expect(page.locator('app-rubric-judge textarea[name="rubricInput"]')).not.toHaveValue("");

    // 4) Return to Repositories -> Inspect README -> hand off to Deep Reasoner
    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Repositories" }).click();
    await repoView.getByRole("button", { name: "Inspect", exact: true }).first().click();
    await repoView.getByRole("button", { name: "Deep Reasoner", exact: true }).click();

    await expect(page.locator("app-deep-reasoner")).toBeVisible();
    await expect(page.locator("app-deep-reasoner")).toContainText("CustomLab/thai-micro-0.5b-GGUF");

    errors.assertZeroErrors();
  });
});
