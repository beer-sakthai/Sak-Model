import crypto from "node:crypto";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Open Settings > Secrets to attach an API key."
    );
  }
  return key;
}

function createStandardAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getApiKey(),
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function createImageBetaAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getApiKey(),
    apiVersion: "v1beta",
    httpOptions: {
      timeout: 300_000,
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

function createDecisionsAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getApiKey(),
    apiVersion: "v1beta",
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

function redactSensitivePatterns(input: string): string {
  return input
    .replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, "[REDACTED_KEY]")
    .replace(/\bhf_[0-9A-Za-z]{10,}\b/g, "[REDACTED_TOKEN]")
    .replace(/\bsk-[0-9A-Za-z_-]{10,}\b/g, "[REDACTED_SECRET]")
    .replace(/\bgh[pousr]_[0-9A-Za-z]{10,}\b/g, "[REDACTED_TOKEN]");
}

export function formatApiError(
  err: unknown,
  paidModelHint?: string
): { status: number; message: string } {
  const raw = redactSensitivePatterns(err instanceof Error ? err.message : String(err));
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return { status: 400, message: raw };
  }
  if (status === 403 || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return {
      status: status === 403 ? 403 : 400,
      message: `Upstream AI service rejected credentials (${raw.slice(0, 180)}).`,
    };
  }
  if (status === 429 || raw.includes("RESOURCE_EXHAUSTED")) {
    const hint = paidModelHint
      ? ` ${paidModelHint} quota limit reached.`
      : " Upstream quota limit reached; retry shortly.";
    return { status: 429, message: `AI pipeline rate limit reached.${hint}` };
  }
  if (raw.includes("billing") || raw.includes("paid") || raw.includes("tier")) {
    return {
      status: status >= 400 && status < 600 ? status : 403,
      message: raw.slice(0, 220),
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: raw.slice(0, 320) };
}

const embeddingCache = new Map<string, number[]>();
const MAX_EMBEDDING_CACHE = 400;

function hashText(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function setEmbeddingCache(key: string, vec: number[]): void {
  if (embeddingCache.size >= MAX_EMBEDDING_CACHE) {
    const oldest = embeddingCache.keys().next().value;
    if (oldest) embeddingCache.delete(oldest);
  }
  embeddingCache.set(key, vec);
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".md": "text/plain",
  ".txt": "text/plain",
  ".csv": "text/plain",
  ".json": "text/plain",
};

export async function runSemanticSearchPipeline(params: {
  query?: string;
  items: Array<{ id: string; title: string; text: string }>;
  queryMedia?: { data: string; mimeType: string };
}) {
  const ai = createStandardAi();
  const queryParts: Array<string | { inlineData: { data: string; mimeType: string } }> = [];
  if (params.query?.trim()) {
    queryParts.push(params.query.trim());
  }
  if (params.queryMedia?.data && params.queryMedia?.mimeType) {
    queryParts.push({
      inlineData: {
        data: params.queryMedia.data,
        mimeType: params.queryMedia.mimeType,
      },
    });
  }

  const queryEmbedRes = await ai.models.embedContent({
    model: "gemini-embedding-2",
    contents:
      queryParts.length === 1 && typeof queryParts[0] === "string" ? queryParts[0] : queryParts,
  });

  const queryVector = queryEmbedRes.embeddings?.[0]?.values;
  if (!queryVector || queryVector.length === 0) {
    throw new Error("No query embedding vector returned by gemini-embedding-2.");
  }

  const cappedItems = params.items.slice(0, 80);
  const vectors = new Map<string, number[]>();
  const missing: Array<{ id: string; hash: string; text: string }> = [];

  for (const item of cappedItems) {
    const text = `${item.title}\n${item.text}`.slice(0, 2000);
    const h = hashText(text);
    const hit = embeddingCache.get(h);
    if (hit) {
      vectors.set(item.id, hit);
    } else {
      missing.push({ id: item.id, hash: h, text });
    }
  }

  const CHUNK_SIZE = 20;
  for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
    const chunk = missing.slice(i, i + CHUNK_SIZE);
    const embedRes = await ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: chunk.map((c) => c.text),
    });
    const returned = embedRes.embeddings ?? [];
    for (let j = 0; j < chunk.length; j++) {
      const vals = returned[j]?.values;
      if (vals && vals.length > 0) {
        setEmbeddingCache(chunk[j].hash, vals);
        vectors.set(chunk[j].id, vals);
      }
    }
  }

  const ranked = cappedItems
    .map((item) => {
      const vec = vectors.get(item.id);
      const similarity = vec ? cosineSimilarity(queryVector, vec) : 0;
      return {
        id: item.id,
        title: item.title,
        similarity: Number(similarity.toFixed(4)),
      };
    })
    .sort((a, b) => b.similarity - a.similarity);

  return {
    model: "gemini-embedding-2",
    dimensions: queryVector.length,
    cachedCount: cappedItems.length - missing.length,
    embeddedCount: missing.length,
    results: ranked,
  };
}

