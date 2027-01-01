import { CommonModule } from "@angular/common";
import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  computed,
  inject,
  signal,
} from "@angular/core";
import { MetallicAudioService } from "../services/metallic-audio.service";
import {
  ORBIT_CENTER_X,
  ORBIT_CENTER_Y,
  SAK_CYCLE_STAGES,
  computeShortestRotation,
  computeStageArcs,
  computeTransitionArc,
  getNextStageIndex,
  getSakStageById,
  getTransitionMeta,
  sampleQuadraticBezier,
  type SakCycleFlowArc,
  type SakCycleStageDetail,
} from "../utils/sak-cycle";
import type { HouseOfSakAgentId } from "../../types/studio";
import { DreamBlueprintModalComponent } from "./dream-blueprint-modal.component";
import { DreamLatentPanelComponent } from "./dream-latent-panel.component";
import { HopePipelinePanelComponent } from "./hope-pipeline-panel.component";
import { CareAlignmentPanelComponent } from "./care-alignment-panel.component";
import { JoyRlModalComponent } from "./joy-rl-modal.component";
import { TrustProvenancePanelComponent } from "./trust-provenance-panel.component";
import { GrowthEvolutionPanelComponent } from "./growth-evolution-panel.component";
import {
  DEFAULT_SPRING_ROTOR_CONFIG,
  computeRotorTrailArcPath,
  createSpringRotorState,
  retargetSpringRotor,
  stepSpringRotor,
  type SpringRotorState,
} from "../utils/dial-spring";
import {
  formatDiamondPoints,
  mergeCycleParticles,
  spawnArrivalBurst,
  spawnDepartureBurst,
  spawnPulseWakeParticles,
  stepCycleParticles,
  type CycleParticle,
} from "../utils/cycle-particles";

const PARTICLE_BURSTS_STORAGE_KEY = "sakthai_cycle_particle_bursts_v1";

type VisualizerViewMode = "orbital" | "timeline";
type PlaybackSpeed = 0.5 | 1 | 2;

const BASE_INTERVAL_MS = 3200;
const PROGRESS_RING_RADIUS = 68;
const PROGRESS_RING_CIRCUMFERENCE = Number((2 * Math.PI * PROGRESS_RING_RADIUS).toFixed(2));

