import { expect, test } from "@playwright/test";
import { attachErrorGuards, dismissWelcomeTourOnInit, stubExternalHubApis } from "./fixtures";

const STAGE_SEQUENCE = [
  {
    step: "01",
    id: "dream",
    label: "Dream",
    thai: "ความฝัน",
    companion: "SakThai",
    expectedTool: "create_vision_milestone",
  },
  {
    step: "02",
    id: "hope",
    label: "Hope",
    thai: "ความหวัง",
    companion: "SakKing",
    expectedTool: "log_resilience_reflection",
  },
  {
    step: "03",
    id: "care",
    label: "Care",
    thai: "การดูแล",
    companion: "SakSit",
    expectedTool: "schedule_checkin",
  },
  {
    step: "04",
    id: "joy",
    label: "Joy",
    thai: "ความสุข",
    companion: "SakTan",
    expectedTool: "record_gratitude_moment",
  },
  {
    step: "05",
    id: "trust",
    label: "Trust",
    thai: "ความเชื่อใจ",
    companion: "SakJules",
    expectedTool: "draft_boundary_agreement",
  },
  {
    step: "06",
    id: "growth",
    label: "Growth",
    thai: "การเติบโต",
    companion: "SakSee",
    expectedTool: "create_study_sprint",
  },
] as const;

