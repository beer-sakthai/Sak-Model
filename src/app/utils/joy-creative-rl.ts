export type JoyRlPolicyId =
  | "grpo-creative"
  | "rloo-story"
  | "ppo-multi-reward"
  | "spin-selfplay";

export type JoyModalTab = "rl-policies" | "persona-weights";
export type JoyPresetId =
  | "celebrate-release"
  | "poetic-thai"
  | "playful-brainstorm"
  | "grounded-warmth";

export interface JoyPersonaWeights {
  warmth: number;
  novelty: number;
  rhythm: number;
  grounding: number;
}

export interface JoyPersonaPreset {
  id: JoyPresetId;
  label: string;
  description: string;
  weights: JoyPersonaWeights;
}

export interface JoyRlPolicy {
  id: JoyRlPolicyId;
  name: string;
  shortLabel: string;
  mechanism: string;
  description: string;
  baseDiversityPct: number;
  baseWarmthPct: number;
  baseSchemaRetentionPct: number;
  baseKlDriftNats: number;
  memoryFootprintNote: string;
}

export interface NormalizedWeightShare {
  key: keyof JoyPersonaWeights;
  label: string;
  raw: number;
  sharePct: number;
}

export interface ComputedJoyRlProfile {
  policy: JoyRlPolicy;
  klBeta: number;
  weights: JoyPersonaWeights;
  normalizedShares: NormalizedWeightShare[];
  diversityDistinct2Pct: number;
  warmthScorePct: number;
  schemaRetentionPct: number;
  klDriftNats: number;
  postureStatus: "Balanced Expressive" | "High Exploration" | "Grounded Classic";
  adapterManifestJson: string;
  chatPrompt: string;
}

export const JOY_KL_BETA_OPTIONS = [0.02, 0.05, 0.1, 0.2] as const;

export const DEFAULT_JOY_WEIGHTS: JoyPersonaWeights = {
  warmth: 0.75,
  novelty: 0.55,
  rhythm: 0.65,
  grounding: 0.7,
};

export const JOY_RL_POLICIES: JoyRlPolicy[] = [
  {
    id: "grpo-creative",
    name: "Creative GRPO",
    shortLabel: "GRPO",
    mechanism: "Group Relative Policy Optimization · Critic-Free Rollouts",
    description:
      "Scores 8 bilingual rollouts per prompt against warmth, freshness, and JSON validity without a heavy value critic.",
    baseDiversityPct: 79.4,
    baseWarmthPct: 92.8,
    baseSchemaRetentionPct: 96.4,
    baseKlDriftNats: 0.18,
    memoryFootprintNote: "No critic network",
  },
  {
    id: "rloo-story",
    name: "RLOO Narrative",
    shortLabel: "RLOO",
    mechanism: "REINFORCE Leave-One-Out · Expressive Reward Baseline",
    description:
      "Uses leave-one-out group baselines to reward natural Thai celebratory phrasing while keeping variance low.",
    baseDiversityPct: 82.1,
    baseWarmthPct: 94.2,
    baseSchemaRetentionPct: 95.3,
    baseKlDriftNats: 0.22,
    memoryFootprintNote: "Low-variance PG",
  },
  {
    id: "ppo-multi-reward",
    name: "Multi-Reward PPO",
    shortLabel: "PPO",
    mechanism: "Proximal Policy Optimization · Clipped Surrogate + Critic",
    description:
      "Balances separate warmth, rhythmic cadence, and tool-schema reward heads via tight clipped updates.",
    baseDiversityPct: 77.8,
    baseWarmthPct: 93.6,
    baseSchemaRetentionPct: 97.1,
    baseKlDriftNats: 0.14,
    memoryFootprintNote: "Actor + Critic",
  },
  {
    id: "spin-selfplay",
    name: "SPIN Self-Play",
    shortLabel: "SPIN",
    mechanism: "Self-Play Fine-Tuning · Iterative Style Contrast",
    description:
      "Distinguishes human-crafted Thai/EN gratitude notes from prior checkpoints to steadily sharpen expressive voice.",
    baseDiversityPct: 80.6,
    baseWarmthPct: 91.9,
    baseSchemaRetentionPct: 96.8,
    baseKlDriftNats: 0.16,
    memoryFootprintNote: "Offline self-play",
  },
];

