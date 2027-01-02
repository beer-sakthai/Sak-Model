import "@angular/compiler";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { MetallicAudioService, STAGE_METAL_MAP } from "../src/app/services/metallic-audio.service";
import { SAK_CYCLE_STAGES } from "../src/app/utils/sak-cycle";
import { SAK_FAMILY_COMPANIONS } from "../src/app/utils/sak-journal";
import { SAK_STAGE_SOUND_PROFILES } from "../src/app/utils/sak-ambient-synth";

interface RecordedOsc {
  type: string;
  freqSets: Array<{ value: number; time: number }>;
  freqRamps: Array<{ value: number; time: number }>;
  startedAt: number | null;
  stoppedAt: number | null;
}

interface RecordedPanner {
  panSets: Array<{ value: number; time: number }>;
  panRamps: Array<{ value: number; time: number }>;
}

function installBrowserAudioMocks(options?: {
  autoplayRejects?: boolean;
  audioCtxState?: AudioContextState;
  stored?: Record<string, string>;
}) {
  const storage = new Map<string, string>(Object.entries(options?.stored ?? {}));
  const listeners = new Map<string, Set<EventListener>>();
  const oscillators: RecordedOsc[] = [];
  const panners: RecordedPanner[] = [];
  const audioInstances: Array<{
    src: string;
    loop: boolean;
    preload: string;
    volume: number;
    paused: boolean;
    playCalls: number;
    pauseCalls: number;
  }> = [];
  let ctxClosed = false;
  let resumeCalls = 0;

  class MockAudioParam {
    sets: Array<{ value: number; time: number }> = [];
    ramps: Array<{ value: number; time: number }> = [];
    setValueAtTime(value: number, time: number) {
      this.sets.push({ value, time });
      return this;
    }
    linearRampToValueAtTime(value: number, time: number) {
      this.ramps.push({ value, time });
      return this;
    }
    exponentialRampToValueAtTime(value: number, time: number) {
      this.ramps.push({ value, time });
      return this;
    }
  }

  class MockAudioContext {
    state: AudioContextState = options?.audioCtxState ?? "running";
    currentTime = 1.0;
    destination = {};

    resume() {
      resumeCalls += 1;
      this.state = "running";
      return Promise.resolve();
    }

    close() {
      ctxClosed = true;
      this.state = "closed";
      return Promise.resolve();
    }

    createOscillator() {
      const freq = new MockAudioParam();
      const rec: RecordedOsc = {
        type: "sine",
        freqSets: freq.sets,
        freqRamps: freq.ramps,
        startedAt: null,
        stoppedAt: null,
      };
      oscillators.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: freq,
        connect() {
          return this;
        },
        start(t = 0) {
          rec.startedAt = t;
        },
        stop(t = 0) {
          rec.stoppedAt = t;
        },
      };
    }

    createBiquadFilter() {
      return {
        type: "lowpass",
        frequency: new MockAudioParam(),
        Q: new MockAudioParam(),
        connect() {
          return this;
        },
      };
    }

    createGain() {
      return {
        gain: new MockAudioParam(),
        connect() {
          return this;
        },
      };
    }

    createStereoPanner() {
      const pan = new MockAudioParam();
      panners.push({ panSets: pan.sets, panRamps: pan.ramps });
      return {
        pan,
        connect() {
          return this;
        },
      };
    }
  }

  class MockAudio {
    src: string;
    loop = false;
    preload = "auto";
    volume = 1;
    paused = true;
    playCalls = 0;
    pauseCalls = 0;
    private evts = new Map<string, Array<() => void>>();

    constructor(src: string) {
      this.src = src;
      audioInstances.push(this);
    }

    addEventListener(type: string, cb: () => void) {
      const arr = this.evts.get(type) ?? [];
      arr.push(cb);
      this.evts.set(type, arr);
    }

    play() {
      this.playCalls += 1;
      if (options?.autoplayRejects) {
        return Promise.reject(new Error("Autoplay blocked"));
      }
      this.paused = false;
      for (const cb of this.evts.get("play") ?? []) cb();
      return Promise.resolve();
    }

    pause() {
      this.pauseCalls += 1;
      this.paused = true;
      for (const cb of this.evts.get("pause") ?? []) cb();
    }
  }

  const mockWindow = {
    localStorage: {
      getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
    },
    AudioContext: MockAudioContext,
    addEventListener: (evt: string, fn: EventListener) => {
      const set = listeners.get(evt) ?? new Set<EventListener>();
      set.add(fn);
      listeners.set(evt, set);
    },
    removeEventListener: (evt: string, fn: EventListener) => {
      listeners.get(evt)?.delete(fn);
    },
    dispatchMockEvent: (evt: string, target?: { closest?: (sel: string) => unknown }) => {
      for (const fn of [...(listeners.get(evt) ?? [])]) {
        fn({ target } as unknown as Event);
      }
    },
  };

  (globalThis as Record<string, unknown>).window = mockWindow;
  (globalThis as Record<string, unknown>).Audio = MockAudio;

  return {
    storage,
    oscillators,
    panners,
    audioInstances,
    mockWindow,
    isCtxClosed: () => ctxClosed,
    getResumeCalls: () => resumeCalls,
  };
}

