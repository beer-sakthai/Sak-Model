import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, OnDestroy, Output, computed, inject, signal } from "@angular/core";
import { MetallicAudioService } from "../services/metallic-audio.service";
import type { HouseOfSakAgentId } from "../../types/studio";

export interface SakCycleStageDetail {
  id: HouseOfSakAgentId;
  step: string;
  label: string;
  thai: string;
  subtitle: string;
  principle: string;
  essence: string;
  expectedTool: string;
  toolPreview: string;
  prompt: string;
  nextHint: string;
  metal: "gold" | "silver" | "copper";
  cx: number;
  cy: number;
}

export const SAK_CYCLE_FLOW_STAGES: SakCycleStageDetail[] = [
  {
    id: "dream",
    step: "01",
    label: "Dream",
    thai: "ความฝัน",
    subtitle: "Vision Clarity & Long-Term Horizon",
    principle: "Every resilient system begins with an honest human intention worth building toward.",
    essence: "Clarify multi-year aspirations and break bold goals into concrete milestones.",
    expectedTool: "create_vision_milestone",
    toolPreview: '{"name":"create_vision_milestone","arguments":{"agent_lane":"dream","horizon_years":3}}',
    prompt:
      "I want to build an offline Thai/English edge AI workstation powered by SakThai with zero cloud keys. Outline 3 concrete milestones.",
    nextHint: "Turns bold vision into calm resilience when obstacles appear → Hope",
    metal: "gold",
    cx: 220,
    cy: 58,
  },
  {
    id: "hope",
    step: "02",
    label: "Hope",
    thai: "ความหวัง",
    subtitle: "Resilience & Calm Reframing",
    principle: "Setbacks and benchmark dips are diagnostic signals — never final verdicts.",
    essence: "Reframe difficult moments into grounded, structured next steps without panic.",
    expectedTool: "log_resilience_reflection",
    toolPreview: '{"name":"log_resilience_reflection","arguments":{"agent_lane":"hope","reframe":"diagnostic_signal"}}',
    prompt:
      "ผล benchmark รอบนี้ลดลงเล็กน้อย รู้สึกกังวล ช่วยวิเคราะห์มุมมองใหม่และจัดแผนทบทวนแบบใจเย็น 3 ขั้นตอน",
    nextHint: "Sustains emotional energy so endurance never becomes burnout → Care",
    metal: "silver",
    cx: 368,
    cy: 138,
  },
  {
    id: "care",
    step: "03",
    label: "Care",
    thai: "การดูแล",
    subtitle: "Burnout Recovery & Gentle Grounding",
    principle: "Protect the builder's mind and rhythm before chasing the next sprint.",
    essence: "Schedule decompression pauses, empathetic check-ins, and sustainable pacing.",
    expectedTool: "schedule_checkin",
    toolPreview: '{"name":"schedule_checkin","arguments":{"agent_lane":"care","time":"21:00","gentle_tone":true}}',
    prompt:
      "วันนี้ทำงานเขียนโค้ดติดกัน 10 ชั่วโมง รู้สึกหมดไฟมาก ช่วยแนะนำวิธีพักใจสั้นๆ พร้อมตั้งเตือนพัก 15 นาที",
    nextHint: "Restored energy makes room for gratitude and creative delight → Joy",
    metal: "copper",
    cx: 368,
    cy: 290,
  },
  {
    id: "joy",
    step: "04",
    label: "Joy",
    thai: "ความสุข",
    subtitle: "Gratitude & Celebrated Progress",
    principle: "Honor shipped craft and small victories so momentum feels meaningful.",
    essence: "Capture wins, creative breakthroughs, and sincere appreciation along the journey.",
    expectedTool: "record_gratitude_moment",
    toolPreview: '{"name":"record_gratitude_moment","arguments":{"agent_lane":"joy","tags":["release","milestone"]}}',
    prompt:
      "We just shipped our local SakThai release with passing security checks and real-time terminal telemetry. Capture a gratitude milestone note.",
    nextHint: "Shared joy deepens respectful collaboration and honest boundaries → Trust",
    metal: "gold",
    cx: 220,
    cy: 370,
  },
  {
    id: "trust",
    step: "05",
    label: "Trust",
    thai: "ความเชื่อใจ",
    subtitle: "Trustworthiness, Boundaries & Clarity",
    principle: "Reliability is built through transparent promises, zero hidden keys, and clear scope.",
    essence: "Draft respectful boundaries, safe consent agreements, and dependable commitments.",
    expectedTool: "draft_boundary_agreement",
    toolPreview: '{"name":"draft_boundary_agreement","arguments":{"agent_lane":"trust","tone":"clear_respectful"}}',
    prompt:
      "ทีมขอเพิ่มงานด่วนก่อนวันปล่อยระบบ ช่วยร่างข้อความสื่อสารขอบเขตที่สุภาพ ชัดเจน และสร้างความไว้วางใจทั้งสองฝ่าย",
    nextHint: "Psychological safety unlocks disciplined technical mastery → Growth",
    metal: "silver",
    cx: 72,
    cy: 290,
  },
  {
    id: "growth",
    step: "06",
    label: "Growth",
    thai: "การเติบโต",
    subtitle: "Measured Craft & Iterative Learning",
    principle: "Compound small, testable technical habits into enduring mastery.",
    essence: "Structure focused QLoRA/GGUF study sprints, eval loops, and repeatable engineering skills.",
    expectedTool: "create_study_sprint",
    toolPreview: '{"name":"create_study_sprint","arguments":{"agent_lane":"growth","duration_minutes":45}}',
    prompt:
      "Design a concise 3-step QLoRA fine-tuning study checklist for improving Thai JSON tool-calling accuracy on a 1.5B SakThai checkpoint.",
    nextHint: "Higher mastery expands what you can envision next → Dream",
    metal: "copper",
    cx: 72,
    cy: 138,
  },
];

