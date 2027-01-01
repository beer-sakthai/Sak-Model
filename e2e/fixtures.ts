import { expect, type Page } from "@playwright/test";

export interface MockHubRepo {
  id: string;
  shortName: string;
  kind: "model" | "dataset" | "space";
  family: string;
  pipelineTag: string;
  libraryName: string;
  downloads: number;
  likes: number;
  tags: string[];
  lastModified: string;
  url: string;
}

export const MOCK_HUB_REPOS: MockHubRepo[] = [
  {
    id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    shortName: "sakthai-context-0.5b-merged-v9-GGUF",
    kind: "model",
    family: "SakThai Family",
    pipelineTag: "text-generation",
    libraryName: "gguf",
    downloads: 820,
    likes: 28,
    tags: ["sakthai", "gguf", "th", "en", "tool-calling"],
    lastModified: "2026-12-20T00:00:00.000Z",
    url: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
  },
  {
    id: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
    shortName: "sakthai-context-3b-merged-v8.1-GGUF",
    kind: "model",
    family: "SakThai Family",
    pipelineTag: "text-generation",
    libraryName: "gguf",
    downloads: 420,
    likes: 14,
    tags: ["sakthai", "gguf", "house-of-sak", "reasoning"],
    lastModified: "2026-12-18T00:00:00.000Z",
    url: "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
  },
  {
    id: "Nanthasit/house-of-sak-router-1.5b-GGUF",
    shortName: "house-of-sak-router-1.5b-GGUF",
    kind: "model",
    family: "House of Sak",
    pipelineTag: "text-generation",
    libraryName: "gguf",
    downloads: 310,
    likes: 19,
    tags: ["house-of-sak", "router", "bilingual", "gguf"],
    lastModified: "2026-12-15T00:00:00.000Z",
    url: "https://huggingface.co/Nanthasit/house-of-sak-router-1.5b-GGUF",
  },
  {
    id: "Nanthasit/sakthai-cycle-bilingual-sft-v4",
    shortName: "sakthai-cycle-bilingual-sft-v4",
    kind: "dataset",
    family: "Training Datasets",
    pipelineTag: "tabular-classification",
    libraryName: "datasets",
    downloads: 615,
    likes: 33,
    tags: ["dataset", "thai", "sak-cycle", "sft"],
    lastModified: "2026-12-12T00:00:00.000Z",
    url: "https://huggingface.co/datasets/Nanthasit/sakthai-cycle-bilingual-sft-v4",
  },
  {
    id: "Nanthasit/sakthai-atelier-live-demo",
    shortName: "sakthai-atelier-live-demo",
    kind: "space",
    family: "Interactive Spaces",
    pipelineTag: "conversational",
    libraryName: "gradio",
    downloads: 190,
    likes: 21,
    tags: ["space", "demo", "atelier", "thai"],
    lastModified: "2026-12-10T00:00:00.000Z",
    url: "https://huggingface.co/spaces/Nanthasit/sakthai-atelier-live-demo",
  },
];

export const MOCK_HUB_PROFILE = {
  schemaVersion: "2.0",
  source: "playwright-stub",
  fetchedAt: "2026-12-30T00:00:00.000Z",
  fromCache: false,
  data: {
    author: "Nanthasit",
    fetchedAt: "2026-12-30T00:00:00.000Z",
    stats: {
      totalRepos: MOCK_HUB_REPOS.length,
      models: MOCK_HUB_REPOS.filter((r) => r.kind === "model").length,
      datasets: MOCK_HUB_REPOS.filter((r) => r.kind === "dataset").length,
      spaces: MOCK_HUB_REPOS.filter((r) => r.kind === "space").length,
      totalDownloads: MOCK_HUB_REPOS.reduce((sum, r) => sum + r.downloads, 0),
      totalLikes: MOCK_HUB_REPOS.reduce((sum, r) => sum + r.likes, 0),
    },
    repos: MOCK_HUB_REPOS,
  },
};

