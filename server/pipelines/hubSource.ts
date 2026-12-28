export type RepoKind = "model" | "dataset" | "space";

export interface PipelineEnvelope<T> {
  schemaVersion: "2.0";
  source: string;
  fetchedAt: string;
  fromCache: boolean;
  data: T;
}

export interface NormalizedHfRepo {
  id: string;
  shortName: string;
  kind: RepoKind;
  family: string;
  author: string;
  likes: number;
  downloads: number;
  pipelineTag: string;
  libraryName: string;
  tags: string[];
  lastModified: string | null;
  url: string;
}

export interface HubProfilePayload {
  profile: {
    username: string;
    fullname: string;
    avatarUrl: string | null;
    bio: string;
    profileUrl: string;
    numFollowers: number | null;
  };
  stats: {
    models: number;
    datasets: number;
    spaces: number;
    totalRepos: number;
    totalDownloads: number;
    totalLikes: number;
  };
  repos: NormalizedHfRepo[];
  syncedAt: string;
}

export interface HubReadmePayload {
  id: string;
  kind: RepoKind;
  markdown: string;
}

export interface ModelComparisonSpecPayload {
  id: string;
  shortName: string;
  group: "sakthai" | "baseline";
  author: string;
  url: string;
  downloads: number;
  likes: number;
  lastModified: string | null;
  architecture: string;
  modelType: string;
  libraryName: string;
  artifactType: "Merged Weights" | "PEFT LoRA" | "GGUF Edge" | "Base Instruct";
  parameterCount: number | null;
  precisionDtypes: string[];
  totalWeightBytes: number | null;
  estimatedQ4Gb: number | null;
  ggufFiles: Array<{ name: string; sizeBytes: number }>;
  contextWindow: number | null;
  hiddenSize: number | null;
  numLayers: number | null;
  vocabSize: number | null;
  hasToolCallTemplate: boolean;
  baseModel: string | null;
  tags: string[];
  readmeExcerpt: string;
  error?: string;
}

interface CacheEntry<T> {
  timestamp: number;
  payload: T;
}

const HF_PROFILE_TTL_MS = 60_000;
const HF_COMPARE_TTL_MS = 90_000;
const HF_README_TTL_MS = 120_000;

const profileCache = new Map<string, CacheEntry<HubProfilePayload>>();
const compareCache = new Map<string, CacheEntry<ModelComparisonSpecPayload>>();
const readmeCache = new Map<string, CacheEntry<HubReadmePayload>>();

export function clearHubCaches(): void {
  profileCache.clear();
  compareCache.clear();
  readmeCache.clear();
}

const HUB_USER_AGENT = "SakThaiHubStudio/2.0";

interface HfRawRepo {
  id?: string;
  modelId?: string;
  author?: string;
  likes?: number;
  downloads?: number;
  tags?: string[];
  pipeline_tag?: string;
  library_name?: string;
  lastModified?: string;
  createdAt?: string;
  sdk?: string;
  private?: boolean;
  cardData?: Record<string, unknown>;
}

interface HfUserOverview {
  user?: string;
  fullname?: string;
  avatarUrl?: string;
  details?: string;
  numModels?: number;
  numDatasets?: number;
  numSpaces?: number;
  numFollowers?: number;
}

interface HfModelDetail {
  id?: string;
  author?: string;
  downloads?: number;
  likes?: number;
  lastModified?: string;
  library_name?: string;
  tags?: string[];
  cardData?: { base_model?: string | string[] };
  safetensors?: {
    total?: number;
    totalFileSize?: number;
    parameters?: Record<string, number>;
  };
  config?: {
    architectures?: string[];
    model_type?: string;
    tokenizer_config?: { chat_template?: string };
  };
}

interface HfTreeEntry {
  path?: string;
  size?: number;
  type?: string;
  lfs?: { size?: number };
}

