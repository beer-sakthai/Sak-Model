import type { HouseOfSakAgentId } from "../../types/studio";

export interface SakStageSoundProfile {
  id: HouseOfSakAgentId;
  index: number;
  label: string;
  chordName: string;
  noteLabel: string;
  /** Four-voice warm ambient harmonic pad frequencies in Hz (root, fifth/third, octave, color tone). */
  padFrequencies: readonly [number, number, number, number];
  /** Primary singing-bowl / gold-bell chime frequency in Hz. */
  chimeHz: number;
  /** Low-pass filter target cutoff in Hz for the ambient harmonic bed. */
  filterCutoffHz: number;
  /** Gentle LFO breathing rate in Hz. */
  breathHz: number;
  /** Stereo pan aligned to the stage's orbital geometry (-0.34 left .. +0.34 right). */
  stereoPan: number;
  panLabel: string;
}

export type TransitionAudioDirection = "forward" | "backward" | "cycle-complete" | "same";

export interface SakTransitionVoicePlan {
  fromProfile: SakStageSoundProfile;
  toProfile: SakStageSoundProfile;
  stepDelta: number;
  direction: TransitionAudioDirection;
  isCycleCompletion: boolean;
  glideStartHz: number;
  glideEndHz: number;
  panStart: number;
  panEnd: number;
  filterPeakHz: number;
  chimeDelaySec: number;
}

/**
 * Six bespoke D-major pentatonic / modal harmonic voicings mapped to the
 * 6-stage Sak Cycle (Dream -> Hope -> Care -> Joy -> Trust -> Growth).
 */
export const SAK_STAGE_SOUND_PROFILES: readonly SakStageSoundProfile[] = [
  {
    id: "dream",
    index: 0,
    label: "Dream",
    chordName: "D maj9",
    noteLabel: "D5",
    padFrequencies: [146.83, 220.0, 293.66, 329.63], // D3, A3, D4, E4
    chimeHz: 587.33,
    filterCutoffHz: 720,
    breathHz: 0.11,
    stereoPan: 0.0,
    panLabel: "Center",
  },
  {
    id: "hope",
    index: 1,
    label: "Hope",
    chordName: "Em9",
    noteLabel: "E5",
    padFrequencies: [164.81, 246.94, 293.66, 369.99], // E3, B3, D4, F#4
    chimeHz: 659.25,
    filterCutoffHz: 880,
    breathHz: 0.14,
    stereoPan: 0.32,
    panLabel: "Right",
  },
  {
    id: "care",
    index: 2,
    label: "Care",
    chordName: "F#m7",
    noteLabel: "F#5",
    padFrequencies: [185.0, 220.0, 277.18, 329.63], // F#3, A3, C#4, E4
    chimeHz: 739.99,
    filterCutoffHz: 640,
    breathHz: 0.09,
    stereoPan: 0.32,
    panLabel: "Right",
  },
  {
    id: "joy",
    index: 3,
    label: "Joy",
    chordName: "A6",
    noteLabel: "A5",
    padFrequencies: [220.0, 277.18, 329.63, 369.99], // A3, C#4, E4, F#4
    chimeHz: 880.0,
    filterCutoffHz: 1120,
    breathHz: 0.18,
    stereoPan: 0.0,
    panLabel: "Center",
  },
  {
    id: "trust",
    index: 4,
    label: "Trust",
    chordName: "Bm7",
    noteLabel: "B5",
    padFrequencies: [123.47, 185.0, 246.94, 293.66], // B2, F#3, B3, D4
    chimeHz: 987.77,
    filterCutoffHz: 760,
    breathHz: 0.1,
    stereoPan: -0.32,
    panLabel: "Left",
  },
  {
    id: "growth",
    index: 5,
    label: "Growth",
    chordName: "D add9",
    noteLabel: "D6",
    padFrequencies: [146.83, 220.0, 293.66, 440.0], // D3, A3, D4, A4
    chimeHz: 1174.66,
    filterCutoffHz: 1020,
    breathHz: 0.15,
    stereoPan: -0.32,
    panLabel: "Left",
  },
];

