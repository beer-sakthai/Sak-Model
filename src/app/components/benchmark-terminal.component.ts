import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
  computed,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import type {
  BenchmarkLogEvent,
  BenchmarkLogLevel,
  HouseOfSakAgentId,
  HouseOfSakBenchmarkResult,
} from "../../types/studio";

type TerminalViewMode = "stream" | "diff";
type LevelFilter = "all" | "agent" | "runtime" | "metric" | "alerts";
type AgentFilter = "all" | HouseOfSakAgentId;
type DiffFilter = "all" | "regressions" | "changes";

interface TerminalStageDiffRow {
  agent: HouseOfSakAgentId;
  baseAcc: number;
  candAcc: number;
  accDelta: number;
  baseP50: number;
  candP50: number;
  p50Delta: number;
  basePass: boolean;
  candPass: boolean;
  status: "regressed" | "improved" | "steady";
  marker: "-" | "+" | " ";
  transition: string;
}

const SAK_STAGES: HouseOfSakAgentId[] = ["dream", "hope", "care", "joy", "trust", "growth"];

const LEVEL_OPTIONS: Array<{ id: LevelFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "agent", label: "Agent" },
  { id: "runtime", label: "Runtime" },
  { id: "metric", label: "Metric" },
  { id: "alerts", label: "Warn / Err" },
];

const AGENT_OPTIONS: Array<{ id: AgentFilter; label: string }> = [
  { id: "all", label: "All Stages" },
  { id: "dream", label: "Dream" },
  { id: "hope", label: "Hope" },
  { id: "care", label: "Care" },
  { id: "joy", label: "Joy" },
  { id: "trust", label: "Trust" },
  { id: "growth", label: "Growth" },
];

