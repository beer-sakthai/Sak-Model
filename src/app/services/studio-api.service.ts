import { Injectable, computed, signal } from "@angular/core";
import { studioApi } from "../../services/studioApi";
import type { RepoKind, SakthaiRuntimeStatus } from "../../types/studio";

@Injectable({
  providedIn: "root",
})
export class StudioApiService {
  readonly runtimeStatus = signal<SakthaiRuntimeStatus | null>(null);
  readonly runtimeLoading = signal(false);
  readonly runtimeError = signal<string | null>(null);

  readonly activeSakthaiModel = computed(() => {
    const st = this.runtimeStatus();
    if (!st?.activeModelId) return null;
    return st.models.find((m) => m.id === st.activeModelId) ?? null;
  });

  readonly hasDownloadingModel = computed(() =>
    (this.runtimeStatus()?.models ?? []).some((m) => m.download?.status === "downloading")
  );

  private pollTimer: ReturnType<typeof setInterval> | null = null;

  async refreshRuntimeStatus(silent = false): Promise<SakthaiRuntimeStatus | null> {
    if (!silent) {
      this.runtimeLoading.set(true);
    }
    try {
      const status = await studioApi.getSakthaiStatus();
      this.runtimeStatus.set(status);
      this.runtimeError.set(null);
      this.syncDownloadPolling(status);
      return status;
    } catch (err) {
      this.runtimeError.set(
        err instanceof Error ? err.message : "Could not reach local SakThai runtime."
      );
      return null;
    } finally {
      if (!silent) {
        this.runtimeLoading.set(false);
      }
    }
  }

  private syncDownloadPolling(status: SakthaiRuntimeStatus): void {
    const downloading = status.models.some((m) => m.download?.status === "downloading");
    if (downloading && !this.pollTimer) {
      this.pollTimer = setInterval(() => {
        void this.refreshRuntimeStatus(true);
      }, 900);
    } else if (!downloading && this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async downloadSakthaiModel(modelId: string) {
    const progress = await studioApi.downloadSakthaiModel(modelId);
    await this.refreshRuntimeStatus(true);
    return progress;
  }

  async cancelSakthaiDownload(modelId: string) {
    const res = await studioApi.cancelSakthaiDownload(modelId);
    await this.refreshRuntimeStatus(true);
    return res;
  }

  async loadSakthaiModel(modelId: string) {
    const status = await studioApi.loadSakthaiModel(modelId);
    this.runtimeStatus.set(status);
    return status;
  }

  async unloadSakthaiModel() {
    const status = await studioApi.unloadSakthaiModel();
    this.runtimeStatus.set(status);
    return status;
  }

  async deleteSakthaiModel(modelId: string) {
    const status = await studioApi.deleteSakthaiModel(modelId);
    this.runtimeStatus.set(status);
    return status;
  }

  chatWithSakthai(payload: Parameters<typeof studioApi.chatWithSakthai>[0]) {
    return studioApi.chatWithSakthai(payload);
  }

  streamSakthaiChat(
    payload: Parameters<typeof studioApi.streamSakthaiChat>[0],
    handlers: Parameters<typeof studioApi.streamSakthaiChat>[1]
  ) {
    return studioApi.streamSakthaiChat(payload, handlers);
  }

  getHubProfile(author: string, options?: { refresh?: boolean; signal?: AbortSignal }) {
    return studioApi.getHubProfile(author, options);
  }

  getHubReadme(kind: RepoKind, id: string, signal?: AbortSignal) {
    return studioApi.getHubReadme(kind, id, signal);
  }

  compareModels(
    models: Array<{ id: string; group: "sakthai" | "baseline" }>,
    signal?: AbortSignal
  ) {
    return studioApi.compareModels(models, signal);
  }

  semanticSearch(payload: Parameters<typeof studioApi.semanticSearch>[0]) {
    return studioApi.semanticSearch(payload);
  }

  generateLayers(payload: Parameters<typeof studioApi.generateLayers>[0]) {
    return studioApi.generateLayers(payload);
  }

  analyzeDocument(formData: FormData) {
    return studioApi.analyzeDocument(formData);
  }

  evaluateDecisions(payload: Parameters<typeof studioApi.evaluateDecisions>[0]) {
    return studioApi.evaluateDecisions(payload);
  }

  runDeepReasoning(payload: Parameters<typeof studioApi.runDeepReasoning>[0]) {
    return studioApi.runDeepReasoning(payload);
  }

  evaluateBenchmarkModels(models: Parameters<typeof studioApi.evaluateBenchmarkModels>[0]) {
    return studioApi.evaluateBenchmarkModels(models);
  }

  evaluateHeadToHead(payload: Parameters<typeof studioApi.evaluateHeadToHead>[0]) {
    return studioApi.evaluateHeadToHead(payload);
  }

  runHouseOfSakBenchmark(payload: Parameters<typeof studioApi.runHouseOfSakBenchmark>[0]) {
    return studioApi.runHouseOfSakBenchmark(payload);
  }

  streamHouseOfSakBenchmark(
    payload: Parameters<typeof studioApi.streamHouseOfSakBenchmark>[0],
    handlers: Parameters<typeof studioApi.streamHouseOfSakBenchmark>[1]
  ) {
    return studioApi.streamHouseOfSakBenchmark(payload, handlers);
  }
}
