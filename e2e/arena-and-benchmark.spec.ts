import { expect, test } from "@playwright/test";
import { attachErrorGuards, dismissWelcomeTourOnInit, stubExternalHubApis } from "./fixtures";

test.describe("Dual GGUF Arena & Model Benchmark Suite — Playwright E2E", () => {
  test("compares checkpoints in Dual GGUF Arena, persists preference votes across reload, and resets tally", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    // Switch Atelier into Dual GGUF Arena
    await page.getByRole("button", { name: "Dual GGUF Arena", exact: true }).click();
    const arena = page.locator("app-sakthai-arena");
    await expect(arena).toBeVisible();

    // Swap A <-> B, switch explicit Checkpoint A/B dropdowns, and select Trust stage persona
    const telemetryHeading = arena.locator("h3").first();
    const beforeSwap = ((await telemetryHeading.textContent()) ?? "").trim();
    await arena.getByRole("button", { name: /Swap A/i }).click();
    await expect(telemetryHeading).not.toHaveText(beforeSwap);

    await arena.locator('select[name="arenaLeftModel"]').selectOption("sakthai-1.5b-q4");
    await arena.locator('select[name="arenaRightModel"]').selectOption("sakthai-3b-v8.1-q4");
    await expect(telemetryHeading).toContainText("1.5B");
    await expect(telemetryHeading).toContainText("3B v8.1");

    await arena.locator('select[name="arenaStage"]').selectOption("trust");

    // Empty prompt disables Compare Side-by-Side safely
    const promptBox = arena.locator("textarea");
    const savedPrompt = await promptBox.inputValue();
    await promptBox.fill("   ");
    await expect(
      arena.getByRole("button", { name: "Compare Side-by-Side", exact: true })
    ).toBeDisabled();
    await promptBox.fill(savedPrompt);

    // Run side-by-side comparison (works deterministically via calibrated preview when no GGUF is in RAM)
    await arena.getByRole("button", { name: "Compare Side-by-Side", exact: true }).click();

    await expect(arena.getByText(/Record your head-to-head verdict/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(arena.getByText(/Tool JSON:/i).first()).toBeVisible();

    // Cast preference vote for A and verify Local Arena Tally updates
    await arena.getByRole("button", { name: /^A Wins/i }).click();
    await expect(arena.getByText(/Local Arena Tally \(1 rounds\)/i)).toBeVisible();

    // Reload page and confirm vote persisted in localStorage
    await page.reload();
    await page.getByRole("button", { name: "Dual GGUF Arena", exact: true }).click();
    await expect(arena.getByText(/Local Arena Tally \(1 rounds\)/i)).toBeVisible();

    // Reset tally clears persisted leaderboard cleanly
    await arena.getByRole("button", { name: "Reset Tally", exact: true }).click();
    await expect(arena.getByText(/Local Arena Tally/i)).toBeHidden();

    errors.assertZeroErrors();
  });

  test("runs Calibrated Rubric Suite and Head-to-Head Output Judge against real Express benchmark endpoints", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);

    // Stub only external Hub model-comparison metadata fetch; leave Express /api/v2/benchmarks/* real
    await page.route("**/api/v2/hub/compare", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          source: "huggingface-hub-v2",
          fetchedAt: new Date().toISOString(),
          fromCache: false,
          data: {
            models: [
              {
                id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
                shortName: "sakthai-context-0.5b-merged-v9-GGUF",
                author: "Nanthasit",
                group: "sakthai",
                url: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
                architecture: "Qwen2ForCausalLM",
                modelType: "qwen2",
                artifactType: "GGUF Edge",
                parameterCount: 500_000_000,
                contextWindow: 32768,
                hiddenSize: 896,
                numLayers: 24,
                vocabSize: 151936,
                estimatedQ4Gb: 0.85,
                estimatedFp16Gb: 1.1,
                totalFiles: 3,
                totalSizeBytes: 397_800_000,
                ggufFiles: 2,
                precisionDtypes: ["Q4_K_M", "Q8_0"],
                hasToolCallTemplate: true,
                baseModel: "Qwen/Qwen2.5-0.5B-Instruct",
                license: "apache-2.0",
                downloads: 420,
                likes: 18,
                tags: ["gguf", "thai", "tool-calling", "sakthai"],
                readmeExcerpt: "SakThai Context 0.5B v9 GGUF local tool-calling model.",
                lastModified: "2026-12-20T10:00:00.000Z",
                error: null,
              },
              {
                id: "Qwen/Qwen2.5-3B-Instruct",
                shortName: "Qwen2.5-3B-Instruct",
                author: "Qwen",
                group: "baseline",
                url: "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct",
                architecture: "Qwen2ForCausalLM",
                modelType: "qwen2",
                artifactType: "Base Instruct",
                parameterCount: 3_090_000_000,
                contextWindow: 32768,
                hiddenSize: 2048,
                numLayers: 36,
                vocabSize: 151936,
                estimatedQ4Gb: 2.3,
                estimatedFp16Gb: 6.2,
                totalFiles: 8,
                totalSizeBytes: 6_180_000_000,
                ggufFiles: 0,
                precisionDtypes: ["BF16"],
                hasToolCallTemplate: true,
                baseModel: null,
                license: "apache-2.0",
                downloads: 950_000,
                likes: 510,
                tags: ["transformers", "instruct"],
                readmeExcerpt: "Qwen2.5 3B Instruct open-weight baseline.",
                lastModified: "2026-12-01T00:00:00.000Z",
                error: null,
              },
            ],
          },
        }),
      });
    });

    await page.goto("/");
    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Agent Bench" }).click();

    await page.getByRole("button", { name: /Hub Specs & Cohort/i }).click();
    const bench = page.locator("app-model-benchmark");
    await expect(
      bench.getByRole("heading", { name: /SakThai vs\. Standard Open-Weight Models/i })
    ).toBeVisible();
    await expect(bench.getByText("Live Specification & Footprint Comparison Matrix")).toBeVisible();

    // 1) Add custom open-weight baseline option
    await bench.locator('input[name="customBaselineInput"]').fill("google/gemma-2-2b-it");
    await bench.getByRole("button", { name: "+ Add", exact: true }).click();
    await expect(bench.getByRole("button", { name: /gemma-2-2b-it/i })).toBeVisible();

    // 2) Run Calibrated Suite against real Express POST /api/v2/benchmarks/evaluate
    await bench.getByRole("button", { name: "Run Calibrated Suite", exact: true }).click();
    await expect(bench.getByText(/P\(tool-specialized\):/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(bench.getByText(/P\(edge-ready\):/i).first()).toBeVisible();

    // 3) Head-to-Head Output Judge against real Express POST /api/v2/benchmarks/head-to-head
    await bench.getByRole("button", { name: "Head-to-Head Output Judge", exact: true }).click();
    await bench.getByRole("button", { name: "House of Sak Triage", exact: true }).click();
    await bench.getByRole("button", { name: "Judge Head-to-Head", exact: true }).click();

    await expect(bench.getByText("Head-to-Head Verdict")).toBeVisible({ timeout: 10_000 });
    await expect(bench.getByText(/Baseline \d+/i)).toBeVisible();

    errors.assertZeroErrors();
  });

  test("exercises SakThai Size Matrix tier filtering/sorting and Model Benchmark Local Eval Log CRUD with reload persistence", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);

    await page.route("**/api/v2/hub/compare", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          source: "huggingface-hub-v2",
          fetchedAt: new Date().toISOString(),
          fromCache: false,
          data: { models: [] },
        }),
      });
    });

    await page.goto("/");
    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Agent Bench" }).click();

    // 1) SakThai Size Matrix tier filtering & column sorting
    const matrix = page.locator("app-sakthai-size-matrix");
    await expect(matrix.getByRole("heading", { name: /SakThai GGUF Evaluation Matrix/i })).toBeVisible();
    const matrixRows = matrix.locator("tbody tr");
    await expect(matrixRows).toHaveCount(6);

    await matrix.getByRole("button", { name: "0.5B Edge", exact: true }).click();
    await expect(matrixRows).toHaveCount(2);

    await matrix.getByRole("button", { name: "1.5B Balanced", exact: true }).click();
    await expect(matrixRows).toHaveCount(2);

    await matrix.getByRole("button", { name: "3.0B Flagship", exact: true }).click();
    await expect(matrixRows).toHaveCount(2);

    await matrix.getByRole("button", { name: "All Sizes (6)", exact: true }).click();
    await expect(matrixRows).toHaveCount(6);

    // Sort by Speed (tok/s) descending -> 0.5B v9 Q4_K_M (46.8 tok/s) rises to row 0
    await matrix.getByRole("button", { name: /Speed \(tok\/s\)/i }).click();
    await expect(matrixRows.first()).toContainText("46.8 tok/s");

    // Sort by P50 Latency -> confirm sort toggle runs cleanly
    await matrix.getByRole("button", { name: /P50 Latency/i }).click();
    await expect(matrixRows.first()).toBeVisible();

    // 2) Model Benchmark -> Sub-tab 3: Local Eval Log CRUD + localStorage persistence across reload
    await page.getByRole("button", { name: /Hub Specs & Cohort/i }).click();
    const bench = page.locator("app-model-benchmark");
    await bench.getByRole("button", { name: /Local Eval Log \(0\)/i }).click();

    await bench.locator('input[name="logModelId"]').fill("Nanthasit/sakthai-0.5b-v9-local");
    await bench.locator('input[name="logQuant"]').fill("Q4_K_M");
    await bench.locator('input[name="logSuite"]').fill("BFCL-v3");
    await bench.locator('input[name="logToolAcc"]').fill("94.2");
    await bench.locator('input[name="logJsonValid"]').fill("97.5");
    await bench.locator('input[name="logTokSec"]').fill("48.1");
    await bench.locator('input[name="logVram"]').fill("0.9");
    await bench.locator('input[name="logNotes"]').fill("M3 Max llama.cpp CPU");
    await bench.getByRole("button", { name: "Save Benchmark Row", exact: true }).click();

    await expect(bench.getByRole("button", { name: /Local Eval Log \(1\)/i })).toBeVisible();
    await expect(bench.getByText("Nanthasit/sakthai-0.5b-v9-local")).toBeVisible();
    await expect(bench.getByText("94.2%")).toBeVisible();

    // Reload page and confirm row persisted in localStorage
    await page.reload();
    await primaryNav.getByRole("button", { name: "Agent Bench" }).click();
    await page.getByRole("button", { name: /Hub Specs & Cohort/i }).click();
    await bench.getByRole("button", { name: /Local Eval Log \(1\)/i }).click();
    await expect(bench.getByText("Nanthasit/sakthai-0.5b-v9-local")).toBeVisible();

    // Delete logged row -> returns to 0 and empty state
    await bench.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(bench.getByRole("button", { name: /Local Eval Log \(0\)/i })).toBeVisible();
    await expect(bench.getByText(/No local benchmark runs logged yet/i)).toBeVisible();

    errors.assertZeroErrors();
  });
});