const DIAL_TICKS = Array.from({ length: 36 }, (_, idx) => {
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
  selector: "app-sak-cycle-visualizer",
  standalone: true,
  imports: [
    CommonModule,
    DreamBlueprintModalComponent,
    DreamLatentPanelComponent,
    HopePipelinePanelComponent,
    CareAlignmentPanelComponent,
    JoyRlModalComponent,
    TrustProvenancePanelComponent,
    GrowthEvolutionPanelComponent,
  ],
  template: `
    <section
      tabindex="0"
      aria-label="Sak Cycle 6-Stage Interactive Compass"
      class="atelier-panel rounded-2xl overflow-hidden focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
      (keydown.arrowright)="stepStage(1); $event.preventDefault()"
      (keydown.arrowleft)="stepStage(-1); $event.preventDefault()"
    >
      <div class="metallic-hairline"></div>

      <!-- Header & Playback Controls -->
      <div class="px-5 sm:px-6 py-5 border-b border-[#222228] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
            <span class="text-[var(--accent-secondary)]">House of Sak</span>
            <span aria-hidden="true">·</span>
            <span>6-Stage State Machine</span>
            <span aria-hidden="true">·</span>
            <span class="tabular-nums text-[#C0C2C9]">
              {{ visitedCount() }} / 6 stages explored
            </span>
          </div>
          <h2 class="font-display text-xl sm:text-2xl font-semibold text-[#ECECEF] text-balance">
            Sak Cycle Interactive Visualizer
          </h2>
        </div>

        <!-- Unified Controls Toolbar -->
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <!-- View Mode Segmented Toggle -->
          <div
            class="inline-flex items-center p-0.5 bg-[#09090B] border border-[#26262C] rounded-lg"
            role="group"
            aria-label="Visualizer layout mode"
          >
            <button
              type="button"
              data-sound="tab"
              (click)="viewMode.set('orbital')"
              [class]="
                viewMode() === 'orbital'
                  ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1C180E] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0'
                  : 'px-3 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0'
              "
            >
              Orbital
            </button>
            <button
              type="button"
              data-sound="tab"
              (click)="viewMode.set('timeline')"
              [class]="
                viewMode() === 'timeline'
                  ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1C180E] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0'
                  : 'px-3 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0'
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
                (click)="setPlaybackSpeed(spd)"
                [class]="
                  playbackSpeed() === spd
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
            (click)="toggleAutoCycle()"
            [class]="
              autoCycling()
                ? 'px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0'
                : 'px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#141418] border border-[#2C2C34] text-[#ECECEF] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0'
            "
          >
            {{ autoCycling() ? 'Pause' : 'Play Cycle' }}
          </button>
          <button
            type="button"
            data-sound="stage"
            (click)="stepStage(-1)"
            class="px-2.5 py-1.5 text-xs font-mono text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Previous Sak Cycle stage"
          >
            Prev
          </button>
          <button
            type="button"
            data-sound="stage"
            (click)="stepStage(1)"
            class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Next
          </button>
          <button
            type="button"
            (click)="resetCycle()"
            class="px-2.5 py-1.5 text-xs font-medium text-[#9EA0AA] bg-[#0F0F13] border border-[#26262C] hover:text-[#ECECEF] hover:border-[#3A3A44] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Reset
          </button>
        </div>
      </div>

      <!-- Main Split Workspace: Interactive Visualizer (Left) + Animated State Inspector (Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <!-- Interactive Visual Canvas Zone -->
        <div class="lg:col-span-6 p-5 sm:p-6 bg-[#08080A] border-b lg:border-b-0 lg:border-r border-[#222228] flex flex-col justify-between gap-5">
          @if (viewMode() === 'orbital') {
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
                @if (rotorTrail(); as trail) {
                  @if (trail.opacity > 0 && trail.path) {
                    <path
                      [attr.d]="trail.path"
                      fill="none"
                      [attr.stroke]="stageAccentHex(activeStage())"
                      [attr.stroke-opacity]="trail.opacity"
                      stroke-width="3"
                      stroke-linecap="round"
                    />
                  }
                }

                <!-- Spring-Driven Horological Pointer Rotor Locking Onto Active Stage -->
                <g
                  class="sak-dial-rotor"
                  [style.transform]="'rotate(' + renderDialAngle() + 'deg)'"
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
                    [attr.stroke]="stageAccentHex(activeStage())"
                    stroke-width="2.2"
                    stroke-linecap="round"
                  />
                  <!-- Faceted Compass Tip -->
                  <polygon
                    points="220,92 214.5,105.5 220,102.5 225.5,105.5"
                    [attr.fill]="stageAccentHex(activeStage())"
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
                    [attr.stroke]="isNextArc(arc) ? '#8F7321' : '#2D2D36'"
                    [attr.stroke-width]="isNextArc(arc) ? 1.8 : 1.2"
                    [attr.marker-end]="isNextArc(arc) ? 'url(#sakArrowGoldVis)' : 'url(#sakArrowMutedVis)'"
                    class="transition-colors duration-300"
                  />
                }

                <!-- Animated Active Transition Chord (Draws from Previous -> Active Stage) -->
                @for (tickId of [transitionTick()]; track tickId) {
                  @if (activeTransitionArc(); as transArc) {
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
                @if (signalPulse(); as pulse) {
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
                @if (activeParticles().length > 0) {
                  <g
                    class="sak-particle-layer pointer-events-none"
                    data-testid="sak-particle-layer"
                    aria-hidden="true"
                  >
                    @for (p of activeParticles(); track p.id) {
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
                  [attr.stroke]="stageAccentHex(activeStage())"
                  stroke-width="2.5"
                  stroke-linecap="round"
                  [attr.stroke-dasharray]="progressCircumference"
                  [attr.stroke-dashoffset]="progressDashOffset()"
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

                @for (tickId of [transitionTick()]; track tickId) {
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
                  </g>
                }

                <!-- 6 Interactive Stage Nodes -->
                @for (stage of stages; track stage.id) {
                  <g
                    (click)="selectStage(stage)"
                    (mouseenter)="hoveredStageId.set(stage.id)"
                    (mouseleave)="hoveredStageId.set(null)"
                    (keydown.enter)="selectStage(stage)"
                    (keydown.space)="selectStage(stage); $event.preventDefault()"
                    tabindex="0"
                    role="button"
                    data-sound="stage"
                    [attr.aria-pressed]="activeStage().id === stage.id"
                    [attr.aria-label]="'Stage ' + stage.step + ' ' + stage.label + ' ' + stage.thai"
                    [class]="
                      activeStage().id === stage.id
                        ? 'sak-node-group sak-node-group-active cursor-pointer focus:outline-none'
                        : 'sak-node-group cursor-pointer focus:outline-none'
                    "
                  >
                    <!-- Expanding Resonance Ring on Arrival -->
                    @if (activeStage().id === stage.id) {
                      @for (tickId of [transitionTick()]; track tickId) {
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
                      [attr.stroke-width]="activeStage().id === stage.id ? 2.2 : 1.4"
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
          } @else {
            <!-- Timeline State-Machine View -->
            <div class="flex-1 flex flex-col justify-center space-y-5 py-2">
              <div class="space-y-3">
                @for (stage of stages; track stage.id; let idx = $index) {
                  <button
                    type="button"
                    data-sound="stage"
                    (click)="selectStage(stage)"
                    [class]="
                      activeStage().id === stage.id
                        ? 'w-full text-left p-3.5 rounded-xl bg-[#16130C] border border-[var(--accent)] transition-all duration-200 cursor-pointer'
                        : 'w-full text-left p-3.5 rounded-xl bg-[#0F0F13] border border-[#22222A] hover:border-[#3A3A44] transition-all duration-200 cursor-pointer'
                    "
                  >
                    <div class="flex items-center justify-between gap-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <span
                          class="w-7 h-7 rounded-lg flex items-center justify-center font-mono text-xs font-semibold shrink-0 tabular-nums"
                          [style.background-color]="activeStage().id === stage.id ? '#D4AF37' : '#18181E'"
                          [style.color]="activeStage().id === stage.id ? '#070708' : stageAccentHex(stage)"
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
                          activeStage().id === stage.id
                            ? '#E5C158'
                            : isStageVisited(stage.id)
                              ? '#C0C2C9'
                              : '#6E717C'
                        "
                      >
                        {{
                          activeStage().id === stage.id
                            ? 'Active'
                            : isStageVisited(stage.id)
                              ? 'Visited'
                              : 'Queued'
                        }}
                      </span>
                    </div>

                    <!-- Animated Progress Line on Active Row -->
                    @if (activeStage().id === stage.id) {
                      <div class="mt-2.5 h-1 rounded-full bg-[#242014] overflow-hidden">
                        @if (autoCycling()) {
                          @for (tickId of [transitionTick()]; track tickId) {
                            <div
                              class="h-full bg-[var(--accent)] sak-auto-progress"
                              [style.animation-duration.ms]="currentIntervalMs()"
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
          }

          <!-- Quick Stage Stepper Strip + Keyboard Hint -->
          <div class="space-y-2.5">
            <div class="w-full grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              @for (stage of stages; track stage.id) {
                <button
                  type="button"
                  data-sound="stage"
                  (click)="selectStage(stage)"
                  [class]="
                    activeStage().id === stage.id
                      ? 'px-2 py-2 rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[11px] font-mono font-semibold text-[var(--accent-bright)] cursor-pointer text-center whitespace-nowrap transition-colors'
                      : 'px-2 py-2 rounded-lg bg-[#101014] border border-[#222228] text-[11px] font-mono text-[#8E919B] hover:text-[#ECECEF] hover:border-[#3A3A44] cursor-pointer text-center whitespace-nowrap transition-colors'
                  "
                >
                  {{ stage.step }} {{ stage.label }}
                </button>
              }
            </div>
            <div class="flex items-center justify-between text-[11px] font-mono text-[#7C7F8A]">
              <span>Click any node or use ← / → keys</span>
              <span class="tabular-nums text-[#9EA0AA]">
                Angle {{ normalizedAngle() }}° · {{ activeStage().transitionVerb }}
              </span>
            </div>

            <!-- Background Loop Music Mute/Unmute & Volume Bar -->
            <div class="pt-3 border-t border-[#1E1E24] flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-sound="silent"
                  data-audio-toggle="true"
                  (click)="toggleCycleAudioMute()"
                  [attr.aria-pressed]="!isBgAudioPaused()"
                  [attr.aria-label]="isBgAudioPaused() ? 'Play background music loop' : 'Mute background music loop'"
                  [class]="
                    isBgAudioPaused()
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#16110D] border border-[#4E311E] text-[var(--accent-secondary)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#141418] border border-[#3B321C] text-[var(--accent-bright)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  @if (isBgAudioPaused()) {
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                      <line x1="22" y1="9" x2="16" y2="15"></line>
                      <line x1="16" y1="9" x2="22" y2="15"></line>
                    </svg>
                    <span>Play Loop</span>
                  } @else {
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                    </svg>
                    <span>Mute</span>
                  }
                </button>

                <button
                  type="button"
                  data-sound="silent"
                  (click)="toggleStageSfx()"
                  [attr.aria-pressed]="audio.stageSfxEnabled()"
                  [attr.aria-label]="audio.stageSfxEnabled() ? 'Disable stage selection sound effects' : 'Enable stage selection sound effects'"
                  [class]="
                    audio.stageSfxEnabled()
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#141418] border border-[#3B321C] text-[var(--accent-bright)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#101014] border border-[#26262C] text-[#8E919B] hover:text-[#ECECEF] hover:border-[#3A3A44] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  <span>{{ audio.stageSfxEnabled() ? 'Stage SFX On' : 'Stage SFX Off' }}</span>
                </button>

                <button
                  type="button"
                  data-sound="tab"
                  (click)="toggleParticleBursts()"
                  [attr.aria-pressed]="particleBurstsEnabled()"
                  [attr.aria-label]="particleBurstsEnabled() ? 'Disable stage transition particle bursts' : 'Enable stage transition particle bursts'"
                  [class]="
                    particleBurstsEnabled()
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#141418] border border-[#3B321C] text-[var(--accent-bright)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#101014] border border-[#26262C] text-[#8E919B] hover:text-[#ECECEF] hover:border-[#3A3A44] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                  "
                >
                  <span>{{ particleBurstsEnabled() ? 'Bursts On' : 'Bursts Off' }}</span>
                </button>

                <label class="inline-flex items-center gap-2 text-[11px] font-mono text-[#9EA0AA]">
                  <span class="whitespace-nowrap">Volume</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="2"
                    [value]="effectiveVolumePercent()"
                    (input)="onAmbientVolumeInput($event)"
                    aria-label="Background music loop volume"
                    class="w-24 accent-[var(--accent)] cursor-pointer"
                  />
                  <span class="w-11 text-right tabular-nums text-[#C0C2C9]">
                    {{ isBgAudioPaused() ? 'Muted' : effectiveVolumePercent() + '%' }}
                  </span>
                </label>
              </div>

              <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#8E919B]">
                <span class="text-[var(--accent-secondary)]">{{ audio.trackTitle }}</span>
                <span aria-hidden="true">·</span>
                <span class="text-[#C0C2C9]">
                  {{ activeSoundProfile().chordName }} ({{ activeSoundProfile().noteLabel }})
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Animated Stage State Inspector (Right Zone) -->
        <div
          [class]="
            'lg:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-6 bg-[#0E0E12] ' +
            (activeStage().metal === 'gold'
              ? 'atelier-card-gold'
              : activeStage().metal === 'silver'
                ? 'atelier-card-silver'
                : 'atelier-card-copper')
          "
        >
          @for (tickId of [transitionTick()]; track tickId) {
            <div class="space-y-5 sak-panel-enter">
              <!-- Unboxed Clean Metadata Header -->
              <div class="space-y-1.5 border-b border-[#222228] pb-4">
                <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
                  <span class="text-[var(--accent-secondary)] tabular-nums">
                    Stage {{ activeStage().step }} of 06
                  </span>
                  <span aria-hidden="true">·</span>
                  <span class="text-[var(--accent-bright)]">{{ activeStage().companion }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="text-[#C0C2C9]">{{ activeStage().thai }}</span>
                  <span aria-hidden="true">·</span>
                  <span>Lane: {{ activeStage().id }}</span>
                </div>
                <h3 class="font-display text-2xl sm:text-3xl font-semibold text-[var(--accent-bright)]">
                  {{ activeStage().label }}
                </h3>
                <p class="text-sm text-[#C0C2C9]">
                  {{ activeStage().subtitle }}
                </p>
              </div>

              <!-- Live State Transition Readout -->
              <div class="p-4 rounded-xl bg-[#09090C] border border-[#24242C] space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span class="text-[var(--accent-bright)]">
                    @if (transitionMeta().direction === 'same') {
                      Current State: {{ activeStage().label }}
                    } @else {
                      Transition: {{ transitionMeta().from.label }} → {{ transitionMeta().to.label }}
                    }
                  </span>
                  <span class="text-[#8E919B]">
                    Next: {{ nextStage().step }} {{ nextStage().label }}
                  </span>
                </div>
                <p class="text-xs text-[#B5B7C0] leading-relaxed">
                  {{ transitionMeta().narrative }}
                </p>
                @if (autoCycling()) {
                  <div class="h-1 rounded-full bg-[#1C1C22] overflow-hidden mt-1">
                    <div
                      class="h-full bg-[var(--accent)] sak-auto-progress"
                      [style.animation-duration.ms]="currentIntervalMs()"
                    ></div>
                  </div>
                }
              </div>

              <!-- Guiding Principle & Essence (Clean Editorial Typography) -->
              <div class="space-y-2.5">
                <p class="text-sm sm:text-[15px] text-[#ECECEF] leading-relaxed italic">
                  &ldquo;{{ activeStage().principle }}&rdquo;
                </p>
                <p class="text-sm text-[#B5B7C0] leading-relaxed">
                  {{ activeStage().essence }}
                </p>
              </div>

              <!-- Structured Tool-Call Schema -->
              <div class="p-4 rounded-xl bg-[#08080A] border border-[#22222A] space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span class="text-[#8E919B]">Expected &lt;tool_call&gt;</span>
                  <span class="text-[var(--accent-bright)]">{{ activeStage().expectedTool }}</span>
                </div>
                <pre class="text-[11px] font-mono text-[#C0C2C9] overflow-x-auto m-0 leading-relaxed">{{ activeStage().toolPreview }}</pre>
              </div>

              <!-- Bilingual Prompt Preview -->
              <div class="space-y-1.5">
                <p class="text-xs font-mono text-[var(--accent-secondary)]">
                  Bilingual Stage Prompt
                </p>
                <p class="text-xs sm:text-sm text-[#D2D4DC] leading-relaxed">
                  {{ activeStage().prompt }}
                </p>
              </div>

              <!-- Dream Stage Deep-Dive Trigger: Vision Metrics & Speculative GGUF Blueprints -->
              @if (activeStage().id === 'dream') {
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
                    (click)="openDreamModal()"
                    class="px-4 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1A160B] border border-[var(--accent)] hover:bg-[#241E0E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Explore Dream Blueprint
                  </button>
                </div>

                <!-- Dream Stage Interactive Expansion Panel: Generative Conceptual Seed Discovery & Latent Space Exploration -->
                <app-dream-latent-panel
                  (sendLatentPrompt)="handleDreamBlueprintPrompt($event)"
                ></app-dream-latent-panel>
              }

              <!-- Hope Stage Interactive Expansion Panel: Zero-Shot Inference Pipelines & Generation Latency -->
              @if (activeStage().id === 'hope') {
                <app-hope-pipeline-panel
                  (sendPipelinePrompt)="handleHopePipelinePrompt($event)"
                ></app-hope-pipeline-panel>
              }

              <!-- Care Stage Interactive Expansion Panel: Model Alignment, Safety Fine-Tuning & Bias Mitigation -->
              @if (activeStage().id === 'care') {
                <app-care-alignment-panel
                  (sendAlignmentPrompt)="handleCareAlignmentPrompt($event)"
                ></app-care-alignment-panel>
              }

              <!-- Joy Stage Deep-Dive Trigger: Creative Reinforcement Learning & Expressive Persona Weights -->
              @if (activeStage().id === 'joy') {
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
                    (click)="openJoyModal()"
                    class="px-4 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1A160B] border border-[var(--accent)] hover:bg-[#241E0E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Explore Joy RL Lab
                  </button>
                </div>
              }

              <!-- Trust Stage Interactive Expansion Panel: Verifiable Provenance, Cryptographic Hashing & Tamper-Evident Weights -->
              @if (activeStage().id === 'trust') {
                <app-trust-provenance-panel
                  (sendProvenancePrompt)="handleTrustProvenancePrompt($event)"
                ></app-trust-provenance-panel>
              }

              <!-- Growth Stage Interactive Expansion Panel: Autonomous Skill Acquisition, Recursive Self-Play & Domain Adaptation -->
              @if (activeStage().id === 'growth') {
                <app-growth-evolution-panel
                  (sendGrowthPrompt)="handleGrowthEvolutionPrompt($event)"
                ></app-growth-evolution-panel>
              }
            </div>
          }

          <!-- Transition History Trail & Primary Action -->
          <div class="pt-4 border-t border-[#222228] space-y-3.5">
            <div class="flex flex-wrap items-center gap-1.5 text-xs font-mono text-[#8E919B]">
              <span class="text-[#9EA0AA]">State trail:</span>
              @for (item of recentTrail(); track $index; let isLast = $last) {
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
                  (click)="stepStage(1)"
                  class="px-3.5 py-2 text-xs font-medium text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent-secondary)] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Advance to {{ nextStage().label }} →
                </button>
                <button
                  type="button"
                  (click)="journalStage.emit(activeStage())"
                  class="px-3.5 py-2 text-xs font-medium text-[var(--accent-secondary)] bg-[#14110D] border border-[#3E2A1A] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Journal {{ activeStage().label }}
                </button>
              </div>
              <button
                type="button"
                (click)="tryStagePrompt.emit(activeStage())"
                class="gold-btn w-full sm:w-auto px-5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                Load {{ activeStage().label }} in Chat
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <app-dream-blueprint-modal
      [open]="dreamModalOpen()"
      (closed)="dreamModalOpen.set(false)"
      (sendBlueprintPrompt)="handleDreamBlueprintPrompt($event)"
    ></app-dream-blueprint-modal>

    <app-joy-rl-modal
      [open]="joyModalOpen()"
      (closed)="joyModalOpen.set(false)"
      (sendRlPrompt)="handleJoyRlPrompt($event)"
    ></app-joy-rl-modal>
  `,
})
export class SakCycleVisualizerComponent implements OnDestroy {
  readonly audio = inject(MetallicAudioService);

