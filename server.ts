import "dotenv/config";
import path from "node:path";
import { pathToFileURL } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import {
  fetchHubProfileV2,
  fetchHubReadmeV2,
  fetchModelComparisonsV2,
  type RepoKind,
} from "./server/pipelines/hubSource.ts";
import {
  cancelSakthaiModelDownload,
  chatWithSakthai,
  deleteSakthaiModel,
  getSakthaiRuntimeStatus,
  loadSakthaiModel,
  startSakthaiModelDownload,
  unloadSakthaiModel,
} from "./server/pipelines/sakthaiRuntime.ts";
import {
  analyzeDocumentPipeline,
  evaluateBenchmarkCohortPipeline,
  evaluateDecisionRubricPipeline,
  evaluateHeadToHeadPipeline,
  formatApiError,
  generateVisualLayersPipeline,
  runDeepReasoningPipeline,
  runHouseOfSakAgentBenchmarkPipeline,
  runSemanticSearchPipeline,
} from "./server/pipelines/sakthaiTasks.ts";

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const HOUSE_OF_SAK_PERSONAS: Record<string, string> = {
  core: "You are SakThai Context, an official bilingual Thai/English AI assistant and structured JSON tool-calling model by Nanthasit Burankum. Answer concisely and accurately.",
  dream: "You are Dream from House of Sak (powered by SakThai). Help users clarify long-term visions, creative ambitions, and actionable milestones in Thai or English.",
  hope: "You are Hope from House of Sak (powered by SakThai). Reframe setbacks into calm, practical next steps with grounded encouragement.",
  care: "You are Care from House of Sak (powered by SakThai). Support burnout recovery, rest, gentle check-ins, and emotional grounding with concise warmth.",
  joy: "You are Joy from House of Sak (powered by SakThai). Encourage gratitude, creative play, and celebrating meaningful progress.",
  trust: "You are Trust from House of Sak (powered by SakThai). Guide clear boundaries, honest communication, and safe decision-making.",
  growth: "You are Growth from House of Sak (powered by SakThai). Design structured study plans, coding routines, and measurable skill milestones.",
  tools:
    'You are SakThai Context Tool-Calling Engine. When a user request implies an action, emit a clean <tool_call>{"name":"...","arguments":{...}}</tool_call> block followed by a brief 1-sentence confirmation.',
};

function setLegacyDeprecationHeaders(res: Response, successorPath: string) {
  res.setHeader("Deprecation", "true");
  res.setHeader("Link", `<${successorPath}>; rel="successor-version"`);
}

function wrapV2<T>(source: string, data: T) {
  return {
    schemaVersion: "2.0" as const,
    source,
    fetchedAt: new Date().toISOString(),
    data,
  };
}

async function handleHubProfile(req: Request, res: Response, isV2: boolean) {
  const rawAuthor = String(req.query.author || "Nanthasit").trim();
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(rawAuthor)) {
    res.status(400).json({ error: "Invalid Hugging Face username format." });
    return;
  }

  const forceRefresh = req.query.refresh === "true";
  try {
    const envelope = await fetchHubProfileV2(rawAuthor, forceRefresh);
    if (isV2) {
      res.json(envelope);
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/hub/profile");
      res.json(envelope.data);
    }
  } catch (err) {
    const status =
      typeof (err as { status?: unknown }).status === "number"
        ? (err as { status: number }).status
        : 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : `Could not reach Hugging Face Hub API for "${rawAuthor}".`,
    });
  }
}

async function handleHubReadme(req: Request, res: Response, isV2: boolean) {
  const kind = String(req.query.kind || "model") as RepoKind;
  const id = String(req.query.id || "").trim();

  if (!["model", "dataset", "space"].includes(kind)) {
    res.status(400).json({ error: "Invalid repository kind." });
    return;
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(id)) {
    res.status(400).json({ error: "Invalid repository ID." });
    return;
  }

  try {
    const envelope = await fetchHubReadmeV2(kind, id);
    if (isV2) {
      res.json(envelope);
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/hub/readme");
      res.json(envelope.data);
    }
  } catch (err) {
    const status =
      typeof (err as { status?: unknown }).status === "number"
        ? (err as { status: number }).status
        : 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : `Failed to fetch README for ${id}.`,
    });
  }
}

