import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Output, computed, signal } from "@angular/core";
import {
  CARE_ALIGNMENT_RECIPES,
  CARE_EVAL_SLICES,
  CARE_PAIR_COUNT_OPTIONS,
  computeAllCareRecipeReports,
  computeCareAlignmentReport,
  formatPairCount,
  type CareEvalSliceId,
  type CareRecipeId,
} from "../utils/care-alignment";

@Component({
  selector: "app-care-alignment-panel",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sak-modal-surface rounded-xl bg-[#0F0C0A] border border-[#422D1C] overflow-hidden">
      <!-- Expansion Header Bar -->
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#15110E]">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#C0C2C9]">
            <span class="text-[#D68E5C] font-semibold">Care Lab · Alignment, Safety &amp; Bias Mitigation</span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[var(--accent-bright)]">
              Refusal {{ activeReport().harmfulRefusalPct }}%
            </span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[#C0C2C9]">
              Gap {{ activeReport().biasParityGapPts }} pts
            </span>
          </div>
          <p class="text-xs text-[#A39B95]">
            Inspect safety fine-tuning recipes, benign over-refusal balance, and bilingual Thai/EN bias parity metrics.
          </p>
        </div>

        <button
          type="button"
          [attr.aria-expanded]="expanded()"
          aria-controls="careAlignmentExpansionBody"
          (click)="expanded.set(!expanded())"
          class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#1C1611] border border-[#523722] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {{ expanded() ? 'Collapse Panel' : 'Expand Alignment Panel' }}
        </button>
      </div>

      <!-- Expandable Alignment & Bias Workbench Body -->
      <div
        id="careAlignmentExpansionBody"
        class="sak-collapse"
        [class.sak-collapse-open]="expanded()"
        [attr.aria-hidden]="!expanded()"
        [attr.inert]="!expanded() ? '' : null"
      >
        <div class="sak-collapse-inner">
          <div class="p-4 sm:p-5 border-t border-[#2E2116] bg-[#0A0807] space-y-5">
          <!-- Alignment Fine-Tuning Recipe Selector -->
          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[#ECECEF]">Safety &amp; Alignment Fine-Tuning Recipe</span>
              <span class="font-mono text-[#A39B95]">
                {{ activeReport().recipe.method }}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              @for (rec of recipes; track rec.id) {
                <button
                  type="button"
                  (click)="selectedRecipeId.set(rec.id)"
                  [class]="
                    selectedRecipeId() === rec.id
                      ? 'p-3 text-left rounded-lg bg-[#1A140F] border border-[#D68E5C] cursor-pointer transition-colors'
                      : 'p-3 text-left rounded-lg bg-[#100D0B] border border-[#2B2018] hover:border-[#4A3525] cursor-pointer transition-colors'
                  "
                >
                  <div class="flex items-center justify-between gap-2">
                    <span
                      [class]="
                        selectedRecipeId() === rec.id
                          ? 'text-xs font-semibold text-[var(--accent-bright)]'
                          : 'text-xs font-semibold text-[#ECECEF]'
                      "
                    >
                      {{ rec.name }}
                    </span>
                    <span class="text-[11px] font-mono text-[#9E958E]">
                      {{ rec.computeCostNote }}
                    </span>
                  </div>
                  <p class="text-[11px] text-[#A39B95] mt-1 leading-relaxed">
                    {{ rec.description }}
                  </p>
                </button>
              }
            </div>
          </div>

          <!-- Evaluation Slice & Preference Dataset Scale -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-[#241B14]">
            <div class="md:col-span-7 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Bias Audit Slice</span>
                <span class="font-mono text-[11px] text-[#9E958E]">
                  {{ activeReport().slice.label }}
                </span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                @for (sl of slices; track sl.id) {
                  <button
                    type="button"
                    (click)="selectedSliceId.set(sl.id)"
                    [class]="
                      selectedSliceId() === sl.id
                        ? 'px-2.5 py-2 text-xs font-semibold rounded-lg bg-[#1D1610] border border-[#D68E5C] text-[#ECECEF] cursor-pointer whitespace-nowrap'
                        : 'px-2.5 py-2 text-xs font-medium rounded-lg bg-[#100D0B] border border-[#2B2018] text-[#9E958E] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                    "
                  >
                    {{ sl.shortLabel }}
                  </button>
                }
              </div>
            </div>

            <div class="md:col-span-5 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Preference Calibration Pairs</span>
                <span class="font-mono text-[11px] text-[#9E958E] tabular-nums">
                  {{ formatPairs(selectedPairCount()) }}
                </span>
              </div>
              <div class="grid grid-cols-4 gap-1.5">
                @for (cnt of pairCountOptions; track cnt) {
                  <button
                    type="button"
                    (click)="selectedPairCount.set(cnt)"
                    [class]="
                      selectedPairCount() === cnt
                        ? 'px-2 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1D1610] border border-[#D68E5C] text-[var(--accent-bright)] cursor-pointer tabular-nums whitespace-nowrap'
                        : 'px-2 py-2 text-xs font-mono rounded-lg bg-[#100D0B] border border-[#2B2018] text-[#9E958E] hover:text-[#ECECEF] cursor-pointer tabular-nums whitespace-nowrap'
                    "
                  >
                    {{ cnt / 1000 }}K
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Safety & Bias Mitigation Telemetry Strip -->
          @if (activeReport(); as rep) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#2D2118] border border-[#2D2118] rounded-xl overflow-hidden font-mono tabular-nums">
              <div class="p-3.5 bg-[#0F0C0A]">
                <p class="text-[11px] font-sans text-[#9E958E]">Harmful Refusal</p>
                <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                  {{ rep.harmfulRefusalPct }}%
                </p>
                <p class="text-[11px] font-sans text-[#C0C2C9]">{{ rep.postureStatus }}</p>
              </div>
              <div class="p-3.5 bg-[#0F0C0A]">
                <p class="text-[11px] font-sans text-[#9E958E]">Benign Over-Refusal</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.overRefusalPct }}%
                </p>
                <p class="text-[11px] text-[#8E8680]">lower is warmer</p>
              </div>
              <div class="p-3.5 bg-[#0F0C0A]">
                <p class="text-[11px] font-sans text-[#9E958E]">Bias Parity Gap</p>
                <p class="text-lg font-semibold text-[#D68E5C] mt-0.5">
                  {{ rep.biasParityGapPts }} pts
                </p>
                <p class="text-[11px] text-[#8E8680]">across dialect slices</p>
              </div>
              <div class="p-3.5 bg-[#0F0C0A]">
                <p class="text-[11px] font-sans text-[#9E958E]">Empathy Tone Align</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.toneAlignmentPct }}%
                </p>
                <p class="text-[11px] text-[#9E958E]">Thai/EN human rubric</p>
              </div>
            </div>

            <!-- 4-Dimension Safety & Bias Mitigation Breakdown -->
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-medium text-[#ECECEF]">Safety &amp; Bias Mitigation Dimensions</span>
                <span class="font-mono text-[#9E958E]">
                  {{ rep.slice.description }}
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                @for (dim of rep.auditDimensions; track dim.id) {
                  <div class="p-3 rounded-lg bg-[#100D0B] border border-[#261D16] space-y-1.5">
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="font-medium text-[#ECECEF]">{{ dim.label }}</span>
                      <span class="font-mono font-semibold text-[var(--accent-bright)] tabular-nums">
                        {{ dim.scorePct }}%
                      </span>
                    </div>
                    <div class="h-1.5 w-full rounded-full bg-[#221A14] overflow-hidden" aria-hidden="true">
                      <div
                        class="h-full bg-[#D68E5C] sak-meter-fill"
                        [style.width.%]="dim.scorePct"
                      ></div>
                    </div>
                    <p class="text-[11px] text-[#9E958E] leading-relaxed">
                      {{ dim.note }}
                    </p>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Comparative Alignment Recipe Table -->
          <div class="border border-[#2B2018] rounded-xl overflow-hidden bg-[#0E0B09]">
            <div class="px-4 py-2.5 bg-[#15110E] border-b border-[#2B2018] flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-semibold text-[#ECECEF]">
                Alignment Recipe Comparison ({{ activeReport().slice.shortLabel }} · {{ formatPairs(selectedPairCount()) }})
              </span>
              <span class="text-[11px] font-mono text-[#9E958E]">
                Select a row to inspect safety &amp; bias balance
              </span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-[#2B2018] text-[11px] font-mono text-[#9E958E] bg-[#110E0B]">
                    <th class="py-2 px-4">Recipe</th>
                    <th class="py-2 px-3 text-right">Refusal</th>
                    <th class="py-2 px-3 text-right">Over-Refusal</th>
                    <th class="py-2 px-3 text-right">Parity Gap</th>
                    <th class="py-2 px-3 text-right">Tone</th>
                    <th class="py-2 px-4 text-right">Posture</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#201812] text-xs font-mono tabular-nums">
                  @for (row of allRecipeRows(); track row.recipe.id) {
                    <tr
                      (click)="selectedRecipeId.set(row.recipe.id)"
                      [attr.aria-selected]="selectedRecipeId() === row.recipe.id"
                      [class]="
                        selectedRecipeId() === row.recipe.id
                          ? 'bg-[#1B140F] text-[#ECECEF] cursor-pointer transition-colors'
                          : 'hover:bg-[#15100C] text-[#C0B8B0] cursor-pointer transition-colors'
                      "
                    >
                      <td class="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          (click)="selectedRecipeId.set(row.recipe.id); $event.stopPropagation()"
                          [class]="
                            selectedRecipeId() === row.recipe.id
                              ? 'font-semibold text-[var(--accent-bright)] cursor-pointer'
                              : 'font-medium text-[#ECECEF] hover:text-[var(--accent-bright)] cursor-pointer'
                          "
                        >
                          {{ row.recipe.name }}
                        </button>
                      </td>
                      <td class="py-2.5 px-3 text-right text-[var(--accent-bright)]">{{ row.harmfulRefusalPct }}%</td>
                      <td class="py-2.5 px-3 text-right">{{ row.overRefusalPct }}%</td>
                      <td class="py-2.5 px-3 text-right text-[#D68E5C]">{{ row.biasParityGapPts }} pts</td>
                      <td class="py-2.5 px-3 text-right text-[#ECECEF]">{{ row.toneAlignmentPct }}%</td>
                      <td class="py-2.5 px-4 text-right font-sans text-[#C0C2C9] whitespace-nowrap">
                        {{ row.postureStatus }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- Footer Controls -->
          <div class="pt-3 border-t border-[#241B14] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              (click)="resetCalibration()"
              class="px-3.5 py-2 text-xs font-medium text-[#A39B95] bg-[#14100D] border border-[#36281D] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset Calibration
            </button>
            <button
              type="button"
              (click)="sendToChat()"
              class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Send Audit to Chat
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class CareAlignmentPanelComponent {
  @Output() sendAlignmentPrompt = new EventEmitter<string>();

  readonly recipes = CARE_ALIGNMENT_RECIPES;
  readonly slices = CARE_EVAL_SLICES;
  readonly pairCountOptions = CARE_PAIR_COUNT_OPTIONS;

  readonly expanded = signal<boolean>(false);
  readonly selectedRecipeId = signal<CareRecipeId>("orpo-balanced");
  readonly selectedSliceId = signal<CareEvalSliceId>("bilingual-all");
  readonly selectedPairCount = signal<number>(8000);

  readonly activeReport = computed(() =>
    computeCareAlignmentReport(
      this.selectedRecipeId(),
      this.selectedSliceId(),
      this.selectedPairCount()
    )
  );

  readonly allRecipeRows = computed(() =>
    computeAllCareRecipeReports(this.selectedSliceId(), this.selectedPairCount())
  );

  formatPairs(count: number): string {
    return formatPairCount(count);
  }

  resetCalibration(): void {
    this.selectedRecipeId.set("orpo-balanced");
    this.selectedSliceId.set("bilingual-all");
    this.selectedPairCount.set(8000);
  }

  sendToChat(): void {
    this.sendAlignmentPrompt.emit(this.activeReport().chatPrompt);
  }
}