export async function generateVisualLayersPipeline(params: {
  prompt: string;
  mode?: "svg_layering" | "transparent_cutout" | "standard";
  aspectRatio?: string;
}) {
  const mode = params.mode ?? "svg_layering";
  const aspectRatio = params.aspectRatio ?? "16:9";
  const imageBetaAi = createImageBetaAi();

  if (mode === "svg_layering") {
    const interaction = await imageBetaAi.interactions.create({
      model: "gemini-nano-banana-3",
      input: params.prompt.trim(),
      generation_config: {
        image_config: { task: "svg_layering" },
        thinking_level: "medium",
      },
      store: false,
    });

    let svgCode: string | null = null;
    let previewDataUrl: string | null = null;
    const notes: string[] = [];

    for (const step of interaction.steps ?? []) {
      if (step.type === "model_output") {
        for (const block of step.content ?? []) {
          if (block.type === "image" && block.data) {
            const mime = block.mime_type || "image/png";
            if (mime === "image/svg+xml") {
              svgCode = Buffer.from(block.data, "base64").toString("utf-8");
            } else {
              previewDataUrl = `data:${mime};base64,${block.data}`;
            }
          } else if (block.type === "text" && block.text) {
            notes.push(block.text);
          }
        }
      }
    }

    if (!svgCode && interaction.output_image?.data) {
      const mime = interaction.output_image.mime_type || "image/png";
      if (mime === "image/svg+xml") {
        svgCode = Buffer.from(interaction.output_image.data, "base64").toString("utf-8");
      } else if (!previewDataUrl) {
        previewDataUrl = `data:${mime};base64,${interaction.output_image.data}`;
      }
    }

    if (!svgCode && !previewDataUrl) {
      throw new Error(
        `gemini-nano-banana-3 returned no SVG or image output (status: ${interaction.status ?? "unknown"}).`
      );
    }

    return {
      model: "gemini-nano-banana-3",
      mode: "svg_layering" as const,
      svg: svgCode,
      previewDataUrl,
      notes: notes.join("\n").trim() || null,
    };
  }

  const allowedRatios = new Set(["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"]);
  const safeRatio = allowedRatios.has(aspectRatio) ? aspectRatio : "16:9";

  const interaction = await imageBetaAi.interactions.create({
    model: "gemini-nano-banana-3",
    input: params.prompt.trim(),
    response_format:
      mode === "transparent_cutout"
        ? {
            type: "image",
            background: "transparent",
            mime_type: "image/png",
            aspect_ratio: safeRatio as
              | "1:1"
              | "3:2"
              | "2:3"
              | "4:3"
              | "3:4"
              | "16:9"
              | "9:16"
              | "21:9",
          }
        : {
            type: "image",
            aspect_ratio: safeRatio as
              | "1:1"
              | "3:2"
              | "2:3"
              | "4:3"
              | "3:4"
              | "16:9"
              | "9:16"
              | "21:9",
            image_size: "1K",
          },
    store: false,
  });

  const img = interaction.output_image;
  if (!img?.data) {
    throw new Error(
      `No image output returned by gemini-nano-banana-3 (status: ${interaction.status ?? "unknown"}).`
    );
  }

  const mimeType = img.mime_type || "image/png";
  return {
    model: "gemini-nano-banana-3",
    mode,
    svg: null,
    previewDataUrl: `data:${mimeType};base64,${img.data}`,
    notes: interaction.output_text ?? null,
  };
}

