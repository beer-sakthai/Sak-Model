import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import { SlidingTabIndicatorDirective } from "../../utils/sliding-tab-indicator.directive";

export type VisualizerViewMode = "orbital" | "timeline";
export type PlaybackSpeed = 0.5 | 1 | 2;

@Component({
  selector: "app-sak-cycle-toolbar",
  standalone: true,
  imports: [CommonModule, SlidingTabIndicatorDirective],
  template: `
    <!-- Unified Controls Toolbar -->
    <div class="flex flex-wrap items-center gap-2 shrink-0">
      <!-- View Mode Segmented Toggle -->
      <div
        sakTabRail
        [sakTabKey]="viewMode"
        class="sak-tab-rail inline-flex items-center p-0.5 bg-[#09090B] border border-[#26262C] rounded-lg"
        role="group"
        aria-label="Visualizer layout mode"
      >
        <span class="sak-tab-pill" aria-hidden="true"></span>
        <button
          type="button"
          data-sound="tab"
          [attr.data-tab-active]="viewMode === 'orbital'"
          (click)="viewModeChange.emit('orbital')"
          [class]="
            viewMode === 'orbital'
              ? 'px-3 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
              : 'px-3 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
          "
        >
          Orbital
        </button>
        <button
          type="button"
          data-sound="tab"
          [attr.data-tab-active]="viewMode === 'timeline'"
          (click)="viewModeChange.emit('timeline')"
          [class]="
            viewMode === 'timeline'
              ? 'px-3 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
              : 'px-3 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
          "
        >
          Timeline
        </button>
      </div>

      <!-- Speed Selector -->
      <div
        class="inline-flex items-center p-0.5 bg-[#09090B] border border-[#26262C] rounded-lg"
        role="group"
        aria-label="Cycle playback speed"
      >
        @for (spd of speeds; track spd) {
          <button
            type="button"
            (click)="playbackSpeedChange.emit(spd)"
            [class]="
              playbackSpeed === spd
                ? 'px-2 py-1.5 text-[11px] font-mono font-semibold rounded-md bg-[#1E1E24] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap tabular-nums'
                : 'px-2 py-1.5 text-[11px] font-mono text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap tabular-nums'
            "
          >
            {{ spd }}x
          </button>
        }
      </div>

      <!-- Playback & Stepping Buttons -->
      <button
        type="button"
        (click)="toggleAutoCycle.emit()"
        [class]="
          autoCycling
            ? 'px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0'
            : 'px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#141418] border border-[#2C2C34] text-[#ECECEF] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0'
        "
      >
        {{ autoCycling ? 'Pause' : 'Play Cycle' }}
      </button>
      <button
        type="button"
        data-sound="stage"
        (click)="stepStage.emit(-1)"
        class="px-2.5 py-1.5 text-xs font-mono text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        aria-label="Previous Sak Cycle stage"
      >
        Prev
      </button>
      <button
        type="button"
        data-sound="stage"
        (click)="stepStage.emit(1)"
        class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
      >
        Next
      </button>
      <button
        type="button"
        (click)="resetCycle.emit()"
        class="px-2.5 py-1.5 text-xs font-medium text-[#9EA0AA] bg-[#0F0F13] border border-[#26262C] hover:text-[#ECECEF] hover:border-[#3A3A44] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
      >
        Reset
      </button>
    </div>
  `,
})
export class SakCycleToolbarComponent {
  @Input() viewMode: VisualizerViewMode = "orbital";
  @Input() playbackSpeed: PlaybackSpeed = 1;
  @Input() speeds: PlaybackSpeed[] = [0.5, 1, 2];
  @Input() autoCycling = false;

  @Output() viewModeChange = new EventEmitter<VisualizerViewMode>();
  @Output() playbackSpeedChange = new EventEmitter<PlaybackSpeed>();
  @Output() toggleAutoCycle = new EventEmitter<void>();
  @Output() stepStage = new EventEmitter<-1 | 1>();
  @Output() resetCycle = new EventEmitter<void>();
}
