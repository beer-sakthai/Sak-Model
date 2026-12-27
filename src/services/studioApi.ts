import type {
  CalibratedModelScore,
  DecisionAnswer,
  HeadToHeadEvalResult,
  HfProfileData,
  HouseOfSakBenchmarkResult,
  HouseOfSakTestCase,
  ModelComparisonSpec,
  RepoKind,
  SemanticMatchResult,
  StructuredDocExtraction,
} from "../types/studio";

interface V2Envelope<T> {
  schemaVersion: "2.0";
  source: string;
  fetchedAt: string;
  fromCache?: boolean;
  data: T;
}

function unwrapPayload<T>(raw: unknown): T {
  if (
    raw &&
    typeof raw === "object" &&
    "schemaVersion" in raw &&
    (raw as { schemaVersion?: string }).schemaVersion === "2.0" &&
    "data" in raw
  ) {
    return (raw as V2Envelope<T>).data;
  }
  return raw as T;
}

async function requestV2<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : `Request failed (HTTP ${res.status}).`;
    throw new Error(message);
  }
  return unwrapPayload<T>(body);
}

export const studioApi = {
  getHubProfile(author: string, options?: { refresh?: boolean; signal?: AbortSignal }) {
    const qs = new URLSearchParams({ author });
    if (options?.refresh) qs.set("refresh", "true");
    return requestV2<HfProfileData>(`/api/v2/hub/profile?${qs.toString()}`, {
      signal: options?.signal,
    });
  },

  getHubReadme(kind: RepoKind, id: string, signal?: AbortSignal) {
    const qs = new URLSearchParams({ kind, id });
    return requestV2<{ id: string; kind: RepoKind; markdown: string }>(
      `/api/v2/hub/readme?${qs.toString()}`,
      { signal }
    );
  },

  compareModels(
    models: Array<{ id: string; group: "sakthai" | "baseline" }>,
    signal?: AbortSignal
  ) {
    return requestV2<{ models: ModelComparisonSpec[]; syncedAt: string }>(
      "/api/v2/hub/compare",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ models }),
        signal,
      }
    );
  },

  semanticSearch(payload: {
    query?: string;
    items: Array<{ id: string; title: string; text: string }>;
    queryMedia?: { data: string; mimeType: string };
  }) {
    return requestV2<{
      model: string;
      dimensions: number;
      cachedCount: number;
      embeddedCount: number;
      results: SemanticMatchResult[];
    }>("/api/v2/search/semantic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  generateLayers(payload: {
    prompt: string;
    mode: "svg_layering" | "transparent_cutout" | "standard";
    aspectRatio: string;
  }) {
    return requestV2<{
      model: string;
      mode: string;
      svg: string | null;
      previewDataUrl: string | null;
      notes: string | null;
    }>("/api/v2/studio/layers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  analyzeDocument(formData: FormData) {
    return requestV2<{
      model: string;
      mode: string;
      fileName: string;
      mimeType: string;
      structured: StructuredDocExtraction | null;
      markdown: string | null;
    }>("/api/v2/studio/documents", {
      method: "POST",
      body: formData,
    });
  },

  evaluateDecisions(payload: {
    inputText?: string;
    media?: { data: string; mimeType: string; kind: "image" | "document" };
    questions: Record<string, unknown>;
  }) {
    return requestV2<{
      model: string;
      answers: Record<string, DecisionAnswer>;
      usage: Record<string, unknown> | null;
    }>("/api/v2/studio/decisions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  runDeepReasoning(payload: { prompt: string; context?: string }) {
    return requestV2<{
      model: string;
      thinkingLevel: string;
      answer: string;
      thoughtSummaries: string[];
    }>("/api/v2/studio/reasoning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  evaluateBenchmarkModels(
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
    return requestV2<{
      model: string;
      evaluations: CalibratedModelScore[];
      evaluatedAt: string;
    }>("/api/v2/benchmarks/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ models }),
    });
  },

  evaluateHeadToHead(payload: {
    prompt: string;
    sakthaiModel: string;
    sakthaiOutput: string;
    baselineModel: string;
    baselineOutput: string;
  }) {
    return requestV2<HeadToHeadEvalResult>("/api/v2/benchmarks/head-to-head", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  runHouseOfSakBenchmark(payload: {
    sakthaiModel: string;
    baselineModel: string;
    passThreshold?: number;
    testCases: HouseOfSakTestCase[];
  }) {
    return requestV2<HouseOfSakBenchmarkResult>("/api/v2/benchmarks/house-of-sak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
};
