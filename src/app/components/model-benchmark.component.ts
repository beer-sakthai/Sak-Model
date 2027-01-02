import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, OnDestroy, inject, signal, computed } from "@angular/core";
import { CommonModule } from "@angular/common";
import { StudioApiService } from "../services/studio-api.service";
import { formatParams } from "../utils/formatters";
import type {
  CalibratedModelScore,
  HeadToHeadEvalResult,
  HfRepo,
  LocalEvalEntry,
  ModelComparisonSpec,
} from "../../types/studio";
import {
  BenchmarkCohortSelectorComponent,
  type BenchmarkCohortSummary,
} from "./model-benchmark/benchmark-cohort-selector.component";
import { BenchmarkSpecsMatrixComponent } from "./model-benchmark/benchmark-specs-matrix.component";
import {
  BenchmarkHeadToHeadComponent,
  type H2hSampleItem,
} from "./model-benchmark/benchmark-head-to-head.component";
import {
  BenchmarkLocalEvalLogComponent,
  type LocalEvalFormDraft,
} from "./model-benchmark/benchmark-local-eval-log.component";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";
import { runViewTransition } from "../utils/view-transition";

const STANDARD_OPEN_WEIGHTS = [
  { id: "Qwen/Qwen2.5-3B-Instruct", label: "Qwen2.5-3B-Instruct" },
  { id: "Qwen/Qwen2.5-1.5B-Instruct", label: "Qwen2.5-1.5B-Instruct" },
  { id: "Qwen/Qwen2.5-7B-Instruct", label: "Qwen2.5-7B-Instruct" },
  { id: "Qwen/Qwen2.5-0.5B-Instruct", label: "Qwen2.5-0.5B-Instruct" },
  { id: "meta-llama/Llama-3.2-3B-Instruct", label: "Llama-3.2-3B-Instruct" },
  { id: "microsoft/Phi-3.5-mini-instruct", label: "Phi-3.5-mini-instruct" },
  { id: "mistralai/Mistral-7B-Instruct-v0.3", label: "Mistral-7B-Instruct-v0.3" },
];

const LOCAL_EVAL_STORAGE_KEY = "sakthai_local_benchmarks_v1";

const H2H_SAMPLES: H2hSampleItem[] = [
  {
    label: "Thai/EN Tool Call",
    prompt:
      "เช็คสภาพอากาศที่กรุงเทพฯ วันนี้แบบเซลเซียส แล้วแจ้งเตือนถ้าฝนจะตก (Check Bangkok weather in Celsius and alert if rain is expected).",
    sakthaiOutput: `<tool_call>
{"name": "get_weather_forecast", "arguments": {"city": "Bangkok", "country": "TH", "units": "celsius", "include_rain_alert": true}}
</tool_call>`,
    baselineOutput: `Sure! To check the weather in Bangkok today, I can call the weather tool for you:
\`\`\`json
{"function": "weather", "location": "Bangkok"}
\`\`\`
Please let me know if you also want humidity details!`,
  },
  {
    label: "House of Sak Triage",
    prompt:
      "User feels overwhelmed by career burnout and asks to log a gentle evening check-in reminder at 21:00 ICT.",
    sakthaiOutput: `<tool_call>
{"name": "schedule_checkin", "arguments": {"agent_lane": "care", "time": "21:00", "timezone": "Asia/Bangkok", "topic": "evening_decompression"}}
</tool_call>`,
    baselineOutput:
      "I hear that you are feeling overwhelmed by burnout. Taking a break is important. I would set a reminder for 9 PM, though I am not sure which calendar tool is connected.",
  },
];

