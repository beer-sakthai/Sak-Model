import { Injectable, OnDestroy, signal } from "@angular/core";
import {
  DEFAULT_AMBIENT_VOLUME,
  SAK_STAGE_SOUND_PROFILES,
  clampAmbientVolume,
  computeAmbientPadGain,
  computeCycleTransitionScale,
  computeTransitionVoicePlan,
  getSakStageSoundProfile,
  type SakStageSoundProfile,
} from "../utils/sak-ambient-synth";
import type { HouseOfSakAgentId } from "../../types/studio";

const AUDIO_STORAGE_KEY = "sakthai_metallic_audio_enabled_v1";
const AMBIENT_VOL_STORAGE_KEY = "sakthai_ambient_volume_v1";
const CYCLE_MUTED_STORAGE_KEY = "sakthai_cycle_audio_muted_v1";

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

interface AmbientRig {
  oscillators: OscillatorNode[];
  voiceGains: GainNode[];
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  panner: StereoPannerNode | null;
  padGain: GainNode;
}

@Injectable({ providedIn: "root" })
export class MetallicAudioService implements OnDestroy {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sheenFilter: BiquadFilterNode | null = null;
  private echoInput: GainNode | null = null;
  private ambientRig: AmbientRig | null = null;
  private lastClickAt = 0;

  readonly enabled = signal<boolean>(this.readInitialPreference());
  readonly cycleAudioMuted = signal<boolean>(this.readInitialCycleMuted());
  readonly ambientActive = signal<boolean>(false);
  readonly ambientVolume = signal<number>(this.readInitialAmbientVolume());
  readonly currentAmbientStage = signal<HouseOfSakAgentId>("dream");

  ngOnDestroy(): void {
    this.teardownAmbientRig(true);
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }

  private readInitialPreference(): boolean {
    if (typeof window === "undefined") return true;
    try {
      const stored = window.localStorage.getItem(AUDIO_STORAGE_KEY);
      if (stored === "false") return false;
      return true;
    } catch {
      return true;
    }
  }

  private readInitialAmbientVolume(): number {
    if (typeof window === "undefined") return DEFAULT_AMBIENT_VOLUME;
    try {
      const raw = window.localStorage.getItem(AMBIENT_VOL_STORAGE_KEY);
      if (raw !== null) {
        return clampAmbientVolume(Number(raw));
      }
      return DEFAULT_AMBIENT_VOLUME;
    } catch {
      return DEFAULT_AMBIENT_VOLUME;
    }
  }

