import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_JOY_WEIGHTS,
  JOY_PERSONA_PRESETS,
  JOY_RL_POLICIES,
  computeAllJoyPolicyProfiles,
  computeJoyRlProfile,
  getJoyPostureStatus,
  normalizePersonaWeights,
} from "../src/app/utils/joy-creative-rl";

describe("Joy Stage Creative Reinforcement Learning & Expressive Persona Weights", () => {
  it("defines 4 creative RL policies and 4 expressive SakTan persona presets", () => {
    assert.equal(JOY_RL_POLICIES.length, 4);
    assert.equal(JOY_PERSONA_PRESETS.length, 4);
  });

  it("normalizes persona adapter weights cleanly to 100% including zero-sum fallback", () => {
    const shares = normalizePersonaWeights(DEFAULT_JOY_WEIGHTS);
    assert.equal(shares.length, 4);
    assert.equal(
      shares.reduce((sum, s) => sum + s.sharePct, 0),
      100
    );

    const zeroShares = normalizePersonaWeights({ warmth: 0, novelty: 0, rhythm: 0, grounding: 0 });
    assert.equal(
      zeroShares.reduce((sum, s) => sum + s.sharePct, 0),
      100
    );
    assert.equal(zeroShares[0].sharePct, 25);
  });

  it("increases creative diversity and KL drift when KL beta decreases, while grounding protects JSON schema retention", () => {
    const tightKl = computeJoyRlProfile("grpo-creative", 0.2, DEFAULT_JOY_WEIGHTS);
    const looseKl = computeJoyRlProfile("grpo-creative", 0.02, DEFAULT_JOY_WEIGHTS);

    assert.ok(looseKl.diversityDistinct2Pct > tightKl.diversityDistinct2Pct);
    assert.ok(looseKl.klDriftNats > tightKl.klDriftNats);

    const lowGround = computeJoyRlProfile("rloo-story", 0.05, {
      warmth: 0.7,
      novelty: 0.95,
      rhythm: 0.8,
      grounding: 0.2,
    });
    const highGround = computeJoyRlProfile("rloo-story", 0.05, {
      warmth: 0.7,
      novelty: 0.95,
      rhythm: 0.8,
      grounding: 0.95,
    });
    assert.ok(highGround.schemaRetentionPct > lowGround.schemaRetentionPct);
  });

  it("produces parseable adapter merge manifest JSON and comparative profiles for all 4 policies", () => {
    const rows = computeAllJoyPolicyProfiles(0.05, DEFAULT_JOY_WEIGHTS);
    assert.equal(rows.length, 4);

    for (const row of rows) {
      const parsed = JSON.parse(row.adapterManifestJson) as {
        stage: string;
        companion: string;
        rl_policy: string;
        kl_beta: number;
      };
      assert.equal(parsed.stage, "04-joy");
      assert.equal(parsed.companion, "SakTan");
      assert.equal(parsed.rl_policy, row.policy.id);
      assert.equal(parsed.kl_beta, 0.05);
      assert.match(row.chatPrompt, /Joy-stage creative reinforcement learning brief/);
    }
  });

  it("classifies expressive RL postures accurately", () => {
    assert.equal(getJoyPostureStatus(81.0, 96.0, 0.16), "Balanced Expressive");
    assert.equal(getJoyPostureStatus(89.0, 91.5, 0.34), "High Exploration");
    assert.equal(getJoyPostureStatus(73.0, 97.2, 0.11), "Grounded Classic");
  });
});
