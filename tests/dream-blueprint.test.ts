import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DREAM_HORIZON_PHASES,
  DREAM_VISION_METRICS,
  GGUF_QUANT_PROFILES,
  SAKTHAI_BASE_SCALES,
  computeAllQuantRows,
  computeQuantBlueprintSpec,
  formatStorageGb,
  getHardwareFitLabel,
} from "../src/app/utils/dream-blueprint";

describe("Dream Stage Vision Metrics & GGUF Quantization Blueprints", () => {
  it("defines 4 vision metrics, 3 multi-year horizon phases, 4 scales, and 7 quantization tiers", () => {
    assert.equal(DREAM_VISION_METRICS.length, 4);
    assert.equal(DREAM_HORIZON_PHASES.length, 3);
    assert.equal(SAKTHAI_BASE_SCALES.length, 4);
    assert.equal(GGUF_QUANT_PROFILES.length, 7);
  });

  it("computes monotonic disk footprint and tool-call accuracy from Q2_K up to BF16", () => {
    const rows = computeAllQuantRows("3b", 8192, "F16");
    assert.equal(rows.length, 7);

    for (let i = 1; i < rows.length; i += 1) {
      assert.ok(
        rows[i].weightsGb > rows[i - 1].weightsGb,
        `Expected ${rows[i].quant.id} weights (${rows[i].weightsGb}) > ${rows[i - 1].quant.id} (${rows[i - 1].weightsGb})`
      );
      assert.ok(
        rows[i].projectedToolAccuracyPct >= rows[i - 1].projectedToolAccuracyPct,
        `Expected ${rows[i].quant.id} accuracy >= ${rows[i - 1].quant.id}`
      );
    }
  });

  it("cuts KV cache RAM nearly in half when switching KV precision from F16 to Q8_0", () => {
    const f16 = computeQuantBlueprintSpec("3b", "Q4_K_M", 32768, "F16");
    const q8 = computeQuantBlueprintSpec("3b", "Q4_K_M", 32768, "Q8_0");

    assert.ok(q8.kvCacheGb < f16.kvCacheGb * 0.6);
    assert.ok(q8.totalRamGb < f16.totalRamGb);
    assert.equal(f16.weightsGb, q8.weightsGb);
  });

  it("builds imatrix-backed CLI commands for low-bit quants and convert_hf_to_gguf for BF16", () => {
    const q4 = computeQuantBlueprintSpec("0.5b", "Q4_K_M", 8192, "F16");
    assert.match(q4.imatrixCommand, /^llama-imatrix -m sakthai-context-0\.5b-merged-v9-bf16\.gguf/);
    assert.match(q4.quantizeCommand, /^llama-quantize --imatrix /);
    assert.match(q4.chatPrompt, /SakThai 0\.5B v9.*Q4_K_M/);

    const bf16 = computeQuantBlueprintSpec("7b", "BF16", 16384, "Q8_0");
    assert.match(bf16.quantizeCommand, /^python convert_hf_to_gguf\.py /);
    assert.equal(bf16.quant.imatrixRecommended, false);
  });

  it("formats storage sizes cleanly and classifies hardware fit tiers accurately", () => {
    assert.equal(formatStorageGb(0.5), "512 MB");
    assert.equal(formatStorageGb(2.345), "2.35 GB");

    assert.equal(getHardwareFitLabel(1.2), "Mobile / 4 GB Edge");
    assert.equal(getHardwareFitLabel(3.2), "Laptop / 8 GB RAM");
    assert.equal(getHardwareFitLabel(7.5), "Workstation / 16 GB RAM");
    assert.equal(getHardwareFitLabel(16.0), "Studio / 32 GB+ RAM");
  });
});
