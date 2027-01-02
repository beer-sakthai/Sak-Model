import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { SAKTHAI_MODEL_CATALOG } from "../server/pipelines/sakthaiCatalog.ts";
import {
  cancelSakthaiModelDownload,
  chatWithSakthai,
  deleteSakthaiModel,
  enqueueInference,
  ensureActiveSakthaiLoaded,
  generateWithSakthai,
  getActiveSakthaiSpec,
  getModelFilePath,
  getSakthaiRuntimeStatus,
  loadSakthaiModel,
  setSakthaiLlamaEngineHooksForTest,
  startSakthaiModelDownload,
  unloadSakthaiModel,
} from "../server/pipelines/sakthaiRuntime.ts";

const originalFetch = globalThis.fetch;
const originalModelsDir = process.env.SAKTHAI_MODELS_DIR;
let tempModelsDir = "";

async function waitFor(predicate: () => boolean, timeoutMs = 2500): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for async download state transition.");
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

before(async () => {
  tempModelsDir = await fsp.mkdtemp(path.join(os.tmpdir(), "sakthai-runtime-test-"));
  process.env.SAKTHAI_MODELS_DIR = tempModelsDir;
});

afterEach(async () => {
  globalThis.fetch = originalFetch;
  setSakthaiLlamaEngineHooksForTest(null);
  await unloadSakthaiModel().catch(() => undefined);
  await deleteSakthaiModel("sakthai-0.5b-v9-q4").catch(() => undefined);
  await deleteSakthaiModel("sakthai-0.5b-v9-q8").catch(() => undefined);
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (originalModelsDir === undefined) {
    delete process.env.SAKTHAI_MODELS_DIR;
  } else {
    process.env.SAKTHAI_MODELS_DIR = originalModelsDir;
  }
  if (tempModelsDir) {
    await fsp.rm(tempModelsDir, { recursive: true, force: true }).catch(() => undefined);
  }
});

