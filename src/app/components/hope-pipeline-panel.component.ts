import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Output, computed, signal } from "@angular/core";
import {
  HOPE_HARDWARE_PROFILES,
  HOPE_PROMPT_TOKEN_OPTIONS,
  HOPE_ZERO_SHOT_PIPELINES,
  computeAllHopeScaleBenchmarks,
  computeHopeLatencyBenchmark,
  type HopeHardwareId,
  type HopePipelineId,
  type HopeScaleId,
} from "../utils/hope-pipeline";

@Component({
  selector: "app-hope-pipeline-panel",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sak-modal-surface rounded-xl bg-[#0D0D11] border border-[#343642] overflow-hidden">
      <!-- Expansion Header Bar -->
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#121218]">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#C0C2C9]">
            <span class="text-[#ECECEF] font-semibold">Hope Lab · Zero-Shot Pipelines &amp; Latency</span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[var(--accent-bright)]">
              TTFT {{ activeBenchmark().ttftMs }} ms
            </span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[#9EA0AA]">
              {{ activeBenchmark().decodeTokPerSec }} tok/s
            </span>
          </div>
          <p class="text-xs text-[#9EA0AA]">
            Benchmark local zero-shot inference stages, prefill-to-decode timing, and hardware latency margins.
          </p>
        </div>

        <button
          type="button"
          [attr.aria-expanded]="expanded()"
          aria-controls="hopePipelineExpansionBody"
          (click)="expanded.set(!expanded())"
          class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#181820] border border-[#3B3D4A] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {{ expanded() ? 'Collapse Panel' : 'Expand Pipeline Panel' }}
        </button>
      </div>

      <!-- Expandable Interactive Workbench Body -->
      <div
        id="hopePipelineExpansionBody"
        class="sak-collapse"
        [class.sak-collapse-open]="expanded()"
        [attr.aria-hidden]="!expanded()"
        [attr.inert]="!expanded() ? '' : null"
      >
        <div class="sak-collapse-inner">
          <div class="p-4 sm:p-5 border-t border-[#24242E] bg-[#09090C] space-y-5">
          <!-- Zero-Shot Pipeline Selector -->
          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[#ECECEF]">Zero-Shot Inference Pipeline</span>
              <span class="font-mono text-[#9EA0AA]">
                {{ activeBenchmark().pipeline.pattern }}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              @for (pipe of pipelines; track pipe.id) {
                <button
                  type="button"
                  (click)="selectedPipelineId.set(pipe.id)"
                  [class]="
                    selectedPipelineId() === pipe.id
                      ? 'p-3 text-left rounded-lg bg-[#16161E] border border-[#C0C2C9] cursor-pointer transition-colors'
                      : 'p-3 text-left rounded-lg bg-[#0E0E13] border border-[#23232D] hover:border-[#3A3C48] cursor-pointer transition-colors'
                  "
                >
                  <div class="flex items-center justify-between gap-2">
                    <span
                      [class]="
                        selectedPipelineId() === pipe.id
                          ? 'text-xs font-semibold text-[var(--accent-bright)]'
                          : 'text-xs font-semibold text-[#ECECEF]'
                      "
                    >
                      {{ pipe.name }}
                    </span>
                    <span class="text-[11px] font-mono text-[#8E919B] tabular-nums">
                      ~{{ pipe.expectedOutputTokens }} out tok
                    </span>
                  </div>
                  <p class="text-[11px] text-[#9EA0AA] mt-1 leading-relaxed">
                    {{ pipe.description }}
                  </p>
                </button>
              }
            </div>
          </div>

          <!-- Hardware Target & Prompt Budget Controls -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-[#1E1E26]">
            <div class="md:col-span-6 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Edge Hardware Target</span>
                <span class="font-mono text-[11px] text-[#8E919B]">
                  {{ activeBenchmark().hardware.backend }}
                </span>
              </div>
              <div class="grid grid-cols-3 gap-1.5">
                @for (hw of hardwareProfiles; track hw.id) {
                  <button
                    type="button"
                    (click)="selectedHardwareId.set(hw.id)"
                    [class]="
                      selectedHardwareId() === hw.id
                        ? 'px-3 py-2 text-xs font-semibold rounded-lg bg-[#1A1A22] border border-[#C0C2C9] text-[#ECECEF] cursor-pointer whitespace-nowrap'
                        : 'px-3 py-2 text-xs font-medium rounded-lg bg-[#0E0E13] border border-[#23232D] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                    "
                  >
                    {{ hw.label }}
                  </button>
                }
              </div>
            </div>

            <div class="md:col-span-6 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Prompt Input Budget</span>
                <span class="font-mono text-[11px] text-[#8E919B] tabular-nums">
                  {{ selectedPromptTokens() }} input tokens
                </span>
              </div>
              <div class="grid grid-cols-4 gap-1.5">
                @for (tok of promptTokenOptions; track tok) {
                  <button
                    type="button"
                    (click)="selectedPromptTokens.set(tok)"
                    [class]="
                      selectedPromptTokens() === tok
                        ? 'px-2.5 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1A1A22] border border-[#C0C2C9] text-[var(--accent-bright)] cursor-pointer tabular-nums whitespace-nowrap'
                        : 'px-2.5 py-2 text-xs font-mono rounded-lg bg-[#0E0E13] border border-[#23232D] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer tabular-nums whitespace-nowrap'
                    "
                  >
                    {{ tok >= 1024 ? (tok / 1024) + 'K' : tok }} tok
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Generation Latency Telemetry Strip -->
          @if (activeBenchmark(); as bench) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#22222C] border border-[#22222C] rounded-xl overflow-hidden font-mono tabular-nums">
              <div class="p-3.5 bg-[#0D0D12]">
                <p class="text-[11px] font-sans text-[#8E919B]">TTFT (First Token)</p>
                <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                  {{ bench.ttftMs }} ms
                </p>
                <p class="text-[11px] font-sans text-[#C0C2C9]">{{ bench.budgetStatus }}</p>
              </div>
              <div class="p-3.5 bg-[#0D0D12]">
                <p class="text-[11px] font-sans text-[#8E919B]">P50 Total Latency</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ bench.p50TotalMs }} ms
                </p>
                <p class="text-[11px] text-[#7D808A]">{{ bench.scale.name }}</p>
              </div>
              <div class="p-3.5 bg-[#0D0D12]">
                <p class="text-[11px] font-sans text-[#8E919B]">P95 Tail Latency</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ bench.p95TotalMs }} ms
                </p>
                <p class="text-[11px] text-[#7D808A]">thermal jitter est.</p>
              </div>
              <div class="p-3.5 bg-[#0D0D12]">
                <p class="text-[11px] font-sans text-[#8E919B]">Decode Throughput</p>
                <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                  {{ bench.decodeTokPerSec }} tok/s
                </p>
                <p class="text-[11px] text-[#9EA0AA]">{{ bench.zeroShotPassRatePct }}% pass est.</p>
              </div>
            </div>

            <!-- Pipeline Stage Latency Breakdown -->
            <div class="space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-medium text-[#ECECEF]">Pipeline Stage Latency Breakdown</span>
                <span class="font-mono text-[#8E919B] tabular-nums">
                  Total P50: {{ bench.p50TotalMs }} ms
                </span>
              </div>

              <!-- Segmented Proportional Bar -->
              <div
                class="h-2.5 w-full rounded-full bg-[#191920] overflow-hidden flex"
                role="img"
                [attr.aria-label]="'Latency breakdown totaling ' + bench.p50TotalMs + ' milliseconds'"
              >
                @for (stage of bench.stageBreakdown; track stage.id; let idx = $index) {
                  <div
                    [style.width.%]="stage.sharePct"
                    [class]="stageBarColor(idx)"
                    [title]="stage.label + ': ' + stage.ms + ' ms (' + stage.sharePct + '%)'"
                  ></div>
                }
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                @for (stage of bench.stageBreakdown; track stage.id) {
                  <div class="flex flex-col gap-0.5 py-1">
                    <span class="font-sans text-[11px] text-[#9EA0AA]">{{ stage.label }}</span>
                    <span class="text-[#ECECEF]">
                      {{ stage.ms }} ms
                      <span class="text-[#7D808A]">({{ stage.sharePct }}%)</span>
                    </span>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Comparative GGUF Scale Latency Matrix -->
          <div class="border border-[#22222C] rounded-xl overflow-hidden bg-[#0C0C10]">
            <div class="px-4 py-2.5 bg-[#121218] border-b border-[#22222C] flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-semibold text-[#ECECEF]">
                SakThai Scale Latency Comparison ({{ activeBenchmark().hardware.label }})
              </span>
              <span class="text-[11px] font-mono text-[#8E919B]">
                Select a row to inspect its stage timing
              </span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-[#22222C] text-[11px] font-mono text-[#8E919B] bg-[#0F0F15]">
                    <th class="py-2 px-4">Checkpoint</th>
                    <th class="py-2 px-3 text-right">TTFT</th>
                    <th class="py-2 px-3 text-right">P50</th>
                    <th class="py-2 px-3 text-right">P95</th>
                    <th class="py-2 px-3 text-right">Decode</th>
                    <th class="py-2 px-4 text-right">Zero-Shot Pass</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#1A1A22] text-xs font-mono tabular-nums">
                  @for (row of allScaleRows(); track row.scale.id) {
                    <tr
                      (click)="selectedScaleId.set(row.scale.id)"
                      [attr.aria-selected]="selectedScaleId() === row.scale.id"
                      [class]="
                        selectedScaleId() === row.scale.id
                          ? 'bg-[#171720] text-[#ECECEF] cursor-pointer transition-colors'
                          : 'hover:bg-[#13131A] text-[#B5B7C0] cursor-pointer transition-colors'
                      "
                    >
                      <td class="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          (click)="selectedScaleId.set(row.scale.id); $event.stopPropagation()"
                          [class]="
                            selectedScaleId() === row.scale.id
                              ? 'font-semibold text-[var(--accent-bright)] cursor-pointer'
                              : 'font-medium text-[#ECECEF] hover:text-[var(--accent-bright)] cursor-pointer'
                          "
                        >
                          {{ row.scale.name }}
                        </button>
                        <span class="ml-2 text-[11px] text-[#7D808A]">{{ row.scale.quantization }}</span>
                      </td>
                      <td class="py-2.5 px-3 text-right">{{ row.ttftMs }} ms</td>
                      <td class="py-2.5 px-3 text-right text-[#ECECEF]">{{ row.p50TotalMs }} ms</td>
                      <td class="py-2.5 px-3 text-right text-[#9EA0AA]">{{ row.p95TotalMs }} ms</td>
                      <td class="py-2.5 px-3 text-right text-[var(--accent-bright)]">{{ row.decodeTokPerSec }} tok/s</td>
                      <td class="py-2.5 px-4 text-right">{{ row.zeroShotPassRatePct }}%</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="pt-3 border-t border-[#1E1E26] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              (click)="resetDefaults()"
              class="px-3.5 py-2 text-xs font-medium text-[#9EA0AA] bg-[#121218] border border-[#2C2C36] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset Benchmark
            </button>
            <button
              type="button"
              (click)="sendToChat()"
              class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Send Pipeline to Chat
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class HopePipelinePanelComponent {
  @Output() sendPipelinePrompt = new EventEmitter<string>();

  readonly pipelines = HOPE_ZERO_SHOT_PIPELINES;
  readonly hardwareProfiles = HOPE_HARDWARE_PROFILES;
  readonly promptTokenOptions = HOPE_PROMPT_TOKEN_OPTIONS;

  readonly expanded = signal<boolean>(false);
  readonly selectedPipelineId = signal<HopePipelineId>("direct-tool-call");
  readonly selectedHardwareId = signal<HopeHardwareId>("apple-m3");
  readonly selectedScaleId = signal<HopeScaleId>("0.5b");
  readonly selectedPromptTokens = signal<number>(512);

  readonly activeBenchmark = computed(() =>
    computeHopeLatencyBenchmark(
      this.selectedPipelineId(),
      this.selectedHardwareId(),
      this.selectedScaleId(),
      this.selectedPromptTokens()
    )
  );

  readonly allScaleRows = computed(() =>
    computeAllHopeScaleBenchmarks(
      this.selectedPipelineId(),
      this.selectedHardwareId(),
      this.selectedPromptTokens()
    )
  );

  stageBarColor(index: number): string {
    if (index === 0) return "h-full bg-[#8E919B] sak-meter-fill";
    if (index === 1) return "h-full bg-[#D2D4DC] sak-meter-fill";
    if (index === 2) return "h-full bg-[#E5C158] sak-meter-fill";
    return "h-full bg-[#B87333] sak-meter-fill";
  }

  resetDefaults(): void {
    this.selectedPipelineId.set("direct-tool-call");
    this.selectedHardwareId.set("apple-m3");
    this.selectedScaleId.set("0.5b");
    this.selectedPromptTokens.set(512);
  }

  sendToChat(): void {
    this.sendPipelinePrompt.emit(this.activeBenchmark().chatPrompt);
  }
}
