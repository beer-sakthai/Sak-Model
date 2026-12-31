export type DreamHorizonId = "year-1" | "year-2" | "year-3";
export type DreamModalTab = "vision" | "quantization";
export type SakthaiScaleId = "0.5b" | "1.5b" | "3b" | "7b";
export type GgufQuantId = "Q2_K" | "IQ3_XS" | "Q4_K_M" | "Q5_K_M" | "Q6_K" | "Q8_0" | "BF16";
export type KvCachePrecision = "F16" | "Q8_0";

export interface DreamVisionMetric {
  id: string;
  label: string;
  target: string;
  unitContext: string;
  rationale: string;
}

export interface DreamHorizonPhase {
  id: DreamHorizonId;
  label: string;
  timeframe: string;
  title: string;
  summary: string;
  targetScale: string;
  targetQuant: GgufQuantId;
  toolAccuracyTarget: string;
  edgeRamCeiling: string;
  deliverables: string[];
}

export interface SakthaiBaseScale {
  id: SakthaiScaleId;
  name: string;
  repoId: string;
  architecture: string;
  paramsBillions: number;
  layers: number;
  kvHeads: number;
  headDim: number;
  bf16ToolAccuracyPct: number;
  statusLabel: string;
}

export interface GgufQuantProfile {
  id: GgufQuantId;
  label: string;
  bitsPerWeight: number;
  accuracyDeltaPct: number;
  imatrixRecommended: boolean;
  tierNote: string;
}

export interface ComputedQuantBlueprint {
  scale: SakthaiBaseScale;
  quant: GgufQuantProfile;
  contextTokens: number;
  kvCachePrecision: KvCachePrecision;
  weightsGb: number;
  kvCacheGb: number;
  runtimeOverheadGb: number;
  totalRamGb: number;
  estimatedTokPerSec: number;
  projectedToolAccuracyPct: number;
  hardwareFit: string;
  quantizeCommand: string;
  imatrixCommand: string;
  chatPrompt: string;
}

export const DREAM_VISION_METRICS: DreamVisionMetric[] = [
  {
    id: "zero-key",
    label: "Cloud Key Dependency",
    target: "0 keys",
    unitContext: "100% local GGUF runtime",
    rationale: "Every inference pass, rubric score, and reflection stays on the builder's hardware.",
  },
  {
    id: "tool-fidelity",
    label: "Thai/EN Tool-Call Target",
    target: ">= 96.0%",
    unitContext: "Valid JSON across 6 Sak lanes",
    rationale: "Preserve structured <tool_call> adherence within 1.5 pts of BF16 after quantization.",
  },
  {
    id: "edge-ram",
    label: "Edge Laptop RAM Ceiling",
    target: "<= 4.0 GB",
    unitContext: "Weights + 8K KV cache + runtime",
    rationale: "Runs alongside browsers and editors on 8 GB and 16 GB consumer machines.",
  },
  {
    id: "latency-budget",
    label: "Interactive First-Token Budget",
    target: "<= 180 ms",
    unitContext: "Local SSE stream on 0.5B–3B",
    rationale: "Keeps bilingual reflections and agent routing responsive without remote round-trips.",
  },
];

export const DREAM_HORIZON_PHASES: DreamHorizonPhase[] = [
  {
    id: "year-1",
    label: "Year 1",
    timeframe: "Months 1–12",
    title: "Foundation · Compact Bilingual GGUF",
    summary:
      "Establish reproducible Q4_K_M and Q5_K_M SakThai 0.5B–3B checkpoints with verified Thai/English tool-calling parity.",
    targetScale: "0.5B & 1.5B SakThai",
    targetQuant: "Q4_K_M",
    toolAccuracyTarget: "94.5% valid JSON",
    edgeRamCeiling: "1.8 GB total RAM",
    deliverables: [
      "Bilingual Thai/EN imatrix calibration corpus covering all 6 House of Sak lanes.",
      "Automated SSE benchmark regression diffs locking accuracy delta under 1.5 pts.",
      "Zero-dependency offline studio serving local llama.cpp GGUF streams.",
    ],
  },
  {
    id: "year-2",
    label: "Year 2",
    timeframe: "Months 13–24",
    title: "Multi-Agent Edge · Router + Specialist",
    summary:
      "Pair an ultra-fast 0.5B stage router with a quantized 3B specialist using Q8_0 KV caching for long-context workflows.",
    targetScale: "0.5B Router + 3B Context",
    targetQuant: "Q5_K_M",
    toolAccuracyTarget: "96.5% valid JSON",
    edgeRamCeiling: "3.6 GB total RAM",
    deliverables: [
      "Speculative draft-model decoding (0.5B draft + 3B verifier) for 1.8x faster local tokens.",
      "Q8_0 KV cache quantization extending laptop sessions cleanly to 16K–32K context.",
      "Per-stage LoRA adapters merged cleanly before post-training imatrix quantization.",
    ],
  },
  {
    id: "year-3",
    label: "Year 3",
    timeframe: "Months 25–36",
    title: "Sovereign Atelier · 7B Workstation Blueprint",
    summary:
      "Deliver a self-contained 7B bilingual workstation checkpoint with near-lossless Q6_K/Q5_K_M reasoning and local safety verification.",
    targetScale: "7B Horizon Speculative",
    targetQuant: "Q5_K_M",
    toolAccuracyTarget: "98.0% valid JSON",
    edgeRamCeiling: "6.4 GB total RAM",
    deliverables: [
      "Hybrid IQ3_XS mobile edge build alongside Q5_K_M workstation flagship weights.",
      "Deterministic local evaluation harnesses certifying zero telemetry and repeatable outputs.",
      "Open quantization manifests and reproducible llama-quantize recipes on Hugging Face.",
    ],
  },
];

