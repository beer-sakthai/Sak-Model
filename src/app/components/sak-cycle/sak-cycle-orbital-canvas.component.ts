import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import {
  ORBIT_CENTER_X,
  ORBIT_CENTER_Y,
  type SakCycleFlowArc,
  type SakCycleStageDetail,
} from "../../utils/sak-cycle";
import { formatDiamondPoints, type CycleParticle } from "../../utils/cycle-particles";
import type { HouseOfSakAgentId } from "../../../types/studio";

export interface DialTickMark {
  id: number;
  isMajor: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const DIAL_TICKS: DialTickMark[] = Array.from({ length: 36 }, (_, idx) => {
  const angleDeg = idx * 10;
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const isMajor = idx % 6 === 0;
  const innerR = isMajor ? 186 : 191;
  const outerR = 197;
  return {
    id: idx,
    isMajor,
    x1: Number((ORBIT_CENTER_X + innerR * Math.cos(rad)).toFixed(1)),
    y1: Number((ORBIT_CENTER_Y + innerR * Math.sin(rad)).toFixed(1)),
    x2: Number((ORBIT_CENTER_X + outerR * Math.cos(rad)).toFixed(1)),
    y2: Number((ORBIT_CENTER_Y + outerR * Math.sin(rad)).toFixed(1)),
  };
});

@Component({
  selector: "app-sak-cycle-orbital-canvas",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="flex flex-col items-center justify-center flex-1">
      <svg
        viewBox="0 0 440 428"
        class="w-full max-w-[360px] sm:max-w-[430px] h-auto select-none"
        role="img"
        aria-label="Interactive 6-stage Sak Cycle orbital visualizer with animated state transitions"
      >
        <defs>
          <radialGradient id="sakCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#D4AF37" stop-opacity="0.16" />
            <stop offset="68%" stop-color="#B87333" stop-opacity="0.05" />
            <stop offset="100%" stop-color="#08080A" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="sakActiveArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#CE824B" />
            <stop offset="55%" stop-color="#E5C158" />
            <stop offset="100%" stop-color="#F0D37A" />
          </linearGradient>
          <marker
            id="sakArrowGoldVis"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#E5C158" />
          </marker>
          <marker
            id="sakArrowMutedVis"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#4E505B" />
          </marker>
        </defs>

        <!-- Ambient Core Metallic Halo -->
        <circle cx="220" cy="214" r="196" fill="url(#sakCoreGlow)" />

        <!-- Precision Astrolabe Bezel & Degree Ticks -->
        <circle cx="220" cy="214" r="196" fill="none" stroke="#18181D" stroke-width="1" />
        @for (tick of dialTicks; track tick.id) {
          <line
            [attr.x1]="tick.x1"
            [attr.y1]="tick.y1"
            [attr.x2]="tick.x2"
            [attr.y2]="tick.y2"
            [attr.stroke]="tick.isMajor ? '#5A4A22' : '#23232B'"
            [attr.stroke-width]="tick.isMajor ? 1.5 : 1"
          />
        }

        <!-- Guide Orbit Circles -->
        <circle cx="220" cy="214" r="154" fill="none" stroke="#1F1F26" stroke-width="1.2" stroke-dasharray="4 5" />
        <circle cx="220" cy="214" r="94" fill="none" stroke="#222229" stroke-width="1" />

        <!-- Kinetic Spring Velocity Trail Arc -->
        @if (rotorTrail; as trail) {
          @if (trail.opacity > 0 && trail.path) {
            <path
              [attr.d]="trail.path"
              fill="none"
              [attr.stroke]="stageAccentHex(activeStage)"
              [attr.stroke-opacity]="trail.opacity"
              stroke-width="3"
              stroke-linecap="round"
            />
          }
        }

        <!-- Spring-Driven Horological Pointer Rotor Locking Onto Active Stage -->
        <g
          class="sak-dial-rotor"
          [style.transform]="'rotate(' + renderDialAngle + 'deg)'"
        >
          <!-- Subtle Counterweight Tail -->
          <line
            x1="220"
            y1="214"
            x2="220"
            y2="294"
            stroke="#5A4A22"
            stroke-width="1.2"
            stroke-linecap="round"
            stroke-opacity="0.5"
          />
          <!-- Primary Tapered Needle Shaft -->
          <line
            x1="220"
            y1="145"
            x2="220"
            y2="103"
            [attr.stroke]="stageAccentHex(activeStage)"
            stroke-width="2.2"
            stroke-linecap="round"
          />
          <!-- Faceted Compass Tip -->
          <polygon
            points="220,92 214.5,105.5 220,102.5 225.5,105.5"
            [attr.fill]="stageAccentHex(activeStage)"
          />
          <!-- Inner Jewel Detent Ring -->
          <circle
            cx="220"
            cy="145"
            r="3.2"
            fill="#B87333"
            stroke="#F0D37A"
            stroke-width="0.9"
          />
        </g>

        <!-- Base Clockwise Cycle Arcs -->
        @for (arc of flowArcs; track arc.fromId) {
          <path
            [attr.d]="arc.d"
            fill="none"
            [attr.stroke]="arc.fromId === activeStage.id ? '#8F7321' : '#2D2D36'"
            [attr.stroke-width]="arc.fromId === activeStage.id ? 1.8 : 1.2"
            [attr.marker-end]="arc.fromId === activeStage.id ? 'url(#sakArrowGoldVis)' : 'url(#sakArrowMutedVis)'"
            class="transition-colors duration-300"
          />
        }

        <!-- Animated Active Transition Chord (Draws from Previous -> Active Stage) -->
        @for (tickId of [transitionTick]; track tickId) {
          @if (activeTransitionArc; as transArc) {
            <path
              [attr.d]="transArc.d"
              fill="none"
              stroke="url(#sakActiveArcGrad)"
              stroke-width="2.6"
              stroke-linecap="round"
              marker-end="url(#sakArrowGoldVis)"
              class="sak-arc-active"
            />
          }
        }

        <!-- Traveling Metallic Signal Pulse Along Active Transition Curve -->
        @if (signalPulse; as pulse) {
          <g [attr.opacity]="pulse.opacity">
            <circle
              [attr.cx]="pulse.x"
              [attr.cy]="pulse.y"
              r="9"
              fill="#D4AF37"
              fill-opacity="0.22"
            />
            <circle
              [attr.cx]="pulse.x"
              [attr.cy]="pulse.y"
              r="4.2"
              fill="#F0D37A"
              stroke="#08080A"
              stroke-width="1"
            />
          </g>
        }

        <!-- Smooth Metallic Transition Particle Bursts (Departure, Pulse Wake & Arrival Corona) -->
        @if (activeParticles.length > 0) {
          <g
            class="sak-particle-layer pointer-events-none"
            data-testid="sak-particle-layer"
            aria-hidden="true"
          >
            @for (p of activeParticles; track p.id) {
              @if (p.kind === 'spark') {
                <line
                  [attr.x1]="p.tailX"
                  [attr.y1]="p.tailY"
                  [attr.x2]="p.x"
                  [attr.y2]="p.y"
                  [attr.stroke]="p.color"
                  [attr.stroke-width]="p.radius"
                  [attr.stroke-opacity]="p.opacity"
                  stroke-linecap="round"
                />
              } @else if (p.kind === 'diamond') {
                <polygon
                  [attr.points]="diamondPoints(p)"
                  [attr.fill]="p.color"
                  [attr.fill-opacity]="p.opacity"
                  [attr.transform]="'rotate(' + p.rotationDeg + ' ' + p.x + ' ' + p.y + ')'"
                />
              } @else {
                <circle
                  [attr.cx]="p.x"
                  [attr.cy]="p.y"
                  [attr.r]="p.radius * 2.15 * p.scale"
                  [attr.fill]="p.color"
                  [attr.fill-opacity]="p.opacity * 0.24"
                />
                <circle
                  [attr.cx]="p.x"
                  [attr.cy]="p.y"
                  [attr.r]="p.radius * p.scale"
                  [attr.fill]="p.color"
                  [attr.fill-opacity]="p.opacity"
                />
              }
            }
          </g>
        }

        <!-- Center Obsidian Medallion with Animated Cycle Progress Ring -->
        <circle cx="220" cy="214" r="68" fill="#0B0B0E" stroke="#22222A" stroke-width="2.5" />
        <circle
          cx="220"
          cy="214"
          r="68"
          fill="none"
          [attr.stroke]="stageAccentHex(activeStage)"
          stroke-width="2.5"
          stroke-linecap="round"
          [attr.stroke-dasharray]="progressCircumference"
          [attr.stroke-dashoffset]="progressDashOffset"
          transform="rotate(-90 220 214)"
          class="sak-progress-ring"
        />
        <circle
          cx="220"
          cy="214"
          r="58"
          fill="none"
          stroke="#B87333"
          stroke-opacity="0.4"
          stroke-width="1"
          stroke-dasharray="3 3"
        />

        @for (tickId of [transitionTick]; track tickId) {
          <g class="sak-panel-enter">
            <text
              x="220"
              y="194"
              text-anchor="middle"
              fill="#D68E5C"
              font-family="JetBrains Mono, monospace"
              font-size="9.5"
              letter-spacing="1.4"
            >
              STAGE {{ activeStage.step }} / 06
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
              {{ activeStage.label }}
            </text>
            <text
              x="220"
              y="240"
              text-anchor="middle"
              fill="#C0C2C9"
              font-family="Plus Jakarta Sans, sans-serif"
              font-size="11"
            >
              {{ activeStage.thai }}
            </text>
          </g>
        }

        <!-- 6 Interactive Stage Nodes -->
        @for (stage of stages; track stage.id) {
          <g
            (click)="selectStage.emit(stage)"
            (mouseenter)="hoverStage.emit(stage.id)"
            (mouseleave)="hoverStage.emit(null)"
            (keydown.enter)="selectStage.emit(stage)"
            (keydown.space)="selectStage.emit(stage); $event.preventDefault()"
            tabindex="0"
            role="button"
            data-sound="stage"
            [attr.aria-pressed]="activeStage.id === stage.id"
            [attr.aria-label]="'Stage ' + stage.step + ' ' + stage.label + ' ' + stage.thai"
            [class]="
              activeStage.id === stage.id
                ? 'sak-node-group sak-node-group-active cursor-pointer focus:outline-none'
                : 'sak-node-group cursor-pointer focus:outline-none'
            "
          >
            <!-- Expanding Resonance Ring on Arrival -->
            @if (activeStage.id === stage.id) {
              @for (tickId of [transitionTick]; track tickId) {
                <circle
                  [attr.cx]="stage.cx"
                  [attr.cy]="stage.cy"
                  r="40"
                  fill="none"
                  [attr.stroke]="stageAccentHex(stage)"
                  stroke-width="2"
                  class="sak-halo-burst"
                />
              }
              <circle
                [attr.cx]="stage.cx"
                [attr.cy]="stage.cy"
                r="44"
                fill="none"
                stroke="#D4AF37"
                stroke-opacity="0.34"
                stroke-width="1.6"
              />
            }

            <!-- Node Disc -->
            <circle
              class="sak-node-disc"
              [attr.cx]="stage.cx"
              [attr.cy]="stage.cy"
              r="37"
              [attr.fill]="nodeFill(stage)"
              [attr.stroke]="nodeStroke(stage)"
              [attr.stroke-width]="activeStage.id === stage.id ? 2.2 : 1.4"
            />

            <!-- Stage Index -->
            <text
              [attr.x]="stage.cx"
              [attr.y]="stage.cy - 11"
              text-anchor="middle"
              [attr.fill]="stageAccentHex(stage)"
              font-family="JetBrains Mono, monospace"
              font-size="9.5"
              font-weight="600"
            >
              {{ stage.step }}
            </text>

            <!-- English Title -->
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

            <!-- Thai Subtitle -->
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
    </div>
  `,
})
export class SakCycleOrbitalCanvasComponent {
  readonly dialTicks = DIAL_TICKS;

  @Input({ required: true }) stages: readonly SakCycleStageDetail[] = [];
  @Input({ required: true }) flowArcs: SakCycleFlowArc[] = [];
  @Input({ required: true }) activeStage!: SakCycleStageDetail;
  @Input() hoveredStageId: HouseOfSakAgentId | null = null;
  @Input() renderDialAngle = 0;
  @Input() rotorTrail: { path: string; opacity: number } | null = null;
  @Input() activeTransitionArc: SakCycleFlowArc | null = null;
  @Input() transitionTick = 1;
  @Input() signalPulse: { x: number; y: number; opacity: number } | null = null;
  @Input() activeParticles: CycleParticle[] = [];
  @Input() progressCircumference = 0;
  @Input() progressDashOffset = 0;

  @Output() selectStage = new EventEmitter<SakCycleStageDetail>();
  @Output() hoverStage = new EventEmitter<HouseOfSakAgentId | null>();

  diamondPoints(p: CycleParticle): string {
    return formatDiamondPoints(p.x, p.y, p.radius, p.scale);
  }

  stageAccentHex(stage: SakCycleStageDetail): string {
    if (stage.metal === "gold") return "#E5C158";
    if (stage.metal === "silver") return "#D2D4DC";
    return "#D68E5C";
  }

  nodeFill(stage: SakCycleStageDetail): string {
    if (this.activeStage.id === stage.id) return "#1B170C";
    if (this.hoveredStageId === stage.id) return "#16161C";
    return "#101014";
  }

  nodeStroke(stage: SakCycleStageDetail): string {
    if (this.activeStage.id === stage.id) return "#E5C158";
    if (this.hoveredStageId === stage.id) return "#C0C2C9";
    if (stage.metal === "gold") return "#8F7321";
    if (stage.metal === "silver") return "#6E717C";
    return "#8A5328";
  }
}
