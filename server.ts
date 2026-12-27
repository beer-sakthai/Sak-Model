import "dotenv/config";
import path from "node:path";
import { pathToFileURL } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import {
  fetchHubProfileV2,
  fetchHubReadmeV2,
  fetchModelComparisonsV2,
  type RepoKind,
} from "./server/pipelines/hubSource.ts";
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
} from "./server/pipelines/aiServices.ts";

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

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
    res.status(502).json({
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
    if (!item?.id || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(item.id.trim())) {
      res.status(400).json({ error: `Invalid Hugging Face model ID: "${item?.id ?? ""}".` });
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
    res.status(502).json({
      error: err instanceof Error ? err.message : "Failed to fetch Hugging Face model comparison metadata.",
    });
  }
}

async function handleSemanticSearch(req: Request, res: Response, isV2: boolean) {
  try {
    const { query, items, queryMedia } = req.body as {
      query?: string;
      items?: Array<{ id: string; title: string; text: string }>;
      queryMedia?: { data: string; mimeType: string };
    };

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "Provide at least one repository or item to rank." });
      return;
    }
    if (!query?.trim() && !queryMedia?.data) {
      res.status(400).json({ error: "Provide a text query, image, or audio clip to search." });
      return;
    }

    const result = await runSemanticSearchPipeline({ query, items, queryMedia });
    if (isV2) {
      res.json(wrapV2("gemini-embedding-2", result));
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

    if (!prompt?.trim()) {
      res.status(400).json({ error: "Enter a diagram or visual prompt first." });
      return;
    }

    const result = await generateVisualLayersPipeline({ prompt, mode, aspectRatio });
    if (isV2) {
      res.json(wrapV2("gemini-nano-banana-3", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/layers");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err, "Nano Banana 3 (gemini-nano-banana-3)");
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
        error:
          "Upload a PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx) file, or load a Hugging Face model card.",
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
      res.json(wrapV2("gemini-helium", result));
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
    const { inputText, media, questions } = req.body as {
      inputText?: string;
      media?: { data: string; mimeType: string; kind: "image" | "document" };
      questions?: Record<string, unknown>;
    };

    if (!inputText?.trim() && !media?.data) {
      res.status(400).json({ error: "Provide text or an image/PDF input to evaluate." });
      return;
    }
    if (!questions || Object.keys(questions).length === 0) {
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

    const result = await evaluateDecisionRubricPipeline({ inputText, media, questions });
    if (isV2) {
      res.json(wrapV2("gemini-decision-2", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/decisions");
      res.json(result);
    }
  } catch (err) {
    const custom = err as { status?: number; promptFeedback?: unknown };
    if (custom.status === 400 && custom.promptFeedback !== undefined) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Decision evaluation returned no answers.",
        promptFeedback: custom.promptFeedback,
      });
      return;
    }
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleDeepReasoning(req: Request, res: Response, isV2: boolean) {
  try {
    const { prompt, context } = req.body as { prompt?: string; context?: string };
    if (!prompt?.trim()) {
      res.status(400).json({ error: "Enter a complex engineering or research question." });
      return;
    }

    const result = await runDeepReasoningPipeline({ prompt, context });
    if (isV2) {
      res.json(wrapV2("gemini-4-carbon", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/studio/reasoning");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err, "Gemini 4 Carbon (gemini-4-carbon)");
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
      res.json(wrapV2("gemini-decision-2", result));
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

    if (!prompt?.trim() || !sakthaiOutput?.trim() || !baselineOutput?.trim()) {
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
      res.json(wrapV2("gemini-decision-2", result));
    } else {
      setLegacyDeprecationHeaders(res, "/api/v2/benchmarks/head-to-head");
      res.json(result);
    }
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

async function handleHouseOfSakBenchmark(req: Request, res: Response) {
  try {
    const { sakthaiModel, baselineModel, passThreshold, testCases } = req.body as {
      sakthaiModel?: string;
      baselineModel?: string;
      passThreshold?: number;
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

    if (!Array.isArray(testCases) || testCases.length === 0) {
      res.status(400).json({ error: "Provide at least one House of Sak agent test case to run." });
      return;
    }

    const validAgents = new Set(["dream", "hope", "care", "joy", "trust", "growth"]);
    for (const tc of testCases.slice(0, 12)) {
      if (
        !tc?.id ||
        !validAgents.has(tc.agent) ||
        !tc.prompt?.trim() ||
        !tc.sakthaiResponse?.trim() ||
        !tc.baselineResponse?.trim()
      ) {
        res.status(400).json({
          error: `Test case "${tc?.id ?? "unknown"}" is missing agent, prompt, or candidate responses.`,
        });
        return;
      }
    }

    const result = await runHouseOfSakAgentBenchmarkPipeline({
      sakthaiModel: sakthaiModel || "Nanthasit/sakthai-context-3b-merged-v8.1",
      baselineModel: baselineModel || "Qwen/Qwen2.5-3B-Instruct",
      passThreshold,
      testCases,
    });

    res.json(wrapV2("gemini-decision-2", result));
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
}

export async function createApp(options: { serveFrontend?: boolean } = {}) {
  const { serveFrontend = true } = options;
  const app = express();

  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    next();
  });

  app.use(express.json({ limit: "30mb" }));

  // Healthcheck routes (no secrets or credentials exposed)
  app.get("/api/v2/health", (_req, res) => {
    res.json({
      status: "ok",
      schemaVersion: "2.0",
      service: "sakthai-hub-studio",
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

  // Backward-compatible v1 Aliases (emit standard Deprecation headers while preserving contracts)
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
    if (!isProd) {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), "dist");
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  // Centralized error handler (prevents leaking stack traces on malformed JSON or upload limits)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      res.status(status).json({ error: `Upload rejected: ${err.message}` });
      return;
    }
    if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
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
    console.log(`SakThai Hub Studio v2 listening on http://0.0.0.0:${PORT}`);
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
