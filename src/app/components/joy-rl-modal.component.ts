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
  DEFAULT_JOY_WEIGHTS,
  JOY_KL_BETA_OPTIONS,
  JOY_PERSONA_PRESETS,
  JOY_RL_POLICIES,
  clampWeight,
  computeAllJoyPolicyProfiles,
  computeJoyRlProfile,
  type JoyModalTab,
  type JoyPersonaPreset,
  type JoyPersonaWeights,
  type JoyRlPolicyId,
} from "../utils/joy-creative-rl";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";

@Component({
  selector: "app-joy-rl-modal",
  standalone: true,
  imports: [CommonModule, SlidingTabIndicatorDirective],
  template: `
    @if (open) {
      <div
        class="sak-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#040405]/84 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="joyRlModalTitle"
        (click)="onBackdropClick($event)"
      >
        <div
          class="sak-modal-surface atelier-panel atelier-card-gold w-full max-w-5xl rounded-2xl overflow-hidden my-auto shadow-[0_28px_72px_-20px_rgba(0,0,0,0.96)]"
          (click)="$event.stopPropagation()"
        >
          <div class="metallic-hairline"></div>

          <!-- Modal Header -->
          <div class="px-5 sm:px-7 py-5 bg-[#12110C] border-b border-[#2D2718] space-y-4">
            <div class="flex items-start justify-between gap-4">
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#A6A08E]">
                  <span class="text-[var(--accent-bright)] font-semibold">Stage 04 · Joy</span>
                  <span aria-hidden="true">·</span>
                  <span>SakTan</span>
                  <span aria-hidden="true">·</span>
                  <span>ความสุข</span>
                  <span aria-hidden="true">·</span>
                  <span class="text-[var(--accent-secondary)]">Creative RL &amp; Persona Weights</span>
                </div>
                <h2
                  id="joyRlModalTitle"
                  class="font-display text-xl sm:text-2xl font-semibold text-[#ECECEF] text-balance"
                >
                  Joy Stage Deep-Dive — Creative Reinforcement Learning &amp; Expressive Persona Weights
                </h2>
              </div>

              <button
                type="button"
                (click)="closeModal()"
                aria-label="Close Joy RL modal"
                class="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#18160F] border border-[#3B321C] text-[#A6A08E] hover:text-[#ECECEF] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>

            <!-- Segmented Tab Bar -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div
                sakTabRail
                [sakTabKey]="activeTab()"
                class="sak-tab-rail inline-flex items-center gap-1 p-1 bg-[#09090B] border border-[#2B2518] rounded-lg"
                role="tablist"
                aria-label="Joy RL lab sections"
              >
                <span class="sak-tab-pill" aria-hidden="true"></span>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'rl-policies'"
                  [attr.data-tab-active]="activeTab() === 'rl-policies' ? 'true' : null"
                  (click)="activeTab.set('rl-policies')"
                  [class]="
                    activeTab() === 'rl-policies'
                      ? 'relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'relative z-10 px-3.5 py-1.5 text-xs font-medium rounded-md text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  Creative RL Policies
                </button>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'persona-weights'"
                  [attr.data-tab-active]="activeTab() === 'persona-weights' ? 'true' : null"
                  (click)="activeTab.set('persona-weights')"
                  [class]="
                    activeTab() === 'persona-weights'
                      ? 'relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'relative z-10 px-3.5 py-1.5 text-xs font-medium rounded-md text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  Expressive Persona Weights
                </button>
              </div>

              <p class="text-xs font-mono text-[#9E9889] tabular-nums">
                Active Policy: {{ activeProfile().policy.name }} · KL β={{ activeProfile().klBeta }} ·
                {{ activeProfile().postureStatus }}
              </p>
            </div>
          </div>

          <!-- Modal Body -->
          <div class="p-5 sm:p-7 bg-[#09090B] max-h-[72vh] overflow-y-auto space-y-6">
            <!-- Shared 4-Metric Expressive RL Strip -->
            @if (activeProfile(); as prof) {
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#2A2417] border border-[#2A2417] rounded-xl overflow-hidden font-mono tabular-nums">
                <div class="p-3.5 bg-[#0E0D0A]">
                  <p class="text-[11px] font-sans text-[#9E9889]">Creative Diversity (Distinct-2)</p>
                  <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                    {{ prof.diversityDistinct2Pct }}%
                  </p>
                  <p class="text-[11px] font-sans text-[#C0C2C9]">{{ prof.postureStatus }}</p>
                </div>
                <div class="p-3.5 bg-[#0E0D0A]">
                  <p class="text-[11px] font-sans text-[#9E9889]">Warmth &amp; Delight</p>
                  <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                    {{ prof.warmthScorePct }}%
                  </p>
                  <p class="text-[11px] text-[#8E897E]">bilingual Thai/EN rubric</p>
                </div>
                <div class="p-3.5 bg-[#0E0D0A]">
                  <p class="text-[11px] font-sans text-[#9E9889]">Tool JSON Retention</p>
                  <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                    {{ prof.schemaRetentionPct }}%
                  </p>
                  <p class="text-[11px] text-[#8E897E]">anchored via grounding</p>
                </div>
                <div class="p-3.5 bg-[#0E0D0A]">
                  <p class="text-[11px] font-sans text-[#9E9889]">KL Drift Estimate</p>
                  <p class="text-lg font-semibold text-[var(--accent-secondary)] mt-0.5">
                    {{ prof.klDriftNats }} nats
                  </p>
                  <p class="text-[11px] text-[#8E897E]">KL β={{ prof.klBeta }}</p>
                </div>
              </div>
            }

            @if (activeTab() === 'rl-policies') {
              <!-- TAB 1: CREATIVE RL POLICIES & KL PENALTY -->
              <div class="space-y-4 sak-view-enter">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 class="font-display text-base font-semibold text-[#ECECEF]">
                      Creative Reinforcement Learning Objective
                    </h3>
                    <p class="text-xs text-[#9E9889] mt-0.5">
                      Choose a policy optimization method and KL penalty to balance expressive freedom against JSON tool stability.
                    </p>
                  </div>

                  <div class="flex items-center gap-2">
                    <span class="text-xs font-mono text-[#9E9889] whitespace-nowrap">KL β Penalty:</span>
                    <div class="inline-flex items-center gap-1 p-1 bg-[#12110C] border border-[#2C2618] rounded-lg">
                      @for (beta of klBetaOptions; track beta) {
                        <button
                          type="button"
                          (click)="selectedKlBeta.set(beta)"
                          [class]="
                            selectedKlBeta() === beta
                              ? 'px-2.5 py-1 text-xs font-mono font-semibold rounded bg-[#231E10] text-[var(--accent-bright)] cursor-pointer tabular-nums whitespace-nowrap'
                              : 'px-2.5 py-1 text-xs font-mono text-[#8E919B] hover:text-[#ECECEF] cursor-pointer tabular-nums whitespace-nowrap'
                          "
                        >
                          {{ beta }}
                        </button>
                      }
                    </div>
                  </div>
                </div>

                <!-- 4 Policy Selection Cards -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  @for (pol of policies; track pol.id) {
                    <button
                      type="button"
                      (click)="selectedPolicyId.set(pol.id)"
                      [class]="
                        selectedPolicyId() === pol.id
                          ? 'p-4 text-left rounded-xl bg-[#19160C] border border-[var(--accent)] cursor-pointer transition-colors space-y-1.5'
                          : 'p-4 text-left rounded-xl bg-[#0F0E0B] border border-[#262217] hover:border-[#4A3E20] cursor-pointer transition-colors space-y-1.5'
                      "
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span
                          [class]="
                            selectedPolicyId() === pol.id
                              ? 'text-sm font-semibold text-[var(--accent-bright)]'
                              : 'text-sm font-semibold text-[#ECECEF]'
                          "
                        >
                          {{ pol.name }}
                        </span>
                        <span class="text-[11px] font-mono text-[#9E9889]">
                          {{ pol.memoryFootprintNote }}
                        </span>
                      </div>
                      <p class="text-[11px] font-mono text-[#C0B9A6]">{{ pol.mechanism }}</p>
                      <p class="text-xs text-[#A6A092] leading-relaxed">{{ pol.description }}</p>
                    </button>
                  }
                </div>

                <!-- Policy Comparison Table -->
                <div class="border border-[#2A2417] rounded-xl overflow-hidden bg-[#0D0C09]">
                  <div class="px-4 py-2.5 bg-[#14120C] border-b border-[#2A2417] flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-[#ECECEF]">
                      Creative RL Policy Comparison (KL β={{ selectedKlBeta() }})
                    </span>
                    <button
                      type="button"
                      (click)="activeTab.set('persona-weights')"
                      class="text-xs font-mono text-[var(--accent-bright)] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Tune Expressive Persona Weights →
                    </button>
                  </div>

                  <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse">
                      <thead>
                        <tr class="border-b border-[#2A2417] text-[11px] font-mono text-[#9E9889] bg-[#100F0A]">
                          <th class="py-2 px-4">Policy</th>
                          <th class="py-2 px-3 text-right">Distinct-2</th>
                          <th class="py-2 px-3 text-right">Warmth</th>
                          <th class="py-2 px-3 text-right">Tool JSON</th>
                          <th class="py-2 px-3 text-right">KL Drift</th>
                          <th class="py-2 px-4 text-right">Posture</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-[#1E1A11] text-xs font-mono tabular-nums">
                        @for (row of allPolicyRows(); track row.policy.id) {
                          <tr
                            (click)="selectedPolicyId.set(row.policy.id)"
                            [attr.aria-selected]="selectedPolicyId() === row.policy.id"
                            [class]="
                              selectedPolicyId() === row.policy.id
                                ? 'bg-[#1A160B] text-[#ECECEF] cursor-pointer transition-colors'
                                : 'hover:bg-[#14120B] text-[#C0BAB0] cursor-pointer transition-colors'
                            "
                          >
                            <td class="py-2.5 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                (click)="selectedPolicyId.set(row.policy.id); $event.stopPropagation()"
                                [class]="
                                  selectedPolicyId() === row.policy.id
                                    ? 'font-semibold text-[var(--accent-bright)] cursor-pointer'
                                    : 'font-medium text-[#ECECEF] hover:text-[var(--accent-bright)] cursor-pointer'
                                "
                              >
                                {{ row.policy.name }}
                              </button>
                            </td>
                            <td class="py-2.5 px-3 text-right text-[var(--accent-bright)]">
                              {{ row.diversityDistinct2Pct }}%
                            </td>
                            <td class="py-2.5 px-3 text-right text-[#ECECEF]">{{ row.warmthScorePct }}%</td>
                            <td class="py-2.5 px-3 text-right">{{ row.schemaRetentionPct }}%</td>
                            <td class="py-2.5 px-3 text-right text-[var(--accent-secondary)]">
                              {{ row.klDriftNats }} nats
                            </td>
                            <td class="py-2.5 px-4 text-right font-sans text-[#C0C2C9] whitespace-nowrap">
                              {{ row.postureStatus }}
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            } @else {
              <!-- TAB 2: EXPRESSIVE PERSONA WEIGHTS & ADAPTER MERGE MANIFEST -->
              <div class="space-y-5 sak-view-enter">
                <!-- Quick Persona Presets -->
                <div class="space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="font-medium text-[#ECECEF]">Expressive Persona Presets (SakTan)</span>
                    <button
                      type="button"
                      (click)="resetDefaults()"
                      class="font-mono text-[#9E9889] hover:text-[var(--accent-bright)] cursor-pointer whitespace-nowrap"
                    >
                      Reset Weights
                    </button>
                  </div>

                  <div class="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    @for (preset of presets; track preset.id) {
                      <button
                        type="button"
                        (click)="applyPreset(preset)"
                        class="p-3 text-left rounded-lg bg-[#100F0B] border border-[#2B2518] hover:border-[var(--accent)] cursor-pointer transition-colors space-y-0.5"
                      >
                        <p class="text-xs font-semibold text-[var(--accent-bright)]">{{ preset.label }}</p>
                        <p class="text-[11px] text-[#9E9889] leading-relaxed">{{ preset.description }}</p>
                      </button>
                    }
                  </div>
                </div>

                <!-- 4 Interactive LoRA Adapter Weight Sliders + Normalized Composition Bar -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div class="lg:col-span-7 p-4 rounded-xl bg-[#0F0E0A] border border-[#2A2417] space-y-4">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-medium text-[#ECECEF]">LoRA Persona Adapter Weights (0.00 – 1.00)</span>
                      <span class="font-mono text-[#9E9889]">TIES-Linear Merge</span>
                    </div>

                    @for (item of sliderDefs; track item.key) {
                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs">
                          <label [attr.for]="'joyWeight_' + item.key" class="text-[#D2D4DC] font-medium">
                            {{ item.label }}
                          </label>
                          <span class="font-mono text-[var(--accent-bright)] tabular-nums">
                            {{ weights()[item.key].toFixed(2) }}
                          </span>
                        </div>
                        <input
                          [id]="'joyWeight_' + item.key"
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          [value]="weights()[item.key]"
                          (input)="onWeightInput(item.key, $event)"
                          [attr.aria-label]="item.label + ' adapter weight'"
                          class="w-full accent-[var(--accent)] cursor-pointer"
                        />
                        <p class="text-[11px] text-[#8E897E]">{{ item.hint }}</p>
                      </div>
                    }

                    <!-- Proportional Normalized Blend Bar -->
                    <div class="pt-3 border-t border-[#231F14] space-y-2">
                      <p class="text-[11px] font-mono text-[#9E9889]">Normalized Persona Blend Share</p>
                      <div
                        class="h-2.5 w-full rounded-full bg-[#1C1912] overflow-hidden flex"
                        role="img"
                        aria-label="Normalized expressive persona adapter weight shares"
                      >
                        @for (share of activeProfile().normalizedShares; track share.key; let idx = $index) {
                          <div
                            [style.width.%]="share.sharePct"
                            [class]="shareBarColor(idx)"
                            [title]="share.label + ': ' + share.sharePct + '%'"
                          ></div>
                        }
                      </div>
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#C0B9A6] tabular-nums">
                        @for (share of activeProfile().normalizedShares; track share.key) {
                          <span>{{ share.label }}: <strong class="text-[#ECECEF]">{{ share.sharePct }}%</strong></span>
                        }
                      </div>
                    </div>
                  </div>

                  <!-- Live Adapter Merge Manifest JSON -->
                  <div class="lg:col-span-5 p-4 rounded-xl bg-[#0D0C09] border border-[#2A2417] space-y-3">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-mono font-semibold text-[var(--accent-bright)]">
                        Adapter Merge Manifest
                      </span>
                      <button
                        type="button"
                        (click)="copyManifest()"
                        class="px-3 py-1.5 text-xs font-mono text-[#ECECEF] bg-[#16140E] border border-[#3B321C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {{ copiedManifest() ? 'Manifest Copied' : 'Copy JSON' }}
                      </button>
                    </div>
                    <pre class="p-3 rounded-lg bg-[#070708] border border-[#221E14] text-[11px] font-mono text-[#D2D4DC] overflow-x-auto leading-relaxed m-0">{{ activeProfile().adapterManifestJson }}</pre>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Modal Footer Actions -->
          <div class="px-5 sm:px-7 py-4 bg-[#12110C] border-t border-[#2D2718] flex flex-wrap items-center justify-between gap-3">
            <p class="text-xs font-mono text-[#9E9889]">
              Press Esc to close · Expressive metrics recalculate live across policy, KL β, and LoRA weights
            </p>
            <div class="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                (click)="closeModal()"
                class="px-4 py-2 text-xs font-medium text-[#C0C2C9] bg-[#18160F] border border-[#3B321C] hover:border-[#6B5A2E] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Close
              </button>
              <button
                type="button"
                (click)="emitRlPrompt()"
                class="gold-btn px-5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                Send RL Profile to Chat
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class JoyRlModalComponent {
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();
  @Output() sendRlPrompt = new EventEmitter<string>();

  readonly policies = JOY_RL_POLICIES;
  readonly presets = JOY_PERSONA_PRESETS;
  readonly klBetaOptions = JOY_KL_BETA_OPTIONS;

  readonly sliderDefs: Array<{ key: keyof JoyPersonaWeights; label: string; hint: string }> = [
    {
      key: "warmth",
      label: "Warmth & Gratitude",
      hint: "Encouraging celebration of milestones and gentle bilingual encouragement.",
    },
    {
      key: "novelty",
      label: "Creative Novelty",
      hint: "Boosts lexical variety and fresh metaphors; very high values can increase KL drift.",
    },
    {
      key: "rhythm",
      label: "Bilingual Rhythm",
      hint: "Shapes natural Thai particles and smooth Thai/English narrative flow.",
    },
    {
      key: "grounding",
      label: "Schema Grounding",
      hint: "Preserves structured <tool_call> JSON formatting while keeping an expressive voice.",
    },
  ];

  readonly activeTab = signal<JoyModalTab>("rl-policies");
  readonly selectedPolicyId = signal<JoyRlPolicyId>("grpo-creative");
  readonly selectedKlBeta = signal<number>(0.05);
  readonly weights = signal<JoyPersonaWeights>({ ...DEFAULT_JOY_WEIGHTS });
  readonly copiedManifest = signal<boolean>(false);

  readonly activeProfile = computed(() =>
    computeJoyRlProfile(this.selectedPolicyId(), this.selectedKlBeta(), this.weights())
  );

  readonly allPolicyRows = computed(() =>
    computeAllJoyPolicyProfiles(this.selectedKlBeta(), this.weights())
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

  applyPreset(preset: JoyPersonaPreset): void {
    this.weights.set({ ...preset.weights });
  }

  onWeightInput(key: keyof JoyPersonaWeights, event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;
    const nextVal = clampWeight(Number(target.value));
    this.weights.update((prev) => ({ ...prev, [key]: nextVal }));
  }

  shareBarColor(index: number): string {
    if (index === 0) return "h-full bg-[#E5C158] sak-meter-fill";
    if (index === 1) return "h-full bg-[#D68E5C] sak-meter-fill";
    if (index === 2) return "h-full bg-[#C0C2C9] sak-meter-fill";
    return "h-full bg-[#8F7321] sak-meter-fill";
  }

  resetDefaults(): void {
    this.selectedPolicyId.set("grpo-creative");
    this.selectedKlBeta.set(0.05);
    this.weights.set({ ...DEFAULT_JOY_WEIGHTS });
  }

  async copyManifest(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.activeProfile().adapterManifestJson);
    } catch {
      // Clipboard API may be restricted in headless contexts
    }
    this.copiedManifest.set(true);
    setTimeout(() => this.copiedManifest.set(false), 1800);
  }

  emitRlPrompt(): void {
    this.sendRlPrompt.emit(this.activeProfile().chatPrompt);
    this.closeModal();
  }
}