@Component({
  selector: "app-model-benchmark",
  standalone: true,
  imports: [
    CommonModule,
    BenchmarkCohortSelectorComponent,
    BenchmarkSpecsMatrixComponent,
    BenchmarkHeadToHeadComponent,
    BenchmarkLocalEvalLogComponent,
    SlidingTabIndicatorDirective,
  ],
  template: `
    <div class="space-y-6">
      <app-benchmark-cohort-selector
        class="contents"
        [hubModels]="hubModels"
        [selectedSakthaiIds]="selectedSakthaiIds()"
        [selectedBaselineIds]="selectedBaselineIds()"
        [allBaselineOptions]="allBaselineOptions()"
        [customBaselineInput]="customBaselineInput"
        [selectedPayloadCount]="selectedPayload().length"
        [specs]="specs()"
        [specsLoading]="specsLoading()"
        [specsError]="specsError()"
        [scoringLoading]="scoringLoading()"
        [scoringError]="scoringError()"
        [cohortSummary]="cohortSummary()"
        (customBaselineInputChange)="customBaselineInput = $event"
        (toggleSakthai)="toggleSakthai($event)"
        (toggleBaseline)="toggleBaseline($event)"
        (addCustomBaseline)="handleAddCustomBaseline()"
        (refreshSpecs)="fetchLiveComparison()"
        (runCalibratedSuite)="handleRunCalibratedSuite()"
        (exportCsv)="handleExportCsv()"
      />

      <!-- Section A: Live Architecture, Footprint & Edge Efficiency Matrix -->
      <app-benchmark-specs-matrix
        class="block"
        [specs]="specs()"
        [specsLoading]="specsLoading()"
        [scores]="scores()"
      />

      <!-- Section B: Sub-Tabs for Calibrated Breakdown, Head-to-Head Judge, and Local Eval Log -->
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
        <div class="px-6 py-3 bg-[#141418] border-b border-[#26262C] flex flex-wrap items-center justify-between gap-3">
          <div
            sakTabRail
            [sakTabKey]="evalSubTab()"
            class="sak-tab-rail flex items-center gap-1 p-1 bg-[#0B0B0D] border border-[#26262C] rounded-lg overflow-x-auto"
          >
            <span class="sak-tab-pill" aria-hidden="true"></span>
            <button
              type="button"
              (click)="setEvalSubTab('calibrated')"
              [attr.data-tab-active]="evalSubTab() === 'calibrated' ? 'true' : null"
              [class]="
                evalSubTab() === 'calibrated'
                  ? 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[var(--accent-bright)]'
                  : 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Calibrated Rubric Breakdown
            </button>
            <button
              type="button"
              (click)="setEvalSubTab('headtohead')"
              [attr.data-tab-active]="evalSubTab() === 'headtohead' ? 'true' : null"
              [class]="
                evalSubTab() === 'headtohead'
                  ? 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[var(--accent-bright)]'
                  : 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Head-to-Head Output Judge
            </button>
            <button
              type="button"
              (click)="setEvalSubTab('local')"
              [attr.data-tab-active]="evalSubTab() === 'local' ? 'true' : null"
              [class]="
                evalSubTab() === 'local'
                  ? 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[var(--accent-bright)]'
                  : 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Local Eval Log ({{ localEvals().length }})
            </button>
          </div>
          <p class="text-xs text-[#7D808A]">
            SakThai local calibrated scoring &amp; browser-persisted eval logs
          </p>
        </div>

        <!-- Sub-tab 1: Calibrated Rubric Breakdown -->
        @if (evalSubTab() === 'calibrated') {
          <div class="p-6 sak-view-enter">
            @if (!hasAnyScores()) {
              <div class="py-10 text-center space-y-3">
                <p class="text-base font-medium text-[#ECECEF]">
                  No calibrated rubric run yet for this cohort
                </p>
                <p class="text-sm text-[#9EA0AA] max-w-xl mx-auto">
                  Evaluate every selected SakThai model and open-weight baseline across Tool-Calling Specialization, Edge Efficiency, Thai/Multilingual Context, and Documentation Reproducibility using live Hub metadata.
                </p>
                <button
                  type="button"
                  (click)="handleRunCalibratedSuite()"
                  [disabled]="scoringLoading() || specs().length === 0"
                  class="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {{ scoringLoading() ? 'Running Calibrated Suite...' : 'Run Calibrated Suite Now' }}
                </button>
              </div>
            } @else {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                @for (m of scoredSpecs(); track m.id; let idx = $index) {
                  @if (scores()[m.id]; as sc) {
                    <div class="sak-stagger-item p-5 bg-[#141418] border border-[#26262C] rounded-xl space-y-4" [style.--stagger-index]="idx">
                      <div class="flex items-baseline justify-between gap-3 border-b border-[#222228] pb-3">
                        <div class="min-w-0">
                          <p class="text-xs text-[#7D808A]">
                            <span
                              [class]="
                                m.group === 'sakthai'
                                  ? 'font-medium text-[var(--accent-bright)]'
                                  : 'font-medium text-[var(--accent-secondary)]'
                              "
                            >
                              {{ m.group === 'sakthai' ? 'SakThai' : 'Open Weight' }}
                            </span>
                            · {{ fmtParams(m.parameterCount) }}
                          </p>
                          <h4 class="text-sm font-semibold text-[#ECECEF] truncate mt-0.5">
                            {{ m.shortName }}
                          </h4>
                        </div>
                        <div class="text-right shrink-0">
                          <span class="font-mono text-xl font-semibold text-[var(--accent-bright)] tabular-nums">
                            {{ sc.compositeScore.toFixed(1) }}
                          </span>
                          <span class="text-xs text-[#7D808A]"> / 100</span>
                        </div>
                      </div>

                      <div class="space-y-3">
                        @for (d of scoreDimensions(sc); track d.label) {
                          <div class="space-y-1">
                            <div class="flex justify-between text-xs">
                              <span class="text-[#B5B7C0]">{{ d.label }}</span>
                              <span class="font-mono font-medium text-[#ECECEF] tabular-nums">
                                {{ d.val.toFixed(1) }}
                              </span>
                            </div>
                            <div class="h-1.5 w-full bg-[#222228] rounded-full overflow-hidden">
                              <div
                                [class]="m.group === 'sakthai' ? 'h-full bg-[var(--accent)] sak-meter-fill' : 'h-full bg-[var(--accent-secondary-bar)] sak-meter-fill'"
                                [style.width.%]="clampBar(d.val)"
                              ></div>
                            </div>
                          </div>
                        }
                      </div>

                      <div class="pt-2 border-t border-[#222228] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#7D808A] tabular-nums">
                        <span>P(tool-specialized): {{ sc.isToolSpecializedProb }}%</span>
                        <span>P(edge-ready): {{ sc.isEdgeReadyProb }}%</span>
                      </div>
                    </div>
                  }
                }
              </div>
            }
          </div>
        }

        <!-- Sub-tab 2: Head-to-Head Output Judge -->
        @if (evalSubTab() === 'headtohead') {
          <app-benchmark-head-to-head
            class="block sak-view-enter"
            [samples]="h2hSamples"
            [prompt]="h2hPrompt"
            [sakthaiModel]="h2hSakthaiModel"
            [baselineModel]="h2hBaselineModel"
            [sakthaiOutput]="h2hSakthaiOutput"
            [baselineOutput]="h2hBaselineOutput"
            [running]="h2hRunning()"
            [error]="h2hError()"
            [result]="h2hResult()"
            (promptChange)="h2hPrompt = $event"
            (sakthaiModelChange)="h2hSakthaiModel = $event"
            (baselineModelChange)="h2hBaselineModel = $event"
            (sakthaiOutputChange)="h2hSakthaiOutput = $event"
            (baselineOutputChange)="h2hBaselineOutput = $event"
            (loadSample)="loadH2hSample($event)"
            (runHeadToHead)="handleRunHeadToHead()"
          />
        }

        <!-- Sub-tab 3: Local Eval Log -->
        @if (evalSubTab() === 'local') {
          <app-benchmark-local-eval-log
            class="block sak-view-enter"
            [localEvals]="localEvals()"
            [draft]="localDraft"
            (addLocalEval)="handleAddLocalEval()"
            (deleteLocalEval)="deleteLocalEval($event)"
          />
        }
      </section>
    </div>
  `,
})
export class ModelBenchmarkComponent implements OnChanges, OnDestroy {
  private readonly api = inject(StudioApiService);
  private compareController: AbortController | null = null;

