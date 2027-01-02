export interface SakthaiModelSpec {
  id: string;
  name: string;
  repoId: string;
  fileName: string;
  quantization: string;
  parameters: string;
  sizeBytes: number;
  recommendedContext: number;
  ramRequiredGb: number;
  specialty: string;
  description: string;
  recommended: boolean;
  downloadUrl: string;
  repoUrl: string;
  sha256?: string;
}

/**
 * Official SakThai GGUF models published under https://huggingface.co/Nanthasit.
 * Only models in this verified allowlist may be downloaded or executed by this application.
 */
export const SAKTHAI_MODEL_CATALOG: SakthaiModelSpec[] = [
  {
    id: "sakthai-0.5b-v9-q4",
    name: "SakThai Context 0.5B v9 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    fileName: "sakthai-0.5b-v9-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    parameters: "0.5B",
    sizeBytes: 397_800_000,
    recommendedContext: 2048,
    ramRequiredGb: 0.9,
    specialty: "Fast Edge · Thai/EN Tool Calling",
    description:
      "Fastest downloadable SakThai release. Ideal for instant local chat, House of Sak agent routing, and structured JSON tool-calling on CPU.",
    recommended: true,
    downloadUrl:
      "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF/resolve/main/sakthai-0.5b-v9-Q4_K_M.gguf",
    repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
  },
  {
    id: "sakthai-0.5b-v9-q8",
    name: "SakThai Context 0.5B v9 (Q8_0)",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    fileName: "sakthai-0.5b-v9-Q8_0.gguf",
    quantization: "Q8_0",
    parameters: "0.5B",
    sizeBytes: 531_000_000,
    recommendedContext: 2048,
    ramRequiredGb: 1.1,
    specialty: "High-Precision 0.5B · Low Quant Loss",
    description:
      "8-bit quantized SakThai 0.5B v9 preserving higher bilingual precision while remaining fast on standard CPUs.",
    recommended: false,
    downloadUrl:
      "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF/resolve/main/sakthai-0.5b-v9-Q8_0.gguf",
    repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
  },
  {
    id: "sakthai-1.5b-q4",
    name: "SakThai Context 1.5B (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-1.5b-merged-GGUF",
    fileName: "sakthai-1.5b-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    parameters: "1.5B",
    sizeBytes: 986_000_000,
    recommendedContext: 2048,
    ramRequiredGb: 1.8,
    specialty: "Balanced Reasoning & Function Calling",
    description:
      "Mid-weight SakThai Context model offering deeper Thai/English reasoning, document summarization, and multi-argument tool calls.",
    recommended: false,
    downloadUrl:
      "https://huggingface.co/Nanthasit/sakthai-context-1.5b-merged-GGUF/resolve/main/sakthai-1.5b-Q4_K_M.gguf",
    repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-1.5b-merged-GGUF",
  },
  {
    id: "sakthai-coder-1.5b-q4",
    name: "SakThai Coder 1.5B (Q4_K_M)",
    repoId: "Nanthasit/sakthai-coder-1.5b",
    fileName: "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
    quantization: "Q4_K_M",
    parameters: "1.5B",
    sizeBytes: 1_118_000_000,
    recommendedContext: 2048,
    ramRequiredGb: 1.9,
    specialty: "Code Generation & Technical Diagnostics",
    description:
      "Code-focused 1.5B GGUF build from the Nanthasit SakThai ecosystem tailored for structured code synthesis and debugging.",
    recommended: false,
    downloadUrl:
      "https://huggingface.co/Nanthasit/sakthai-coder-1.5b/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
    repoUrl: "https://huggingface.co/Nanthasit/sakthai-coder-1.5b",
  },
  {
    id: "sakthai-3b-v8.1-q4",
    name: "SakThai Context 3B v8.1 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
    fileName: "sakthai-3b-v8.1-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    parameters: "3.0B",
    sizeBytes: 1_930_000_000,
    recommendedContext: 1536,
    ramRequiredGb: 2.8,
    specialty: "Flagship 3B · House of Sak Orchestration",
    description:
      "Flagship 3B SakThai Context release tuned for high-accuracy bilingual tool orchestration and complex prompt routing.",
    recommended: false,
    downloadUrl:
      "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v8.1-GGUF/resolve/main/sakthai-3b-v8.1-Q4_K_M.gguf",
    repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
  },
  {
    id: "sakthai-3b-v6-q4",
    name: "SakThai Context 3B v6 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-3b-merged-v6-GGUF",
    fileName: "sakthai-3b-v6-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    parameters: "3.0B",
    sizeBytes: 1_930_000_000,
    recommendedContext: 1536,
    ramRequiredGb: 2.8,
    specialty: "3B Comparative Regression Reference",
    description:
      "Earlier 3B SakThai Context checkpoint for direct version-over-version regression testing against v8.1.",
    recommended: false,
    downloadUrl:
      "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v6-GGUF/resolve/main/sakthai-3b-v6-Q4_K_M.gguf",
    repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-3b-merged-v6-GGUF",
  },
];

const CATALOG_MAP = new Map<string, SakthaiModelSpec>(
  SAKTHAI_MODEL_CATALOG.map((spec) => [spec.id, spec])
);

export function getSakthaiModelById(id: string): SakthaiModelSpec | null {
  return CATALOG_MAP.get(id.trim()) ?? null;
}

export function assertOfficialSakthaiModel(id: string): SakthaiModelSpec {
  const spec = getSakthaiModelById(id);
  if (!spec) {
    throw new Error(
      `Only official SakThai models from huggingface.co/Nanthasit can run in this application. Unknown model ID "${id}".`
    );
  }
  if (!spec.repoId.startsWith("Nanthasit/sakthai-")) {
    throw new Error(`Model "${spec.repoId}" is outside the verified Nanthasit/sakthai-* namespace.`);
  }
  if (!spec.fileName.toLowerCase().endsWith(".gguf") || spec.fileName.includes("..")) {
    throw new Error(`Invalid GGUF artifact filename for "${spec.id}".`);
  }
  return spec;
}