interface HfConfigJson {
  architectures?: string[];
  model_type?: string;
  max_position_embeddings?: number;
  hidden_size?: number;
  num_hidden_layers?: number;
  vocab_size?: number;
}

async function fetchJsonWithFallback<T>(urls: string[], timeoutMs = 12_000): Promise<T | null> {
  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": HUB_USER_AGENT },
        signal: controller.signal,
      });
      if (res.ok) {
        return (await res.json()) as T;
      }
    } catch {
      // Try next fallback URL
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function fetchTextWithFallback(
  urls: string[],
  timeoutMs = 10_000
): Promise<{ text: string; status: number } | { text: null; status: number }> {
  let lastStatus = 502;
  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": HUB_USER_AGENT },
        signal: controller.signal,
      });
      lastStatus = res.status;
      if (res.ok) {
        return { text: await res.text(), status: res.status };
      }
    } catch {
      lastStatus = 502;
    } finally {
      clearTimeout(timer);
    }
  }
  return { text: null, status: lastStatus };
}

function normalizeHfRepo(raw: HfRawRepo, kind: RepoKind): NormalizedHfRepo {
  const id = raw.id || raw.modelId || "unknown";
  const shortName = id.includes("/") ? id.split("/").slice(1).join("/") : id;
  const tags = Array.isArray(raw.tags) ? raw.tags : [];
  const lowerId = id.toLowerCase();
  const family =
    lowerId.includes("sakthai") || tags.some((t) => t.toLowerCase().includes("sakthai"))
      ? "SakThai Family"
      : lowerId.includes("sak") ||
          ["dream", "hope", "care", "joy", "trust", "growth"].some((w) => lowerId.includes(w))
        ? "House of Sak"
        : kind === "dataset"
          ? "Training Datasets"
          : kind === "space"
            ? "Interactive Spaces"
            : "Open Releases";

  const baseUrl =
    kind === "dataset"
      ? `https://huggingface.co/datasets/${id}`
      : kind === "space"
        ? `https://huggingface.co/spaces/${id}`
        : `https://huggingface.co/${id}`;

  return {
    id,
    shortName,
    kind,
    family,
    author: raw.author || (id.includes("/") ? id.split("/")[0] : "Nanthasit"),
    likes: typeof raw.likes === "number" ? raw.likes : 0,
    downloads: typeof raw.downloads === "number" ? raw.downloads : 0,
    pipelineTag: raw.pipeline_tag || raw.sdk || (kind === "dataset" ? "dataset" : "text-generation"),
    libraryName:
      raw.library_name || (tags.includes("gguf") ? "gguf" : tags.includes("peft") ? "peft" : "transformers"),
    tags: tags.slice(0, 12),
    lastModified: raw.lastModified || raw.createdAt || null,
    url: baseUrl,
  };
}

