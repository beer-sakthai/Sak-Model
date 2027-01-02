import { Injectable, OnDestroy, signal } from "@angular/core";
import {
  DEFAULT_AMBIENT_VOLUME,
  clampAmbientVolume,
  computeCycleTransitionScale,
  computeTransitionVoicePlan,
  getSakStageSoundProfile,
  type SakStageSoundProfile,
} from "../utils/sak-ambient-synth";
import { resolveAssetUrl } from "../utils/asset-url";
import type { HouseOfSakAgentId } from "../../types/studio";

export const BACKGROUND_MUSIC_SRC = "/assets/aistudio/claiming-the-crown_bfe22c05.mp3";
export const BACKGROUND_MUSIC_TITLE = "Claiming the Crown";

const AUDIO_STORAGE_KEY = "sakthai_bg_music_enabled_v1";
const VOLUME_STORAGE_KEY = "sakthai_bg_music_volume_v1";
const STAGE_SFX_STORAGE_KEY = "sakthai_stage_sfx_enabled_v1";

type StageMetalTone = "gold" | "silver" | "copper";

export const STAGE_METAL_MAP: readonly StageMetalTone[] = [
  "gold",   // 01 Dream
  "silver", // 02 Hope
  "copper", // 03 Care
  "gold",   // 04 Joy
  "silver", // 05 Trust
  "copper", // 06 Growth
];

/**
 * Unified SakThai Audio Service:
 * 1) Plays the single looped background music track ("Claiming the Crown").
 * 2) Synthesizes tactile, stereo-panned Web Audio harmonic chimes, orbital glides,
 *    cycle-completion blooms, and horological dial-rotor detent ticks on Sak Cycle stage selection.
 */
@Injectable({ providedIn: "root" })
export class MetallicAudioService implements OnDestroy {
  private bgAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private detachUnlockListeners: (() => void) | null = null;
  private lastDetentPlayedAtMs = 0;

  readonly enabled = signal<boolean>(this.readInitialPreference());
  readonly cycleAudioMuted = signal<boolean>(!this.readInitialPreference());
  readonly stageSfxEnabled = signal<boolean>(this.readInitialStageSfxPreference());
  readonly ambientActive = signal<boolean>(false);
  readonly ambientVolume = signal<number>(this.readInitialVolume());
  readonly currentAmbientStage = signal<HouseOfSakAgentId>("dream");
  readonly isPlaying = signal<boolean>(false);
  readonly awaitingInteraction = signal<boolean>(false);

  readonly trackTitle = BACKGROUND_MUSIC_TITLE;
  readonly trackSrc = resolveAssetUrl(BACKGROUND_MUSIC_SRC);

  ngOnDestroy(): void {
    this.removeUnlockListeners();
    if (this.bgAudio) {
      try {
        this.bgAudio.pause();
        this.bgAudio.src = "";
      } catch {
        // Ignore media teardown errors
      }
      this.bgAudio = null;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // Ignore Web Audio teardown errors
      }
      this.audioCtx = null;
    }
    this.isPlaying.set(false);
    this.ambientActive.set(false);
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

  private readInitialStageSfxPreference(): boolean {
    if (typeof window === "undefined") return true;
    try {
      const stored = window.localStorage.getItem(STAGE_SFX_STORAGE_KEY);
      if (stored === "false") return false;
      return true;
    } catch {
      return true;
    }
  }