test.describe("Interactive Sak Cycle Stages — Playwright E2E", () => {
  test.beforeEach(async ({ page }) => {
    await stubExternalHubApis(page);
    await dismissWelcomeTourOnInit(page);
    await page.goto("/");
    await expect(page.getByText("Sak Cycle Interactive Visualizer")).toBeVisible();
  });

  test("explores all 6 Sak Cycle stages (Dream -> Growth) with Thai labels, companions, tool schemas, trail, and reset", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Stage 01 Dream initial state
    await expect(visualizer.getByText("Stage 01 of 06")).toBeVisible();
    await expect(visualizer.getByText("1 / 6 stages explored")).toBeVisible();
    await expect(visualizer.getByText(STAGE_SEQUENCE[0].thai).first()).toBeVisible();
    await expect(visualizer.getByText(STAGE_SEQUENCE[0].expectedTool).first()).toBeVisible();

    for (const stage of STAGE_SEQUENCE.slice(1)) {
      const nodeBtn = visualizer.locator(
        `[role="button"][aria-label^="Stage ${stage.step} ${stage.label}"]`
      );
      await nodeBtn.click();

      await expect(visualizer.getByText(`Stage ${stage.step} of 06`)).toBeVisible();
      await expect(visualizer.getByRole("heading", { name: stage.label, exact: true })).toBeVisible();
      await expect(visualizer.getByText(stage.thai).first()).toBeVisible();
      await expect(visualizer.getByText(stage.companion).first()).toBeVisible();
      await expect(visualizer.getByText(`Lane: ${stage.id}`)).toBeVisible();
      await expect(visualizer.getByText(stage.expectedTool).first()).toBeVisible();
      await expect(
        visualizer.getByRole("button", { name: `Load ${stage.label} in Chat` })
      ).toBeVisible();
      await expect(
        visualizer.getByRole("button", { name: `Journal ${stage.label}` })
      ).toBeVisible();
    }

    await expect(visualizer.getByText("6 / 6 stages explored")).toBeVisible();
    await expect(visualizer.getByText("State trail:")).toBeVisible();

    // Advance from Growth wraps back to Dream via inspector Advance CTA
    await visualizer.getByRole("button", { name: "Advance to Dream →" }).click();
    await expect(visualizer.getByText("Stage 01 of 06")).toBeVisible();

    // Reset returns to Stage 01 Dream and resets explored count back to 1 / 6
    await visualizer.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(visualizer.getByText("Stage 01 of 06")).toBeVisible();
    await expect(visualizer.getByText("1 / 6 stages explored")).toBeVisible();
    await expect(visualizer.getByRole("heading", { name: "Dream", exact: true })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("supports direct compass keyboard ArrowLeft/ArrowRight wrap-around, Timeline mode, and Play Cycle auto-advance", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");
    const compassSection = page.locator(
      'section[aria-label="Sak Cycle 6-Stage Interactive Compass"]'
    );

    // Focus the compass section directly via tabindex=0 and wrap backward 01 Dream -> 06 Growth
    await compassSection.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(visualizer.getByText("Stage 06 of 06")).toBeVisible();
    await expect(visualizer.getByRole("heading", { name: "Growth", exact: true })).toBeVisible();

    // Wrap forward 06 Growth -> 01 Dream -> 02 Hope
    await page.keyboard.press("ArrowRight");
    await expect(visualizer.getByText("Stage 01 of 06")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(visualizer.getByText("Stage 02 of 06")).toBeVisible();
    await expect(visualizer.getByRole("heading", { name: "Hope", exact: true })).toBeVisible();

    // Switch to Timeline mode and click 04 Joy directly
    await visualizer.getByRole("button", { name: "Timeline", exact: true }).click();
    await visualizer.getByRole("button", { name: /04\s+Joy/i }).first().click();
    await expect(visualizer.getByText("Stage 04 of 06")).toBeVisible();
    await expect(visualizer.getByRole("heading", { name: "Joy", exact: true })).toBeVisible();

    // Switch back to Orbital, set 2x speed, start Play Cycle, wait for advance to 05 Trust, then Pause
    await visualizer.getByRole("button", { name: "Orbital", exact: true }).click();
    await visualizer.getByRole("button", { name: "2x", exact: true }).click();
    await visualizer.getByRole("button", { name: "Play Cycle", exact: true }).click();
    await expect(visualizer.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

    await expect(visualizer.getByText("Stage 05 of 06")).toBeVisible({ timeout: 5_000 });
    await visualizer.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(visualizer.getByRole("button", { name: "Play Cycle", exact: true })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("hands off Sak Cycle stages to Chat & Journal, supports Pin/Edit/Filter/Undo Delete, and reflects back into Chat", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Stage 03 Care (SakSit) -> Load Care in Chat
    await visualizer.getByRole("button", { name: /03\s+Care/i }).first().click();
    await expect(visualizer.getByText("Stage 03 of 06")).toBeVisible();

    await visualizer.getByRole("button", { name: "Load Care in Chat" }).click();
    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).not.toHaveValue("");
    await expect(page.locator("app-sakthai-chat")).toContainText("SakSit");

    // Stage 05 Trust (SakJules) -> Journal Trust
    await visualizer.getByRole("button", { name: /05\s+Trust/i }).first().click();
    await visualizer.getByRole("button", { name: "Journal Trust" }).click();

    const journal = page.locator("app-sak-cycle-journal");
    await expect(journal.getByText("Choose a Sak Family Stage to Check In")).toBeVisible();
    await expect(journal.getByRole("button", { name: /Save to Trust Log/i })).toBeVisible();

    // Fill custom emotion, intensity 5, custom tag, and save Trust reflection
    await journal.locator('input[name="customEmotion"]').fill("มั่นใจและสบายใจ");
    await journal.getByRole("button", { name: "5", exact: true }).click();
    await journal.locator('input[name="journalTitle"]').fill("Trust Alignment Note");
    await journal
      .locator('textarea[name="journalNote"]')
      .fill("Confirmed every dependency is pinned and offline inference is reproducible.");
    await journal.locator('input[name="customJournalTag"]').fill("release-ready");
    await journal.getByRole("button", { name: "+ Tag", exact: true }).click();
    await journal.getByRole("button", { name: /Save to Trust Log/i }).click();

    await expect(journal.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(journal.getByText("มั่นใจและสบายใจ").first()).toBeVisible();

    // Switch stage inside Journal to 06 Growth and save a second reflection
    await journal.getByRole("button", { name: /06[\s\S]*Growth/i }).first().click();
    await journal.locator('input[name="journalTitle"]').fill("Growth Milestone");
    await journal
      .locator('textarea[name="journalNote"]')
      .fill("Expanded Playwright E2E coverage across Sak Cycle stages and filters.");
    await journal.getByRole("button", { name: /Save to Growth Log/i }).click();

    await expect(journal.getByRole("heading", { name: /Personal Timeline \(2\)/ })).toBeVisible();
    await expect(journal.getByText("2 / 6 stages logged (2)")).toBeVisible();

    // Pin the Growth entry and filter with Pinned Only
    const growthCard = journal.locator("article", { hasText: "Growth Milestone" });
    await growthCard.getByRole("button", { name: "Pin", exact: true }).click();
    await expect(growthCard.getByRole("button", { name: "Unpin", exact: true })).toBeVisible();

    await journal.getByRole("button", { name: "Pinned Only", exact: true }).click();
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(journal.getByText("Growth Milestone")).toBeVisible();
    await expect(journal.getByText("Trust Alignment Note")).toBeHidden();

    // Disable Pinned Only and edit the Trust entry
    await journal.getByRole("button", { name: "Pinned Only", exact: true }).click();
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(2\)/ })).toBeVisible();

    const trustCard = journal.locator("article", { hasText: "Trust Alignment Note" });
    await trustCard.getByRole("button", { name: "Edit", exact: true }).click();
    await journal.locator('input[name="journalTitle"]').fill("Trust Alignment Verified");
    await journal.getByRole("button", { name: "Update Reflection", exact: true }).click();
    await expect(journal.getByText("Trust Alignment Verified")).toBeVisible();

    // Filter by Trust stage, then by search keyword
    await journal.locator('select[name="journalFilterStage"]').selectOption("trust");
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(journal.getByText("Trust Alignment Verified")).toBeVisible();

    await journal.locator('select[name="journalFilterStage"]').selectOption("all");
    await journal.locator('input[name="journalSearch"]').fill("Playwright");
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(journal.getByText("Growth Milestone")).toBeVisible();

    // Clear search, delete entry, and recover it via Undo Delete
    await journal.locator('input[name="journalSearch"]').fill("");
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(2\)/ })).toBeVisible();

    await journal.getByRole("button", { name: "Delete", exact: true }).first().click();
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(1\)/ })).toBeVisible();
    await expect(journal.getByRole("button", { name: "Undo Delete" })).toBeVisible();

    await journal.getByRole("button", { name: "Undo Delete" }).click();
    await expect(journal.getByRole("heading", { name: /Personal Timeline \(2\)/ })).toBeVisible();

    // Round-trip: Reflect with SakSee -> switches back to Live Chat & Flow with Growth persona & note loaded
    const restoredGrowthCard = journal.locator("article", { hasText: "Growth Milestone" });
    await restoredGrowthCard.getByRole("button", { name: /Reflect with SakSee/i }).click();

    await expect(page.getByText("Sak Cycle Interactive Visualizer")).toBeVisible();
    await expect(chatPrompt).toHaveValue(/Growth Milestone/);
    await expect(page.locator("app-sakthai-chat").getByText("growth", { exact: true })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("opens the dedicated Dream stage deep-dive modal with vision metrics, speculative GGUF quantization blueprints, and Chat handoff", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Trigger is shown on Stage 01 Dream and hidden on Stage 02 Hope
    const openBtn = visualizer.getByRole("button", { name: "Explore Dream Blueprint" });
    await expect(openBtn).toBeVisible();

    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 02 of 06")).toBeVisible();
    await expect(openBtn).toBeHidden();

    // Return to Dream and open the interactive deep-dive modal
    await visualizer.getByRole("button", { name: "Previous Sak Cycle stage" }).click();
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    const dialog = page.locator('app-dream-blueprint-modal [role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: /Dream Stage Deep-Dive/i })
    ).toBeVisible();

    // Verify Vision Metrics & switch across 3-Year Horizon phases
    await expect(dialog.getByText("Cloud Key Dependency")).toBeVisible();
    await expect(dialog.getByText("Foundation · Compact Bilingual GGUF")).toBeVisible();

    await dialog.getByRole("button", { name: "Year 3", exact: true }).click();
    await expect(dialog.getByText("Sovereign Atelier · 7B Workstation Blueprint")).toBeVisible();

    // Jump from Year 3 directly into the pre-configured Quantization Blueprints tab (7B + Q5_K_M + 32K + Q8_0 KV)
    await dialog.getByRole("button", { name: /Inspect Q5_K_M Blueprint/i }).click();
    await expect(dialog.getByText(/Quantization Blueprint Matrix — SakThai 7B Horizon/)).toBeVisible();
    await expect(dialog.locator("pre")).toContainText("sakthai-context-7b-horizon-Q5_K_M.gguf");

    // Interactive configurator: switch to 3B scale, 16K context, F16 KV, and click Q6_K row
    await dialog.getByRole("button", { name: /SakThai 3B v8\.1/i }).click();
    await dialog.getByRole("button", { name: "16K tok", exact: true }).click();
    await dialog.getByRole("button", { name: "F16 KV", exact: true }).click();
    await dialog.getByRole("button", { name: "Q6_K", exact: true }).click();

    await expect(dialog.locator("pre")).toContainText("sakthai-context-3b-merged-v8.1-Q6_K.gguf");
    await expect(dialog.getByText(/Active Spec: SakThai 3B v8\.1 · Q6_K/)).toBeVisible();

    // Close via Escape key and verify modal dismisses cleanly
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Re-open, switch to GGUF tab, and click Send Blueprint to Chat
    await openBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Send Blueprint to Chat" }).click();
    await expect(dialog).toBeHidden();

    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/SakThai 3B v8\.1.*Q6_K.*16,384 context/i);
    await expect(page.locator("app-sakthai-chat").getByText("dream", { exact: true })).toBeVisible();

    errors.assertZeroErrors();
  });

  test("expands the dedicated Hope stage panel for zero-shot inference pipelines and generation latency benchmarks", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Hope expansion panel is hidden on Stage 01 Dream
    const toggleBtn = visualizer.getByRole("button", { name: "Expand Pipeline Panel" });
    await expect(toggleBtn).toBeHidden();

    // Advance to Stage 02 Hope -> Hope expansion panel appears collapsed by default
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 02 of 06")).toBeVisible();
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    // Expand the panel
    await toggleBtn.click();
    const collapseBtn = visualizer.getByRole("button", { name: "Collapse Panel" });
    await expect(collapseBtn).toBeVisible();
    await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    const panel = visualizer.locator("app-hope-pipeline-panel");
    await expect(panel.getByText("Zero-Shot Inference Pipeline")).toBeVisible();
    await expect(panel.getByText("Pipeline Stage Latency Breakdown")).toBeVisible();

    // Select Speculative Draft Decode pipeline, switch hardware to Edge ARM, set 2K prompt budget, and pick 3B scale
    await panel.getByRole("button", { name: /Speculative Draft Decode/i }).click();
    await panel.getByRole("button", { name: "Edge ARM", exact: true }).click();
    await panel.getByRole("button", { name: "2K tok", exact: true }).click();
    await panel.getByRole("button", { name: "SakThai 3B v8.1", exact: true }).click();

    await expect(panel.getByText("SakThai Scale Latency Comparison (Edge ARM)")).toBeVisible();
    await expect(panel.getByText("Over Budget")).toBeVisible();

    // Send configured pipeline benchmark prompt directly into SakThai Chat under the Hope persona
    await panel.getByRole("button", { name: "Send Pipeline to Chat" }).click();
    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/Speculative Draft Decode.*SakThai 3B v8\.1.*Edge ARM.*2048 prompt tokens/i);
    await expect(page.locator("app-sakthai-chat").getByText("hope", { exact: true })).toBeVisible();

    // Reset benchmark back to defaults and collapse panel cleanly
    await panel.getByRole("button", { name: "Reset Benchmark", exact: true }).click();
    await expect(panel.getByText("SakThai Scale Latency Comparison (Apple Metal)")).toBeVisible();
    await collapseBtn.click();
    await expect(visualizer.getByRole("button", { name: "Expand Pipeline Panel" })).toBeVisible();

    // Advancing to Stage 03 Care hides the Hope panel
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 03 of 06")).toBeVisible();
    await expect(visualizer.locator("app-hope-pipeline-panel")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("expands the dedicated Care stage panel for model alignment, safety fine-tuning, and bias mitigation metrics", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Care expansion panel is hidden on Stage 01 Dream
    const toggleBtn = visualizer.getByRole("button", { name: "Expand Alignment Panel" });
    await expect(toggleBtn).toBeHidden();

    // Jump directly to Stage 03 Care -> Care alignment panel appears collapsed by default
    await visualizer.getByRole("button", { name: /03\s+Care/i }).first().click();
    await expect(visualizer.getByText("Stage 03 of 06")).toBeVisible();
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    // Expand panel
    await toggleBtn.click();
    const collapseBtn = visualizer.getByRole("button", { name: "Collapse Panel" });
    await expect(collapseBtn).toBeVisible();
    await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    const panel = visualizer.locator("app-care-alignment-panel");
    await expect(panel.getByText("Safety & Alignment Fine-Tuning Recipe")).toBeVisible();
    await expect(panel.getByText("Safety & Bias Mitigation Dimensions")).toBeVisible();

    // Select Constitutional KTO recipe, Regional dialect slice, and 64K preference pairs
    await panel.getByRole("button", { name: /Constitutional KTO/i }).first().click();
    await panel.getByRole("button", { name: "Regional", exact: true }).click();
    await panel.getByRole("button", { name: "64K", exact: true }).click();

    await expect(panel.getByText("Alignment Recipe Comparison (Regional · 64K pairs)")).toBeVisible();
    await expect(panel.getByText("Balanced Care").first()).toBeVisible();

    // Click Safety DPO Pairwise row in the comparison table
    await panel.locator("tbody").getByRole("button", { name: "Safety DPO Pairwise", exact: true }).click();

    // Send configured alignment audit prompt directly into SakThai Chat under the Care persona
    await panel.getByRole("button", { name: "Send Audit to Chat" }).click();
    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/Safety DPO Pairwise.*64K pairs.*Regional & Informal Thai/i);
    await expect(page.locator("app-sakthai-chat").getByText("care", { exact: true })).toBeVisible();

    // Reset calibration and collapse cleanly
    await panel.getByRole("button", { name: "Reset Calibration", exact: true }).click();
    await expect(panel.getByText("Alignment Recipe Comparison (Thai + EN · 8K pairs)")).toBeVisible();
    await collapseBtn.click();
    await expect(visualizer.getByRole("button", { name: "Expand Alignment Panel" })).toBeVisible();

    // Advancing to Stage 04 Joy hides the Care panel
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 04 of 06")).toBeVisible();
    await expect(visualizer.locator("app-care-alignment-panel")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("opens the dedicated Joy stage deep-dive modal for creative RL policies, expressive persona weights, and Chat handoff", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Joy RL trigger is hidden on Stage 01 Dream
    const openBtn = visualizer.getByRole("button", { name: "Explore Joy RL Lab" });
    await expect(openBtn).toBeHidden();

    // Jump to Stage 04 Joy -> Joy deep-dive trigger appears
    await visualizer.getByRole("button", { name: /04\s+Joy/i }).first().click();
    await expect(visualizer.getByText("Stage 04 of 06")).toBeVisible();
    await expect(openBtn).toBeVisible();

    await openBtn.click();
    const dialog = page.locator('app-joy-rl-modal [role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: /Joy Stage Deep-Dive/i })
    ).toBeVisible();

    // Select RLOO Narrative policy and loosen KL penalty to 0.02
    await dialog.getByRole("button", { name: /RLOO Narrative/i }).first().click();
    await dialog.getByRole("button", { name: "0.02", exact: true }).click();
    await expect(dialog.getByText(/Active Policy: RLOO Narrative · KL β=0\.02/)).toBeVisible();

    // Switch to Expressive Persona Weights tab, apply Thai Lyrical Craft preset, and adjust Warmth slider
    await dialog.getByRole("tab", { name: "Expressive Persona Weights" }).click();
    await expect(dialog.getByText("Adapter Merge Manifest")).toBeVisible();

    await dialog.getByRole("button", { name: /Thai Lyrical Craft/i }).click();
    await expect(dialog.locator("pre")).toContainText('"bilingual_rhythm": 0.95');

    await dialog.locator("#joyWeight_warmth").fill("0.9");
    await expect(dialog.locator("pre")).toContainText('"warmth_gratitude": 0.9');
    await expect(dialog.locator("pre")).toContainText('"rl_policy": "rloo-story"');

    // Close via Escape key
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Re-open and send configured RL profile directly into SakThai Chat under Joy persona
    await openBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Send RL Profile to Chat" }).click();
    await expect(dialog).toBeHidden();

    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/RLOO Narrative.*KL beta=0\.02.*warmth=0\.9/i);
    await expect(page.locator("app-sakthai-chat").getByText("joy", { exact: true })).toBeVisible();

    // Advancing to Stage 05 Trust hides the Joy deep-dive trigger
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 05 of 06")).toBeVisible();
    await expect(openBtn).toBeHidden();

    errors.assertZeroErrors();
  });

  test("expands the dedicated Trust stage provenance panel for cryptographic hashing, tamper detection, and Chat handoff", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Trust expansion toggle is hidden on Stage 01 Dream
    const toggleBtn = visualizer.getByRole("button", { name: "Expand Trust Panel" });
    await expect(toggleBtn).toBeHidden();

    // Jump directly to Stage 05 Trust -> Trust provenance panel appears collapsed by default
    await visualizer.getByRole("button", { name: /05\s+Trust/i }).first().click();
    await expect(visualizer.getByText("Stage 05 of 06")).toBeVisible();
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    // Expand panel
    await toggleBtn.click();
    const collapseBtn = visualizer.getByRole("button", { name: "Collapse Panel" });
    await expect(collapseBtn).toBeVisible();
    await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    const panel = visualizer.locator("app-trust-provenance-panel");
    await expect(panel.getByText("Verified Intact").first()).toBeVisible();
    await expect(panel.getByText("4 / 4 shards").first()).toBeVisible();
    await expect(panel.getByText("Digest Match")).toBeVisible();

    // Select SakThai 3B v8.1, switch to Merkle Tree mode, and simulate a Tensor Bit-Flip
    await panel.getByRole("button", { name: /SakThai 3B v8\.1/i }).click();
    await panel.getByRole("button", { name: "Merkle Tree", exact: true }).click();
    await panel.getByRole("button", { name: /Tensor Bit-Flip/i }).click();

    await expect(panel.getByText("Tamper Detected").first()).toBeVisible();
    await expect(panel.getByText("3 / 4 shards").first()).toBeVisible();
    await expect(panel.getByText("Digest Mismatch")).toBeVisible();
    await expect(panel.getByText("SHA-256 Merkle Root Digest")).toBeVisible();

    // Confirm the Attention & FFN Blocks shard row explicitly flags Mismatch
    const attentionRow = panel.locator("tbody tr", { hasText: "Attention & FFN Blocks" });
    await expect(attentionRow.getByText("Mismatch")).toBeVisible();
    await expect(panel.locator("pre")).toContainText("sakthai-verify merkle");

    // Send provenance audit prompt directly into SakThai Chat under the Trust persona
    await panel.getByRole("button", { name: "Send Provenance to Chat" }).click();
    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/SakThai 3B v8\.1.*Merkle Tree.*Tamper Detected/i);
    await expect(page.locator("app-sakthai-chat").getByText("trust", { exact: true })).toBeVisible();

    // Reset verification and collapse panel cleanly
    await panel.getByRole("button", { name: "Reset Verification", exact: true }).click();
    await expect(panel.getByText("Verified Intact").first()).toBeVisible();
    await expect(panel.getByText("4 / 4 shards").first()).toBeVisible();
    await expect(panel.getByText("Digest Match")).toBeVisible();

    await collapseBtn.click();
    await expect(visualizer.getByRole("button", { name: "Expand Trust Panel" })).toBeVisible();

    // Advancing to Stage 06 Growth hides the Trust panel
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 06 of 06")).toBeVisible();
    await expect(visualizer.locator("app-trust-provenance-panel")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("expands the dedicated Growth stage panel for autonomous skill acquisition, recursive self-play, and Chat handoff", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Growth expansion toggle is hidden on Stage 01 Dream
    const toggleBtn = visualizer.getByRole("button", { name: "Expand Growth Panel" });
    await expect(toggleBtn).toBeHidden();

    // Jump directly to Stage 06 Growth -> Growth panel appears collapsed by default
    await visualizer.getByRole("button", { name: /06\s+Growth/i }).first().click();
    await expect(visualizer.getByText("Stage 06 of 06")).toBeVisible();
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    // Expand panel
    await toggleBtn.click();
    const collapseBtn = visualizer.getByRole("button", { name: "Collapse Panel" });
    await expect(collapseBtn).toBeVisible();
    await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    const panel = visualizer.locator("app-growth-evolution-panel");
    await expect(panel.getByText("Downstream Adaptation Domain")).toBeVisible();
    await expect(panel.getByText("Recursive Self-Play Curve")).toBeVisible();
    await expect(panel.getByText("Autonomous Skill Acquisition (Thai JSON Tool-Calling)")).toBeVisible();

    // Switch domain to Clinical TH/EN, Adversarial Proposer, Gen 8, and 10% Replay -> Drift Watch
    await panel.getByRole("button", { name: /Clinical TH\/EN/i }).click();
    await panel.getByRole("button", { name: /Adversarial Proposer/i }).click();
    await panel.getByRole("button", { name: "Gen 8", exact: true }).click();
    await panel.getByRole("button", { name: "10% Replay", exact: true }).click();

    await expect(panel.getByText("Autonomous Skill Acquisition (Bilingual Clinical Triage)")).toBeVisible();
    await expect(panel.getByText("Drift Watch").first()).toBeVisible();
    await expect(panel.locator("pre")).toContainText('"domain_id": "clinical-triage"');
    await expect(panel.locator("pre")).toContainText('"self_play_generations": 8');

    // Raise core replay to 40% Replay -> retention recovers cleanly
    await panel.getByRole("button", { name: "40% Replay", exact: true }).click();
    await expect(panel.locator("pre")).toContainText('"replay_ratio_pct": 40');

    // Send configured growth plan directly into SakThai Chat under the Growth persona
    await panel.getByRole("button", { name: "Send Growth Plan to Chat" }).click();
    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/Bilingual Clinical Triage.*Adversarial Proposer.*8 generations.*40% core/i);
    await expect(page.locator("app-sakthai-chat").getByText("growth", { exact: true })).toBeVisible();

    // Reset evolution and collapse cleanly
    await panel.getByRole("button", { name: "Reset Evolution", exact: true }).click();
    await expect(panel.getByText("Autonomous Skill Acquisition (Thai JSON Tool-Calling)")).toBeVisible();
    await expect(panel.locator("pre")).toContainText('"self_play_generations": 4');

    await collapseBtn.click();
    await expect(visualizer.getByRole("button", { name: "Expand Growth Panel" })).toBeVisible();

    // Wrapping forward to Stage 01 Dream hides the Growth panel
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 01 of 06")).toBeVisible();
    await expect(visualizer.locator("app-growth-evolution-panel")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("animates the spring-physics dial rotor smoothly and toggles Stage SFX with live harmonic note feedback", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // Verify initial Dream stage chord readout and Stage SFX enabled by default
    await expect(visualizer.getByText("D maj9 (D5)")).toBeVisible();
    const sfxBtn = visualizer.getByRole("button", { name: /stage selection sound effects/i });
    await expect(sfxBtn).toBeVisible();
    await expect(sfxBtn).toHaveAttribute("aria-pressed", "true");
    await expect(sfxBtn).toHaveText("Stage SFX On");

    // Jump across the dial to Stage 04 Joy (180 deg) and verify spring rotor settles onto 180deg
    await visualizer.getByRole("button", { name: /04\s+Joy/i }).first().click();
    await expect(visualizer.getByText("Angle 180°")).toBeVisible();
    await expect(visualizer.getByText("A6 (A5)")).toBeVisible();

    const rotor = visualizer.locator(".sak-dial-rotor");
    await expect
      .poll(
        async () => {
          const style = (await rotor.getAttribute("style")) ?? "";
          const match = /rotate\((-?\d+(?:\.\d+)?)deg\)/.exec(style);
          return match ? Number(match[1]) : Number.NaN;
        },
        { timeout: 3000 }
      )
      .toBeCloseTo(180, 0);

    // Toggle Stage SFX off and verify localStorage persistence
    await sfxBtn.click();
    await expect(sfxBtn).toHaveAttribute("aria-pressed", "false");
    await expect(sfxBtn).toHaveText("Stage SFX Off");
    const persistedOff = await page.evaluate(() =>
      window.localStorage.getItem("sakthai_stage_sfx_enabled_v1")
    );
    expect(persistedOff).toBe("false");

    // Toggle Stage SFX back on and advance to Stage 05 Trust
    await sfxBtn.click();
    await expect(sfxBtn).toHaveAttribute("aria-pressed", "true");
    await expect(sfxBtn).toHaveText("Stage SFX On");

    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Angle 240°")).toBeVisible();
    await expect(visualizer.getByText("Bm7 (B5)")).toBeVisible();

    errors.assertZeroErrors();
  });

  test("expands the dedicated Dream stage latent space panel for conceptual seed discovery, SLERP/LERP blending, and Chat handoff", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    // On Stage 01 Dream by default, Dream latent panel is visible & collapsed
    const toggleBtn = visualizer.getByRole("button", { name: "Expand Latent Panel" });
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    // Expand panel
    await toggleBtn.click();
    const collapseBtn = visualizer.getByRole("button", { name: "Collapse Panel" });
    await expect(collapseBtn).toBeVisible();
    await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    const panel = visualizer.locator("app-dream-latent-panel");
    await expect(panel.getByText("2D Latent Manifold Projection")).toBeVisible();
    await expect(panel.getByText("Discovered Conceptual Seeds (Seed #42)")).toBeVisible();
    await expect(panel.getByText("Spherical Geodesic")).toBeVisible();

    // Switch to Linear LERP, pick divergent drift 0.85, adjust alpha slider, and advance seed
    await panel.getByRole("button", { name: "Linear LERP", exact: true }).click();
    await expect(panel.getByText("Euclidean Chord")).toBeVisible();

    await panel.getByRole("button", { name: "0.85", exact: true }).click();
    await expect(panel.getByText("Frontier Discovery").first()).toBeVisible();

    await panel.locator("#dreamAlphaSlider").fill("0.75");
    await panel.getByRole("button", { name: "Next Seed #43", exact: true }).click();
    await expect(panel.getByText("Discovered Conceptual Seeds (Seed #43)")).toBeVisible();
    await expect(panel.locator("pre")).toContainText('"seed_id": "sak-seed-43"');
    await expect(panel.locator("pre")).toContainText('"interpolation": "lerp"');
    await expect(panel.locator("pre")).toContainText('"alpha": 0.75');

    // Send conceptual seed prompt directly into SakThai Chat under the Dream persona
    await panel.getByRole("button", { name: "Send Seed to Chat" }).click();
    const chatPrompt = page.locator('app-sakthai-chat textarea[name="prompt"]');
    await expect(chatPrompt).toHaveValue(/#43, LERP α=0\.75, drift=0\.85/i);
    await expect(page.locator("app-sakthai-chat").getByText("dream", { exact: true })).toBeVisible();

    // Reset latent space and collapse panel cleanly
    await panel.getByRole("button", { name: "Reset Latent Space", exact: true }).click();
    await expect(panel.getByText("Discovered Conceptual Seeds (Seed #42)")).toBeVisible();
    await expect(panel.getByText("Spherical Geodesic")).toBeVisible();

    await collapseBtn.click();
    await expect(visualizer.getByRole("button", { name: "Expand Latent Panel" })).toBeVisible();

    // Advancing to Stage 02 Hope hides the Dream latent panel
    await visualizer.getByRole("button", { name: "Next", exact: true }).click();
    await expect(visualizer.getByText("Stage 02 of 06")).toBeVisible();
    await expect(visualizer.locator("app-dream-latent-panel")).toBeHidden();

    errors.assertZeroErrors();
  });

  test("honors prefers-reduced-motion by snapping the dial rotor cleanly and preserves zero horizontal overflow on mobile (390x844)", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);

    // 1) Reduced motion: rotor snaps directly to 180deg without waiting on spring oscillation or particle bursts
    await page.emulateMedia({ reducedMotion: "reduce" });
    const visualizer = page.locator("app-sak-cycle-visualizer");
    await visualizer.getByRole("button", { name: /04\s+Joy/i }).first().click();
    await expect(visualizer.locator(".sak-dial-rotor")).toHaveAttribute("style", /rotate\(180deg\)/);
    await expect(visualizer.locator('[data-testid="sak-particle-layer"]')).toHaveCount(0);

    // 2) Mobile 390x844 responsive check with expanded Dream Latent & Growth panels
    await page.setViewportSize({ width: 390, height: 844 });
    await visualizer.getByRole("button", { name: /01\s+Dream/i }).first().click();
    await visualizer.getByRole("button", { name: "Expand Latent Panel" }).click();
    await expect(visualizer.locator("app-dream-latent-panel")).toBeVisible();

    const overflowDream = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflowDream).toBeLessThanOrEqual(2);

    await visualizer.getByRole("button", { name: /06\s+Growth/i }).first().click();
    await visualizer.getByRole("button", { name: "Expand Growth Panel" }).click();
    await expect(visualizer.locator("app-growth-evolution-panel")).toBeVisible();

    const overflowGrowth = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflowGrowth).toBeLessThanOrEqual(2);

    errors.assertZeroErrors();
  });

  test("emits smooth metallic particle bursts between stage selections, supports Bursts On/Off toggle, and decays cleanly to zero", async ({
    page,
  }) => {
    const errors = attachErrorGuards(page);
    const visualizer = page.locator("app-sak-cycle-visualizer");

    const burstsToggle = visualizer.getByRole("button", { name: /stage transition particle bursts/i });
    await expect(burstsToggle).toHaveText("Bursts On");
    await expect(burstsToggle).toHaveAttribute("aria-pressed", "true");

    // Selecting Stage 02 Hope triggers immediate departure + wake + arrival metallic particles
    await visualizer.getByRole("button", { name: /02\s+Hope/i }).first().click();
    const particleLayer = visualizer.locator('[data-testid="sak-particle-layer"]');
    await expect(particleLayer).toBeVisible();
    const primitiveCount = await particleLayer.locator("line, circle, polygon").count();
    expect(primitiveCount).toBeGreaterThanOrEqual(6);

    // Particles decay smoothly back to zero so the rAF loop halts cleanly
    await expect(particleLayer).toHaveCount(0, { timeout: 3000 });

    // Toggling Bursts Off suppresses particle rendering on subsequent stage switches
    await burstsToggle.click();
    await expect(burstsToggle).toHaveText("Bursts Off");
    await expect(burstsToggle).toHaveAttribute("aria-pressed", "false");
    await visualizer.getByRole("button", { name: /05\s+Trust/i }).first().click();
    await expect(particleLayer).toHaveCount(0);

    // Toggling Bursts On fires an immediate preview arrival burst on the current stage
    await burstsToggle.click();
    await expect(burstsToggle).toHaveText("Bursts On");
    await expect(particleLayer).toBeVisible();

    errors.assertZeroErrors();
  });
});





