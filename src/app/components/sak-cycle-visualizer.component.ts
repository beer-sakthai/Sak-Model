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
import { runViewTransition } from "../utils/view-transition";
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
import { JoyRlModalComponent } from "./joy-rl-modal.component";
import {
  SakCycleToolbarComponent,
  type PlaybackSpeed,
  type VisualizerViewMode,
} from "./sak-cycle/sak-cycle-toolbar.component";
import { SakCycleOrbitalCanvasComponent } from "./sak-cycle/sak-cycle-orbital-canvas.component";
import { SakCycleTimelineListComponent } from "./sak-cycle/sak-cycle-timeline-list.component";
import { SakCycleStageInspectorComponent } from "./sak-cycle/sak-cycle-stage-inspector.component";
import {
  DEFAULT_SPRING_ROTOR_CONFIG,
  computeRotorTrailArcPath,
  createSpringRotorState,
  retargetSpringRotor,
  stepSpringRotor,
  type SpringRotorState,
} from "../utils/dial-spring";
import {
  mergeCycleParticles,
  spawnArrivalBurst,
  spawnDepartureBurst,
  spawnPulseWakeParticles,
  stepCycleParticles,
  type CycleParticle,
} from "../utils/cycle-particles";

const PARTICLE_BURSTS_STORAGE_KEY = "sakthai_cycle_particle_bursts_v1";
const BASE_INTERVAL_MS = 3200;
const PROGRESS_RING_RADIUS = 68;
const PROGRESS_RING_CIRCUMFERENCE = Number((2 * Math.PI * PROGRESS_RING_RADIUS).toFixed(2));

@Component({
  selector: "app-sak-cycle-visualizer",
  standalone: true,
  imports: [
    CommonModule,
    DreamBlueprintModalComponent,
    JoyRlModalComponent,
    SakCycleToolbarComponent,
    SakCycleOrbitalCanvasComponent,
    SakCycleTimelineListComponent,
    SakCycleStageInspectorComponent,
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

        <app-sak-cycle-toolbar
          class="contents"
          [viewMode]="viewMode()"
          [playbackSpeed]="playbackSpeed()"
          [speeds]="speeds"
          [autoCycling]="autoCycling()"
          (viewModeChange)="setViewMode($event)"
          (playbackSpeedChange)="setPlaybackSpeed($event)"
          (toggleAutoCycle)="toggleAutoCycle()"
          (stepStage)="stepStage($event)"
          (resetCycle)="resetCycle()"
        ></app-sak-cycle-toolbar>
      </div>

      <!-- Main Split Workspace: Interactive Visualizer (Left) + Animated State Inspector (Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <!-- Interactive Visual Canvas Zone -->
        <div class="lg:col-span-6 p-5 sm:p-6 bg-[#08080A] border-b lg:border-b-0 lg:border-r border-[#222228] flex flex-col justify-between gap-5">
          @if (viewMode() === 'orbital') {
            <div class="sak-view-enter">
              <app-sak-cycle-orbital-canvas
                class="contents"
                [stages]="stages"
                [flowArcs]="flowArcs"
                [activeStage]="activeStage()"
                [hoveredStageId]="hoveredStageId()"
                [renderDialAngle]="renderDialAngle()"
                [rotorTrail]="rotorTrail()"
                [activeTransitionArc]="activeTransitionArc()"
                [transitionTick]="transitionTick()"
                [signalPulse]="signalPulse()"
                [activeParticles]="activeParticles()"
                [progressCircumference]="progressCircumference"
                [progressDashOffset]="progressDashOffset()"
                (selectStage)="selectStage($event)"
                (hoverStage)="hoveredStageId.set($event)"
              ></app-sak-cycle-orbital-canvas>
            </div>
          } @else {
            <div class="sak-view-enter">
              <app-sak-cycle-timeline-list
                class="contents"
                [stages]="stages"
                [activeStageId]="activeStageId()"
                [visitedIds]="visitedIds()"
                [autoCycling]="autoCycling()"
                [transitionTick]="transitionTick()"
                [currentIntervalMs]="currentIntervalMs()"
                (selectStage)="selectStage($event)"
              ></app-sak-cycle-timeline-list>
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

        <app-sak-cycle-stage-inspector
          class="contents"
          [activeStage]="activeStage()"
          [nextStage]="nextStage()"
          [transitionMeta]="transitionMeta()"
          [transitionTick]="transitionTick()"
          [autoCycling]="autoCycling()"
          [currentIntervalMs]="currentIntervalMs()"
          [recentTrail]="recentTrail()"
          (advanceStage)="stepStage(1)"
          (journalStage)="journalStage.emit($event)"
          (tryStagePrompt)="tryStagePrompt.emit($event)"
          (openDreamModal)="openDreamModal()"
          (openJoyModal)="openJoyModal()"
          (customPrompt)="handleCustomStagePrompt($event.stageIndex, $event.prompt)"
        ></app-sak-cycle-stage-inspector>
      </div>
    </section>

    <app-dream-blueprint-modal
      [open]="dreamModalOpen()"
      (closed)="dreamModalOpen.set(false)"
      (sendBlueprintPrompt)="handleCustomStagePrompt(0, $event)"
    ></app-dream-blueprint-modal>

    <app-joy-rl-modal
      [open]="joyModalOpen()"
      (closed)="joyModalOpen.set(false)"
      (sendRlPrompt)="handleCustomStagePrompt(3, $event)"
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

  setViewMode(mode: VisualizerViewMode): void {
    if (this.viewMode() === mode) return;
    runViewTransition(() => {
      this.viewMode.set(mode);
    });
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

  handleCustomStagePrompt(stageIndex: number, prompt: string): void {
    const targetStage = this.stages[stageIndex] ?? this.stages[0];
    this.tryCustomPrompt.emit({ stage: targetStage, prompt });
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
    const impulse =
      Math.abs(delta) > 1 ? Math.sign(delta) * Math.min(72, Math.abs(delta) * 0.45) : 0;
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
      const easedT = 1 - Math.pow(1 - rawT, 3);
      const pt = sampleQuadraticBezier(arc, easedT);
      const opacity = rawT < 0.82 ? 1 : Number(((1 - rawT) / 0.18).toFixed(2));
      this.signalPulse.set({ x: pt.x, y: pt.y, opacity });

      if (this.particleBurstsEnabled()) {
        if (rawT < 0.86 && now - lastWakeEmitMs >= 36) {
          lastWakeEmitMs = now;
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
    if (
      incoming.length === 0 ||
      typeof window === "undefined" ||
      typeof requestAnimationFrame === "undefined"
    ) {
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
