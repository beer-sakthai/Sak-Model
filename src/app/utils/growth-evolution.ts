export type GrowthDomainId =
  | "thai-tooling"
  | "clinical-triage"
  | "thai-legal"
  | "edge-code";

export type GrowthCurriculumId =
  | "verifier-self-play"
  | "adversarial-proposer"
  | "distilled-replay";

export type GrowthGenerationCount = 1 | 2 | 4 | 8;
export type GrowthReplayRatio = 10 | 25 | 40;

export type GrowthPosture = "Compounding" | "Balanced Growth" | "Drift Watch";
export type AcquiredSkillStatus = "Mastered" | "Acquired" | "Emerging" | "Queued";

export interface GrowthDomainProfile {
  id: GrowthDomainId;
  name: string;
  shortLabel: string;
  adapterTag: string;
  basePassAt1Pct: number;
  maxReachablePct: number;
  retentionSensitivity: number;
  loraRank: number;
  adapterSizeMb: number;
  minutesPerGen: number;
  skillTemplates: Array<{
    id: string;
    name: string;
    baselinePct: number;
    gainWeight: number;
  }>;
}

export interface GrowthCurriculumProfile {
  id: GrowthCurriculumId;
  name: string;
  summary: string;
  velocityMultiplier: number;
  verifierYieldBasePct: number;
  forgettingPenaltyFactor: number;
  tracesPerGen: number;
}

export interface SelfPlayGenerationRow {
  generation: number;
  label: string;
  passAt1Pct: number;
  verifierYieldPct: number;
  cumulativeTraces: number;
  novelSkillsAcquired: number;
  coreRetentionPct: number;
}

export interface AcquiredSkillMetric {
  id: string;
  name: string;
  baselinePct: number;
  currentPct: number;
  deltaPct: number;
  status: AcquiredSkillStatus;
}

export interface ComputedGrowthEvolutionReport {
  domain: GrowthDomainProfile;
  curriculum: GrowthCurriculumProfile;
  generations: GrowthGenerationCount;
  replayRatioPct: GrowthReplayRatio;
  posture: GrowthPosture;
  baselinePassAt1Pct: number;
  finalPassAt1Pct: number;
  passGainPct: number;
  finalVerifierYieldPct: number;
  totalVerifiedTraces: number;
  coreRetentionPct: number;
  masteredSkillCount: number;
  totalSkillCount: number;
  estimatedMinutes: number;
  trajectory: SelfPlayGenerationRow[];
  skills: AcquiredSkillMetric[];
  adaptationConfigJson: string;
  chatPrompt: string;
}