  private readInitialVolume(): number {
    if (typeof window === "undefined") return DEFAULT_AMBIENT_VOLUME;
    try {
      const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
      if (raw !== null) {
        return clampAmbientVolume(Number(raw));
      }
      return DEFAULT_AMBIENT_VOLUME;
    } catch {
      return DEFAULT_AMBIENT_VOLUME;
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

  private persistStageSfxPreference(value: boolean) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STAGE_SFX_STORAGE_KEY, String(value));
    } catch {
      // Ignore restricted storage contexts
    }
  }

  private persistVolume(value: number) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(value));
    } catch {
      // Ignore restricted storage contexts
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.audioCtx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (this.audioCtx.state === "suspended") {
      try {
        void this.audioCtx.resume().catch(() => {
          // Ignore autoplay restriction until user gesture unlocks audio
        });
      } catch {
        // Ignore resume errors
      }
    }
    return this.audioCtx;
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") {
      return null;
    }
    if (!this.bgAudio) {
      const audio = new Audio();
      audio.preload = "none";
      audio.loop = true;
      audio.volume = clampAmbientVolume(this.ambientVolume());
      audio.src = resolveAssetUrl(BACKGROUND_MUSIC_SRC);
      audio.addEventListener("play", () => {
        this.isPlaying.set(true);
        this.ambientActive.set(true);
        this.awaitingInteraction.set(false);
      });
      audio.addEventListener("pause", () => {
        this.isPlaying.set(false);
        this.ambientActive.set(false);
      });
      this.bgAudio = audio;
    }
    return this.bgAudio;
  }

  private attemptPlay(): void {
    if (!this.enabled() || this.ambientVolume() <= 0) return;
    const audio = this.ensureAudioElement();
    if (!audio) return;

    audio.loop = true;
    audio.volume = clampAmbientVolume(this.ambientVolume());

    if (!audio.paused) {
      this.isPlaying.set(true);
      this.ambientActive.set(true);
      this.awaitingInteraction.set(false);
      return;
    }

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            this.isPlaying.set(true);
            this.ambientActive.set(true);
            this.awaitingInteraction.set(false);
            this.removeUnlockListeners();
          })
          .catch(() => {
            // Browser blocked autoplay before user gesture; wait for first interaction
            this.isPlaying.set(false);
            this.ambientActive.set(false);
            this.awaitingInteraction.set(true);
            this.installUnlockListeners();
          });
      }
    } catch {
      this.awaitingInteraction.set(true);
      this.installUnlockListeners();
    }
  }

  private pausePlayback(): void {
    this.removeUnlockListeners();
    this.awaitingInteraction.set(false);
    if (this.bgAudio) {
      try {
        this.bgAudio.pause();
      } catch {
        // Ignore pause errors
      }
    }
    this.isPlaying.set(false);
    this.ambientActive.set(false);
  }

  private installUnlockListeners(): void {
    if (typeof window === "undefined" || this.detachUnlockListeners) return;

    const unlock = (event: Event) => {
      if (!this.enabled() || this.ambientVolume() <= 0) {
        this.removeUnlockListeners();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("[data-audio-toggle='true']")) {
        return;
      }
      this.attemptPlay();
    };

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "click",
      "keydown",
      "touchstart",
    ];
    for (const evt of events) {
      window.addEventListener(evt, unlock, { capture: true, passive: true });
    }

    this.detachUnlockListeners = () => {
      for (const evt of events) {
        window.removeEventListener(evt, unlock, { capture: true });
      }
    };
  }

  private removeUnlockListeners(): void {
    if (this.detachUnlockListeners) {
      this.detachUnlockListeners();
      this.detachUnlockListeners = null;
    }
  }

  private createStereoOutput(ctx: AudioContext, pan: number): {
    input: AudioNode;
    panner: StereoPannerNode | null;
  } {
    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      panner.connect(ctx.destination);
      return { input: panner, panner };
    }
    return { input: ctx.destination, panner: null };
  }

  private effectiveSfxGainScale(subtle = false): number {
    if (!this.stageSfxEnabled()) return 0;
    const baseVolume = this.ambientVolume() > 0 ? this.ambientVolume() : DEFAULT_AMBIENT_VOLUME;
    const scale = computeCycleTransitionScale(baseVolume, false);
    return subtle ? scale * 0.42 : scale;
  }

  /**
   * Arms lazy first-gesture unlock on initial browser load so the background
   * MP3 is never eagerly downloaded before user interaction.
   */
  installGlobalButtonFeedback(): () => void {
    if (this.enabled() && this.ambientVolume() > 0) {
      const userActivation =
        typeof navigator !== "undefined"
          ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation
          : undefined;
      if (userActivation && userActivation.hasBeenActive === false) {
        this.awaitingInteraction.set(true);
        this.installUnlockListeners();
      } else {
        this.attemptPlay();
      }
    }
    return () => {
      this.removeUnlockListeners();
    };
  }

  toggle(): boolean {
    const currentlyMuted = !this.enabled() || this.ambientVolume() <= 0;
    if (currentlyMuted || (this.awaitingInteraction() && !this.isPlaying())) {
      if (this.ambientVolume() <= 0) {
        this.ambientVolume.set(DEFAULT_AMBIENT_VOLUME);
        this.persistVolume(DEFAULT_AMBIENT_VOLUME);
      }
      this.enabled.set(true);
      this.cycleAudioMuted.set(false);
      this.persistPreference(true);
      this.attemptPlay();
      return true;
    }

    this.enabled.set(false);
    this.cycleAudioMuted.set(true);
    this.persistPreference(false);
    this.pausePlayback();
    return false;
  }

  setEnabled(value: boolean) {
    this.enabled.set(value);
    this.cycleAudioMuted.set(!value);
    this.persistPreference(value);
    if (value) {
      if (this.ambientVolume() <= 0) {
        this.ambientVolume.set(DEFAULT_AMBIENT_VOLUME);
        this.persistVolume(DEFAULT_AMBIENT_VOLUME);
      }
      this.attemptPlay();
    } else {
      this.pausePlayback();
    }
  }

  toggleStageSfx(): boolean {
    const next = !this.stageSfxEnabled();
    this.stageSfxEnabled.set(next);
    this.persistStageSfxPreference(next);
    if (next) {
      this.playStageChime(this.currentAmbientStage());
    }
    return next;
  }

  setStageSfxEnabled(value: boolean): void {
    this.stageSfxEnabled.set(value);
    this.persistStageSfxPreference(value);
  }

  toggleCycleAudioMute(): boolean {
    const nextEnabled = this.toggle();
    return !nextEnabled;
  }

  setCycleAudioMuted(muted: boolean) {
    this.setEnabled(!muted);
  }

  toggleAmbientSynth(stage: number | HouseOfSakAgentId = this.currentAmbientStage()): boolean {
    const profile = getSakStageSoundProfile(stage);
    this.currentAmbientStage.set(profile.id);
    return this.toggle();
  }

  setAmbientVolume(volume: number) {
    const clamped = clampAmbientVolume(volume);
    this.ambientVolume.set(clamped);
    this.persistVolume(clamped);

    if (clamped <= 0) {
      this.enabled.set(false);
      this.cycleAudioMuted.set(true);
      this.persistPreference(false);
      this.pausePlayback();
      return;
    }

    if (!this.enabled()) {
      this.enabled.set(true);
      this.cycleAudioMuted.set(false);
      this.persistPreference(true);
    }

    const audio = this.ensureAudioElement();
    if (audio) {
      audio.volume = clamped;
    }
    this.attemptPlay();
  }

  getStageProfile(stage: number | HouseOfSakAgentId): SakStageSoundProfile {
    return getSakStageSoundProfile(stage);
  }

  morphAmbientToStage(stage: number | HouseOfSakAgentId): void {
    this.currentAmbientStage.set(getSakStageSoundProfile(stage).id);
  }

  playClick(): void {
    // Non-stage generic UI clicks stay silent to keep focus on the Sak Cycle audio field.
  }

  playTabSwitch(): void {
    // Non-stage tab switches stay silent.
  }

  /**
   * Plays a subtle mechanical horological detent tick as the spring rotor sweeps
   * past bezel markings, scaled by angular velocity and stereo-panned to dial position.
   */
  playRotorDetent(velocityDegPerSec: number, stereoPan = 0): void {
    const scale = this.effectiveSfxGainScale(false);
    if (scale <= 0) return;

    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowMs - this.lastDetentPlayedAtMs < 32) return;
    this.lastDetentPlayedAtMs = nowMs;

    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== "running") return;

    try {
      const now = ctx.currentTime;
      const intensity = Math.min(1, Math.max(0.22, Math.abs(velocityDegPerSec) / 480));
      const { input } = this.createStereoOutput(ctx, stereoPan * 0.6);

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(1950 + intensity * 650, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.018);

      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2200, now);
      filter.Q.setValueAtTime(3.2, now);

      const peak = 0.022 * scale * intensity;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(input);

      osc.start(now);
      osc.stop(now + 0.028);
    } catch {
      // Ignore Web Audio scheduling errors in restricted environments
    }
  }

  /**
   * Plays an immersive multi-layered Sak Cycle stage transition:
   * - Directional stereo-panned harmonic glide between stages
   * - Metal-colored singing-bowl / bell chime tuned to the destination stage's D-major pentatonic profile
   * - Ascending harmonic bloom when completing the full Growth -> Dream cycle
   */
  playStageTransition(
    fromStage: number | HouseOfSakAgentId,
    toStage: number | HouseOfSakAgentId,
    options?: { subtle?: boolean }
  ): void {
    const plan = computeTransitionVoicePlan(fromStage, toStage);
    this.currentAmbientStage.set(plan.toProfile.id);

    const scale = this.effectiveSfxGainScale(Boolean(options?.subtle));
    if (scale <= 0) return;

    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const { input, panner } = this.createStereoOutput(ctx, plan.panStart);

      if (panner && plan.panStart !== plan.panEnd) {
        panner.pan.linearRampToValueAtTime(plan.panEnd, now + 0.24);
      }

      // 1) Warm orbital harmonic glide when shifting between distinct stages
      if (plan.direction !== "same") {
        const glideOsc = ctx.createOscillator();
        const glideFilter = ctx.createBiquadFilter();
        const glideGain = ctx.createGain();

        glideOsc.type = "triangle";
        glideOsc.frequency.setValueAtTime(plan.glideStartHz, now);
        glideOsc.frequency.exponentialRampToValueAtTime(plan.glideEndHz, now + 0.19);

        glideFilter.type = "lowpass";
        glideFilter.frequency.setValueAtTime(plan.fromProfile.filterCutoffHz, now);
        glideFilter.frequency.exponentialRampToValueAtTime(plan.filterPeakHz, now + 0.12);
        glideFilter.frequency.exponentialRampToValueAtTime(plan.toProfile.filterCutoffHz, now + 0.34);

        glideGain.gain.setValueAtTime(0.0001, now);
        glideGain.gain.linearRampToValueAtTime(0.036 * scale, now + 0.025);
        glideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

        glideOsc.connect(glideFilter);
        glideFilter.connect(glideGain);
        glideGain.connect(input);

        glideOsc.start(now);
        glideOsc.stop(now + 0.36);
      }

      // 2) Resonant stage arrival chime with metal-specific overtone partials
      const chimeStart = now + plan.chimeDelaySec;
      this.scheduleMetallicChime(ctx, plan.toProfile, chimeStart, scale);

      // 3) Cycle-completion harmonic bloom (Growth -> Dream)
      if (plan.isCycleCompletion) {
        const bloomNotes = [587.33, 739.99, 880.0, 1174.66]; // D5, F#5, A5, D6
        bloomNotes.forEach((hz, idx) => {
          const t = chimeStart + 0.06 + idx * 0.045;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(hz, t);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.026 * scale, t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);

          osc.connect(gain);
          gain.connect(input);
          osc.start(t);
          osc.stop(t + 0.6);
        });
      }
    } catch {
      // Ignore Web Audio errors in headless / restricted contexts
    }
  }

  playStageChime(stageIndex: number | HouseOfSakAgentId = 0): void {
    const profile = getSakStageSoundProfile(stageIndex);
    this.currentAmbientStage.set(profile.id);

    const scale = this.effectiveSfxGainScale(false);
    if (scale <= 0) return;

    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    try {
      this.scheduleMetallicChime(ctx, profile, ctx.currentTime, scale);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  private scheduleMetallicChime(
    ctx: AudioContext,
    profile: SakStageSoundProfile,
    startTime: number,
    scale: number
  ): void {
    const metal = STAGE_METAL_MAP[profile.index] ?? "gold";
    const { input } = this.createStereoOutput(ctx, profile.stereoPan);

    // Metal-character overtone recipe: fundamental + fifth/octave shimmer + bell partial
    const overtoneRatio = metal === "silver" ? 2.98 : metal === "copper" ? 2.41 : 2.756;
    const decaySec = metal === "copper" ? 0.64 : metal === "silver" ? 0.52 : 0.58;

    const partials: Array<{ hz: number; gain: number; decay: number; type: OscillatorType }> = [
      { hz: profile.chimeHz, gain: 0.055 * scale, decay: decaySec, type: "sine" },
      { hz: profile.chimeHz * 1.5, gain: 0.018 * scale, decay: decaySec * 0.68, type: "sine" },
      {
        hz: profile.chimeHz * overtoneRatio,
        gain: (metal === "silver" ? 0.014 : 0.01) * scale,
        decay: decaySec * 0.36,
        type: "triangle",
      },
      {
        hz: profile.padFrequencies[0],
        gain: (metal === "copper" ? 0.026 : 0.018) * scale,
        decay: decaySec * 0.85,
        type: "sine",
      },
    ];

    for (const part of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = part.type;
      osc.frequency.setValueAtTime(part.hz, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(part.gain, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + part.decay);

      osc.connect(gain);
      gain.connect(input);

      osc.start(startTime);
      osc.stop(startTime + part.decay + 0.03);
    }
  }

  playBenchmarkComplete(_passed = true): void {
    // Keep non-stage benchmark events silent.
  }

  playError(): void {
    // Keep generic error alerts silent.
  }
}