describe("Local SakThai GGUF runtime lifecycle & download manager", () => {
  it("contains resolved model paths strictly inside the configured models directory", () => {
    const spec = SAKTHAI_MODEL_CATALOG[0];
    const safePath = getModelFilePath(spec);
    assert.ok(safePath.startsWith(tempModelsDir + path.sep));
    assert.equal(path.basename(safePath), spec.fileName);

    const traversalSpec = { ...spec, fileName: "../../etc/passwd" };
    const contained = getModelFilePath(traversalSpec);
    assert.equal(contained, path.join(tempModelsDir, "passwd"));
  });

  it("streams model downloads, updates progress, atomically renames .part, and reports completed", async () => {
    const chunkA = new Uint8Array(64 * 1024).fill(0x41);
    const chunkB = new Uint8Array(64 * 1024).fill(0x42);
    const totalLen = chunkA.length + chunkB.length;

    globalThis.fetch = (async () => {
      let sent = 0;
      const chunks = [chunkA, chunkB];
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent < chunks.length) {
            controller.enqueue(chunks[sent++]);
          } else {
            controller.close();
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "content-length": String(totalLen) },
      });
    }) as typeof fetch;

    const progress = await startSakthaiModelDownload("sakthai-0.5b-v9-q4");
    assert.equal(progress.modelId, "sakthai-0.5b-v9-q4");
    assert.equal(progress.status, "downloading");

    await waitFor(() => progress.status === "completed");
    assert.equal(progress.percent, 100);
    assert.equal(progress.downloadedBytes, totalLen);

    const destPath = getModelFilePath(SAKTHAI_MODEL_CATALOG[0]);
    assert.equal(fs.existsSync(destPath), true);
    assert.equal(fs.existsSync(`${destPath}.part`), false);
    assert.equal(fs.statSync(destPath).size, totalLen);

    // Deleting removes file & clears download state cleanly
    const afterDelete = await deleteSakthaiModel("sakthai-0.5b-v9-q4");
    assert.equal(fs.existsSync(destPath), false);
    const entry = afterDelete.models.find((m) => m.id === "sakthai-0.5b-v9-q4");
    assert.equal(entry?.downloaded, false);
    assert.equal(entry?.download, null);
  });

  it("returns immediate completed state without fetching when weights already exist (>10MB)", async () => {
    const destPath = getModelFilePath(SAKTHAI_MODEL_CATALOG[0]);
    // Allocate a sparse 11MB file instantaneously
    const handle = await fsp.open(destPath, "w");
    await handle.truncate(11 * 1024 * 1024);
    await handle.close();

    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response("should not fetch", { status: 500 });
    }) as typeof fetch;

    const state = await startSakthaiModelDownload("sakthai-0.5b-v9-q4");
    assert.equal(fetchCalled, false);
    assert.equal(state.status, "completed");
    assert.equal(state.percent, 100);
    assert.equal(state.downloadedBytes, 11 * 1024 * 1024);
  });

  it("rejects concurrent downloads with 409 and cancels active downloads with .part cleanup", async () => {
    globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      })) as typeof fetch;

    const first = await startSakthaiModelDownload("sakthai-0.5b-v9-q4");
    assert.equal(first.status, "downloading");

    // Re-requesting the same downloading model returns existing progress state
    const same = await startSakthaiModelDownload("sakthai-0.5b-v9-q4");
    assert.equal(same, first);

    // Starting a second distinct model while first is downloading throws 409
    await assert.rejects(
      () => startSakthaiModelDownload("sakthai-0.5b-v9-q8"),
      /409 Another SakThai model/
    );

    assert.equal(cancelSakthaiModelDownload("sakthai-0.5b-v9-q8"), false);
    assert.equal(cancelSakthaiModelDownload("sakthai-0.5b-v9-q4"), true);

    await waitFor(() => first.status === "cancelled");
    assert.match(first.error ?? "", /cancelled/i);

    const destPath = getModelFilePath(SAKTHAI_MODEL_CATALOG[0]);
    assert.equal(fs.existsSync(`${destPath}.part`), false);
  });

  it("marks download as error when upstream HTTP request fails", async () => {
    globalThis.fetch = (async () => new Response("Unavailable", { status: 503 })) as typeof fetch;

    const state = await startSakthaiModelDownload("sakthai-0.5b-v9-q4");
    await waitFor(() => state.status === "error");
    assert.match(state.error ?? "", /HTTP 503/);
  });

  it("rejects loadSakthaiModel and ensureActiveSakthaiLoaded when weights are absent", async () => {
    await unloadSakthaiModel();
    assert.equal(getActiveSakthaiSpec(), null);

    await assert.rejects(
      () => loadSakthaiModel("sakthai-0.5b-v9-q4"),
      /not downloaded yet/i
    );

    await assert.rejects(
      () => ensureActiveSakthaiLoaded(),
      /No SakThai model is downloaded or loaded yet/i
    );
  });

  it("serializes inference tasks via enqueueInference and recovers after a thrown failure", async () => {
    const order: string[] = [];
    let busyDuringRun = false;

    const p1 = enqueueInference(async () => {
      order.push("t1-start");
      busyDuringRun = getSakthaiRuntimeStatus().busy;
      await new Promise((r) => setTimeout(r, 25));
      order.push("t1-end");
      return "first";
    });

    const p2 = enqueueInference(async () => {
      order.push("t2-fail");
      throw new Error("simulated inference error");
    });

    const p3 = enqueueInference(async () => {
      order.push("t3-ok");
      return "recovered";
    });

    assert.equal(await p1, "first");
    assert.equal(busyDuringRun, true);
    await assert.rejects(() => p2, /simulated inference error/);
    assert.equal(await p3, "recovered");

    assert.deepEqual(order, ["t1-start", "t1-end", "t2-fail", "t3-ok"]);
    assert.equal(getSakthaiRuntimeStatus().busy, false);
  });

  it("loads, auto-loads, switches, streams generateWithSakthai & chatWithSakthai (8-turn window), and disposes sequences even on failure", async () => {
    // Allocate sparse >10MB weight files for two official models
    const modelAPath = getModelFilePath(SAKTHAI_MODEL_CATALOG[0]);
    const modelBPath = getModelFilePath(SAKTHAI_MODEL_CATALOG[1]);
    for (const p of [modelAPath, modelBPath]) {
      const h = await fsp.open(p, "w");
      await h.truncate(11 * 1024 * 1024);
      await h.close();
    }

    let modelDisposeCount = 0;
    let contextDisposeCount = 0;
    let sequenceDisposeCount = 0;
    let lastChatHistoryLength = 0;
    let loadCalls = 0;
    let failNextPrompt = false;

    setSakthaiLlamaEngineHooksForTest({
      getLlama: async () =>
        ({
          loadModel: async () => {
            loadCalls += 1;
            return {
              dispose: async () => {
                modelDisposeCount += 1;
              },
              createContext: async () => ({
                dispose: async () => {
                  contextDisposeCount += 1;
                },
                getSequence: () => ({
                  dispose: () => {
                    sequenceDisposeCount += 1;
                  },
                }),
              }),
            };
          },
        }) as unknown as Awaited<ReturnType<typeof import("node-llama-cpp").getLlama>>,
      createChatSession: () => ({
        setChatHistory(history) {
          lastChatHistoryLength = history.length;
        },
        async prompt(text, options) {
          if (failNextPrompt) {
            throw new Error("Simulated generation abort");
          }
          options.onTextChunk?.("สวัสดี ");
          options.onTextChunk?.("SakThai");
          return `สวัสดี SakThai (${text.slice(0, 12)})`;
        },
      }),
    });

    // 1) ensureActiveSakthaiLoaded auto-loads the recommended 0.5B v9 model on disk
    const loaded = await ensureActiveSakthaiLoaded();
    assert.equal(loaded.spec.id, "sakthai-0.5b-v9-q4");
    assert.equal(loadCalls, 1);

    // 2) Calling loadSakthaiModel for the already-active model is an idempotent cache hit
    const cached = await loadSakthaiModel("sakthai-0.5b-v9-q4");
    assert.equal(cached.activeModelId, "sakthai-0.5b-v9-q4");
    assert.equal(loadCalls, 1);

    // 3) generateWithSakthai streams chunks, computes tokensPerSec, and disposes sequence
    const genTokens: string[] = [];
    const genRes = await generateWithSakthai({
      prompt: "Summarize SakThai GGUF",
      maxTokens: 128,
      temperature: 0.2,
      onToken: (chunk) => genTokens.push(chunk),
    });
    assert.deepEqual(genTokens, ["สวัสดี ", "SakThai"]);
    assert.equal(genRes.modelId, "sakthai-0.5b-v9-q4");
    assert.ok(genRes.tokensGenerated >= 2);
    assert.ok(genRes.tokensPerSec > 0);
    assert.equal(sequenceDisposeCount, 1);

    // 4) chatWithSakthai slices history to last 8 turns (+ 1 system prompt = 9 entries)
    const longHistory = Array.from({ length: 12 }, (_, idx) => ({
      role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `turn-${idx}`,
    }));
    const chatTokens: string[] = [];
    const chatRes = await chatWithSakthai({
      systemPrompt: "House of Sak",
      history: longHistory,
      message: "ทดสอบการสนทนา",
      onToken: (chunk) => chatTokens.push(chunk),
    });
    assert.equal(lastChatHistoryLength, 9);
    assert.deepEqual(chatTokens, ["สวัสดี ", "SakThai"]);
    assert.equal(chatRes.modelId, "sakthai-0.5b-v9-q4");
    assert.equal(sequenceDisposeCount, 2);

    // 5) Prompt failure still disposes sequence cleanly in finally
    failNextPrompt = true;
    await assert.rejects(
      () => generateWithSakthai({ prompt: "trigger error" }),
      /Simulated generation abort/
    );
    assert.equal(sequenceDisposeCount, 3);
    failNextPrompt = false;

    // 6) Switching to second model disposes previous context & model
    const switched = await loadSakthaiModel("sakthai-0.5b-v9-q8");
    assert.equal(switched.activeModelId, "sakthai-0.5b-v9-q8");
    assert.equal(modelDisposeCount, 1);
    assert.equal(contextDisposeCount, 1);

    // 7) Deleting the actively loaded model unloads it first and clears activeModelId
    const afterDelete = await deleteSakthaiModel("sakthai-0.5b-v9-q8");
    assert.equal(afterDelete.activeModelId, null);
    assert.equal(modelDisposeCount, 2);
    assert.equal(contextDisposeCount, 2);
  });

  it("propagates AbortSignal mid-generation and disposes sequences cleanly for both generateWithSakthai and chatWithSakthai", async () => {
    const modelPath = getModelFilePath(SAKTHAI_MODEL_CATALOG[0]);
    const h = await fsp.open(modelPath, "w");
    await h.truncate(11 * 1024 * 1024);
    await h.close();

    let disposed = 0;
    let receivedAbortSignal = 0;

    setSakthaiLlamaEngineHooksForTest({
      getLlama: async () =>
        ({
          loadModel: async () => ({
            dispose: async () => {},
            createContext: async () => ({
              dispose: async () => {},
              getSequence: () => ({
                dispose: () => {
                  disposed += 1;
                },
              }),
            }),
          }),
        }) as unknown as Awaited<ReturnType<typeof import("node-llama-cpp").getLlama>>,
      createChatSession: () => ({
        setChatHistory() {},
        async prompt(_text, options) {
          if (options.signal) {
            receivedAbortSignal += 1;
          }
          options.onTextChunk?.("partial");
          if (options.signal?.aborted) {
            throw new DOMException("Generation aborted", "AbortError");
          }
          return await new Promise<string>((_resolve, reject) => {
            options.signal?.addEventListener("abort", () => {
              reject(new DOMException("Generation aborted mid-stream", "AbortError"));
            });
          });
        },
      }),
    });

    await loadSakthaiModel("sakthai-0.5b-v9-q4");

    // 1) Pre-aborted signal on generateWithSakthai
    const ctrl1 = new AbortController();
    ctrl1.abort();
    await assert.rejects(
      () => generateWithSakthai({ prompt: "Cancel immediately", signal: ctrl1.signal }),
      /Generation aborted/
    );
    assert.equal(disposed, 1);

    // 2) Mid-stream abort on chatWithSakthai
    const ctrl2 = new AbortController();
    const tokens: string[] = [];
    const chatPromise = chatWithSakthai({
      systemPrompt: "House of Sak",
      history: [{ role: "user", content: "hi" }],
      message: "Stream until abort",
      signal: ctrl2.signal,
      onToken: (tok) => {
        tokens.push(tok);
        setTimeout(() => ctrl2.abort(), 5);
      },
    });
    await assert.rejects(() => chatPromise, /Generation aborted mid-stream/);
    assert.deepEqual(tokens, ["partial"]);
    assert.equal(receivedAbortSignal, 2);
    assert.equal(disposed, 2);
  });

  it("marks download as error when upstream returns HTTP 200 with no response body", async () => {
    globalThis.fetch = (async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers(),
        body: null,
      }) as unknown as Response) as typeof fetch;

    const state = await startSakthaiModelDownload("sakthai-0.5b-v9-q4");
    await waitFor(() => state.status === "error");
    assert.match(state.error ?? "", /empty response body|HTTP 200/i);
  });

  it("cleans up partial .part file when download stream errors mid-transfer", async () => {
    const targetSpec = SAKTHAI_MODEL_CATALOG[0];
    const partPath = `${getModelFilePath(targetSpec)}.part`;

    const failingStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(1024));
      },
      pull(controller) {
        controller.error(new Error("Simulated TCP stream reset"));
      },
    });

    globalThis.fetch = (async () =>
      new Response(failingStream, {
        status: 200,
        headers: { "Content-Length": "4096" },
      })) as typeof fetch;

    const state = await startSakthaiModelDownload(targetSpec.id);
    await waitFor(() => state.status === "error");
    assert.match(state.error ?? "", /Simulated TCP stream reset|aborted/i);
    assert.equal(fs.existsSync(partPath), false);
  });

  it("verifies streaming SHA-256 digest (case-insensitive) when spec.sha256 is configured", async () => {
    const targetSpec = SAKTHAI_MODEL_CATALOG[0];
    const originalSha256 = targetSpec.sha256;
    const chunkA = new Uint8Array(32 * 1024).fill(0x53);
    const chunkB = new Uint8Array(32 * 1024).fill(0x4b);
    const expectedHexUpper = createHash("sha256")
      .update(chunkA)
      .update(chunkB)
      .digest("hex")
      .toUpperCase();

    targetSpec.sha256 = expectedHexUpper;
    try {
      globalThis.fetch = (async () => {
        const chunks = [chunkA, chunkB];
        let idx = 0;
        const stream = new ReadableStream<Uint8Array>({
          pull(controller) {
            if (idx < chunks.length) {
              controller.enqueue(chunks[idx++]);
            } else {
              controller.close();
            }
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "content-length": String(chunkA.length + chunkB.length) },
        });
      }) as typeof fetch;

      const state = await startSakthaiModelDownload(targetSpec.id);
      await waitFor(() => state.status === "completed");

      const destPath = getModelFilePath(targetSpec);
      assert.equal(fs.existsSync(destPath), true);
      assert.equal(fs.existsSync(`${destPath}.part`), false);
      assert.equal(fs.statSync(destPath).size, chunkA.length + chunkB.length);
    } finally {
      if (originalSha256 === undefined) {
        delete targetSpec.sha256;
      } else {
        targetSpec.sha256 = originalSha256;
      }
    }
  });

  it("rejects tampered GGUF download on SHA-256 mismatch, deletes .part, and never creates .gguf", async () => {
    const targetSpec = SAKTHAI_MODEL_CATALOG[0];
    const originalSha256 = targetSpec.sha256;
    const tamperedPayload = new Uint8Array(48 * 1024).fill(0xde);
    const expectedDifferentDigest = createHash("sha256")
      .update(new Uint8Array(48 * 1024).fill(0xaa))
      .digest("hex");

    targetSpec.sha256 = expectedDifferentDigest;
    try {
      globalThis.fetch = (async () => {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(tamperedPayload);
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "content-length": String(tamperedPayload.length) },
        });
      }) as typeof fetch;

      const state = await startSakthaiModelDownload(targetSpec.id);
      await waitFor(() => state.status === "error");

      const destPath = getModelFilePath(targetSpec);
      assert.match(state.error ?? "", /SHA-256 integrity mismatch/i);
      assert.equal(fs.existsSync(`${destPath}.part`), false);
      assert.equal(fs.existsSync(destPath), false);
    } finally {
      if (originalSha256 === undefined) {
        delete targetSpec.sha256;
      } else {
        targetSpec.sha256 = originalSha256;
      }
    }
  });
});