export const GROWTH_DOMAINS: GrowthDomainProfile[] = [
  {
    id: "thai-tooling",
    name: "Thai JSON Tool-Calling",
    shortLabel: "JSON Tooling",
    adapterTag: "sakthai-qlora-tools-v9",
    basePassAt1Pct: 71.4,
    maxReachablePct: 95.8,
    retentionSensitivity: 0.92,
    loraRank: 16,
    adapterSizeMb: 18.4,
    minutesPerGen: 11,
    skillTemplates: [
      { id: "nested-schema", name: "Nested Thai/EN Argument Schema", baselinePct: 73.2, gainWeight: 1.08 },
      { id: "multi-tool", name: "Multi-Step Tool Chaining", baselinePct: 68.5, gainWeight: 1.15 },
      { id: "error-recovery", name: "Malformed Tool Output Recovery", baselinePct: 70.1, gainWeight: 0.98 },
      { id: "zero-hallucination", name: "Strict Enum & Type Grounding", baselinePct: 74.0, gainWeight: 0.94 },
    ],
  },
  {
    id: "clinical-triage",
    name: "Bilingual Clinical Triage",
    shortLabel: "Clinical TH/EN",
    adapterTag: "sakthai-qlora-med-v4",
    basePassAt1Pct: 66.8,
    maxReachablePct: 93.4,
    retentionSensitivity: 0.97,
    loraRank: 32,
    adapterSizeMb: 34.8,
    minutesPerGen: 16,
    skillTemplates: [
      { id: "symptom-struct", name: "Thai Symptom Intake Structuring", baselinePct: 69.0, gainWeight: 1.06 },
      { id: "red-flag", name: "Urgency Red-Flag Escalation", baselinePct: 71.5, gainWeight: 1.02 },
      { id: "dosage-refusal", name: "Unsafe Dosage Boundary Guard", baselinePct: 64.2, gainWeight: 1.12 },
      { id: "icd-mapping", name: "ICD-10 Bilingual Term Alignment", baselinePct: 62.5, gainWeight: 1.05 },
    ],
  },
  {
    id: "thai-legal",
    name: "Thai Legal & Compliance",
    shortLabel: "Legal & PDPA",
    adapterTag: "sakthai-qlora-lex-v3",
    basePassAt1Pct: 64.2,
    maxReachablePct: 92.0,
    retentionSensitivity: 0.95,
    loraRank: 32,
    adapterSizeMb: 36.2,
    minutesPerGen: 18,
    skillTemplates: [
      { id: "pdpa-clause", name: "PDPA Clause Risk Extraction", baselinePct: 66.4, gainWeight: 1.1 },
      { id: "statute-cite", name: "Thai Civil Code Citation Check", baselinePct: 61.0, gainWeight: 1.04 },
      { id: "redline-diff", name: "Bilingual Contract Redline Summary", baselinePct: 65.8, gainWeight: 1.08 },
      { id: "scope-caveat", name: "Non-Counsel Disclaimer Precision", baselinePct: 63.6, gainWeight: 0.96 },
    ],
  },
  {
    id: "edge-code",
    name: "Local Code & Shell Ops",
    shortLabel: "Edge Code Ops",
    adapterTag: "sakthai-qlora-dev-v6",
    basePassAt1Pct: 69.5,
    maxReachablePct: 94.6,
    retentionSensitivity: 0.89,
    loraRank: 16,
    adapterSizeMb: 19.6,
    minutesPerGen: 12,
    skillTemplates: [
      { id: "ts-patch", name: "Minimal TypeScript Patch Synthesis", baselinePct: 70.8, gainWeight: 1.12 },
      { id: "unit-tdd", name: "Edge-Case Unit Test Generation", baselinePct: 68.4, gainWeight: 1.08 },
      { id: "shell-safe", name: "Read-Only Diagnostic Shell Planning", baselinePct: 72.1, gainWeight: 0.95 },
      { id: "gguf-debug", name: "llama.cpp Runtime Log Triage", baselinePct: 66.7, gainWeight: 1.14 },
    ],
  },
];

export const GROWTH_CURRICULA: GrowthCurriculumProfile[] = [
  {
    id: "verifier-self-play",
    name: "Verifier Self-Play",
    summary: "Rejection-sampled rollouts filtered by deterministic schema & unit verifiers.",
    velocityMultiplier: 1.0,
    verifierYieldBasePct: 72.0,
    forgettingPenaltyFactor: 0.72,
    tracesPerGen: 420,
  },
  {
    id: "adversarial-proposer",
    name: "Adversarial Proposer",
    summary: "Proposer-Solver loop targeting unsolved edge cases for fastest skill discovery.",
    velocityMultiplier: 1.24,
    verifierYieldBasePct: 63.5,
    forgettingPenaltyFactor: 1.18,
    tracesPerGen: 560,
  },
  {
    id: "distilled-replay",
    name: "Distilled Replay Mix",
    summary: "Interleaves new verified trajectories with core Thai/EN anchor buffers.",
    velocityMultiplier: 0.88,
    verifierYieldBasePct: 76.8,
    forgettingPenaltyFactor: 0.44,
    tracesPerGen: 360,
  },
];

export const GROWTH_GENERATION_OPTIONS: GrowthGenerationCount[] = [1, 2, 4, 8];
export const GROWTH_REPLAY_OPTIONS: GrowthReplayRatio[] = [10, 25, 40];