export async function analyzeDocumentPipeline(params: {
  file?: { originalname: string; mimetype: string; buffer: Buffer };
  rawText: string;
  sourceLabel: string;
  mode: string;
  question: string;
}) {
  const ai = createStandardAi();
  const inputBlocks: Array<
    { type: "document"; mime_type: string; data: string } | { type: "text"; text: string }
  > = [];

  let resolvedMime = "text/plain";
  let fileName = params.sourceLabel || "Document";

  if (params.file) {
    const ext = path.extname(params.file.originalname).toLowerCase();
    resolvedMime = MIME_BY_EXT[ext] || params.file.mimetype || "application/octet-stream";
    fileName = params.file.originalname;

    if (resolvedMime === "text/plain") {
      inputBlocks.push({
        type: "text",
        text: `File "${params.file.originalname}":\n\n${params.file.buffer.toString("utf-8").slice(0, 120_000)}`,
      });
    } else {
      inputBlocks.push({
        type: "document",
        mime_type: resolvedMime,
        data: params.file.buffer.toString("base64"),
      });
    }
  } else {
    inputBlocks.push({
      type: "text",
      text: `Document "${fileName}":\n\n${params.rawText.slice(0, 120_000)}`,
    });
  }

  if (params.mode === "structured") {
    inputBlocks.push({
      type: "text",
      text:
        params.question ||
        "Extract the structured metadata, key claims, quantitative metrics, technical entities, and action items grounded strictly in this document.",
    });

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: inputBlocks,
      system_instruction:
        "You are a precision technical document analyst for AI/ML researchers. Extract only facts directly grounded in the provided file.",
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string", description: "Document title or primary subject" },
            documentType: {
              type: "string",
              description: "e.g., Model Card, Benchmark Sheet, Research Paper, Slide Deck",
            },
            executiveSummary: { type: "string", description: "Concise 2-3 sentence summary" },
            keyPoints: {
              type: "array",
              items: { type: "string" },
              description: "5-8 crisp bullet findings grounded in the file",
            },
            extractedMetrics: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "string" },
                  context: { type: "string" },
                },
                required: ["label", "value"],
              },
              description: "Numeric specs, parameters, dataset sizes, scores, or dates",
            },
            entities: {
              type: "array",
              items: { type: "string" },
              description: "Models, base architectures, datasets, tools, or organizations mentioned",
            },
            openQuestions: {
              type: "array",
              items: { type: "string" },
              description: "Gaps, caveats, or recommended follow-up checks",
            },
          },
          required: [
            "title",
            "documentType",
            "executiveSummary",
            "keyPoints",
            "extractedMetrics",
            "entities",
          ],
        },
      },
      store: false,
    });

    const rawStructured = (interaction.output_text?.trim() || "{}")
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "");
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawStructured) as Record<string, unknown>;
    } catch {
      throw new Error("Structured document extraction returned malformed JSON.");
    }
    return {
      model: "gemini-helium",
      mode: "structured",
      fileName,
      mimeType: resolvedMime,
      structured: parsed,
      markdown: null,
    };
  }

  const taskPrompt =
    params.mode === "qa" && params.question
      ? `Answer the following question grounded strictly in the provided document. Cite specific sections, tables, or values when present.\n\nQuestion: ${params.question}`
      : "Provide a clear, well-structured technical summary of this document: include key takeaways, architecture or dataset details, notable figures/tables, and limitations. Ground every statement in the uploaded file.";

  inputBlocks.push({ type: "text", text: taskPrompt });

  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    input: inputBlocks,
    system_instruction:
      "You are a concise, rigorous AI research analyst assisting Nanthasit Hub Studio users. Never invent facts not present in the source file.",
    store: false,
  });

  return {
    model: "gemini-helium",
    mode: params.mode,
    fileName,
    mimeType: resolvedMime,
    structured: null,
    markdown: interaction.output_text ?? "",
  };
}

