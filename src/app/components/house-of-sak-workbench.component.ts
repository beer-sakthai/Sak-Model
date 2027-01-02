import {
  Component,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  computed,
  inject,
  signal,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { ModelBenchmarkComponent } from "./model-benchmark.component";
import { BenchmarkTerminalComponent } from "./benchmark-terminal.component";
import { SakthaiSizeMatrixComponent } from "./sakthai-size-matrix.component";
import type { LatencySparklinePoint } from "./latency-sparkline.component";
import { WorkbenchCaseEditorComponent } from "./house-of-sak/workbench-case-editor.component";
import { WorkbenchResultsDashboardComponent } from "./house-of-sak/workbench-results-dashboard.component";
import { WorkbenchHistoryDiffComponent } from "./house-of-sak/workbench-history-diff.component";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";
import { runViewTransition } from "../utils/view-transition";
import {
  DEFAULT_HOUSE_OF_SAK_TEST_CASES,
  HOUSE_OF_SAK_AGENT_META,
  HOUSE_OF_SAK_BASELINE_PRESETS,
  computeHouseOfSakRegressionDiff,
  shortWorkbenchModel,
} from "./house-of-sak/house-of-sak.data";
import type {
  BenchmarkLogEvent,
  HfRepo,
  HouseOfSakAgentId,
  HouseOfSakBenchmarkResult,
  HouseOfSakTestCase,
} from "../../types/studio";

const HISTORY_STORAGE_KEY = "sakthai_house_of_sak_bench_history_v1";

@Component({
  selector: "app-house-of-sak-workbench",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ModelBenchmarkComponent,
    BenchmarkTerminalComponent,
    SakthaiSizeMatrixComponent,
    WorkbenchCaseEditorComponent,
    WorkbenchResultsDashboardComponent,
    WorkbenchHistoryDiffComponent,
    SlidingTabIndicatorDirective,
  ],
  template: `
    <div class="space-y-8">
      <!-- Top Workbench Header & Suite Mode Switcher -->
      <section class="atelier-panel atelier-card-gold rounded-2xl p-6 sm:p-7 space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
              House of Sak · 6-Agent Latency &amp; Calibrated Accuracy Workbench
            </p>
            <h1 class="font-display text-2xl sm:text-3xl font-semibold text-[#ECECEF] mt-1.5">
              Agent Latency &amp; <span class="text-[var(--accent-bright)]">Accuracy Benchmark</span>
            </h1>
            <p class="text-sm text-[#B5B7C0] mt-1.5 max-w-3xl leading-relaxed">
              Test routing precision, tool-call validity, bilingual empathy fidelity, and P50/P95 latency across Dream, Hope, Care, Joy, Trust, and Growth agents — SakThai weights vs. standard open-weight baselines.
            </p>
          </div>

          <div
            sakTabRail
            [sakTabKey]="workbenchMode()"
            class="sak-tab-rail inline-flex items-center gap-1 p-1 bg-[#0B0B0D] border border-[#26262C] rounded-lg shrink-0 self-start lg:self-center"
          >
            <span class="sak-tab-pill" aria-hidden="true"></span>
            <button
              type="button"
              (click)="setWorkbenchMode('agents')"
              [attr.data-tab-active]="workbenchMode() === 'agents' ? 'true' : null"
              [class]="
                workbenchMode() === 'agents'
                  ? 'relative z-10 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer text-[var(--accent-bright)]'
                  : 'relative z-10 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              House of Sak Agents
            </button>
            <button
              type="button"
              (click)="setWorkbenchMode('specs')"
              [attr.data-tab-active]="workbenchMode() === 'specs' ? 'true' : null"
              [class]="
                workbenchMode() === 'specs'
                  ? 'relative z-10 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer text-[var(--accent-bright)]'
                  : 'relative z-10 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Hub Specs &amp; Cohort
            </button>
          </div>
        </div>

        @if (workbenchMode() === 'agents') {
          <!-- Comparative Model Selection & Run Configuration -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-[#222228]">
            <div class="md:col-span-5 space-y-1.5">
              <label class="block text-xs font-semibold text-[var(--accent-bright)]">
                Primary SakThai Candidate
              </label>
              <select
                [(ngModel)]="sakthaiModel"
                name="sakthaiModelSelect"
                class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
              >
                @for (m of sakthaiModelOptions(); track m) {
                  <option [value]="m">{{ m }}</option>
                }
              </select>
            </div>

            <div class="md:col-span-5 space-y-1.5">
              <label class="block text-xs font-semibold text-[var(--accent-secondary)]">
                Open-Weight Baseline Model
              </label>
              <select
                [(ngModel)]="baselineModel"
                name="baselineModelSelect"
                class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary-bar)]"
              >
                @for (b of baselinePresets; track b) {
                  <option [value]="b">{{ b }}</option>
                }
              </select>
            </div>

            <div class="md:col-span-2 space-y-1.5">
              <label class="block text-xs font-medium text-[#B5B7C0]">
                Pass Threshold (%)
              </label>
              <input
                type="number"
                min="40"
                max="99"
                [(ngModel)]="passThreshold"
                name="passThresholdInput"
                class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] tabular-nums focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <!-- Sak Cycle 6-Stage Execution Strip + Run Actions -->
          <div class="space-y-4 pt-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-[#8E919B]">
                Sak Cycle Flow · Click stages to include in benchmark run
              </p>
              @if (selectedAgents().length < 6) {
                <button
                  type="button"
                  (click)="selectAllAgents()"
                  class="text-xs text-[var(--accent-bright)] hover:underline cursor-pointer"
                >
                  Select Full Sak Cycle (6 Stages)
                </button>
              }
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              @for (ag of agentMeta; track ag.id; let idx = $index) {
                <button
                  type="button"
                  (click)="toggleAgent(ag.id)"
                  [title]="ag.domain"
                  [style.--stagger-index]="idx"
                  [class]="
                    activeStreamStage() === ag.id
                      ? 'sak-stagger-item p-3 text-left rounded-lg border transition-all cursor-pointer bg-[#1B1810] border-[var(--accent-bright)]'
                      : selectedAgents().includes(ag.id)
                        ? 'sak-stagger-item p-3 text-left rounded-lg border transition-all cursor-pointer bg-[#141418] border-[var(--accent-deep)] hover:border-[var(--accent)]'
                        : 'sak-stagger-item p-3 text-left rounded-lg border transition-all cursor-pointer bg-[#0B0B0E] border-[#222228] opacity-60 hover:opacity-100'
                  "
                >
                  <div class="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                    <span class="text-[#7D808A]">0{{ idx + 1 }}</span>
                    <span [class]="stageStatusClass(ag.id)">{{ stageStatusLabel(ag.id) }}</span>
                  </div>
                  <p class="text-xs font-semibold text-[#ECECEF] mt-1">{{ ag.name }}</p>
                  <p class="text-[11px] text-[#7D808A] truncate mt-0.5">{{ ag.domain }}</p>
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="showTerminal.set(!showTerminal())"
                [class]="
                  showTerminal()
                    ? 'px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer bg-[#191920] border-[var(--accent)] text-[var(--accent-bright)] whitespace-nowrap'
                    : 'px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#2C2C33] text-[#8E919B] hover:text-[#ECECEF] whitespace-nowrap'
                "
              >
                Terminal Logs ({{ terminalLogs().length }})
              </button>
              <button
                type="button"
                (click)="executeLiveSakthai.set(!executeLiveSakthai())"
                [title]="
                  activeLocalModel()
                    ? 'Run each House of Sak prompt directly through your loaded local SakThai GGUF weights'
                    : 'Download & load a SakThai GGUF in Model Engine to enable live local execution'
                "
                [class]="
                  executeLiveSakthai()
                    ? 'px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer bg-[var(--accent-tint)] border-[var(--accent)] text-[var(--accent-bright)] whitespace-nowrap'
                    : 'px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#2C2C33] text-[#8E919B] hover:text-[#ECECEF] whitespace-nowrap'
                "
              >
                {{ executeLiveSakthai() ? 'Live Local SakThai: ON' : 'Live Local SakThai: OFF' }}
              </button>
              <button
                type="button"
                (click)="showCaseEditor.set(!showCaseEditor())"
                class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
              >
                {{ showCaseEditor() ? 'Hide Test Cases' : 'Edit Suite (' + activeCases().length + ')' }}
              </button>
              @if (result()) {
                <button
                  type="button"
                  (click)="exportBenchmarkCsv()"
                  class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Export CSV
                </button>
              }
              @if (running()) {
                <button
                  type="button"
                  (click)="stopSuite()"
                  class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#21150D] border border-[var(--accent-secondary)] rounded-lg hover:border-[var(--accent-bright)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Stop Run
                </button>
              } @else {
                <button
                  type="button"
                  (click)="runSuite()"
                  [disabled]="activeCases().length === 0"
                  class="gold-btn px-5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Run Agent Benchmark ({{ activeCases().length }} Cases)
                </button>
              }
            </div>
          </div>

          @if (error()) {
            <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
              Notice: {{ error() }}
            </div>
          }
        }
      </section>

      @if (workbenchMode() === 'specs') {
        <app-model-benchmark class="block sak-view-enter" [hubModels]="hubModels"></app-model-benchmark>
      } @else {
        <div class="space-y-8 sak-view-enter">
        <!-- Live SSE Execution Terminal Debugger -->
        @if (showTerminal()) {
          <app-benchmark-terminal
            class="block sak-view-enter"
            [logs]="terminalLogs()"
            [streaming]="running()"
            [activeModel]="shortModel(sakthaiModel)"
            [savedRuns]="history()"
            (clearLogs)="terminalLogs.set([])"
            (stopStream)="stopSuite()"
            (requestRun)="runSuite()"
          ></app-benchmark-terminal>
        }

        <!-- Collapsible Test Case & Local Latency Editor -->
        <div
          class="sak-collapse"
          [class.sak-collapse-open]="showCaseEditor()"
          [attr.aria-hidden]="!showCaseEditor()"
          [attr.inert]="!showCaseEditor() ? '' : null"
        >
          <div class="sak-collapse-inner">
            <app-workbench-case-editor
              class="block"
              [testCases]="testCases()"
              [agentMeta]="agentMeta"
              (addCase)="addCustomCase()"
              (removeCase)="removeCase($event)"
              (resetDefaults)="resetDefaultCases()"
            ></app-workbench-case-editor>
          </div>
        </div>

        <!-- Comparative SakThai GGUF Size Matrix (Speed vs Accuracy) -->
        <app-sakthai-size-matrix
          class="block"
          [liveResult]="result()"
          actionLabel="Use in Benchmark"
          (selectModel)="handleMatrixModelSelect($event)"
        ></app-sakthai-size-matrix>

        <!-- Benchmark Results Dashboard -->
        @if (result(); as res) {
          <app-workbench-results-dashboard
            class="block space-y-8"
            [result]="res"
            [history]="history()"
            [agentMeta]="agentMeta"
            [historicalSeries]="historicalSparklineSeries()"
            [sparklineScope]="sparklineScope()"
            [showSparklineBaseline]="showSparklineBaseline()"
            (sparklineScopeChange)="sparklineScope.set($event)"
            (toggleSparklineBaseline)="showSparklineBaseline.set(!showSparklineBaseline())"
            (selectRun)="selectRunByEvaluatedAt($event)"
          ></app-workbench-results-dashboard>
        } @else {
          <!-- Clean Pre-Run Guide -->
          <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-8 text-center space-y-4">
            <h2 class="text-lg font-semibold text-[#ECECEF]">
              Ready to Benchmark All 6 House of Sak Agents
            </h2>
            <p class="text-sm text-[#9EA0AA] max-w-2xl mx-auto leading-relaxed">
              Click <strong class="text-[var(--accent-bright)]">Run Agent Benchmark</strong> above to evaluate Dream, Hope, Care, Joy, Trust, and Growth test cases with live calibrated scoring and P50/P95 latency comparisons. You can also expand <strong class="text-[#ECECEF]">Edit Suite</strong> to paste outputs and local millisecond timings from your own checkpoints.
            </p>
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 max-w-4xl mx-auto">
              @for (ag of agentMeta; track ag.id) {
                <div class="p-3 bg-[#141418] border border-[#26262C] rounded-lg text-left">
                  <p class="text-xs font-semibold text-[var(--accent-bright)]">{{ ag.name }}</p>
                  <p class="text-[11px] text-[#7D808A] mt-0.5">{{ ag.domain }}</p>
                </div>
              }
            </div>
          </section>
        }

        <!-- Automated Pass-Fail Regression Diff Panel & Local Saved Run History -->
        @if (history().length > 0) {
          <app-workbench-history-diff
            class="block"
            [history]="history()"
            [baselineRunId]="effectiveBaselineRunId()"
            [candidateRunId]="effectiveCandidateRunId()"
            [regressionDiff]="regressionDiff()"
            (baselineRunIdChange)="diffBaselineId.set($event)"
            (candidateRunIdChange)="diffCandidateId.set($event)"
            (selectRun)="result.set($event)"
            (exportJson)="exportHistoryJson()"
            (importJson)="importHistoryJson($event)"
            (clearHistory)="clearHistory()"
          ></app-workbench-history-diff>
        }
        </div>
      }
    </div>
  `,
})
export class HouseOfSakWorkbenchComponent implements OnChanges, OnDestroy {
  private readonly api = inject(StudioApiService);
  private readonly audio = inject(MetallicAudioService);
  private benchController: AbortController | null = null;