export const JOY_PERSONA_PRESETS: JoyPersonaPreset[] = [
  {
    id: "celebrate-release",
    label: "Ship Celebration",
    description: "Warm gratitude with crisp technical milestone grounding.",
    weights: { warmth: 0.85, novelty: 0.55, rhythm: 0.7, grounding: 0.8 },
  },
  {
    id: "poetic-thai",
    label: "Thai Lyrical Craft",
    description: "Rich bilingual cadence and gentle Thai idioms with vivid imagery.",
    weights: { warmth: 0.8, novelty: 0.8, rhythm: 0.95, grounding: 0.55 },
  },
  {
    id: "playful-brainstorm",
    label: "Playful Divergent",
    description: "High novelty exploration for unexpected product & story sparks.",
    weights: { warmth: 0.7, novelty: 0.95, rhythm: 0.75, grounding: 0.45 },
  },
  {
    id: "grounded-warmth",
    label: "Grounded Gratitude",
    description: "Steady appreciation tuned for strict JSON tool-calling accuracy.",
    weights: { warmth: 0.75, novelty: 0.35, rhythm: 0.55, grounding: 0.95 },
  },
];

export function clampWeight(val: number): number {
  if (!Number.isFinite(val)) return 0.5;
  return Number(Math.max(0, Math.min(1, val)).toFixed(2));
}

export function getJoyPolicyById(id: JoyRlPolicyId): JoyRlPolicy {
  return JOY_RL_POLICIES.find((p) => p.id === id) ?? JOY_RL_POLICIES[0];
}

export function normalizePersonaWeights(weights: JoyPersonaWeights): NormalizedWeightShare[] {
  const safe: JoyPersonaWeights = {
    warmth: clampWeight(weights.warmth),
    novelty: clampWeight(weights.novelty),
    rhythm: clampWeight(weights.rhythm),
    grounding: clampWeight(weights.grounding),
  };

  const sum = safe.warmth + safe.novelty + safe.rhythm + safe.grounding;
  const entries: Array<{ key: keyof JoyPersonaWeights; label: string; raw: number }> = [
    { key: "warmth", label: "Warmth & Gratitude", raw: safe.warmth },
    { key: "novelty", label: "Creative Novelty", raw: safe.novelty },
    { key: "rhythm", label: "Bilingual Rhythm", raw: safe.rhythm },
    { key: "grounding", label: "Schema Grounding", raw: safe.grounding },
  ];

  if (sum <= 0) {
    return entries.map((e) => ({ ...e, sharePct: 25 }));
  }

  const rawPcts = entries.map((e) => Math.round((e.raw / sum) * 100));
  const diff = 100 - rawPcts.reduce((acc, n) => acc + n, 0);
  rawPcts[0] += diff;

  return entries.map((e, idx) => ({
    ...e,
    sharePct: Math.max(0, rawPcts[idx]),
  }));
}

export function getJoyPostureStatus(
  diversityDistinct2Pct: number,
  schemaRetentionPct: number,
  klDriftNats: number
): "Balanced Expressive" | "High Exploration" | "Grounded Classic" {
  if (klDriftNats > 0.28 || schemaRetentionPct < 93.0) {
    return "High Exploration";
  }
  if (diversityDistinct2Pct < 76.0) {
    return "Grounded Classic";
  }
  return "Balanced Expressive";
}