  private readInitialCycleMuted(): boolean {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(CYCLE_MUTED_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  }

  private persistPreference(value: boolean) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, String(value));
    } catch {
      // Ignore restricted storage contexts
    }
  }

  private persistCycleMuted(value: boolean) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(CYCLE_MUTED_STORAGE_KEY, String(value));
    } catch {
      // Ignore restricted storage contexts
    }
  }

  private persistAmbientVolume(value: number) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(AMBIENT_VOL_STORAGE_KEY, String(value));
    } catch {
      // Ignore restricted storage contexts
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled()) return null;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      if (!this.ctx) {
        this.ctx = new Ctor();
        this.sheenFilter = this.ctx.createBiquadFilter();
        this.sheenFilter.type = "highshelf";
        this.sheenFilter.frequency.value = 3200;
        this.sheenFilter.gain.value = 2.5;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.6;

        this.sheenFilter.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // Soft low-passed metallic shimmer echo bus for transitions and ambient bloom
        const echoInput = this.ctx.createGain();
        echoInput.gain.value = 0.22;
        const delay = this.ctx.createDelay(1.0);
        delay.delayTime.value = 0.27;
        const dampFilter = this.ctx.createBiquadFilter();
        dampFilter.type = "lowpass";
        dampFilter.frequency.value = 1650;
        const feedback = this.ctx.createGain();
        feedback.gain.value = 0.26;

        echoInput.connect(delay);
        delay.connect(dampFilter);
        dampFilter.connect(feedback);
        feedback.connect(delay);
        dampFilter.connect(this.masterGain);
        this.echoInput = echoInput;
      }

      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {
          // Wait for explicit user gesture
        });
      }

      return this.ctx;
    } catch {
      return null;
    }
  }

  private outputNode(): AudioNode | null {
    return this.sheenFilter ?? this.masterGain ?? null;
  }

  private createPanner(ctx: AudioContext, panValue: number): StereoPannerNode | null {
    if (typeof ctx.createStereoPanner !== "function") return null;
    try {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, panValue)), ctx.currentTime);
      return panner;
    } catch {
      return null;
    }
  }

  private computePadTargetGain(): number {
    // Keep the ambient harmonic bed ultra-subtle and meditative (0 when muted)
    const gain = computeAmbientPadGain(this.ambientVolume(), this.cycleAudioMuted());
    return Math.max(0.0001, gain);
  }

  toggle(): boolean {
    const next = !this.enabled();
    this.enabled.set(next);
    this.persistPreference(next);
    if (!next) {
      this.teardownAmbientRig(false);
    } else {
      this.playToggleOn();
      if (this.ambientActive() && !this.cycleAudioMuted()) {
        this.startAmbientPad(this.currentAmbientStage());
      }
    }
    return next;
  }

  setEnabled(value: boolean) {
    this.enabled.set(value);
    this.persistPreference(value);
    if (!value) {
      this.teardownAmbientRig(false);
    }
  }

  /**
   * Dedicated mute/unmute control for the Sak Cycle ambient synthesizer
   * and transition sound feedback, independent of global button micro-clicks.
   */
  toggleCycleAudioMute(): boolean {
    const effectivelyMuted =
      !this.enabled() || this.cycleAudioMuted() || this.ambientVolume() <= 0;

    if (effectivelyMuted) {
      if (!this.enabled()) {
        this.enabled.set(true);
        this.persistPreference(true);
      }
      if (this.ambientVolume() <= 0) {
        this.ambientVolume.set(DEFAULT_AMBIENT_VOLUME);
        this.persistAmbientVolume(DEFAULT_AMBIENT_VOLUME);
      }
      this.setCycleAudioMuted(false);
      this.playStageChime(this.currentAmbientStage());
      return false;
    }

    this.setCycleAudioMuted(true);
    return true;
  }

  setCycleAudioMuted(muted: boolean) {
    this.cycleAudioMuted.set(muted);
    this.persistCycleMuted(muted);

    if (muted) {
      if (this.ctx && this.ambientRig) {
        const now = this.ctx.currentTime;
        this.ambientRig.padGain.gain.cancelScheduledValues(now);
        this.ambientRig.padGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
    } else if (this.ambientActive() && this.enabled()) {
      if (this.ctx && this.ambientRig) {
        const now = this.ctx.currentTime;
        this.ambientRig.padGain.gain.cancelScheduledValues(now);
        this.ambientRig.padGain.gain.setTargetAtTime(this.computePadTargetGain(), now, 0.14);
      } else {
        this.startAmbientPad(this.currentAmbientStage());
      }
    }
  }

  /**
   * Toggles the subtle continuous 4-voice harmonic ambient synthesizer pad
   * locked to the active Sak Cycle stage.
   */
  toggleAmbientSynth(stage: number | HouseOfSakAgentId = this.currentAmbientStage()): boolean {
    const profile = getSakStageSoundProfile(stage);
    this.currentAmbientStage.set(profile.id);

    if (this.ambientActive()) {
      this.ambientActive.set(false);
      this.teardownAmbientRig(false);
      return false;
    }

    // Enabling ambient sound ensures both master and cycle synth channels are audible
    if (!this.enabled()) {
      this.enabled.set(true);
      this.persistPreference(true);
    }
    if (this.cycleAudioMuted()) {
      this.cycleAudioMuted.set(false);
      this.persistCycleMuted(false);
    }
    if (this.ambientVolume() <= 0) {
      this.ambientVolume.set(DEFAULT_AMBIENT_VOLUME);
      this.persistAmbientVolume(DEFAULT_AMBIENT_VOLUME);
    }

    this.ambientActive.set(true);
    this.startAmbientPad(profile.id);
    this.playStageChime(profile.index);
    return true;
  }

  setAmbientVolume(volume: number) {
    const clamped = clampAmbientVolume(volume);
    this.ambientVolume.set(clamped);
    this.persistAmbientVolume(clamped);

    // Dragging the volume slider above 0 intuitively unmutes both cycle and master audio
    if (clamped > 0) {
      if (!this.enabled()) {
        this.enabled.set(true);
        this.persistPreference(true);
      }
      if (this.cycleAudioMuted()) {
        this.cycleAudioMuted.set(false);
        this.persistCycleMuted(false);
      }
    }

    if (this.ctx && this.ambientRig && this.ambientActive() && this.enabled()) {
      const now = this.ctx.currentTime;
      this.ambientRig.padGain.gain.cancelScheduledValues(now);
      this.ambientRig.padGain.gain.setTargetAtTime(this.computePadTargetGain(), now, 0.12);
    } else if (clamped > 0 && this.ambientActive() && this.enabled() && !this.ambientRig) {
      this.startAmbientPad(this.currentAmbientStage());
    }
  }

  getStageProfile(stage: number | HouseOfSakAgentId): SakStageSoundProfile {
    return getSakStageSoundProfile(stage);
  }

  private startAmbientPad(stage: number | HouseOfSakAgentId) {
    const ctx = this.ensureContext();
    const dest = this.masterGain;
    if (!ctx || !dest) return;

    const profile = getSakStageSoundProfile(stage);
    this.currentAmbientStage.set(profile.id);

    if (this.ambientRig) {
      this.morphAmbientToStage(profile.index);
      return;
    }

    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(profile.filterCutoffHz, now);
    filter.Q.setValueAtTime(1.35, now);

    // Gentle LFO breathing modulation on the filter cutoff
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(profile.breathHz, now);
    lfoGain.gain.setValueAtTime(115, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.linearRampToValueAtTime(this.computePadTargetGain(), now + 1.15);

    const panner = this.createPanner(ctx, profile.stereoPan);
    if (panner) {
      filter.connect(panner);
      panner.connect(padGain);
    } else {
      filter.connect(padGain);
    }

    padGain.connect(dest);
    if (this.echoInput) {
      padGain.connect(this.echoInput);
    }

    const voiceWeights = [0.36, 0.16, 0.25, 0.18];
    const voiceTypes: OscillatorType[] = ["sine", "triangle", "sine", "sine"];
    const voiceDetuneCents = [0, -2.5, 3.4, -3.6];

    const oscillators: OscillatorNode[] = [];
    const voiceGains: GainNode[] = [];

    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      const vGain = ctx.createGain();
      osc.type = voiceTypes[i];
      osc.frequency.setValueAtTime(profile.padFrequencies[i], now);
      osc.detune.setValueAtTime(voiceDetuneCents[i], now);
      vGain.gain.setValueAtTime(voiceWeights[i], now);

      osc.connect(vGain);
      vGain.connect(filter);
      osc.start(now);

      oscillators.push(osc);
      voiceGains.push(vGain);
    }

    lfo.start(now);

    this.ambientRig = {
      oscillators,
      voiceGains,
      filter,
      lfo,
      lfoGain,
      panner,
      padGain,
    };
  }

  /**
   * Smoothly morphs the active ambient synthesizer chord, filter timbre,
   * breathing LFO speed, and orbital stereo pan to the target Sak Cycle stage.
   */
  morphAmbientToStage(stage: number | HouseOfSakAgentId, filterSwellPeakHz?: number) {
    const profile = getSakStageSoundProfile(stage);
    this.currentAmbientStage.set(profile.id);

    if (!this.ctx || !this.ambientRig || !this.ambientActive() || !this.enabled()) {
      return;
    }

    const now = this.ctx.currentTime;
    const { oscillators, filter, lfo, panner } = this.ambientRig;

    for (let i = 0; i < oscillators.length; i++) {
      const targetFreq = profile.padFrequencies[i] ?? profile.padFrequencies[0];
      oscillators[i].frequency.setTargetAtTime(targetFreq, now, 0.34);
    }

    lfo.frequency.setTargetAtTime(profile.breathHz, now, 0.45);

    if (panner) {
      panner.pan.setTargetAtTime(profile.stereoPan, now, 0.32);
    }

    // Subtle organic inhale swell on the lowpass cutoff before settling into the stage's timbre
    filter.frequency.cancelScheduledValues(now);
    const swellHz = filterSwellPeakHz ?? Math.min(1800, profile.filterCutoffHz + 240);
    filter.frequency.setTargetAtTime(swellHz, now, 0.14);
    filter.frequency.setTargetAtTime(profile.filterCutoffHz, now + 0.24, 0.42);
  }

  private teardownAmbientRig(immediate: boolean) {
    const rig = this.ambientRig;
    if (!rig) return;
    this.ambientRig = null;

    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const fadeSec = immediate ? 0.02 : 0.42;

    try {
      rig.padGain.gain.cancelScheduledValues(now);
      rig.padGain.gain.setValueAtTime(Math.max(0.0001, rig.padGain.gain.value), now);
      rig.padGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);

      const stopAt = now + fadeSec + 0.04;
      for (const osc of rig.oscillators) {
        osc.stop(stopAt);
      }
      rig.lfo.stop(stopAt);
    } catch {
      // Ignore already-stopped nodes
    }
  }

  /**
   * Attaches a lightweight global click listener so every enabled button
   * receives subtle brushed-titanium tactile feedback unless opted out via
   * data-sound="silent" | "tab" | "stage".
   */
  installGlobalButtonFeedback(): () => void {
    if (typeof document === "undefined") {
      return () => undefined;
    }

    const onDocumentClick = (event: MouseEvent) => {
      if (!this.enabled()) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const btn = target.closest<HTMLElement>("button, [role='button']");
      if (!btn) return;
      if ((btn as HTMLButtonElement).disabled || btn.getAttribute("aria-disabled") === "true") {
        return;
      }

      const customSound = btn.getAttribute("data-sound");
      if (customSound === "silent" || customSound === "tab" || customSound === "stage") {
        return;
      }

      this.playClick();
    };

    document.addEventListener("click", onDocumentClick, { passive: true });
    return () => {
      document.removeEventListener("click", onDocumentClick);
    };
  }

  /**
   * Subtle, crisp titanium/gold tactile micro-click for standard buttons.
   */
  playClick() {
    const nowMs = Date.now();
    if (nowMs - this.lastClickAt < 45) return;
    this.lastClickAt = nowMs;

    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const t0 = ctx.currentTime;

    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 2640,
      freqEnd: 2120,
      startTime: t0,
      duration: 0.032,
      peakGain: 0.032,
    });

    this.schedulePartial(ctx, dest, {
      type: "triangle",
      freqStart: 4180,
      freqEnd: 3680,
      startTime: t0,
      duration: 0.022,
      peakGain: 0.014,
    });

    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 640,
      freqEnd: 410,
      startTime: t0,
      duration: 0.028,
      peakGain: 0.022,
    });
  }

  /**
   * Silky upward silver shimmer for primary navigation tab switches.
   */
  playTabSwitch() {
    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const t0 = ctx.currentTime;
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 1318.5,
      freqEnd: 1567.98,
      startTime: t0,
      duration: 0.075,
      peakGain: 0.028,
    });
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 2637.0,
      freqEnd: 3135.96,
      startTime: t0 + 0.008,
      duration: 0.065,
      peakGain: 0.012,
    });
  }

  /**
   * Directional Sak Cycle transition synthesizer cue (Dream <-> Hope <-> Care <-> Joy <-> Trust <-> Growth).
   * Combines a panned harmonic breath glide, departing ghost overtone, arriving singing-bowl bell,
   * optional Growth -> Dream cycle-closure bloom, and smooth ambient pad morphing.
   */
  playStageTransition(
    fromStage: number | HouseOfSakAgentId,
    toStage: number | HouseOfSakAgentId,
    options: { subtle?: boolean } = {}
  ) {
    const plan = computeTransitionVoicePlan(fromStage, toStage);
    this.morphAmbientToStage(plan.toProfile.index, plan.filterPeakHz);

    const volumeScale = computeCycleTransitionScale(
      this.ambientVolume(),
      this.cycleAudioMuted()
    );
    if (volumeScale <= 0) return;

    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const gainScale = (options.subtle ? 0.56 : 1.0) * volumeScale;
    const t0 = ctx.currentTime;

    // 1. Directional panned harmonic glide connecting departing -> arriving stage
    if (plan.direction !== "same") {
      const glideFilter = ctx.createBiquadFilter();
      glideFilter.type = "bandpass";
      glideFilter.frequency.setValueAtTime(Math.max(180, plan.glideStartHz * 1.4), t0);
      glideFilter.frequency.exponentialRampToValueAtTime(
        Math.max(200, plan.glideEndHz * 1.5),
        t0 + 0.3
      );
      glideFilter.Q.setValueAtTime(2.2, t0);

      const glidePanner = this.createPanner(ctx, plan.panStart);
      if (glidePanner) {
        glidePanner.pan.linearRampToValueAtTime(plan.panEnd, t0 + 0.3);
        glideFilter.connect(glidePanner);
        glidePanner.connect(dest);
        if (this.echoInput) glidePanner.connect(this.echoInput);
      } else {
        glideFilter.connect(dest);
      }

      this.schedulePartial(ctx, glideFilter, {
        type: "triangle",
        freqStart: plan.glideStartHz,
        freqEnd: plan.glideEndHz,
        startTime: t0,
        duration: 0.31,
        peakGain: 0.024 * gainScale,
        attackSec: 0.035,
      });

      // Whisper-soft departing ghost harmonic from previous stage
      this.schedulePannedPartial(ctx, dest, plan.panStart, {
        type: "sine",
        freqStart: plan.fromProfile.chimeHz,
        freqEnd: plan.fromProfile.chimeHz,
        startTime: t0,
        duration: 0.14,
        peakGain: 0.012 * gainScale,
      });
    }

    // 2. Arriving stage gold singing-bowl fundamental + metallic plate harmonic + copper fifth
    const arriveAt = t0 + plan.chimeDelaySec;
    const targetFreq = plan.toProfile.chimeHz;

    this.schedulePannedPartial(
      ctx,
      dest,
      plan.panEnd,
      {
        type: "sine",
        freqStart: targetFreq,
        freqEnd: targetFreq,
        startTime: arriveAt,
        duration: 0.46,
        peakGain: 0.04 * gainScale,
      },
      true
    );

    this.schedulePannedPartial(ctx, dest, plan.panEnd, {
      type: "sine",
      freqStart: targetFreq * 2.756,
      freqEnd: targetFreq * 2.756,
      startTime: arriveAt,
      duration: 0.19,
      peakGain: 0.012 * gainScale,
    });

    this.schedulePannedPartial(
      ctx,
      dest,
      plan.panEnd,
      {
        type: "triangle",
        freqStart: targetFreq * 1.5,
        freqEnd: targetFreq * 1.5,
        startTime: arriveAt + 0.014,
        duration: 0.28,
        peakGain: 0.011 * gainScale,
      },
      true
    );

    // 3. Cycle-closure luminous bloom when Growth (06) returns to Dream (01)
    if (plan.isCycleCompletion) {
      const bloomNotes = [
        { freq: 440.0, offset: 0.085, dur: 0.62, gain: 0.022 * gainScale }, // A4
        { freq: 880.0, offset: 0.155, dur: 0.68, gain: 0.018 * gainScale }, // A5
        { freq: 1174.66, offset: 0.225, dur: 0.74, gain: 0.015 * gainScale }, // D6
      ];
      for (const note of bloomNotes) {
        this.schedulePannedPartial(
          ctx,
          dest,
          0,
          {
            type: "sine",
            freqStart: note.freq,
            freqEnd: note.freq,
            startTime: arriveAt + note.offset,
            duration: note.dur,
            peakGain: note.gain,
            attackSec: 0.02,
          },
          true
        );
      }
    }
  }

  /**
   * Delicate gold-tuning-fork harmonic chime for single Sak Cycle stage selection (0..5).
   */
  playStageChime(stageIndex: number | HouseOfSakAgentId = 0) {
    const profile = getSakStageSoundProfile(stageIndex);
    this.morphAmbientToStage(profile.index);

    const volumeScale = computeCycleTransitionScale(
      this.ambientVolume(),
      this.cycleAudioMuted()
    );
    if (volumeScale <= 0) return;

    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const baseFreq = SAK_STAGE_SOUND_PROFILES[profile.index].chimeHz;
    const t0 = ctx.currentTime;

    this.schedulePannedPartial(
      ctx,
      dest,
      profile.stereoPan,
      {
        type: "sine",
        freqStart: baseFreq,
        freqEnd: baseFreq,
        startTime: t0,
        duration: 0.38,
        peakGain: 0.04 * volumeScale,
      },
      true
    );

    this.schedulePannedPartial(ctx, dest, profile.stereoPan, {
      type: "sine",
      freqStart: baseFreq * 2.756,
      freqEnd: baseFreq * 2.756,
      startTime: t0,
      duration: 0.17,
      peakGain: 0.012 * volumeScale,
    });

    this.schedulePannedPartial(ctx, dest, profile.stereoPan, {
      type: "triangle",
      freqStart: baseFreq * 1.5,
      freqEnd: baseFreq * 1.5,
      startTime: t0 + 0.012,
      duration: 0.24,
      peakGain: 0.011 * volumeScale,
    });
  }

  /**
   * High-end resonant metallic harmonic arpeggio when a benchmark suite
   * completes (or a SakThai GGUF checkpoint finishes loading into RAM).
   */
  playBenchmarkComplete(passed = true) {
    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const t0 = ctx.currentTime;

    const notes = passed
      ? [
          { freq: 587.33, delay: 0.0, dur: 0.72, gain: 0.048 }, // D5
          { freq: 880.0, delay: 0.085, dur: 0.68, gain: 0.044 }, // A5
          { freq: 1174.66, delay: 0.17, dur: 0.85, gain: 0.042 }, // D6
          { freq: 1479.98, delay: 0.255, dur: 0.75, gain: 0.026 }, // F#6 silver shimmer
        ]
      : [
          { freq: 440.0, delay: 0.0, dur: 0.48, gain: 0.04 }, // A4
          { freq: 659.25, delay: 0.11, dur: 0.56, gain: 0.036 }, // E5
        ];

    for (const note of notes) {
      const start = t0 + note.delay;

      this.schedulePartial(ctx, dest, {
        type: "sine",
        freqStart: note.freq,
        freqEnd: note.freq,
        startTime: start,
        duration: note.dur,
        peakGain: note.gain,
      });

      this.schedulePartial(ctx, dest, {
        type: "sine",
        freqStart: note.freq * 2.756,
        freqEnd: note.freq * 2.756,
        startTime: start,
        duration: note.dur * 0.42,
        peakGain: note.gain * 0.28,
      });

      this.schedulePartial(ctx, dest, {
        type: "triangle",
        freqStart: note.freq * 2.0,
        freqEnd: note.freq * 2.0,
        startTime: start + 0.006,
        duration: note.dur * 0.55,
        peakGain: note.gain * 0.16,
      });
    }
  }

  /**
   * Muted copper double-tap for non-aborted benchmark or runtime errors.
   */
  playError() {
    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const t0 = ctx.currentTime;
    this.schedulePartial(ctx, dest, {
      type: "triangle",
      freqStart: 370,
      freqEnd: 310,
      startTime: t0,
      duration: 0.11,
      peakGain: 0.036,
    });
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 293.66,
      freqEnd: 246.94,
      startTime: t0 + 0.09,
      duration: 0.18,
      peakGain: 0.034,
    });
  }

  private playToggleOn() {
    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const t0 = ctx.currentTime;
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 880,
      freqEnd: 1174.66,
      startTime: t0,
      duration: 0.14,
      peakGain: 0.035,
    });
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 2425,
      freqEnd: 2425,
      startTime: t0,
      duration: 0.08,
      peakGain: 0.012,
    });
  }

  private schedulePannedPartial(
    ctx: AudioContext,
    destination: AudioNode,
    panValue: number,
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd: number;
      startTime: number;
      duration: number;
      peakGain: number;
      attackSec?: number;
    },
    sendToEcho = false
  ) {
    const panner = this.createPanner(ctx, panValue);
    if (panner) {
      panner.connect(destination);
      if (sendToEcho && this.echoInput) {
        panner.connect(this.echoInput);
      }
      this.schedulePartial(ctx, panner, opts);
    } else {
      this.schedulePartial(ctx, destination, opts);
      if (sendToEcho && this.echoInput) {
        this.schedulePartial(ctx, this.echoInput, opts);
      }
    }
  }

  private schedulePartial(
    ctx: AudioContext,
    destination: AudioNode,
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd: number;
      startTime: number;
      duration: number;
      peakGain: number;
      attackSec?: number;
    }
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, opts.startTime);
    if (opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        opts.startTime + opts.duration
      );
    }

    const attack = opts.attackSec ?? 0.004;
    const attackEnd = opts.startTime + Math.min(attack, opts.duration * 0.35);
    const stopTime = opts.startTime + opts.duration + 0.02;

    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, opts.peakGain), attackEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    osc.connect(gain);
    gain.connect(destination);

    osc.start(opts.startTime);
    osc.stop(stopTime);
  }
}
