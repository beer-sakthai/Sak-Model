import { Component, EventEmitter, Input, Output } from "@angular/core";
import { SAK_CYCLE_STAGES, type SakCycleStageDetail } from "../utils/sak-cycle";
import { SakCycleVisualizerComponent } from "./sak-cycle-visualizer.component";

export type { SakCycleStageDetail };
export const SAK_CYCLE_FLOW_STAGES: SakCycleStageDetail[] = SAK_CYCLE_STAGES;

/**
 * Backward-compatible alias wrapper delegating to SakCycleVisualizerComponent.
 */
@Component({
  selector: "app-sak-cycle-flow",
  standalone: true,
  imports: [SakCycleVisualizerComponent],
  template: `
    <app-sak-cycle-visualizer
      [selectedStageId]="selectedStageId"
      (stageChanged)="stageChanged.emit($event)"
      (tryStagePrompt)="tryStagePrompt.emit($event)"
    ></app-sak-cycle-visualizer>
  `,
})
export class SakCycleFlowComponent {
  @Input() selectedStageId: string | null | undefined = "dream";
  @Output() stageChanged = new EventEmitter<SakCycleStageDetail>();
  @Output() tryStagePrompt = new EventEmitter<SakCycleStageDetail>();
}