@Component({
  selector: "app-sak-cycle-flow",
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="atelier-panel rounded-2xl overflow-hidden">
      <div class="metallic-hairline"></div>

      <!-- Header -->
      <div class="px-6 py-5 border-b border-[#222228] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
            House of Sak · Interactive 6-Stage Orbital Flow
          </p>
          <h2 class="font-display text-xl sm:text-2xl font-semibold text-[#ECECEF] mt-0.5">
            The Sak Cycle · <span class="text-[var(--accent-bright)]">Dream → Hope → Care → Joy → Trust → Growth</span>
          </h2>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            (click)="toggleAutoCycle()"
            [class]="
              autoCycling()
                ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                : 'px-3 py-1.5 text-xs font-medium rounded-md bg-[#141418] border border-[#2C2C34] text-[#C0C2C9] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap'
            "
          >
            {{ autoCycling() ? 'Pause Tour' : 'Play Cycle Tour' }}
          </button>
          <button
            type="button"
            data-sound="stage"
            (click)="stepStage(-1)"
            class="px-2.5 py-1.5 text-xs font-mono text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-md cursor-pointer"
            aria-label="Previous Sak Cycle stage"
          >
            ←
          </button>
          <button
            type="button"
            data-sound="stage"
            (click)="stepStage(1)"
            class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-md cursor-pointer whitespace-nowrap"
          >
            Next Stage →
          </button>
        </div>
      </div>

      <!-- Main Split: Interactive Orbital Visual Flow (Left) + Stage Detail Inspector (Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12">
        <!-- Interactive SVG Orbital Flow -->
        <div class="lg:col-span-6 p-4 sm:p-6 bg-[#08080A] border-b lg:border-b-0 lg:border-r border-[#222228] flex flex-col items-center justify-center gap-4">
          <svg
            viewBox="0 0 440 428"
            class="w-full max-w-[330px] sm:max-w-[430px] h-auto select-none"
            role="img"
            aria-label="Interactive 6-stage Sak Cycle flow diagram from Dream through Growth"
          >
            <defs>
              <marker
                id="sakArrowGold"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#D4AF37" />
              </marker>
              <marker
                id="sakArrowMuted"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="4.5"
                markerHeight="4.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#565863" />
              </marker>
            </defs>

            <!-- Outer Guide Rings -->
            <circle cx="220" cy="214" r="156" fill="none" stroke="#1E1E24" stroke-width="1.2" stroke-dasharray="5 5" />
            <circle cx="220" cy="214" r="92" fill="none" stroke="#26262C" stroke-width="1" />

            <!-- Directed Flow Arcs Between Consecutive Stages -->
            @for (arc of flowArcs; track arc.fromId) {
              <path
                [attr.d]="arc.d"
                fill="none"
                [attr.stroke]="activeStage().id === arc.fromId ? '#D4AF37' : '#3A3A44'"
                [attr.stroke-width]="activeStage().id === arc.fromId ? 2.2 : 1.3"
                [attr.marker-end]="activeStage().id === arc.fromId ? 'url(#sakArrowGold)' : 'url(#sakArrowMuted)'"
                class="transition-all duration-300"
              />
            }

            <!-- Center Obsidian Medallion -->
            <circle cx="220" cy="214" r="64" fill="#0E0E12" stroke="#D4AF37" stroke-opacity="0.65" stroke-width="1.5" />
            <circle cx="220" cy="214" r="56" fill="none" stroke="#B87333" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="3 3" />
            <text
              x="220"
              y="196"
              text-anchor="middle"
              fill="#D68E5C"
              font-family="JetBrains Mono, monospace"
              font-size="10"
              letter-spacing="1.6"
            >
              STAGE {{ activeStage().step }} / 06
            </text>
            <text
              x="220"
              y="220"
              text-anchor="middle"
              fill="#E5C158"
              font-family="Playfair Display, Georgia, serif"
              font-size="22"
              font-weight="700"
            >
              {{ activeStage().label }}
            </text>
            <text
              x="220"
              y="240"
              text-anchor="middle"
              fill="#C0C2C9"
              font-family="Plus Jakarta Sans, sans-serif"
              font-size="11"
            >
              {{ activeStage().thai }}
            </text>

            <!-- 6 Clickable Stage Nodes -->
            @for (stage of stages; track stage.id) {
              <g
                (click)="selectStage(stage)"
                (keydown.enter)="selectStage(stage)"
                (keydown.space)="selectStage(stage); $event.preventDefault()"
                tabindex="0"
                role="button"
                data-sound="stage"
                [attr.aria-pressed]="activeStage().id === stage.id"
                [attr.aria-label]="'Stage ' + stage.step + ' ' + stage.label + ' ' + stage.thai"
                class="cursor-pointer focus:outline-none"
              >
                @if (activeStage().id === stage.id) {
                  <circle
                    [attr.cx]="stage.cx"
                    [attr.cy]="stage.cy"
                    r="44"
                    fill="none"
                    stroke="#D4AF37"
                    stroke-opacity="0.35"
                    stroke-width="2"
                  />
                }
                <circle
                  [attr.cx]="stage.cx"
                  [attr.cy]="stage.cy"
                  r="37"
                  [attr.fill]="activeStage().id === stage.id ? '#1A160B' : '#101014'"
                  [attr.stroke]="nodeStroke(stage)"
                  [attr.stroke-width]="activeStage().id === stage.id ? 2.2 : 1.4"
                />
                <text
                  [attr.x]="stage.cx"
                  [attr.y]="stage.cy - 11"
                  text-anchor="middle"
                  [attr.fill]="stageAccentHex(stage)"
                  font-family="JetBrains Mono, monospace"
                  font-size="10"
                  font-weight="600"
                >
                  {{ stage.step }}
                </text>
                <text
                  [attr.x]="stage.cx"
                  [attr.y]="stage.cy + 5"
                  text-anchor="middle"
                  fill="#ECECEF"
                  font-family="Playfair Display, Georgia, serif"
                  font-size="13.5"
                  font-weight="600"
                >
                  {{ stage.label }}
                </text>
                <text
                  [attr.x]="stage.cx"
                  [attr.y]="stage.cy + 20"
                  text-anchor="middle"
                  fill="#9EA0AA"
                  font-family="Plus Jakarta Sans, sans-serif"
                  font-size="9.5"
                >
                  {{ stage.thai }}
                </text>
              </g>
            }
          </svg>

          <!-- Compact Horizontal Stage Stepper Bar -->
          <div class="w-full grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            @for (stage of stages; track stage.id) {
              <button
                type="button"
                data-sound="stage"
                (click)="selectStage(stage)"
                [class]="
                  activeStage().id === stage.id
                    ? 'px-2 py-1.5 rounded-md bg-[#1A160B] border border-[var(--accent)] text-[11px] font-mono text-[var(--accent-bright)] cursor-pointer text-center'
                    : 'px-2 py-1.5 rounded-md bg-[#101014] border border-[#222228] text-[11px] font-mono text-[#8E919B] hover:text-[#ECECEF] hover:border-[#3A3A44] cursor-pointer text-center'
                "
              >
                {{ stage.step }} {{ stage.label }}
              </button>
            }
          </div>
        </div>

        <!-- Stage Details Inspector Panel -->
        <div
          [class]="
            'lg:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-5 bg-[#0E0E12] ' +
            (activeStage().metal === 'gold'
              ? 'atelier-card-gold'
              : activeStage().metal === 'silver'
                ? 'atelier-card-silver'
                : 'atelier-card-copper')
          "
        >
          <div class="space-y-5">
            <!-- Stage Identity -->
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#222228] pb-4">
              <div>
                <p class="text-xs font-mono text-[var(--accent-secondary)]">
                  STAGE {{ activeStage().step }} OF 06 · {{ activeStage().thai }}
                </p>
                <h3 class="font-display text-2xl sm:text-3xl font-semibold text-[var(--accent-bright)] mt-1">
                  {{ activeStage().label }}
                </h3>
                <p class="text-xs font-medium text-[#C0C2C9] mt-1">
                  {{ activeStage().subtitle }}
                </p>
              </div>
              <span class="font-mono text-[11px] text-[#9EA0AA] px-2.5 py-1 rounded bg-[#141418] border border-[#26262C]">
                lane: {{ activeStage().id }}
              </span>
            </div>

            <!-- Guiding Principle & Focus -->
            <div class="space-y-2.5">
              <p class="text-sm text-[#ECECEF] leading-relaxed italic border-l-2 border-[var(--accent)] pl-3.5">
                &ldquo;{{ activeStage().principle }}&rdquo;
              </p>
              <p class="text-sm text-[#B5B7C0] leading-relaxed">
                {{ activeStage().essence }}
              </p>
            </div>

            <!-- Agent Tool-Call Spec -->
            <div class="p-4 rounded-xl bg-[#08080A] border border-[#24242B] space-y-2">
              <div class="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span class="text-[#8E919B] uppercase tracking-wider">Expected &lt;tool_call&gt;</span>
                <span class="text-[var(--accent-bright)]">{{ activeStage().expectedTool }}</span>
              </div>
              <pre class="text-[11px] font-mono text-[#C0C2C9] overflow-x-auto m-0 leading-relaxed">{{ activeStage().toolPreview }}</pre>
            </div>

            <!-- Bilingual Starter Prompt Preview -->
            <div class="p-4 rounded-xl bg-[#111115] border border-[#222228] space-y-1.5">
              <p class="text-[11px] font-mono uppercase tracking-wider text-[var(--accent-secondary)]">
                Bilingual Stage Prompt
              </p>
              <p class="text-xs sm:text-sm text-[#D2D4DC] leading-relaxed">
                {{ activeStage().prompt }}
              </p>
            </div>
          </div>

          <!-- Footer Flow Transition & Primary CTA -->
          <div class="pt-4 border-t border-[#222228] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p class="text-xs text-[#9EA0AA]">
              <span class="text-[var(--accent-secondary)] font-mono">Flow:</span> {{ activeStage().nextHint }}
            </p>
            <button
              type="button"
              (click)="tryStagePrompt.emit(activeStage())"
              class="gold-btn w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Load {{ activeStage().label }} in Chat
            </button>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class SakCycleFlowComponent implements OnDestroy {
  private readonly audio = inject(MetallicAudioService);

  @Input() set selectedStageId(val: string | null | undefined) {
    if (!val) return;
    const match = SAK_CYCLE_FLOW_STAGES.find((s) => s.id === val);
    if (match) {
      this.activeStageId.set(match.id);
    }
  }

  @Output() stageChanged = new EventEmitter<SakCycleStageDetail>();
  @Output() tryStagePrompt = new EventEmitter<SakCycleStageDetail>();

  readonly stages = SAK_CYCLE_FLOW_STAGES;
  readonly activeStageId = signal<HouseOfSakAgentId>("dream");
  readonly autoCycling = signal<boolean>(false);

  private cycleTimer: ReturnType<typeof setInterval> | null = null;

  readonly activeStage = computed(
    () => this.stages.find((s) => s.id === this.activeStageId()) ?? this.stages[0]
  );

  // Compute subtle curved arcs connecting each node clockwise to the next node
  readonly flowArcs = SAK_CYCLE_FLOW_STAGES.map((from, idx) => {
    const to = SAK_CYCLE_FLOW_STAGES[(idx + 1) % SAK_CYCLE_FLOW_STAGES.length];
    const dx = to.cx - from.cx;
    const dy = to.cy - from.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const pad = 42;
    const x1 = from.cx + (dx / dist) * pad;
    const y1 = from.cy + (dy / dist) * pad;
    const x2 = to.cx - (dx / dist) * pad;
    const y2 = to.cy - (dy / dist) * pad;
    // Bend slightly outward from center (220, 214)
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const ox = mx - 220;
    const oy = my - 214;
    const od = Math.hypot(ox, oy) || 1;
    const cx = mx + (ox / od) * 18;
    const cy = my + (oy / od) * 18;
    return {
      fromId: from.id,
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    };
  });

  ngOnDestroy(): void {
    this.stopAutoCycle();
  }

  selectStage(stage: SakCycleStageDetail, playSound = true) {
    this.activeStageId.set(stage.id);
    if (playSound) {
      const idx = this.stages.findIndex((s) => s.id === stage.id);
      this.audio.playStageChime(idx >= 0 ? idx : 0);
    }
    this.stageChanged.emit(stage);
  }

  stepStage(delta: -1 | 1, playSound = true) {
    const idx = this.stages.findIndex((s) => s.id === this.activeStageId());
    const nextIdx = (idx + delta + this.stages.length) % this.stages.length;
    this.selectStage(this.stages[nextIdx], playSound);
  }

  toggleAutoCycle() {
    if (this.autoCycling()) {
      this.stopAutoCycle();
    } else {
      this.autoCycling.set(true);
      this.cycleTimer = setInterval(() => {
        this.stepStage(1, false);
      }, 3600);
    }
  }

  private stopAutoCycle() {
    if (this.cycleTimer !== null) {
      clearInterval(this.cycleTimer);
      this.cycleTimer = null;
    }
    this.autoCycling.set(false);
  }

  stageAccentHex(stage: SakCycleStageDetail): string {
    if (stage.metal === "gold") return "#E5C158";
    if (stage.metal === "silver") return "#D2D4DC";
    return "#D68E5C";
  }

  nodeStroke(stage: SakCycleStageDetail): string {
    if (this.activeStage().id === stage.id) return "#E5C158";
    if (stage.metal === "gold") return "#8F7321";
    if (stage.metal === "silver") return "#6E717C";
    return "#8A5328";
  }
}