  @Input() hubModels: HfRepo[] = [];

  readonly agentMeta = HOUSE_OF_SAK_AGENT_META;
  readonly baselinePresets = HOUSE_OF_SAK_BASELINE_PRESETS;

  readonly workbenchMode = signal<"agents" | "specs">("agents");
  readonly selectedAgents = signal<HouseOfSakAgentId[]>([
    "dream",
    "hope",
    "care",
    "joy",
    "trust",
    "growth",
  ]);
  readonly testCases = signal<HouseOfSakTestCase[]>(
    DEFAULT_HOUSE_OF_SAK_TEST_CASES.map((tc) => ({ ...tc }))
  );
  readonly showCaseEditor = signal(false);
  readonly showTerminal = signal(true);
  readonly terminalLogs = signal<BenchmarkLogEvent[]>([]);
  readonly activeStreamStage = signal<HouseOfSakAgentId | null>(null);

  sakthaiModel = "Nanthasit/sakthai-context-3b-merged-v8.1";
  baselineModel = "Qwen/Qwen2.5-3B-Instruct";
  passThreshold = 75;

  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<HouseOfSakBenchmarkResult | null>(null);
  readonly history = signal<HouseOfSakBenchmarkResult[]>(this.loadHistory());
  readonly diffBaselineId = signal<string | null>(null);
  readonly diffCandidateId = signal<string | null>(null);
  readonly executeLiveSakthai = signal(false);
  readonly sparklineScope = signal<"all" | HouseOfSakAgentId>("all");
  readonly showSparklineBaseline = signal(true);