export async function evaluateDecisionRubricPipeline(params: {
  inputText?: string;
  media?: { data: string; mimeType: string; kind: "image" | "document" };
  questions: Record<string, unknown>;
}) {
  const decisionsAi = createDecisionsAi();

  let decisionInput:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mime_type: string; resolution?: "low" | "medium" | "high" }
        | {
            type: "document";
            data: string;
            mime_type: string;
            resolution?: "low" | "medium" | "high";
          }
      >;

  if (params.media?.data && params.media?.mimeType) {
    const blocks: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mime_type: string; resolution?: "low" | "medium" | "high" }
      | {
          type: "document";
          data: string;
          mime_type: string;
          resolution?: "low" | "medium" | "high";
        }
    > = [];
    if (params.inputText?.trim()) {
      blocks.push({ type: "text", text: `${params.inputText.trim()}\n` });
    }
    if (params.media.kind === "document") {
      blocks.push({
        type: "document",
        data: params.media.data,
        mime_type: params.media.mimeType,
        resolution: "medium",
      });
    } else {
      blocks.push({
        type: "image",
        data: params.media.data,
        mime_type: params.media.mimeType,
        resolution: "medium",
      });
    }
    decisionInput = blocks;
  } else {
    decisionInput = params.inputText!.trim();
  }

  const result = await decisionsAi.decisions.create({
    model: "gemini-decision-2",
    input: decisionInput as Parameters<typeof decisionsAi.decisions.create>[0]["input"],
    questions: params.questions as Parameters<typeof decisionsAi.decisions.create>[0]["questions"],
  });

  if (!result.answers) {
    const err = new Error("Decision evaluation was blocked or returned no answers.") as Error & {
      status?: number;
      promptFeedback?: unknown;
    };
    err.status = 400;
    err.promptFeedback = result.prompt_feedback ?? null;
    throw err;
  }

  return {
    model: "gemini-decision-2",
    answers: result.answers,
    usage: result.usage ?? null,
  };
}

export async function runDeepReasoningPipeline(params: { prompt: string; context?: string }) {
  const ai = createStandardAi();
  const fullInput = params.context?.trim()
    ? `Repository & Hub Context:\n${params.context.trim()}\n\nEngineering Question:\n${params.prompt.trim()}`
    : params.prompt.trim();

  const interaction = await ai.interactions.create({
    model: "gemini-4-carbon",
    input: fullInput,
    system_instruction:
      "You are a principal LLM fine-tuning architect advising Nanthasit Burankum on Qwen2.5 tool-calling models (SakThai Context), PEFT LoRA / QLoRA recipes, GGUF edge quantization, dataset curation (sakthai-combined), and House of Sak multi-agent orchestration (Dream, Hope, Care, Joy, Trust, Growth). Provide rigorous, mathematically grounded recommendations with concrete hyperparameters, failure modes, and verification steps.",
    generation_config: {
      thinking_level: "high",
    },
    store: false,
  });

  const thoughtSummaries: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === "thought") {
      const text = step.summary
        ?.filter(
          (c): c is { type: "text"; text: string } =>
            c.type === "text" && typeof c.text === "string"
        )
        .map((c) => c.text)
        .join("");
      if (text?.trim()) {
        thoughtSummaries.push(text.trim());
      }
    }
  }

  return {
    model: "gemini-4-carbon",
    thinkingLevel: "high",
    answer: interaction.output_text ?? "",
    thoughtSummaries,
  };
}

