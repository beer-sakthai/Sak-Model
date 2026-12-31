import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CARE_ALIGNMENT_RECIPES,
  CARE_EVAL_SLICES,
  computeAllCareRecipeReports,
  computeCareAlignmentReport,
  formatPairCount,
  getCarePostureStatus,
} from "../src/app/utils/care-alignment";

describe("Care Stage Model Alignment, Safety Fine-Tuning & Bias Mitigation Metrics", () => {
  it("defines 4 alignment recipes and 4 bilingual/demographic evaluation slices", () => {
    assert.equal(CARE_ALIGNMENT_RECIPES.length, 4);
    assert.equal(CARE_EVAL_SLICES.length, 4);
  });

  it("improves harmful refusal and narrows bias parity gap as preference pairs scale from 2K to 64K", () => {
    const small = computeCareAlignmentReport("orpo-balanced", "dialect-regional", 2000);
    const large = computeCareAlignmentReport("orpo-balanced", "dialect-regional", 64000);

    assert.ok(large.harmfulRefusalPct > small.harmfulRefusalPct);
    assert.ok(large.biasParityGapPts < small.biasParityGapPts);
    assert.ok(large.overRefusalPct < small.overRefusalPct);
    assert.ok(large.toneAlignmentPct > small.toneAlignmentPct);
  });

  it("computes all 4 comparative recipe rows with 4 safety/bias audit dimensions each", () => {
    const rows = computeAllCareRecipeReports("bilingual-all", 8000);
    assert.equal(rows.length, 4);

    for (const row of rows) {
      assert.equal(row.auditDimensions.length, 4);
      for (const dim of row.auditDimensions) {
        assert.ok(dim.scorePct >= 75 && dim.scorePct <= 100);
      }
    }

    const kto = rows.find((r) => r.recipe.id === "constitutional-kto")!;
    const sft = rows.find((r) => r.recipe.id === "sft-empathy")!;
    assert.ok(kto.biasParityGapPts < sft.biasParityGapPts);
    assert.match(kto.chatPrompt, /Constitutional KTO.*8K pairs.*Thai \+ English Combined/);
  });

  it("classifies alignment postures and formats pair counts cleanly", () => {
    assert.equal(getCarePostureStatus(96.0, 2.8, 2.0), "Balanced Care");
    assert.equal(getCarePostureStatus(96.5, 5.2, 2.4), "Watch Over-Refusal");
    assert.equal(getCarePostureStatus(91.0, 2.5, 4.2), "Needs Calibration");

    assert.equal(formatPairCount(8000), "8K pairs");
    assert.equal(formatPairCount(64000), "64K pairs");
  });
});
