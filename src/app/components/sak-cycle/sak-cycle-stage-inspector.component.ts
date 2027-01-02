import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import type { SakCycleStageDetail, SakCycleTransitionMeta } from "../../utils/sak-cycle";
import { DreamLatentPanelComponent } from "../dream-latent-panel.component";
import { HopePipelinePanelComponent } from "../hope-pipeline-panel.component";
import { CareAlignmentPanelComponent } from "../care-alignment-panel.component";
import { TrustProvenancePanelComponent } from "../trust-provenance-panel.component";
import { GrowthEvolutionPanelComponent } from "../growth-evolution-panel.component";

@Component({
  selector: "app-sak-cycle-stage-inspector",
  standalone: true,
  imports: [
    CommonModule,
    DreamLatentPanelComponent,
    HopePipelinePanelComponent,
    CareAlignmentPanelComponent,
    TrustProvenancePanelComponent,
    GrowthEvolutionPanelComponent,
  ],
  template: `
    <!-- Animated Stage State Inspector (Right Zone) -->
    <div
      [class]="
        'lg:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-6 bg-[#0E0E12] ' +
        (activeStage.metal === 'gold'
          ? 'atelier-card-gold'
          : activeStage.metal === 'silver'
            ? 'atelier-card-silver'
            : 'atelier-card-copper')
      "
    >
      @for (tickId of [transitionTick]; track tickId) {
        <div class="space-y-5 sak-panel-enter">
          <!-- Unboxed Clean Metadata Header -->
          <div class="space-y-1.5 border-b border-[#222228] pb-4">
            <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
              <span class="text-[var(--accent-secondary)] tabular-nums">
                Stage {{ activeStage.step }} of 06
              </span>
              <span aria-hidden="true">·</span>
              <span class="text-[var(--accent-bright)]">{{ activeStage.companion }}</span>
              <span aria-hidden="true">·</span>
              <span class="text-[#C0C2C9]">{{ activeStage.thai }}</span>
              <span aria-hidden="true">·</span>
              <span>Lane: {{ activeStage.id }}</span>
            </div>
            <h3 class="font-display text-2xl sm:text-3xl font-semibold text-[var(--accent-bright)]">
              {{ activeStage.label }}
            </h3>
            <p class="text-sm text-[#C0C2C9]">
              {{ activeStage.subtitle }}
            </p>
          </div>

          <!-- Live State Transition Readout -->
          <div class="p-4 rounded-xl bg-[#09090C] border border-[#24242C] space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span class="text-[var(--accent-bright)]">
                @if (transitionMeta.direction === 'same') {
                  Current State: {{ activeStage.label }}
                } @else {
                  Transition: {{ transitionMeta.from.label }} → {{ transitionMeta.to.label }}
                }
              </span>
              <span class="text-[#8E919B]">
                Next: {{ nextStage.step }} {{ nextStage.label }}
              </span>
            </div>
            <p class="text-xs text-[#B5B7C0] leading-relaxed">
              {{ transitionMeta.narrative }}
            </p>
            @if (autoCycling) {
              <div class="h-1 rounded-full bg-[#1C1C22] overflow-hidden mt-1">
                <div
                  class="h-full bg-[var(--accent)] sak-auto-progress"
                  [style.animation-duration.ms]="currentIntervalMs"
                ></div>
              </div>
            }
          </div>

          <!-- Guiding Principle & Essence (Clean Editorial Typography) -->
          <div class="space-y-2.5">
            <p class="text-sm sm:text-[15px] text-[#ECECEF] leading-relaxed italic">
              &ldquo;{{ activeStage.principle }}&rdquo;
            </p>
            <p class="text-sm text-[#B5B7C0] leading-relaxed">
              {{ activeStage.essence }}
            </p>
          </div>

          <!-- Structured Tool-Call Schema -->
          <div class="p-4 rounded-xl bg-[#08080A] border border-[#22222A] space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span class="text-[#8E919B]">Expected &lt;tool_call&gt;</span>
              <span class="text-[var(--accent-bright)]">{{ activeStage.expectedTool }}</span>
            </div>
            <pre class="text-[11px] font-mono text-[#C0C2C9] overflow-x-auto m-0 leading-relaxed">{{ activeStage.toolPreview }}</pre>
          </div>

          <!-- Bilingual Prompt Preview -->
          <div class="space-y-1.5">
            <p class="text-xs font-mono text-[var(--accent-secondary)]">
              Bilingual Stage Prompt
            </p>
            <p class="text-xs sm:text-sm text-[#D2D4DC] leading-relaxed">
              {{ activeStage.prompt }}
            </p>
          </div>

          <!-- Dream Stage Deep-Dive Trigger: Vision Metrics & Speculative GGUF Blueprints -->
          @if (activeStage.id === 'dream') {
            <div class="p-4 rounded-xl bg-[#110F0A] border border-[#3E3219] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="space-y-0.5">
                <p class="text-xs font-mono text-[var(--accent-bright)]">
                  Dream Deep-Dive · Vision &amp; Quantization Lab
                </p>
                <p class="text-xs text-[#B5B7C0]">
                  Inspect 3-year edge AI targets and model 0.5B–7B GGUF quantization memory, KV cache, and CLI recipes.
                </p>
              </div>
              <button
                type="button"
                (click)="openDreamModal.emit()"
                class="px-4 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1A160B] border border-[var(--accent)] hover:bg-[#241E0E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Explore Dream Blueprint
              </button>
            </div>

            <!-- Dream Stage Interactive Expansion Panel: Generative Conceptual Seed Discovery & Latent Space Exploration -->
            <app-dream-latent-panel
              (sendLatentPrompt)="customPrompt.emit({ stageIndex: 0, prompt: $event })"
            ></app-dream-latent-panel>
          }

          <!-- Hope Stage Interactive Expansion Panel: Zero-Shot Inference Pipelines & Generation Latency -->
          @if (activeStage.id === 'hope') {
            <app-hope-pipeline-panel
              (sendPipelinePrompt)="customPrompt.emit({ stageIndex: 1, prompt: $event })"
            ></app-hope-pipeline-panel>
          }

          <!-- Care Stage Interactive Expansion Panel: Model Alignment, Safety Fine-Tuning & Bias Mitigation -->
          @if (activeStage.id === 'care') {
            <app-care-alignment-panel
              (sendAlignmentPrompt)="customPrompt.emit({ stageIndex: 2, prompt: $event })"
            ></app-care-alignment-panel>
          }

          <!-- Joy Stage Deep-Dive Trigger: Creative Reinforcement Learning & Expressive Persona Weights -->
          @if (activeStage.id === 'joy') {
            <div class="p-4 rounded-xl bg-[#110F0A] border border-[#3E3219] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="space-y-0.5">
                <p class="text-xs font-mono text-[var(--accent-bright)]">
                  Joy Deep-Dive · Creative RL &amp; Persona Weights
                </p>
                <p class="text-xs text-[#B5B7C0]">
                  Compare GRPO/RLOO/PPO/SPIN policies, tune SakTan LoRA persona weights, and inspect live adapter merge manifests.
                </p>
              </div>
              <button
                type="button"
                (click)="openJoyModal.emit()"
                class="px-4 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1A160B] border border-[var(--accent)] hover:bg-[#241E0E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Explore Joy RL Lab
              </button>
            </div>
          }

          <!-- Trust Stage Interactive Expansion Panel: Verifiable Provenance, Cryptographic Hashing & Tamper-Evident Weights -->
          @if (activeStage.id === 'trust') {
            <app-trust-provenance-panel
              (sendProvenancePrompt)="customPrompt.emit({ stageIndex: 4, prompt: $event })"
            ></app-trust-provenance-panel>
          }

          <!-- Growth Stage Interactive Expansion Panel: Autonomous Skill Acquisition, Recursive Self-Play & Domain Adaptation -->
          @if (activeStage.id === 'growth') {
            <app-growth-evolution-panel
              (sendGrowthPrompt)="customPrompt.emit({ stageIndex: 5, prompt: $event })"
            ></app-growth-evolution-panel>
          }
        </div>
      }

      <!-- Transition History Trail & Primary Action -->
      <div class="pt-4 border-t border-[#222228] space-y-3.5">
        <div class="flex flex-wrap items-center gap-1.5 text-xs font-mono text-[#8E919B]">
          <span class="text-[#9EA0AA]">State trail:</span>
          @for (item of recentTrail; track $index; let isLast = $last) {
            <span [class]="isLast ? 'text-[var(--accent-bright)] font-semibold' : 'text-[#8E919B]'">
              {{ item }}
            </span>
            @if (!isLast) {
              <span aria-hidden="true" class="text-[#565863]">→</span>
            }
          }
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-sound="stage"
              (click)="advanceStage.emit()"
              class="px-3.5 py-2 text-xs font-medium text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent-secondary)] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Advance to {{ nextStage.label }} →
            </button>
            <button
              type="button"
              (click)="journalStage.emit(activeStage)"
              class="px-3.5 py-2 text-xs font-medium text-[var(--accent-secondary)] bg-[#14110D] border border-[#3E2A1A] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Journal {{ activeStage.label }}
            </button>
          </div>
          <button
            type="button"
            (click)="tryStagePrompt.emit(activeStage)"
            class="gold-btn w-full sm:w-auto px-5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Load {{ activeStage.label }} in Chat
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SakCycleStageInspectorComponent {
  @Input({ required: true }) activeStage!: SakCycleStageDetail;
  @Input({ required: true }) nextStage!: SakCycleStageDetail;
  @Input({ required: true }) transitionMeta!: SakCycleTransitionMeta;
  @Input() transitionTick = 1;
  @Input() autoCycling = false;
  @Input() currentIntervalMs = 3200;
  @Input() recentTrail: string[] = [];

  @Output() advanceStage = new EventEmitter<void>();
  @Output() journalStage = new EventEmitter<SakCycleStageDetail>();
  @Output() tryStagePrompt = new EventEmitter<SakCycleStageDetail>();
  @Output() openDreamModal = new EventEmitter<void>();
  @Output() openJoyModal = new EventEmitter<void>();
  @Output() customPrompt = new EventEmitter<{ stageIndex: number; prompt: string }>();
}
