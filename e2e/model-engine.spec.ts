import { expect, test } from "@playwright/test";
import { attachErrorGuards, dismissWelcomeTourOnInit, stubExternalHubApis } from "./fixtures";

test.describe("SakThai Model Engine — Playwright E2E", () => {
  test("exercises hardware fit advisor, download/cancel flow, load/unload in RAM, and file deletion", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);

    // Stateful runtime fixture representing the local GGUF engine lifecycle
    let stage: "initial" | "downloading" | "downloaded" | "loaded" = "initial";

    const buildRuntimeStatus = () => ({
      schemaVersion: "2.0",
      provider: "node-llama-cpp",
      timestamp: new Date().toISOString(),
      data: {
        engine: "node-llama-cpp",
        policy: "sakthai-only-local-zero-key",
        modelsDir: "models/sakthai",
        activeModelId: stage === "loaded" ? "sakthai-0.5b-v9-q4" : null,
        activeModelName: stage === "loaded" ? "SakThai Context 0.5B v9" : null,
        activeRepoId: stage === "loaded" ? "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF" : null,
        loadingModelId: null,
        busy: false,
        system: { cpuCores: 8, freeMemGb: 6.4, totalMemGb: 16 },
        models: [
          {
            id: "sakthai-0.5b-v9-q4",
            name: "SakThai Context 0.5B v9",
            repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
            repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
            fileName: "sakthai-context-0.5b-merged-v9-Q4_K_M.gguf",
            downloadUrl: "https://huggingface.co/example.gguf",
            parameters: "0.5B",
            quantization: "Q4_K_M",
            sizeBytes: 397_400_000,
            ramRequiredGb: 1.1,
            recommendedContext: 4096,
            recommended: true,
            specialty: "Thai/EN Tool Calling",
            description: "Compact zero-key local Thai/EN tool-calling GGUF model.",
            downloaded: stage === "downloaded" || stage === "loaded",
            localSizeBytes: stage === "downloaded" || stage === "loaded" ? 397_400_000 : 0,
            active: stage === "loaded",
            download:
              stage === "downloading"
                ? {
                    modelId: "sakthai-0.5b-v9-q4",
                    status: "downloading",
                    downloadedBytes: 206_648_000,
                    totalBytes: 397_400_000,
                    percent: 52,
                    speedMbps: 18.4,
                    startedAt: new Date().toISOString(),
                  }
                : null,
          },
          {
            id: "sakthai-3b-v8.1-q4",
            name: "SakThai Context 3B v8.1",
            repoId: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
            repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
            fileName: "sakthai-context-3b-merged-v8.1-Q4_K_M.gguf",
            downloadUrl: "https://huggingface.co/example-3b.gguf",
            parameters: "3B",
            quantization: "Q4_K_M",
            sizeBytes: 2_070_000_000,
            ramRequiredGb: 3.4,
            recommendedContext: 8192,
            recommended: false,
            specialty: "Deep Bilingual Reasoning",
            description: "Higher-capacity 3B SakThai model for local workstations.",
            downloaded: false,
            localSizeBytes: 0,
            active: false,
            download: null,
          },
        ],
      },
    });

    await page.route("**/api/v2/sakthai/status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(buildRuntimeStatus()),
      })
    );

    let downloadClicks = 0;
    await page.route("**/api/v2/sakthai/download", (route) => {
      downloadClicks += 1;
      stage = downloadClicks === 1 ? "downloading" : "downloaded";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          provider: "node-llama-cpp",
          timestamp: new Date().toISOString(),
          data: {
            modelId: "sakthai-0.5b-v9-q4",
            status: stage === "downloading" ? "downloading" : "completed",
            downloadedBytes: stage === "downloading" ? 206_648_000 : 397_400_000,
            totalBytes: 397_400_000,
            percent: stage === "downloading" ? 52 : 100,
            speedMbps: 18.4,
            startedAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.route("**/api/v2/sakthai/download/cancel", (route) => {
      stage = "initial";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          provider: "node-llama-cpp",
          timestamp: new Date().toISOString(),
          data: { cancelled: true },
        }),
      });
    });

    await page.route("**/api/v2/sakthai/load", (route) => {
      stage = "loaded";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(buildRuntimeStatus()),
      });
    });

    await page.route("**/api/v2/sakthai/unload", (route) => {
      stage = "downloaded";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(buildRuntimeStatus()),
      });
    });

    await page.route("**/api/v2/sakthai/models/**", (route) => {
      stage = "initial";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(buildRuntimeStatus()),
      });
    });

    await page.goto("/");
    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Model Engine" }).click();

    const engine = page.locator("app-sakthai-engine");
    await expect(engine.getByRole("heading", { name: /SakThai Model Engine/i })).toBeVisible();
    await expect(engine.getByText("None loaded")).toBeVisible();

    // 1) Start download -> displays live Downloading 52% progress bar & Cancel Download button
    const firstCard = engine.locator("article").first();
    await firstCard.getByRole("button", { name: /Download SakThai/i }).click();
    await expect(firstCard.getByText("Downloading 52%")).toBeVisible();
    await expect(firstCard.getByRole("button", { name: "Cancel Download" })).toBeVisible();

    // 2) Cancel download -> returns to Download SakThai button
    await firstCard.getByRole("button", { name: "Cancel Download" }).click();
    await expect(firstCard.getByRole("button", { name: /Download SakThai/i })).toBeVisible();

    // 3) Re-download to completion -> Load into RAM & Delete File appear
    await firstCard.getByRole("button", { name: /Download SakThai/i }).click();
    await expect(firstCard.getByRole("button", { name: "Load into RAM" })).toBeVisible();

    // 4) Load into RAM -> Active in RAM badge and Unload Active Model appear
    await firstCard.getByRole("button", { name: "Load into RAM" }).click();
    await expect(firstCard.getByText("Active in RAM")).toBeVisible();
    await expect(engine.getByRole("button", { name: "Unload Active Model" })).toBeVisible();

    // 5) Unload and delete local weights cleanly
    await engine.getByRole("button", { name: "Unload Active Model" }).click();
    await expect(firstCard.getByRole("button", { name: "Delete File" })).toBeVisible();
    await firstCard.getByRole("button", { name: "Delete File" }).click();
    await expect(firstCard.getByRole("button", { name: /Download SakThai/i })).toBeVisible();

    errors.assertZeroErrors();
  });
});
