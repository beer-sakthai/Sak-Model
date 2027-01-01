import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SPRING_ROTOR_CONFIG,
  computeRotorTrailArcPath,
  createSpringRotorState,
  retargetSpringRotor,
  stepSpringRotor,
} from "../src/app/utils/dial-spring";

describe("Sak Cycle dial rotor damped spring physics & kinetic trail utilities", () => {
  it("converges smoothly with delicate underdamped overshoot and settles cleanly onto target angle", () => {
    let state = createSpringRotorState(0);
    state = retargetSpringRotor(state, 120, 40);
    assert.equal(state.settled, false);

    let maxAngle = 0;
    const allDetents: number[] = [];

    for (let frame = 0; frame < 180; frame += 1) {
      const result = stepSpringRotor(state, 1 / 60, DEFAULT_SPRING_ROTOR_CONFIG);
      state = result.state;
      if (state.angle > maxAngle) maxAngle = state.angle;
      allDetents.push(...result.crossedDetents);
      if (state.settled) break;
    }

    assert.equal(state.settled, true);
    assert.equal(state.angle, 120);
    assert.equal(state.velocity, 0);
    // Gentle horological overshoot (> 120 deg, < 130 deg)
    assert.ok(maxAngle > 120 && maxAngle < 130, `Expected gentle overshoot, got ${maxAngle}`);
    // Should cross multiple 30-degree bezel detents on a 120-degree sweep
    assert.ok(allDetents.length >= 3);
  });

  it("preserves angular momentum during rapid mid-flight retargeting and stays stable across large dt spikes", () => {
    let state = createSpringRotorState(0);
    state = retargetSpringRotor(state, 60, 25);

    // Advance 6 frames so rotor has significant positive velocity
    for (let i = 0; i < 6; i += 1) {
      state = stepSpringRotor(state, 1 / 60).state;
    }
    const midFlightVelocity = state.velocity;
    assert.ok(midFlightVelocity > 100);

    // Immediately retarget to 180 deg mid-flight: velocity must be preserved, not zeroed
    const retargeted = retargetSpringRotor(state, 180, 20);
    assert.equal(retargeted.target, 180);
    assert.equal(retargeted.velocity, midFlightVelocity + 20);

    // Simulate a huge 1.5s background-tab frame spike — clamping keeps state finite & bounded
    const spiked = stepSpringRotor(retargeted, 1.5);
    assert.ok(Number.isFinite(spiked.state.angle));
    assert.ok(Number.isFinite(spiked.state.velocity));
    assert.ok(Math.abs(spiked.state.angle) < 400);
  });

  it("generates kinetic SVG trail arcs proportional to velocity and hides trail near rest", () => {
    const restTrail = computeRotorTrailArcPath(220, 214, 118, 60, 4);
    assert.equal(restTrail.opacity, 0);
    assert.equal(restTrail.path, "");

    const clockwiseTrail = computeRotorTrailArcPath(220, 214, 118, 60, 320);
    assert.ok(clockwiseTrail.opacity > 0.25);
    assert.match(clockwiseTrail.path, /^M .+ A 118 118 0 0 1 .+$/);

    const counterClockwiseTrail = computeRotorTrailArcPath(220, 214, 118, 120, -280);
    assert.ok(counterClockwiseTrail.opacity > 0.2);
    assert.match(counterClockwiseTrail.path, /^M .+ A 118 118 0 0 0 .+$/);
  });

  it("handles settled early returns, non-finite inputs, and zero/negative dt safely", () => {
    const initial = createSpringRotorState(Number.NaN);
    assert.equal(initial.angle, 0);
    assert.equal(initial.settled, true);

    const noOpSettled = stepSpringRotor(initial, 1 / 60);
    assert.equal(noOpSettled.state, initial);
    assert.deepEqual(noOpSettled.crossedDetents, []);

    const sameTarget = retargetSpringRotor(initial, 0, 0);
    assert.equal(sameTarget.settled, true);

    const moving = retargetSpringRotor(initial, 60, 0);
    assert.equal(moving.settled, false);

    const zeroDt = stepSpringRotor(moving, 0);
    assert.equal(zeroDt.state, moving);

    const nanTarget = retargetSpringRotor(moving, Number.NaN);
    assert.equal(nanTarget.target, 60);
  });
});

