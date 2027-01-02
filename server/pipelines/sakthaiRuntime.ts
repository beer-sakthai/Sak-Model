import { createHash } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import {
  getLlama,
  LlamaChatSession,
  type Llama,
  type LlamaContext,
  type LlamaModel,
} from "node-llama-cpp";
import {
  assertOfficialSakthaiModel,
  SAKTHAI_MODEL_CATALOG,
  type SakthaiModelSpec,
} from "./sakthaiCatalog.ts";

export interface DownloadProgressState {
  modelId: string;
  status: "downloading" | "completed" | "error" | "cancelled";
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  speedMbps: number;
  startedAt: string;
  error?: string;
}

export interface SakthaiModelRuntimeEntry extends SakthaiModelSpec {
  downloaded: boolean;
  localSizeBytes: number;
  active: boolean;
  download: DownloadProgressState | null;
}

export interface SakthaiRuntimeStatus {
  engine: "node-llama-cpp";
  policy: "sakthai-only-local-zero-key";
  modelsDir: string;
  activeModelId: string | null;
  activeModelName: string | null;
  activeRepoId: string | null;
  loadingModelId: string | null;
  busy: boolean;
  system: {
    cpuCores: number;
    freeMemGb: number;
    totalMemGb: number;
  };
  models: SakthaiModelRuntimeEntry[];
}

export interface SakthaiInferenceResult {
  text: string;
  modelId: string;
  modelName: string;
  repoId: string;
  latencyMs: number;
  tokensGenerated: number;
  tokensPerSec: number;
}

export interface SakthaiChatSessionLike {
  setChatHistory?: (
    history: Array<
      { type: "system"; text: string } | { type: "user"; text: string } | { type: "model"; response: string[] }
    >
  ) => void;
  prompt: (
    text: string,
    options: {
      maxTokens?: number;
      temperature?: number;
      signal?: AbortSignal;
      onTextChunk?: (chunk: string) => void;
    }
  ) => Promise<string>;
}

export interface SakthaiLlamaEngineHooks {
  getLlama?: () => Promise<Llama>;
  createChatSession?: (options: {
    contextSequence: ReturnType<LlamaContext["getSequence"]>;
    systemPrompt?: string;
  }) => SakthaiChatSessionLike;
}

let testLlamaHooks: SakthaiLlamaEngineHooks | null = null;

export function setSakthaiLlamaEngineHooksForTest(hooks: SakthaiLlamaEngineHooks | null): void {
  testLlamaHooks = hooks;
  llamaInstance = null;
}

function resolveModelsDir(): string {
  return path.resolve(
    process.cwd(),
    process.env.SAKTHAI_MODELS_DIR || "models/sakthai"
  );
}

const HUB_USER_AGENT = "SakThaiLocalRuntime/2.0";

let llamaInstance: Llama | null = null;
let activeModel: LlamaModel | null = null;
let activeContext: LlamaContext | null = null;
let activeModelSpec: SakthaiModelSpec | null = null;
let loadingModelId: string | null = null;
let inferenceBusy = false;

const activeDownloads = new Map<
  string,
  { state: DownloadProgressState; controller: AbortController }
>();

let inferenceQueue: Promise<unknown> = Promise.resolve();

export function enqueueInference<T>(task: () => Promise<T>): Promise<T> {
  const next = inferenceQueue.then(async () => {
    inferenceBusy = true;
    try {
      return await task();
    } finally {
      inferenceBusy = false;
    }
  });
  inferenceQueue = next.catch(() => undefined);
  return next;
}

function ensureModelsDirSync(): void {
  fs.mkdirSync(resolveModelsDir(), { recursive: true });
}

export function getModelFilePath(spec: SakthaiModelSpec): string {
  const modelsDir = resolveModelsDir();
  const safeName = path.basename(spec.fileName);
  const resolved = path.resolve(modelsDir, safeName);
  if (!resolved.startsWith(modelsDir + path.sep)) {
    throw new Error(`Resolved model path escapes allowed SakThai models directory.`);
  }
  return resolved;
}

function getLocalFileSize(filePath: string): number {
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() ? stat.size : 0;
  } catch {
    return 0;
  }
}