  @Input() hubModels: HfRepo[] = [];
  @Input() initialPinnedModelId: string | null = null;
  @Output() clearPinnedModel = new EventEmitter<void>();

  readonly h2hSamples = H2H_SAMPLES;

  readonly selectedSakthaiIds = signal<string[]>([]);
  readonly selectedBaselineIds = signal<string[]>([
    "Qwen/Qwen2.5-3B-Instruct",
    "Qwen/Qwen2.5-1.5B-Instruct",
  ]);
  readonly customBaselines = signal<Array<{ id: string; label: string }>>([]);
  customBaselineInput = "";

  readonly specs = signal<ModelComparisonSpec[]>([]);
  readonly specsLoading = signal(false);
  readonly specsError = signal<string | null>(null);

  readonly scores = signal<Record<string, CalibratedModelScore>>({});
  readonly scoringLoading = signal(false);
  readonly scoringError = signal<string | null>(null);

  readonly evalSubTab = signal<"calibrated" | "headtohead" | "local">("calibrated");

  h2hPrompt = H2H_SAMPLES[0].prompt;
  h2hSakthaiModel = "";
  h2hBaselineModel = "Qwen/Qwen2.5-3B-Instruct";
  h2hSakthaiOutput = H2H_SAMPLES[0].sakthaiOutput;
  h2hBaselineOutput = H2H_SAMPLES[0].baselineOutput;
  readonly h2hRunning = signal(false);
  readonly h2hError = signal<string | null>(null);
  readonly h2hResult = signal<HeadToHeadEvalResult | null>(null);