export const SAKTHAI_BASE_SCALES: SakthaiBaseScale[] = [
  {
    id: "0.5b",
    name: "SakThai 0.5B v9",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    architecture: "Qwen2.5-0.5B",
    paramsBillions: 0.49,
    layers: 24,
    kvHeads: 2,
    headDim: 64,
    bf16ToolAccuracyPct: 95.8,
    statusLabel: "Published GGUF",
  },
  {
    id: "1.5b",
    name: "SakThai 1.5B",
    repoId: "Nanthasit/sakthai-context-1.5b-merged-GGUF",
    architecture: "Qwen2.5-1.5B",
    paramsBillions: 1.54,
    layers: 28,
    kvHeads: 2,
    headDim: 128,
    bf16ToolAccuracyPct: 97.1,
    statusLabel: "Published GGUF",
  },
  {
    id: "3b",
    name: "SakThai 3B v8.1",
    repoId: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
    architecture: "Qwen2.5-3B",
    paramsBillions: 3.09,
    layers: 36,
    kvHeads: 2,
    headDim: 128,
    bf16ToolAccuracyPct: 98.2,
    statusLabel: "Published GGUF",
  },
  {
    id: "7b",
    name: "SakThai 7B Horizon",
    repoId: "Nanthasit/sakthai-context-7b-horizon-GGUF",
    architecture: "Qwen2.5-7B (Speculative)",
    paramsBillions: 7.62,
    layers: 28,
    kvHeads: 4,
    headDim: 128,
    bf16ToolAccuracyPct: 99.0,
    statusLabel: "Speculative Blueprint",
  },
];

export const GGUF_QUANT_PROFILES: GgufQuantProfile[] = [
  {
    id: "Q2_K",
    label: "Q2_K",
    bitsPerWeight: 2.63,
    accuracyDeltaPct: -6.4,
    imatrixRecommended: true,
    tierNote: "Extreme compression; noticeable Thai JSON schema drift.",
  },
  {
    id: "IQ3_XS",
    label: "IQ3_XS",
    bitsPerWeight: 3.31,
    accuracyDeltaPct: -3.1,
    imatrixRecommended: true,
    tierNote: "Importance-matrix 3-bit build for tight mobile RAM envelopes.",
  },
  {
    id: "Q4_K_M",
    label: "Q4_K_M",
    bitsPerWeight: 4.85,
    accuracyDeltaPct: -1.1,
    imatrixRecommended: true,
    tierNote: "Recommended edge sweet spot balancing speed, RAM, and tool accuracy.",
  },
  {
    id: "Q5_K_M",
    label: "Q5_K_M",
    bitsPerWeight: 5.69,
    accuracyDeltaPct: -0.5,
    imatrixRecommended: true,
    tierNote: "High-precision bilingual reasoning with sub-1% schema degradation.",
  },
  {
    id: "Q6_K",
    label: "Q6_K",
    bitsPerWeight: 6.57,
    accuracyDeltaPct: -0.2,
    imatrixRecommended: false,
    tierNote: "Near-lossless workstation quantization for rubric judging.",
  },
  {
    id: "Q8_0",
    label: "Q8_0",
    bitsPerWeight: 8.5,
    accuracyDeltaPct: -0.05,
    imatrixRecommended: false,
    tierNote: "8-bit calibration reference for comparing k-quant candidates.",
  },
  {
    id: "BF16",
    label: "BF16",
    bitsPerWeight: 16.0,
    accuracyDeltaPct: 0.0,
    imatrixRecommended: false,
    tierNote: "Full-precision merged Safetensors / GGUF baseline before quantization.",
  },
];

export const CONTEXT_WINDOW_OPTIONS = [4096, 8192, 16384, 32768] as const;

export function getBaseScaleById(id: SakthaiScaleId): SakthaiBaseScale {
  return SAKTHAI_BASE_SCALES.find((s) => s.id === id) ?? SAKTHAI_BASE_SCALES[0];
}

export function getQuantProfileById(id: GgufQuantId): GgufQuantProfile {
  return GGUF_QUANT_PROFILES.find((q) => q.id === id) ?? GGUF_QUANT_PROFILES[2];
}

export function getHardwareFitLabel(totalRamGb: number): string {
  if (totalRamGb <= 1.8) return "Mobile / 4 GB Edge";
  if (totalRamGb <= 4.5) return "Laptop / 8 GB RAM";
  if (totalRamGb <= 9.5) return "Workstation / 16 GB RAM";
  return "Studio / 32 GB+ RAM";
}