export async function fetchHubProfileV2(
  rawAuthor: string,
  forceRefresh = false
): Promise<PipelineEnvelope<HubProfilePayload>> {
  const cacheKey = rawAuthor.toLowerCase();
  const cached = profileCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.timestamp < HF_PROFILE_TTL_MS) {
    return {
      schemaVersion: "2.0",
      source: "huggingface-hub-v2",
      fetchedAt: cached.payload.syncedAt,
      fromCache: true,
      data: cached.payload,
    };
  }

  const encoded = encodeURIComponent(rawAuthor);
  const [modelsRaw, datasetsRaw, spacesRaw, overviewRaw] = await Promise.all([
    fetchJsonWithFallback<HfRawRepo[]>([
      `https://huggingface.co/api/models?author=${encoded}&sort=lastModified&direction=-1&limit=100`,
      `https://huggingface.co/api/models?author=${encoded}&limit=100`,
    ]),
    fetchJsonWithFallback<HfRawRepo[]>([
      `https://huggingface.co/api/datasets?author=${encoded}&sort=lastModified&direction=-1&limit=100`,
      `https://huggingface.co/api/datasets?author=${encoded}&limit=100`,
    ]),
    fetchJsonWithFallback<HfRawRepo[]>([
      `https://huggingface.co/api/spaces?author=${encoded}&sort=lastModified&direction=-1&limit=100`,
      `https://huggingface.co/api/spaces?author=${encoded}&limit=100`,
    ]),
    fetchJsonWithFallback<HfUserOverview>([
      `https://huggingface.co/api/users/${encoded}/overview`,
    ]),
  ]);

  if (!modelsRaw && !datasetsRaw && !spacesRaw) {
    // Graceful stale-while-revalidate fallback if upstream source is temporarily unavailable
    if (cached) {
      return {
        schemaVersion: "2.0",
        source: "huggingface-hub-v2-stale-cache",
        fetchedAt: cached.payload.syncedAt,
        fromCache: true,
        data: cached.payload,
      };
    }
    throw new Error(
      `Could not reach Hugging Face Hub API for "${rawAuthor}". Please try again.`
    );
  }

  const models = (modelsRaw ?? []).map((r) => normalizeHfRepo(r, "model"));
  const datasets = (datasetsRaw ?? []).map((r) => normalizeHfRepo(r, "dataset"));
  const spaces = (spacesRaw ?? []).map((r) => normalizeHfRepo(r, "space"));
  const allRepos = [...models, ...datasets, ...spaces].sort((a, b) => {
    const parsedA = a.lastModified ? Date.parse(a.lastModified) : 0;
    const parsedB = b.lastModified ? Date.parse(b.lastModified) : 0;
    const timeA = Number.isFinite(parsedA) ? parsedA : 0;
    const timeB = Number.isFinite(parsedB) ? parsedB : 0;
    return timeB - timeA;
  });

  const totalDownloads = allRepos.reduce((sum, r) => sum + r.downloads, 0);
  const totalLikes = allRepos.reduce((sum, r) => sum + r.likes, 0);
  const syncedAt = new Date().toISOString();

  const payload: HubProfilePayload = {
    profile: {
      username: overviewRaw?.user || rawAuthor,
      fullname:
        overviewRaw?.fullname ||
        (cacheKey === "nanthasit" ? "Nanthasit Burankum" : rawAuthor),
      avatarUrl: overviewRaw?.avatarUrl || null,
      bio:
        overviewRaw?.details ||
        (cacheKey === "nanthasit"
          ? "AI fine-tuning specialist based in Ireland. Creator of the SakThai Context tool-calling LLM family and House of Sak open agent ecosystem."
          : `Public Hugging Face Hub profile for ${rawAuthor}.`),
      profileUrl: `https://huggingface.co/${rawAuthor}`,
      numFollowers: overviewRaw?.numFollowers ?? null,
    },
    stats: {
      models: models.length,
      datasets: datasets.length,
      spaces: spaces.length,
      totalRepos: allRepos.length,
      totalDownloads,
      totalLikes,
    },
    repos: allRepos,
    syncedAt,
  };

  profileCache.set(cacheKey, { timestamp: Date.now(), payload });

  return {
    schemaVersion: "2.0",
    source: "huggingface-hub-v2",
    fetchedAt: syncedAt,
    fromCache: false,
    data: payload,
  };
}

export async function fetchHubReadmeV2(
  kind: RepoKind,
  id: string
): Promise<PipelineEnvelope<HubReadmePayload>> {
  const cacheKey = `${kind}:${id}`;
  const cached = readmeCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < HF_README_TTL_MS) {
    return {
      schemaVersion: "2.0",
      source: "huggingface-hub-v2",
      fetchedAt: new Date(cached.timestamp).toISOString(),
      fromCache: true,
      data: cached.payload,
    };
  }

  const prefix = kind === "dataset" ? "datasets/" : kind === "space" ? "spaces/" : "";
  const result = await fetchTextWithFallback([
    `https://huggingface.co/${prefix}${id}/raw/main/README.md`,
    `https://huggingface.co/${prefix}${id}/resolve/main/README.md`,
  ]);

  if (result.text === null) {
    const err = new Error(`No README.md card found for ${id} (HTTP ${result.status}).`) as Error & {
      status?: number;
    };
    err.status = result.status;
    throw err;
  }

  const payload: HubReadmePayload = {
    id,
    kind,
    markdown: result.text.slice(0, 80_000),
  };

  const now = Date.now();
  readmeCache.set(cacheKey, { timestamp: now, payload });

  return {
    schemaVersion: "2.0",
    source: "huggingface-hub-v2",
    fetchedAt: new Date(now).toISOString(),
    fromCache: false,
    data: payload,
  };
}

