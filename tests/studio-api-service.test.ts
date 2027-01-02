import "@angular/compiler";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { StudioApiService } from "../src/app/services/studio-api.service";
import { studioApi } from "../src/services/studioApi";
import type { SakthaiRuntimeStatus } from "../src/types/studio";

function makeStatus(overrides?: Partial<SakthaiRuntimeStatus>): SakthaiRuntimeStatus {
  return {
    engine: "node-llama-cpp",
    policy: "sakthai-only-local-zero-key",
    modelsDir: "/tmp/models",
    activeModelId: null,
    activeModelName: null,
    activeRepoId: null,
    loadingModelId: null,
    busy: false,
    system: {
      cpuCores: 8,
      freeMemGb: 8,
      totalMemGb: 16,
    },
    models: [
      {
        id: "sakthai-0.5b-v9-q4",
        name: "SakThai 0.5B v9",
        repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        fileName: "sakthai-0.5b.gguf",
        quantization: "Q4_K_M",
        parameters: "0.5B",
        sizeBytes: 390_000_000,
        recommendedContext: 4096,
        ramRequiredGb: 1.0,
        specialty: "Fast Thai/EN Tool Calling",
        description: "Edge model",
        recommended: true,
        downloadUrl: "https://huggingface.co/example",
        repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        downloaded: true,
        localSizeBytes: 390_000_000,
        active: false,
        download: null,
      },
    ],
    ...overrides,
  };
}

const originalMethods = { ...studioApi };

afterEach(() => {
  Object.assign(studioApi, originalMethods);
});