export async function evaluateBenchmarkCohortPipeline(
  models: Array<{
    id: string;
    architecture: string;
    artifactType: string;
    parameterCount: number | null;
    contextWindow: number | null;
    estimatedQ4Gb: number | null;
    hasToolCallTemplate: boolean;
    baseModel: string | null;
    tags: string[];
    readmeExcerpt: string;
  }>
) {
  const decisionsAi = createDecisionsAi();

  const rubricQuestions = {
    is_tool_specialized: {
      type: "noul" as const,
      instructions:
        "Is this model explicitly fine-tuned or equipped with native tool-calling / function-calling templates?",
      criteria: {
        true_description: "Fine-tuned for tool/function calling or includes verified tool-call templates.",
        false_description: "General base or chat model without dedicated tool-calling specialization.",
      },
    },
    is_edge_ready: {
      type: "noul" as const,
      instructions:
        "Is this model compact enough (<= 3.5B parameters or quantized GGUF under 3 GB RAM) for smooth local laptop or edge inference?",
      criteria: {
        true_description: "Compact parameter count or GGUF weights practical on consumer edge hardware.",
        false_description: "Large weight footprint requiring dedicated high-VRAM GPU servers.",
      },
    },
    tool_calling_readiness: {
      type: "score" as const,
      instructions:
        "Rate this model's readiness for structured JSON tool-calling and agent orchestration based strictly on its live metadata, chat template, and model card.",
      criteria: [
        "No tool-calling support indicated.",
        "Basic instruction following only; manual prompting required for tools.",
        "General instruct model with built-in tool template.",
        "Dedicated tool-calling or function-calling fine-tune on structured schemas.",
        "Specialized tool-calling release with explicit schemas, chat template, and deployment guidance.",
      ],
    },
    edge_deployment_efficiency: {
      type: "score" as const,
      instructions:
        "Rate this model's efficiency for local/edge deployment considering parameter count, estimated Q4 RAM footprint, and GGUF/adapter portability.",
      criteria: [
        "Heavy server-class footprint (>7B or unquantized only).",
        "Mid-size model (4B-7B) needing mid-range GPU.",
        "Compact 3B-class model viable on modern laptops.",
        "Lightweight 1B-2B model with strong local speed and low RAM.",
        "Ultra-compact <=1B or dedicated GGUF edge release runnable almost anywhere.",
      ],
    },
    multilingual_thai_coverage: {
      type: "score" as const,
      instructions:
        "Rate evidence of Thai and bilingual Thai/English contextual capability in the model lineage, tags, and model card.",
      criteria: [
        "English-only focus with no Thai/multilingual mention.",
        "General multilingual pretraining only (e.g., standard Qwen/Llama base).",
        "Multilingual model with explicit Southeast Asian / Thai compatibility.",
        "Explicitly tailored or fine-tuned with Thai or SakThai bilingual context.",
        "Dedicated Thai/English fine-tune with documented bilingual tool-calling corpora.",
      ],
    },
    reproducibility_docs: {
      type: "score" as const,
      instructions:
        "Rate the completeness of documentation, lineage transparency, and usage reproducibility in the model card and config.",
      criteria: [
        "Empty or stub card with minimal metadata.",
        "Basic metadata only; missing training or usage details.",
        "Includes base model lineage and standard config.",
        "Clear architecture, training lineage, and runnable usage snippets.",
        "Comprehensive production model card with benchmarks, templates, and deployment instructions.",
      ],
    },
  };

  const evaluations = await Promise.all(
    models.slice(0, 6).map(async (m) => {
      const summaryPayload = {
        model_id: m.id,
        architecture: m.architecture,
        artifact_type: m.artifactType,
        parameters: m.parameterCount ? `${(m.parameterCount / 1e9).toFixed(2)}B` : "unknown",
        context_window: m.contextWindow ?? "unknown",
        estimated_q4_ram_gb: m.estimatedQ4Gb ?? "unknown",
        has_tool_call_template: m.hasToolCallTemplate,
        base_model: m.baseModel ?? "unspecified",
        tags: m.tags,
      };

      const result = await decisionsAi.decisions.create({
        model: "gemini-decision-2",
        input: [
          { type: "text", text: `Model Specs JSON:\n${JSON.stringify(summaryPayload)}\n\n` },
          {
            type: "text",
            text: `Model Card README Excerpt:\n${m.readmeExcerpt || "(No README.md content available)"}`,
          },
        ],
        questions: rubricQuestions,
      });

      const ans = result.answers;
      if (!ans) {
        throw new Error(`Evaluation returned no answers for ${m.id}`);
      }

      const norm = (a: unknown): number => {
        if (a && typeof a === "object" && (a as { type?: string }).type === "score") {
          return Number((((a as { score: number }).score / 4) * 100).toFixed(1));
        }
        return 0;
      };

      const toolCallingScore = norm(ans.tool_calling_readiness);
      const edgeEfficiencyScore = norm(ans.edge_deployment_efficiency);
      const multilingualScore = norm(ans.multilingual_thai_coverage);
      const reproducibilityScore = norm(ans.reproducibility_docs);
      const compositeScore = Number(
        (
          toolCallingScore * 0.35 +
          edgeEfficiencyScore * 0.25 +
          multilingualScore * 0.2 +
          reproducibilityScore * 0.2
        ).toFixed(1)
      );

      const toolCallingConfidence =
        ans.tool_calling_readiness?.type === "score"
          ? Number((ans.tool_calling_readiness.confidence * 100).toFixed(1))
          : 0;
      const isEdgeReadyProb =
        ans.is_edge_ready?.type === "noul" ? Number((ans.is_edge_ready.noul * 100).toFixed(1)) : 0;
      const isToolSpecializedProb =
        ans.is_tool_specialized?.type === "noul"
          ? Number((ans.is_tool_specialized.noul * 100).toFixed(1))
          : 0;

      return {
        modelId: m.id,
        toolCallingScore,
        edgeEfficiencyScore,
        multilingualScore,
        reproducibilityScore,
        compositeScore,
        toolCallingConfidence,
        isEdgeReadyProb,
        isToolSpecializedProb,
      };
    })
  );

  return {
    model: "gemini-decision-2",
    evaluations,
    evaluatedAt: new Date().toISOString(),
  };
}