  @Input() set selectedStageId(val: string | null | undefined) {
    if (!val) return;
    const match = SAK_CYCLE_STAGES.find((s) => s.id === val);
    if (match && match.id !== this.activeStageId()) {
      this.transitionTo(match, false);
    }
  }

  @Output() stageChanged = new EventEmitter<SakCycleStageDetail>();
  @Output() tryStagePrompt = new EventEmitter<SakCycleStageDetail>();
  @Output() tryCustomPrompt = new EventEmitter<{ stage: SakCycleStageDetail; prompt: string }>();
  @Output() journalStage = new EventEmitter<SakCycleStageDetail>();

  readonly stages = SAK_CYCLE_STAGES;
  readonly flowArcs = computeStageArcs(SAK_CYCLE_STAGES);
  readonly dialTicks = DIAL_TICKS;
  readonly speeds: PlaybackSpeed[] = [0.5, 1, 2];
  readonly progressCircumference = PROGRESS_RING_CIRCUMFERENCE;

  readonly viewMode = signal<VisualizerViewMode>("orbital");
  readonly playbackSpeed = signal<PlaybackSpeed>(1);
  readonly activeStageId = signal<HouseOfSakAgentId>("dream");
  readonly previousStageId = signal<HouseOfSakAgentId>("dream");
  readonly hoveredStageId = signal<HouseOfSakAgentId | null>(null);
  readonly autoCycling = signal<boolean>(false);
  readonly dialAngle = signal<number>(0);
  readonly renderDialAngle = signal<number>(0);
  readonly rotorVelocity = signal<number>(0);
  readonly transitionTick = signal<number>(1);
  readonly visitedIds = signal<HouseOfSakAgentId[]>(["dream"]);
  readonly transitionTrail = signal<string[]>(["Dream"]);
  readonly signalPulse = signal<{ x: number; y: number; opacity: number } | null>(null);
  readonly activeParticles = signal<CycleParticle[]>([]);
  readonly particleBurstsEnabled = signal<boolean>(this.readParticlePreference());
  readonly dreamModalOpen = signal<boolean>(false);
  readonly joyModalOpen = signal<boolean>(false);