describe("StudioApiService reactive runtime signals, polling & API delegation", () => {
  it("tracks runtime status, active model computed signal, error state, and download polling lifecycle", async () => {
    const downloadingStatus = makeStatus({
      models: [
        {
          ...makeStatus().models[0],
          downloaded: false,
          download: {
            modelId: "sakthai-0.5b-v9-q4",
            status: "downloading",
            downloadedBytes: 50,
            totalBytes: 100,
            percent: 50,
            speedMbps: 12.5,
            startedAt: new Date().toISOString(),
          },
        },
      ],
    });
    const completedStatus = makeStatus({
      activeModelId: "sakthai-0.5b-v9-q4",
      activeModelName: "SakThai 0.5B v9",
      activeRepoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      models: [{ ...makeStatus().models[0], active: true }],
    });

    let callCount = 0;
    (studioApi as Record<string, unknown>).getSakthaiStatus = async () => {
      callCount += 1;
      return callCount === 1 ? downloadingStatus : completedStatus;
    };

    const svc = new StudioApiService();
    const first = await svc.refreshRuntimeStatus(false);
    assert.equal(first?.models[0].download?.status, "downloading");
    assert.equal(svc.runtimeLoading(), false);
    assert.equal(svc.runtimeError(), null);
    assert.equal(svc.hasDownloadingModel(), true);
    assert.equal(svc.activeSakthaiModel(), null);

    // Next refresh clears download polling and resolves activeSakthaiModel
    await svc.refreshRuntimeStatus(true);
    assert.equal(svc.hasDownloadingModel(), false);
    assert.equal(svc.activeSakthaiModel()?.id, "sakthai-0.5b-v9-q4");

    // Failure sets runtimeError cleanly and returns null
    (studioApi as Record<string, unknown>).getSakthaiStatus = async () => {
      throw new Error("Offline runtime");
    };
    const failed = await svc.refreshRuntimeStatus(false);
    assert.equal(failed, null);
    assert.equal(svc.runtimeError(), "Offline runtime");
    assert.equal(svc.runtimeLoading(), false);
  });

  it("delegates model lifecycle mutations and studio API calls cleanly", async () => {
    const loaded = makeStatus({ activeModelId: "sakthai-0.5b-v9-q4" });
    const unloaded = makeStatus({ activeModelId: null });
    const calls: string[] = [];

    const stubMap: Record<string, (...args: unknown[]) => unknown> = {
      getSakthaiStatus: async () => unloaded,
      downloadSakthaiModel: async (id) => {
        calls.push(`download:${String(id)}`);
        return {
          modelId: id,
          status: "downloading",
          downloadedBytes: 0,
          totalBytes: 100,
          percent: 0,
          speedMbps: 1,
          startedAt: new Date().toISOString(),
        };
      },
      cancelSakthaiDownload: async (id) => {
        calls.push(`cancel:${String(id)}`);
        return { cancelled: true };
      },
      loadSakthaiModel: async (id) => {
        calls.push(`load:${String(id)}`);
        return loaded;
      },
      unloadSakthaiModel: async () => {
        calls.push("unload");
        return unloaded;
      },
      deleteSakthaiModel: async (id) => {
        calls.push(`delete:${String(id)}`);
        return unloaded;
      },
      chatWithSakthai: async () => {
        calls.push("chat");
        return { reply: "ok" };
      },
      streamSakthaiChat: async () => {
        calls.push("streamChat");
      },
      getHubProfile: async () => {
        calls.push("profile");
        return {};
      },
      getHubReadme: async () => {
        calls.push("readme");
        return {};
      },
      compareModels: async () => {
        calls.push("compare");
        return {};
      },
      semanticSearch: async () => {
        calls.push("search");
        return {};
      },
      generateLayers: async () => {
        calls.push("layers");
        return {};
      },
      analyzeDocument: async () => {
        calls.push("doc");
        return {};
      },
      evaluateDecisions: async () => {
        calls.push("decisions");
        return {};
      },
      runDeepReasoning: async () => {
        calls.push("reasoning");
        return {};
      },
      evaluateBenchmarkModels: async () => {
        calls.push("benchEval");
        return {};
      },
      evaluateHeadToHead: async () => {
        calls.push("h2h");
        return {};
      },
      runHouseOfSakBenchmark: async () => {
        calls.push("hosBench");
        return {};
      },
      streamHouseOfSakBenchmark: async () => {
        calls.push("hosStream");
        return {};
      },
    };
    Object.assign(studioApi, stubMap);

    const svc = new StudioApiService();
    await svc.downloadSakthaiModel("sakthai-0.5b-v9-q4");
    await svc.cancelSakthaiDownload("sakthai-0.5b-v9-q4");
    await svc.loadSakthaiModel("sakthai-0.5b-v9-q4");
    assert.equal(svc.runtimeStatus()?.activeModelId, "sakthai-0.5b-v9-q4");

    await svc.unloadSakthaiModel();
    assert.equal(svc.runtimeStatus()?.activeModelId, null);

    await svc.deleteSakthaiModel("sakthai-0.5b-v9-q4");
    await svc.chatWithSakthai({ message: "hi", persona: "core", history: [] });
    await svc.streamSakthaiChat({ message: "hi", persona: "core", history: [] }, { onToken: () => {} });
    await svc.getHubProfile("Nanthasit");
    await svc.getHubReadme("model", "Nanthasit/sakthai");
    await svc.compareModels([{ id: "Nanthasit/sakthai", group: "sakthai" }]);
    await svc.semanticSearch({ query: "q", items: [] });
    await svc.generateLayers({ prompt: "p", mode: "svg_layering", aspectRatio: "16:9" });
    await svc.analyzeDocument(new FormData());
    await svc.evaluateDecisions({ inputText: "t", questions: {} });
    await svc.runDeepReasoning({ prompt: "p" });
    await svc.evaluateBenchmarkModels([]);
    await svc.evaluateHeadToHead({
      prompt: "p",
      sakthaiModel: "Nanthasit/sakthai",
      sakthaiOutput: "a",
      baselineModel: "Qwen/Qwen2.5-3B-Instruct",
      baselineOutput: "b",
    });
    await svc.runHouseOfSakBenchmark({
      sakthaiModel: "Nanthasit/sakthai",
      baselineModel: "Qwen/Qwen2.5-3B-Instruct",
      testCases: [],
    });
    await svc.streamHouseOfSakBenchmark(
      {
        sakthaiModel: "Nanthasit/sakthai",
        baselineModel: "Qwen/Qwen2.5-3B-Instruct",
        testCases: [],
      },
      { onLog: () => {} }
    );

    assert.equal(calls.length, 19);
  });

  it("polls runtime status periodically while a download is active and stops once complete", async () => {
    let pollCalls = 0;
    const downloadingStatus = {
      engine: "node-llama-cpp",
      policy: "sakthai-only-local-zero-key",
      modelsDir: "/tmp/models",
      activeModelId: null,
      loadingModelId: null,
      busy: false,
      models: [
        {
          id: "sakthai-0.5b-v9-q4",
          name: "SakThai 0.5B",
          repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          fileName: "sakthai-0.5b-v9-Q4_K_M.gguf",
          quantization: "Q4_K_M",
          parameters: "0.5B",
          sizeBytes: 1000,
          recommendedContext: 2048,
          ramRequiredGb: 0.9,
          specialty: "Fast",
          description: "Fast",
          recommended: true,
          downloadUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          repoUrl: "https://huggingface.co/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          downloaded: false,
          downloadedBytes: 250,
          active: false,
          loading: false,
          download: {
            modelId: "sakthai-0.5b-v9-q4",
            status: "downloading" as const,
            downloadedBytes: 250,
            totalBytes: 1000,
            percent: 25,
            speedMbps: 5,
            error: null,
          },
        },
      ],
    };

    Object.assign(studioApi, {
      getSakthaiStatus: async () => {
        pollCalls += 1;
        if (pollCalls >= 2) {
          return {
            ...downloadingStatus,
            models: [{ ...downloadingStatus.models[0], downloaded: true, download: null }],
          };
        }
        return downloadingStatus;
      },
    });

    const svc = new StudioApiService();
    await svc.refreshRuntimeStatus(false);
    assert.equal(pollCalls, 1);

    // Wait for one 900ms poll interval tick to fire and automatically stop polling
    await new Promise((resolve) => setTimeout(resolve, 1050));
    assert.equal(pollCalls, 2);
    assert.equal(svc.runtimeStatus()?.models[0].downloaded, true);
  });
});