export function getSakthaiRuntimeStatus(): SakthaiRuntimeStatus {
  ensureModelsDirSync();

  const models: SakthaiModelRuntimeEntry[] = SAKTHAI_MODEL_CATALOG.map((spec) => {
    const localPath = getModelFilePath(spec);
    const localSizeBytes = getLocalFileSize(localPath);
    const dl = activeDownloads.get(spec.id)?.state ?? null;
    const downloaded = localSizeBytes > 10 * 1024 * 1024 && dl?.status !== "downloading";

    return {
      ...spec,
      downloaded,
      localSizeBytes,
      active: activeModelSpec?.id === spec.id,
      download: dl,
    };
  });

  return {
    engine: "node-llama-cpp",
    policy: "sakthai-only-local-zero-key",
    modelsDir: "sakthai-gguf-cache",
    activeModelId: activeModelSpec?.id ?? null,
    activeModelName: activeModelSpec?.name ?? null,
    activeRepoId: activeModelSpec?.repoId ?? null,
    loadingModelId,
    busy: inferenceBusy,
    system: {
      cpuCores: os.cpus().length,
      freeMemGb: Number((os.freemem() / 1024 ** 3).toFixed(2)),
      totalMemGb: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
    },
    models,
  };
}

export async function startSakthaiModelDownload(modelId: string): Promise<DownloadProgressState> {
  const spec = assertOfficialSakthaiModel(modelId);
  ensureModelsDirSync();

  const existing = activeDownloads.get(spec.id);
  if (existing && existing.state.status === "downloading") {
    return existing.state;
  }

  for (const [otherId, entry] of activeDownloads.entries()) {
    if (otherId !== spec.id && entry.state.status === "downloading") {
      throw new Error(
        `409 Another SakThai model (${otherId}) is currently downloading. Wait for it to finish or cancel it first.`
      );
    }
  }

  const destPath = getModelFilePath(spec);
  const existingSize = getLocalFileSize(destPath);
  if (existingSize > 10 * 1024 * 1024) {
    const doneState: DownloadProgressState = {
      modelId: spec.id,
      status: "completed",
      downloadedBytes: existingSize,
      totalBytes: existingSize,
      percent: 100,
      speedMbps: 0,
      startedAt: new Date().toISOString(),
    };
    activeDownloads.set(spec.id, { state: doneState, controller: new AbortController() });
    return doneState;
  }

  const controller = new AbortController();
  const state: DownloadProgressState = {
    modelId: spec.id,
    status: "downloading",
    downloadedBytes: 0,
    totalBytes: spec.sizeBytes,
    percent: 0,
    speedMbps: 0,
    startedAt: new Date().toISOString(),
  };

  activeDownloads.set(spec.id, { state, controller });

  // Stream GGUF weights asynchronously in background so UI can poll live progress
  (async () => {
    const partPath = `${destPath}.part`;
    const startedMs = Date.now();
    try {
      const res = await fetch(spec.downloadUrl, {
        headers: { "User-Agent": HUB_USER_AGENT },
        redirect: "follow",
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Hugging Face download failed (HTTP ${res.status}).`);
      }

      const contentLen = Number(res.headers.get("content-length") || 0);
      if (contentLen > 0) {
        state.totalBytes = contentLen;
      }

      const fileStream = fs.createWriteStream(partPath);
      const nodeStream = Readable.fromWeb(res.body as unknown as Parameters<typeof Readable.fromWeb>[0]);
      const hasher = createHash("sha256");

      await new Promise<void>((resolve, reject) => {
        nodeStream.on("data", (chunk: Buffer) => {
          hasher.update(chunk);
          state.downloadedBytes += chunk.length;
          const elapsedSec = Math.max(0.2, (Date.now() - startedMs) / 1000);
          state.speedMbps = Number(((state.downloadedBytes / (1024 * 1024)) / elapsedSec).toFixed(2));
          state.percent =
            state.totalBytes > 0
              ? Math.min(99, Number(((state.downloadedBytes / state.totalBytes) * 100).toFixed(1)))
              : 0;
        });

        nodeStream.on("error", (err) => {
          fileStream.destroy();
          reject(err);
        });
        fileStream.on("error", (err) => {
          nodeStream.destroy();
          reject(err);
        });
        fileStream.on("finish", () => resolve());
        nodeStream.pipe(fileStream);
      });

      const expectedSha256 = spec.sha256?.trim().toLowerCase();
      if (expectedSha256) {
        const computedSha256 = hasher.digest("hex").toLowerCase();
        if (computedSha256 !== expectedSha256) {
          await fsp.rm(partPath, { force: true }).catch(() => undefined);
          throw new Error(
            `SHA-256 integrity mismatch for ${spec.fileName}: expected ${expectedSha256}, got ${computedSha256}.`
          );
        }
      }

      await fsp.rename(partPath, destPath);
      state.percent = 100;
      state.status = "completed";
      state.totalBytes = state.downloadedBytes || state.totalBytes;
    } catch (err) {
      await fsp.rm(partPath, { force: true }).catch(() => undefined);
      if (controller.signal.aborted) {
        state.status = "cancelled";
        state.error = "Download cancelled by user.";
      } else {
        state.status = "error";
        state.error = err instanceof Error ? err.message : "Download failed.";
      }
    }
  })();

  return state;
}

export function cancelSakthaiModelDownload(modelId: string): boolean {
  const entry = activeDownloads.get(modelId);
  if (!entry || entry.state.status !== "downloading") {
    return false;
  }
  entry.state.status = "cancelled";
  entry.state.error = "Download cancelled by user.";
  entry.controller.abort();
  return true;
}

async function getLlamaEngine(): Promise<Llama> {
  if (!llamaInstance) {
    llamaInstance = testLlamaHooks?.getLlama
      ? await testLlamaHooks.getLlama()
      : await getLlama({
          gpu: false,
          build: "never",
        });
  }
  return llamaInstance;
}

export async function unloadSakthaiModel(): Promise<void> {
  if (activeContext) {
    await activeContext.dispose().catch(() => undefined);
    activeContext = null;
  }
  if (activeModel) {
    await activeModel.dispose().catch(() => undefined);
    activeModel = null;
  }
  activeModelSpec = null;
}

export async function loadSakthaiModel(modelId: string): Promise<SakthaiRuntimeStatus> {
  const spec = assertOfficialSakthaiModel(modelId);
  const modelPath = getModelFilePath(spec);

  if (getLocalFileSize(modelPath) < 10 * 1024 * 1024) {
    throw new Error(
      `${spec.name} is not downloaded yet. Click "Download SakThai" first to fetch its GGUF weights from Hugging Face.`
    );
  }

  if (activeModelSpec?.id === spec.id && activeModel && activeContext) {
    return getSakthaiRuntimeStatus();
  }

  return enqueueInference(async () => {
    loadingModelId = spec.id;
    try {
      await unloadSakthaiModel();
      const llama = await getLlamaEngine();
      const model = await llama.loadModel({
        modelPath,
      });
      const context = await model.createContext({
        contextSize: spec.recommendedContext,
        threads: Math.max(1, Math.min(4, os.cpus().length)),
      });
      activeModel = model;
      activeContext = context;
      activeModelSpec = spec;
      return getSakthaiRuntimeStatus();
    } finally {
      loadingModelId = null;
    }
  });
}

export async function deleteSakthaiModel(modelId: string): Promise<SakthaiRuntimeStatus> {
  const spec = assertOfficialSakthaiModel(modelId);
  cancelSakthaiModelDownload(spec.id);
  if (activeModelSpec?.id === spec.id) {
    await enqueueInference(() => unloadSakthaiModel());
  }
  const destPath = getModelFilePath(spec);
  await fsp.rm(destPath, { force: true });
  await fsp.rm(`${destPath}.part`, { force: true });
  activeDownloads.delete(spec.id);
  return getSakthaiRuntimeStatus();
}

export function getActiveSakthaiSpec(): SakthaiModelSpec | null {
  return activeModelSpec;
}

export async function ensureActiveSakthaiLoaded(): Promise<{
  spec: SakthaiModelSpec;
  context: LlamaContext;
}> {
  if (activeModelSpec && activeContext) {
    return { spec: activeModelSpec, context: activeContext };
  }

  // Auto-load any already-downloaded SakThai model (preferring recommended 0.5B v9)
  const ordered = [...SAKTHAI_MODEL_CATALOG].sort((a, b) => Number(b.recommended) - Number(a.recommended));
  for (const spec of ordered) {
    if (getLocalFileSize(getModelFilePath(spec)) > 10 * 1024 * 1024) {
      await loadSakthaiModel(spec.id);
      if (activeModelSpec && activeContext) {
        return { spec: activeModelSpec, context: activeContext };
      }
    }
  }

  throw new Error(
    "No SakThai model is downloaded or loaded yet. Open Model Engine (or click Download SakThai) to download Nanthasit/sakthai-context-0.5b-merged-v9-GGUF and run locally with zero API keys."
  );
}

export async function generateWithSakthai(params: {
  systemPrompt?: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  onToken?: (chunk: string) => void;
  signal?: AbortSignal;
}): Promise<SakthaiInferenceResult> {
  await ensureActiveSakthaiLoaded();

  return enqueueInference(async () => {
    if (!activeContext || !activeModelSpec) {
      throw new Error("SakThai model context is not active.");
    }

    const sequence = activeContext.getSequence();
    const t0 = performance.now();
    let tokenCount = 0;

    try {
      const sysPrompt =
        params.systemPrompt ||
        "You are SakThai, a bilingual Thai/English AI assistant and House of Sak tool-calling specialist built by Nanthasit Burankum. Be accurate, concise, and helpful.";
      const session: SakthaiChatSessionLike = testLlamaHooks?.createChatSession
        ? testLlamaHooks.createChatSession({
            contextSequence: sequence,
            systemPrompt: sysPrompt,
          })
        : new LlamaChatSession({
            contextSequence: sequence,
            systemPrompt: sysPrompt,
          });

      const responseText = await session.prompt(params.prompt.trim(), {
        maxTokens: Math.min(1024, Math.max(32, params.maxTokens ?? 320)),
        temperature: params.temperature ?? 0.35,
        signal: params.signal,
        onTextChunk(chunk) {
          tokenCount += 1;
          params.onToken?.(chunk);
        },
      });

      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const estimatedTokens = Math.max(tokenCount, Math.ceil(responseText.length / 4));
      const tokensPerSec = Number((estimatedTokens / (latencyMs / 1000)).toFixed(1));

      return {
        text: responseText.trim(),
        modelId: activeModelSpec.id,
        modelName: activeModelSpec.name,
        repoId: activeModelSpec.repoId,
        latencyMs,
        tokensGenerated: estimatedTokens,
        tokensPerSec,
      };
    } finally {
      sequence.dispose();
    }
  });
}

export async function chatWithSakthai(params: {
  systemPrompt: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  message: string;
  maxTokens?: number;
  temperature?: number;
  onToken?: (chunk: string) => void;
  signal?: AbortSignal;
}): Promise<SakthaiInferenceResult> {
  await ensureActiveSakthaiLoaded();

  return enqueueInference(async () => {
    if (!activeContext || !activeModelSpec) {
      throw new Error("SakThai model context is not active.");
    }

    const sequence = activeContext.getSequence();
    const t0 = performance.now();
    let tokenCount = 0;

    try {
      const chatHistory: Array<
        { type: "system"; text: string } | { type: "user"; text: string } | { type: "model"; response: string[] }
      > = [{ type: "system", text: params.systemPrompt }];

      for (const turn of params.history.slice(-8)) {
        if (turn.role === "user") {
          chatHistory.push({ type: "user", text: turn.content });
        } else {
          chatHistory.push({ type: "model", response: [turn.content] });
        }
      }

      const session: SakthaiChatSessionLike = testLlamaHooks?.createChatSession
        ? testLlamaHooks.createChatSession({
            contextSequence: sequence,
          })
        : new LlamaChatSession({
            contextSequence: sequence,
          });
      session.setChatHistory?.(chatHistory);

      const responseText = await session.prompt(params.message.trim(), {
        maxTokens: Math.min(1024, Math.max(32, params.maxTokens ?? 400)),
        temperature: params.temperature ?? 0.4,
        signal: params.signal,
        onTextChunk(chunk) {
          tokenCount += 1;
          params.onToken?.(chunk);
        },
      });

      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const estimatedTokens = Math.max(tokenCount, Math.ceil(responseText.length / 4));
      const tokensPerSec = Number((estimatedTokens / (latencyMs / 1000)).toFixed(1));

      return {
        text: responseText.trim(),
        modelId: activeModelSpec.id,
        modelName: activeModelSpec.name,
        repoId: activeModelSpec.repoId,
        latencyMs,
        tokensGenerated: estimatedTokens,
        tokensPerSec,
      };
    } finally {
      sequence.dispose();
    }
  });
}