export function formatStorageGb(gb: number): string {
  if (gb < 1) {
    return `${Math.round(gb * 1024)} MB`;
  }
  return `${gb.toFixed(2)} GB`;
}

export function computeQuantBlueprintSpec(
  scaleId: SakthaiScaleId,
  quantId: GgufQuantId,
  contextTokens: number,
  kvCachePrecision: KvCachePrecision
): ComputedQuantBlueprint {
  const scale = getBaseScaleById(scaleId);
  const quant = getQuantProfileById(quantId);
  const safeCtx = Math.max(1024, Math.min(131072, Math.round(contextTokens)));

  // Weight footprint: params (B) * bitsPerWeight / 8 bytes -> GB (with 4% GGUF tensor metadata/embed overhead)
  const rawWeightsGb = (scale.paramsBillions * quant.bitsPerWeight) / 8;
  const weightsGb = Number((rawWeightsGb * 1.04).toFixed(2));

  // GQA KV cache footprint: 2 (K+V) * layers * kvHeads * headDim * contextTokens * bytesPerElement
  const kvBytesPerElem = kvCachePrecision === "Q8_0" ? 1.05 : 2.0;
  const kvCacheBytes =
    2 * scale.layers * scale.kvHeads * scale.headDim * safeCtx * kvBytesPerElem;
  const kvCacheGb = Number((kvCacheBytes / (1024 ** 3)).toFixed(2));

  // llama.cpp compute graph + scratch buffer overhead
  const runtimeOverheadGb = Number((0.28 + scale.paramsBillions * 0.045).toFixed(2));
  const totalRamGb = Number((weightsGb + kvCacheGb + runtimeOverheadGb).toFixed(2));

  // Memory-bandwidth-bound local decode estimate (assuming ~65 GB/s effective unified edge memory bandwidth)
  const effectiveBandwidthGbPerSec = 65;
  const activeReadGb = Math.max(0.24, weightsGb + kvCacheGb * 0.25);
  const estimatedTokPerSec = Number(
    Math.min(190, Math.max(6, effectiveBandwidthGbPerSec / activeReadGb)).toFixed(1)
  );

  // Larger models absorb aggressive quantization slightly better than 0.5B
  const scaleResilienceFactor =
    scale.id === "0.5b" ? 1.25 : scale.id === "1.5b" ? 1.05 : scale.id === "3b" ? 0.9 : 0.78;
  const adjustedDelta = quant.accuracyDeltaPct * scaleResilienceFactor;
  const projectedToolAccuracyPct = Number(
    Math.max(70, Math.min(99.5, scale.bf16ToolAccuracyPct + adjustedDelta)).toFixed(1)
  );

  const hardwareFit = getHardwareFitLabel(totalRamGb);
  const slug = scale.repoId.split("/").pop()?.replace(/-GGUF$/i, "") ?? `sakthai-${scale.id}`;
  const imatrixCommand = `llama-imatrix -m ${slug}-bf16.gguf -f data/sakthai-bilingual-calib.txt -o ${slug}.imatrix --chunks 96`;
  const quantizeCommand = quant.id === "BF16"
    ? `python convert_hf_to_gguf.py ./merged/${slug} --outtype bf16 --outfile ${slug}-bf16.gguf`
    : quant.imatrixRecommended
      ? `llama-quantize --imatrix ${slug}.imatrix ${slug}-bf16.gguf ${slug}-${quant.id}.gguf ${quant.id}`
      : `llama-quantize ${slug}-bf16.gguf ${slug}-${quant.id}.gguf ${quant.id}`;

  const chatPrompt =
    `Draft a Sak Cycle Dream-stage engineering blueprint for ${scale.name} (${scale.architecture}) quantized to ${quant.id} ` +
    `with ${safeCtx.toLocaleString()} context and ${kvCachePrecision} KV cache ` +
    `(projected ${formatStorageGb(weightsGb)} weights, ${totalRamGb.toFixed(2)} GB total RAM, ${estimatedTokPerSec} tok/s, ` +
    `${projectedToolAccuracyPct}% Thai/EN <tool_call> accuracy). Include imatrix calibration priorities and edge verification milestones.`;

  return {
    scale,
    quant,
    contextTokens: safeCtx,
    kvCachePrecision,
    weightsGb,
    kvCacheGb,
    runtimeOverheadGb,
    totalRamGb,
    estimatedTokPerSec,
    projectedToolAccuracyPct,
    hardwareFit,
    quantizeCommand,
    imatrixCommand,
    chatPrompt,
  };
}

export function computeAllQuantRows(
  scaleId: SakthaiScaleId,
  contextTokens: number,
  kvCachePrecision: KvCachePrecision
): ComputedQuantBlueprint[] {
  return GGUF_QUANT_PROFILES.map((profile) =>
    computeQuantBlueprintSpec(scaleId, profile.id, contextTokens, kvCachePrecision)
  );
}