export const DEFAULT_AMBIENT_VOLUME = 0.38;

export function clampAmbientVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AMBIENT_VOLUME;
  return Math.max(0, Math.min(1, Number(value.toFixed(2))));
}

/**
 * Computes the subtle gain for the continuous 4-voice ambient harmonic pad
 * while honoring the dedicated cycle audio mute flag.
 */
export function computeAmbientPadGain(volume: number, muted: boolean): number {
  if (muted) return 0;
  const v = clampAmbientVolume(volume);
  if (v <= 0) return 0;
  return Number((v * 0.075).toFixed(5));
}

/**
 * Computes the perceptual loudness multiplier for Sak Cycle transition sound
 * feedback (harmonic glide, singing-bowl chime, and cycle-closure bloom).
 */
export function computeCycleTransitionScale(volume: number, muted: boolean): number {
  if (muted) return 0;
  const v = clampAmbientVolume(volume);
  if (v <= 0) return 0;
  return Number((Math.pow(v, 0.9) * 1.65).toFixed(3));
}

export function normalizeStageIndex(index: number): number {
  const count = SAK_STAGE_SOUND_PROFILES.length;
  if (!Number.isFinite(index)) return 0;
  return ((Math.trunc(index) % count) + count) % count;
}

export function getSakStageSoundProfile(
  stage: number | HouseOfSakAgentId
): SakStageSoundProfile {
  if (typeof stage === "number") {
    return SAK_STAGE_SOUND_PROFILES[normalizeStageIndex(stage)];
  }
  return (
    SAK_STAGE_SOUND_PROFILES.find((p) => p.id === stage) ?? SAK_STAGE_SOUND_PROFILES[0]
  );
}

/**
 * Computes the directional synthesis plan (stereo pan sweep, harmonic glide,
 * filter swell, and cycle-completion bloom) when moving between two Sak Cycle stages.
 */
export function computeTransitionVoicePlan(
  fromStage: number | HouseOfSakAgentId,
  toStage: number | HouseOfSakAgentId
): SakTransitionVoicePlan {
  const fromProfile = getSakStageSoundProfile(fromStage);
  const toProfile = getSakStageSoundProfile(toStage);
  const count = SAK_STAGE_SOUND_PROFILES.length;

  if (fromProfile.index === toProfile.index) {
    return {
      fromProfile,
      toProfile,
      stepDelta: 0,
      direction: "same",
      isCycleCompletion: false,
      glideStartHz: toProfile.chimeHz * 0.5,
      glideEndHz: toProfile.chimeHz * 0.5,
      panStart: toProfile.stereoPan,
      panEnd: toProfile.stereoPan,
      filterPeakHz: toProfile.filterCutoffHz + 160,
      chimeDelaySec: 0,
    };
  }

  const isCycleCompletion = fromProfile.index === count - 1 && toProfile.index === 0;
  let stepDelta = (toProfile.index - fromProfile.index + count) % count;
  if (stepDelta > count / 2) {
    stepDelta -= count;
  }

  const direction: TransitionAudioDirection = isCycleCompletion
    ? "cycle-complete"
    : stepDelta > 0
      ? "forward"
      : "backward";

  return {
    fromProfile,
    toProfile,
    stepDelta,
    direction,
    isCycleCompletion,
    glideStartHz: Number((fromProfile.chimeHz * 0.5).toFixed(2)),
    glideEndHz: Number((toProfile.chimeHz * 0.5).toFixed(2)),
    panStart: fromProfile.stereoPan,
    panEnd: toProfile.stereoPan,
    filterPeakHz: Math.min(1800, toProfile.filterCutoffHz + (isCycleCompletion ? 340 : 240)),
    chimeDelaySec: 0.055,
  };
}
