import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_AMBIENT_VOLUME,
  SAK_STAGE_SOUND_PROFILES,
  clampAmbientVolume,
  computeAmbientPadGain,
  computeCycleTransitionScale,
  computeTransitionVoicePlan,
  getSakStageSoundProfile,
  normalizeStageIndex,
} from "../src/app/utils/sak-ambient-synth.ts";
import { SAK_CYCLE_STAGES } from "../src/app/utils/sak-cycle.ts";

describe("Sak Cycle ambient harmonic synthesizer model", () => {
  it("defines 6 ordered harmonic profiles aligned with Dream -> Growth stages", () => {
    assert.equal(SAK_STAGE_SOUND_PROFILES.length, 6);
    assert.deepEqual(
      SAK_STAGE_SOUND_PROFILES.map((p) => p.id),
      SAK_CYCLE_STAGES.map((s) => s.id)
    );

    for (let i = 0; i < SAK_STAGE_SOUND_PROFILES.length; i++) {
      const profile = SAK_STAGE_SOUND_PROFILES[i];
      assert.equal(profile.index, i);
      assert.equal(profile.padFrequencies.length, 4);
      assert.ok(profile.chimeHz > 500 && profile.chimeHz < 1300);
      assert.ok(profile.filterCutoffHz >= 500 && profile.filterCutoffHz <= 1500);
      assert.ok(profile.breathHz > 0.05 && profile.breathHz < 0.5);
      assert.ok(profile.stereoPan >= -0.5 && profile.stereoPan <= 0.5);
    }

    // Chime frequencies ascend monotonically across the pentatonic scale from Dream -> Growth
    for (let i = 1; i < SAK_STAGE_SOUND_PROFILES.length; i++) {
      assert.ok(
        SAK_STAGE_SOUND_PROFILES[i].chimeHz > SAK_STAGE_SOUND_PROFILES[i - 1].chimeHz
      );
    }
  });

  it("normalizes arbitrary stage indices and resolves profiles by index or stage ID", () => {
    assert.equal(normalizeStageIndex(0), 0);
    assert.equal(normalizeStageIndex(6), 0);
    assert.equal(normalizeStageIndex(-1), 5);
    assert.equal(normalizeStageIndex(Number.NaN), 0);

    assert.equal(getSakStageSoundProfile("care").id, "care");
    assert.equal(getSakStageSoundProfile(3).id, "joy");
    assert.equal(getSakStageSoundProfile(-1).id, "growth");
  });

  it("computes directional forward, backward, same, and Growth->Dream cycle-completion voice plans", () => {
    const forward = computeTransitionVoicePlan("dream", "hope");
    assert.equal(forward.direction, "forward");
    assert.equal(forward.stepDelta, 1);
    assert.equal(forward.isCycleCompletion, false);
    assert.equal(forward.panStart, 0);
    assert.ok(forward.panEnd > 0);
    assert.ok(forward.glideEndHz > forward.glideStartHz);

    const backward = computeTransitionVoicePlan("care", "hope");
    assert.equal(backward.direction, "backward");
    assert.equal(backward.stepDelta, -1);
    assert.equal(backward.isCycleCompletion, false);
    assert.ok(backward.glideEndHz < backward.glideStartHz);

    const same = computeTransitionVoicePlan("joy", "joy");
    assert.equal(same.direction, "same");
    assert.equal(same.stepDelta, 0);
    assert.equal(same.chimeDelaySec, 0);

    const loopComplete = computeTransitionVoicePlan("growth", "dream");
    assert.equal(loopComplete.direction, "cycle-complete");
    assert.equal(loopComplete.isCycleCompletion, true);
    assert.equal(loopComplete.stepDelta, 1);
    assert.ok(loopComplete.filterPeakHz > loopComplete.toProfile.filterCutoffHz);
  });

  it("clamps ambient volume and enforces mute/volume scaling for pad and transition audio", () => {
    assert.equal(clampAmbientVolume(0.5), 0.5);
    assert.equal(clampAmbientVolume(-0.4), 0);
    assert.equal(clampAmbientVolume(2.5), 1);
    assert.equal(clampAmbientVolume(Number.NaN), DEFAULT_AMBIENT_VOLUME);
    assert.equal(clampAmbientVolume(Number.POSITIVE_INFINITY), DEFAULT_AMBIENT_VOLUME);

    // Muted or zero volume always silences both ambient pad and cycle transitions
    assert.equal(computeAmbientPadGain(0.8, true), 0);
    assert.equal(computeAmbientPadGain(0, false), 0);
    assert.equal(computeCycleTransitionScale(0.8, true), 0);
    assert.equal(computeCycleTransitionScale(0, false), 0);

    // Unmuted gain & transition scale increase strictly monotonically with volume
    const lowPad = computeAmbientPadGain(0.2, false);
    const highPad = computeAmbientPadGain(0.8, false);
    assert.ok(lowPad > 0 && highPad > lowPad);

    const lowTrans = computeCycleTransitionScale(0.25, false);
    const midTrans = computeCycleTransitionScale(0.5, false);
    const maxTrans = computeCycleTransitionScale(1.0, false);
    assert.ok(lowTrans > 0 && midTrans > lowTrans && maxTrans > midTrans);
  });

  it("plays only the single looped background MP3 track with zero synthesized Web Audio sounds", () => {
    const audioAssetPath = path.resolve(
      process.cwd(),
      "public/assets/aistudio/claiming-the-crown_bfe22c05.mp3"
    );
    assert.ok(fs.existsSync(audioAssetPath), "Expected claiming-the-crown MP3 asset in public/");

    const servicePath = path.resolve(process.cwd(), "src/app/services/metallic-audio.service.ts");
    const serviceSrc = fs.readFileSync(servicePath, "utf-8");

    assert.match(serviceSrc, /\/assets\/aistudio\/claiming-the-crown_bfe22c05\.mp3/);
    assert.match(serviceSrc, /audio\.loop\s*=\s*true/);
    assert.equal(
      /\b(AudioContext|webkitAudioContext|createOscillator|createBiquadFilter)\b/.test(serviceSrc),
      false,
      "MetallicAudioService must not synthesize any extra Web Audio sounds"
    );
  });
});
