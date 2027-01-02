import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Output, computed, signal } from "@angular/core";
import {
  GROWTH_CURRICULA,
  GROWTH_DOMAINS,
  GROWTH_GENERATION_OPTIONS,
  GROWTH_REPLAY_OPTIONS,
  buildTrajectorySvgPoints,
  computeGrowthEvolutionReport,
  type GrowthCurriculumId,
  type GrowthDomainId,
  type GrowthGenerationCount,
  type GrowthReplayRatio,
} from "../utils/growth-evolution";

@Component({
  selector: "app-growth-evolution-panel",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sak-modal-surface rounded-xl bg-[#100D0B] border border-[#3E2A1E] overflow-hidden">
      <!-- Expansion Header Bar -->
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#16110D]">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#C0C2C9]">
            <span class="text-[#ECECEF] font-semibold">Growth Lab · Autonomous Skill Acquisition &amp; Self-Play</span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span
              [class]="
                activeReport().posture === 'Drift Watch'
                  ? 'text-[var(--accent-secondary)] font-semibold'
                  : 'text-[var(--accent-bright)] font-semibold'
              "
            >
              {{ activeReport().posture }}
            </span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[#9EA0AA]">
              Pass@1 {{ activeReport().finalPassAt1Pct }}%
            </span>
          </div>
          <p class="text-xs text-[#9EA0AA]">
            Simulate recursive self-play rounds, inspect autonomous skill gains, and configure downstream LoRA domain adaptation.
          </p>
        </div>

        <button
          type="button"
          [attr.aria-expanded]="expanded()"
          aria-controls="growthEvolutionExpansionBody"
          (click)="expanded.set(!expanded())"
          class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#1F1711] border border-[#4D3424] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {{ expanded() ? 'Collapse Panel' : 'Expand Growth Panel' }}
        </button>
      </div>

      <!-- Expandable Autonomous Skill Acquisition & Recursive Self-Play Body -->
      <div
        id="growthEvolutionExpansionBody"
        class="sak-collapse"
        [class.sak-collapse-open]="expanded()"
        [attr.aria-hidden]="!expanded()"
        [attr.inert]="!expanded() ? '' : null"
      >
        <div class="sak-collapse-inner">
          <div class="p-4 sm:p-5 border-t border-[#2E2017] bg-[#0B0908] space-y-5">
          <!-- Downstream Domain Selector -->
          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[#ECECEF]">Downstream Adaptation Domain</span>
              <span class="font-mono text-[11px] text-[#8E919B]">
                Adapter: {{ activeReport().domain.adapterTag }} · LoRA r={{ activeReport().domain.loraRank }}
              </span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              @for (dom of domains; track dom.id) {
                <button
                  type="button"
                  (click)="selectedDomainId.set(dom.id)"
                  [class]="
                    selectedDomainId() === dom.id
                      ? 'px-3 py-2 text-left rounded-lg bg-[#1F1711] border border-[var(--accent-secondary)] cursor-pointer transition-colors'
                      : 'px-3 py-2 text-left rounded-lg bg-[#120E0B] border border-[#2A1E17] hover:border-[#4D3424] cursor-pointer transition-colors'
                  "
                >
                  <p class="text-xs font-semibold text-[#ECECEF] whitespace-nowrap">{{ dom.shortLabel }}</p>
                  <p class="text-[11px] font-mono text-[#8E919B] tabular-nums mt-0.5">
                    Base {{ dom.basePassAt1Pct }}% · {{ dom.adapterSizeMb }} MB
                  </p>
                </button>
              }
            </div>
          </div>

          <!-- Autonomous Self-Play Curriculum & Depth Controls -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-[#231912]">
            <div class="lg:col-span-7 space-y-2">
              <span class="block text-xs font-medium text-[#ECECEF]">Self-Play Curriculum Strategy</span>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                @for (cur of curricula; track cur.id) {
                  <button
                    type="button"
                    (click)="selectedCurriculumId.set(cur.id)"
                    [class]="
                      selectedCurriculumId() === cur.id
                        ? 'p-2.5 text-left rounded-lg bg-[#1F1711] border border-[var(--accent-secondary)] cursor-pointer transition-colors'
                        : 'p-2.5 text-left rounded-lg bg-[#120E0B] border border-[#2A1E17] hover:border-[#4D3424] cursor-pointer transition-colors'
                    "
                  >
                    <p
                      [class]="
                        selectedCurriculumId() === cur.id
                          ? 'text-xs font-semibold text-[var(--accent-bright)]'
                          : 'text-xs font-semibold text-[#ECECEF]'
                      "
                    >
                      {{ cur.name }}
                    </p>
                    <p class="text-[11px] text-[#9EA0AA] mt-0.5 leading-snug">{{ cur.summary }}</p>
                  </button>
                }
              </div>
            </div>

            <div class="lg:col-span-5 space-y-3">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-[#ECECEF]">Recursive Self-Play Rounds</span>
                  <span class="font-mono text-[11px] text-[#8E919B] tabular-nums">
                    ~{{ activeReport().estimatedMinutes }} min local QLoRA
                  </span>
                </div>
                <div class="grid grid-cols-4 gap-1.5">
                  @for (g of generationOptions; track g) {
                    <button
                      type="button"
                      (click)="selectedGenerations.set(g)"
                      [class]="
                        selectedGenerations() === g
                          ? 'px-2.5 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1F1711] border border-[var(--accent-secondary)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                          : 'px-2.5 py-2 text-xs font-mono rounded-lg bg-[#120E0B] border border-[#2A1E17] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                      "
                    >
                      Gen {{ g }}
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-[#ECECEF]">Core Thai/EN Replay Ratio</span>
                  <span class="font-mono text-[11px] text-[#8E919B]">Anti-forgetting anchor</span>
                </div>
                <div class="grid grid-cols-3 gap-1.5">
                  @for (r of replayOptions; track r) {
                    <button
                      type="button"
                      (click)="selectedReplayRatio.set(r)"
                      [class]="
                        selectedReplayRatio() === r
                          ? 'px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg bg-[#1F1711] border border-[var(--accent-secondary)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                          : 'px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#120E0B] border border-[#2A1E17] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                      "
                    >
                      {{ r }}% Replay
                    </button>
                  }
                </div>
              </div>
            </div>
          </div>

          <!-- Live Recursive Self-Play KPI Strip -->
          @if (activeReport(); as rep) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#2D2018] border border-[#2D2018] rounded-xl overflow-hidden font-mono tabular-nums">
              <div class="p-3.5 bg-[#110D0A]">
                <p class="text-[11px] font-sans text-[#8E919B]">Autonomous Pass@1</p>
                <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                  {{ rep.finalPassAt1Pct }}%
                </p>
                <p class="text-[11px] text-[#9EA0AA]">+{{ rep.passGainPct }}% vs Gen 0</p>
              </div>
              <div class="p-3.5 bg-[#110D0A]">
                <p class="text-[11px] font-sans text-[#8E919B]">Verifier Yield</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.finalVerifierYieldPct }}%
                </p>
                <p class="text-[11px] text-[#8E919B]">{{ rep.totalVerifiedTraces }} verified traces</p>
              </div>
              <div class="p-3.5 bg-[#110D0A]">
                <p class="text-[11px] font-sans text-[#8E919B]">Core Retention</p>
                <p
                  [class]="
                    rep.posture === 'Drift Watch'
                      ? 'text-lg font-semibold text-[var(--accent-secondary)] mt-0.5'
                      : 'text-lg font-semibold text-[#ECECEF] mt-0.5'
                  "
                >
                  {{ rep.coreRetentionPct }}%
                </p>
                <p class="text-[11px] text-[#8E919B]">{{ rep.posture }}</p>
              </div>
              <div class="p-3.5 bg-[#110D0A]">
                <p class="text-[11px] font-sans text-[#8E919B]">Skills Acquired</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.masteredSkillCount }} / {{ rep.totalSkillCount }} skills
                </p>
                <p class="text-[11px] text-[#8E919B]">{{ rep.domain.adapterSizeMb }} MB LoRA</p>
              </div>
            </div>

            <!-- Recursive Self-Play Curve & Generation Telemetry Table -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div class="lg:col-span-5 p-4 rounded-xl bg-[#0F0C0A] border border-[#2B1F17] flex flex-col justify-between gap-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[#ECECEF]">Recursive Self-Play Curve</span>
                  <span class="text-[11px] font-mono text-[#8E919B] tabular-nums">
                    Gen 0 → Gen {{ rep.generations }}
                  </span>
                </div>

                <svg
                  viewBox="0 0 360 116"
                  class="w-full h-28 overflow-visible"
                  role="img"
                  [attr.aria-label]="'Self-play Pass@1 curve for ' + rep.domain.name + ' across ' + rep.generations + ' generations'"
                >
                  <line x1="24" y1="16" x2="336" y2="16" stroke="#241B14" stroke-dasharray="3 3" />
                  <line x1="24" y1="55" x2="336" y2="55" stroke="#241B14" stroke-dasharray="3 3" />
                  <line x1="24" y1="94" x2="336" y2="94" stroke="#241B14" />

                  <polyline
                    fill="none"
                    stroke="#D68E5C"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    [attr.points]="trajectorySvg().polylinePoints"
                  />

                  @for (pt of trajectorySvg().nodes; track pt.label; let isLast = $last) {
                    <circle
                      [attr.cx]="pt.x"
                      [attr.cy]="pt.y"
                      [attr.r]="isLast ? 4.5 : 3"
                      [attr.fill]="isLast ? '#E5C158' : '#D68E5C'"
                      stroke="#0B0908"
                      stroke-width="1.5"
                    />
                  }
                </svg>

                <div class="flex items-center justify-between text-[11px] font-mono text-[#8E919B] tabular-nums">
                  <span>Gen 0: {{ rep.baselinePassAt1Pct }}%</span>
                  <span class="text-[var(--accent-bright)]">
                    Gen {{ rep.generations }}: {{ rep.finalPassAt1Pct }}%
                  </span>
                </div>
              </div>

              <div class="lg:col-span-7 border border-[#2B1F17] rounded-xl overflow-hidden bg-[#0F0C0A]">
                <div class="px-4 py-2.5 bg-[#16110D] border-b border-[#2B1F17] flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[#ECECEF]">
                    Autonomous Skill Acquisition ({{ rep.domain.name }})
                  </span>
                  <span class="text-[11px] font-mono text-[#8E919B]">
                    {{ rep.curriculum.name }}
                  </span>
                </div>
                <div class="overflow-x-auto">
                  <table class="w-full text-left border-collapse">
                    <thead>
                      <tr class="border-b border-[#2B1F17] text-[11px] font-mono text-[#8E919B] bg-[#130F0C]">
                        <th class="py-2 px-4">Target Skill</th>
                        <th class="py-2 px-3 text-right">Gen 0</th>
                        <th class="py-2 px-3 text-right">Gen {{ rep.generations }}</th>
                        <th class="py-2 px-3 text-right">Gain</th>
                        <th class="py-2 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#201711] text-xs font-mono tabular-nums">
                      @for (skill of rep.skills; track skill.id) {
                        <tr class="text-[#C0C2C9]">
                          <td class="py-2.5 px-4 font-sans font-medium text-[#ECECEF] whitespace-nowrap">
                            {{ skill.name }}
                          </td>
                          <td class="py-2.5 px-3 text-right text-[#8E919B]">{{ skill.baselinePct }}%</td>
                          <td class="py-2.5 px-3 text-right text-[#ECECEF] font-semibold">
                            {{ skill.currentPct }}%
                          </td>
                          <td class="py-2.5 px-3 text-right text-[var(--accent-bright)]">
                            +{{ skill.deltaPct }}%
                          </td>
                          <td class="py-2.5 px-4 text-right whitespace-nowrap">
                            <span
                              [class]="
                                skill.status === 'Mastered'
                                  ? 'text-[var(--accent-bright)] font-semibold'
                                  : skill.status === 'Acquired'
                                    ? 'text-[#ECECEF]'
                                    : 'text-[#8E919B]'
                              "
                            >
                              {{ skill.status }}
                            </span>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <!-- Downstream Domain Adaptation Manifest -->
            <div class="p-4 rounded-xl bg-[#0F0C0A] border border-[#2B1F17] space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[#ECECEF]">
                  Downstream Domain Adaptation Manifest (QLoRA + Self-Play)
                </span>
                <button
                  type="button"
                  (click)="copyAdaptationConfig()"
                  class="px-3 py-1 text-[11px] font-mono text-[#ECECEF] bg-[#1A140F] border border-[#3E2A1E] hover:border-[var(--accent)] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  {{ copiedConfig() ? 'Config Copied' : 'Copy Adaptation Config' }}
                </button>
              </div>
              <pre class="p-3 rounded-lg bg-[#080605] border border-[#221812] text-[11px] font-mono text-[#D2D4DC] overflow-x-auto leading-relaxed m-0">{{ rep.adaptationConfigJson }}</pre>
            </div>
          }

          <!-- Footer Controls -->
          <div class="pt-3 border-t border-[#231912] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              (click)="resetEvolution()"
              class="px-3.5 py-2 text-xs font-medium text-[#9EA0AA] bg-[#15100C] border border-[#36261B] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset Evolution
            </button>
            <button
              type="button"
              (click)="sendToChat()"
              class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Send Growth Plan to Chat
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class GrowthEvolutionPanelComponent {
  @Output() sendGrowthPrompt = new EventEmitter<string>();

  readonly domains = GROWTH_DOMAINS;
  readonly curricula = GROWTH_CURRICULA;
  readonly generationOptions = GROWTH_GENERATION_OPTIONS;
  readonly replayOptions = GROWTH_REPLAY_OPTIONS;

  readonly expanded = signal<boolean>(false);
  readonly selectedDomainId = signal<GrowthDomainId>("thai-tooling");
  readonly selectedCurriculumId = signal<GrowthCurriculumId>("verifier-self-play");
  readonly selectedGenerations = signal<GrowthGenerationCount>(4);
  readonly selectedReplayRatio = signal<GrowthReplayRatio>(25);
  readonly copiedConfig = signal<boolean>(false);

  readonly activeReport = computed(() =>
    computeGrowthEvolutionReport(
      this.selectedDomainId(),
      this.selectedCurriculumId(),
      this.selectedGenerations(),
      this.selectedReplayRatio()
    )
  );

  readonly trajectorySvg = computed(() =>
    buildTrajectorySvgPoints(this.activeReport().trajectory, 360, 110, 24, 16)
  );

  resetEvolution(): void {
    this.selectedDomainId.set("thai-tooling");
    this.selectedCurriculumId.set("verifier-self-play");
    this.selectedGenerations.set(4);
    this.selectedReplayRatio.set(25);
  }

  async copyAdaptationConfig(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.activeReport().adaptationConfigJson);
    } catch {
      // Clipboard API may be unavailable in headless contexts
    }
    this.copiedConfig.set(true);
    setTimeout(() => this.copiedConfig.set(false), 1800);
  }

  sendToChat(): void {
    this.sendGrowthPrompt.emit(this.activeReport().chatPrompt);
  }
}