  private cycleTimer: ReturnType<typeof setInterval> | null = null;
  private rafId: number | null = null;
  private springRafId: number | null = null;
  private particleRafId: number | null = null;
  private particleIdCounter = 1;
  private springState: SpringRotorState = createSpringRotorState(0);

  readonly activeStage = computed(() => getSakStageById(this.activeStageId()));
  readonly previousStage = computed(() => getSakStageById(this.previousStageId()));
  readonly nextStage = computed(() => {
    const idx = getNextStageIndex(this.activeStage().index, 1);
    return this.stages[idx];
  });

  readonly transitionMeta = computed(() =>
    getTransitionMeta(this.previousStageId(), this.activeStageId())
  );

  readonly activeTransitionArc = computed<SakCycleFlowArc | null>(() => {
    if (this.previousStageId() === this.activeStageId()) {
      return null;
    }
    return computeTransitionArc(this.previousStage(), this.activeStage(), 22);
  });

  readonly rotorTrail = computed(() =>
    computeRotorTrailArcPath(
      ORBIT_CENTER_X,
      ORBIT_CENTER_Y,
      118,
      this.renderDialAngle(),
      this.rotorVelocity()
    )
  );

  readonly visitedCount = computed(() => this.visitedIds().length);
  readonly recentTrail = computed(() => this.transitionTrail().slice(-5));
  readonly currentIntervalMs = computed(() => Math.round(BASE_INTERVAL_MS / this.playbackSpeed()));