@Component({
  selector: "app-benchmark-terminal",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="atelier-panel rounded-2xl overflow-hidden">
      <div class="metallic-hairline"></div>
      <!-- Terminal Header Bar -->
      <div class="px-4 sm:px-5 py-3.5 bg-[#121216] border-b border-[#26262C] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3 text-xs">
          <div class="flex items-center gap-2.5">
            <span class="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span class="w-2 h-2 rounded-full bg-[#D4AF37]"></span>
              <span class="w-2 h-2 rounded-full bg-[#C0C2C9]"></span>
              <span class="w-2 h-2 rounded-full bg-[#B87333]"></span>
            </span>
            @if (streaming) {
              <span
                class="w-2 h-2 rounded-full bg-[var(--accent-bright)] animate-pulse shrink-0"
                aria-hidden="true"
              ></span>
            }
            <h2 class="text-sm font-semibold text-[#ECECEF]">
              Live Execution Terminal
            </h2>
          </div>

          <!-- Terminal View Switcher: Live Stream | Regression Diff -->
          <div class="inline-flex items-center gap-0.5 p-0.5 bg-[#0A0A0D] border border-[#26262C] rounded-lg">
            <button
              type="button"
              (click)="viewMode.set('stream')"
              [class]="
                viewMode() === 'stream'
                  ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
              "
            >
              Live Stream ({{ logsSignal().length }})
            </button>
            <button
              type="button"
              (click)="viewMode.set('diff')"
              [class]="
                viewMode() === 'diff'
                  ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
              "
            >
              Regression Diff ({{ savedRunsSignal().length }})
            </button>
          </div>

          @if (viewMode() === 'stream' && latestElapsedMs() > 0) {
            <span class="font-mono text-[var(--accent-bright)] tabular-nums">
              {{ latestElapsedMs() }} ms elapsed
            </span>
          }
          @if (activeModel && viewMode() === 'stream') {
            <span class="font-mono text-[#7D808A] truncate max-w-[220px] hidden xl:inline">
              {{ activeModel }}
            </span>
          }
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          @if (streaming) {
            <button
              type="button"
              (click)="stopStream.emit()"
              class="px-3 py-1.5 text-xs font-semibold text-[#ECECEF] bg-[#21150D] border border-[var(--accent-secondary)] rounded-md hover:border-[var(--accent-bright)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Stop Stream
            </button>
          }

          @if (viewMode() === 'stream') {
            <button
              type="button"
              (click)="autoScroll.set(!autoScroll())"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Follow: {{ autoScroll() ? 'ON' : 'OFF' }}
            </button>
            <button
              type="button"
              (click)="expandAll.set(!expandAll())"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Payloads: {{ expandAll() ? 'Open' : 'Compact' }}
            </button>
            <button
              type="button"
              (click)="copyLogs()"
              [disabled]="filteredLogs().length === 0"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              {{ copied() ? 'Copied' : 'Copy' }}
            </button>
            <button
              type="button"
              (click)="downloadLogFile()"
              [disabled]="filteredLogs().length === 0"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export .log
            </button>
            <button
              type="button"
              (click)="handleClear()"
              [disabled]="logsSignal().length === 0 || streaming"
              class="px-2.5 py-1.5 text-xs font-medium text-[#8E919B] hover:text-[#D68E5C] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Clear
            </button>
          } @else {
            <button
              type="button"
              (click)="swapDiffRuns()"
              [disabled]="savedRunsSignal().length < 2"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Swap A ⇄ B
            </button>
            <button
              type="button"
              (click)="copyDiff()"
              [disabled]="!terminalDiff()"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              {{ diffCopied() ? 'Copied' : 'Copy Diff' }}
            </button>
            <button
              type="button"
              (click)="downloadDiffFile()"
              [disabled]="!terminalDiff()"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export .diff
            </button>
          }
        </div>
      </div>

      <!-- LIVE STREAM MODE -->
      @if (viewMode() === 'stream') {
        <!-- Filter & Search Rail -->
        <div class="px-4 sm:px-5 py-2.5 bg-[#0B0B0D] border-b border-[#222228] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <!-- Level filter -->
            <div class="inline-flex items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg">
              @for (opt of levelOptions; track opt.id) {
                <button
                  type="button"
                  (click)="levelFilter.set(opt.id)"
                  [class]="
                    levelFilter() === opt.id
                      ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                      : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                  "
                >
                  {{ opt.label }}
                </button>
              }
            </div>

            <!-- Sak Cycle stage filter -->
            <div class="inline-flex flex-wrap items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg">
              @for (ag of agentOptions; track ag.id) {
                <button
                  type="button"
                  (click)="agentFilter.set(ag.id)"
                  [class]="
                    agentFilter() === ag.id
                      ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                      : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                  "
                >
                  {{ ag.label }}
                </button>
              }
            </div>
          </div>

          <input
            type="text"
            [ngModel]="searchTerm()"
            (ngModelChange)="searchTerm.set($event)"
            placeholder="Filter events by stage, tool, prompt, or ms..."
            class="w-full xl:w-72 px-3 py-1.5 text-xs font-mono bg-[#141418] border border-[#26262C] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
          />
        </div>

        <!-- Streaming Log Viewport -->
        <div
          #scrollContainer
          class="bg-[#070708] font-mono text-xs leading-relaxed max-h-[340px] min-h-[190px] overflow-y-auto divide-y divide-[#141418]"
        >
          @if (filteredLogs().length === 0) {
            <div class="py-12 px-6 text-center space-y-1.5">
              <p class="text-sm font-sans font-medium text-[#B5B7C0]">
                @if (logsSignal().length === 0) {
                  Terminal stream idle — click Run Agent Benchmark to observe real-time Sak Cycle execution
                } @else {
                  No log events match your active filters
                }
              </p>
              <p class="text-xs font-sans text-[#7D808A]">
                Streams live SSE events from the Express benchmark pipeline: suite init, agent dispatch, local GGUF token chunks, routing accuracy, and tool-call JSON payloads.
              </p>
            </div>
          } @else {
            @for (ev of filteredLogs(); track ev.id) {
              <div
                (click)="ev.detail ? toggleRow(ev.id) : null"
                [class]="
                  ev.detail
                    ? 'px-4 sm:px-5 py-2 hover:bg-[#111116] transition-colors cursor-pointer'
                    : 'px-4 sm:px-5 py-2 hover:bg-[#111116] transition-colors'
                "
              >
                <div class="flex items-start gap-2.5 sm:gap-3">
                  <span class="text-[#6B6E78] tabular-nums shrink-0 w-[62px]">
                    +{{ ev.elapsedMs }}ms
                  </span>

                  <span [class]="levelClass(ev.level) + ' shrink-0 w-[60px] font-semibold uppercase'">
                    {{ ev.level }}
                  </span>

                  <span class="text-[#8E919B] shrink-0 w-[104px] truncate hidden sm:inline">
                    {{ ev.stage }}
                  </span>

                  @if (ev.agent) {
                    <span class="text-[var(--accent)] shrink-0 w-[54px] capitalize">
                      {{ ev.agent }}
                    </span>
                  } @else {
                    <span class="text-[#4B4D57] shrink-0 w-[54px]">cycle</span>
                  }

                  <span class="text-[#ECECEF] flex-1 min-w-0 break-words">
                    {{ ev.message }}
                  </span>

                  @if (ev.detail) {
                    <span class="text-[#7D808A] shrink-0 text-[11px] select-none">
                      {{ isExpanded(ev.id) ? 'hide' : 'inspect' }}
                    </span>
                  }
                </div>

                @if (ev.detail && isExpanded(ev.id)) {
                  <pre class="mt-2 sm:ml-[62px] p-3 rounded-lg bg-[#0D0D11] border border-[#222228] text-[11px] text-[#C5C7D0] whitespace-pre-wrap break-words overflow-x-auto">{{ ev.detail }}</pre>
                }
              </div>
            }
          }
        </div>
      } @else {
        <!-- REGRESSION DIFF TERMINAL MODE -->
        <div class="px-4 sm:px-5 py-3 bg-[#0B0B0D] border-b border-[#222228] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          @if (savedRunsSignal().length >= 2) {
            <div class="flex flex-wrap items-center gap-2.5 text-xs font-mono">
              <label class="inline-flex items-center gap-1.5 text-[#8E919B]">
                <span>--- A:</span>
                <select
                  [ngModel]="effectiveBaseId()"
                  (ngModelChange)="selectedBaseId.set($event)"
                  name="termDiffBase"
                  class="px-2.5 py-1 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-md text-[#ECECEF]"
                >
                  @for (r of savedRunsSignal(); track r.evaluatedAt; let idx = $index) {
                    <option [value]="r.evaluatedAt">
                      Run #{{ savedRunsSignal().length - idx }} · {{ shortModel(r.sakthaiModel) }} ({{ r.summary.sakthaiAvgAccuracy }}%)
                    </option>
                  }
                </select>
              </label>

              <label class="inline-flex items-center gap-1.5 text-[var(--accent-bright)]">
                <span>+++ B:</span>
                <select
                  [ngModel]="effectiveCandId()"
                  (ngModelChange)="selectedCandId.set($event)"
                  name="termDiffCand"
                  class="px-2.5 py-1 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-md text-[#ECECEF]"
                >
                  @for (r of savedRunsSignal(); track r.evaluatedAt; let idx = $index) {
                    <option [value]="r.evaluatedAt">
                      Run #{{ savedRunsSignal().length - idx }} · {{ shortModel(r.sakthaiModel) }} ({{ r.summary.sakthaiAvgAccuracy }}%)
                    </option>
                  }
                </select>
              </label>
            </div>

            <div class="inline-flex items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg self-start lg:self-auto">
              <button
                type="button"
                (click)="diffFilter.set('all')"
                [class]="
                  diffFilter() === 'all'
                    ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                    : 'px-2.5 py-1 text-[11px] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                "
              >
                All Stages (6)
              </button>
              <button
                type="button"
                (click)="diffFilter.set('changes')"
                [class]="
                  diffFilter() === 'changes'
                    ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                    : 'px-2.5 py-1 text-[11px] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                "
              >
                Changed Only
              </button>
              <button
                type="button"
                (click)="diffFilter.set('regressions')"
                [class]="
                  diffFilter() === 'regressions'
                    ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#21150D] text-[var(--accent-secondary)] cursor-pointer'
                    : 'px-2.5 py-1 text-[11px] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                "
              >
                Regressions
              </button>
            </div>
          } @else {
            <p class="text-xs font-mono text-[#9EA0AA]">
              $ sakthai-bench diff --requires 2 saved runs ({{ savedRunsSignal().length }} captured so far)
            </p>
          }
        </div>

        <!-- Unified Terminal Diff Output -->
        <div class="bg-[#070708] font-mono text-xs leading-relaxed max-h-[360px] min-h-[200px] overflow-y-auto p-4 sm:p-5 space-y-3">
          @if (terminalDiff(); as diff) {
            <!-- Unified Diff Header -->
            <div class="space-y-1 pb-3 border-b border-[#1D1D24]">
              <p class="text-[#8E919B]">
                $ sakthai-bench diff --baseline {{ shortModel(diff.base.sakthaiModel) }} --candidate {{ shortModel(diff.cand.sakthaiModel) }}
              </p>
              <p class="text-[var(--accent-secondary)]">
                --- a/baseline  acc={{ diff.base.summary.sakthaiAvgAccuracy }}%  p50={{ diff.base.summary.sakthaiP50Ms }}ms  pass={{ diff.base.summary.sakthaiPassRate }}%
              </p>
              <p class="text-[var(--accent-bright)]">
                +++ b/candidate acc={{ diff.cand.summary.sakthaiAvgAccuracy }}%  p50={{ diff.cand.summary.sakthaiP50Ms }}ms  pass={{ diff.cand.summary.sakthaiPassRate }}%
              </p>
              <p
                [class]="
                  diff.regressedCount > 0
                    ? 'pt-1 font-semibold text-[var(--accent-secondary)]'
                    : diff.improvedCount > 0 || diff.accDelta > 0
                      ? 'pt-1 font-semibold text-[var(--accent-bright)]'
                      : 'pt-1 font-semibold text-[#D2D4DC]'
                "
              >
                @@ {{ diff.verdict }} | delta_acc={{ fmtDelta(diff.accDelta) }} pts | delta_p50={{ fmtIntDelta(diff.p50Delta) }}ms | delta_pass={{ fmtDelta(diff.passDelta) }}% @@
              </p>
            </div>

            <!-- Per-Stage Pass-Fail Diff Lines -->
            <div class="space-y-1">
              @if (filteredDiffRows().length === 0) {
                <p class="text-[#8E919B] py-4">No stages match the selected diff filter.</p>
              } @else {
                @for (row of filteredDiffRows(); track row.agent) {
                  <div
                    [class]="
                      row.status === 'regressed'
                        ? 'px-3 py-1.5 rounded bg-[#1B120C] border-l-2 border-[var(--accent-secondary)] text-[#ECECEF] flex flex-wrap items-center justify-between gap-2'
                        : row.status === 'improved'
                          ? 'px-3 py-1.5 rounded bg-[#17140A] border-l-2 border-[var(--accent)] text-[#ECECEF] flex flex-wrap items-center justify-between gap-2'
                          : 'px-3 py-1.5 rounded bg-[#0C0C0F] border-l-2 border-[#2A2A34] text-[#B5B7C0] flex flex-wrap items-center justify-between gap-2'
                    "
                  >
                    <div class="flex items-center gap-3">
                      <span
                        [class]="
                          row.status === 'regressed'
                            ? 'text-[var(--accent-secondary)] font-bold w-3'
                            : row.status === 'improved'
                              ? 'text-[var(--accent-bright)] font-bold w-3'
                              : 'text-[#6B6E78] w-3'
                        "
                      >
                        {{ row.marker }}
                      </span>
                      <span class="uppercase font-semibold w-16 text-[#ECECEF]">{{ row.agent }}</span>
                      <span
                        [class]="
                          row.status === 'regressed'
                            ? 'text-[var(--accent-secondary)] font-semibold w-24'
                            : row.status === 'improved'
                              ? 'text-[var(--accent-bright)] font-semibold w-24'
                              : 'text-[#9EA0AA] w-24'
                        "
                      >
                        {{ row.transition }}
                      </span>
                    </div>

                    <div class="flex flex-wrap items-center gap-4 tabular-nums">
                      <span>
                        acc: {{ row.baseAcc }}% → <strong class="text-[#ECECEF]">{{ row.candAcc }}%</strong>
                        (<span
                          [class]="
                            row.accDelta < 0
                              ? 'text-[var(--accent-secondary)]'
                              : row.accDelta > 0
                                ? 'text-[var(--accent-bright)]'
                                : 'text-[#8E919B]'
                          "
                        >{{ fmtDelta(row.accDelta) }}</span>)
                      </span>
                      <span class="text-[#9EA0AA]">
                        p50: {{ row.baseP50 }}ms → {{ row.candP50 }}ms ({{ fmtIntDelta(row.p50Delta) }}ms)
                      </span>
                    </div>
                  </div>
                }
              }
            </div>
          } @else {
            <div class="py-10 text-center space-y-3 font-sans">
              <p class="text-sm font-medium text-[#ECECEF]">
                Capture at least 2 House of Sak benchmark runs to activate terminal Pass-Fail regression diffing
              </p>
              <p class="text-xs text-[#8E919B] max-w-lg mx-auto">
                Every run is stored automatically in your browser. Run the benchmark twice (e.g., comparing 0.5B vs 3.0B or adjusting responses/thresholds) to inspect unified Pass-Fail regression diffs directly inside this terminal.
              </p>
              <button
                type="button"
                (click)="requestRun.emit()"
                [disabled]="streaming"
                class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
              >
                Run Benchmark Now
              </button>
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class BenchmarkTerminalComponent implements OnChanges {
  @Input() logs: BenchmarkLogEvent[] = [];
  @Input() streaming = false;
  @Input() activeModel = "";
  @Input() savedRuns: HouseOfSakBenchmarkResult[] = [];

  @Output() clearLogs = new EventEmitter<void>();
  @Output() stopStream = new EventEmitter<void>();
  @Output() requestRun = new EventEmitter<void>();

  @ViewChild("scrollContainer") scrollContainer?: ElementRef<HTMLDivElement>;

  readonly levelOptions = LEVEL_OPTIONS;
  readonly agentOptions = AGENT_OPTIONS;

  readonly viewMode = signal<TerminalViewMode>("stream");
  readonly logsSignal = signal<BenchmarkLogEvent[]>([]);
  readonly savedRunsSignal = signal<HouseOfSakBenchmarkResult[]>([]);
  readonly levelFilter = signal<LevelFilter>("all");
  readonly agentFilter = signal<AgentFilter>("all");
  readonly diffFilter = signal<DiffFilter>("all");
  readonly selectedBaseId = signal<string | null>(null);
  readonly selectedCandId = signal<string | null>(null);
  readonly searchTerm = signal<string>("");
  readonly autoScroll = signal<boolean>(true);
  readonly expandAll = signal<boolean>(false);
  readonly expandedIds = signal<Set<string>>(new Set());
  readonly copied = signal<boolean>(false);
  readonly diffCopied = signal<boolean>(false);

  readonly latestElapsedMs = computed(() => {
    const list = this.logsSignal();
    return list.length > 0 ? list[list.length - 1].elapsedMs : 0;
  });

  readonly filteredLogs = computed(() => {
    const level = this.levelFilter();
    const agent = this.agentFilter();
    const q = this.searchTerm().trim().toLowerCase();

    return this.logsSignal().filter((ev) => {
      if (level === "alerts") {
        if (ev.level !== "warn" && ev.level !== "error") return false;
      } else if (level !== "all" && ev.level !== level) {
        return false;
      }
      if (agent !== "all" && ev.agent !== agent) {
        return false;
      }
      if (q) {
        const hay = `${ev.stage} ${ev.agent ?? ""} ${ev.message} ${ev.detail ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly effectiveCandId = computed(() => {
    const runs = this.savedRunsSignal();
    const chosen = this.selectedCandId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[0]?.evaluatedAt ?? "";
  });

  readonly effectiveBaseId = computed(() => {
    const runs = this.savedRunsSignal();
    const chosen = this.selectedBaseId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[1]?.evaluatedAt ?? runs[0]?.evaluatedAt ?? "";
  });

  readonly terminalDiff = computed(() => {
    const runs = this.savedRunsSignal();
    if (runs.length < 2) return null;
    const base = runs.find((r) => r.evaluatedAt === this.effectiveBaseId()) ?? runs[1];
    const cand = runs.find((r) => r.evaluatedAt === this.effectiveCandId()) ?? runs[0];
    if (!base || !cand) return null;

    const accDelta = Number((cand.summary.sakthaiAvgAccuracy - base.summary.sakthaiAvgAccuracy).toFixed(1));
    const p50Delta = Math.round(cand.summary.sakthaiP50Ms - base.summary.sakthaiP50Ms);
    const passDelta = Number((cand.summary.sakthaiPassRate - base.summary.sakthaiPassRate).toFixed(1));

    const rows: TerminalStageDiffRow[] = SAK_STAGES.map((agent) => {
      const b = base.byAgent.find((a) => a.agent === agent);
      const c = cand.byAgent.find((a) => a.agent === agent);
      const baseAcc = b?.sakthaiAvgAccuracy ?? 0;
      const candAcc = c?.sakthaiAvgAccuracy ?? 0;
      const accD = Number((candAcc - baseAcc).toFixed(1));
      const baseP50 = b?.sakthaiP50LatencyMs ?? 0;
      const candP50 = c?.sakthaiP50LatencyMs ?? 0;
      const p50D = Math.round(candP50 - baseP50);
      const basePass = (b?.sakthaiPassRate ?? 0) >= 50;
      const candPass = (c?.sakthaiPassRate ?? 0) >= 50;

      let status: "regressed" | "improved" | "steady" = "steady";
      let marker: "-" | "+" | " " = " ";
      let transition = `${basePass ? "PASS" : "FAIL"} -> ${candPass ? "PASS" : "FAIL"}`;

      if (basePass && !candPass) {
        status = "regressed";
        marker = "-";
      } else if (!basePass && candPass) {
        status = "improved";
        marker = "+";
      } else if (accD <= -2.5) {
        status = "regressed";
        marker = "-";
        transition = "PASS (DROP)";
      } else if (accD >= 2.5) {
        status = "improved";
        marker = "+";
        transition = "PASS (GAIN)";
      }

      return {
        agent,
        baseAcc,
        candAcc,
        accDelta: accD,
        baseP50,
        candP50,
        p50Delta: p50D,
        basePass,
        candPass,
        status,
        marker,
        transition,
      };
    });

    const regressedCount = rows.filter((r) => r.status === "regressed").length;
    const improvedCount = rows.filter((r) => r.status === "improved").length;

    const verdict =
      regressedCount > 0
        ? `REGRESSION ALERT: ${regressedCount} STAGE(S) DEGRADED`
        : improvedCount > 0 || accDelta > 0
          ? `PASS · IMPROVED (+${improvedCount} STAGE GAIN)`
          : "OK · ZERO REGRESSIONS DETECTED";

    return {
      base,
      cand,
      accDelta,
      p50Delta,
      passDelta,
      regressedCount,
      improvedCount,
      verdict,
      rows,
    };
  });

  readonly filteredDiffRows = computed(() => {
    const diff = this.terminalDiff();
    if (!diff) return [];
    const filter = this.diffFilter();
    if (filter === "regressions") return diff.rows.filter((r) => r.status === "regressed");
    if (filter === "changes") return diff.rows.filter((r) => r.status !== "steady");
    return diff.rows;
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["logs"]) {
      this.logsSignal.set(this.logs ?? []);
      if (this.autoScroll() && this.viewMode() === "stream") {
        queueMicrotask(() => {
          const el = this.scrollContainer?.nativeElement;
          if (el) {
            el.scrollTop = el.scrollHeight;
          }
        });
      }
    }
    if (changes["savedRuns"]) {
      this.savedRunsSignal.set(this.savedRuns ?? []);
    }
  }

  shortModel(id: string): string {
    return id.includes("/") ? id.split("/").slice(1).join("/") : id;
  }

  fmtDelta(val: number): string {
    return val > 0 ? `+${val}` : String(val);
  }

  fmtIntDelta(val: number): string {
    return val > 0 ? `+${val}` : String(val);
  }

  swapDiffRuns(): void {
    const prevBase = this.effectiveBaseId();
    const prevCand = this.effectiveCandId();
    this.selectedBaseId.set(prevCand);
    this.selectedCandId.set(prevBase);
  }

  levelClass(level: BenchmarkLogLevel): string {
    switch (level) {
      case "agent":
        return "text-[var(--accent-bright)]";
      case "runtime":
        return "text-[#D2D4DC]";
      case "metric":
        return "text-[var(--accent)]";
      case "warn":
      case "error":
        return "text-[var(--accent-secondary)]";
      default:
        return "text-[#9EA0AA]";
    }
  }

  isExpanded(id: string): boolean {
    return this.expandAll() || this.expandedIds().has(id);
  }

  toggleRow(id: string): void {
    this.expandedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  handleClear(): void {
    this.expandedIds.set(new Set());
    this.clearLogs.emit();
  }

  private formatPlainText(): string {
    return this.filteredLogs()
      .map((ev) => {
        const header = `[+${ev.elapsedMs}ms] [${ev.level.toUpperCase()}] [${ev.stage}]${ev.agent ? ` [${ev.agent}]` : ""} ${ev.message}`;
        return ev.detail ? `${header}\n  ${ev.detail.replace(/\n/g, "\n  ")}` : header;
      })
      .join("\n");
  }

  private formatUnifiedDiff(): string {
    const diff = this.terminalDiff();
    if (!diff) return "";
    const lines = [
      `$ sakthai-bench diff --baseline ${this.shortModel(diff.base.sakthaiModel)} --candidate ${this.shortModel(diff.cand.sakthaiModel)}`,
      `--- a/baseline  acc=${diff.base.summary.sakthaiAvgAccuracy}%  p50=${diff.base.summary.sakthaiP50Ms}ms  pass=${diff.base.summary.sakthaiPassRate}%`,
      `+++ b/candidate acc=${diff.cand.summary.sakthaiAvgAccuracy}%  p50=${diff.cand.summary.sakthaiP50Ms}ms  pass=${diff.cand.summary.sakthaiPassRate}%`,
      `@@ ${diff.verdict} | delta_acc=${this.fmtDelta(diff.accDelta)} pts | delta_p50=${this.fmtIntDelta(diff.p50Delta)}ms @@`,
      ...diff.rows.map(
        (r) =>
          `${r.marker} ${r.agent.padEnd(7)} ${r.transition.padEnd(13)} acc: ${r.baseAcc}% -> ${r.candAcc}% (${this.fmtDelta(r.accDelta)})  p50: ${r.baseP50}ms -> ${r.candP50}ms (${this.fmtIntDelta(r.p50Delta)}ms)`
      ),
    ];
    return lines.join("\n");
  }

  async copyLogs(): Promise<void> {
    const text = this.formatPlainText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }

  downloadLogFile(): void {
    const text = this.formatPlainText();
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-benchmark-trace-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async copyDiff(): Promise<void> {
    const text = this.formatUnifiedDiff();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.diffCopied.set(true);
      setTimeout(() => this.diffCopied.set(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }

  downloadDiffFile(): void {
    const text = this.formatUnifiedDiff();
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-regression-${Date.now()}.diff`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