function round1(val: number): number {
  return Number(val.toFixed(1));
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function getGrowthDomainById(id: GrowthDomainId): GrowthDomainProfile {
  return GROWTH_DOMAINS.find((d) => d.id === id) ?? GROWTH_DOMAINS[0];
}

export function getGrowthCurriculumById(id: GrowthCurriculumId): GrowthCurriculumProfile {
  return GROWTH_CURRICULA.find((c) => c.id === id) ?? GROWTH_CURRICULA[0];
}

export function classifyGrowthPosture(
  passGainPct: number,
  coreRetentionPct: number
): GrowthPosture {
  if (coreRetentionPct < 94.5) return "Drift Watch";
  if (passGainPct >= 11.0 && coreRetentionPct >= 96.0) return "Compounding";
  return "Balanced Growth";
}

export function classifySkillStatus(scorePct: number): AcquiredSkillStatus {
  if (scorePct >= 88.0) return "Mastered";
  if (scorePct >= 80.0) return "Acquired";
  if (scorePct >= 72.0) return "Emerging";
  return "Queued";
}

export function computeGrowthEvolutionReport(
  domainId: GrowthDomainId,
  curriculumId: GrowthCurriculumId,
  generations: GrowthGenerationCount,
  replayRatioPct: GrowthReplayRatio
): ComputedGrowthEvolutionReport {
  const domain = getGrowthDomainById(domainId);
  const curriculum = getGrowthCurriculumById(curriculumId);

  const replayDampening = replayRatioPct === 40 ? 0.91 : replayRatioPct === 25 ? 0.97 : 1.03;
  const replayShield = replayRatioPct === 40 ? 0.42 : replayRatioPct === 25 ? 0.68 : 1.25;
  const headRoom = domain.maxReachablePct - domain.basePassAt1Pct;

  const trajectory: SelfPlayGenerationRow[] = [];
  let cumulativeTraces = 0;

  for (let gen = 0; gen <= generations; gen += 1) {
    // Diminishing-returns exponential learning curve across recursive self-play generations
    const progressRatio =
      gen === 0
        ? 0
        : 1 - Math.exp(-0.27 * gen * curriculum.velocityMultiplier * replayDampening);
    const passAt1Pct = round1(
      clamp(domain.basePassAt1Pct + headRoom * progressRatio, domain.basePassAt1Pct, domain.maxReachablePct)
    );

    const verifierYieldPct = round1(
      clamp(
        curriculum.verifierYieldBasePct +
          (passAt1Pct - domain.basePassAt1Pct) * 0.58 +
          (replayRatioPct === 40 ? 1.8 : replayRatioPct === 10 ? -1.4 : 0),
        45,
        96.5
      )
    );

    if (gen > 0) {
      cumulativeTraces += Math.round(curriculum.tracesPerGen * (verifierYieldPct / 100));
    }

    const driftLoss =
      gen === 0
        ? 0
        : Math.pow(gen, 0.78) *
          0.95 *
          curriculum.forgettingPenaltyFactor *
          replayShield *
          domain.retentionSensitivity;
    const coreRetentionPct = round1(clamp(99.6 - driftLoss, 86.0, 99.6));

    const novelSkillsAcquired =
      gen === 0
        ? 0
        : domain.skillTemplates.filter((tpl) => {
            const score = clamp(
              tpl.baselinePct + (passAt1Pct - domain.basePassAt1Pct) * tpl.gainWeight,
              tpl.baselinePct,
              98.5
            );
            return score >= 80.0;
          }).length;

    trajectory.push({
      generation: gen,
      label: `Gen ${gen}`,
      passAt1Pct,
      verifierYieldPct,
      cumulativeTraces,
      novelSkillsAcquired,
      coreRetentionPct,
    });
  }

  const finalRow = trajectory[trajectory.length - 1];
  const passGainPct = round1(finalRow.passAt1Pct - domain.basePassAt1Pct);
  const posture = classifyGrowthPosture(passGainPct, finalRow.coreRetentionPct);

  const skills: AcquiredSkillMetric[] = domain.skillTemplates.map((tpl) => {
    const currentPct = round1(
      clamp(tpl.baselinePct + passGainPct * tpl.gainWeight, tpl.baselinePct, 98.5)
    );
    const deltaPct = round1(currentPct - tpl.baselinePct);
    return {
      id: tpl.id,
      name: tpl.name,
      baselinePct: tpl.baselinePct,
      currentPct,
      deltaPct,
      status: classifySkillStatus(currentPct),
    };
  });

  const masteredSkillCount = skills.filter(
    (s) => s.status === "Mastered" || s.status === "Acquired"
  ).length;
  const estimatedMinutes = Math.round(
    generations * domain.minutesPerGen * (replayRatioPct === 40 ? 1.15 : replayRatioPct === 25 ? 1.0 : 0.9)
  );

  const adaptationConfigJson = JSON.stringify(
    {
      stage: "06-growth",
      companion: "SakSee",
      domain_id: domain.id,
      adapter_tag: domain.adapterTag,
      curriculum: curriculum.id,
      self_play_generations: generations,
      replay_ratio_pct: replayRatioPct,
      lora_rank: domain.loraRank,
      adapter_size_mb: domain.adapterSizeMb,
      expected_pass_at_1_pct: finalRow.passAt1Pct,
      verifier_yield_pct: finalRow.verifierYieldPct,
      core_retention_pct: finalRow.coreRetentionPct,
      posture,
    },
    null,
    2
  );

  const chatPrompt =
    `Design a Sak Cycle Growth-stage autonomous skill acquisition & recursive self-play plan for ${domain.name} (${domain.adapterTag}, LoRA r=${domain.loraRank}) ` +
    `using ${curriculum.name} across ${generations} generations with ${replayRatioPct}% core Thai/EN replay — ` +
    `projected Pass@1 ${finalRow.passAt1Pct}% (+${passGainPct}%), verifier yield ${finalRow.verifierYieldPct}%, core retention ${finalRow.coreRetentionPct}% (${posture}). ` +
    `Include a concise 3-step local GGUF eval gate to prevent catastrophic forgetting before merging.`;

  return {
    domain,
    curriculum,
    generations,
    replayRatioPct,
    posture,
    baselinePassAt1Pct: domain.basePassAt1Pct,
    finalPassAt1Pct: finalRow.passAt1Pct,
    passGainPct,
    finalVerifierYieldPct: finalRow.verifierYieldPct,
    totalVerifiedTraces: finalRow.cumulativeTraces,
    coreRetentionPct: finalRow.coreRetentionPct,
    masteredSkillCount,
    totalSkillCount: skills.length,
    estimatedMinutes,
    trajectory,
    skills,
    adaptationConfigJson,
    chatPrompt,
  };
}

/**
 * Generates SVG polyline coordinates and point markers for the self-play Pass@1 trajectory.
 */
export function buildTrajectorySvgPoints(
  trajectory: SelfPlayGenerationRow[],
  width = 360,
  height = 110,
  padX = 24,
  padY = 16
): {
  polylinePoints: string;
  nodes: Array<{ x: number; y: number; label: string; passAt1Pct: number; coreRetentionPct: number }>;
} {
  if (trajectory.length === 0) {
    return { polylinePoints: "", nodes: [] };
  }
  const minVal = 55;
  const maxVal = 100;
  const spanX = width - padX * 2;
  const spanY = height - padY * 2;
  const lastIdx = Math.max(1, trajectory.length - 1);

  const nodes = trajectory.map((row, idx) => {
    const x = Number((padX + (idx / lastIdx) * spanX).toFixed(1));
    const normY = clamp((row.passAt1Pct - minVal) / (maxVal - minVal), 0, 1);
    const y = Number((height - padY - normY * spanY).toFixed(1));
    return {
      x,
      y,
      label: row.label,
      passAt1Pct: row.passAt1Pct,
      coreRetentionPct: row.coreRetentionPct,
    };
  });

  const polylinePoints = nodes.map((n) => `${n.x},${n.y}`).join(" ");
  return { polylinePoints, nodes };
}
