export type RepoKind = "model" | "dataset" | "space";

export interface HfRepo {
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

export interface HfProfileData {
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
  repos: HfRepo[];
  syncedAt: string;
}

export interface SakthaiDownloadProgress {
  modelId: string;
  status: "downloading" | "completed" | "error" | "cancelled";
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  speedMbps: number;
  startedAt: string;
  error?: string;
}

export interface SakthaiModelRuntimeEntry {
  id: string;
  name: string;
  repoId: string;
  fileName: string;
  quantization: string;
  parameters: string;
  sizeBytes: number;
  recommendedContext: number;
  ramRequiredGb: number;
  specialty: string;
  description: string;
  recommended: boolean;
  downloadUrl: string;
  repoUrl: string;
  downloaded: boolean;
  localSizeBytes: number;
  active: boolean;
  download: SakthaiDownloadProgress | null;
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

export interface SakthaiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  persona?: string;
  modelName?: string;
  latencyMs?: number;
  tokensPerSec?: number;
  timestamp: string;
}

export interface SemanticMatchResult {
  id: string;
  title: string;
  similarity: number;
}

export interface StructuredDocExtraction {
  title: string;
  documentType: string;
  executiveSummary: string;
  keyPoints: string[];
  extractedMetrics: Array<{
    label: string;
    value: string;
    context?: string;
  }>;
  entities: string[];
  openQuestions?: string[];
}

export type DecisionAnswer =
  | {
      type: "noul";
      noul: number;
      confidence: number;
    }
  | {
      type: "choice";
      choice: string;
      probabilities: Record<string, number>;
      confidence: number;
    }
  | {
      type: "score";
      score: number;
      legend: Record<string, string>;
      probabilities: Record<string, number>;
      confidence: number;
    };

export type StudioTab =
  | "chat"
  | "engine"
  | "agentbench"
  | "repositories"
  | "tools"
  | "layers"
  | "documents"
  | "decisions"
  | "reasoning";

export type HouseOfSakAgentId =
  | "dream"
  | "hope"
  | "care"
  | "joy"
  | "trust"
  | "growth";

export interface HouseOfSakTestCase {
  id: string;
  agent: HouseOfSakAgentId;
  title: string;
  language: "Thai/EN" | "Thai" | "English";
  prompt: string;
  expectedTool: string;
  sakthaiResponse: string;
  baselineResponse: string;
  sakthaiLocalLatencyMs?: number | null;
  baselineLocalLatencyMs?: number | null;
}

export interface HouseOfSakCaseMetric {
  caseId: string;
  agent: HouseOfSakAgentId;
  title: string;
  language: string;
  generatedSakthaiResponse?: string;
  sakthai: {
    routingAccuracy: number;
    predictedAgent: string;
    toolValidity: number;
    empathyFidelity: number;
    conciseness: number;
    overallAccuracy: number;
    evalLatencyMs: number;
    effectiveLatencyMs: number;
    passed: boolean;
  };
  baseline: {
    routingAccuracy: number;
    predictedAgent: string;
    toolValidity: number;
    empathyFidelity: number;
    conciseness: number;
    overallAccuracy: number;
    evalLatencyMs: number;
    effectiveLatencyMs: number;
    passed: boolean;
  };
}

export interface HouseOfSakAgentSummary {
  agent: HouseOfSakAgentId;
  casesCount: number;
  sakthaiAvgAccuracy: number;
  baselineAvgAccuracy: number;
  sakthaiP50LatencyMs: number;
  baselineP50LatencyMs: number;
  sakthaiPassRate: number;
  baselinePassRate: number;
}

export interface HouseOfSakBenchmarkResult {
  sakthaiModel: string;
  baselineModel: string;
  passThreshold: number;
  evaluatedAt: string;
  totalDurationMs: number;
  summary: {
    sakthaiAvgAccuracy: number;
    baselineAvgAccuracy: number;
    accuracyDelta: number;
    sakthaiP50Ms: number;
    sakthaiP95Ms: number;
    baselineP50Ms: number;
    baselineP95Ms: number;
    latencyDeltaP50Ms: number;
    sakthaiPassRate: number;
    baselinePassRate: number;
    topAgent: HouseOfSakAgentId;
    casesEvaluated: number;
  };
  byAgent: HouseOfSakAgentSummary[];
  cases: HouseOfSakCaseMetric[];
}

export type BenchmarkLogLevel = "info" | "agent" | "runtime" | "metric" | "warn" | "error";

export interface BenchmarkLogEvent {
  id: string;
  ts: string;
  elapsedMs: number;
  level: BenchmarkLogLevel;
  stage: string;
  agent?: HouseOfSakAgentId;
  caseId?: string;
  message: string;
  detail?: string;
  tokenChunk?: string;
  tokenCount?: number;
  tokensPerSec?: number;
}

export interface ModelComparisonSpec {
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

export interface CalibratedModelScore {
  modelId: string;
  toolCallingScore: number;
  edgeEfficiencyScore: number;
  multilingualScore: number;
  reproducibilityScore: number;
  compositeScore: number;
  toolCallingConfidence: number;
  isEdgeReadyProb: number;
  isToolSpecializedProb: number;
}

export interface HeadToHeadEvalResult {
  sakthaiModel: string;
  baselineModel: string;
  prompt: string;
  sakthai: {
    validJsonProb: number;
    argumentPrecision: number;
    bilingualFidelity: number;
    conciseness: number;
    composite: number;
  };
  baseline: {
    validJsonProb: number;
    argumentPrecision: number;
    bilingualFidelity: number;
    conciseness: number;
    composite: number;
  };
  evaluatedAt: string;
}

export interface LocalEvalEntry {
  id: string;
  modelId: string;
  group: "sakthai" | "baseline";
  quantization: string;
  suiteName: string;
  toolAccuracyPct: number | null;
  jsonValidPct: number | null;
  tokensPerSec: number | null;
  vramGb: number | null;
  notes: string;
  recordedAt: string;
}