async function fetchSingleModelSpec(
  rawId: string,
  group: "sakthai" | "baseline"
): Promise<ModelComparisonSpecPayload> {
  const id = rawId.trim();
  const cacheKey = `${group}:${id}`;
  const cached = compareCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < HF_COMPARE_TTL_MS) {
    return cached.payload;
  }

  const shortName = id.split("/").slice(1).join("/");
  const author = id.split("/")[0];

  const [detail, tree, configJson, readmeRes] = await Promise.all([
    fetchJsonWithFallback<HfModelDetail>([`https://huggingface.co/api/models/${id}`]),
    fetchJsonWithFallback<HfTreeEntry[]>([`https://huggingface.co/api/models/${id}/tree/main`]),
    fetchJsonWithFallback<HfConfigJson>([
      `https://huggingface.co/${id}/raw/main/config.json`,
      `https://huggingface.co/${id}/resolve/main/config.json`,
    ]),
    fetchTextWithFallback(
      [
        `https://huggingface.co/${id}/raw/main/README.md`,
        `https://huggingface.co/${id}/resolve/main/README.md`,
      ],
      8_000
    ),
  ]);

  const readmeText = readmeRes.text;

  if (!detail) {
    if (cached) return cached.payload;
    return {
      id,
      shortName,
      group,
      author,
      url: `https://huggingface.co/${id}`,
      downloads: 0,
      likes: 0,
      lastModified: null,
      architecture: "Unavailable",
      modelType: "unknown",
      libraryName: "unknown",
      artifactType: group === "sakthai" ? "Merged Weights" : "Base Instruct",
      parameterCount: null,
      precisionDtypes: [],
      totalWeightBytes: null,
      estimatedQ4Gb: null,
      ggufFiles: [],
      contextWindow: null,
      hiddenSize: null,
      numLayers: null,
      vocabSize: null,
      hasToolCallTemplate: false,
      baseModel: null,
      tags: [],
      readmeExcerpt: "",
      error: "Could not load public metadata (repo may be gated, private, or renamed).",
    };
  }

  const tags = Array.isArray(detail.tags) ? detail.tags : [];
  const entries = Array.isArray(tree) ? tree : [];
  const ggufFiles = entries
    .filter((e) => e.path && e.path.toLowerCase().endsWith(".gguf"))
    .map((e) => ({
      name: e.path!,
      sizeBytes: e.lfs?.size ?? e.size ?? 0,
    }))
    .sort((a, b) => a.sizeBytes - b.sizeBytes);

  const safetensorBytes = entries
    .filter((e) => e.path && e.path.toLowerCase().endsWith(".safetensors"))
    .reduce((acc, e) => acc + (e.lfs?.size ?? e.size ?? 0), 0);

  const hasAdapterFile = entries.some(
    (e) =>
      e.path &&
      (e.path.toLowerCase().includes("adapter_config.json") ||
        e.path.toLowerCase().includes("adapter_model"))
  );

  const paramCount =
    typeof detail.safetensors?.total === "number" && detail.safetensors.total > 0
      ? detail.safetensors.total
      : null;

  const totalWeightBytes =
    detail.safetensors?.totalFileSize ||
    (safetensorBytes > 0 ? safetensorBytes : null) ||
    (ggufFiles.length > 0 ? ggufFiles[0].sizeBytes : null);

  const estimatedQ4Gb = paramCount
    ? Number(((paramCount * 0.62) / 1e9 + 0.35).toFixed(2))
    : ggufFiles.length > 0
      ? Number((ggufFiles[0].sizeBytes / 1e9 + 0.3).toFixed(2))
      : null;

  const chatTemplate = detail.config?.tokenizer_config?.chat_template || "";
  const lowerId = id.toLowerCase();
  const lowerReadme = (readmeText || "").toLowerCase();
  const hasToolCallTemplate =
    chatTemplate.includes("tool_call") ||
    chatTemplate.includes("tools") ||
    lowerId.includes("tools") ||
    lowerId.includes("sakthai-context") ||
    lowerReadme.includes("<tool_call>") ||
    lowerReadme.includes("function calling") ||
    lowerReadme.includes("tool calling");

  const artifactType =
    ggufFiles.length > 0 && safetensorBytes === 0
      ? ("GGUF Edge" as const)
      : hasAdapterFile || detail.library_name === "peft" || tags.includes("peft")
        ? ("PEFT LoRA" as const)
        : group === "sakthai"
          ? ("Merged Weights" as const)
          : ("Base Instruct" as const);

  const rawBase = detail.cardData?.base_model;
  const baseModel =
    typeof rawBase === "string"
      ? rawBase
      : Array.isArray(rawBase) && rawBase.length > 0
        ? String(rawBase[0])
        : tags
            .find((t) => t.startsWith("base_model:"))
            ?.replace(/^base_model:(?:finetune:|adapter:|quantized:)?/, "") || null;

  const spec: ModelComparisonSpecPayload = {
    id: detail.id || id,
    shortName,
    group,
    author: detail.author || author,
    url: `https://huggingface.co/${detail.id || id}`,
    downloads: typeof detail.downloads === "number" ? detail.downloads : 0,
    likes: typeof detail.likes === "number" ? detail.likes : 0,
    lastModified: detail.lastModified || null,
    architecture:
      configJson?.architectures?.[0] ||
      detail.config?.architectures?.[0] ||
      detail.config?.model_type ||
      "Transformer",
    modelType: configJson?.model_type || detail.config?.model_type || "unknown",
    libraryName: detail.library_name || "transformers",
    artifactType,
    parameterCount: paramCount,
    precisionDtypes: detail.safetensors?.parameters
      ? Object.keys(detail.safetensors.parameters)
      : [],
    totalWeightBytes,
    estimatedQ4Gb,
    ggufFiles: ggufFiles.slice(0, 6),
    contextWindow:
      typeof configJson?.max_position_embeddings === "number"
        ? configJson.max_position_embeddings
        : null,
    hiddenSize: typeof configJson?.hidden_size === "number" ? configJson.hidden_size : null,
    numLayers:
      typeof configJson?.num_hidden_layers === "number" ? configJson.num_hidden_layers : null,
    vocabSize: typeof configJson?.vocab_size === "number" ? configJson.vocab_size : null,
    hasToolCallTemplate,
    baseModel,
    tags: tags.slice(0, 12),
    readmeExcerpt: (readmeText || "").slice(0, 4500),
  };

  compareCache.set(cacheKey, { timestamp: Date.now(), payload: spec });
  return spec;
}

export async function fetchModelComparisonsV2(
  models: Array<{ id: string; group: "sakthai" | "baseline" }>
): Promise<PipelineEnvelope<{ models: ModelComparisonSpecPayload[]; syncedAt: string }>> {
  const capped = models.slice(0, 8);
  const results = await Promise.all(
    capped.map((m) => fetchSingleModelSpec(m.id, m.group))
  );
  const syncedAt = new Date().toISOString();
  return {
    schemaVersion: "2.0",
    source: "huggingface-hub-v2",
    fetchedAt: syncedAt,
    fromCache: false,
    data: {
      models: results,
      syncedAt,
    },
  };
}
