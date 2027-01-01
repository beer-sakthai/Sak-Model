import { expect, test } from "@playwright/test";
import { attachErrorGuards, dismissWelcomeTourOnInit, stubExternalHubApis } from "./fixtures";

test.describe("SakThai Studio Tools — Playwright E2E", () => {
  test("verifies real Express no-model notice, then exercises Rubric Judge, Deep Reasoner, and multipart Doc Analyzer upload", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page, {
      ignoreConsolePatterns: [/status of 400/i],
    });
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Studio Tools" }).click();
    await expect(page.getByRole("heading", { name: "SakThai Studio Tools" })).toBeVisible();

    // 1) Rubric Judge -> verify real Express no-model-loaded notice first
    await page.getByRole("button", { name: "Rubric Judge", exact: true }).click();
    const judge = page.locator("app-rubric-judge");
    await expect(judge.getByRole("heading", { name: /Sort, Score & Decide Workbench/i })).toBeVisible();

    await judge.locator('textarea[name="rubricInput"]').fill(
      "ช่วยวางแผนเส้นทางพัฒนาโมเดล SakThai 0.5B GGUF แบบไร้ API key พร้อมตรวจสอบ JSON tool calling"
    );
    await judge.getByRole("button", { name: "Compute Calibrated Probabilities" }).click();
    await expect(judge.getByText(/No SakThai model is downloaded or loaded yet/i)).toBeVisible({
      timeout: 10_000,
    });

    // Now stub the local GGUF studio endpoints and verify outgoing payloads + full result rendering
    let seenDecisionPayload: Record<string, unknown> | null = null;
    await page.route("**/api/v2/studio/decisions", async (route) => {
      seenDecisionPayload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          source: "sakthai-local-gguf",
          fetchedAt: new Date().toISOString(),
          data: {
            model: "SakThai Context 0.5B v9 (Q4_K_M)",
            answers: {
              primary_agent: {
                type: "choice",
                choice: "Dream",
                probabilities: { Dream: 0.78, Hope: 0.12, Care: 0.04, Joy: 0.02, Trust: 0.02, Growth: 0.02 },
                confidence: 0.91,
              },
              requires_tool_call: {
                type: "noul",
                noul: 0.94,
                confidence: 0.94,
              },
              response_readiness: {
                type: "score",
                score: 5,
                legend: { "1": "Low", "5": "Production-ready" },
                probabilities: { "4": 0.18, "5": 0.82 },
                confidence: 0.88,
              },
            },
            usage: null,
          },
        }),
      });
    });

    let seenReasoningPayload: Record<string, unknown> | null = null;
    await page.route("**/api/v2/studio/reasoning", async (route) => {
      seenReasoningPayload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          source: "sakthai-local-gguf",
          fetchedAt: new Date().toISOString(),
          data: {
            model: "SakThai Context 0.5B v9 (Q4_K_M)",
            thinkingLevel: "high",
            answer: "### Q4_K_M Quantization Strategy\nUse **Q4_K_M** for 379 MB RAM footprint and fast Thai/EN tool-call decoding.",
            thoughtSummaries: [
              "Compare 4-bit K-quant group scales against Q8_0 perplexity drift.",
              "Verify Thai subword token retention across context length 4096.",
            ],
          },
        }),
      });
    });

    let uploadedMultipartRaw = "";
    await page.route("**/api/v2/studio/documents", async (route) => {
      uploadedMultipartRaw = route.request().postData() ?? "";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          source: "sakthai-local-gguf",
          fetchedAt: new Date().toISOString(),
          data: {
            model: "SakThai Context 0.5B v9 (Q4_K_M)",
            mode: "structured",
            fileName: "sakthai-release-notes.md",
            mimeType: "text/markdown",
            structured: {
              title: "SakThai 0.5B v9 Release",
              documentType: "Release Specification",
              executiveSummary: "Local Q4_K_M GGUF weights deliver 92.4% tool-call pass@1 with zero API keys.",
              keyPoints: [
                "379 MB Q4_K_M footprint runs offline on CPU.",
                "Bilingual Thai/English JSON tool calling verified.",
              ],
              extractedMetrics: [
                { label: "Quantization", value: "Q4_K_M (379 MB)", context: "Edge release" },
                { label: "Tool-Call Pass@1", value: "92.4%", context: "House of Sak" },
              ],
              entities: ["SakThai 0.5B v9", "Q4_K_M", "GGUF"],
              openQuestions: ["Benchmark Q5_K_M latency delta on 8-core CPU?"],
            },
            markdown: null,
          },
        }),
      });
    });

    // Re-run Rubric Judge with local weights active
    await judge.getByRole("button", { name: "Compute Calibrated Probabilities" }).click();
    await expect(
      judge.getByRole("heading", { name: "Calibrated Decision Probabilities" })
    ).toBeVisible({ timeout: 10_000 });
    expect(seenDecisionPayload).toBeTruthy();

    // 2) Deep Reasoner -> load preset & run reasoning endpoint
    await page.getByRole("button", { name: "Deep Reasoner", exact: true }).click();
    const reasoner = page.locator("app-deep-reasoner");
    await expect(reasoner.getByRole("heading", { name: "Deep Reasoning Lab" })).toBeVisible();
    await reasoner.getByRole("button", { name: "LoRA & GGUF Quantization" }).click();
    await reasoner.getByRole("button", { name: "Run Deep Reasoner" }).click();

    await expect(reasoner.getByText(/Q4_K_M Quantization Strategy/i)).toBeVisible({ timeout: 10_000 });
    expect(seenReasoningPayload).toBeTruthy();
    const traceToggle = reasoner.getByRole("button", { name: /Reasoning Trace Summary/i });
    if (await traceToggle.isVisible()) {
      await traceToggle.click();
      await expect(reasoner.getByText(/4-bit K-quant group scales/i)).toBeVisible();
    }

    // 3) Doc Analyzer -> upload an in-memory Markdown file via multipart FormData & verify structured output
    await page.getByRole("button", { name: "Doc Analyzer", exact: true }).click();
    const doc = page.locator("app-doc-analyzer");
    await expect(doc.getByRole("heading", { name: /Document & Model Card Analyzer/i })).toBeVisible();

    await doc.locator('input[type="file"]').setInputFiles({
      name: "sakthai-release-notes.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(
        "# SakThai 0.5B v9 Release\n\nQuantization: Q4_K_M (379 MB)\nTool-Call Pass@1: 92.4%\nZero API keys required for local GGUF inference.",
        "utf-8"
      ),
    });
    await expect(doc.getByText("sakthai-release-notes.md")).toBeVisible();

    await doc.getByRole("button", { name: "Run Document Analysis" }).click();
    await expect(doc.getByText("Release Specification")).toBeVisible({ timeout: 10_000 });
    await expect(doc.getByText("92.4%", { exact: true })).toBeVisible();
    expect(uploadedMultipartRaw).toContain("sakthai-release-notes.md");

    // Remove uploaded file restores raw text editor
    await doc.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(doc.locator('textarea[name="docRawText"]')).toBeVisible();

    errors.assertZeroErrors();
  });

  test("exercises Diagram Studio presets, live Layers/Copy/Colors inspector, SVG upload validation, and layered SVG generation", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");

    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Studio Tools" }).click();
    await page.getByRole("button", { name: "Diagram Studio", exact: true }).click();

    const studio = page.locator("app-layer-studio");
    await expect(studio.getByRole("heading", { name: "Editable Layer Studio" })).toBeVisible();
    await expect(studio.locator("svg")).toBeVisible();

    // 1) Switch starter blueprint presets
    await studio.getByRole("button", { name: "Sak Cycle Crest", exact: true }).click();
    await expect(studio.locator("svg")).toContainText("The 6-Stage Sak Cycle");
    await expect(studio.getByText("#obsidian-frame")).toBeVisible();

    await studio.getByRole("button", { name: "Architecture Starter", exact: true }).click();
    await expect(studio.locator("svg")).toContainText("SakThai · 1 Human. 7 AI Tools.");

    // 2) Layers inspector: hide/show first layer and reorder layers
    const firstHideBtn = studio.getByRole("button", { name: "Hide", exact: true }).first();
    await firstHideBtn.click();
    await expect(studio.getByRole("button", { name: "Show", exact: true }).first()).toBeVisible();
    await studio.getByRole("button", { name: "Show", exact: true }).first().click();

    const moveDownBtn = studio.getByRole("button", { name: "↓", exact: true }).first();
    await moveDownBtn.click();
    await expect(studio.locator("svg")).toBeVisible();

    // 3) Copy inspector: edit SVG <text> live and confirm canvas updates immediately
    await studio.getByRole("button", { name: "Copy", exact: true }).click();
    const firstTextInput = studio.locator('input[type="text"]').first();
    await expect(firstTextInput).toBeVisible();
    await firstTextInput.fill("sakthai-live-edited-node");
    await expect(studio.locator("svg")).toContainText("sakthai-live-edited-node");

    // 4) Colors inspector: verify hex swatches & recolor
    await studio.getByRole("button", { name: "Colors", exact: true }).click();
    const firstColorInput = studio.locator('input[type="color"]').first();
    await expect(firstColorInput).toBeVisible();
    await firstColorInput.evaluate((el: HTMLInputElement) => {
      el.value = "#E5C158";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(studio.getByText("#E5C158").first()).toBeVisible();

    // 5) Upload invalid SVG (shows graceful notice) then valid custom SVG
    const svgFileInput = studio.locator('input[type="file"]');
    await svgFileInput.setInputFiles({
      name: "broken.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<div>not an svg</div>", "utf-8"),
    });
    await expect(studio.getByText(/Notice:/i)).toBeVisible();

    await svgFileInput.setInputFiles({
      name: "custom-blueprint.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><g id="custom-ring"><rect x="10" y="10" width="300" height="160" fill="#0F0F12" stroke="#D4AF37" /><text x="40" y="95" fill="#E5C158">Uploaded Blueprint</text></g></svg>`,
        "utf-8"
      ),
    });
    await expect(studio.locator("svg")).toContainText("Uploaded Blueprint");
    await studio.getByRole("button", { name: "Layers", exact: true }).click();
    await expect(studio.getByText("#custom-ring")).toBeVisible();

    // 6) Stub /api/v2/studio/layers and verify Generate Layered SVG flow
    await page.route("**/api/v2/studio/layers", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          schemaVersion: "2.0",
          source: "sakthai-local-gguf",
          fetchedAt: new Date().toISOString(),
          data: {
            mode: "svg_layering",
            model: "SakThai Context 0.5B v9 (Q4_K_M)",
            svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><g id="generated-tier"><rect x="20" y="20" width="600" height="320" fill="#0F0F12" stroke="#D4AF37" /><text x="60" y="180" fill="#E5C158">Generated SakThai Pipeline</text></g></svg>`,
          },
        }),
      });
    });

    await studio.getByRole("button", { name: "GGUF Edge Pipeline", exact: true }).click();
    await studio.getByRole("button", { name: "Generate Layered SVG", exact: true }).click();
    await expect(studio.locator("svg")).toContainText("Generated SakThai Pipeline", {
      timeout: 10_000,
    });
    await expect(studio.getByText("#generated-tier")).toBeVisible();

    errors.assertZeroErrors();
  });
});
