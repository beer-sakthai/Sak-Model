import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { createApp } from "../server.ts";
import { MetallicAudioService } from "../src/app/services/metallic-audio.service";
import { StudioApiService } from "../src/app/services/studio-api.service";
import type { SakthaiRuntimeStatus } from "../src/types/studio";

const originalFetch = globalThis.fetch;
const originalModelsDir = process.env.SAKTHAI_MODELS_DIR;

describe("Express error/legacy/SSE branches & stateful Angular services", () => {
  let serverUrl = "";
  let closeServer: () => Promise<void> = async () => undefined;
  let tempDir = "";

  before(async () => {
    tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "sakthai-branches-test-"));
    process.env.SAKTHAI_MODELS_DIR = tempDir;

    const app = await createApp({ serveFrontend: false });
    await new Promise<void>((resolve) => {
      const srv = app.listen(0, "127.0.0.1", () => {
        const addr = srv.address() as AddressInfo;
        serverUrl = `http://127.0.0.1:${addr.port}`;
        closeServer = () => new Promise<void>((r) => srv.close(() => r()));
        resolve();
      });
    });
  });

  after(async () => {
    await closeServer();
    if (originalModelsDir === undefined) {
      delete process.env.SAKTHAI_MODELS_DIR;
    } else {
      process.env.SAKTHAI_MODELS_DIR = originalModelsDir;
    }
    if (tempDir) {
      await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("emits Deprecation and Link headers on legacy v1 endpoints for semantic search and benchmarks", async () => {
    const semRes = await fetch(`${serverUrl}/api/embeddings/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "sakthai gguf",
        items: [{ id: "m1", title: "SakThai 0.5B", text: "Local GGUF bilingual model" }],
      }),
    });
    assert.equal(semRes.status, 200);
    assert.equal(semRes.headers.get("deprecation"), "true");
    assert.match(semRes.headers.get("link") ?? "", /\/api\/v2\/search\/semantic/);

    const h2hRes = await fetch(`${serverUrl}/api/benchmark/head-to-head`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "สวัสดี ช่วยจัดตารางงาน",
        sakthaiModel: "SakThai 0.5B",
        sakthaiOutput: 'จัดตารางให้ครับ <tool_call>{"name":"schedule","arguments":{}}</tool_call>',
        baselineModel: "Qwen2.5-3B",
        baselineOutput: "Sure, here is a schedule.",
      }),
    });
    assert.equal(h2hRes.status, 200);
    assert.equal(h2hRes.headers.get("deprecation"), "true");
    assert.match(h2hRes.headers.get("link") ?? "", /\/api\/v2\/benchmarks\/head-to-head/);
  });

  it("emits structured SSE error frames when live GGUF chat or benchmark streams run without a downloaded model", async () => {
    const chatStreamRes = await fetch(`${serverUrl}/api/v2/sakthai/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello SakThai", persona: "dream", history: [] }),
    });
    assert.equal(chatStreamRes.status, 200);
    assert.match(chatStreamRes.headers.get("content-type") ?? "", /text\/event-stream/);
    const chatText = await chatStreamRes.text();
    assert.ok(chatText.includes("event: error"));
    assert.ok(chatText.includes("No SakThai model is downloaded"));

    const benchStreamRes = await fetch(`${serverUrl}/api/v2/benchmarks/house-of-sak/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        baselineModel: "Qwen/Qwen2.5-3B-Instruct",
        executeLiveSakthai: true,
        testCases: [
          {
            id: "live-1",
            agent: "dream",
            title: "Live test",
            language: "English",
            prompt: "Plan dream",
            expectedTool: "record_dream",
            sakthaiResponse: "",
            baselineResponse: "Baseline plan",
          },
        ],
      }),
    });
    assert.equal(benchStreamRes.status, 200);
    const benchText = await benchStreamRes.text();
    assert.ok(benchText.includes("event: log"));
    assert.ok(benchText.includes("event: error"));
  });

  it("handles sakthai runtime control routes, multipart empty document rejection, and unloaded model errors", async () => {
    const cancelRes = await fetch(`${serverUrl}/api/v2/sakthai/download/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelId: "sakthai-0.5b-v9-q4" }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelJson = (await cancelRes.json()) as { data: { cancelled: boolean } };
    assert.equal(cancelJson.data.cancelled, false);

    const unloadRes = await fetch(`${serverUrl}/api/v2/sakthai/unload`, {
      method: "POST",
    });
    assert.equal(unloadRes.status, 200);

    const delValid = await fetch(`${serverUrl}/api/v2/sakthai/models/sakthai-0.5b-v9-q4`, {
      method: "DELETE",
    });
    assert.equal(delValid.status, 200);

    const delInvalid = await fetch(`${serverUrl}/api/v2/sakthai/models/unauthorized-model`, {
      method: "DELETE",
    });
    assert.equal(delInvalid.status, 400);

    // Multipart document upload without file or text -> 400
    const emptyForm = new FormData();
    emptyForm.append("mode", "summary");
    const docRes = await fetch(`${serverUrl}/api/v2/studio/documents`, {
      method: "POST",
      body: emptyForm,
    });
    assert.equal(docRes.status, 400);

    // Unloaded GGUF model returns clean JSON error without stack trace on studio endpoints
    const layersRes = await fetch(`${serverUrl}/api/v2/studio/layers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "House of Sak mesh" }),
    });
    assert.ok(layersRes.status >= 400);
    const layersJson = (await layersRes.json()) as { error: string };
    assert.match(layersJson.error, /No SakThai model is downloaded/i);
  });

  it("manages background loop playback, autoplay unlock, localStorage persistence, and teardown in MetallicAudioService", async () => {
    const storage = new Map<string, string>();
    const listeners = new Map<string, Set<(ev: unknown) => void>>();
    let playShouldReject = true;
    let playCalls = 0;
    let pauseCalls = 0;

    class MockAudio {
      src: string;
      loop = false;
      preload = "";
      volume = 1;
      paused = true;
      private readonly evMap = new Map<string, Array<() => void>>();

      constructor(src: string) {
        this.src = src;
      }

      addEventListener(name: string, fn: () => void) {
        const list = this.evMap.get(name) ?? [];
        list.push(fn);
        this.evMap.set(name, list);
      }

      play() {
        playCalls += 1;
        if (playShouldReject) {
          return Promise.reject(new Error("Autoplay blocked"));
        }
        this.paused = false;
        for (const fn of this.evMap.get("play") ?? []) fn();
        return Promise.resolve();
      }

      pause() {
        pauseCalls += 1;
        this.paused = true;
        for (const fn of this.evMap.get("pause") ?? []) fn();
      }
    }

    const prevWindow = (globalThis as Record<string, unknown>).window;
    const prevAudio = (globalThis as Record<string, unknown>).Audio;

    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
      },
      addEventListener: (evt: string, fn: (e: unknown) => void) => {
        const set = listeners.get(evt) ?? new Set();
        set.add(fn);
        listeners.set(evt, set);
      },
      removeEventListener: (evt: string, fn: (e: unknown) => void) => {
        listeners.get(evt)?.delete(fn);
      },
    };
    (globalThis as Record<string, unknown>).Audio = MockAudio;

    try {
      const svc = new MetallicAudioService();
      assert.equal(svc.enabled(), true);

      // Initial startup attempts autoplay, fails gracefully, and arms unlock listeners
      const cleanup = svc.installGlobalButtonFeedback();
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(svc.awaitingInteraction(), true);
      assert.equal(svc.isPlaying(), false);
      assert.ok((listeners.get("pointerdown")?.size ?? 0) === 1);

      // First gesture unlocks background music loop
      playShouldReject = false;
      for (const fn of listeners.get("pointerdown") ?? []) {
        fn({ target: null });
      }
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(svc.isPlaying(), true);
      assert.equal(svc.awaitingInteraction(), false);
      assert.equal(listeners.get("pointerdown")?.size ?? 0, 0);

      // Setting volume to 0 auto-mutes and pauses
      svc.setAmbientVolume(0);
      assert.equal(svc.enabled(), false);
      assert.equal(svc.cycleAudioMuted(), true);
      assert.equal(storage.get("sakthai_bg_music_enabled_v1"), "false");
      assert.ok(pauseCalls >= 1);

      // Raising volume restores playback cleanly
      svc.setAmbientVolume(0.45);
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(svc.enabled(), true);
      assert.equal(svc.ambientVolume(), 0.45);
      assert.equal(svc.isPlaying(), true);

      // UI sound effect methods remain silent no-ops (no extra Audio calls)
      const callsBefore = playCalls;
      svc.playClick();
      svc.playTabSwitch();
      svc.playStageTransition("dream", "hope");
      svc.playStageChime("care");
      svc.playBenchmarkComplete(true);
      svc.playError();
      assert.equal(playCalls, callsBefore);
      assert.equal(svc.currentAmbientStage(), "care");

      // Teardown cleans up playback cleanly
      cleanup();
      svc.ngOnDestroy();
      assert.equal(svc.isPlaying(), false);
    } finally {
      if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = prevWindow;
      if (prevAudio === undefined) delete (globalThis as Record<string, unknown>).Audio;
      else (globalThis as Record<string, unknown>).Audio = prevAudio;
    }
  });

  it("tracks runtime status, error state, and download polling lifecycle in StudioApiService", async () => {
    const baseStatus: SakthaiRuntimeStatus = {
      engine: "node-llama-cpp",
      policy: "sakthai-only-local-zero-key",
      modelsDir: "sakthai-gguf-cache",
      activeModelId: "sakthai-0.5b-v9-q4",
      activeModelName: "SakThai Context 0.5B v9 (Q4_K_M)",
      activeRepoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      loadingModelId: null,
      busy: false,
      system: { cpuCores: 4, freeMemGb: 8, totalMemGb: 16 },
      models: [
        {
          id: "sakthai-0.5b-v9-q4",
          name: "SakThai Context 0.5B v9 (Q4_K_M)",
          repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          fileName: "sakthai-0.5b-v9-Q4_K_M.gguf",
          quantization: "Q4_K_M",
          parameters: "0.5B",
          sizeBytes: 397800000,
          recommendedContext: 2048,
          ramRequiredGb: 0.9,
          specialty: "Fast Edge",
          description: "Fastest SakThai release",
          recommended: true,
          downloadUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          downloaded: false,
          localSizeBytes: 0,
          active: true,
          download: {
            modelId: "sakthai-0.5b-v9-q4",
            status: "downloading",
            downloadedBytes: 1000,
            totalBytes: 2000,
            percent: 50,
            speedMbps: 12,
            startedAt: "2026-12-30T00:00:00.000Z",
          },
        },
      ],
    };

    let pollCount = 0;
    globalThis.fetch = (async () => {
      pollCount += 1;
      const status: SakthaiRuntimeStatus =
        pollCount === 1
          ? baseStatus
          : {
              ...baseStatus,
              models: [{ ...baseStatus.models[0], downloaded: true, download: null }],
            };
      return new Response(
        JSON.stringify({ schemaVersion: "2.0", source: "sakthai-local-runtime", fetchedAt: "", data: status }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const svc = new StudioApiService();
    const first = await svc.refreshRuntimeStatus();
    assert.ok(first);
    assert.equal(svc.activeSakthaiModel()?.id, "sakthai-0.5b-v9-q4");
    assert.equal(svc.hasDownloadingModel(), true);

    // Second refresh completes download and clears the polling interval
    await svc.refreshRuntimeStatus(true);
    assert.equal(svc.hasDownloadingModel(), false);

    // Network failure populates runtimeError cleanly without throwing
    globalThis.fetch = (async () => {
      throw new Error("Local server unreachable");
    }) as typeof fetch;
    const failed = await svc.refreshRuntimeStatus();
    assert.equal(failed, null);
    assert.equal(svc.runtimeError(), "Local server unreachable");
    assert.equal(svc.runtimeLoading(), false);
  });
});
