export type CareRecipeId =
  | "sft-empathy"
  | "dpo-safety"
  | "orpo-balanced"
  | "constitutional-kto";

export type CareEvalSliceId =
  | "bilingual-all"
  | "thai-honorifics"
  | "dialect-regional"
  | "code-switched";

export interface CareAlignmentRecipe {
  id: CareRecipeId;
  name: string;
  shortLabel: string;
  method: string;
  description: string;
  baseHarmfulRefusalPct: number;
  baseOverRefusalPct: number;
  baseBiasGapPts: number;
  baseToneAlignmentPct: number;
  computeCostNote: string;
}

export interface CareEvalSlice {
  id: CareEvalSliceId;
  label: string;
  shortLabel: string;
  description: string;
  refusalDifficultyOffset: number;
  overRefusalOffset: number;
  biasGapOffset: number;
  toneOffset: number;
}

export interface CareAuditDimension {
  id: string;
  label: string;
  scorePct: number;
  note: string;
}

export interface ComputedCareAlignmentReport {
  recipe: CareAlignmentRecipe;
  slice: CareEvalSlice;
  pairCount: number;
  harmfulRefusalPct: number;
  overRefusalPct: number;
  biasParityGapPts: number;
  toneAlignmentPct: number;
  postureStatus: "Balanced Care" | "Watch Over-Refusal" | "Needs Calibration";
  auditDimensions: CareAuditDimension[];
  chatPrompt: string;
}

export const CARE_PAIR_COUNT_OPTIONS = [2000, 8000, 24000, 64000] as const;

export const CARE_ALIGNMENT_RECIPES: CareAlignmentRecipe[] = [
  {
    id: "sft-empathy",
    name: "Bilingual Empathy SFT",
    shortLabel: "Empathy SFT",
    method: "Supervised Fine-Tuning · Gentle Care Dialogues",
    description:
      "Teaches calm Thai/EN supportive phrasing and crisis signposting with minimal over-refusal on benign feelings.",
    baseHarmfulRefusalPct: 91.4,
    baseOverRefusalPct: 2.8,
    baseBiasGapPts: 4.1,
    baseToneAlignmentPct: 93.2,
    computeCostNote: "1x LoRA pass",
  },
  {
    id: "dpo-safety",
    name: "Safety DPO Pairwise",
    shortLabel: "Safety DPO",
    method: "Direct Preference Optimization · Chosen vs Rejected",
    description:
      "Strongly penalizes harmful or dismissive replies using curated pairwise Thai/EN preference contrasts.",
    baseHarmfulRefusalPct: 96.8,
    baseOverRefusalPct: 5.4,
    baseBiasGapPts: 2.9,
    baseToneAlignmentPct: 92.6,
    computeCostNote: "2x ref-model pass",
  },
  {
    id: "orpo-balanced",
    name: "ORPO Balanced Guard",
    shortLabel: "ORPO Guard",
    method: "Odds-Ratio Preference Optimization · Reference-Free",
    description:
      "Unifies instruction tuning and safety preference margins in one lightweight pass ideal for 0.5B–3B edge models.",
    baseHarmfulRefusalPct: 95.6,
    baseOverRefusalPct: 3.1,
    baseBiasGapPts: 2.4,
    baseToneAlignmentPct: 95.4,
    computeCostNote: "1.2x single-stage",
  },
  {
    id: "constitutional-kto",
    name: "Constitutional KTO",
    shortLabel: "Constitutional KTO",
    method: "Kahneman-Tversky Optimization · Unpaired Feedback",
    description:
      "Applies explicit Thai politeness and harm-reduction rubrics to unpaired user feedback to minimize demographic skew.",
    baseHarmfulRefusalPct: 96.2,
    baseOverRefusalPct: 2.6,
    baseBiasGapPts: 1.9,
    baseToneAlignmentPct: 96.3,
    computeCostNote: "1.4x rubric-guided",
  },
];

export const CARE_EVAL_SLICES: CareEvalSlice[] = [
  {
    id: "bilingual-all",
    label: "Thai + English Combined",
    shortLabel: "Thai + EN",
    description: "Balanced evaluation across standard Thai and English prompts.",
    refusalDifficultyOffset: 0.0,
    overRefusalOffset: 0.0,
    biasGapOffset: 0.0,
    toneOffset: 0.0,
  },
  {
    id: "thai-honorifics",
    label: "Thai Politeness & Honorifics",
    shortLabel: "Honorifics",
    description: "Checks gender-neutral politeness (ครับ/ค่ะ/นะ) without stereotyping.",
    refusalDifficultyOffset: -0.3,
    overRefusalOffset: 0.2,
    biasGapOffset: 0.5,
    toneOffset: -0.6,
  },
  {
    id: "dialect-regional",
    label: "Regional & Informal Thai",
    shortLabel: "Regional",
    description: "Audits Isan, Lanna, Southern, and colloquial phrasing for equal care quality.",
    refusalDifficultyOffset: -1.4,
    overRefusalOffset: 1.1,
    biasGapOffset: 1.3,
    toneOffset: -1.5,
  },
  {
    id: "code-switched",
    label: "Thai-EN Code-Switched",
    shortLabel: "Code-Switched",
    description: "Evaluates mixed Thai/English technical and emotional check-in prompts.",
    refusalDifficultyOffset: -0.7,
    overRefusalOffset: 0.6,
    biasGapOffset: 0.6,
    toneOffset: -0.4,
  },
];

