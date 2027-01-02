import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import type { SakCycleStageDetail } from "../../utils/sak-cycle";
import type { HouseOfSakAgentId } from "../../../types/studio";

@Component({
  selector: "app-sak-cycle-timeline-list",
  standalone: true,
  imports: [CommonModule],
  template: `
    <!-- Timeline State-Machine View -->
    <div class="flex-1 flex flex-col justify-center space-y-5 py-2">
      <div class="space-y-3">
        @for (stage of stages; track stage.id; let idx = $index) {
          <button
            type="button"
            data-sound="stage"
            (click)="selectStage.emit(stage)"
            [class]="
              activeStageId === stage.id
                ? 'w-full text-left p-3.5 rounded-xl bg-[#16130C] border border-[var(--accent)] transition-all duration-200 cursor-pointer'
                : 'w-full text-left p-3.5 rounded-xl bg-[#0F0F13] border border-[#22222A] hover:border-[#3A3A44] transition-all duration-200 cursor-pointer'
            "
          >
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <span
                  class="w-7 h-7 rounded-lg flex items-center justify-center font-mono text-xs font-semibold shrink-0 tabular-nums"
                  [style.background-color]="activeStageId === stage.id ? '#D4AF37' : '#18181E'"
                  [style.color]="activeStageId === stage.id ? '#070708' : stageAccentHex(stage)"
                >
                  {{ stage.step }}
                </span>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-display text-base font-semibold text-[#ECECEF]">
                      {{ stage.label }}
                    </span>
                    <span class="text-xs font-mono text-[var(--accent-bright)]">{{ stage.companion }}</span>
                    <span class="text-xs text-[#9EA0AA]">{{ stage.thai }}</span>
                  </div>
                  <p class="text-xs text-[#8E919B] truncate">{{ stage.subtitle }}</p>
                </div>
              </div>

              <span
                class="text-[11px] font-mono shrink-0"
                [style.color]="
                  activeStageId === stage.id
                    ? '#E5C158'
                    : isVisited(stage.id)
                      ? '#C0C2C9'
                      : '#6E717C'
                "
              >
                {{
                  activeStageId === stage.id
                    ? 'Active'
                    : isVisited(stage.id)
                      ? 'Visited'
                      : 'Queued'
                }}
              </span>
            </div>

            <!-- Animated Progress Line on Active Row -->
            @if (activeStageId === stage.id) {
              <div class="mt-2.5 h-1 rounded-full bg-[#242014] overflow-hidden">
                @if (autoCycling) {
                  @for (tickId of [transitionTick]; track tickId) {
                    <div
                      class="h-full bg-[var(--accent)] sak-auto-progress"
                      [style.animation-duration.ms]="currentIntervalMs"
                    ></div>
                  }
                } @else {
                  <div class="h-full w-full bg-[var(--accent)]"></div>
                }
              </div>
            }
          </button>
        }
      </div>

      <p class="text-xs font-mono text-[#8E919B] text-center">
        Closed loop: 06 Growth feeds expanded vision back into 01 Dream
      </p>
    </div>
  `,
})
export class SakCycleTimelineListComponent {
  @Input({ required: true }) stages: readonly SakCycleStageDetail[] = [];
  @Input({ required: true }) activeStageId!: HouseOfSakAgentId;
  @Input() visitedIds: HouseOfSakAgentId[] = [];
  @Input() autoCycling = false;
  @Input() transitionTick = 1;
  @Input() currentIntervalMs = 3200;

  @Output() selectStage = new EventEmitter<SakCycleStageDetail>();

  isVisited(id: HouseOfSakAgentId): boolean {
    return this.visitedIds.includes(id);
  }

  stageAccentHex(stage: SakCycleStageDetail): string {
    if (stage.metal === "gold") return "#E5C158";
    if (stage.metal === "silver") return "#D2D4DC";
    return "#D68E5C";
  }
}