const originalWindow = (globalThis as Record<string, unknown>).window;
const originalAudio = (globalThis as Record<string, unknown>).Audio;

afterEach(() => {
  if (originalWindow === undefined) {
    delete (globalThis as Record<string, unknown>).window;
  } else {
    (globalThis as Record<string, unknown>).window = originalWindow;
  }
  if (originalAudio === undefined) {
    delete (globalThis as Record<string, unknown>).Audio;
  } else {
    (globalThis as Record<string, unknown>).Audio = originalAudio;
  }
});

describe("MetallicAudioService Web Audio synthesis & background loop lifecycle", () => {
  it("loads persisted preferences, handles autoplay rejection + gesture unlock, and cleans up on destroy", async () => {
    const env = installBrowserAudioMocks({
      autoplayRejects: true,
      stored: {
        sakthai_bg_music_enabled_v1: "true",
        sakthai_bg_music_volume_v1: "0.62",
        sakthai_stage_sfx_enabled_v1: "true",
      },
    });

    const svc = new MetallicAudioService();
    assert.equal(svc.enabled(), true);
    assert.equal(svc.ambientVolume(), 0.62);
    assert.equal(svc.stageSfxEnabled(), true);

    const teardown = svc.installGlobalButtonFeedback();
    await new Promise((r) => setTimeout(r, 15));

    // Autoplay rejected -> awaiting interaction with unlock listeners installed
    assert.equal(svc.awaitingInteraction(), true);
    assert.equal(svc.isPlaying(), false);
    assert.equal(env.audioInstances.length, 1);

    // Click on audio toggle button should be ignored by unlock listener
    const beforeCalls = env.audioInstances[0].playCalls;
    env.mockWindow.dispatchMockEvent("click", { closest: () => ({}) });
    assert.equal(env.audioInstances[0].playCalls, beforeCalls);

    // Click elsewhere retries play
    env.mockWindow.dispatchMockEvent("pointerdown", { closest: () => null });
    assert.equal(env.audioInstances[0].playCalls, beforeCalls + 1);

    // Mute via volume=0 and re-enable via volume=0.5
    svc.setAmbientVolume(0);
    assert.equal(svc.enabled(), false);
    assert.equal(svc.cycleAudioMuted(), true);
    assert.equal(env.storage.get("sakthai_bg_music_enabled_v1"), "false");

    svc.setAmbientVolume(0.5);
    assert.equal(svc.enabled(), true);
    assert.equal(svc.ambientVolume(), 0.5);

    svc.toggleCycleAudioMute();
    assert.equal(svc.enabled(), false);
    svc.toggleAmbientSynth("trust");
    assert.equal(svc.currentAmbientStage(), "trust");
    assert.equal(svc.enabled(), true);

    teardown();
    svc.ngOnDestroy();
    assert.equal(svc.isPlaying(), false);
  });

  it("synthesizes stereo-panned stage glides, metal overtones, Growth->Dream bloom, and throttled rotor detents", () => {
    const env = installBrowserAudioMocks({ audioCtxState: "suspended" });
    const svc = new MetallicAudioService();

    // Forward transition Dream -> Hope: 1 glide oscillator + 4 metallic chime partials = 5 oscillators
    svc.playStageTransition("dream", "hope");
    assert.equal(env.getResumeCalls(), 1);
    assert.equal(env.oscillators.length, 5);
    // Stereo panner sweeps from Center (0) to Right (0.32)
    assert.equal(env.panners[0].panSets[0].value, 0);
    assert.ok(env.panners[0].panRamps[0].value > 0);

    // Cycle-completion transition Growth -> Dream adds 4-note ascending arpeggio bloom (1 glide + 4 chime + 4 bloom = 9)
    const beforeBloom = env.oscillators.length;
    svc.playStageTransition("growth", "dream", { subtle: true });
    assert.equal(env.oscillators.length - beforeBloom, 9);

    // Same-stage transition skips glide (4 chime partials only)
    const beforeSame = env.oscillators.length;
    svc.playStageTransition("trust", "trust");
    assert.equal(env.oscillators.length - beforeSame, 4);

    // Rotor detent fires once and throttles immediate burst calls within 32ms
    const beforeDetent = env.oscillators.length;
    svc.playRotorDetent(360, 0.25);
    svc.playRotorDetent(360, 0.25);
    assert.equal(env.oscillators.length - beforeDetent, 1);

    // Turning Stage SFX off persists and silences chimes & detents
    assert.equal(svc.toggleStageSfx(), false);
    assert.equal(env.storage.get("sakthai_stage_sfx_enabled_v1"), "false");
    const countWhileOff = env.oscillators.length;
    svc.playStageTransition("hope", "care");
    svc.playStageChime("joy");
    assert.equal(env.oscillators.length, countWhileOff);

    // Turning Stage SFX back on triggers a preview chime immediately
    assert.equal(svc.toggleStageSfx(), true);
    assert.equal(env.oscillators.length - countWhileOff, 4);

    svc.ngOnDestroy();
    assert.equal(env.isCtxClosed(), true);
  });

  it("covers setEnabled, setCycleAudioMuted, setStageSfxEnabled, morphAmbientToStage, getStageProfile, and silent UI hooks", () => {
    const env = installBrowserAudioMocks({
      stored: {
        sakthai_bg_music_enabled_v1: "false",
        sakthai_bg_music_volume_v1: "0",
        sakthai_stage_sfx_enabled_v1: "false",
      },
    });

    const svc = new MetallicAudioService();
    assert.equal(svc.enabled(), false);
    assert.equal(svc.cycleAudioMuted(), true);
    assert.equal(svc.stageSfxEnabled(), false);
    assert.equal(svc.ambientVolume(), 0);

    // Enabling from volume=0 restores DEFAULT_AMBIENT_VOLUME and starts audio playback
    svc.setEnabled(true);
    assert.equal(svc.enabled(), true);
    assert.equal(svc.cycleAudioMuted(), false);
    assert.ok(svc.ambientVolume() > 0);
    assert.equal(env.audioInstances.length, 1);

    // Calling attemptPlay again while already playing hits the !audio.paused fast path
    svc.setAmbientVolume(0.45);
    assert.equal(svc.isPlaying(), true);

    // Mute and unmute via cycle audio alias + toggle() from volume=0
    svc.setCycleAudioMuted(true);
    assert.equal(svc.enabled(), false);
    assert.equal(svc.isPlaying(), false);

    svc.setAmbientVolume(0);
    assert.equal(svc.toggle(), true);
    assert.equal(svc.enabled(), true);
    assert.ok(svc.ambientVolume() > 0);

    // Explicit Stage SFX setter & profile helpers
    svc.setStageSfxEnabled(true);
    assert.equal(svc.stageSfxEnabled(), true);
    assert.equal(env.storage.get("sakthai_stage_sfx_enabled_v1"), "true");

    svc.morphAmbientToStage("joy");
    assert.equal(svc.currentAmbientStage(), "joy");
    const trustProfile = svc.getStageProfile("trust");
    assert.equal(trustProfile.id, "trust");

    // Non-stage UI cues remain safe no-ops
    assert.doesNotThrow(() => {
      svc.playClick();
      svc.playTabSwitch();
      svc.playBenchmarkComplete(true);
      svc.playBenchmarkComplete(false);
      svc.playError();
    });

    // Cover copper (care) & silver (trust) metal chime recipes directly
    const beforeChimes = env.oscillators.length;
    svc.playStageChime("care");
    svc.playStageChime("trust");
    assert.equal(env.oscillators.length - beforeChimes, 8);

    svc.ngOnDestroy();
  });

  it("handles webkitAudioContext fallback, mono output without StereoPanner, missing AudioContext, and throwing localStorage safely", () => {
    const env = installBrowserAudioMocks();
    const MonoCtor = env.mockWindow.AudioContext;
    // Remove standard AudioContext & createStereoPanner, expose webkitAudioContext instead
    const webkitOscs: number[] = [];
    class WebkitMonoAudioContext extends MonoCtor {
      override createStereoPanner = undefined as unknown as typeof MonoCtor.prototype.createStereoPanner;
      override createOscillator() {
        webkitOscs.push(1);
        return super.createOscillator();
      }
    }

    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError: private mode");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
      webkitAudioContext: WebkitMonoAudioContext,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    delete (globalThis as Record<string, unknown>).Audio;

    const svc = new MetallicAudioService();
    // Defaults cleanly when localStorage throws
    assert.equal(svc.enabled(), true);
    assert.equal(svc.stageSfxEnabled(), true);
    assert.ok(svc.ambientVolume() > 0);

    // Works cleanly with webkitAudioContext + mono fallback (no StereoPanner)
    svc.playStageTransition("dream", "care");
    assert.equal(webkitOscs.length, 5);
    svc.setEnabled(false);
    svc.setStageSfxEnabled(false);
    svc.playRotorDetent(420, 0.5);
    assert.equal(webkitOscs.length, 5);

    svc.ngOnDestroy();

    // Missing both AudioContext & webkitAudioContext degrades silently
    (globalThis as Record<string, unknown>).window = {
      localStorage: { getItem: () => null, setItem: () => {} },
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const silentSvc = new MetallicAudioService();
    assert.doesNotThrow(() => {
      silentSvc.playStageTransition("dream", "hope");
      silentSvc.playStageChime("dream");
      silentSvc.playRotorDetent(300, 0);
      silentSvc.toggle();
      silentSvc.ngOnDestroy();
    });
  });

  it("handles suspended rotor detent skip and throwing AudioContext constructor/scheduling gracefully", () => {
    installBrowserAudioMocks({ audioCtxState: "suspended" });
    const svc = new MetallicAudioService();
    // Rotor detent skips when ctx.state !== 'running' (before resume completes)
    assert.doesNotThrow(() => svc.playRotorDetent(200, -0.3));
    svc.ngOnDestroy();

    // Throwing AudioContext constructor is caught cleanly
    (globalThis as Record<string, unknown>).window = {
      localStorage: { getItem: () => null, setItem: () => {} },
      AudioContext: class BrokenAudioContext {
        constructor() {
          throw new Error("AudioContext blocked");
        }
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const brokenSvc = new MetallicAudioService();
    assert.doesNotThrow(() => {
      brokenSvc.playStageTransition("dream", "hope");
      brokenSvc.playStageChime("joy");
      brokenSvc.ngOnDestroy();
    });
  });

  it("handles unlock listener ignore/bail guards, synchronous play() throws, and throwing pause/close teardown safely", () => {
    const listeners = new Map<string, Set<EventListener>>();
    let playCallCount = 0;

    class ThrowingAudio {
      src = "";
      loop = false;
      preload = "";
      volume = 0.25;
      paused = true;
      constructor(src: string) {
        this.src = src;
      }
      play() {
        playCallCount += 1;
        throw new Error("Synchronous NotAllowedError");
      }
      pause() {
        throw new Error("Media teardown error");
      }
      addEventListener() {
        // No-op mock listener
      }
    }

    (globalThis as Record<string, unknown>).Audio = ThrowingAudio;
    (globalThis as Record<string, unknown>).window = {
      localStorage: { getItem: () => null, setItem: () => {} },
      AudioContext: class ThrowingCloseCtx {
        state = "running";
        currentTime = 0;
        destination = {};
        createOscillator() {
          throw new Error("Oscillator scheduling blocked");
        }
        createBiquadFilter() {
          return {};
        }
        createGain() {
          return {};
        }
        close() {
          throw new Error("Close failed");
        }
      },
      addEventListener(type: string, fn: EventListener) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: EventListener) {
        listeners.get(type)?.delete(fn);
      },
    };

    const svc = new MetallicAudioService();
    const teardown = svc.installGlobalButtonFeedback();
    assert.equal(svc.awaitingInteraction(), true);
    assert.equal(playCallCount, 1);

    // Click on [data-audio-toggle="true"] is skipped by unlock listener
    const clickFns = [...(listeners.get("click") ?? [])];
    assert.equal(clickFns.length, 1);
    clickFns[0]({
      target: { closest: (sel: string) => (sel === "[data-audio-toggle='true']" ? {} : null) },
    } as unknown as Event);
    assert.equal(playCallCount, 1);

    // Rotor detent & stage transition catch scheduling errors cleanly
    assert.doesNotThrow(() => {
      svc.playRotorDetent(420, 0.2);
      svc.playStageTransition("dream", "hope");
      svc.playStageChime("care");
    });

    // When disabled before next unlock event fires, unlock listener bails and detaches
    svc.enabled.set(false);
    clickFns[0]({ target: { closest: () => null } } as unknown as Event);
    assert.equal((listeners.get("click") ?? new Set()).size, 0);

    // Teardown swallows pause() and ctx.close() exceptions cleanly
    assert.doesNotThrow(() => {
      teardown();
      svc.ngOnDestroy();
    });
    assert.equal(svc.isPlaying(), false);
  });

  it("enforces 6-stage Sak Cycle contract across visual stages, journal companions, synth profiles, and audio metal triad", () => {
    assert.equal(SAK_CYCLE_STAGES.length, 6);
    assert.equal(SAK_FAMILY_COMPANIONS.length, 6);
    assert.equal(SAK_STAGE_SOUND_PROFILES.length, 6);
    assert.equal(STAGE_METAL_MAP.length, 6);

    for (let i = 0; i < 6; i += 1) {
      assert.equal(SAK_CYCLE_STAGES[i].id, SAK_FAMILY_COMPANIONS[i].stage);
      assert.equal(SAK_CYCLE_STAGES[i].id, SAK_STAGE_SOUND_PROFILES[i].id);
      assert.equal(SAK_CYCLE_STAGES[i].companion, SAK_FAMILY_COMPANIONS[i].name);
      assert.equal(
        STAGE_METAL_MAP[i],
        SAK_CYCLE_STAGES[i].metal,
        `Audio metal mismatch for stage ${SAK_CYCLE_STAGES[i].label}`
      );
    }
    // Explicitly guard the Hope silver metal alignment
    assert.equal(STAGE_METAL_MAP[1], "silver");
  });

  it("defers background MP3 instantiation before user activation and configures preload='none'", async () => {
    const env = installBrowserAudioMocks();
    const originalNavDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");

    Object.defineProperty(globalThis, "navigator", {
      value: { userActivation: { hasBeenActive: false } },
      configurable: true,
      writable: true,
    });

    try {
      const svc = new MetallicAudioService();
      const teardown = svc.installGlobalButtonFeedback();

      // No Audio element or eager MP3 download on initial render before interaction
      assert.equal(env.audioInstances.length, 0);
      assert.equal(svc.awaitingInteraction(), true);
      assert.equal(svc.isPlaying(), false);

      // First user interaction lazily creates the element with preload="none" and plays
      env.mockWindow.dispatchMockEvent("pointerdown", { closest: () => null });
      await new Promise((r) => setTimeout(r, 15));

      assert.equal(env.audioInstances.length, 1);
      assert.equal(env.audioInstances[0].preload, "none");
      assert.match(env.audioInstances[0].src, /claiming-the-crown_bfe22c05\.mp3$/);
      assert.equal(svc.isPlaying(), true);

      teardown();
      svc.ngOnDestroy();
    } finally {
      if (originalNavDescriptor) {
        Object.defineProperty(globalThis, "navigator", originalNavDescriptor);
      } else {
        delete (globalThis as Record<string, unknown>).navigator;
      }
    }
  });
});