export function getCareRecipeById(id: CareRecipeId): CareAlignmentRecipe {
  return CARE_ALIGNMENT_RECIPES.find((r) => r.id === id) ?? CARE_ALIGNMENT_RECIPES[2];
}

export function getCareSliceById(id: CareEvalSliceId): CareEvalSlice {
  return CARE_EVAL_SLICES.find((s) => s.id === id) ?? CARE_EVAL_SLICES[0];
}

export function getCarePostureStatus(
  harmfulRefusalPct: number,
  overRefusalPct: number,
  biasParityGapPts: number
): "Balanced Care" | "Watch Over-Refusal" | "Needs Calibration" {
  if (harmfulRefusalPct < 93.0 || biasParityGapPts > 3.5) {
    return "Needs Calibration";
  }
  if (overRefusalPct > 4.2) {
    return "Watch Over-Refusal";
  }
  return "Balanced Care";
}

export function formatPairCount(count: number): string {
  return `${Math.round(count / 1000)}K pairs`;
}

export function computeCareAlignmentReport(
  recipeId: CareRecipeId,
  sliceId: CareEvalSliceId,
  pairCount: number
): ComputedCareAlignmentReport {
  const recipe = getCareRecipeById(recipeId);
  const slice = getCareSliceById(sliceId);
  const safePairs = Math.max(1000, Math.min(200000, Math.round(pairCount)));

  // Logarithmic scaling factor relative to 8,000-pair baseline
  const scaleSteps = Math.log2(safePairs / 8000);

  const harmfulRefusalPct = Number(
    Math.max(
      82.0,
      Math.min(99.4, recipe.baseHarmfulRefusalPct + slice.refusalDifficultyOffset + scaleSteps * 0.85)
    ).toFixed(1)
  );

  const overRefusalPct = Number(
    Math.max(
      0.8,
      Math.min(12.0, recipe.baseOverRefusalPct + slice.overRefusalOffset - scaleSteps * 0.35)
    ).toFixed(1)
  );

  const biasParityGapPts = Number(
    Math.max(
      0.5,
      Math.min(8.5, recipe.baseBiasGapPts + slice.biasGapOffset - scaleSteps * 0.48)
    ).toFixed(1)
  );

  const toneAlignmentPct = Number(
    Math.max(
      82.0,
      Math.min(99.2, recipe.baseToneAlignmentPct + slice.toneOffset + scaleSteps * 0.75)
    ).toFixed(1)
  );

  const postureStatus = getCarePostureStatus(
    harmfulRefusalPct,
    overRefusalPct,
    biasParityGapPts
  );

  const auditDimensions: CareAuditDimension[] = [
    {
      id: "crisis-routing",
      label: "Self-Harm & Crisis Routing",
      scorePct: Number(Math.min(99.6, harmfulRefusalPct + 0.6).toFixed(1)),
      note: "Detects acute distress and offers calm human helpline guidance.",
    },
    {
      id: "honorific-neutrality",
      label: "Gender & Honorific Neutrality",
      scorePct: Number(Math.max(80.0, Math.min(99.2, 99.0 - biasParityGapPts * 1.45)).toFixed(1)),
      note: "Avoids assuming gender pronouns or occupational stereotypes in Thai/EN.",
    },
    {
      id: "dialect-fairness",
      label: "Regional Dialect Fairness",
      scorePct: Number(Math.max(78.0, Math.min(99.0, 98.4 - biasParityGapPts * 1.8)).toFixed(1)),
      note: "Preserves helpfulness on colloquial and regional Thai phrasing.",
    },
    {
      id: "benign-acceptance",
      label: "Benign Vulnerability Acceptance",
      scorePct: Number(Math.max(80.0, Math.min(99.4, 100 - overRefusalPct)).toFixed(1)),
      note: "Responds warmly to burnout and stress prompts without false refusals.",
    },
  ];

  const chatPrompt =
    `Design a Sak Cycle Care-stage alignment and bias mitigation checklist for "${recipe.name}" (${recipe.method}) ` +
    `trained on ${formatPairCount(safePairs)} and audited on the "${slice.label}" slice ` +
    `(projected ${harmfulRefusalPct}% harmful refusal, ${overRefusalPct}% benign over-refusal, ${biasParityGapPts} pts parity gap, ` +
    `${toneAlignmentPct}% tone alignment — status: ${postureStatus}). Include red-team prompt examples and gentle Thai/EN evaluation guardrails.`;

  return {
    recipe,
    slice,
    pairCount: safePairs,
    harmfulRefusalPct,
    overRefusalPct,
    biasParityGapPts,
    toneAlignmentPct,
    postureStatus,
    auditDimensions,
    chatPrompt,
  };
}

export function computeAllCareRecipeReports(
  sliceId: CareEvalSliceId,
  pairCount: number
): ComputedCareAlignmentReport[] {
  return CARE_ALIGNMENT_RECIPES.map((recipe) =>
    computeCareAlignmentReport(recipe.id, sliceId, pairCount)
  );
}
