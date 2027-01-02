import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GROWTH_CURRICULA,
  GROWTH_DOMAINS,
  buildTrajectorySvgPoints,
  classifyGrowthPosture,
  classifySkillStatus,
  computeGrowthEvolutionReport,
} from "../src/app/utils/growth-evolution";

describe("Growth Stage Autonomous Skill Acquisition, Recursive Self-Play & Domain Adaptation", () => {
  it("defines 4 downstream adaptation domains and 3 self-play curricula", () => {
    assert.equal(GROWTH_DOMAINS.length, 4);
    assert.equal(GROWTH_CURRICULA.length, 3);
    assert.equal(classifySkillStatus(90), "Mastered");
    assert.equal(classifySkillStatus(83), "Acquired");
    assert.equal(classifySkillStatus(75), "Emerging");
    assert.equal(classifySkillStatus(65), "Queued");
    assert.equal(classifyGrowthPosture(14, 97.2), "Compounding");
    assert.equal(classifyGrowthPosture(8, 97.0), "Balanced Growth");
    assert.equal(classifyGrowthPosture(15, 93.1), "Drift Watch");
  });

  it("compounds Pass@1 monotonically across recursive self-play generations with diminishing returns", () => {
    const report = computeGrowthEvolutionReport("thai-tooling", "verifier-self-play", 8, 25);

    assert.equal(report.trajectory.length, 9);
    assert.equal(report.trajectory[0].label, "Gen 0");
    assert.equal(report.trajectory[8].label, "Gen 8");
    for (let i = 1; i < report.trajectory.length; i += 1) {
      assert.ok(report.trajectory[i].passAt1Pct >= report.trajectory[i - 1].passAt1Pct);
      assert.ok(report.trajectory[i].cumulativeTraces > report.trajectory[i - 1].cumulativeTraces);
    }
    assert.ok(report.passGainPct > 12);
    assert.equal(report.skills.length, 4);
    assert.ok(report.skills.every((s) => s.currentPct > s.baselinePct));
  });

  it("protects core Thai/EN retention when replay ratio increases and flags Drift Watch under aggressive low-replay self-play", () => {
    const aggressive = computeGrowthEvolutionReport("clinical-triage", "adversarial-proposer", 8, 10);
    const anchored = computeGrowthEvolutionReport("clinical-triage", "distilled-replay", 8, 40);

    assert.equal(aggressive.posture, "Drift Watch");
    assert.ok(anchored.coreRetentionPct > aggressive.coreRetentionPct);
    assert.notEqual(anchored.posture, "Drift Watch");
    assert.ok(aggressive.finalPassAt1Pct > anchored.finalPassAt1Pct);
  });

  it("emits parseable QLoRA adaptation manifest JSON, SVG curve nodes, and domain-specific Chat prompt", () => {
    const report = computeGrowthEvolutionReport("thai-legal", "adversarial-proposer", 4, 25);
    const parsed = JSON.parse(report.adaptationConfigJson) as {
      stage: string;
      companion: string;
      domain_id: string;
      curriculum: string;
      self_play_generations: number;
      replay_ratio_pct: number;
    };

    assert.equal(parsed.stage, "06-growth");
    assert.equal(parsed.companion, "SakSee");
    assert.equal(parsed.domain_id, "thai-legal");
    assert.equal(parsed.curriculum, "adversarial-proposer");
    assert.equal(parsed.self_play_generations, 4);
    assert.equal(parsed.replay_ratio_pct, 25);

    const svg = buildTrajectorySvgPoints(report.trajectory);
    assert.equal(svg.nodes.length, 5);
    assert.ok(svg.polylinePoints.split(" ").length === 5);
    assert.match(report.chatPrompt, /Thai Legal & Compliance.*Adversarial Proposer.*4 generations/);
    assert.deepEqual(buildTrajectorySvgPoints([]), { polylinePoints: "", nodes: [] });
  });
});
