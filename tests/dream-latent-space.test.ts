import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DREAM_SEED_ARCHETYPES,
  classifyLatentPosture,
  computeDreamLatentReport,
  cosineSimilarity,
  interpolateEmbeddings,
  latentToSvg,
  normalizeVector,
} from "../src/app/utils/dream-latent-space";

describe("Dream Stage Generative Conceptual Seed Discovery & Latent Space Exploration", () => {
  it("defines 4 conceptual seed archetypes with valid unit-normalizable embeddings and SVG projections", () => {
    assert.equal(DREAM_SEED_ARCHETYPES.length, 4);
    for (const arch of DREAM_SEED_ARCHETYPES) {
      const unit = normalizeVector(arch.embedding);
      const norm = Math.hypot(...unit);
      assert.ok(Math.abs(norm - 1) < 1e-6);
      assert.ok(Math.abs(cosineSimilarity(arch.embedding, arch.embedding) - 1) < 1e-6);

      const pt = latentToSvg(arch.x, arch.y);
      assert.ok(pt.sx > 0 && pt.sx < 360);
      assert.ok(pt.sy > 0 && pt.sy < 220);
    }
  });

  it("interpolates unit embeddings cleanly via SLERP and LERP across alpha endpoints", () => {
    const a = DREAM_SEED_ARCHETYPES[0].embedding;
    const b = DREAM_SEED_ARCHETYPES[1].embedding;

    const startSlerp = interpolateEmbeddings(a, b, 0, "slerp");
    const endSlerp = interpolateEmbeddings(a, b, 1, "slerp");
    const midSlerp = interpolateEmbeddings(a, b, 0.5, "slerp");
    const midLerp = interpolateEmbeddings(a, b, 0.5, "lerp");

    assert.ok(cosineSimilarity(startSlerp, a) > 0.9999);
    assert.ok(cosineSimilarity(endSlerp, b) > 0.9999);
    assert.ok(Math.abs(Math.hypot(...midSlerp) - 1) < 1e-6);
    assert.ok(Math.abs(Math.hypot(...midLerp) - 1) < 1e-6);

    // Zero-norm vector & identical-vector SLERP (omega < 1e-4) edge cases
    assert.deepEqual(normalizeVector([0, 0, 0, 0]), [0, 0, 0, 0]);
    const identicalSlerp = interpolateEmbeddings(a, a, 0.5, "slerp");
    assert.ok(cosineSimilarity(identicalSlerp, a) > 0.9999);
  });

  it("ranks 4 discovered conceptual seeds deterministically and reacts to seed number, drift radius, and interpolation mode", () => {
    const slerpReport = computeDreamLatentReport(
      "sovereign-edge",
      "bilingual-empathy",
      "slerp",
      0.5,
      0.45,
      42
    );
    const lerpReport = computeDreamLatentReport(
      "sovereign-edge",
      "bilingual-empathy",
      "lerp",
      0.5,
      0.45,
      42
    );

    assert.equal(slerpReport.discoveredSeeds.length, 4);
    assert.ok(slerpReport.interpolationPathD.includes(" Q "));
    assert.ok(lerpReport.interpolationPathD.includes(" L "));
    assert.ok(
      slerpReport.discoveredSeeds[0].cosineAffinityPct >=
        slerpReport.discoveredSeeds[1].cosineAffinityPct
    );

    // Increasing drift to 0.85 shifts posture to Frontier Discovery and raises novelty
    const divergent = computeDreamLatentReport(
      "sovereign-edge",
      "civic-commons",
      "slerp",
      0.5,
      0.85,
      43
    );
    assert.equal(divergent.posture, "Frontier Discovery");
    assert.equal(classifyLatentPosture(10, 0.15), "Focused Anchor");
    assert.equal(classifyLatentPosture(22, 0.45), "Balanced Synthesis");
    assert.notEqual(divergent.probeX, slerpReport.probeX);
  });

  it("emits parseable Conceptual Seed Manifest JSON and Dream-stage Chat prompt", () => {
    const report = computeDreamLatentReport(
      "structured-craft",
      "civic-commons",
      "slerp",
      0.75,
      0.45,
      45
    );
    const parsed = JSON.parse(report.seedBriefJson) as {
      stage: string;
      companion: string;
      seed_id: string;
      interpolation: string;
      alpha: number;
      seed_a: string;
      seed_b: string;
    };

    assert.equal(parsed.stage, "01-dream");
    assert.equal(parsed.companion, "SakThai");
    assert.equal(parsed.seed_id, "sak-seed-45");
    assert.equal(parsed.interpolation, "slerp");
    assert.equal(parsed.alpha, 0.75);
    assert.equal(parsed.seed_a, "structured-craft");
    assert.equal(parsed.seed_b, "civic-commons");
    assert.match(
      report.chatPrompt,
      /Dream-stage conceptual seed in latent space \(#45, SLERP α=0\.75/
    );
  });
});
