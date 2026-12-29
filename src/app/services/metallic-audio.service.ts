import { Injectable, OnDestroy, signal } from "@angular/core";
import {
  DEFAULT_AMBIENT_VOLUME,
  clampAmbientVolume,
  getSakStageSoundProfile,
  type SakStageSoundProfile,
} from "../utils/sak-ambient-synth";
import { resolveAssetUrl } from "../utils/asset-url";
import type { HouseOfSakAgentId } from "../../types/studio";

export const BACKGROUND_MUSIC_SRC = "/assets/aistudio/claiming-the-crown_bfe22c05.mp3";
export const BACKGROUND_MUSIC_TITLE = "Claiming the Crown";

const AUDIO_STORAGE_KEY = "sakthai_bg_music_enabled_v1";
const VOLUME_STORAGE_KEY = "sakthai_bg_music_volume_v1";

/**
 * Single-source background music loop service.
 * Plays only the looped "Claiming the Crown" track in the background —
 * all UI clicks, tab switches, stage chimes, ambient synths, and alert tones are disabled.
 */
@Injectable({ providedIn: "root" })
export class MetallicAudioService implements OnDestroy {
  private bgAudio: HTMLAudioElement | null = null;
  private detachUnlockListeners: (() => void) | null = null;

  readonly enabled = signal<boolean>(this.readInitialPreference());
  readonly cycleAudioMuted = signal<boolean>(!this.readInitialPreference());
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

  private persistVolume(value: number) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(value));
    } catch {
      // Ignore restricted storage contexts
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") {
      return null;
    }
    if (!this.bgAudio) {
      const audio = new Audio(resolveAssetUrl(BACKGROUND_MUSIC_SRC));
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = clampAmbientVolume(this.ambientVolume());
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

  /**
   * Initializes the background loop track on app startup and arms automatic
   * first-gesture unlock if the browser blocks initial autoplay.
   * Deliberately attaches zero button-click or UI sound effects.
   */
  installGlobalButtonFeedback(): () => void {
    if (this.enabled() && this.ambientVolume() > 0) {
      this.attemptPlay();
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

  // All non-background sound effects are intentionally silent no-ops.
  morphAmbientToStage(stage: number | HouseOfSakAgentId): void {
    this.currentAmbientStage.set(getSakStageSoundProfile(stage).id);
  }

  playClick(): void {
    // Silent — background loop music only.
  }

  playTabSwitch(): void {
    // Silent — background loop music only.
  }

  playStageTransition(
    _fromStage: number | HouseOfSakAgentId,
    toStage: number | HouseOfSakAgentId,
    _options?: { subtle?: boolean }
  ): void {
    this.currentAmbientStage.set(getSakStageSoundProfile(toStage).id);
  }

  playStageChime(stageIndex: number | HouseOfSakAgentId = 0): void {
    this.currentAmbientStage.set(getSakStageSoundProfile(stageIndex).id);
  }

  playBenchmarkComplete(_passed = true): void {
    // Silent — background loop music only.
  }

  playError(): void {
    // Silent — background loop music only.
  }
}
