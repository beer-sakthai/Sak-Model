import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SAK_CYCLE_STAGES,
  computeShortestRotation,
  computeStageArcs,
  computeTransitionArc,
  getNextStageIndex,
  getSakStageById,
  getTransitionMeta,
  sampleQuadraticBezier,
} from "../src/app/utils/sak-cycle.ts";
import { SAK_FAMILY_COMPANIONS } from "../src/app/utils/sak-journal.ts";
import { SAK_STAGE_SOUND_PROFILES } from "../src/app/utils/sak-ambient-synth.ts";

describe("Sak Cycle 6-stage state transition math and visualizer utilities", () => {
  it("defines all 6 canonical Sak Cycle stages in exact order with Sak Family companions and 60-degree orbital geometry", () => {
    assert.deepEqual(
      SAK_CYCLE_STAGES.map((s) => s.id),
      ["dream", "hope", "care", "joy", "trust", "growth"]
    );
    assert.deepEqual(
      SAK_CYCLE_STAGES.map((s) => s.companion),
      ["SakThai", "SakKing", "SakSit", "SakTan", "SakJules", "SakSee"]
    );
    assert.deepEqual(
      SAK_CYCLE_STAGES.map((s) => s.companion),
      SAK_FAMILY_COMPANIONS.map((c) => c.name)
    );
    assert.deepEqual(
      SAK_CYCLE_STAGES.map((s) => s.id),
      SAK_STAGE_SOUND_PROFILES.map((p) => p.id)
    );
    assert.deepEqual(
      SAK_CYCLE_STAGES.map((s) => s.angleDeg),
      [0, 60, 120, 180, 240, 300]
    );
    assert.equal(getSakStageById("trust").label, "Trust");
    assert.equal(getSakStageById("trust").companion, "SakJules");
    assert.equal(getSakStageById("unknown").id, "dream");
  });

  it("wraps stage indices cleanly forward and backward across boundaries", () => {
    assert.equal(getNextStageIndex(5, 1), 0);
    assert.equal(getNextStageIndex(0, -1), 5);
    assert.equal(getNextStageIndex(2, 2), 4);
  });

  it("computes shortest continuous rotation angles across 360-degree wrap-around", () => {
    // From Growth (300 deg) to Dream (0 deg) should advance +60 deg -> 360 deg (not snap back to 0)
    assert.equal(computeShortestRotation(300, 0), 360);
    // From Dream (360 deg) backward to Growth (300 deg) should rotate -60 deg -> 300 deg
    assert.equal(computeShortestRotation(360, 5), 300);
    // From Dream (0 deg) to Care (120 deg) -> +120 deg
    assert.equal(computeShortestRotation(0, 2), 120);
  });

  it("generates closed-loop Bezier arcs and interpolates smooth pulse coordinates", () => {
    const arcs = computeStageArcs();
    assert.equal(arcs.length, 6);
    assert.equal(arcs[5].fromId, "growth");
    assert.equal(arcs[5].toId, "dream");

    // Direct opposite jump (Dream 0 -> Joy 3) should bow cleanly without NaN
    const jumpArc = computeTransitionArc(SAK_CYCLE_STAGES[0], SAK_CYCLE_STAGES[3]);
    assert.match(jumpArc.d, /^M .+ Q .+ .+$/);

    const startPt = sampleQuadraticBezier(jumpArc, 0);
    const midPt = sampleQuadraticBezier(jumpArc, 0.5);
    const endPt = sampleQuadraticBezier(jumpArc, 1);
    assert.equal(startPt.x, jumpArc.x1);
    assert.equal(startPt.y, jumpArc.y1);
    assert.equal(endPt.x, jumpArc.x2);
    assert.equal(endPt.y, jumpArc.y2);
    assert.ok(Number.isFinite(midPt.x) && Number.isFinite(midPt.y));
  });

  it("classifies forward, backward, jump, and same-stage transitions accurately", () => {
    assert.equal(getTransitionMeta("dream", "dream").direction, "same");
    assert.equal(getTransitionMeta("dream", "hope").direction, "forward");
    assert.equal(getTransitionMeta("growth", "dream").direction, "forward");
    assert.equal(getTransitionMeta("dream", "growth").direction, "backward");
    assert.equal(getTransitionMeta("dream", "joy").direction, "jump");
  });
});
