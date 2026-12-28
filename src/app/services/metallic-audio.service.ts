import { Injectable, signal } from "@angular/core";

const AUDIO_STORAGE_KEY = "sakthai_metallic_audio_enabled_v1";

// 6-stage Sak Cycle pentatonic gold-bell frequencies (Dream -> Hope -> Care -> Joy -> Trust -> Growth)
const SAK_STAGE_FREQUENCIES = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66]; // D5, E5, F#5, A5, B5, D6

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

@Injectable({ providedIn: "root" })
export class MetallicAudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sheenFilter: BiquadFilterNode | null = null;
  private lastClickAt = 0;

  readonly enabled = signal<boolean>(this.readInitialPreference());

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

  private persistPreference(value: boolean) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, String(value));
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

  toggle(): boolean {
    const next = !this.enabled();
    this.enabled.set(next);
    this.persistPreference(next);
    if (next) {
      this.playToggleOn();
    }
    return next;
  }

  setEnabled(value: boolean) {
    this.enabled.set(value);
    this.persistPreference(value);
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

    // 1. High metallic shimmer transient (brushed silver/gold tick)
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: 2640,
      freqEnd: 2120,
      startTime: t0,
      duration: 0.032,
      peakGain: 0.032,
    });

    // 2. Inharmonic bell overtone (gives authentic metallic resonance)
    this.schedulePartial(ctx, dest, {
      type: "triangle",
      freqStart: 4180,
      freqEnd: 3680,
      startTime: t0,
      duration: 0.022,
      peakGain: 0.014,
    });

    // 3. Soft obsidian-copper low body click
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
   * Delicate gold-tuning-fork harmonic chime for Sak Cycle stage selection (0..5).
   */
  playStageChime(stageIndex = 0) {
    const ctx = this.ensureContext();
    const dest = this.outputNode();
    if (!ctx || !dest) return;

    const idx = Math.abs(stageIndex) % SAK_STAGE_FREQUENCIES.length;
    const baseFreq = SAK_STAGE_FREQUENCIES[idx];
    const t0 = ctx.currentTime;

    // Fundamental gold bell tone
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: baseFreq,
      freqEnd: baseFreq,
      startTime: t0,
      duration: 0.34,
      peakGain: 0.042,
    });

    // Metallic bell partial (2.756x circular plate/chime harmonic)
    this.schedulePartial(ctx, dest, {
      type: "sine",
      freqStart: baseFreq * 2.756,
      freqEnd: baseFreq * 2.756,
      startTime: t0,
      duration: 0.16,
      peakGain: 0.013,
    });

    // Warm copper fifth shimmer
    this.schedulePartial(ctx, dest, {
      type: "triangle",
      freqStart: baseFreq * 1.5,
      freqEnd: baseFreq * 1.5,
      startTime: t0 + 0.012,
      duration: 0.22,
      peakGain: 0.011,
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

    // Ascending gold-silver-copper triad (D5 -> A5 -> D6 -> F#6 shimmer) when passing,
    // or calm resolved two-note bronze cadence (A4 -> E5) when below threshold.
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

      // Primary bell fundamental
      this.schedulePartial(ctx, dest, {
        type: "sine",
        freqStart: note.freq,
        freqEnd: note.freq,
        startTime: start,
        duration: note.dur,
        peakGain: note.gain,
      });

      // Metallic harmonic overtone (2.756x bell resonance)
      this.schedulePartial(ctx, dest, {
        type: "sine",
        freqStart: note.freq * 2.756,
        freqEnd: note.freq * 2.756,
        startTime: start,
        duration: note.dur * 0.42,
        peakGain: note.gain * 0.28,
      });

      // Soft octave air shimmer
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

    // Smooth anti-pop attack (3ms) + exponential metallic decay
    const attackEnd = opts.startTime + Math.min(0.004, opts.duration * 0.25);
    const stopTime = opts.startTime + opts.duration + 0.015;

    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.peakGain, attackEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    osc.connect(gain);
    gain.connect(destination);

    osc.start(opts.startTime);
    osc.stop(stopTime);
  }
}
