import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { SAKTHAI_MODEL_CATALOG } from "../server/pipelines/sakthaiCatalog.ts";
import {
  cancelSakthaiModelDownload,
  deleteSakthaiModel,
  enqueueInference,
  ensureActiveSakthaiLoaded,
  getActiveSakthaiSpec,
  getModelFilePath,
  getSakthaiRuntimeStatus,
  loadSakthaiModel,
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
});
