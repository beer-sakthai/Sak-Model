import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HOPE_HARDWARE_PROFILES,
  HOPE_MODEL_SCALES,
  HOPE_ZERO_SHOT_PIPELINES,
  computeAllHopeScaleBenchmarks,
  computeHopeLatencyBenchmark,
  getLatencyBudgetStatus,
} from "../src/app/utils/hope-pipeline";

describe("Hope Stage Zero-Shot Inference Pipelines & Generation Latency Benchmarks", () => {
  it("defines 4 zero-shot pipelines, 3 hardware targets, and 3 SakThai GGUF scales", () => {
    assert.equal(HOPE_ZERO_SHOT_PIPELINES.length, 4);
    assert.equal(HOPE_HARDWARE_PROFILES.length, 3);
    assert.equal(HOPE_MODEL_SCALES.length, 3);
  });

  it("ensures stage breakdown milliseconds sum exactly to P50 total latency and P95 >= P50", () => {
    const bench = computeHopeLatencyBenchmark("direct-tool-call", "apple-m3", "1.5b", 1024);
    const stageSum = bench.stageBreakdown.reduce((sum, s) => sum + s.ms, 0);

    assert.equal(stageSum, bench.p50TotalMs);
    assert.ok(bench.p95TotalMs > bench.p50TotalMs);
    assert.equal(
      bench.ttftMs,
      bench.stageBreakdown[0].ms + bench.stageBreakdown[1].ms
    );
  });

  it("orders latency across hardware targets (Apple Metal < Laptop CPU < Edge ARM)", () => {
    const metal = computeHopeLatencyBenchmark("bilingual-reframe", "apple-m3", "1.5b", 512);
    const cpu = computeHopeLatencyBenchmark("bilingual-reframe", "laptop-cpu", "1.5b", 512);
    const arm = computeHopeLatencyBenchmark("bilingual-reframe", "edge-arm", "1.5b", 512);

    assert.ok(metal.p50TotalMs < cpu.p50TotalMs);
    assert.ok(cpu.p50TotalMs < arm.p50TotalMs);
    assert.ok(metal.decodeTokPerSec > cpu.decodeTokPerSec);
    assert.ok(cpu.decodeTokPerSec > arm.decodeTokPerSec);
  });

  it("scales latency monotonically across 0.5B, 1.5B, and 3B checkpoints and applies speculative draft speedup on 3B", () => {
    const rows = computeAllHopeScaleBenchmarks("direct-tool-call", "laptop-cpu", 512);
    assert.equal(rows.length, 3);
    assert.ok(rows[0].p50TotalMs < rows[1].p50TotalMs);
    assert.ok(rows[1].p50TotalMs < rows[2].p50TotalMs);

    const direct3b = computeHopeLatencyBenchmark("bilingual-reframe", "apple-m3", "3b", 512);
    const spec3b = computeHopeLatencyBenchmark("draft-speculative", "apple-m3", "3b", 512);
    assert.ok(spec3b.decodeTokPerSec > direct3b.decodeTokPerSec);
    assert.match(spec3b.chatPrompt, /Speculative Draft Decode.*SakThai 3B v8\.1/);
  });

  it("classifies TTFT latency budgets cleanly", () => {
    assert.equal(getLatencyBudgetStatus(120), "Within Budget");
    assert.equal(getLatencyBudgetStatus(320), "Tight Margin");
    assert.equal(getLatencyBudgetStatus(640), "Over Budget");
  });
});