async function handleHubCompare(req: Request, res: Response, isV2: boolean) {
  const { models } = req.body as {
    models?: Array<{ id: string; group: "sakthai" | "baseline" }>;
  };

  if (!Array.isArray(models) || models.length === 0) {
    res.status(400).json({ error: "Select at least one model to inspect." });
    return;
  }

  const capped = models.slice(0, 8);
  for (const item of capped) {
    if (
      typeof item?.id !== "string" ||
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(item.id.trim())
    ) {
      res.status(400).json({ error: `Invalid Hugging Face model ID: "${String(item?.id ?? "")}".` });
      return;
    }
  }

  try {
    const envelope = await fetchModelComparisonsV2(capped);
    if (isV2) {
      res.json(envelope);
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/hub/compare");
      res.json(envelope.data);
    }
  } catch (err) {
    const status =
      typeof (err as { status?: unknown }).status === "number"
        ? (err as { status: number }).status
        : 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : "Failed to fetch Hugging Face model comparison metadata.",
    });
  }
}

async function handleSemanticSearch(req: Request, res: Response, isV2: boolean) {
  try {
    const { query, items } = req.body as {
      query?: string;
      items?: Array<{ id: string; title: string; text: string }>;
    };

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "Provide at least one repository or item to rank." });
      return;
    }
    if (typeof query !== "string" || !query.trim()) {
      res.status(400).json({ error: "Provide a search query to rank repositories." });
      return;
    }

    const result = await runSemanticSearchPipeline({ query, items });
    if (isV2) {
      res.json(wrapV2("sakthai-local-vectorizer", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/search/semantic");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleGenerateLayers(req: Request, res: Response, isV2: boolean) {
  try {
    const { prompt, mode = "svg_layering", aspectRatio = "16:9" } = req.body as {
      prompt?: string;
      mode?: "svg_layering" | "transparent_cutout" | "standard";
      aspectRatio?: string;
    };

    if (typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ error: "Enter a diagram or architecture prompt first." });
      return;
    }

    const result = await generateVisualLayersPipeline({ prompt, mode, aspectRatio });
    if (isV2) {
      res.json(wrapV2("sakthai-local-gguf", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/layers");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleAnalyzeDoc(req: Request, res: Response, isV2: boolean) {
  try {
    const file = req.file;
    const rawText = typeof req.body?.rawText === "string" ? req.body.rawText.trim() : "";
    const sourceLabel =
      typeof req.body?.sourceLabel === "string" ? req.body.sourceLabel.trim() : "";
    const mode = String(req.body?.mode || "summary");
    const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";

    if (!file && !rawText) {
      res.status(400).json({
        error: "Upload a Markdown/text/JSON file or load a Hugging Face model card to analyze locally with SakThai.",
      });
      return;
    }

    const result = await analyzeDocumentPipeline({
      file: file
        ? { originalname: file.originalname, mimetype: file.mimetype, buffer: file.buffer }
        : undefined,
      rawText,
      sourceLabel,
      mode,
      question,
    });

    if (isV2) {
      res.json(wrapV2("sakthai-local-gguf", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/documents");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleEvaluateDecisions(req: Request, res: Response, isV2: boolean) {
  try {
    const { inputText, questions } = req.body as {
      inputText?: string;
      questions?: Record<string, unknown>;
    };

    if (typeof inputText !== "string" || !inputText.trim()) {
      res.status(400).json({ error: "Provide text input for SakThai rubric evaluation." });
      return;
    }
    if (!questions || typeof questions !== "object" || Array.isArray(questions) || Object.keys(questions).length === 0) {
      res.status(400).json({ error: "Provide at least one decision question." });
      return;
    }

    for (const key of Object.keys(questions)) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(key)) {
        res
          .status(400)
          .json({ error: `Invalid question key "${key}". Use letters, numbers, _, or -.` });
        return;
      }
    }

    const result = await evaluateDecisionRubricPipeline({ inputText, questions });
    if (isV2) {
      res.json(wrapV2("sakthai-local-gguf", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/decisions");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleDeepReasoning(req: Request, res: Response, isV2: boolean) {
  try {
    const { prompt, context } = req.body as { prompt?: string; context?: string };
    if (typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ error: "Enter a complex engineering or research question." });
      return;
    }

    const result = await runDeepReasoningPipeline({ prompt, context });
    if (isV2) {
      res.json(wrapV2("sakthai-local-gguf", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/reasoning");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleBenchmarkEvaluate(req: Request, res: Response, isV2: boolean) {
  try {
    const { models } = req.body as {
      models?: Array<{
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
      }>;
    };

    if (!Array.isArray(models) || models.length === 0) {
      res.status(400).json({ error: "Provide at least one model specification to benchmark." });
      return;
    }

    const result = await evaluateBenchmarkCohortPipeline(models);
    if (isV2) {
      res.json(wrapV2("sakthai-local-evaluator", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/benchmarks/evaluate");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleBenchmarkHeadToHead(req: Request, res: Response, isV2: boolean) {
  try {
    const { prompt, sakthaiModel, sakthaiOutput, baselineModel, baselineOutput } = req.body as {
      prompt?: string;
      sakthaiModel?: string;
      sakthaiOutput?: string;
      baselineModel?: string;
      baselineOutput?: string;
    };

    if (
      typeof prompt !== "string" ||
      !prompt.trim() ||
      typeof sakthaiOutput !== "string" ||
      !sakthaiOutput.trim() ||
      typeof baselineOutput !== "string" ||
      !baselineOutput.trim()
    ) {
      res.status(400).json({
        error: "Provide the test prompt, a SakThai output, and a baseline open-weight output.",
      });
      return;
    }

    const result = await evaluateHeadToHeadPipeline({
      prompt,
      sakthaiModel,
      sakthaiOutput,
      baselineModel,
      baselineOutput,
    });
    if (isV2) {
      res.json(wrapV2("sakthai-local-evaluator", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/benchmarks/head-to-head");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

type HouseOfSakRequestBody = {
  sakthaiModel?: string;
  baselineModel?: string;
  passThreshold?: number;
  executeLiveSakthai?: boolean;
  testCases?: Array<{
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
};

function validateHouseOfSakPayload(body: HouseOfSakRequestBody): string | null {
  const { executeLiveSakthai, testCases } = body;
  if (!Array.isArray(testCases) || testCases.length === 0) {
    return "Provide at least one House of Sak agent test case to run.";
  }

  const validAgents = new Set(["dream", "hope", "care", "joy", "trust", "growth"]);
  for (const tc of testCases.slice(0, 12)) {
    if (
      typeof tc?.id !== "string" ||
      !tc.id.trim() ||
      !validAgents.has(tc.agent) ||
      typeof tc.prompt !== "string" ||
      !tc.prompt.trim() ||
      (!executeLiveSakthai && (typeof tc.sakthaiResponse !== "string" || !tc.sakthaiResponse.trim())) ||
      typeof tc.baselineResponse !== "string" ||
      !tc.baselineResponse.trim()
    ) {
      return `Test case "${String(tc?.id ?? "unknown")}" is missing agent, prompt, or candidate responses.`;
    }
  }
  return null;
}

async function handleHouseOfSakBenchmark(req: Request, res: Response) {
  try {
    const body = (req.body ?? {}) as HouseOfSakRequestBody;
    const validationErr = validateHouseOfSakPayload(body);
    if (validationErr) {
      res.status(400).json({ error: validationErr });
      return;
    }

    const result = await runHouseOfSakAgentBenchmarkPipeline({
      sakthaiModel: body.sakthaiModel || "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      baselineModel: body.baselineModel || "Qwen/Qwen2.5-3B-Instruct",
      passThreshold: body.passThreshold,
      executeLiveSakthai: Boolean(body.executeLiveSakthai),
      testCases: body.testCases!,
    });

    res.json(wrapV2("sakthai-local-gguf", result));
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleHouseOfSakBenchmarkStream(req: Request, res: Response) {
  const body = (req.body ?? {}) as HouseOfSakRequestBody;
  const validationErr = validateHouseOfSakPayload(body);
  if (validationErr) {
    res.status(400).json({ error: validationErr });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  const sendEvent = (event: string, payload: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const result = await runHouseOfSakAgentBenchmarkPipeline({
      sakthaiModel: body.sakthaiModel || "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      baselineModel: body.baselineModel || "Qwen/Qwen2.5-3B-Instruct",
      passThreshold: body.passThreshold,
      executeLiveSakthai: Boolean(body.executeLiveSakthai),
      signal: controller.signal,
      testCases: body.testCases!,
      onLog: (logEvent) => sendEvent("log", logEvent),
    });
    sendEvent("result", result);
    res.end();
  } catch (err) {
    const { message } = formatApiError(err);
    sendEvent("error", { error: message });
    res.end();
  }
}

const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeJsonPayload(value: unknown, depth = 0): unknown {
  if (depth > 20 || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonPayload(item, depth + 1));
  }
  const cleanMap = new Map<string, unknown>();
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) continue;
    cleanMap.set(key, sanitizeJsonPayload(entry, depth + 1));
  }
  return Object.fromEntries(cleanMap);
}

export async function createApp(options: { serveFrontend?: boolean; isProduction?: boolean } = {}) {
  const { serveFrontend = true, isProduction: prodMode = isProd } = options;
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    );
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    if (isProd || req.secure) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  });

  const apiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many API requests. Please wait a moment and try again." },
  });

  const heavyOperationRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many model or inference requests. Please wait before retrying." },
  });

  const frontendRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });

  app.use(express.json({ limit: "30mb" }));
  app.use("/api", apiRateLimiter, (req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("Cache-Control", "no-store");
    if (req.body && typeof req.body === "object") {
      req.body = sanitizeJsonPayload(req.body);
    } else if (req.body === undefined) {
      req.body = {};
    }
    next();
  });

  // Healthcheck routes (zero secrets or credentials exposed)
  app.get("/api/v2/health", (_req, res) => {
    const rt = getSakthaiRuntimeStatus();
    res.json({
      status: "ok",
      schemaVersion: "2.0",
      service: "sakthai-hub-studio",
      policy: rt.policy,
      activeSakthaiModel: rt.activeModelId,
      timestamp: new Date().toISOString(),
    });
  });
  app.get("/api/health", (_req, res) => {
    setLegacyDeprecationHeaders(res, "/api/v2/health");
    res.json({
      status: "ok",
      service: "sakthai-hub-studio",
      timestamp: new Date().toISOString(),
    });
  });

  // Official SakThai Local GGUF Runtime & Download Routes (Zero API Keys)
  app.get("/api/v2/sakthai/status", (_req, res) => {
    res.json(wrapV2("sakthai-local-runtime", getSakthaiRuntimeStatus()));
  });

  app.post("/api/v2/sakthai/download", heavyOperationRateLimiter, async (req, res) => {
    try {
      const modelId = String(req.body?.modelId || "").trim();
      if (!modelId) {
        res.status(400).json({ error: "Provide an official SakThai modelId to download." });
        return;
      }
      const progress = await startSakthaiModelDownload(modelId);
      res.json(wrapV2("sakthai-local-runtime", progress));
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/v2/sakthai/download/cancel", heavyOperationRateLimiter, (req, res) => {
    const modelId = String(req.body?.modelId || "").trim();
    const cancelled = cancelSakthaiModelDownload(modelId);
    res.json(wrapV2("sakthai-local-runtime", { modelId, cancelled }));
  });

  app.post("/api/v2/sakthai/load", heavyOperationRateLimiter, async (req, res) => {
    try {
      const modelId = String(req.body?.modelId || "").trim();
      if (!modelId) {
        res.status(400).json({ error: "Provide an official SakThai modelId to load." });
        return;
      }
      const status = await loadSakthaiModel(modelId);
      res.json(wrapV2("sakthai-local-runtime", status));
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/v2/sakthai/unload", heavyOperationRateLimiter, async (_req, res) => {
    try {
      await unloadSakthaiModel();
      res.json(wrapV2("sakthai-local-runtime", getSakthaiRuntimeStatus()));
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.delete("/api/v2/sakthai/models/:id", heavyOperationRateLimiter, async (req, res) => {
    try {
      const status = await deleteSakthaiModel(String(req.params.id || ""));
      res.json(wrapV2("sakthai-local-runtime", status));
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/v2/sakthai/chat", heavyOperationRateLimiter, async (req, res) => {
    try {
      const { message, persona = "core", history = [], temperature = 0.4, maxTokens = 400 } = req.body as {
        message?: string;
        persona?: string;
        history?: Array<{ role: "user" | "assistant"; content: string }>;
        temperature?: number;
        maxTokens?: number;
      };

      if (typeof message !== "string" || !message.trim()) {
        res.status(400).json({ error: "Enter a message to send to your local SakThai model." });
        return;
      }

      const systemPrompt = Object.prototype.hasOwnProperty.call(HOUSE_OF_SAK_PERSONAS, persona)
        ? HOUSE_OF_SAK_PERSONAS[persona]
        : HOUSE_OF_SAK_PERSONAS.core;
      const result = await chatWithSakthai({
        systemPrompt,
        history: Array.isArray(history) ? history : [],
        message,
        temperature: typeof temperature === "number" ? Math.min(1.2, Math.max(0, temperature)) : 0.4,
        maxTokens: typeof maxTokens === "number" ? Math.min(1024, Math.max(32, maxTokens)) : 400,
      });

      res.json(wrapV2("sakthai-local-gguf", result));
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/v2/sakthai/chat/stream", heavyOperationRateLimiter, async (req, res) => {
    const { message, persona = "core", history = [], temperature = 0.4, maxTokens = 420 } = req.body as {
      message?: string;
      persona?: string;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
      temperature?: number;
      maxTokens?: number;
    };

    if (typeof message !== "string" || !message.trim()) {
      res.status(400).json({ error: "Enter a message to stream from SakThai." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    const sendEvent = (event: string, payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const systemPrompt = Object.prototype.hasOwnProperty.call(HOUSE_OF_SAK_PERSONAS, persona)
        ? HOUSE_OF_SAK_PERSONAS[persona]
        : HOUSE_OF_SAK_PERSONAS.core;
      const result = await chatWithSakthai({
        systemPrompt,
        history: Array.isArray(history) ? history : [],
        message,
        temperature: typeof temperature === "number" ? Math.min(1.2, Math.max(0, temperature)) : 0.4,
        maxTokens: typeof maxTokens === "number" ? Math.min(1024, Math.max(32, maxTokens)) : 420,
        signal: controller.signal,
        onToken: (chunk) => sendEvent("token", { chunk }),
      });
      sendEvent("done", result);
      res.end();
    } catch (err) {
      const { message: errMsg } = formatApiError(err);
      sendEvent("error", { error: errMsg });
      res.end();
    }
  });

  // Primary v2 Data Pipeline Routes
  app.get("/api/v2/hub/profile", (req, res) => handleHubProfile(req, res, true));
  app.get("/api/v2/hub/readme", (req, res) => handleHubReadme(req, res, true));
  app.post("/api/v2/hub/compare", (req, res) => handleHubCompare(req, res, true));
  app.post("/api/v2/search/semantic", (req, res) => handleSemanticSearch(req, res, true));
  app.post("/api/v2/studio/layers", (req, res) => handleGenerateLayers(req, res, true));
  app.post("/api/v2/studio/documents", upload.single("file"), (req, res) =>
    handleAnalyzeDoc(req, res, true)
  );
  app.post("/api/v2/studio/decisions", (req, res) => handleEvaluateDecisions(req, res, true));
  app.post("/api/v2/studio/reasoning", (req, res) => handleDeepReasoning(req, res, true));
  app.post("/api/v2/benchmarks/evaluate", (req, res) => handleBenchmarkEvaluate(req, res, true));
  app.post("/api/v2/benchmarks/head-to-head", (req, res) =>
    handleBenchmarkHeadToHead(req, res, true)
  );
  app.post("/api/v2/benchmarks/house-of-sak", (req, res) =>
    handleHouseOfSakBenchmark(req, res)
  );
  app.post("/api/v2/benchmarks/house-of-sak/stream", heavyOperationRateLimiter, (req, res) =>
    handleHouseOfSakBenchmarkStream(req, res)
  );

  // Backward-compatible v1 Aliases
  app.get("/api/hf/profile", (req, res) => handleHubProfile(req, res, false));
  app.get("/api/hf/readme", (req, res) => handleHubReadme(req, res, false));
  app.post("/api/hf/compare", (req, res) => handleHubCompare(req, res, false));
  app.post("/api/embeddings/search", (req, res) => handleSemanticSearch(req, res, false));
  app.post("/api/layers/generate", (req, res) => handleGenerateLayers(req, res, false));
  app.post("/api/docs/analyze", upload.single("file"), (req, res) =>
    handleAnalyzeDoc(req, res, false)
  );
  app.post("/api/decisions/evaluate", (req, res) => handleEvaluateDecisions(req, res, false));
  app.post("/api/reasoning/deep", (req, res) => handleDeepReasoning(req, res, false));
  app.post("/api/benchmark/evaluate-models", (req, res) =>
    handleBenchmarkEvaluate(req, res, false)
  );
  app.post("/api/benchmark/head-to-head", (req, res) =>
    handleBenchmarkHeadToHead(req, res, false)
  );

  // Explicit 404 JSON for unknown API paths
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });

  if (serveFrontend) {
    if (!prodMode) {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), "dist");
      app.use(frontendRateLimiter, express.static(distDir));
      app.use(frontendRateLimiter, (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
          next();
          return;
        }
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      res.status(status).json({ error: `Upload rejected: ${err.message}` });
      return;
    }
    if (
      err &&
      typeof err === "object" &&
      "type" in err &&
      (err as { type?: string }).type === "entity.parse.failed"
    ) {
      res.status(400).json({ error: "Malformed JSON request payload." });
      return;
    }
    res.status(500).json({ error: "Unexpected server error." });
  });

  return app;
}

async function startServer() {
  const app = await createApp({ serveFrontend: true });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SakThai Local Hub Studio listening on http://0.0.0.0:${PORT}`);
  });
}

const isMainModule =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