export const MOCK_READMES: Record<string, string> = {
  "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF":
    "# SakThai Context 0.5B v9\n\nLocal bilingual tool-calling GGUF model tuned for the 6-stage Sak Cycle.\n\n## Capabilities\n- Zero-key offline inference via `node-llama-cpp`\n- Thai and English `<tool_call>` JSON grounding",
  "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF":
    "# SakThai Context 3B v8.1\n\nDeeper House of Sak bilingual reasoning checkpoint for strategy, architecture, and rubric scoring.",
  "Nanthasit/house-of-sak-router-1.5b-GGUF":
    "# House of Sak Router 1.5B\n\nFast stage router mapping user prompts to Dream, Hope, Care, Joy, Trust, and Growth lanes.",
  "Nanthasit/sakthai-cycle-bilingual-sft-v4":
    "# SakThai Cycle Bilingual SFT v4\n\nCurated Thai/English supervised fine-tuning dataset covering all six House of Sak companions.",
  "Nanthasit/sakthai-atelier-live-demo":
    "# SakThai Atelier Live Demo\n\nInteractive browser sandbox demonstrating the Sak Cycle emotional compass and tool calling.",
};

export async function stubExternalHubApis(page: Page): Promise<void> {
  await page.route("**/api/v2/hub/profile*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_HUB_PROFILE),
    });
  });

  await page.route("**/api/v2/hub/readme*", async (route) => {
    const reqUrl = new URL(route.request().url());
    const id = reqUrl.searchParams.get("id") || MOCK_HUB_REPOS[0].id;
    const kind = reqUrl.searchParams.get("kind") || "model";
    const markdown =
      MOCK_READMES[id] ??
      `# ${id}\n\nStubbed repository README card for Playwright E2E inspection.`;

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        schemaVersion: "2.0",
        source: "playwright-stub",
        fetchedAt: "2026-12-30T00:00:00.000Z",
        data: {
          id,
          kind,
          markdown,
        },
      }),
    });
  });

  await page.route("**/api/v2/hub/compare*", async (route) => {
    const body = (route.request().postDataJSON() ?? {}) as { modelIds?: string[] };
    const ids = Array.isArray(body.modelIds) && body.modelIds.length > 0
      ? body.modelIds
      : [MOCK_HUB_REPOS[0].id, MOCK_HUB_REPOS[1].id];

    const models = ids.map((id, idx) => {
      const repo = MOCK_HUB_REPOS.find((r) => r.id === id);
      return {
        id,
        shortName: repo?.shortName ?? id.split("/").pop() ?? id,
        author: "Nanthasit",
        pipelineTag: repo?.pipelineTag ?? "text-generation",
        libraryName: repo?.libraryName ?? "gguf",
        downloads: repo?.downloads ?? 300,
        likes: repo?.likes ?? 15,
        lastModified: repo?.lastModified ?? "2026-12-20T00:00:00.000Z",
        gated: false,
        tags: repo?.tags ?? ["sakthai", "gguf"],
        url: repo?.url ?? `https://huggingface.co/${id}`,
        estimatedParamsBillions: idx === 0 ? 0.5 : 3.0,
        quantization: "Q4_K_M",
        contextLength: 32768,
        architecture: "Qwen2ForCausalLM",
        estimatedDiskGb: idx === 0 ? 0.38 : 1.93,
        estimatedRamGb: idx === 0 ? 1.1 : 3.4,
        ggufFilesCount: 1,
        license: "apache-2.0",
      };
    });

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        schemaVersion: "2.0",
        source: "playwright-stub",
        fetchedAt: "2026-12-30T00:00:00.000Z",
        data: {
          comparedAt: "2026-12-30T00:00:00.000Z",
          models,
        },
      }),
    });
  });
}

export async function dismissWelcomeTourOnInit(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem("sakthai_welcome_tour_modal_v1", "seen");
  });
}

export function attachErrorGuards(
  page: Page,
  options?: { ignoreConsolePatterns?: RegExp[] }
): { assertZeroErrors: () => void } {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const ignorePatterns = options?.ignoreConsolePatterns ?? [];

  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!ignorePatterns.some((pattern) => pattern.test(text))) {
        consoleErrors.push(text);
      }
    }
  });

  return {
    assertZeroErrors: () => {
      expect(pageErrors, `Unexpected page errors: ${pageErrors.join("; ")}`).toEqual([]);
      expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    },
  };
}

export function buildSseBody(events: Array<{ event: string; data: unknown }>): string {
  return events
    .map((entry) => `event: ${entry.event}\ndata: ${JSON.stringify(entry.data)}\n\n`)
    .join("");
}
