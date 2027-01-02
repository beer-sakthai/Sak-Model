import { expect, test } from "@playwright/test";
import {
  attachErrorGuards,
  buildSseBody,
  dismissWelcomeTourOnInit,
  stubExternalHubApis,
} from "./fixtures";

test.describe("Live Terminal & Chat Prompt Submission — Playwright E2E", () => {
  test.beforeEach(async ({ page }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
  });

  test("submits Sak Cycle starter & bilingual prompts over SSE with sampling params, renders parsed <tool_call> JSON, supports Ctrl+Enter, and clears thread", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const receivedPayloads: Array<{
      message?: string;
      persona?: string;
      temperature?: number;
      maxTokens?: number;
      history?: Array<{ role: string; content: string }>;
    }> = [];

    await page.route("**/api/v2/sakthai/chat/stream", async (route) => {
      const postBody = route.request().postDataJSON() as {
        message?: string;
        persona?: string;
        temperature?: number;
        maxTokens?: number;
        history?: Array<{ role: string; content: string }>;
      };
      receivedPayloads.push(postBody);

      const isFirstTurn = receivedPayloads.length === 1;
      const fullText = isFirstTurn
        ? 'พร้อมดูแลและวางแผนต่อครับ\n<tool_call>{"name":"empathy_care_plan","arguments":{"stage":"care","language":"th","priority":"high"}}</tool_call>'
        : "Second turn confirmed via Ctrl+Enter keyboard submit.";

      const body = isFirstTurn
        ? buildSseBody([
            { event: "token", data: { chunk: "พร้อมดูแลและวางแผนต่อครับ\n" } },
            {
              event: "token",
              data: {
                chunk:
                  '<tool_call>{"name":"empathy_care_plan","arguments":{"stage":"care","language":"th","priority":"high"}}</tool_call>',
              },
            },
            {
              event: "done",
              data: {
                text: fullText,
                modelId: "sakthai-context-0.5b-v9",
                modelName: "SakThai Context 0.5B v9",
                repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
                latencyMs: 145,
                tokensGenerated: 32,
                tokensPerSec: 46.2,
              },
            },
          ])
        : buildSseBody([
            { event: "token", data: { chunk: fullText } },
            {
              event: "done",
              data: {
                text: fullText,
                modelId: "sakthai-context-0.5b-v9",
                modelName: "SakThai Context 0.5B v9",
                repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
                latencyMs: 88,
                tokensGenerated: 14,
                tokensPerSec: 52.0,
              },
            },
          ]);

      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body,
      });
    });

    await page.goto("/");

    const chat = page.locator("app-sakthai-chat");
    await expect(chat).toBeVisible();

    // Clicking a Sak Cycle starter prompt updates persona & fills composer automatically
    await chat.getByRole("button", { name: /04\. Joy · Win Gratitude/i }).click();
    const promptInput = chat.locator('textarea[name="prompt"]');
    await expect(promptInput).toHaveValue(/gratitude milestone/i);
    await expect(chat.getByText("joy", { exact: true })).toBeVisible();

    // Switch persona to Care · SakSit and adjust Temperature & Max Tokens sliders
    await chat.getByRole("button", { name: /Care · SakSit/i }).click();
    await expect(chat.getByText("care", { exact: true })).toBeVisible();

    const sliders = chat.locator('aside input[type="range"]');
    await sliders.nth(0).fill("0.25");
    await sliders.nth(1).fill("384");

    // Submit first Thai/English prompt via button click
    const firstPrompt = "ช่วยวางแผนดูแลใจช่วงเร่งงาน release — Thai + English check";
    await promptInput.fill(firstPrompt);
    await chat.getByRole("button", { name: "Send to SakThai" }).click();

    // Verify streamed text, parsed <tool_call> JSON block, telemetry, and turn counter
    await expect(chat.getByText("พร้อมดูแลและวางแผนต่อครับ")).toBeVisible();
    await expect(chat.getByText("Parsed <tool_call> JSON")).toBeVisible();
    await expect(chat.getByText(/"name": "empathy_care_plan"/)).toBeVisible();
    await expect(chat.getByText(/46\.2 tok\/s/).first()).toBeVisible();
    await expect(chat.getByText("2 turns")).toBeVisible();

    // Submit a second prompt via Control+Enter shortcut
    const secondPrompt = "Confirm follow-up action items";
    await promptInput.fill(secondPrompt);
    await promptInput.press("Control+Enter");

    await expect(
      chat.getByText("Second turn confirmed via Ctrl+Enter keyboard submit.")
    ).toBeVisible();
    await expect(chat.getByText("4 turns")).toBeVisible();

    // Verify request payloads captured exact prompts, persona, sampling settings, and history
    expect(receivedPayloads).toHaveLength(2);
    expect(receivedPayloads[0].message).toBe(firstPrompt);
    expect(receivedPayloads[0].persona).toBe("care");
    expect(receivedPayloads[0].temperature).toBeCloseTo(0.25, 2);
    expect(receivedPayloads[0].maxTokens).toBe(384);
    expect(receivedPayloads[0].history).toEqual([]);
    expect(receivedPayloads[1].message).toBe(secondPrompt);
    expect(receivedPayloads[1].history).toHaveLength(2);

    // Clear thread resets turns back to 0
    await chat.getByRole("button", { name: "Clear Thread" }).click();
    await expect(chat.getByText("0 turns")).toBeVisible();
    await expect(chat.getByText("พร้อมดูแลและวางแผนต่อครับ")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("handles SSE stream errors gracefully in SakThai Chat and links directly to Model Engine", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);

    await page.route("**/api/v2/sakthai/chat/stream", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body: buildSseBody([
          {
            event: "error",
            data: { error: "Local GGUF weights not downloaded yet. Load a model in Model Engine." },
          },
        ]),
      });
    });

    await page.goto("/");

    const chat = page.locator("app-sakthai-chat");
    await chat.locator('textarea[name="prompt"]').fill("Trigger offline error notice");
    await chat.getByRole("button", { name: "Send to SakThai" }).click();

    await expect(chat.getByText(/Local GGUF weights not downloaded yet/i)).toBeVisible();

    await chat.getByRole("button", { name: "Open Engine" }).click();
    await expect(page.getByText(/SakThai Context 0\.5B v9/i).first()).toBeVisible();

    errors.assertZeroErrors();
  });

  test("customizes, adds, removes & resets suite prompts in Live Execution Terminal, filters logs, inspects payloads, checks Regression Diff, and clears output", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    await page.goto("/");

    const primaryNav = page.getByRole("navigation", { name: "Primary studio navigation" });
    await primaryNav.getByRole("button", { name: "Agent Bench" }).click();

    const workbench = page.locator("app-house-of-sak-workbench");
    const terminal = page.locator("app-benchmark-terminal");
    await expect(terminal.getByRole("heading", { name: "Live Execution Terminal" })).toBeVisible();

    // Open suite editor, add a custom test case, fill a distinctive prompt & title
    await workbench.getByRole("button", { name: /Edit Suite \(6\)/ }).click();
    await workbench.getByRole("button", { name: "+ Add Test Case" }).click();
    await expect(
      workbench.getByRole("button", { name: /Run Agent Benchmark \(7 Cases\)/ })
    ).toBeVisible();

    const customTitle = "Playwright Custom Prompt Case";
    const customPrompt = "ช่วยสรุปแผนการดูแลทีมและเป้าหมายไตรมาสนี้แบบกระชับ";
    await workbench.locator('input[placeholder="Case title"]').last().fill(customTitle);
    await workbench.locator('input[placeholder="User prompt..."]').last().fill(customPrompt);

    // Run live SSE benchmark against real Express /api/v2/benchmarks/house-of-sak/stream
    const statusBadge = terminal.locator("[role='status']").first();
    await workbench.getByRole("button", { name: /Run Agent Benchmark \(7 Cases\)/ }).click();

    await expect(terminal.locator(".terminal-token-ribbon")).toBeVisible();
    await expect(statusBadge).toContainText("Cycle Complete", { timeout: 20_000 });

    // Switch to Instant reveal and toggle Follow: ON -> OFF
    const typeToggle = terminal.getByRole("button", { name: /^Type:/ });
    if ((await typeToggle.textContent())?.includes("Smooth")) {
      await typeToggle.click();
    }
    const followToggle = terminal.getByRole("button", { name: /^Follow:/ });
    await followToggle.click();
    await expect(followToggle).toContainText("Follow: OFF");

    // Inspect a single row payload before toggling global Payloads: Open
    const inspectBadge = terminal.getByText("inspect", { exact: true }).first();
    await inspectBadge.click();
    await expect(terminal.locator("pre").first()).toBeVisible();

    const payloadsToggle = terminal.getByRole("button", { name: /^Payloads:/ });
    await payloadsToggle.click();
    await expect(payloadsToggle).toContainText("Payloads: Open");

    // Search for our custom submitted case title in the streamed logs
    const searchInput = terminal.locator(
      'input[placeholder="Filter events by stage, tool, prompt, or ms..."]'
    );
    await searchInput.fill("Playwright Custom Prompt Case");
    await expect(terminal.getByText(/Playwright Custom Prompt Case/).first()).toBeVisible();

    // Non-matching filter shows clean empty filter state
    await searchInput.fill("definitely-not-in-stream-9999");
    await expect(terminal.getByText("No log events match your active filters")).toBeVisible();

    // Clear search and exercise Level (Metric) and Stage (Care) filters
    await searchInput.fill("");
    await terminal.getByRole("button", { name: "Metric", exact: true }).click();
    await expect(terminal.locator("pre").first()).toBeVisible();

    await terminal.getByRole("button", { name: "All", exact: true }).click();
    await terminal.getByRole("button", { name: "Care", exact: true }).click();
    await expect(terminal.getByText(/CARE/i).first()).toBeVisible();
    await terminal.getByRole("button", { name: "All Stages", exact: true }).click();

    // Reset suite back to 6 defaults, run a second pass, and exercise Regression Diff controls
    await workbench.getByRole("button", { name: "Reset Defaults", exact: true }).click();
    await expect(
      workbench.getByRole("button", { name: /Run Agent Benchmark \(6 Cases\)/ })
    ).toBeVisible();

    await workbench.getByRole("button", { name: /Run Agent Benchmark \(6 Cases\)/ }).click();
    await expect(statusBadge).toContainText("Cycle Complete", { timeout: 20_000 });

    await terminal.getByRole("button", { name: /Regression Diff \(2\)/ }).click();
    await expect(terminal.getByText(/\$ sakthai-bench diff --baseline/)).toBeVisible();
    await terminal.getByRole("button", { name: "Swap A ⇄ B", exact: true }).click();
    await terminal.getByRole("button", { name: "Changed Only", exact: true }).click();
    await terminal.getByRole("button", { name: "Regressions", exact: true }).click();
    await terminal.getByRole("button", { name: "All Stages (6)", exact: true }).click();

    // Switch back to Live Stream and click Clear -> returns to Standby with 0 logs
    await terminal.getByRole("button", { name: /^Live Stream \(/ }).click();
    await terminal.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(statusBadge).toContainText("Standby");
    await expect(terminal.getByRole("button", { name: "Live Stream (0)" })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("cancels an in-flight SSE chat response cleanly via the Stop button without console errors", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);

    await page.route("**/api/v2/sakthai/chat/stream", async (route) => {
      // Hold request open until aborted by the Stop button (or fallback timeout)
      await new Promise((resolve) => setTimeout(resolve, 4000));
      try {
        await route.fulfill({
          status: 200,
          contentType: "text/event-stream; charset=utf-8",
          body: buildSseBody([{ event: "token", data: { chunk: "late-chunk" } }]),
        });
      } catch {
        // Expected when client aborts in-flight stream
      }
    });

    await page.goto("/");
    const chat = page.locator("app-sakthai-chat");
    const promptInput = chat.locator('textarea[name="prompt"]');

    await promptInput.fill("Hold stream open so Stop button can abort mid-flight");
    await chat.getByRole("button", { name: "Send to SakThai" }).click();

    // Stop button appears while streaming -> click Stop -> returns cleanly to Send to SakThai
    const stopBtn = chat.getByRole("button", { name: "Stop", exact: true });
    await expect(stopBtn).toBeVisible();
    await stopBtn.click();

    await expect(chat.getByRole("button", { name: "Send to SakThai" })).toBeVisible();
    await expect(chat.getByText(/late-chunk/)).toBeHidden();

    // Composer remains fully usable after abort
    await promptInput.fill("Follow-up after cancel");
    await expect(chat.getByRole("button", { name: "Send to SakThai" })).toBeEnabled();

    errors.assertZeroErrors();
  });

  test("handles Live Execution Terminal Stop Run cancellation and mid-stream SSE error recovery cleanly", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    let streamMode: "hold" | "error" = "hold";

    await page.route("**/api/v2/benchmarks/house-of-sak/stream", async (route) => {
      if (streamMode === "hold") {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        try {
          await route.fulfill({
            status: 200,
            contentType: "text/event-stream; charset=utf-8",
            body: buildSseBody([
              {
                event: "log",
                data: {
                  id: "late-1",
                  ts: new Date().toISOString(),
                  elapsedMs: 10,
                  level: "info",
                  stage: "suite_init",
                  message: "late-event",
                },
              },
            ]),
          });
        } catch {
          // Expected when Stop Run aborts the in-flight stream
        }
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "text/event-stream; charset=utf-8",
        body: buildSseBody([
          {
            event: "error",
            data: { error: "Simulated mid-stream GGUF benchmark fault" },
          },
        ]),
      });
    });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Primary studio navigation" })
      .getByRole("button", { name: "Agent Bench" })
      .click();

    const workbench = page.locator("app-house-of-sak-workbench");
    await expect(workbench).toBeVisible();

    // 1) Start benchmark stream and cancel mid-flight via Stop Run
    const runBtn = workbench.getByRole("button", { name: /Run Agent Benchmark/i }).first();
    await runBtn.click();

    const stopRunBtn = workbench.getByRole("button", { name: "Stop Run", exact: true });
    await expect(stopRunBtn).toBeVisible();
    await stopRunBtn.click();
    await expect(stopRunBtn).toBeHidden();

    // 2) Next run receives an SSE error event -> surfaces structured Notice banner cleanly
    streamMode = "error";
    await runBtn.click();
    await expect(
      workbench.getByText(/Notice:.*Simulated mid-stream GGUF benchmark fault/i)
    ).toBeVisible({ timeout: 10_000 });

    errors.assertZeroErrors();
  });
});
