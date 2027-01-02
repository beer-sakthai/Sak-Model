import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import type { HouseOfSakBenchmarkResult } from "../../../types/studio";
import {
  formatWorkbenchDelta,
  shortWorkbenchModel,
  type RegressionDiffSummary,
} from "./house-of-sak.data";

@Component({
  selector: "app-workbench-history-diff",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="atelier-panel rounded-2xl p-5 sm:p-6 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222228] pb-4">
        <div>
          <p class="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--accent-secondary)]">
            Automated Regression Guard · Local Snapshot History
          </p>
          <h2 class="text-base font-semibold text-[#ECECEF] mt-0.5">
            Saved Benchmark Snapshots ({{ history.length }}) &amp; Pass-Fail Diff
          </h2>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="exportJson.emit()"
            class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer"
          >
            Export JSON
          </button>
          <label class="px-3 py-1.5 text-xs font-medium text-[#C0C2C9] bg-[#101014] border border-[#26262C] hover:border-[var(--accent-secondary)] rounded-lg cursor-pointer">
            Import JSON
            <input
              type="file"
              accept="application/json,.json"
              (change)="importJson.emit($event)"
              class="sr-only"
            />
          </label>
          <button
            type="button"
            (click)="clearHistory.emit()"
            class="text-xs text-[#7D808A] hover:text-[#D68E5C] cursor-pointer px-2"
          >
            Clear
          </button>
        </div>
      </div>

      <!-- Automated Pass-Fail Regression Diff between 2 Saved Runs -->
      @if (history.length >= 2) {
        <div class="p-4 sm:p-5 rounded-xl bg-[#09090B] border border-[#24242C] space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div class="md:col-span-4 space-y-1">
              <label class="block text-[11px] font-mono uppercase text-[#8E919B]">Baseline Run (Older)</label>
              <select
                [ngModel]="baselineRunId"
                (ngModelChange)="baselineRunIdChange.emit($event)"
                name="diffBaselineSelect"
                class="w-full px-3 py-2 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-lg text-[#ECECEF]"
              >
                @for (run of history; track run.evaluatedAt; let idx = $index) {
                  <option [value]="run.evaluatedAt">
                    #{{ history.length - idx }} · {{ shortModel(run.sakthaiModel) }} ({{ run.summary.sakthaiAvgAccuracy }}%)
                  </option>
                }
              </select>
            </div>

            <div class="md:col-span-4 space-y-1">
              <label class="block text-[11px] font-mono uppercase text-[var(--accent-bright)]">Candidate Run (Newer)</label>
              <select
                [ngModel]="candidateRunId"
                (ngModelChange)="candidateRunIdChange.emit($event)"
                name="diffCandidateSelect"
                class="w-full px-3 py-2 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-lg text-[#ECECEF]"
              >
                @for (run of history; track run.evaluatedAt; let idx = $index) {
                  <option [value]="run.evaluatedAt">
                    #{{ history.length - idx }} · {{ shortModel(run.sakthaiModel) }} ({{ run.summary.sakthaiAvgAccuracy }}%)
                  </option>
                }
              </select>
            </div>

            @if (regressionDiff; as diff) {
              <div
                class="md:col-span-4 flex flex-col justify-center p-2.5 rounded-lg border"
                [class]="
                  diff.regressedStages > 0
                    ? 'bg-[#1B120C] border-[var(--accent-secondary)]'
                    : diff.improvedStages > 0 || diff.accuracyDelta > 0
                      ? 'bg-[#1A160B] border-[var(--accent)]'
                      : 'bg-[#121216] border-[#2C2C34]'
                "
              >
                <p
                  class="text-[11px] font-mono font-semibold"
                  [class]="
                    diff.regressedStages > 0
                      ? 'text-[var(--accent-secondary)]'
                      : diff.improvedStages > 0 || diff.accuracyDelta > 0
                        ? 'text-[var(--accent-bright)]'
                        : 'text-[#D2D4DC]'
                  "
                >
                  {{ diff.verdict }}
                </p>
                <p class="text-[11px] font-mono text-[#B5B7C0] tabular-nums mt-0.5">
                  Acc {{ deltaLabel(diff.accuracyDelta) }} pts · P50 {{ diff.latencyDeltaMs > 0 ? '+' : '' }}{{ diff.latencyDeltaMs }} ms · Pass {{ deltaLabel(diff.passRateDelta) }}%
                </p>
              </div>
            }
          </div>

          @if (regressionDiff; as diff) {
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              @for (st of diff.stages; track st.agent) {
                <div
                  [class]="
                    st.status === 'regressed'
                      ? 'p-3 rounded-lg bg-[#1B120C] border border-[var(--accent-secondary)] space-y-1'
                      : st.status === 'improved'
                        ? 'p-3 rounded-lg bg-[#1A160B] border border-[var(--accent)] space-y-1'
                        : 'p-3 rounded-lg bg-[#111115] border border-[#222228] space-y-1'
                  "
                >
                  <div class="flex items-center justify-between text-[11px] font-mono">
                    <span class="capitalize text-[#ECECEF] font-semibold">{{ st.agent }}</span>
                    <span
                      [class]="
                        st.status === 'regressed'
                          ? 'text-[var(--accent-secondary)] font-semibold'
                          : st.status === 'improved'
                            ? 'text-[var(--accent-bright)] font-semibold'
                            : 'text-[#8E919B]'
                      "
                    >
                      {{ st.transition }}
                    </span>
                  </div>
                  <p class="text-xs font-mono tabular-nums text-[#ECECEF]">
                    {{ deltaLabel(st.accDelta) }} pts
                  </p>
                  <p class="text-[10px] font-mono tabular-nums text-[#8E919B]">
                    {{ st.latencyDeltaMs > 0 ? '+' : '' }}{{ st.latencyDeltaMs }} ms P50
                  </p>
                </div>
              }
            </div>
          }
        </div>
      } @else {
        <p class="text-xs text-[#8E919B]">
          Run the benchmark once more (or import a saved JSON snapshot) to unlock automated Pass-Fail regression diffing between two runs.
        </p>
      }

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        @for (run of history; track run.evaluatedAt) {
          <button
            type="button"
            (click)="selectRun.emit(run)"
            class="p-3.5 text-left bg-[#141418] border border-[#26262C] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer space-y-1"
          >
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[#ECECEF] truncate">{{ shortModel(run.sakthaiModel) }}</span>
              <span class="font-mono text-[var(--accent-bright)] tabular-nums shrink-0">
                {{ run.summary.sakthaiAvgAccuracy }}%
              </span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-[#7D808A] font-mono tabular-nums">
              <span>vs {{ shortModel(run.baselineModel) }}</span>
              <span>P50 {{ run.summary.sakthaiP50Ms }}ms</span>
            </div>
          </button>
        }
      </div>
    </section>
  `,
})
export class WorkbenchHistoryDiffComponent {
  @Input({ required: true }) history: HouseOfSakBenchmarkResult[] = [];
  @Input() baselineRunId = "";
  @Input() candidateRunId = "";
  @Input() regressionDiff: RegressionDiffSummary | null = null;

  @Output() baselineRunIdChange = new EventEmitter<string>();
  @Output() candidateRunIdChange = new EventEmitter<string>();
  @Output() selectRun = new EventEmitter<HouseOfSakBenchmarkResult>();
  @Output() exportJson = new EventEmitter<void>();
  @Output() importJson = new EventEmitter<Event>();
  @Output() clearHistory = new EventEmitter<void>();

  shortModel(id: string): string {
    return shortWorkbenchModel(id);
  }

  deltaLabel(delta: number): string {
    return formatWorkbenchDelta(delta);
  }
}