  readonly localEvals = signal<LocalEvalEntry[]>(this.loadLocalEvals());
  readonly localDraft: LocalEvalFormDraft = {
    logModelId: "",
    logGroup: "sakthai",
    logQuant: "Q4_K_M",
    logSuite: "BFCL-v3",
    logToolAcc: "",
    logJsonValid: "",
    logTokSec: "",
    logVram: "",
    logNotes: "",
  };

  readonly allBaselineOptions = computed(() => [
    ...STANDARD_OPEN_WEIGHTS,
    ...this.customBaselines(),
  ]);

  readonly selectedPayload = computed(() => [
    ...this.selectedSakthaiIds().map((id) => ({ id, group: "sakthai" as const })),
    ...this.selectedBaselineIds().map((id) => ({ id, group: "baseline" as const })),
  ]);

  readonly hasAnyScores = computed(() => Object.keys(this.scores()).length > 0);

  readonly scoredSpecs = computed(() => {
    const sc = this.scores();
    return this.specs().filter((m) => Boolean(sc[m.id]));
  });

  readonly cohortSummary = computed<BenchmarkCohortSummary>(() => {
    const list = this.specs();
    const sc = this.scores();
    const sak = list.filter((s) => s.group === "sakthai" && !s.error);
    const base = list.filter((s) => s.group === "baseline" && !s.error);

    const avg = (nums: number[]) =>
      nums.length > 0 ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) : null;

    const avgSakRam = avg(
      sak.map((m) => m.estimatedQ4Gb).filter((v): v is number => v !== null)
    );
    const avgBaseRam = avg(
      base.map((m) => m.estimatedQ4Gb).filter((v): v is number => v !== null)
    );

    const sakToolReady = sak.filter((m) => m.hasToolCallTemplate).length;
    const baseToolReady = base.filter((m) => m.hasToolCallTemplate).length;

    const sakScores = sak.map((m) => sc[m.id]?.compositeScore).filter((v): v is number => typeof v === "number");
    const baseScores = base.map((m) => sc[m.id]?.compositeScore).filter((v): v is number => typeof v === "number");

    return {
      avgSakRam,
      avgBaseRam,
      sakToolReady,
      sakCount: sak.length,
      baseToolReady,
      baseCount: base.length,
      avgSakComposite: avg(sakScores),
      avgBaseComposite: avg(baseScores),
    };
  });

  readonly fmtParams = formatParams;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["hubModels"] && this.hubModels.length > 0 && this.selectedSakthaiIds().length === 0) {
      const defaults = this.hubModels
        .filter((m) => m.id.toLowerCase().includes("sakthai"))
        .slice(0, 2)
        .map((m) => m.id);
      const next = defaults.length > 0 ? defaults : this.hubModels.slice(0, 2).map((m) => m.id);
      this.selectedSakthaiIds.set(next);
      if (!this.h2hSakthaiModel && next[0]) this.h2hSakthaiModel = next[0];
      if (!this.localDraft.logModelId && next[0]) this.localDraft.logModelId = next[0];
      this.fetchLiveComparison();
    }

    if (changes["initialPinnedModelId"] && this.initialPinnedModelId) {
      const pinned = this.initialPinnedModelId;
      this.selectedSakthaiIds.update((prev) =>
        prev.includes(pinned) ? prev : [pinned, ...prev.slice(0, 3)]
      );
      this.h2hSakthaiModel = pinned;
      this.localDraft.logModelId = pinned;
      this.clearPinnedModel.emit();
      this.fetchLiveComparison();
    }
  }

  ngOnDestroy(): void {
    this.compareController?.abort();
  }

  setEvalSubTab(tab: "calibrated" | "headtohead" | "local") {
    if (this.evalSubTab() === tab) return;
    runViewTransition(() => {
      this.evalSubTab.set(tab);
    });
  }

  private loadLocalEvals(): LocalEvalEntry[] {
    try {
      const raw = localStorage.getItem(LOCAL_EVAL_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private persistLocalEvals(list: LocalEvalEntry[]) {
    try {
      localStorage.setItem(LOCAL_EVAL_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
  }

  async fetchLiveComparison() {
    const payload = this.selectedPayload();
    if (payload.length === 0) {
      this.specs.set([]);
      return;
    }

    this.compareController?.abort();
    const controller = new AbortController();
    this.compareController = controller;

    this.specsLoading.set(true);
    this.specsError.set(null);

    try {
      const data = await this.api.compareModels(payload, controller.signal);
      if (!controller.signal.aborted) {
        this.specs.set(data.models ?? []);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      this.specsError.set(
        err instanceof Error ? err.message : "Network error fetching live Hugging Face comparison specs."
      );
    } finally {
      if (!controller.signal.aborted) {
        this.specsLoading.set(false);
      }
    }
  }

  toggleSakthai(id: string) {
    this.selectedSakthaiIds.update((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
    this.fetchLiveComparison();
  }

  toggleBaseline(id: string) {
    this.selectedBaselineIds.update((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
    this.fetchLiveComparison();
  }

  handleAddCustomBaseline() {
    const cleaned = this.customBaselineInput
      .trim()
      .replace(/^https?:\/\/huggingface\.co\//i, "")
      .replace(/\/$/, "");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
      this.specsError.set("Enter a valid Hugging Face model ID like org/model-name.");
      return;
    }
    if (!this.allBaselineOptions().some((b) => b.id === cleaned)) {
      this.customBaselines.update((prev) => [
        ...prev,
        { id: cleaned, label: cleaned.split("/")[1] || cleaned },
      ]);
    }
    if (!this.selectedBaselineIds().includes(cleaned)) {
      this.selectedBaselineIds.update((prev) => [...prev.slice(0, 3), cleaned]);
    }
    this.customBaselineInput = "";
    this.specsError.set(null);
    this.fetchLiveComparison();
  }

  async handleRunCalibratedSuite() {
    const validSpecs = this.specs().filter((s) => !s.error);
    if (validSpecs.length === 0) {
      this.scoringError.set("Load at least one valid model specification before running benchmarks.");
      return;
    }

    this.scoringLoading.set(true);
    this.scoringError.set(null);

    try {
      const data = await this.api.evaluateBenchmarkModels(
        validSpecs.map((s) => ({
          id: s.id,
          architecture: s.architecture,
          artifactType: s.artifactType,
          parameterCount: s.parameterCount,
          contextWindow: s.contextWindow,
          estimatedQ4Gb: s.estimatedQ4Gb,
          hasToolCallTemplate: s.hasToolCallTemplate,
          baseModel: s.baseModel,
          tags: s.tags,
          readmeExcerpt: s.readmeExcerpt,
        }))
      );
      const next: Record<string, CalibratedModelScore> = {};
      for (const row of data.evaluations ?? []) {
        next[row.modelId] = row;
      }
      this.scores.set(next);
    } catch (err) {
      this.scoringError.set(
        err instanceof Error ? err.message : "Network error calling calibrated benchmark endpoint."
      );
    } finally {
      this.scoringLoading.set(false);
    }
  }

  loadH2hSample(sample: H2hSampleItem) {
    this.h2hPrompt = sample.prompt;
    this.h2hSakthaiOutput = sample.sakthaiOutput;
    this.h2hBaselineOutput = sample.baselineOutput;
    this.h2hResult.set(null);
  }

  async handleRunHeadToHead() {
    if (!this.h2hPrompt.trim() || !this.h2hSakthaiOutput.trim() || !this.h2hBaselineOutput.trim()) {
      return;
    }
    this.h2hRunning.set(true);
    this.h2hError.set(null);
    try {
      const data = await this.api.evaluateHeadToHead({
        prompt: this.h2hPrompt.trim(),
        sakthaiModel: this.h2hSakthaiModel || "SakThai Model",
        sakthaiOutput: this.h2hSakthaiOutput.trim(),
        baselineModel: this.h2hBaselineModel || "Standard Open Weight",
        baselineOutput: this.h2hBaselineOutput.trim(),
      });
      this.h2hResult.set(data);
    } catch (err) {
      this.h2hError.set(err instanceof Error ? err.message : "Network error while evaluating outputs.");
    } finally {
      this.h2hRunning.set(false);
    }
  }

  handleAddLocalEval() {
    if (!this.localDraft.logModelId.trim()) return;
    const parseOpt = (val: string) => {
      const n = Number(val);
      return String(val).trim() !== "" && Number.isFinite(n) ? n : null;
    };
    const entry: LocalEvalEntry = {
      id: `eval-${Date.now()}`,
      modelId: this.localDraft.logModelId.trim(),
      group: this.localDraft.logGroup,
      quantization: this.localDraft.logQuant.trim() || "BF16",
      suiteName: this.localDraft.logSuite.trim() || "Custom Eval",
      toolAccuracyPct: parseOpt(this.localDraft.logToolAcc),
      jsonValidPct: parseOpt(this.localDraft.logJsonValid),
      tokensPerSec: parseOpt(this.localDraft.logTokSec),
      vramGb: parseOpt(this.localDraft.logVram),
      notes: this.localDraft.logNotes.trim(),
      recordedAt: new Date().toISOString(),
    };
    const updated = [entry, ...this.localEvals()];
    this.localEvals.set(updated);
    this.persistLocalEvals(updated);
    this.localDraft.logToolAcc = "";
    this.localDraft.logJsonValid = "";
    this.localDraft.logTokSec = "";
    this.localDraft.logVram = "";
    this.localDraft.logNotes = "";
  }

  deleteLocalEval(id: string) {
    const updated = this.localEvals().filter((x) => x.id !== id);
    this.localEvals.set(updated);
    this.persistLocalEvals(updated);
  }

  handleExportCsv() {
    const sc = this.scores();
    const headers = [
      "Model ID",
      "Cohort",
      "Architecture",
      "Artifact",
      "Parameters",
      "Est Q4 RAM (GB)",
      "Context Window",
      "Tool Template",
      "Downloads",
      "Composite Score",
    ];
    const rows = this.specs().map((m) => [
      m.id,
      m.group,
      m.architecture,
      m.artifactType,
      formatParams(m.parameterCount),
      m.estimatedQ4Gb ?? "",
      m.contextWindow ?? "",
      m.hasToolCallTemplate ? "Yes" : "No",
      m.downloads,
      sc[m.id]?.compositeScore ?? "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sakthai-model-benchmarks.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  clampBar(v: number): number {
    return Math.max(2, Math.round(v));
  }

  scoreDimensions(sc: CalibratedModelScore) {
    return [
      { label: "Tool-Calling Readiness", val: sc.toolCallingScore },
      { label: "Edge Deployment Efficiency", val: sc.edgeEfficiencyScore },
      { label: "Thai & Multilingual Context", val: sc.multilingualScore },
      { label: "Reproducibility & Docs", val: sc.reproducibilityScore },
    ];
  }
}
