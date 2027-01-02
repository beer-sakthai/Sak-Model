import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import type { HfRepo, ModelComparisonSpec } from "../../../types/studio";

export interface BenchmarkCohortSummary {
  avgSakRam: number | null;
  avgBaseRam: number | null;
  sakToolReady: number;
  sakCount: number;
  baseToolReady: number;
  baseCount: number;
  avgSakComposite: number | null;
  avgBaseComposite: number | null;
}

@Component({
  selector: "app-benchmark-cohort-selector",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Cohort Selection Panel -->
    <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p class="text-xs text-[#C87D4B]">
            Comparative Evaluation · Live Hugging Face Specs + Calibrated Scoring
          </p>
          <h2 class="text-2xl font-semibold text-[var(--accent-bright)] mt-1">
            SakThai vs. Standard Open-Weight Models
          </h2>
          <p class="text-sm text-[#B5B7C0] mt-1 max-w-3xl">
            Compare parameter footprints, estimated Q4_K_M edge RAM, native tool-call templates, GGUF portability, and calibrated readiness scores side by side.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            (click)="refreshSpecs.emit()"
            [disabled]="specsLoading || selectedPayloadCount === 0"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span>{{ specsLoading ? 'Syncing...' : 'Refresh Specs' }}</span>
          </button>
          <button
            type="button"
            (click)="runCalibratedSuite.emit()"
            [disabled]="scoringLoading || specs.length === 0"
            class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span>{{ scoringLoading ? 'Scoring Cohort...' : 'Run Calibrated Suite' }}</span>
          </button>
          <button
            type="button"
            (click)="exportCsv.emit()"
            [disabled]="specs.length === 0"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-[#222228]">
        <!-- SakThai Selector -->
        <div class="space-y-2.5">
          <div class="flex items-baseline justify-between">
            <h3 class="text-xs font-semibold text-[var(--accent-bright)]">
              SakThai &amp; Nanthasit Models ({{ selectedSakthaiIds.length }}/4)
            </h3>
            <span class="text-xs text-[#7D808A]">Live from Hub</span>
          </div>
          @if (hubModels.length === 0) {
            <p class="text-xs text-[#7D808A]">Loading Nanthasit Hub models...</p>
          } @else {
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
              @for (m of hubModels.slice(0, 14); track m.id) {
                <button
                  type="button"
                  (click)="toggleSakthai.emit(m.id)"
                  [class]="
                    selectedSakthaiIds.includes(m.id)
                      ? 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[var(--accent-tint)] border-[var(--accent)] text-[var(--accent-bright)]'
                      : 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#26262C] text-[#B5B7C0] hover:border-[#4A4B54]'
                  "
                >
                  <span class="truncate font-medium">{{ m.shortName }}</span>
                  @if (selectedSakthaiIds.includes(m.id)) {
                    <span class="text-[var(--accent)] shrink-0 font-bold">✓</span>
                  }
                </button>
              }
            </div>
          }
        </div>

        <!-- Open-Weight Baselines Selector -->
        <div class="space-y-2.5">
          <div class="flex items-baseline justify-between">
            <h3 class="text-xs font-semibold text-[var(--accent-secondary)]">
              Standard Open-Weight Baselines ({{ selectedBaselineIds.length }}/4)
            </h3>
            <span class="text-xs text-[#7D808A]">Qwen2.5 · Llama · Phi · Mistral</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            @for (b of allBaselineOptions; track b.id) {
              <button
                type="button"
                (click)="toggleBaseline.emit(b.id)"
                [class]="
                  selectedBaselineIds.includes(b.id)
                    ? 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[#1B130E] border-[#B87333] text-[#E6A16E]'
                    : 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#26262C] text-[#B5B7C0] hover:border-[#4A4B54]'
                "
              >
                <span class="truncate font-medium">{{ b.label }}</span>
                @if (selectedBaselineIds.includes(b.id)) {
                  <span class="text-[#CE824B] shrink-0 font-bold">✓</span>
                }
              </button>
            }
          </div>
          <form (ngSubmit)="addCustomBaseline.emit()" class="flex gap-2 pt-1">
            <input
              type="text"
              [ngModel]="customBaselineInput"
              (ngModelChange)="customBaselineInputChange.emit($event)"
              name="customBaselineInput"
              placeholder="Add any public HF model (e.g. google/gemma-2-2b-it)"
              class="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer shrink-0"
            >
              <span>+ Add</span>
            </button>
          </form>
        </div>
      </div>

      @if (specsError) {
        <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
          Notice: {{ specsError }}
        </div>
      }
      @if (scoringError) {
        <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
          Notice: {{ scoringError }}
        </div>
      }
    </section>

    <!-- KPI Summary Strip -->
    @if (specs.length > 0) {
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
          <p class="text-xs text-[#8E919B]">SakThai Avg Q4 Edge RAM</p>
          <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
            {{ cohortSummary.avgSakRam !== null ? cohortSummary.avgSakRam + ' GB' : '—' }}
          </p>
          <p class="text-xs text-[#7D808A] mt-1">
            Baseline avg:
            {{ cohortSummary.avgBaseRam !== null ? cohortSummary.avgBaseRam + ' GB' : '—' }}
          </p>
        </div>

        <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
          <p class="text-xs text-[#8E919B]">Native Tool-Call Templates</p>
          <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
            {{ cohortSummary.sakToolReady }}/{{ cohortSummary.sakCount }}
          </p>
          <p class="text-xs text-[#7D808A] mt-1">
            Baselines ready: {{ cohortSummary.baseToolReady }}/{{ cohortSummary.baseCount }}
          </p>
        </div>

        <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
          <p class="text-xs text-[#8E919B]">Calibrated Composite Delta</p>
          <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
            {{
              cohortSummary.avgSakComposite !== null && cohortSummary.avgBaseComposite !== null
                ? ((cohortSummary.avgSakComposite - cohortSummary.avgBaseComposite) >= 0 ? '+' : '') +
                  (cohortSummary.avgSakComposite - cohortSummary.avgBaseComposite).toFixed(1) +
                  ' pts'
                : 'Run Suite'
            }}
          </p>
          <p class="text-xs text-[#7D808A] mt-1">
            {{
              cohortSummary.avgSakComposite !== null
                ? 'SakThai ' + cohortSummary.avgSakComposite + ' vs Open ' + (cohortSummary.avgBaseComposite ?? '—')
                : 'Click Run Calibrated Suite above'
            }}
          </p>
        </div>

        <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
          <p class="text-xs text-[#8E919B]">Models Under Comparison</p>
          <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
            {{ specs.length }}
          </p>
          <p class="text-xs text-[#7D808A] mt-1">
            {{ cohortSummary.sakCount }} SakThai · {{ cohortSummary.baseCount }} Open Weight
          </p>
        </div>
      </section>
    }
  `,
})
export class BenchmarkCohortSelectorComponent {
  @Input() hubModels: HfRepo[] = [];
  @Input() selectedSakthaiIds: string[] = [];
  @Input() selectedBaselineIds: string[] = [];
  @Input() allBaselineOptions: Array<{ id: string; label: string }> = [];
  @Input() customBaselineInput = "";
  @Input() selectedPayloadCount = 0;
  @Input() specs: ModelComparisonSpec[] = [];
  @Input() specsLoading = false;
  @Input() specsError: string | null = null;
  @Input() scoringLoading = false;
  @Input() scoringError: string | null = null;
  @Input() cohortSummary: BenchmarkCohortSummary = {
    avgSakRam: null,
    avgBaseRam: null,
    sakToolReady: 0,
    sakCount: 0,
    baseToolReady: 0,
    baseCount: 0,
    avgSakComposite: null,
    avgBaseComposite: null,
  };

  @Output() customBaselineInputChange = new EventEmitter<string>();
  @Output() toggleSakthai = new EventEmitter<string>();
  @Output() toggleBaseline = new EventEmitter<string>();
  @Output() addCustomBaseline = new EventEmitter<void>();
  @Output() refreshSpecs = new EventEmitter<void>();
  @Output() runCalibratedSuite = new EventEmitter<void>();
  @Output() exportCsv = new EventEmitter<void>();
}