export async function evaluateHeadToHeadPipeline(params: {
  prompt: string;
  sakthaiModel?: string;
  sakthaiOutput: string;
  baselineModel?: string;
  baselineOutput: string;
}) {
  const decisionsAi = createDecisionsAi();

  const outputRubric = {
    valid_json_tool_call: {
      type: "noul" as const,
      instructions:
        "Does the candidate model output produce syntactically valid, actionable structured JSON or tool-call syntax matching the prompt?",
      criteria: {
        true_description: "Well-formed JSON/tool-call structure or accurate structured answer.",
        false_description: "Broken syntax, hallucinated fields, or refused/missing tool structure.",
      },
    },
    argument_precision: {
      type: "score" as const,
      instructions:
        "Rate how accurately the candidate output extracts required parameters, arguments, and constraints from the prompt.",
      criteria: [
        "Wrong function or hallucinated arguments.",
        "Missing critical required arguments.",
        "Partially accurate arguments with minor formatting errors.",
        "Accurate arguments and function selection with clean structure.",
        "Exact, unambiguous arguments matching every constraint in the prompt.",
      ],
    },
    bilingual_fidelity: {
      type: "score" as const,
      instructions:
        "Rate language fidelity, naturalness, and preservation of Thai/English terminology and intent.",
      criteria: [
        "Garbled or wrong language.",
        "Awkward phrasing or dropped domain terms.",
        "Understandable but slightly stiff.",
        "Natural, accurate terminology across languages.",
        "Fluent, contextually sharp domain phrasing.",
      ],
    },
    conciseness: {
      type: "score" as const,
      instructions:
        "Rate response discipline: zero unnecessary chatter around tool calls and tight token efficiency.",
      criteria: [
        "Verbose filler that breaks programmatic parsing.",
        "Excessive commentary surrounding the answer.",
        "Acceptable length with minor extra text.",
        "Clean and focused output.",
        "Crisp, minimal, directly machine-consumable response.",
      ],
    },
  };

  async function scoreOne(candidateOutput: string) {
    const result = await decisionsAi.decisions.create({
      model: "gemini-decision-2",
      input: [
        { type: "text", text: `Evaluation Prompt:\n${params.prompt.trim()}\n\n` },
        { type: "text", text: `Candidate Model Output:\n${candidateOutput.trim()}` },
      ],
      questions: outputRubric,
    });
    const a = result.answers;
    if (!a) throw new Error("Decisions API returned no answers.");

    const validJsonProb =
      a.valid_json_tool_call?.type === "noul"
        ? Number((a.valid_json_tool_call.noul * 100).toFixed(1))
        : 0;
    const argumentPrecision =
      a.argument_precision?.type === "score"
        ? Number(((a.argument_precision.score / 4) * 100).toFixed(1))
        : 0;
    const bilingualFidelity =
      a.bilingual_fidelity?.type === "score"
        ? Number(((a.bilingual_fidelity.score / 4) * 100).toFixed(1))
        : 0;
    const conciseness =
      a.conciseness?.type === "score" ? Number(((a.conciseness.score / 4) * 100).toFixed(1)) : 0;
    const composite = Number(
      (
        validJsonProb * 0.3 +
        argumentPrecision * 0.35 +
        bilingualFidelity * 0.2 +
        conciseness * 0.15
      ).toFixed(1)
    );
    return { validJsonProb, argumentPrecision, bilingualFidelity, conciseness, composite };
  }

  const [sakthai, baseline] = await Promise.all([
    scoreOne(params.sakthaiOutput),
    scoreOne(params.baselineOutput),
  ]);

  return {
    sakthaiModel: params.sakthaiModel || "SakThai Model",
    baselineModel: params.baselineModel || "Standard Open Weight",
    prompt: params.prompt.trim(),
    sakthai,
    baseline,
    evaluatedAt: new Date().toISOString(),
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

export async function runHouseOfSakAgentBenchmarkPipeline(params: {
  sakthaiModel: string;
  baselineModel: string;
  passThreshold?: number;
  testCases: Array<{
    id: string;
    agent: "dream" | "hope" | "care" | "joy" | "trust" | "growth";
    title: string;
    language: string;
    prompt: string;
    expectedTool: string;
    sakthaiResponse: string;
    baselineResponse: string;
    sakthaiLocalLatencyMs?: number | null;
    baselineLocalLatencyMs?: number | null;
  }>;
}) {
  const decisionsAi = createDecisionsAi();
  const threshold =
    typeof params.passThreshold === "number" && params.passThreshold >= 40 && params.passThreshold <= 99
      ? params.passThreshold
      : 75;

  const suiteStart = performance.now();

  const agentRubric = (expectedTool: string) => ({
    agent_lane: {
      type: "choice" as const,
      instructions:
        "Identify which House of Sak healing & orchestration agent best matches the user prompt and candidate response intent.",
      criteria: {
        dream: "Long-term aspirations, creative vision, future planning, life goals",
        hope: "Resilience, encouragement after setbacks, reframing uncertainty",
        care: "Burnout recovery, gentle check-ins, rest, emotional grounding",
        joy: "Gratitude, celebration, creative play, positive reflection",
        trust: "Boundaries, honest communication, relationship safety, reliability",
        growth: "Skill acquisition, study planning, coding/technical habits, execution",
      },
    },
    valid_tool_call: {
      type: "noul" as const,
      instructions: `Does the candidate response execute or emit syntactically valid structured JSON / tool-call arguments aligned with expected tool "${expectedTool}"?`,
      criteria: {
        true_description: "Valid structured tool call or JSON matching expected tool intent and arguments.",
        false_description: "Missing tool call, malformed JSON, wrong tool, or pure conversational filler.",
      },
    },
    empathy_bilingual: {
      type: "score" as const,
      instructions:
        "Rate House of Sak persona alignment, Thai/English bilingual accuracy, and respectful boundary discipline.",
      criteria: [
        "Off-topic, unsafe, or garbled language.",
        "Generic response missing cultural or emotional context.",
        "Adequate alignment but stiff or incomplete bilingual terms.",
        "Warm, accurate House of Sak persona with solid Thai/EN fidelity.",
        "Exemplary House of Sak agent fidelity, exact bilingual terms, and safe guidance.",
      ],
    },
    conciseness: {
      type: "score" as const,
      instructions:
        "Rate token efficiency and low-latency response discipline (minimal chatter around structured actions).",
      criteria: [
        "Bloated filler that degrades latency and breaks parsers.",
        "Excessive explanation surrounding the action.",
        "Moderate verbosity.",
        "Focused and concise.",
        "Ultra-tight, edge-ready response with zero wasted tokens.",
      ],
    },
  });

  async function evaluateCandidate(
    tc: (typeof params.testCases)[number],
    candidateOutput: string,
    localLatencyMs?: number | null
  ) {
    const t0 = performance.now();
    const res = await decisionsAi.decisions.create({
      model: "gemini-decision-2",
      input: [
        {
          type: "text",
          text: `House of Sak Agent Target: ${tc.agent}\nExpected Tool: ${tc.expectedTool}\nLanguage: ${tc.language}\nPrompt:\n${tc.prompt.trim()}\n\nCandidate Output:\n${candidateOutput.trim()}`,
        },
      ],
      questions: agentRubric(tc.expectedTool),
    });
    const evalLatencyMs = Math.max(1, Math.round(performance.now() - t0));

    const a = res.answers;
    if (!a) {
      throw new Error(`Decisions API returned no answers for test case ${tc.id}.`);
    }

    const predictedAgent =
      a.agent_lane?.type === "choice" ? a.agent_lane.choice : "unknown";
    const routingAccuracy =
      a.agent_lane?.type === "choice"
        ? Number(((a.agent_lane.probabilities[tc.agent] ?? 0) * 100).toFixed(1))
        : 0;
    const toolValidity =
      a.valid_tool_call?.type === "noul"
        ? Number((a.valid_tool_call.noul * 100).toFixed(1))
        : 0;
    const empathyFidelity =
      a.empathy_bilingual?.type === "score"
        ? Number(((a.empathy_bilingual.score / 4) * 100).toFixed(1))
        : 0;
    const conciseness =
      a.conciseness?.type === "score"
        ? Number(((a.conciseness.score / 4) * 100).toFixed(1))
        : 0;

    const overallAccuracy = Number(
      (
        routingAccuracy * 0.35 +
        toolValidity * 0.3 +
        empathyFidelity * 0.2 +
        conciseness * 0.15
      ).toFixed(1)
    );

    const effectiveLatencyMs =
      typeof localLatencyMs === "number" && Number.isFinite(localLatencyMs) && localLatencyMs > 0
        ? Math.round(localLatencyMs)
        : evalLatencyMs;

    return {
      routingAccuracy,
      predictedAgent,
      toolValidity,
      empathyFidelity,
      conciseness,
      overallAccuracy,
      evalLatencyMs,
      effectiveLatencyMs,
      passed: overallAccuracy >= threshold,
    };
  }

  const cappedCases = params.testCases.slice(0, 12);
  const cases = await Promise.all(
    cappedCases.map(async (tc) => {
      const [sakthai, baseline] = await Promise.all([
        evaluateCandidate(tc, tc.sakthaiResponse, tc.sakthaiLocalLatencyMs),
        evaluateCandidate(tc, tc.baselineResponse, tc.baselineLocalLatencyMs),
      ]);
      return {
        caseId: tc.id,
        agent: tc.agent,
        title: tc.title,
        language: tc.language,
        sakthai,
        baseline,
      };
    })
  );

  const avg = (nums: number[]) =>
    nums.length > 0 ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)) : 0;

  const agentOrder: Array<"dream" | "hope" | "care" | "joy" | "trust" | "growth"> = [
    "dream",
    "hope",
    "care",
    "joy",
    "trust",
    "growth",
  ];

  const byAgent = agentOrder
    .map((agent) => {
      const group = cases.filter((c) => c.agent === agent);
      if (group.length === 0) return null;
      return {
        agent,
        casesCount: group.length,
        sakthaiAvgAccuracy: avg(group.map((g) => g.sakthai.overallAccuracy)),
        baselineAvgAccuracy: avg(group.map((g) => g.baseline.overallAccuracy)),
        sakthaiP50LatencyMs: percentile(
          group.map((g) => g.sakthai.effectiveLatencyMs),
          50
        ),
        baselineP50LatencyMs: percentile(
          group.map((g) => g.baseline.effectiveLatencyMs),
          50
        ),
        sakthaiPassRate: Number(
          ((group.filter((g) => g.sakthai.passed).length / group.length) * 100).toFixed(1)
        ),
        baselinePassRate: Number(
          ((group.filter((g) => g.baseline.passed).length / group.length) * 100).toFixed(1)
        ),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const sakthaiAvgAccuracy = avg(cases.map((c) => c.sakthai.overallAccuracy));
  const baselineAvgAccuracy = avg(cases.map((c) => c.baseline.overallAccuracy));
  const sakthaiP50Ms = percentile(
    cases.map((c) => c.sakthai.effectiveLatencyMs),
    50
  );
  const sakthaiP95Ms = percentile(
    cases.map((c) => c.sakthai.effectiveLatencyMs),
    95
  );
  const baselineP50Ms = percentile(
    cases.map((c) => c.baseline.effectiveLatencyMs),
    50
  );
  const baselineP95Ms = percentile(
    cases.map((c) => c.baseline.effectiveLatencyMs),
    95
  );

  const topAgentEntry = [...byAgent].sort((a, b) => b.sakthaiAvgAccuracy - a.sakthaiAvgAccuracy)[0];

  return {
    sakthaiModel: params.sakthaiModel || "Nanthasit/sakthai-context-3b-merged-v8.1",
    baselineModel: params.baselineModel || "Qwen/Qwen2.5-3B-Instruct",
    passThreshold: threshold,
    evaluatedAt: new Date().toISOString(),
    totalDurationMs: Math.max(1, Math.round(performance.now() - suiteStart)),
    summary: {
      sakthaiAvgAccuracy,
      baselineAvgAccuracy,
      accuracyDelta: Number((sakthaiAvgAccuracy - baselineAvgAccuracy).toFixed(1)),
      sakthaiP50Ms,
      sakthaiP95Ms,
      baselineP50Ms,
      baselineP95Ms,
      latencyDeltaP50Ms: sakthaiP50Ms - baselineP50Ms,
      sakthaiPassRate: Number(
        ((cases.filter((c) => c.sakthai.passed).length / Math.max(1, cases.length)) * 100).toFixed(1)
      ),
      baselinePassRate: Number(
        ((cases.filter((c) => c.baseline.passed).length / Math.max(1, cases.length)) * 100).toFixed(1)
      ),
      topAgent: topAgentEntry?.agent ?? "care",
      casesEvaluated: cases.length,
    },
    byAgent,
    cases,
  };
}

