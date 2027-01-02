import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import {
  LatencySparklineComponent,
  type LatencySparklinePoint,
} from "../latency-sparkline.component";
import type {
  HouseOfSakAgentId,
  HouseOfSakBenchmarkResult,
} from "../../../types/studio";
import {
  HOUSE_OF_SAK_AGENT_META,
  formatWorkbenchDelta,
  shortWorkbenchModel,
  type HouseOfSakAgentMeta,
} from "./house-of-sak.data";

@Component({
  selector: "app-workbench-results-dashboard",
  standalone: true,
  imports: [CommonModule, LatencySparklineComponent],
  template: `
    <!-- 4-Card Executive Telemetry Strip -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="sak-stagger-item bg-[#0F0F12] border border-[#26262C] rounded-xl p-5" style="--stagger-index: 0">
        <p class="text-xs text-[#8E919B]">Mean Agent Accuracy</p>
        <div class="flex items-baseline gap-2 mt-1">
          <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums">
            {{ result.summary.sakthaiAvgAccuracy }}%
          </p>
          <span
            [class]="
              result.summary.accuracyDelta >= 0
                ? 'font-mono text-xs text-[var(--accent-bright)] tabular-nums'
                : 'font-mono text-xs text-[var(--accent-secondary)] tabular-nums'
            "
          >
            {{ result.summary.accuracyDelta >= 0 ? '+' : '' }}{{ result.summary.accuracyDelta }} pts
          </span>
        </div>
        <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
          Baseline: {{ result.summary.baselineAvgAccuracy }}%
        </p>
      </div>

      <div class="sak-stagger-item bg-[#0F0F12] border border-[#26262C] rounded-xl p-5" style="--stagger-index: 1">
        <p class="text-xs text-[#8E919B]">P50 / P95 Latency</p>
        <div class="flex items-baseline gap-2 mt-1">
          <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums">
            {{ result.summary.sakthaiP50Ms }} ms
          </p>
          <span class="font-mono text-xs text-[#9EA0AA] tabular-nums">
            P95 {{ result.summary.sakthaiP95Ms }} ms
          </span>
        </div>
        <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
          Baseline P50: {{ result.summary.baselineP50Ms }} ms ({{
            result.summary.latencyDeltaP50Ms <= 0
              ? result.summary.latencyDeltaP50Ms + ' ms faster'
              : '+' + result.summary.latencyDeltaP50Ms + ' ms'
          }})
        </p>
      </div>

      <div class="sak-stagger-item bg-[#0F0F12] border border-[#26262C] rounded-xl p-5" style="--stagger-index: 2">
        <p class="text-xs text-[#8E919B]">Pass Rate (≥ {{ result.passThreshold }}%)</p>
        <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
          {{ result.summary.sakthaiPassRate }}%
        </p>
        <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
          Baseline pass rate: {{ result.summary.baselinePassRate }}%
        </p>
      </div>

      <div class="sak-stagger-item bg-[#0F0F12] border border-[#26262C] rounded-xl p-5" style="--stagger-index: 3">
        <p class="text-xs text-[#8E919B]">Strongest Agent Lane</p>
        <p class="font-display text-2xl font-semibold text-[#ECECEF] capitalize mt-1">
          {{ result.summary.topAgent }}
        </p>
        <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
          {{ result.summary.casesEvaluated }} cases · suite {{ result.totalDurationMs }} ms
        </p>
      </div>
    </section>

    <!-- Comparative 6-Agent Breakdown + Latency vs Accuracy Frontier Plot -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- 6-Agent Paired Bars -->
      <div class="lg:col-span-7 bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
        <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#222228] pb-3">
          <div>
            <h2 class="text-base font-semibold text-[#ECECEF]">
              House of Sak Agent Accuracy &amp; Latency Matrix
            </h2>
            <p class="text-xs text-[#7D808A] mt-0.5">
              Side-by-side accuracy (%) and median latency (ms) across each healing &amp; orchestration lane.
            </p>
          </div>
          <div class="flex items-center gap-3 text-xs">
            <span class="font-medium text-[var(--accent-bright)]">SakThai</span>
            <span class="text-[#7D808A]">/</span>
            <span class="font-medium text-[var(--accent-secondary)]">Baseline</span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          @for (row of result.byAgent; track row.agent; let idx = $index) {
            <div class="sak-stagger-item p-4 bg-[#141418] border border-[#26262C] rounded-xl space-y-3" [style.--stagger-index]="idx">
              <div class="flex items-baseline justify-between gap-2">
                <div>
                  <h3 class="text-sm font-semibold text-[#ECECEF] capitalize">{{ row.agent }}</h3>
                  <p class="text-[11px] text-[#7D808A]">{{ agentDomain(row.agent) }}</p>
                </div>
                <span
                  [class]="
                    row.sakthaiAvgAccuracy >= row.baselineAvgAccuracy
                      ? 'font-mono text-xs font-semibold text-[var(--accent-bright)] tabular-nums'
                      : 'font-mono text-xs font-semibold text-[var(--accent-secondary)] tabular-nums'
                  "
                >
                  {{ deltaLabel(row.sakthaiAvgAccuracy - row.baselineAvgAccuracy) }}%
                </span>
              </div>

              <!-- Accuracy bars -->
              <div class="space-y-1.5 font-mono text-xs tabular-nums">
                <div class="flex justify-between">
                  <span class="text-[var(--accent-bright)]">SakThai Acc</span>
                  <span class="text-[#ECECEF]">{{ row.sakthaiAvgAccuracy }}%</span>
                </div>
                <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                  <div
                    class="h-full bg-[var(--accent)] sak-meter-fill"
                    [style.width.%]="clampPct(row.sakthaiAvgAccuracy)"
                  ></div>
                </div>

                <div class="flex justify-between pt-0.5">
                  <span class="text-[var(--accent-secondary)]">Baseline Acc</span>
                  <span class="text-[#B5B7C0]">{{ row.baselineAvgAccuracy }}%</span>
                </div>
                <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                  <div
                    class="h-full bg-[var(--accent-secondary-bar)] sak-meter-fill"
                    [style.width.%]="clampPct(row.baselineAvgAccuracy)"
                  ></div>
                </div>
              </div>

              <!-- Compact Historical Latency Sparkline -->
              @if (agentSparklineSeries(row.agent).length > 0) {
                <div class="pt-2 border-t border-[#222228]">
                  <app-latency-sparkline
                    [series]="agentSparklineSeries(row.agent)"
                    [height]="44"
                    [compact]="true"
                    [showSecondary]="false"
                    [activeId]="result.evaluatedAt"
                    (selectPoint)="selectRun.emit($event)"
                  ></app-latency-sparkline>
                </div>
              }

              <!-- Latency Comparison Footer -->
              <div class="pt-2 border-t border-[#222228] flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span class="text-[#9EA0AA]">
                  P50: <strong class="text-[#ECECEF]">{{ row.sakthaiP50LatencyMs }}ms</strong>
                </span>
                <span class="text-[#7D808A]">
                  Base: {{ row.baselineP50LatencyMs }}ms
                </span>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Accuracy vs Latency Scatter Frontier SVG -->
      <div class="lg:col-span-5 bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-4">
        <div>
          <h2 class="text-base font-semibold text-[#ECECEF]">
            Accuracy vs. Latency Frontier
          </h2>
          <p class="text-xs text-[#7D808A] mt-0.5">
            Upper-left quadrant represents optimal edge agents (higher accuracy, lower latency).
          </p>
        </div>

        <div class="w-full bg-[#09090B] border border-[#222228] rounded-lg p-3">
          <svg viewBox="0 0 360 250" class="w-full h-auto" role="img" aria-label="Accuracy versus latency scatter plot">
            <!-- Grid lines -->
            <line x1="42" y1="20" x2="42" y2="210" stroke="#2C2C33" stroke-width="1" />
            <line x1="42" y1="210" x2="340" y2="210" stroke="#2C2C33" stroke-width="1" />
            <line x1="42" y1="115" x2="340" y2="115" stroke="#1D1D22" stroke-width="1" stroke-dasharray="3 3" />
            <line x1="191" y1="20" x2="191" y2="210" stroke="#1D1D22" stroke-width="1" stroke-dasharray="3 3" />

            <!-- Pass threshold horizontal guide -->
            <line
              x1="42"
              [attr.y1]="scatterY(result.passThreshold)"
              x2="340"
              [attr.y2]="scatterY(result.passThreshold)"
              stroke="#6E717C"
              stroke-width="1"
              stroke-dasharray="4 4"
            />
            <text
              x="336"
              [attr.y]="scatterY(result.passThreshold) - 4"
              text-anchor="end"
              fill="#8E919B"
              font-size="9"
              font-family="monospace"
            >
              Pass {{ result.passThreshold }}%
            </text>

            <!-- Axis labels -->
            <text x="10" y="26" fill="#7D808A" font-size="9" font-family="monospace">100%</text>
            <text x="16" y="118" fill="#7D808A" font-size="9" font-family="monospace">50%</text>
            <text x="22" y="212" fill="#7D808A" font-size="9" font-family="monospace">0%</text>
            <text x="42" y="228" fill="#7D808A" font-size="9" font-family="monospace">0ms</text>
            <text x="340" y="228" text-anchor="end" fill="#7D808A" font-size="9" font-family="monospace">
              {{ maxPlotLatency(result) }}ms
            </text>
            <text x="191" y="242" text-anchor="middle" fill="#8E919B" font-size="9" font-family="sans-serif">
              Latency (ms) — lower is faster
            </text>

            <!-- Baseline points -->
            @for (pt of scatterPoints(result); track pt.caseId + '-base') {
              <circle
                [attr.cx]="pt.bx"
                [attr.cy]="pt.by"
                r="5"
                fill="var(--accent-secondary-bar)"
                fill-opacity="0.85"
                stroke="#070708"
                stroke-width="1.2"
              >
                <title>{{ pt.agent }} (Baseline): {{ pt.bAcc }}% · {{ pt.bMs }}ms</title>
              </circle>
            }

            <!-- SakThai points -->
            @for (pt of scatterPoints(result); track pt.caseId + '-sak') {
              <circle
                [attr.cx]="pt.sx"
                [attr.cy]="pt.sy"
                r="6"
                fill="var(--accent)"
                stroke="#ECECEF"
                stroke-width="1.2"
              >
                <title>{{ pt.agent }} (SakThai): {{ pt.sAcc }}% · {{ pt.sMs }}ms</title>
              </circle>
              <text
                [attr.x]="pt.sx + 8"
                [attr.y]="pt.sy + 3"
                fill="#ECECEF"
                font-size="8.5"
                font-family="monospace"
              >
                {{ pt.agent }}
              </text>
            }
          </svg>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9EA0AA]">
          <span class="inline-flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-[var(--accent)] inline-block"></span>
            <span>{{ shortModel(result.sakthaiModel) }}</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-[var(--accent-secondary-bar)] inline-block"></span>
            <span>{{ shortModel(result.baselineModel) }}</span>
          </span>
        </div>
      </div>
    </section>

    <!-- Interactive Historical Latency Fluctuations Sparkline Panel -->
    <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-4">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 class="text-base font-semibold text-[#ECECEF]">
            Historical Latency Fluctuations
          </h2>
          <p class="text-xs text-[#7D808A] mt-0.5">
            Interactive run-over-run latency curve ({{ history.length }} saved runs). Hover to scrub ms telemetry or click any point to inspect that snapshot.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center gap-1 p-1 bg-[#141418] border border-[#26262C] rounded-lg">
            <button
              type="button"
              (click)="sparklineScopeChange.emit('all')"
              [class]="
                sparklineScope === 'all'
                  ? 'px-2.5 py-1 text-xs font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                  : 'px-2.5 py-1 text-xs text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
              "
            >
              Suite P50
            </button>
            @for (ag of agentMeta; track ag.id) {
              <button
                type="button"
                (click)="sparklineScopeChange.emit(ag.id)"
                [class]="
                  sparklineScope === ag.id
                    ? 'px-2.5 py-1 text-xs font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                    : 'px-2.5 py-1 text-xs text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                "
              >
                {{ ag.name }}
              </button>
            }
          </div>
          <button
            type="button"
            (click)="toggleSparklineBaseline.emit()"
            class="px-3 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#141418] border border-[#26262C] hover:border-[var(--accent)] rounded-lg cursor-pointer"
          >
            {{ showSparklineBaseline ? 'Baseline: Shown' : 'Baseline: Hidden' }}
          </button>
        </div>
      </div>

      <div class="p-4 rounded-lg bg-[#09090B] border border-[#222228]">
        <app-latency-sparkline
          [series]="historicalSeries"
          [height]="132"
          [compact]="false"
          [showSecondary]="showSparklineBaseline"
          [activeId]="result.evaluatedAt"
          (selectPoint)="selectRun.emit($event)"
        ></app-latency-sparkline>
      </div>
    </section>

    <!-- Per-Case Detailed Metric Table -->
    <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
      <div class="px-6 py-4 border-b border-[#26262C] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-[#ECECEF]">Per-Case Accuracy &amp; Latency Drilldown</h2>
          <p class="text-xs text-[#7D808A] mt-0.5">
            Calibrated routing probability, tool-call validity, empathy fidelity, and latency per House of Sak prompt.
          </p>
        </div>
        <span class="font-mono text-xs text-[#7D808A]">
          {{ result.cases.length }} evaluated
        </span>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-[#141418] border-b border-[#26262C] text-[#8E919B]">
              <th class="py-3 px-6 font-medium">Agent &amp; Case</th>
              <th class="py-3 px-3 font-medium">Routed Lane</th>
              <th class="py-3 px-3 text-right font-medium">Route %</th>
              <th class="py-3 px-3 text-right font-medium">Tool %</th>
              <th class="py-3 px-3 text-right font-medium">Empathy %</th>
              <th class="py-3 px-3 text-right font-medium">SakThai Acc</th>
              <th class="py-3 px-3 text-right font-medium">Base Acc</th>
              <th class="py-3 px-3 text-right font-medium">Latency (S / B)</th>
              <th class="py-3 px-6 text-right font-medium">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#1D1D22]">
            @for (c of result.cases; track c.caseId) {
              <tr class="hover:bg-[#16161A] transition-colors">
                <td class="py-3.5 px-6">
                  <div class="font-medium text-[#ECECEF]">{{ c.title }}</div>
                  <div class="text-[#7D808A] mt-0.5 capitalize">
                    <span class="text-[var(--accent-bright)]">{{ c.agent }}</span> · {{ c.language }}
                  </div>
                </td>
                <td class="py-3.5 px-3 font-mono text-[#B5B7C0]">
                  <span class="text-[var(--accent-bright)]">{{ c.sakthai.predictedAgent }}</span>
                  <span class="text-[#7D808A]"> / </span>
                  <span>{{ c.baseline.predictedAgent }}</span>
                </td>
                <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                  {{ c.sakthai.routingAccuracy }}%
                </td>
                <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                  {{ c.sakthai.toolValidity }}%
                </td>
                <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#B5B7C0]">
                  {{ c.sakthai.empathyFidelity }}%
                </td>
                <td class="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-[var(--accent-bright)]">
                  {{ c.sakthai.overallAccuracy }}%
                </td>
                <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[var(--accent-secondary)]">
                  {{ c.baseline.overallAccuracy }}%
                </td>
                <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#B5B7C0] whitespace-nowrap">
                  {{ c.sakthai.effectiveLatencyMs }}ms / {{ c.baseline.effectiveLatencyMs }}ms
                </td>
                <td class="py-3.5 px-6 text-right font-mono whitespace-nowrap">
                  <span
                    [class]="
                      c.sakthai.passed
                        ? 'text-[var(--accent-bright)] font-semibold'
                        : 'text-[#D68E5C] font-semibold'
                    "
                  >
                    {{ c.sakthai.passed ? 'PASS' : 'BELOW' }}
                  </span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class WorkbenchResultsDashboardComponent {
  @Input({ required: true }) result!: HouseOfSakBenchmarkResult;
  @Input() history: HouseOfSakBenchmarkResult[] = [];
  @Input() agentMeta: HouseOfSakAgentMeta[] = HOUSE_OF_SAK_AGENT_META;
  @Input() historicalSeries: LatencySparklinePoint[] = [];
  @Input() sparklineScope: "all" | HouseOfSakAgentId = "all";
  @Input() showSparklineBaseline = true;

  @Output() sparklineScopeChange = new EventEmitter<"all" | HouseOfSakAgentId>();
  @Output() toggleSparklineBaseline = new EventEmitter<void>();
  @Output() selectRun = new EventEmitter<string>();

  agentSparklineSeries(agent: HouseOfSakAgentId): LatencySparklinePoint[] {
    const runs = [...this.history].reverse();
    const multi = runs
      .map((run, idx) => {
        const ag = run.byAgent.find((a) => a.agent === agent);
        if (!ag) return null;
        return {
          id: run.evaluatedAt,
          label: `Run #${idx + 1}`,
          primaryMs: ag.sakthaiP50LatencyMs,
          secondaryMs: ag.baselineP50LatencyMs,
          accuracy: ag.sakthaiAvgAccuracy,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (multi.length > 0) return multi;

    const ag = this.result.byAgent.find((a) => a.agent === agent);
    if (!ag) return [];
    return [
      {
        id: this.result.evaluatedAt,
        label: "Latest",
        primaryMs: ag.sakthaiP50LatencyMs,
        secondaryMs: ag.baselineP50LatencyMs,
        accuracy: ag.sakthaiAvgAccuracy,
      },
    ];
  }

  agentDomain(agent: HouseOfSakAgentId): string {
    return this.agentMeta.find((a) => a.id === agent)?.domain ?? "";
  }

  shortModel(id: string): string {
    return shortWorkbenchModel(id);
  }

  deltaLabel(delta: number): string {
    return formatWorkbenchDelta(delta);
  }

  clampPct(val: number): number {
    return Math.max(2, Math.min(100, Math.round(val)));
  }

  maxPlotLatency(res: HouseOfSakBenchmarkResult): number {
    const allMs = res.cases.flatMap((c) => [
      c.sakthai.effectiveLatencyMs,
      c.baseline.effectiveLatencyMs,
    ]);
    const peak = Math.max(400, ...allMs);
    return Math.ceil(peak / 50) * 50;
  }

  scatterY(accuracyPct: number): number {
    const clamped = Math.max(0, Math.min(100, accuracyPct));
    return Math.round(210 - (clamped / 100) * 190);
  }

  scatterPoints(res: HouseOfSakBenchmarkResult) {
    const maxMs = this.maxPlotLatency(res);
    const toX = (ms: number) =>
      Math.round(42 + (Math.min(maxMs, Math.max(0, ms)) / maxMs) * 290);
    return res.cases.map((c) => ({
      caseId: c.caseId,
      agent: c.agent,
      sx: toX(c.sakthai.effectiveLatencyMs),
      sy: this.scatterY(c.sakthai.overallAccuracy),
      sAcc: c.sakthai.overallAccuracy,
      sMs: c.sakthai.effectiveLatencyMs,
      bx: toX(c.baseline.effectiveLatencyMs),
      by: this.scatterY(c.baseline.overallAccuracy),
      bAcc: c.baseline.overallAccuracy,
      bMs: c.baseline.effectiveLatencyMs,
    }));
  }
}
