import { CommonModule } from "@angular/common";
import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  Output,
  computed,
  signal,
} from "@angular/core";
import {
  CONTEXT_WINDOW_OPTIONS,
  DREAM_HORIZON_PHASES,
  DREAM_VISION_METRICS,
  SAKTHAI_BASE_SCALES,
  computeAllQuantRows,
  computeQuantBlueprintSpec,
  formatStorageGb,
  type DreamHorizonId,
  type DreamModalTab,
  type GgufQuantId,
  type KvCachePrecision,
  type SakthaiScaleId,
} from "../utils/dream-blueprint";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";

@Component({
  selector: "app-dream-blueprint-modal",
  standalone: true,
  imports: [CommonModule, SlidingTabIndicatorDirective],
  template: `
    @if (open) {
      <div
        class="sak-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#040405]/84 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dreamBlueprintModalTitle"
        (click)="onBackdropClick($event)"
      >
        <div
          class="sak-modal-surface atelier-panel atelier-card-gold w-full max-w-5xl rounded-2xl overflow-hidden my-auto shadow-[0_28px_72px_-20px_rgba(0,0,0,0.96)]"
          (click)="$event.stopPropagation()"
        >
          <div class="metallic-hairline"></div>

          <!-- Modal Header -->
          <div class="px-5 sm:px-7 py-5 bg-[#111115] border-b border-[#24242C] space-y-4">
            <div class="flex items-start justify-between gap-4">
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
                  <span class="text-[var(--accent-bright)] font-semibold">Stage 01 · Dream</span>
                  <span aria-hidden="true">·</span>
                  <span>SakThai</span>
                  <span aria-hidden="true">·</span>
                  <span>ความฝัน</span>
                  <span aria-hidden="true">·</span>
                  <span class="text-[var(--accent-secondary)]">Edge AI Horizon</span>
                </div>
                <h2
                  id="dreamBlueprintModalTitle"
                  class="font-display text-xl sm:text-2xl font-semibold text-[#ECECEF] text-balance"
                >
                  Dream Stage Deep-Dive — Vision Metrics &amp; Speculative GGUF Blueprints
                </h2>
              </div>

              <button
                type="button"
                (click)="closeModal()"
                aria-label="Close Dream blueprint modal"
                class="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#16161B] border border-[#2C2C34] text-[#9EA0AA] hover:text-[#ECECEF] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>

            <!-- Segmented Tab Bar -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div
                sakTabRail
                [sakTabKey]="activeTab()"
                class="sak-tab-rail inline-flex items-center gap-1 p-1 bg-[#09090B] border border-[#26262C] rounded-lg"
                role="tablist"
                aria-label="Dream blueprint sections"
              >
                <span class="sak-tab-pill" aria-hidden="true"></span>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'vision'"
                  [attr.data-tab-active]="activeTab() === 'vision' ? 'true' : null"
                  (click)="activeTab.set('vision')"
                  [class]="
                    activeTab() === 'vision'
                      ? 'relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'relative z-10 px-3.5 py-1.5 text-xs font-medium rounded-md text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  Vision Metrics &amp; Horizon
                </button>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'quantization'"
                  [attr.data-tab-active]="activeTab() === 'quantization' ? 'true' : null"
                  (click)="activeTab.set('quantization')"
                  [class]="
                    activeTab() === 'quantization'
                      ? 'relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'relative z-10 px-3.5 py-1.5 text-xs font-medium rounded-md text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  GGUF Quantization Blueprints
                </button>
              </div>

              <p class="text-xs font-mono text-[#8E919B] tabular-nums">
                Active Spec: {{ selectedBlueprint().scale.name }} · {{ selectedBlueprint().quant.id }} ·
                {{ selectedBlueprint().totalRamGb.toFixed(2) }} GB RAM
              </p>
            </div>
          </div>

          <!-- Modal Body -->
          <div class="p-5 sm:p-7 bg-[#09090B] max-h-[72vh] overflow-y-auto space-y-6">
            @if (activeTab() === 'vision') {
              <div class="space-y-6 sak-view-enter">
              <!-- Core Vision Metrics Strip (Single-Elevation, Clean Dividers) -->
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[#222228] border border-[#222228] rounded-xl overflow-hidden">
                @for (metric of visionMetrics; track metric.id) {
                  <div class="p-4 bg-[#0D0D11] space-y-1.5">
                    <p class="text-xs text-[#9EA0AA]">{{ metric.label }}</p>
                    <p class="font-mono text-xl font-semibold text-[var(--accent-bright)] tabular-nums">
                      {{ metric.target }}
                    </p>
                    <p class="text-[11px] font-mono text-[#C0C2C9]">{{ metric.unitContext }}</p>
                    <p class="text-xs text-[#8E919B] leading-relaxed pt-1">
                      {{ metric.rationale }}
                    </p>
                  </div>
                }
              </div>

              <!-- 3-Year Horizon Interactive Roadmap -->
              <div class="space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 class="font-display text-base font-semibold text-[#ECECEF]">
                      Three-Year Edge AI Horizon
                    </h3>
                    <p class="text-xs text-[#8E919B] mt-0.5">
                      Select a milestone phase to inspect target quantization, RAM ceilings, and engineering deliverables.
                    </p>
                  </div>

                  <div class="inline-flex items-center gap-1 p-1 bg-[#111115] border border-[#26262C] rounded-lg self-start">
                    @for (phase of horizonPhases; track phase.id) {
                      <button
                        type="button"
                        (click)="selectHorizon(phase.id)"
                        [class]="
                          selectedHorizonId() === phase.id
                            ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0'
                            : 'px-3 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0'
                        "
                      >
                        {{ phase.label }}
                      </button>
                    }
                  </div>
                </div>

                @if (activeHorizon(); as phase) {
                  <div class="p-5 rounded-xl bg-[#0E0E12] border border-[#24242C] space-y-5">
                    <div class="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-[#222228]">
                      <div class="space-y-1.5 max-w-2xl">
                        <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
                          <span class="text-[var(--accent-secondary)]">{{ phase.timeframe }}</span>
                          <span aria-hidden="true">·</span>
                          <span>Target Scale: {{ phase.targetScale }}</span>
                          <span aria-hidden="true">·</span>
                          <span>Default Quant: {{ phase.targetQuant }}</span>
                        </div>
                        <h4 class="font-display text-lg font-semibold text-[var(--accent-bright)]">
                          {{ phase.title }}
                        </h4>
                        <p class="text-sm text-[#B5B7C0] leading-relaxed">
                          {{ phase.summary }}
                        </p>
                      </div>

                      <div class="grid grid-cols-2 gap-4 shrink-0 text-right font-mono tabular-nums">
                        <div>
                          <p class="text-[11px] text-[#8E919B]">Tool-Call Goal</p>
                          <p class="text-sm font-semibold text-[#ECECEF] mt-0.5">
                            {{ phase.toolAccuracyTarget }}
                          </p>
                        </div>
                        <div>
                          <p class="text-[11px] text-[#8E919B]">RAM Ceiling</p>
                          <p class="text-sm font-semibold text-[var(--accent-bright)] mt-0.5">
                            {{ phase.edgeRamCeiling }}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div class="space-y-2.5">
                      <p class="text-xs font-mono text-[#9EA0AA]">Concrete Milestone Deliverables</p>
                      <ol class="space-y-2 text-sm text-[#D2D4DC] list-decimal list-inside">
                        @for (item of phase.deliverables; track item) {
                          <li class="leading-relaxed">{{ item }}</li>
                        }
                      </ol>
                    </div>

                    <div class="pt-3 border-t border-[#1E1E25] flex flex-wrap items-center justify-between gap-3">
                      <p class="text-xs text-[#8E919B]">
                        Ready to inspect the exact disk, RAM, and KV cache math for this horizon?
                      </p>
                      <button
                        type="button"
                        (click)="openQuantizationForPhase(phase.id)"
                        class="px-4 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#16130B] border border-[#4D3D1A] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Inspect {{ phase.targetQuant }} Blueprint →
                      </button>
                    </div>
                  </div>
                }
              </div>
              </div>
            } @else {
              <div class="space-y-6 sak-view-enter">
              <!-- TAB 2: SPECULATIVE GGUF MODEL QUANTIZATION BLUEPRINTS -->
              <!-- Interactive Configurator Controls -->
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 pb-5 border-b border-[#222228]">
                <!-- Model Scale Picker -->
                <div class="lg:col-span-6 space-y-2">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-medium text-[#ECECEF]">SakThai Base Scale</span>
                    <span class="font-mono text-[#8E919B]">
                      {{ selectedBlueprint().scale.architecture }} · {{ selectedBlueprint().scale.statusLabel }}
                    </span>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    @for (sc of baseScales; track sc.id) {
                      <button
                        type="button"
                        (click)="selectedScaleId.set(sc.id)"
                        [class]="
                          selectedScaleId() === sc.id
                            ? 'px-3 py-2 text-left rounded-lg bg-[#1A160B] border border-[var(--accent)] cursor-pointer transition-colors'
                            : 'px-3 py-2 text-left rounded-lg bg-[#101014] border border-[#24242C] hover:border-[#3A3A44] cursor-pointer transition-colors'
                        "
                      >
                        <p class="text-xs font-semibold text-[#ECECEF] whitespace-nowrap">{{ sc.name }}</p>
                        <p class="text-[11px] font-mono text-[#8E919B] tabular-nums mt-0.5">
                          {{ sc.paramsBillions }}B params
                        </p>
                      </button>
                    }
                  </div>
                </div>

                <!-- Context Window Picker -->
                <div class="lg:col-span-3 space-y-2">
                  <span class="block text-xs font-medium text-[#ECECEF]">Context Window</span>
                  <div class="grid grid-cols-2 gap-1.5">
                    @for (ctx of contextOptions; track ctx) {
                      <button
                        type="button"
                        (click)="selectedContext.set(ctx)"
                        [class]="
                          selectedContext() === ctx
                            ? 'px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer tabular-nums whitespace-nowrap'
                            : 'px-3 py-2 text-xs font-mono rounded-lg bg-[#101014] border border-[#24242C] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer tabular-nums whitespace-nowrap'
                        "
                      >
                        {{ ctx / 1024 }}K tok
                      </button>
                    }
                  </div>
                </div>

                <!-- KV Cache Precision -->
                <div class="lg:col-span-3 space-y-2">
                  <span class="block text-xs font-medium text-[#ECECEF]">KV Cache Precision</span>
                  <div class="grid grid-cols-2 gap-1.5">
                    @for (kv of kvOptions; track kv) {
                      <button
                        type="button"
                        (click)="selectedKvPrecision.set(kv)"
                        [class]="
                          selectedKvPrecision() === kv
                            ? 'px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                            : 'px-3 py-2 text-xs font-mono rounded-lg bg-[#101014] border border-[#24242C] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                        "
                      >
                        {{ kv }} KV
                      </button>
                    }
                  </div>
                  <p class="text-[11px] text-[#7D808A]">
                    Q8_0 cuts KV cache RAM nearly in half for long Thai/EN sessions.
                  </p>
                </div>
              </div>

              <!-- Live Computed Blueprint Summary Strip -->
              @if (selectedBlueprint(); as bp) {
                <div class="grid grid-cols-2 sm:grid-cols-5 gap-px bg-[#222228] border border-[#222228] rounded-xl overflow-hidden font-mono tabular-nums">
                  <div class="p-3.5 bg-[#0E0E12]">
                    <p class="text-[11px] font-sans text-[#8E919B]">GGUF Disk Size</p>
                    <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                      {{ formatSize(bp.weightsGb) }}
                    </p>
                    <p class="text-[11px] text-[#7D808A]">{{ bp.quant.bitsPerWeight }} bpw</p>
                  </div>
                  <div class="p-3.5 bg-[#0E0E12]">
                    <p class="text-[11px] font-sans text-[#8E919B]">KV Cache ({{ bp.kvCachePrecision }})</p>
                    <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                      {{ formatSize(bp.kvCacheGb) }}
                    </p>
                    <p class="text-[11px] text-[#7D808A]">{{ bp.contextTokens.toLocaleString() }} ctx</p>
                  </div>
                  <div class="p-3.5 bg-[#0E0E12]">
                    <p class="text-[11px] font-sans text-[#8E919B]">Total Local RAM</p>
                    <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                      {{ bp.totalRamGb.toFixed(2) }} GB
                    </p>
                    <p class="text-[11px] text-[var(--accent-secondary)]">{{ bp.hardwareFit }}</p>
                  </div>
                  <div class="p-3.5 bg-[#0E0E12]">
                    <p class="text-[11px] font-sans text-[#8E919B]">Est. Throughput</p>
                    <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                      {{ bp.estimatedTokPerSec }} tok/s
                    </p>
                    <p class="text-[11px] text-[#7D808A]">Edge unified mem</p>
                  </div>
                  <div class="p-3.5 bg-[#0E0E12] col-span-2 sm:col-span-1">
                    <p class="text-[11px] font-sans text-[#8E919B]">Tool-Call Retention</p>
                    <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                      {{ bp.projectedToolAccuracyPct }}%
                    </p>
                    <p class="text-[11px] text-[#7D808A]">
                      {{ bp.quant.imatrixRecommended ? 'imatrix advised' : 'direct quant' }}
                    </p>
                  </div>
                </div>
              }

              <!-- Quantization Matrix Table + Inline Visual Efficiency Bars -->
              <div class="border border-[#222228] rounded-xl overflow-hidden bg-[#0D0D11]">
                <div class="px-4 py-3 bg-[#121216] border-b border-[#222228] flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs font-semibold text-[#ECECEF]">
                    Quantization Blueprint Matrix — {{ selectedBlueprint().scale.name }}
                  </p>
                  <p class="text-[11px] font-mono text-[#8E919B]">
                    Click any row to inspect its CLI recipe &amp; memory envelope
                  </p>
                </div>

                <div class="overflow-x-auto">
                  <table class="w-full text-left border-collapse">
                    <thead>
                      <tr class="border-b border-[#222228] text-[11px] font-mono text-[#8E919B] bg-[#0F0F13]">
                        <th class="py-2.5 px-4">Quant</th>
                        <th class="py-2.5 px-3 text-right">BPW</th>
                        <th class="py-2.5 px-3 text-right">Weights</th>
                        <th class="py-2.5 px-3 text-right">Total RAM</th>
                        <th class="py-2.5 px-3 text-right">Est. tok/s</th>
                        <th class="py-2.5 px-3 text-right">Tool JSON</th>
                        <th class="py-2.5 px-4">Hardware Fit &amp; Guidance</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#1A1A21] text-xs font-mono tabular-nums">
                      @for (row of allQuantRows(); track row.quant.id) {
                        <tr
                          (click)="selectedQuantId.set(row.quant.id)"
                          [attr.aria-selected]="selectedQuantId() === row.quant.id"
                          [class]="
                            selectedQuantId() === row.quant.id
                              ? 'bg-[#19150B] text-[#ECECEF] cursor-pointer transition-colors'
                              : 'hover:bg-[#141419] text-[#B5B7C0] cursor-pointer transition-colors'
                          "
                        >
                          <td class="py-2.5 px-4 font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              (click)="selectedQuantId.set(row.quant.id); $event.stopPropagation()"
                              [class]="
                                selectedQuantId() === row.quant.id
                                  ? 'text-[var(--accent-bright)] font-semibold cursor-pointer'
                                  : 'text-[#ECECEF] hover:text-[var(--accent-bright)] cursor-pointer'
                              "
                            >
                              {{ row.quant.id }}
                            </button>
                            @if (row.quant.id === 'Q4_K_M') {
                              <span class="ml-2 font-sans text-[11px] font-normal text-[var(--accent-secondary)]">
                                Recommended
                              </span>
                            }
                          </td>
                          <td class="py-2.5 px-3 text-right text-[#9EA0AA]">{{ row.quant.bitsPerWeight.toFixed(2) }}</td>
                          <td class="py-2.5 px-3 text-right">{{ formatSize(row.weightsGb) }}</td>
                          <td class="py-2.5 px-3 text-right text-[#ECECEF]">{{ row.totalRamGb.toFixed(2) }} GB</td>
                          <td class="py-2.5 px-3 text-right text-[var(--accent-bright)]">{{ row.estimatedTokPerSec }}</td>
                          <td class="py-2.5 px-3 text-right">
                            <div class="inline-flex items-center gap-2 justify-end">
                              <span>{{ row.projectedToolAccuracyPct }}%</span>
                              <span class="w-12 h-1.5 rounded-full bg-[#1F1F26] overflow-hidden hidden sm:inline-block" aria-hidden="true">
                                <span
                                  class="block h-full bg-[var(--accent)] sak-meter-fill"
                                  [style.width.%]="accuracyBarPct(row.projectedToolAccuracyPct)"
                                ></span>
                              </span>
                            </div>
                          </td>
                          <td class="py-2.5 px-4 font-sans text-[#9EA0AA]">
                            <span class="text-[#D2D4DC]">{{ row.hardwareFit }}</span>
                            <span aria-hidden="true" class="mx-1.5 text-[#4E505B]">·</span>
                            <span>{{ row.quant.tierNote }}</span>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Reproducible llama.cpp CLI Blueprint Recipe -->
              @if (selectedBlueprint(); as bp) {
                <div class="p-4 rounded-xl bg-[#0C0C10] border border-[#24242C] space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="text-xs font-mono text-[#9EA0AA]">
                      <span class="text-[var(--accent-bright)] font-semibold">Reproducible llama.cpp Recipe</span>
                      <span aria-hidden="true" class="mx-1.5">·</span>
                      <span>{{ bp.scale.repoId }}</span>
                    </div>
                    <button
                      type="button"
                      (click)="copyCliRecipe()"
                      class="px-3 py-1.5 text-xs font-mono text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {{ copiedRecipe() ? 'Recipe Copied' : 'Copy CLI Recipe' }}
                    </button>
                  </div>

                  <pre class="p-3 rounded-lg bg-[#070709] border border-[#1E1E25] text-[11px] font-mono text-[#D2D4DC] overflow-x-auto leading-relaxed m-0">@if (bp.quant.imatrixRecommended) {{{ bp.imatrixCommand }}
}{{ bp.quantizeCommand }}</pre>
                </div>
              }
              </div>
            }
          </div>

          <!-- Modal Footer Actions -->
          <div class="px-5 sm:px-7 py-4 bg-[#111115] border-t border-[#24242C] flex flex-wrap items-center justify-between gap-3">
            <p class="text-xs font-mono text-[#8E919B]">
              Press Esc to close · Blueprint metrics update live from GQA &amp; llama.cpp memory formulas
            </p>
            <div class="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                (click)="closeModal()"
                class="px-4 py-2 text-xs font-medium text-[#C0C2C9] bg-[#16161B] border border-[#2C2C34] hover:border-[#4A4B56] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Close
              </button>
              <button
                type="button"
                (click)="emitBlueprintPrompt()"
                class="gold-btn px-5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                Send Blueprint to Chat
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class DreamBlueprintModalComponent {
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();
  @Output() sendBlueprintPrompt = new EventEmitter<string>();

  readonly visionMetrics = DREAM_VISION_METRICS;
  readonly horizonPhases = DREAM_HORIZON_PHASES;
  readonly baseScales = SAKTHAI_BASE_SCALES;
  readonly contextOptions = CONTEXT_WINDOW_OPTIONS;
  readonly kvOptions: KvCachePrecision[] = ["F16", "Q8_0"];

  readonly activeTab = signal<DreamModalTab>("vision");
  readonly selectedHorizonId = signal<DreamHorizonId>("year-1");
  readonly selectedScaleId = signal<SakthaiScaleId>("0.5b");
  readonly selectedQuantId = signal<GgufQuantId>("Q4_K_M");
  readonly selectedContext = signal<number>(8192);
  readonly selectedKvPrecision = signal<KvCachePrecision>("F16");
  readonly copiedRecipe = signal<boolean>(false);

  readonly activeHorizon = computed(
    () => this.horizonPhases.find((p) => p.id === this.selectedHorizonId()) ?? this.horizonPhases[0]
  );

  readonly allQuantRows = computed(() =>
    computeAllQuantRows(
      this.selectedScaleId(),
      this.selectedContext(),
      this.selectedKvPrecision()
    )
  );

  readonly selectedBlueprint = computed(() =>
    computeQuantBlueprintSpec(
      this.selectedScaleId(),
      this.selectedQuantId(),
      this.selectedContext(),
      this.selectedKvPrecision()
    )
  );

  @HostListener("document:keydown.escape")
  handleEscape(): void {
    if (this.open) {
      this.closeModal();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeModal();
    }
  }

  closeModal(): void {
    this.closed.emit();
  }

  selectHorizon(id: DreamHorizonId): void {
    this.selectedHorizonId.set(id);
  }

  openQuantizationForPhase(id: DreamHorizonId): void {
    if (id === "year-1") {
      this.selectedScaleId.set("0.5b");
      this.selectedQuantId.set("Q4_K_M");
      this.selectedContext.set(8192);
      this.selectedKvPrecision.set("F16");
    } else if (id === "year-2") {
      this.selectedScaleId.set("3b");
      this.selectedQuantId.set("Q5_K_M");
      this.selectedContext.set(16384);
      this.selectedKvPrecision.set("Q8_0");
    } else {
      this.selectedScaleId.set("7b");
      this.selectedQuantId.set("Q5_K_M");
      this.selectedContext.set(32768);
      this.selectedKvPrecision.set("Q8_0");
    }
    this.activeTab.set("quantization");
  }

  formatSize(gb: number): string {
    return formatStorageGb(gb);
  }

  accuracyBarPct(pct: number): number {
    // Map 85%..100% cleanly into 15%..100% bar width for visual discrimination
    return Math.max(12, Math.min(100, Math.round(((pct - 80) / 20) * 100)));
  }

  async copyCliRecipe(): Promise<void> {
    const bp = this.selectedBlueprint();
    const text = bp.quant.imatrixRecommended
      ? `${bp.imatrixCommand}\n${bp.quantizeCommand}`
      : bp.quantizeCommand;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; still give clean feedback
    }
    this.copiedRecipe.set(true);
    setTimeout(() => this.copiedRecipe.set(false), 1800);
  }

  emitBlueprintPrompt(): void {
    this.sendBlueprintPrompt.emit(this.selectedBlueprint().chatPrompt);
    this.closeModal();
  }
}