export function computeJoyRlProfile(
  policyId: JoyRlPolicyId,
  klBeta: number,
  weights: JoyPersonaWeights
): ComputedJoyRlProfile {
  const policy = getJoyPolicyById(policyId);
  const safeBeta = Math.max(0.01, Math.min(0.5, Number.isFinite(klBeta) ? klBeta : 0.05));
  const safeWeights: JoyPersonaWeights = {
    warmth: clampWeight(weights.warmth),
    novelty: clampWeight(weights.novelty),
    rhythm: clampWeight(weights.rhythm),
    grounding: clampWeight(weights.grounding),
  };

  const normalizedShares = normalizePersonaWeights(safeWeights);

  // Lower KL beta allows more stylistic divergence; higher KL beta anchors tightly to SFT reference
  const betaFactor = Math.log2(0.05 / safeBeta);

  const diversityDistinct2Pct = Number(
    Math.max(
      62.0,
      Math.min(
        96.5,
        policy.baseDiversityPct +
          (safeWeights.novelty - 0.55) * 12.5 +
          (safeWeights.rhythm - 0.65) * 4.5 +
          betaFactor * 3.1
      )
    ).toFixed(1)
  );

  const warmthScorePct = Number(
    Math.max(
      76.0,
      Math.min(
        99.2,
        policy.baseWarmthPct +
          (safeWeights.warmth - 0.75) * 9.5 +
          (safeWeights.rhythm - 0.65) * 3.2
      )
    ).toFixed(1)
  );

  const schemaRetentionPct = Number(
    Math.max(
      85.0,
      Math.min(
        99.4,
        policy.baseSchemaRetentionPct +
          (safeWeights.grounding - 0.7) * 6.8 -
          Math.max(0, safeWeights.novelty - 0.65) * 5.2 -
          Math.max(0, betaFactor) * 1.45
      )
    ).toFixed(1)
  );

  const klDriftNats = Number(
    Math.max(
      0.04,
      Math.min(
        0.55,
        policy.baseKlDriftNats * Math.pow(0.05 / safeBeta, 0.45) +
          (safeWeights.novelty - 0.55) * 0.08 -
          (safeWeights.grounding - 0.7) * 0.04
      )
    ).toFixed(2)
  );

  const postureStatus = getJoyPostureStatus(
    diversityDistinct2Pct,
    schemaRetentionPct,
    klDriftNats
  );

  const adapterManifest = {
    stage: "04-joy",
    companion: "SakTan",
    rl_policy: policy.id,
    kl_beta: safeBeta,
    lora_merge: "ties-linear",
    adapter_weights: {
      warmth_gratitude: safeWeights.warmth,
      creative_novelty: safeWeights.novelty,
      bilingual_rhythm: safeWeights.rhythm,
      schema_grounding: safeWeights.grounding,
    },
    projected_metrics: {
      distinct_2_pct: diversityDistinct2Pct,
      warmth_pct: warmthScorePct,
      tool_json_retention_pct: schemaRetentionPct,
      kl_drift_nats: klDriftNats,
    },
  };

  const adapterManifestJson = JSON.stringify(adapterManifest, null, 2);

  const chatPrompt =
    `Craft a Sak Cycle Joy-stage creative reinforcement learning brief using ${policy.name} (KL beta=${safeBeta}) ` +
    `with expressive persona adapter weights (warmth=${safeWeights.warmth}, novelty=${safeWeights.novelty}, ` +
    `rhythm=${safeWeights.rhythm}, grounding=${safeWeights.grounding}) — projected ${diversityDistinct2Pct}% Distinct-2 diversity, ` +
    `${warmthScorePct}% warmth, ${schemaRetentionPct}% <tool_call> JSON retention, and ${klDriftNats} nats KL drift (${postureStatus}). ` +
    `Include a celebratory Thai/English sample response and reward shaping tips.`;

  return {
    policy,
    klBeta: safeBeta,
    weights: safeWeights,
    normalizedShares,
    diversityDistinct2Pct,
    warmthScorePct,
    schemaRetentionPct,
    klDriftNats,
    postureStatus,
    adapterManifestJson,
    chatPrompt,
  };
}

export function computeAllJoyPolicyProfiles(
  klBeta: number,
  weights: JoyPersonaWeights
): ComputedJoyRlProfile[] {
  return JOY_RL_POLICIES.map((policy) => computeJoyRlProfile(policy.id, klBeta, weights));
}
