import { Injectable } from "@angular/core";
import { studioApi } from "../../services/studioApi";
import type { RepoKind } from "../../types/studio";

@Injectable({
  providedIn: "root",
})
export class StudioApiService {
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
}
