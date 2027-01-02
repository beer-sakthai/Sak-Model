import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { HouseOfSakAgentId, HouseOfSakBenchmarkResult } from "../../../types/studio";

export type TerminalDiffFilter = "all" | "regressions" | "changes";

export interface TerminalStageDiffRow {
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

export interface TerminalComputedDiff {
  base: HouseOfSakBenchmarkResult;
  cand: HouseOfSakBenchmarkResult;
  accDelta: number;
  p50Delta: number;
  passDelta: number;
  regressedCount: number;
  improvedCount: number;
  verdict: string;
  rows: TerminalStageDiffRow[];
}

const SAK_STAGES: HouseOfSakAgentId[] = ["dream", "hope", "care", "joy", "trust", "growth"];

export function shortTerminalModelName(id: string): string {
  return id.includes("/") ? id.split("/").slice(1).join("/") : id;
}

export function formatTerminalDelta(val: number): string {
  return val > 0 ? `+${val}` : String(val);
}

export function computeTerminalDiff(
  runs: HouseOfSakBenchmarkResult[],
  baseId: string,
  candId: string
): TerminalComputedDiff | null {
  if (runs.length < 2) return null;
  const base = runs.find((r) => r.evaluatedAt === baseId) ?? runs[1];
  const cand = runs.find((r) => r.evaluatedAt === candId) ?? runs[0];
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
}

export function formatUnifiedDiffText(diff: TerminalComputedDiff | null): string {
  if (!diff) return "";
  const lines = [
    `$ sakthai-bench diff --baseline ${shortTerminalModelName(diff.base.sakthaiModel)} --candidate ${shortTerminalModelName(diff.cand.sakthaiModel)}`,
    `--- a/baseline  acc=${diff.base.summary.sakthaiAvgAccuracy}%  p50=${diff.base.summary.sakthaiP50Ms}ms  pass=${diff.base.summary.sakthaiPassRate}%`,
    `+++ b/candidate acc=${diff.cand.summary.sakthaiAvgAccuracy}%  p50=${diff.cand.summary.sakthaiP50Ms}ms  pass=${diff.cand.summary.sakthaiPassRate}%`,
    `@@ ${diff.verdict} | delta_acc=${formatTerminalDelta(diff.accDelta)} pts | delta_p50=${formatTerminalDelta(diff.p50Delta)}ms @@`,
    ...diff.rows.map(
      (r) =>
        `${r.marker} ${r.agent.padEnd(7)} ${r.transition.padEnd(13)} acc: ${r.baseAcc}% -> ${r.candAcc}% (${formatTerminalDelta(r.accDelta)})  p50: ${r.baseP50}ms -> ${r.candP50}ms (${formatTerminalDelta(r.p50Delta)}ms)`
    ),
  ];
  return lines.join("\n");
}

@Component({
  selector: "app-terminal-diff-panel",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- REGRESSION DIFF TERMINAL MODE -->
    <div class="px-4 sm:px-5 py-3 bg-[#0B0B0D] border-b border-[#222228] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      @if (savedRuns.length >= 2) {
        <div class="flex flex-wrap items-center gap-2.5 text-xs font-mono">
          <label class="inline-flex items-center gap-1.5 text-[#8E919B]">
            <span>--- A:</span>
            <select
              [ngModel]="effectiveBaseId"
              (ngModelChange)="selectedBaseIdChange.emit($event)"
              name="termDiffBase"
              class="px-2.5 py-1 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-md text-[#ECECEF]"
            >
              @for (r of savedRuns; track r.evaluatedAt; let idx = $index) {
                <option [value]="r.evaluatedAt">
                  Run #{{ savedRuns.length - idx }} · {{ shortModel(r.sakthaiModel) }} ({{ r.summary.sakthaiAvgAccuracy }}%)
                </option>
              }
            </select>
          </label>

          <label class="inline-flex items-center gap-1.5 text-[var(--accent-bright)]">
            <span>+++ B:</span>
            <select
              [ngModel]="effectiveCandId"
              (ngModelChange)="selectedCandIdChange.emit($event)"
              name="termDiffCand"
              class="px-2.5 py-1 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-md text-[#ECECEF]"
            >
              @for (r of savedRuns; track r.evaluatedAt; let idx = $index) {
                <option [value]="r.evaluatedAt">
                  Run #{{ savedRuns.length - idx }} · {{ shortModel(r.sakthaiModel) }} ({{ r.summary.sakthaiAvgAccuracy }}%)
                </option>
              }
            </select>
          </label>
        </div>

        <div class="inline-flex items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg self-start lg:self-auto">
          <button
            type="button"
            (click)="diffFilterChange.emit('all')"
            [class]="
              diffFilter === 'all'
                ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                : 'px-2.5 py-1 text-[11px] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
            "
          >
            All Stages (6)
          </button>
          <button
            type="button"
            (click)="diffFilterChange.emit('changes')"
            [class]="
              diffFilter === 'changes'
                ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                : 'px-2.5 py-1 text-[11px] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
            "
          >
            Changed Only
          </button>
          <button
            type="button"
            (click)="diffFilterChange.emit('regressions')"
            [class]="
              diffFilter === 'regressions'
                ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#21150D] text-[var(--accent-secondary)] cursor-pointer'
                : 'px-2.5 py-1 text-[11px] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
            "
          >
            Regressions
          </button>
        </div>
      } @else {
        <p class="text-xs font-mono text-[#9EA0AA]">
          $ sakthai-bench diff --requires 2 saved runs ({{ savedRuns.length }} captured so far)
        </p>
      }
    </div>

    <!-- Unified Terminal Diff Output -->
    <div class="bg-[#070708] font-mono text-xs leading-relaxed max-h-[360px] min-h-[200px] overflow-y-auto p-4 sm:p-5 space-y-3">
      @if (terminalDiff; as diff) {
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
            @@ {{ diff.verdict }} | delta_acc={{ fmtDelta(diff.accDelta) }} pts | delta_p50={{ fmtDelta(diff.p50Delta) }}ms | delta_pass={{ fmtDelta(diff.passDelta) }}% @@
          </p>
        </div>

        <!-- Per-Stage Pass-Fail Diff Lines -->
        <div class="space-y-1">
          @if (filteredDiffRows.length === 0) {
            <p class="text-[#8E919B] py-4">No stages match the selected diff filter.</p>
          } @else {
            @for (row of filteredDiffRows; track row.agent) {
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
                    p50: {{ row.baseP50 }}ms → {{ row.candP50 }}ms ({{ fmtDelta(row.p50Delta) }}ms)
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
  `,
})
export class TerminalDiffPanelComponent {
  @Input() savedRuns: HouseOfSakBenchmarkResult[] = [];
  @Input() effectiveBaseId = "";
  @Input() effectiveCandId = "";
  @Input() diffFilter: TerminalDiffFilter = "all";
  @Input() terminalDiff: TerminalComputedDiff | null = null;
  @Input() filteredDiffRows: TerminalStageDiffRow[] = [];
  @Input() streaming = false;

  @Output() selectedBaseIdChange = new EventEmitter<string>();
  @Output() selectedCandIdChange = new EventEmitter<string>();
  @Output() diffFilterChange = new EventEmitter<TerminalDiffFilter>();
  @Output() requestRun = new EventEmitter<void>();

  readonly shortModel = shortTerminalModelName;
  readonly fmtDelta = formatTerminalDelta;
}
