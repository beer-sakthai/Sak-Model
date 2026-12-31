export type HopePipelineId =
  | "direct-tool-call"
  | "bilingual-reframe"
  | "rubric-classifier"
  | "draft-speculative";

export type HopeHardwareId = "apple-m3" | "laptop-cpu" | "edge-arm";
export type HopeScaleId = "0.5b" | "1.5b" | "3b";

export interface HopeZeroShotPipeline {
  id: HopePipelineId;
  name: string;
  shortLabel: string;
  pattern: string;
  description: string;
  expectedOutputTokens: number;
  prefillOverheadMs: number;
  schemaGuardMs: number;
  zeroShotAccuracyBasePct: number;
  speculativeSpeedupFactor: number;
}

export interface HopeHardwareProfile {
  id: HopeHardwareId;
  label: string;
  backend: string;
  prefillTokPerSecBase: number;
  decodeBandwidthGbPerSec: number;
  p95JitterMultiplier: number;
}

export interface HopeModelScale {
  id: HopeScaleId;
  name: string;
  quantization: string;
  weightsGb: number;
  prefillScaleFactor: number;
  accuracyBonusPct: number;
}

export interface HopePipelineStageTiming {
  id: string;
  label: string;
  ms: number;
  sharePct: number;
}

export interface ComputedHopeBenchmark {
  pipeline: HopeZeroShotPipeline;
  hardware: HopeHardwareProfile;
  scale: HopeModelScale;
  promptTokens: number;
  ttftMs: number;
  p50TotalMs: number;
  p95TotalMs: number;
  decodeTokPerSec: number;
  zeroShotPassRatePct: number;
  budgetStatus: "Within Budget" | "Tight Margin" | "Over Budget";
  stageBreakdown: HopePipelineStageTiming[];
  chatPrompt: string;
}

export const HOPE_PROMPT_TOKEN_OPTIONS = [256, 512, 1024, 2048] as const;

export const HOPE_ZERO_SHOT_PIPELINES: HopeZeroShotPipeline[] = [
  {
    id: "direct-tool-call",
    name: "Zero-Shot Tool Router",
    shortLabel: "Tool Router",
    pattern: "System Schema -> Single-Pass <tool_call> JSON",
    description:
      "Routes bilingual Thai/EN prompts directly into structured JSON arguments without few-shot examples.",
    expectedOutputTokens: 72,
    prefillOverheadMs: 12,
    schemaGuardMs: 8,
    zeroShotAccuracyBasePct: 93.5,
    speculativeSpeedupFactor: 1.0,
  },
  {
    id: "bilingual-reframe",
    name: "Thai/EN Calm Reframe",
    shortLabel: "Calm Reframe",
    pattern: "Zero-Shot Empathy Prompt -> 3-Step Recovery Plan",
    description:
      "Converts benchmark dips or user setbacks into grounded bilingual next steps in a single zero-shot stream.",
    expectedOutputTokens: 168,
    prefillOverheadMs: 14,
    schemaGuardMs: 5,
    zeroShotAccuracyBasePct: 95.2,
    speculativeSpeedupFactor: 1.0,
  },
  {
    id: "rubric-classifier",
    name: "Zero-Shot Rubric Judge",
    shortLabel: "Rubric Judge",
    pattern: "Criteria Matrix -> Calibrated Pass/Fail Verdict",
    description:
      "Scores candidate outputs against safety and format rubrics offline with deterministic low-temperature decoding.",
    expectedOutputTokens: 96,
    prefillOverheadMs: 16,
    schemaGuardMs: 10,
    zeroShotAccuracyBasePct: 94.4,
    speculativeSpeedupFactor: 1.0,
  },
  {
    id: "draft-speculative",
    name: "Speculative Draft Decode",
    shortLabel: "Speculative Draft",
    pattern: "0.5B Draft Proposal -> Target Verifier Acceptance",
    description:
      "Uses SakThai 0.5B as a local draft proposer to accelerate zero-shot generation while preserving verifier fidelity.",
    expectedOutputTokens: 144,
    prefillOverheadMs: 22,
    schemaGuardMs: 9,
    zeroShotAccuracyBasePct: 95.8,
    speculativeSpeedupFactor: 1.55,
  },
];

export const HOPE_HARDWARE_PROFILES: HopeHardwareProfile[] = [
  {
    id: "apple-m3",
    label: "Apple Metal",
    backend: "llama.cpp Metal · Unified RAM",
    prefillTokPerSecBase: 1850,
    decodeBandwidthGbPerSec: 88,
    p95JitterMultiplier: 1.14,
  },
  {
    id: "laptop-cpu",
    label: "Laptop CPU",
    backend: "llama.cpp AVX2 · 8 Threads",
    prefillTokPerSecBase: 640,
    decodeBandwidthGbPerSec: 36,
    p95JitterMultiplier: 1.24,
  },
  {
    id: "edge-arm",
    label: "Edge ARM",
    backend: "llama.cpp NEON · 8 GB SBC",
    prefillTokPerSecBase: 360,
    decodeBandwidthGbPerSec: 21,
    p95JitterMultiplier: 1.32,
  },
];

export const HOPE_MODEL_SCALES: HopeModelScale[] = [
  {
    id: "0.5b",
    name: "SakThai 0.5B v9",
    quantization: "Q4_K_M",
    weightsGb: 0.38,
    prefillScaleFactor: 1.0,
    accuracyBonusPct: 0.0,
  },
  {
    id: "1.5b",
    name: "SakThai 1.5B",
    quantization: "Q4_K_M",
    weightsGb: 1.02,
    prefillScaleFactor: 2.35,
    accuracyBonusPct: 1.9,
  },
  {
    id: "3b",
    name: "SakThai 3B v8.1",
    quantization: "Q4_K_M",
    weightsGb: 1.93,
    prefillScaleFactor: 4.1,
    accuracyBonusPct: 3.1,
  },
];

