import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advanceTypewriterProgress,
  countGraphemes,
  deriveTerminalStreamState,
  sliceTypewriterText,
} from "../src/app/utils/terminal-typewriter";
import type { BenchmarkLogEvent } from "../src/types/studio";

function makeLog(overrides: Partial<BenchmarkLogEvent>): BenchmarkLogEvent {
  return {
    id: `log-${Math.random().toString(36).slice(2, 8)}`,
    ts: "2026-12-29T00:00:00.000Z",
    elapsedMs: 120,
    level: "runtime",
    stage: "suite_init",
    message: "Test log message",
    ...overrides,
  };
}

describe("Live SSE agent terminal typewriter & stream status utilities", () => {
  it("slices Thai combining marks and bilingual text cleanly without splitting grapheme clusters", () => {
    const thaiPhrase = "สวัสดี SakThai ก้าวหน้า";
    const total = countGraphemes(thaiPhrase);
    assert.ok(total > 10);
    assert.equal(sliceTypewriterText(thaiPhrase, 0), "");
    assert.equal(sliceTypewriterText(thaiPhrase, total), thaiPhrase);

    const firstWord = sliceTypewriterText("สวัสดี", 4);
    assert.equal(firstWord, "สวัสดี");
  });

  it("advances typewriter progress frame-rate-independently and accelerates on large backlogs", () => {
    const slowStep = advanceTypewriterProgress(0, 20, 16, 120);
    assert.equal(slowStep.done, false);
    assert.ok(slowStep.progress > 1.5 && slowStep.progress < 3);

    const backlogStep = advanceTypewriterProgress(0, 200, 16, 120);
    assert.ok(backlogStep.progress > slowStep.progress * 2);

    const doneStep = advanceTypewriterProgress(19.5, 20, 32, 120);
    assert.equal(doneStep.done, true);
    assert.equal(doneStep.visibleCount, 20);
  });

  it("derives standby and connecting states when logs are empty", () => {
    const idle = deriveTerminalStreamState([], false);
    assert.equal(idle.phase, "idle");
    assert.equal(idle.isActive, false);
    assert.equal(idle.badgeLabel, "Standby");

    const connecting = deriveTerminalStreamState([], true);
    assert.equal(connecting.phase, "initializing");
    assert.equal(connecting.isActive, true);
    assert.equal(connecting.badgeLabel, "Connecting SSE");
    assert.equal(connecting.badgeTone, "gold");
  });

  it("derives glowing token-streaming state and concatenates live GGUF token chunks", () => {
    const logs: BenchmarkLogEvent[] = [
      makeLog({ level: "info", stage: "suite_init", message: "Init" }),
      makeLog({ level: "agent", stage: "case_start", agent: "care", caseId: "c-care-1" }),
      makeLog({ level: "runtime", stage: "gguf_infer_start", agent: "care", caseId: "c-care-1" }),
      makeLog({
        level: "runtime",
        stage: "gguf_stream",
        agent: "care",
        caseId: "c-care-1",
        tokenChunk: "ฉันเข้าใจความเหนื่อยล้า",
        tokenCount: 6,
        tokensPerSec: 28.4,
      }),
      makeLog({
        level: "runtime",
        stage: "gguf_stream",
        agent: "care",
        caseId: "c-care-1",
        tokenChunk: "ของคุณครับ <tool_call>",
        tokenCount: 12,
        tokensPerSec: 31.2,
      }),
    ];

    const state = deriveTerminalStreamState(logs, true);
    assert.equal(state.phase, "generating");
    assert.equal(state.isActive, true);
    assert.equal(state.isGeneratingTokens, true);
    assert.equal(state.badgeLabel, "Streaming Tokens");
    assert.equal(state.badgeTone, "gold");
    assert.equal(state.activeStage, "care");
    assert.equal(state.activeStageLabel, "03 Care · SakSit");
    assert.equal(state.totalTokens, 12);
    assert.equal(state.tokensPerSec, 31.2);
    assert.equal(state.liveTokenText, "ฉันเข้าใจความเหนื่อยล้าของคุณครับ <tool_call>");
    assert.equal(state.liveTokenSource, "gguf");
  });

  it("derives complete and error states accurately after streaming stops", () => {
    const completed = deriveTerminalStreamState(
      [
        makeLog({ level: "agent", stage: "case_start", agent: "growth", caseId: "c-growth-1" }),
        makeLog({
          level: "runtime",
          stage: "candidate_loaded",
          agent: "growth",
          caseId: "c-growth-1",
          tokenChunk: "Growth reflection output",
          tokenCount: 18,
        }),
        makeLog({ level: "metric", stage: "case_scored", agent: "growth", caseId: "c-growth-1" }),
        makeLog({ level: "info", stage: "suite_complete", message: "Done" }),
      ],
      false
    );

    assert.equal(completed.phase, "complete");
    assert.equal(completed.isActive, false);
    assert.equal(completed.badgeLabel, "Cycle Complete");
    assert.equal(completed.completedCases, 1);
    assert.equal(completed.totalTokens, 18);
    assert.equal(completed.liveTokenSource, "candidate");

    const halted = deriveTerminalStreamState(
      [
        makeLog({ level: "info", stage: "suite_init" }),
        makeLog({ level: "error", stage: "stream_error", message: "Connection aborted" }),
      ],
      false
    );
    assert.equal(halted.phase, "error");
    assert.equal(halted.badgeLabel, "Stream Halted");
    assert.equal(halted.badgeTone, "copper");
  });

  it("handles zero/clamped frame deltas and empty targets safely", () => {
    const empty = advanceTypewriterProgress(0, 0, 16, 120);
    assert.equal(empty.done, true);
    assert.equal(empty.visibleCount, 0);

    const zeroDelta = advanceTypewriterProgress(4.4, 20, 0, 120);
    assert.equal(zeroDelta.done, false);
    assert.equal(zeroDelta.visibleCount, 4);
    assert.equal(zeroDelta.progress, 4.4);

    // Huge delta (e.g. background tab sleep 5000ms) is clamped to 100ms
    const clamped = advanceTypewriterProgress(0, 500, 5000, 100);
    assert.equal(clamped.done, false);
    assert.ok(clamped.progress < 100);
  });

  it("covers initializing, candidate_loaded, gguf_infer_start, evaluating, multi-case resets, and trace-ready states", () => {
    const initStreaming = deriveTerminalStreamState(
      [makeLog({ level: "agent", stage: "case_start", agent: "dream", caseId: "c1" })],
      true
    );
    assert.equal(initStreaming.phase, "initializing");
    assert.equal(initStreaming.badgeLabel, "Dispatching Cycle");
    assert.equal(initStreaming.activeStageLabel, "01 Dream · SakThai");

    const candidateStreaming = deriveTerminalStreamState(
      [
        makeLog({
          level: "runtime",
          stage: "candidate_loaded",
          agent: "hope",
          caseId: "c2",
          tokenChunk: "Hope candidate output",
          tokenCount: 9,
        }),
      ],
      true
    );
    assert.equal(candidateStreaming.phase, "generating");
    assert.equal(candidateStreaming.isGeneratingTokens, true);
    assert.equal(candidateStreaming.badgeLabel, "Streaming Output");
    assert.equal(candidateStreaming.liveTokenText, "Hope candidate output");

    const evaluatingStreaming = deriveTerminalStreamState(
      [
        makeLog({
          level: "runtime",
          stage: "gguf_stream",
          agent: "joy",
          caseId: "c3",
          detail: "Fallback detail preview",
          tokenCount: 8,
        }),
        makeLog({
          level: "runtime",
          stage: "gguf_infer_done",
          agent: "joy",
          caseId: "c3",
          detail: "Final joy output",
          tokenCount: 15,
        }),
        makeLog({ level: "metric", stage: "case_scored", agent: "joy", caseId: "c3" }),
      ],
      true
    );
    assert.equal(evaluatingStreaming.phase, "evaluating");
    assert.equal(evaluatingStreaming.badgeLabel, "Scoring Stage");
    assert.equal(evaluatingStreaming.badgeTone, "silver");
    assert.equal(evaluatingStreaming.liveTokenText, "Final joy output");
    assert.equal(evaluatingStreaming.totalTokens, 15);

    // Multi-case token buffer switches cleanly when caseId changes
    const switchedCase = deriveTerminalStreamState(
      [
        makeLog({
          level: "runtime",
          stage: "gguf_stream",
          agent: "dream",
          caseId: "c1",
          tokenChunk: "Old dream tokens",
          tokenCount: 10,
        }),
        makeLog({
          level: "runtime",
          stage: "gguf_stream",
          agent: "trust",
          caseId: "c2",
          tokenChunk: "Fresh trust tokens",
          tokenCount: 5,
        }),
      ],
      false
    );
    assert.equal(switchedCase.badgeLabel, "Trace Ready");
    assert.equal(switchedCase.liveTokenText, "Fresh trust tokens");
    assert.equal(switchedCase.totalTokens, 15);
  });
});