  readonly progressDashOffset = computed(() => {
    const fraction = (this.activeStage().index + 1) / this.stages.length;
    return Number((this.progressCircumference * (1 - fraction)).toFixed(2));
  });

  readonly activeSoundProfile = computed(() =>
    this.audio.getStageProfile(this.activeStageId())
  );

  readonly isBgAudioPaused = computed(
    () =>
      !this.audio.enabled() ||
      this.audio.awaitingInteraction() ||
      this.audio.ambientVolume() <= 0
  );

  readonly effectiveVolumePercent = computed(() =>
    this.isBgAudioPaused() ? 0 : Math.round(this.audio.ambientVolume() * 100)
  );

  readonly normalizedAngle = computed(() => ((this.dialAngle() % 360) + 360) % 360);

  ngOnDestroy(): void {
    this.stopAutoCycle();
    this.cancelPulseAnimation();
    this.cancelRotorSpring();
    this.clearParticles();
  }

  toggleCycleAudioMute(): void {
    this.audio.toggleCycleAudioMute();
  }

  toggleStageSfx(): void {
    this.audio.toggleStageSfx();
  }

  toggleParticleBursts(): void {
    const next = !this.particleBurstsEnabled();
    this.particleBurstsEnabled.set(next);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PARTICLE_BURSTS_STORAGE_KEY, next ? "on" : "off");
      }
    } catch {
      // Ignore storage access errors in private browsing contexts
    }
    if (!next) {
      this.clearParticles();
    } else if (!this.prefersReducedMotion()) {
      this.enqueueParticles(
        spawnArrivalBurst(this.activeStage(), {
          nextId: () => this.particleIdCounter++,
          isCycleBloom: false,
        })
      );
    }
  }

  diamondPoints(p: CycleParticle): string {
    return formatDiamondPoints(p.x, p.y, p.radius, p.scale);
  }

  toggleAmbientSynth(): void {
    this.audio.toggleAmbientSynth(this.activeStageId());
  }

  onAmbientVolumeInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;
    const pct = Number(target.value);
    if (Number.isFinite(pct)) {
      this.audio.setAmbientVolume(pct / 100);
    }
  }

  selectStage(stage: SakCycleStageDetail, playSound = true): void {
    this.transitionTo(stage, playSound);
    this.stageChanged.emit(stage);
  }

  stepStage(delta: -1 | 1, playSound = true): void {
    const nextIdx = getNextStageIndex(this.activeStage().index, delta);
    this.selectStage(this.stages[nextIdx], playSound);
  }

  toggleAutoCycle(): void {
    if (this.autoCycling()) {
      this.stopAutoCycle();
    } else {
      this.autoCycling.set(true);
      this.restartTimer();
    }
  }

  setPlaybackSpeed(speed: PlaybackSpeed): void {
    this.playbackSpeed.set(speed);
    if (this.autoCycling()) {
      this.restartTimer();
    }
  }

  resetCycle(): void {
    const prevIdx = this.activeStage().index;
    this.stopAutoCycle();
    this.cancelPulseAnimation();
    this.clearParticles();
    this.previousStageId.set("dream");
    this.activeStageId.set("dream");
    const targetAngle = computeShortestRotation(this.dialAngle(), 0);
    this.dialAngle.set(targetAngle);
    this.animateRotorSpring(targetAngle, true);
    this.visitedIds.set(["dream"]);
    this.transitionTrail.set(["Dream"]);
    this.transitionTick.update((n) => n + 1);
    if (prevIdx !== 0 && this.particleBurstsEnabled() && !this.prefersReducedMotion()) {
      this.enqueueParticles(
        spawnArrivalBurst(this.stages[0], {
          nextId: () => this.particleIdCounter++,
          isCycleBloom: prevIdx === this.stages.length - 1,
        })
      );
    }
    this.audio.playStageTransition(prevIdx, 0);
    this.stageChanged.emit(this.stages[0]);
  }

  openDreamModal(): void {
    this.stopAutoCycle();
    this.dreamModalOpen.set(true);
  }

  openJoyModal(): void {
    this.stopAutoCycle();
    this.joyModalOpen.set(true);
  }

  handleDreamBlueprintPrompt(prompt: string): void {
    const dreamStage = this.stages[0];
    this.tryCustomPrompt.emit({ stage: dreamStage, prompt });
  }

  handleHopePipelinePrompt(prompt: string): void {
    const hopeStage = this.stages[1];
    this.tryCustomPrompt.emit({ stage: hopeStage, prompt });
  }

  handleCareAlignmentPrompt(prompt: string): void {
    const careStage = this.stages[2];
    this.tryCustomPrompt.emit({ stage: careStage, prompt });
  }

  handleJoyRlPrompt(prompt: string): void {
    const joyStage = this.stages[3];
    this.tryCustomPrompt.emit({ stage: joyStage, prompt });
  }

  handleTrustProvenancePrompt(prompt: string): void {
    const trustStage = this.stages[4];
    this.tryCustomPrompt.emit({ stage: trustStage, prompt });
  }

  handleGrowthEvolutionPrompt(prompt: string): void {
    const growthStage = this.stages[5];
    this.tryCustomPrompt.emit({ stage: growthStage, prompt });
  }

  isStageVisited(id: HouseOfSakAgentId): boolean {
    return this.visitedIds().includes(id);
  }

  isNextArc(arc: SakCycleFlowArc): boolean {
    return arc.fromId === this.activeStageId();
  }

  stageAccentHex(stage: SakCycleStageDetail): string {
    if (stage.metal === "gold") return "#E5C158";
    if (stage.metal === "silver") return "#D2D4DC";
    return "#D68E5C";
  }

  nodeFill(stage: SakCycleStageDetail): string {
    if (this.activeStageId() === stage.id) return "#1B170C";
    if (this.hoveredStageId() === stage.id) return "#16161C";
    return "#101014";
  }

  nodeStroke(stage: SakCycleStageDetail): string {
    if (this.activeStageId() === stage.id) return "#E5C158";
    if (this.hoveredStageId() === stage.id) return "#C0C2C9";
    if (stage.metal === "gold") return "#8F7321";
    if (stage.metal === "silver") return "#6E717C";
    return "#8A5328";
  }

  private transitionTo(target: SakCycleStageDetail, playSound: boolean): void {
    const prev = this.activeStage();
    this.previousStageId.set(prev.id);
    this.activeStageId.set(target.id);
    const targetAngle = computeShortestRotation(this.dialAngle(), target.index);
    this.dialAngle.set(targetAngle);
    this.animateRotorSpring(targetAngle, playSound);
    this.transitionTick.update((n) => n + 1);

    this.visitedIds.update((list) => (list.includes(target.id) ? list : [...list, target.id]));
    if (prev.id !== target.id) {
      this.transitionTrail.update((trail) => [...trail.slice(-11), target.label]);
      const arc = computeTransitionArc(prev, target, 22);
      const isCycleBloom = prev.index === this.stages.length - 1 && target.index === 0;
      if (this.particleBurstsEnabled() && !this.prefersReducedMotion()) {
        this.enqueueParticles(
          spawnDepartureBurst(prev, target, arc, {
            nextId: () => this.particleIdCounter++,
            isCycleBloom,
          })
        );
      }
      this.animateSignalPulse(arc, prev, target, isCycleBloom);
    }

    if (playSound) {
      this.audio.playStageTransition(prev.index, target.index);
    } else if (this.audio.stageSfxEnabled() || this.audio.ambientActive()) {
      this.audio.playStageTransition(prev.index, target.index, { subtle: true });
    } else {
      this.audio.morphAmbientToStage(target.index);
    }
  }

  private animateRotorSpring(targetAngle: number, playDetents: boolean): void {
    if (
      typeof window === "undefined" ||
      typeof requestAnimationFrame === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      this.cancelRotorSpring();
      this.springState = createSpringRotorState(targetAngle);
      this.renderDialAngle.set(targetAngle);
      this.rotorVelocity.set(0);
      return;
    }

    const delta = targetAngle - this.springState.angle;
    // Gentle initial rotational impulse aligned with swing direction for responsive horological feel
    const impulse = Math.abs(delta) > 1 ? Math.sign(delta) * Math.min(72, Math.abs(delta) * 0.45) : 0;
    this.springState = retargetSpringRotor(this.springState, targetAngle, impulse);

    if (this.springRafId !== null) {
      return;
    }

    let prevMs = performance.now();
    const tick = (nowMs: number) => {
      const dtSec = Math.max(0.001, (nowMs - prevMs) / 1000);
      prevMs = nowMs;

      const step = stepSpringRotor(this.springState, dtSec, DEFAULT_SPRING_ROTOR_CONFIG);
      this.springState = step.state;
      this.renderDialAngle.set(step.state.angle);
      this.rotorVelocity.set(step.state.velocity);

      if (playDetents && step.crossedDetents.length > 0 && !step.state.settled) {
        const pan = Math.sin(((step.state.angle % 360) * Math.PI) / 180) * 0.32;
        this.audio.playRotorDetent(step.state.velocity, pan);
      }

      if (!step.state.settled) {
        this.springRafId = requestAnimationFrame(tick);
      } else {
        this.springRafId = null;
        this.rotorVelocity.set(0);
      }
    };

    this.springRafId = requestAnimationFrame(tick);
  }

  private cancelRotorSpring(): void {
    if (this.springRafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.springRafId);
      this.springRafId = null;
    }
    this.rotorVelocity.set(0);
  }

  private animateSignalPulse(
    arc: SakCycleFlowArc,
    fromStage: SakCycleStageDetail,
    toStage: SakCycleStageDetail,
    isCycleBloom: boolean
  ): void {
    this.cancelPulseAnimation();
    if (typeof window === "undefined" || typeof requestAnimationFrame === "undefined") {
      return;
    }
    if (this.prefersReducedMotion()) {
      return;
    }

    const durationMs = 480;
    const startMs = performance.now();
    let lastWakeEmitMs = startMs - 40;
    let arrivalBurstFired = false;

    const step = (now: number) => {
      const rawT = Math.min(1, (now - startMs) / durationMs);
      // Cubic ease-out settling curve
      const easedT = 1 - Math.pow(1 - rawT, 3);
      const pt = sampleQuadraticBezier(arc, easedT);
      const opacity = rawT < 0.82 ? 1 : Number(((1 - rawT) / 0.18).toFixed(2));
      this.signalPulse.set({ x: pt.x, y: pt.y, opacity });

      if (this.particleBurstsEnabled()) {
        // Emit smooth wake embers behind the traveling pulse every ~36ms
        if (rawT < 0.86 && now - lastWakeEmitMs >= 36) {
          lastWakeEmitMs = now;
          // Exact quadratic Bezier derivative B'(t) = 2(1-t)(P1-P0) + 2t(P2-P1)
          const inv = 1 - easedT;
          const tangentDx = 2 * inv * (arc.ctrlX - arc.x1) + 2 * easedT * (arc.x2 - arc.ctrlX);
          const tangentDy = 2 * inv * (arc.ctrlY - arc.y1) + 2 * easedT * (arc.y2 - arc.ctrlY);
          this.enqueueParticles(
            spawnPulseWakeParticles(
              pt.x,
              pt.y,
              tangentDx,
              tangentDy,
              fromStage.metal,
              toStage.metal,
              easedT,
              {
                nextId: () => this.particleIdCounter++,
                isCycleBloom,
              }
            )
          );
        }

        // Fire luminous arrival corona burst right as the pulse docks with the destination node
        if (!arrivalBurstFired && rawT >= 0.82) {
          arrivalBurstFired = true;
          this.enqueueParticles(
            spawnArrivalBurst(toStage, {
              nextId: () => this.particleIdCounter++,
              isCycleBloom,
            })
          );
        }
      }

      if (rawT < 1) {
        this.rafId = requestAnimationFrame(step);
      } else {
        this.signalPulse.set(null);
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(step);
  }

  private cancelPulseAnimation(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.signalPulse.set(null);
  }

  private enqueueParticles(incoming: CycleParticle[]): void {
    if (incoming.length === 0 || typeof window === "undefined" || typeof requestAnimationFrame === "undefined") {
      return;
    }
    this.activeParticles.update((current) => mergeCycleParticles(current, incoming));
    if (this.particleRafId !== null) {
      return;
    }

    let prevMs = performance.now();
    const tick = (nowMs: number) => {
      const dtSec = Math.max(0.001, (nowMs - prevMs) / 1000);
      prevMs = nowMs;

      const updated = stepCycleParticles(this.activeParticles(), dtSec);
      this.activeParticles.set(updated);

      if (updated.length > 0) {
        this.particleRafId = requestAnimationFrame(tick);
      } else {
        this.particleRafId = null;
      }
    };

    this.particleRafId = requestAnimationFrame(tick);
  }

  private clearParticles(): void {
    if (this.particleRafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.particleRafId);
      this.particleRafId = null;
    }
    this.activeParticles.set([]);
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    );
  }

  private readParticlePreference(): boolean {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(PARTICLE_BURSTS_STORAGE_KEY) !== "off";
    } catch {
      return true;
    }
  }

  private restartTimer(): void {
    if (this.cycleTimer !== null) {
      clearInterval(this.cycleTimer);
      this.cycleTimer = null;
    }
    this.cycleTimer = setInterval(() => {
      this.stepStage(1, false);
    }, this.currentIntervalMs());
  }

  private stopAutoCycle(): void {
    if (this.cycleTimer !== null) {
      clearInterval(this.cycleTimer);
      this.cycleTimer = null;
    }
    this.autoCycling.set(false);
  }
}
