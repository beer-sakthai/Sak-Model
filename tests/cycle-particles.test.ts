import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_CYCLE_PARTICLES,
  METAL_PARTICLE_PALETTES,
  formatDiamondPoints,
  mergeCycleParticles,
  spawnArrivalBurst,
  spawnDepartureBurst,
  spawnPulseWakeParticles,
  stepCycleParticles,
} from "../src/app/utils/cycle-particles";
import { SAK_CYCLE_STAGES, computeTransitionArc } from "../src/app/utils/sak-cycle";

function createSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("Sak Cycle metallic particle burst physics engine", () => {
  it("spawns directional departure bursts biased along the transition Bezier tangent", () => {
    const dream = SAK_CYCLE_STAGES[0];
    const hope = SAK_CYCLE_STAGES[1];
    const arc = computeTransitionArc(dream, hope, 22);
    let nextId = 1;

    const regular = spawnDepartureBurst(dream, hope, arc, {
      rng: createSeededRng(7),
      nextId: () => nextId++,
      isCycleBloom: false,
    });
    assert.equal(regular.length, 10);
    assert.ok(regular.some((p) => p.kind === "spark"));
    assert.ok(regular.some((p) => p.kind === "ember"));
    assert.ok(regular.some((p) => p.kind === "diamond"));
    for (const p of regular) {
      assert.ok(
        METAL_PARTICLE_PALETTES.gold.includes(p.color) ||
          METAL_PARTICLE_PALETTES.silver.includes(p.color),
        `Unexpected color ${p.color}`
      );
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      assert.ok(Number.isFinite(p.tailX) && Number.isFinite(p.tailY));
    }

    // Growth -> Dream wraparound bloom spawns more particles
    const growth = SAK_CYCLE_STAGES[5];
    const bloomArc = computeTransitionArc(growth, dream, 22);
    const bloom = spawnDepartureBurst(growth, dream, bloomArc, {
      rng: createSeededRng(11),
      nextId: () => nextId++,
      isCycleBloom: true,
    });
    assert.equal(bloom.length, 14);
  });

  it("emits smooth Bezier pulse wake particles that blend source and destination metals", () => {
    let id = 100;
    const midWake = spawnPulseWakeParticles(280, 120, 45, 32, "gold", "copper", 0.5, {
      rng: createSeededRng(19),
      nextId: () => id++,
      isCycleBloom: false,
    });
    assert.equal(midWake.length, 2);

    const edgeWake = spawnPulseWakeParticles(240, 90, 0, 0, "silver", "gold", 0.05, {
      rng: createSeededRng(23),
      nextId: () => id++,
      isCycleBloom: true,
    });
    assert.equal(edgeWake.length, 1);
    assert.ok(edgeWake[0].lifeSec > 0.3);
  });

  it("spawns radial arrival bursts and expands count + tri-metal palette on Growth->Dream bloom", () => {
    let id = 200;
    const care = SAK_CYCLE_STAGES[2];
    const standard = spawnArrivalBurst(care, {
      rng: createSeededRng(31),
      nextId: () => id++,
      isCycleBloom: false,
    });
    assert.equal(standard.length, 18);
    for (const p of standard) {
      assert.ok(METAL_PARTICLE_PALETTES.copper.includes(p.color));
    }

    const dream = SAK_CYCLE_STAGES[0];
    const bloom = spawnArrivalBurst(dream, {
      rng: createSeededRng(37),
      nextId: () => id++,
      isCycleBloom: true,
    });
    assert.equal(bloom.length, 26);
    // All particles originate around the node perimeter (~35-40px from node center)
    for (const p of bloom) {
      const dist = Math.hypot(p.x - dream.cx, p.y - dream.cy);
      assert.ok(dist >= 33 && dist <= 42, `Expected perimeter spawn near 35-40px, got ${dist}`);
    }
  });

  it("integrates viscous drag, orbital swirl, opacity decay, and self-pruning to zero", () => {
    let id = 300;
    let pool = spawnArrivalBurst(SAK_CYCLE_STAGES[3], {
      rng: createSeededRng(41),
      nextId: () => id++,
    });

    // Edge cases: empty pool and zero / non-finite dtSec
    assert.deepEqual(stepCycleParticles([], 0.016), []);
    assert.equal(stepCycleParticles(pool, 0).length, pool.length);
    assert.equal(stepCycleParticles(pool, Number.NaN).length, pool.length);

    const initialSpeed = Math.hypot(pool[0].vx, pool[0].vy);
    pool = stepCycleParticles(pool, 0.032);
    const dampedSpeed = Math.hypot(pool[0].vx, pool[0].vy);
    assert.ok(dampedSpeed < initialSpeed, "Viscous drag should decelerate particle velocity");
    assert.ok(pool[0].opacity > 0.25, "Particle should fade in smoothly");

    // Step through 1.5s of simulated time -> all particles expire cleanly
    for (let frame = 0; frame < 60; frame += 1) {
      pool = stepCycleParticles(pool, 0.03);
    }
    assert.equal(pool.length, 0, "All particles must expire cleanly so rAF loop halts at 0% idle CPU");
  });

  it("enforces MAX_CYCLE_PARTICLES cap while preserving newest bursts and formats diamond SVG polygons", () => {
    let id = 400;
    const batchA = spawnArrivalBurst(SAK_CYCLE_STAGES[0], { rng: createSeededRng(1), nextId: () => id++ });
    const batchB = spawnArrivalBurst(SAK_CYCLE_STAGES[1], { rng: createSeededRng(2), nextId: () => id++ });
    const batchC = spawnArrivalBurst(SAK_CYCLE_STAGES[2], { rng: createSeededRng(3), nextId: () => id++ });
    const batchD = spawnArrivalBurst(SAK_CYCLE_STAGES[3], { rng: createSeededRng(4), nextId: () => id++ });
    const batchE = spawnArrivalBurst(SAK_CYCLE_STAGES[4], { rng: createSeededRng(5), nextId: () => id++ });

    assert.equal(mergeCycleParticles(batchA, []).length, batchA.length);
    let pool = mergeCycleParticles(batchA, batchB);
    pool = mergeCycleParticles(pool, batchC);
    pool = mergeCycleParticles(pool, batchD);
    pool = mergeCycleParticles(pool, batchE);
    assert.equal(pool.length, MAX_CYCLE_PARTICLES);
    // Newest particle from batchE must be retained at the end
    assert.equal(pool[pool.length - 1].id, batchE[batchE.length - 1].id);

    const polygon = formatDiamondPoints(220, 214, 3, 1);
    const vertices = polygon.split(" ");
    assert.equal(vertices.length, 8, "4-point horological star diamond must have 8 vertices");
  });
});
