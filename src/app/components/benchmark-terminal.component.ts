import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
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
import {
  type TerminalBadgeTone,
  advanceTypewriterProgress,
  countGraphemes,
  deriveTerminalStreamState,
  sliceTypewriterText,
} from "../utils/terminal-typewriter";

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

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

@Component({
  selector: "app-benchmark-terminal",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="atelier-panel rounded-2xl overflow-hidden">
      <div class="metallic-hairline"></div>
      <!-- Terminal Header Bar -->
      <div class="px-4 sm:px-5 py-3.5 bg-[#121216] border-b border-[#26262C] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs">
          <div class="flex items-center gap-2.5">
            <span class="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span class="w-2 h-2 rounded-full bg-[#D4AF37]"></span>
              <span class="w-2 h-2 rounded-full bg-[#C0C2C9]"></span>
              <span class="w-2 h-2 rounded-full bg-[#B87333]"></span>
            </span>
            <h2 class="text-sm font-semibold text-[#ECECEF]">
              Live Execution Terminal
            </h2>
          </div>

          <!-- Glowing Live Stream Status Badge -->
          <span
            [class]="statusBadgeClasses()"
            role="status"
            aria-live="polite"
          >
            <span [class]="statusDotClasses()" aria-hidden="true"></span>
            <span>{{ activeBadgeLabel() }}</span>
          </span>

          <!-- Active Sak Cycle Stage Glowing Badge (shown while streaming / typing) -->
          @if (isVisuallyStreaming() && streamStatus().activeStageLabel) {
            <span [class]="stageBadgeClasses(streamStatus().activeStageTone)">
              <span>{{ streamStatus().activeStageLabel }}</span>
            </span>
          }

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
              (click)="toggleTypewriterMode()"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              title="Toggle smooth typewriter animation or instant reveal"
            >
              Type: {{ typewriterEnabled() ? 'Smooth' : 'Instant' }}
            </button>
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

        <!-- Live Model Token Generation Ribbon (Typewriter Stream Preview) -->
        @if (showTokenRibbon()) {
          <div class="terminal-token-ribbon px-4 sm:px-5 py-3">
            @if (isTokenRibbonTyping() || streamStatus().isGeneratingTokens) {
              <div class="terminal-token-ribbon-sheen" aria-hidden="true"></div>
            }
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div class="flex flex-wrap items-center gap-2">
                <span [class]="tokenRibbonBadgeClasses()">
                  <span [class]="tokenRibbonDotClasses()" aria-hidden="true"></span>
                  <span>
                    {{
                      streamStatus().liveTokenSource === 'gguf'
                        ? (isTokenRibbonTyping() || streamStatus().isGeneratingTokens ? 'Live GGUF Token Stream' : 'GGUF Output Captured')
                        : (isTokenRibbonTyping() || streamStatus().isGeneratingTokens ? 'Streaming Model Output' : 'Latest Model Output')
                    }}
                  </span>
                </span>
                @if (streamStatus().activeStageLabel) {
                  <span class="font-mono text-[11px] text-[#C5C7D0]">
                    {{ streamStatus().activeStageLabel }}
                  </span>
                }
              </div>

              <div class="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                @if (streamStatus().totalTokens > 0) {
                  <span class="text-[#F0D37A]">
                    {{ streamStatus().totalTokens }} tok
                  </span>
                }
                @if (streamStatus().tokensPerSec) {
                  <span class="text-[#C0C2C9]">
                    {{ streamStatus().tokensPerSec }} tok/s
                  </span>
                }
                @if (streamStatus().completedCases > 0) {
                  <span class="text-[#8E919B]">
                    {{ streamStatus().completedCases }} scored
                  </span>
                }
              </div>
            </div>

            <div class="font-mono text-xs leading-relaxed text-[#ECECEF] bg-[#070709]/90 border border-[#25252D] rounded-lg px-3.5 py-2.5 max-h-[110px] overflow-y-auto whitespace-pre-wrap break-words">
              <span>{{ visibleTokenText() }}</span>@if (isTokenRibbonTyping() || streamStatus().isGeneratingTokens) {<span class="terminal-typewriter-caret" aria-hidden="true"></span>}
            </div>
          </div>
        }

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
                [class]="rowContainerClass(ev)"
              >
                <div class="flex items-start gap-2.5 sm:gap-3">
                  <span class="text-[#6B6E78] tabular-nums shrink-0 w-[62px]">
                    +{{ ev.elapsedMs }}ms
                  </span>

                  <span [class]="levelClass(ev.level) + ' shrink-0 w-[60px] font-semibold uppercase'">
                    {{ ev.level }}
                  </span>

                  <span class="text-[#8E919B] shrink-0 w-[108px] truncate hidden sm:inline">
                    {{ ev.stage }}
                  </span>

                  @if (ev.agent) {
                    <span [class]="agentCellClass(ev)">
                      {{ ev.agent }}
                    </span>
                  } @else {
                    <span class="text-[#4B4D57] shrink-0 w-[54px]">cycle</span>
                  }

                  <span class="text-[#ECECEF] flex-1 min-w-0 break-words">
                    <span>{{ visibleMessageFor(ev) }}</span>@if (isRowActivelyTyping(ev.id)) {<span class="terminal-typewriter-caret" aria-hidden="true"></span>}
                  </span>

                  @if (ev.stage === 'gguf_stream' && ev.tokenCount) {
                    <span class="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-[#1A160B] border border-[#D4AF37]/40 text-[10px] text-[#F0D37A] tabular-nums shrink-0">
                      {{ ev.tokenCount }} tok
                    </span>
                  }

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
                        ? 'px-3 py-1.5 rounded bg-[#1B120C] border border-[#5C3A21] text-[#ECECEF] flex flex-wrap items-center justify-between gap-2'
                        : row.status === 'improved'
                          ? 'px-3 py-1.5 rounded bg-[#17140A] border border-[#4D3D1A] text-[#ECECEF] flex flex-wrap items-center justify-between gap-2'
                          : 'px-3 py-1.5 rounded bg-[#0C0C0F] border border-[#22222A] text-[#B5B7C0] flex flex-wrap items-center justify-between gap-2'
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
export class BenchmarkTerminalComponent implements OnChanges, OnDestroy {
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
  readonly streamingSignal = signal<boolean>(false);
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
  readonly typewriterEnabled = signal<boolean>(!prefersReducedMotion());

  // Typewriter animation reactive state
  private readonly rowRevealMap = signal<Record<string, number>>({});
  readonly activeTypingRowId = signal<string | null>(null);
  private readonly tokenVisibleUnits = signal<number>(0);

  // Internal animation bookkeeping (non-reactive for zero GC churn per rAF frame)
  private readonly seenLogIds = new Set<string>();
  private readonly rowProgressMap = new Map<string, number>();
  private readonly rowTargetLengthMap = new Map<string, number>();
  private readonly typingQueue: string[] = [];
  private currentTokenText = "";
  private currentTokenCaseKey: string | null = null;
  private tokenProgress = 0;
  private tokenTargetLength = 0;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;
  private diffCopiedTimer: ReturnType<typeof setTimeout> | null = null;

  readonly streamStatus = computed(() =>
    deriveTerminalStreamState(this.logsSignal(), this.streamingSignal())
  );

  readonly isTokenRibbonTyping = computed(() => {
    if (!this.typewriterEnabled()) return false;
    const text = this.streamStatus().liveTokenText;
    if (!text) return false;
    return this.tokenVisibleUnits() < countGraphemes(text);
  });

  readonly isVisuallyStreaming = computed(() => {
    return (
      this.streamingSignal() ||
      this.activeTypingRowId() !== null ||
      this.isTokenRibbonTyping()
    );
  });

  readonly showTokenRibbon = computed(() => {
    return (
      this.viewMode() === "stream" &&
      this.streamStatus().liveTokenText.trim().length > 0
    );
  });

  readonly visibleTokenText = computed(() => {
    const full = this.streamStatus().liveTokenText;
    if (!full) return "";
    if (!this.typewriterEnabled()) return full;
    return sliceTypewriterText(full, this.tokenVisibleUnits());
  });

  readonly activeBadgeLabel = computed(() => {
    const status = this.streamStatus();
    if (status.isActive) return status.badgeLabel;
    if (this.isTokenRibbonTyping() || this.activeTypingRowId() !== null) {
      return status.liveTokenSource === "gguf" ? "Streaming Tokens" : "Streaming Output";
    }
    return status.badgeLabel;
  });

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
    if (changes["streaming"]) {
      this.streamingSignal.set(Boolean(this.streaming));
    }

    if (changes["logs"]) {
      const incoming = this.logs ?? [];
      this.logsSignal.set(incoming);
      this.ingestLogsForTypewriter(incoming);
      this.scrollToBottomIfFollowing();
    }

    if (changes["savedRuns"]) {
      this.savedRunsSignal.set(this.savedRuns ?? []);
    }
  }

  ngOnDestroy(): void {
    this.stopAnimationLoop();
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    if (this.diffCopiedTimer) clearTimeout(this.diffCopiedTimer);
  }

  toggleTypewriterMode(): void {
    const next = !this.typewriterEnabled();
    this.typewriterEnabled.set(next);
    if (!next) {
      this.flushAllPendingTypewriter();
    }
  }

  statusBadgeClasses(): string {
    const status = this.streamStatus();
    const glowing = this.isVisuallyStreaming();
    if (glowing) {
      const tone: TerminalBadgeTone = status.isActive ? status.badgeTone : "gold";
      return `terminal-glow-badge terminal-glow-badge--${tone} terminal-glow-badge--active`;
    }
    if (status.phase === "error") {
      return "terminal-glow-badge terminal-glow-badge--copper";
    }
    return "terminal-glow-badge terminal-glow-badge--settled";
  }

  statusDotClasses(): string {
    const status = this.streamStatus();
    const glowing = this.isVisuallyStreaming();
    if (glowing) {
      const tone: TerminalBadgeTone = status.isActive ? status.badgeTone : "gold";
      return `terminal-glow-dot terminal-glow-dot--${tone} terminal-glow-dot--pulsing`;
    }
    if (status.phase === "error") {
      return "terminal-glow-dot terminal-glow-dot--copper";
    }
    if (status.phase === "complete") {
      return "terminal-glow-dot terminal-glow-dot--silver";
    }
    return "w-1.5 h-1.5 rounded-full bg-[#6B6E78] shrink-0";
  }

  stageBadgeClasses(tone: TerminalBadgeTone): string {
    return `terminal-glow-badge terminal-glow-badge--${tone}`;
  }

  tokenRibbonBadgeClasses(): string {
    const active = this.isTokenRibbonTyping() || this.streamStatus().isGeneratingTokens;
    return active
      ? "terminal-glow-badge terminal-glow-badge--gold terminal-glow-badge--active"
      : "terminal-glow-badge terminal-glow-badge--settled";
  }

  tokenRibbonDotClasses(): string {
    const active = this.isTokenRibbonTyping() || this.streamStatus().isGeneratingTokens;
    return active
      ? "terminal-glow-dot terminal-glow-dot--gold terminal-glow-dot--pulsing"
      : "terminal-glow-dot terminal-glow-dot--silver";
  }

  rowContainerClass(ev: BenchmarkLogEvent): string {
    const base = "px-4 sm:px-5 py-2 hover:bg-[#111116] transition-colors terminal-row-enter";
    const pointer = ev.detail ? " cursor-pointer" : "";
    const active =
      this.isRowActivelyTyping(ev.id) ||
      (this.streamingSignal() && ev.stage === "gguf_stream" && this.logsSignal()[this.logsSignal().length - 1]?.id === ev.id)
        ? " terminal-row-streaming"
        : "";
    return `${base}${pointer}${active}`;
  }

  agentCellClass(ev: BenchmarkLogEvent): string {
    const isCurrent = this.isRowActivelyTyping(ev.id);
    return isCurrent
      ? "text-[#F0D37A] font-semibold shrink-0 w-[54px] capitalize"
      : "text-[var(--accent)] shrink-0 w-[54px] capitalize";
  }

  visibleMessageFor(ev: BenchmarkLogEvent): string {
    if (!this.typewriterEnabled()) {
      return ev.message;
    }
    const revealed = this.rowRevealMap()[ev.id];
    if (revealed === undefined) {
      return ev.message;
    }
    return sliceTypewriterText(ev.message, revealed);
  }

  isRowActivelyTyping(id: string): boolean {
    return this.typewriterEnabled() && this.activeTypingRowId() === id;
  }

  private ingestLogsForTypewriter(incoming: BenchmarkLogEvent[]): void {
    if (incoming.length === 0) {
      this.resetTypewriterState();
      return;
    }

    // If a brand new stream started (logs cleared/replaced with different first ID), reset state
    const firstId = incoming[0].id;
    if (this.seenLogIds.size > 0 && !this.seenLogIds.has(firstId)) {
      this.resetTypewriterState();
    }

    const animateIncoming = this.typewriterEnabled() && (this.streamingSignal() || this.seenLogIds.size > 0 || incoming.length <= 24);
    const nextRevealSnapshot: Record<string, number> = { ...this.rowRevealMap() };
    let queuedAny = false;

    for (const ev of incoming) {
      if (this.seenLogIds.has(ev.id)) continue;
      this.seenLogIds.add(ev.id);

      const totalUnits = countGraphemes(ev.message);
      this.rowTargetLengthMap.set(ev.id, totalUnits);

      if (animateIncoming && totalUnits > 0) {
        this.rowProgressMap.set(ev.id, 0);
        nextRevealSnapshot[ev.id] = 0;
        this.typingQueue.push(ev.id);
        queuedAny = true;
      } else {
        this.rowProgressMap.set(ev.id, totalUnits);
        nextRevealSnapshot[ev.id] = totalUnits;
      }
    }

    this.rowRevealMap.set(nextRevealSnapshot);

    // Sync live token ribbon target
    const status = this.streamStatus();
    const nextTokenText = status.liveTokenText;
    const nextCaseKey = status.activeCaseId ?? status.activeStage ?? null;

    if (!nextTokenText) {
      this.currentTokenText = "";
      this.currentTokenCaseKey = null;
      this.tokenProgress = 0;
      this.tokenTargetLength = 0;
      this.tokenVisibleUnits.set(0);
    } else {
      const targetLen = countGraphemes(nextTokenText);
      const isContinuation =
        this.currentTokenCaseKey === nextCaseKey &&
        this.currentTokenText.length > 0 &&
        nextTokenText.startsWith(this.currentTokenText);

      this.currentTokenCaseKey = nextCaseKey;
      this.currentTokenText = nextTokenText;
      this.tokenTargetLength = targetLen;

      if (!this.typewriterEnabled()) {
        this.tokenProgress = targetLen;
        this.tokenVisibleUnits.set(targetLen);
      } else if (!isContinuation) {
        this.tokenProgress = 0;
        this.tokenVisibleUnits.set(0);
        queuedAny = true;
      } else if (this.tokenProgress < targetLen) {
        queuedAny = true;
      }
    }

    if (queuedAny && this.typewriterEnabled()) {
      this.ensureAnimationLoop();
    }
  }

  private ensureAnimationLoop(): void {
    if (this.rafId !== null) return;
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      this.flushAllPendingTypewriter();
      return;
    }

    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const deltaMs = Math.max(0, now - this.lastFrameMs);
      this.lastFrameMs = now;

      let workRemaining = false;

      // 1. Advance queued SSE log row typewriter sequentially
      while (this.typingQueue.length > 0) {
        const headId = this.typingQueue[0];
        const target = this.rowTargetLengthMap.get(headId) ?? 0;
        const current = this.rowProgressMap.get(headId) ?? 0;

        if (current >= target) {
          this.typingQueue.shift();
          continue;
        }

        // Speed up slightly when multiple rows are queued behind the active row
        const queueBoost = Math.min(280, Math.max(0, this.typingQueue.length - 1) * 42);
        const step = advanceTypewriterProgress(current, target, deltaMs, 155 + queueBoost);
        this.rowProgressMap.set(headId, step.progress);

        this.rowRevealMap.update((prev) => ({
          ...prev,
          [headId]: step.visibleCount,
        }));

        if (step.done) {
          this.typingQueue.shift();
        } else {
          this.activeTypingRowId.set(headId);
          workRemaining = true;
        }
        break;
      }

      if (this.typingQueue.length === 0) {
        if (this.activeTypingRowId() !== null) {
          this.activeTypingRowId.set(null);
        }
      } else if (!workRemaining) {
        this.activeTypingRowId.set(this.typingQueue[0] ?? null);
        workRemaining = true;
      }

      // 2. Advance live model token generation ribbon smoothly
      if (this.tokenTargetLength > 0 && this.tokenProgress < this.tokenTargetLength) {
        const tokenStep = advanceTypewriterProgress(
          this.tokenProgress,
          this.tokenTargetLength,
          deltaMs,
          125
        );
        this.tokenProgress = tokenStep.progress;
        this.tokenVisibleUnits.set(tokenStep.visibleCount);
        if (!tokenStep.done) {
          workRemaining = true;
        }
      }

      this.scrollToBottomIfFollowing();

      if (workRemaining && this.typewriterEnabled()) {
        this.rafId = window.requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private flushAllPendingTypewriter(): void {
    this.stopAnimationLoop();
    this.typingQueue.length = 0;
    this.activeTypingRowId.set(null);

    const fullMap: Record<string, number> = {};
    for (const [id, target] of this.rowTargetLengthMap.entries()) {
      this.rowProgressMap.set(id, target);
      fullMap[id] = target;
    }
    this.rowRevealMap.set(fullMap);

    this.tokenProgress = this.tokenTargetLength;
    this.tokenVisibleUnits.set(this.tokenTargetLength);
  }

  private resetTypewriterState(): void {
    this.stopAnimationLoop();
    this.seenLogIds.clear();
    this.rowProgressMap.clear();
    this.rowTargetLengthMap.clear();
    this.typingQueue.length = 0;
    this.rowRevealMap.set({});
    this.activeTypingRowId.set(null);
    this.currentTokenText = "";
    this.currentTokenCaseKey = null;
    this.tokenProgress = 0;
    this.tokenTargetLength = 0;
    this.tokenVisibleUnits.set(0);
  }

  private stopAnimationLoop(): void {
    if (this.rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  private scrollToBottomIfFollowing(): void {
    if (!this.autoScroll() || this.viewMode() !== "stream") return;
    queueMicrotask(() => {
      const el = this.scrollContainer?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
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
    this.resetTypewriterState();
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
      if (this.copiedTimer) clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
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
      if (this.diffCopiedTimer) clearTimeout(this.diffCopiedTimer);
      this.diffCopiedTimer = setTimeout(() => this.diffCopied.set(false), 1800);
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