  readonly activeLocalModel = this.api.activeSakthaiModel;
  private readonly hubModelsSignal = signal<HfRepo[]>([]);
  private readonly customCandidateOption = signal<string | null>(null);

  readonly effectiveCandidateRunId = computed(() => {
    const runs = this.history();
    const chosen = this.diffCandidateId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[0]?.evaluatedAt ?? "";
  });

  readonly effectiveBaselineRunId = computed(() => {
    const runs = this.history();
    const chosen = this.diffBaselineId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[1]?.evaluatedAt ?? runs[0]?.evaluatedAt ?? "";
  });

  readonly regressionDiff = computed(() => {
    const runs = this.history();
    if (runs.length < 2) return null;
    const base = runs.find((r) => r.evaluatedAt === this.effectiveBaselineRunId()) ?? runs[1];
    const cand = runs.find((r) => r.evaluatedAt === this.effectiveCandidateRunId()) ?? runs[0];
    if (!base || !cand) return null;
    return computeHouseOfSakRegressionDiff(base, cand);
  });

  readonly historicalSparklineSeries = computed<LatencySparklinePoint[]>(() => {
    const scope = this.sparklineScope();
    const runs = [...this.history()].reverse();

    if (runs.length >= 2) {
      return runs
        .map((run, idx) => {
          if (scope === "all") {
            return {
              id: run.evaluatedAt,
              label: `Run #${idx + 1}`,
              timestamp: run.evaluatedAt,
              primaryMs: run.summary.sakthaiP50Ms,
              secondaryMs: run.summary.baselineP50Ms,
              p95Ms: run.summary.sakthaiP95Ms,
              accuracy: run.summary.sakthaiAvgAccuracy,
              modelLabel: this.shortModel(run.sakthaiModel),
            };
          }
          const ag = run.byAgent.find((a) => a.agent === scope);
          if (!ag) return null;
          return {
            id: run.evaluatedAt,
            label: `Run #${idx + 1}`,
            timestamp: run.evaluatedAt,
            primaryMs: ag.sakthaiP50LatencyMs,
            secondaryMs: ag.baselineP50LatencyMs,
            accuracy: ag.sakthaiAvgAccuracy,
            modelLabel: this.shortModel(run.sakthaiModel),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }

    const current = this.result() ?? runs[0] ?? null;
    if (!current) return [];
    const targetCases =
      scope === "all" ? current.cases : current.cases.filter((c) => c.agent === scope);
    return targetCases.map((c) => ({
      id: current.evaluatedAt,
      label: c.agent.toUpperCase(),
      timestamp: current.evaluatedAt,
      primaryMs: c.sakthai.effectiveLatencyMs,
      secondaryMs: c.baseline.effectiveLatencyMs,
      accuracy: c.sakthai.overallAccuracy,
      modelLabel: this.shortModel(current.sakthaiModel),
    }));
  });

  readonly sakthaiModelOptions = computed(() => {
    const fromHub = this.hubModelsSignal().map((m) => m.id);
    const custom = this.customCandidateOption();
    const list = [
      ...(custom ? [custom] : []),
      ...(fromHub.length > 0 ? fromHub : [this.sakthaiModel]),
    ];
    return Array.from(new Set(list));
  });

  readonly activeCases = computed(() => {
    const allowed = new Set(this.selectedAgents());
    return this.testCases().filter((tc) => allowed.has(tc.agent));
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["hubModels"]) {
      this.hubModelsSignal.set(this.hubModels);
      const preferred = this.hubModels.find((m) => m.id.toLowerCase().includes("sakthai"));
      if (preferred) {
        this.sakthaiModel = preferred.id;
      } else if (this.hubModels[0]) {
        this.sakthaiModel = this.hubModels[0].id;
      }
    }
  }

  ngOnDestroy(): void {
    this.benchController?.abort();
  }

  setWorkbenchMode(mode: "agents" | "specs") {
    if (this.workbenchMode() === mode) return;
    runViewTransition(() => {
      this.workbenchMode.set(mode);
    });
  }

  handleMatrixModelSelect(model: { id: string; repoId: string; name: string }) {
    this.customCandidateOption.set(model.repoId);
    this.sakthaiModel = model.repoId;
  }

  private loadHistory(): HouseOfSakBenchmarkResult[] {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveHistory(next: HouseOfSakBenchmarkResult[]) {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next.slice(0, 20)));
    } catch {
      // ignore storage errors
    }
  }

  selectRunByEvaluatedAt(evaluatedAt: string) {
    const found = this.history().find((r) => r.evaluatedAt === evaluatedAt);
    if (found) {
      this.result.set(found);
    }
  }

  toggleAgent(agent: HouseOfSakAgentId) {
    this.selectedAgents.update((prev) => {
      if (prev.includes(agent)) {
        if (prev.length === 1) return prev;
        return prev.filter((a) => a !== agent);
      }
      return [...prev, agent];
    });
  }

  selectAllAgents() {
    this.selectedAgents.set(["dream", "hope", "care", "joy", "trust", "growth"]);
  }

  stageStatusLabel(agent: HouseOfSakAgentId): string {
    if (this.activeStreamStage() === agent) return "ACTIVE";
    const res = this.result();
    const summary = res?.byAgent.find((a) => a.agent === agent);
    if (summary) {
      return `${summary.sakthaiAvgAccuracy}%`;
    }
    return this.selectedAgents().includes(agent) ? "READY" : "OFF";
  }

  stageStatusClass(agent: HouseOfSakAgentId): string {
    if (this.activeStreamStage() === agent) return "text-[var(--accent-bright)] font-semibold";
    const res = this.result();
    const summary = res?.byAgent.find((a) => a.agent === agent);
    if (summary) {
      return summary.sakthaiPassRate >= 50
        ? "text-[var(--accent)] font-semibold"
        : "text-[var(--accent-secondary)] font-semibold";
    }
    return this.selectedAgents().includes(agent) ? "text-[#9EA0AA]" : "text-[#565863]";
  }

  addCustomCase() {
    const idx = this.testCases().length + 1;
    this.testCases.update((prev) => [
      ...prev,
      {
        id: `hos-custom-${Date.now()}`,
        agent: "care",
        title: `Custom Agent Scenario #${idx}`,
        language: "Thai/EN",
        prompt: "ช่วยสรุปแผนพักผ่อนและตั้งเวลาแจ้งเตือน 20:30 ICT",
        expectedTool: "schedule_checkin",
        sakthaiResponse: `<tool_call>\n{"name": "schedule_checkin", "arguments": {"agent_lane": "care", "time": "20:30", "timezone": "Asia/Bangkok"}}\n</tool_call>`,
        baselineResponse: "Sure, I recommend resting at 8:30 PM tonight.",
        sakthaiLocalLatencyMs: null,
        baselineLocalLatencyMs: null,
      },
    ]);
  }

  removeCase(id: string) {
    this.testCases.update((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  }

  resetDefaultCases() {
    this.testCases.set(DEFAULT_HOUSE_OF_SAK_TEST_CASES.map((tc) => ({ ...tc })));
  }

  stopSuite() {
    this.benchController?.abort();
    this.running.set(false);
    this.activeStreamStage.set(null);
  }

  async runSuite() {
    const casesToRun = this.activeCases();
    if (casesToRun.length === 0 || this.running()) return;

    this.benchController?.abort();
    const controller = new AbortController();
    this.benchController = controller;

    this.running.set(true);
    this.error.set(null);
    this.showTerminal.set(true);
    this.terminalLogs.set([]);
    this.activeStreamStage.set(null);

    try {
      const data = await this.api.streamHouseOfSakBenchmark(
        {
          sakthaiModel: this.sakthaiModel,
          baselineModel: this.baselineModel,
          passThreshold: this.passThreshold,
          executeLiveSakthai: this.executeLiveSakthai(),
          testCases: casesToRun,
        },
        {
          signal: controller.signal,
          onLog: (logEvent) => {
            this.terminalLogs.update((prev) => [...prev, logEvent]);
            if (logEvent.agent) {
              this.activeStreamStage.set(logEvent.agent);
            }
          },
        }
      );
      this.result.set(data);
      const updated = [data, ...this.history()].slice(0, 20);
      this.history.set(updated);
      this.saveHistory(updated);
      this.audio.playBenchmarkComplete(data.summary.sakthaiPassRate >= 50);
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg =
          err instanceof Error ? err.message : "Failed to run House of Sak agent benchmark.";
        this.error.set(msg);
        this.audio.playError();
        this.terminalLogs.update((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            ts: new Date().toISOString(),
            elapsedMs: prev.length > 0 ? prev[prev.length - 1].elapsedMs : 0,
            level: "error",
            stage: "stream_error",
            message: msg,
          },
        ]);
      }
    } finally {
      this.running.set(false);
      this.activeStreamStage.set(null);
      if (this.benchController === controller) {
        this.benchController = null;
      }
    }
  }

  clearHistory() {
    this.history.set([]);
    this.diffBaselineId.set(null);
    this.diffCandidateId.set(null);
    this.saveHistory([]);
  }

  exportHistoryJson() {
    const payload = {
      schema: "sakthai-benchmark-snapshots-v1",
      exportedAt: new Date().toISOString(),
      runs: this.history(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-benchmark-snapshots-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async importHistoryJson(event: Event) {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { runs?: unknown[] } | unknown[];
      const rawRuns = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.runs)
          ? parsed.runs
          : [];
      const valid = rawRuns.filter(
        (r): r is HouseOfSakBenchmarkResult =>
          Boolean(r) &&
          typeof r === "object" &&
          typeof (r as HouseOfSakBenchmarkResult).evaluatedAt === "string" &&
          Boolean((r as HouseOfSakBenchmarkResult).summary) &&
          Array.isArray((r as HouseOfSakBenchmarkResult).byAgent)
      );
      if (valid.length > 0) {
        const existing = new Set(this.history().map((h) => h.evaluatedAt));
        const merged = [
          ...valid.filter((v) => !existing.has(v.evaluatedAt)),
          ...this.history(),
        ].slice(0, 20);
        this.history.set(merged);
        this.saveHistory(merged);
        this.audio.playBenchmarkComplete(true);
      }
    } catch {
      this.error.set("Could not parse benchmark snapshot JSON file.");
      this.audio.playError();
    } finally {
      if (input) input.value = "";
    }
  }

  exportBenchmarkCsv() {
    const res = this.result();
    if (!res) return;
    const headers = [
      "Agent",
      "Case",
      "Language",
      "SakThai Predicted",
      "SakThai Routing %",
      "SakThai Tool %",
      "SakThai Empathy %",
      "SakThai Accuracy %",
      "SakThai Latency ms",
      "Baseline Accuracy %",
      "Baseline Latency ms",
      "Passed",
    ];
    const rows = res.cases.map((c) => [
      c.agent,
      c.title,
      c.language,
      c.sakthai.predictedAgent,
      c.sakthai.routingAccuracy,
      c.sakthai.toolValidity,
      c.sakthai.empathyFidelity,
      c.sakthai.overallAccuracy,
      c.sakthai.effectiveLatencyMs,
      c.baseline.overallAccuracy,
      c.baseline.effectiveLatencyMs,
      c.sakthai.passed ? "PASS" : "BELOW",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "house-of-sak-agent-benchmark.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  shortModel(id: string): string {
    return shortWorkbenchModel(id);
  }
}
