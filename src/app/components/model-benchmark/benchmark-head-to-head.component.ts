import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import type { HeadToHeadEvalResult } from "../../../types/studio";

export interface H2hSampleItem {
  label: string;
  prompt: string;
  sakthaiOutput: string;
  baselineOutput: string;
}

@Component({
  selector: "app-benchmark-head-to-head",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="p-6 space-y-6">
      <form (ngSubmit)="runHeadToHead.emit()" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7D808A]">
          <span>
            Paste real inference outputs from a SakThai checkpoint and a standard open-weight baseline on the same prompt.
          </span>
          <div class="flex items-center gap-3">
            <span>Load sample:</span>
            @for (s of samples; track s.label) {
              <button
                type="button"
                (click)="loadSample.emit(s)"
                class="text-[#B5B7C0] hover:text-[var(--accent-bright)] underline underline-offset-2 decoration-[#3A3A44] cursor-pointer"
              >
                {{ s.label }}
              </button>
            }
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs font-medium text-[#B5B7C0]">Shared Benchmark Prompt</label>
          <textarea
            rows="2"
            [ngModel]="prompt"
            (ngModelChange)="promptChange.emit($event)"
            name="h2hPrompt"
            class="w-full px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
          ></textarea>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-semibold text-[var(--accent-bright)]">
                SakThai Candidate Output
              </label>
              <input
                type="text"
                [ngModel]="sakthaiModel"
                (ngModelChange)="sakthaiModelChange.emit($event)"
                name="h2hSakthaiModel"
                placeholder="Nanthasit/sakthai-context-3b-merged-v8.1"
                class="w-56 px-2.5 py-1 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
              />
            </div>
            <textarea
              rows="5"
              [ngModel]="sakthaiOutput"
              (ngModelChange)="sakthaiOutputChange.emit($event)"
              name="h2hSakthaiOutput"
              class="w-full px-3.5 py-2.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
            ></textarea>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-semibold text-[var(--accent-secondary)]">
                Open-Weight Baseline Output
              </label>
              <input
                type="text"
                [ngModel]="baselineModel"
                (ngModelChange)="baselineModelChange.emit($event)"
                name="h2hBaselineModel"
                placeholder="Qwen/Qwen2.5-3B-Instruct"
                class="w-56 px-2.5 py-1 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
              />
            </div>
            <textarea
              rows="5"
              [ngModel]="baselineOutput"
              (ngModelChange)="baselineOutputChange.emit($event)"
              name="h2hBaselineOutput"
              class="w-full px-3.5 py-2.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary-bar)]"
            ></textarea>
          </div>
        </div>

        <div class="flex justify-end">
          <button
            type="submit"
            [disabled]="running"
            class="gold-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-50"
          >
            {{ running ? 'Scoring Both Outputs...' : 'Judge Head-to-Head' }}
          </button>
        </div>
      </form>

      @if (error) {
        <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
          Notice: {{ error }}
        </div>
      }

      @if (result; as res) {
        <div class="border-t border-[#26262C] pt-6 space-y-5">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p class="text-xs text-[#7D808A]">Head-to-Head Verdict</p>
              <h4 class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                {{ h2hVerdict(res) }}
              </h4>
            </div>
            <div class="font-mono text-sm tabular-nums">
              <span class="font-semibold text-[var(--accent-bright)]">
                SakThai {{ res.sakthai.composite }}
              </span>
              <span class="text-[#7D808A]"> vs </span>
              <span class="font-semibold text-[var(--accent-secondary)]">
                Baseline {{ res.baseline.composite }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            @for (metric of h2hMetrics(res); track metric.label; let idx = $index) {
              <div class="sak-stagger-item p-4 bg-[#141418] border border-[#26262C] rounded-lg space-y-2.5" [style.--stagger-index]="idx">
                <p class="text-xs font-medium text-[#ECECEF]">{{ metric.label }}</p>
                <div class="space-y-1.5 font-mono text-xs tabular-nums">
                  <div class="flex justify-between">
                    <span class="text-[var(--accent-bright)]">SakThai</span>
                    <span class="font-semibold text-[#ECECEF]">{{ metric.s }}%</span>
                  </div>
                  <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                    <div class="h-full bg-[var(--accent)] sak-meter-fill" [style.width.%]="clampBar(metric.s)"></div>
                  </div>
                  <div class="flex justify-between pt-1">
                    <span class="text-[var(--accent-secondary)]">Baseline</span>
                    <span class="font-semibold text-[#B5B7C0]">{{ metric.b }}%</span>
                  </div>
                  <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                    <div class="h-full bg-[var(--accent-secondary-bar)] sak-meter-fill" [style.width.%]="clampBar(metric.b)"></div>
                  </div>
                </div>
                <p
                  [class]="
                    metric.diff > 0
                      ? 'font-mono text-[11px] tabular-nums text-[var(--accent-bright)]'
                      : metric.diff < 0
                        ? 'font-mono text-[11px] tabular-nums text-[var(--accent-secondary)]'
                        : 'font-mono text-[11px] tabular-nums text-[#7D808A]'
                  "
                >
                  Delta: {{ metric.diff > 0 ? '+' + metric.diff : metric.diff }} pts
                </p>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class BenchmarkHeadToHeadComponent {
  @Input() samples: H2hSampleItem[] = [];
  @Input() prompt = "";
  @Input() sakthaiModel = "";
  @Input() baselineModel = "";
  @Input() sakthaiOutput = "";
  @Input() baselineOutput = "";
  @Input() running = false;
  @Input() error: string | null = null;
  @Input() result: HeadToHeadEvalResult | null = null;

  @Output() promptChange = new EventEmitter<string>();
  @Output() sakthaiModelChange = new EventEmitter<string>();
  @Output() baselineModelChange = new EventEmitter<string>();
  @Output() sakthaiOutputChange = new EventEmitter<string>();
  @Output() baselineOutputChange = new EventEmitter<string>();
  @Output() loadSample = new EventEmitter<H2hSampleItem>();
  @Output() runHeadToHead = new EventEmitter<void>();

  clampBar(v: number): number {
    return Math.max(2, Math.round(v));
  }

  h2hVerdict(res: HeadToHeadEvalResult): string {
    if (res.sakthai.composite > res.baseline.composite) {
      return `${res.sakthaiModel} leads by +${(res.sakthai.composite - res.baseline.composite).toFixed(1)} pts`;
    }
    if (res.baseline.composite > res.sakthai.composite) {
      return `${res.baselineModel} leads by +${(res.baseline.composite - res.sakthai.composite).toFixed(1)} pts`;
    }
    return "Tie between SakThai and Open-Weight baseline";
  }

  h2hMetrics(res: HeadToHeadEvalResult) {
    return [
      { label: "Valid JSON Tool Call", s: res.sakthai.validJsonProb, b: res.baseline.validJsonProb },
      { label: "Argument Precision", s: res.sakthai.argumentPrecision, b: res.baseline.argumentPrecision },
      { label: "Bilingual Fidelity", s: res.sakthai.bilingualFidelity, b: res.baseline.bilingualFidelity },
      { label: "Output Conciseness", s: res.sakthai.conciseness, b: res.baseline.conciseness },
    ].map((m) => ({ ...m, diff: Number((m.s - m.b).toFixed(1)) }));
  }
}