export function getHopePipelineById(id: HopePipelineId): HopeZeroShotPipeline {
  return HOPE_ZERO_SHOT_PIPELINES.find((p) => p.id === id) ?? HOPE_ZERO_SHOT_PIPELINES[0];
}

export function getHopeHardwareById(id: HopeHardwareId): HopeHardwareProfile {
  return HOPE_HARDWARE_PROFILES.find((h) => h.id === id) ?? HOPE_HARDWARE_PROFILES[0];
}

export function getHopeScaleById(id: HopeScaleId): HopeModelScale {
  return HOPE_MODEL_SCALES.find((s) => s.id === id) ?? HOPE_MODEL_SCALES[0];
}

export function getLatencyBudgetStatus(
  ttftMs: number
): "Within Budget" | "Tight Margin" | "Over Budget" {
  if (ttftMs <= 200) return "Within Budget";
  if (ttftMs <= 450) return "Tight Margin";
  return "Over Budget";
}

export function computeHopeLatencyBenchmark(
  pipelineId: HopePipelineId,
  hardwareId: HopeHardwareId,
  scaleId: HopeScaleId,
  promptTokens: number
): ComputedHopeBenchmark {
  const pipeline = getHopePipelineById(pipelineId);
  const hardware = getHopeHardwareById(hardwareId);
  const scale = getHopeScaleById(scaleId);
  const safePromptTokens = Math.max(64, Math.min(8192, Math.round(promptTokens)));

  // 1. Template & tokenization stage
  const templateMs = Math.max(
    4,
    Math.round(pipeline.prefillOverheadMs * 0.45 + safePromptTokens / 160)
  );

  // 2. Prompt prefill stage (scales with model size and input tokens)
  const effectivePrefillTokPerSec = Math.max(
    45,
    hardware.prefillTokPerSecBase / scale.prefillScaleFactor
  );
  const prefillMs = Math.max(
    14,
    Math.round((safePromptTokens / effectivePrefillTokPerSec) * 1000 + pipeline.prefillOverheadMs * 0.55)
  );

  // 3. Autoregressive decode stage (memory-bandwidth bound, accelerated by speculative draft on 1.5B/3B)
  const rawDecodeTokPerSec = hardware.decodeBandwidthGbPerSec / Math.max(0.32, scale.weightsGb + 0.16);
  const effectiveSpeedup =
    pipeline.id === "draft-speculative" && scale.id !== "0.5b"
      ? pipeline.speculativeSpeedupFactor
      : 1.0;
  const decodeTokPerSec = Number(
    Math.min(210, Math.max(8, rawDecodeTokPerSec * effectiveSpeedup)).toFixed(1)
  );
  const decodeMs = Math.max(
    24,
    Math.round((pipeline.expectedOutputTokens / decodeTokPerSec) * 1000)
  );

  // 4. Schema validation & <tool_call> guard
  const guardMs = pipeline.schemaGuardMs;

  const ttftMs = templateMs + prefillMs;
  const p50TotalMs = templateMs + prefillMs + decodeMs + guardMs;
  const p95TotalMs = Math.round(p50TotalMs * hardware.p95JitterMultiplier);

  const zeroShotPassRatePct = Number(
    Math.min(99.2, pipeline.zeroShotAccuracyBasePct + scale.accuracyBonusPct).toFixed(1)
  );
  const budgetStatus = getLatencyBudgetStatus(ttftMs);

  const rawStages: Array<{ id: string; label: string; ms: number }> = [
    { id: "template", label: "Template & Tokenize", ms: templateMs },
    { id: "prefill", label: "Prompt Prefill (TTFT)", ms: prefillMs },
    { id: "decode", label: `Token Decode (${pipeline.expectedOutputTokens} tok)`, ms: decodeMs },
    { id: "guard", label: "Schema & Tool Guard", ms: guardMs },
  ];

  const stageBreakdown: HopePipelineStageTiming[] = rawStages.map((st) => ({
    ...st,
    sharePct: Number(((st.ms / Math.max(1, p50TotalMs)) * 100).toFixed(1)),
  }));

  const chatPrompt =
    `Analyze a Sak Cycle Hope-stage zero-shot inference plan using the "${pipeline.name}" pipeline on ${scale.name} (${scale.quantization}) ` +
    `targeting ${hardware.label} (${hardware.backend}) with ${safePromptTokens} prompt tokens ` +
    `(projected TTFT ${ttftMs} ms, P50 ${p50TotalMs} ms, P95 ${p95TotalMs} ms, ${decodeTokPerSec} tok/s, ${zeroShotPassRatePct}% zero-shot pass rate). ` +
    `Suggest 3 calm, measurable latency optimizations to keep Thai/EN responses reliable.`;

  return {
    pipeline,
    hardware,
    scale,
    promptTokens: safePromptTokens,
    ttftMs,
    p50TotalMs,
    p95TotalMs,
    decodeTokPerSec,
    zeroShotPassRatePct,
    budgetStatus,
    stageBreakdown,
    chatPrompt,
  };
}

export function computeAllHopeScaleBenchmarks(
  pipelineId: HopePipelineId,
  hardwareId: HopeHardwareId,
  promptTokens: number
): ComputedHopeBenchmark[] {
  return HOPE_MODEL_SCALES.map((scale) =>
    computeHopeLatencyBenchmark(pipelineId, hardwareId, scale.id, promptTokens)
  );
}
