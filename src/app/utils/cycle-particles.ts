import {
  ORBIT_CENTER_X,
  ORBIT_CENTER_Y,
  type SakCycleFlowArc,
  type SakCycleStageDetail,
} from "./sak-cycle";

export type MetalTone = "gold" | "silver" | "copper";
export type ParticleKind = "spark" | "ember" | "diamond";

export interface CycleParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Tail start coordinate for velocity-aligned spark streaks */
  tailX: number;
  tailY: number;
  radius: number;
  color: string;
  kind: ParticleKind;
  ageSec: number;
  lifeSec: number;
  drag: number;
  swirl: number;
  rotationDeg: number;
  spinDegPerSec: number;
  opacity: number;
  scale: number;
}

export interface BurstSpawnOptions {
  /** Deterministic RNG hook (defaults to Math.random). */
  rng?: () => number;
  /** Override starting particle ID sequence. */
  nextId: () => number;
  /** Whether this transition completes the Growth -> Dream full loop. */
  isCycleBloom?: boolean;
}

export const MAX_CYCLE_PARTICLES = 76;

export const METAL_PARTICLE_PALETTES: Record<MetalTone, readonly string[]> = {
  gold: ["#FFF1C1", "#F0D37A", "#E5C158", "#D4AF37"],
  silver: ["#F5F6FA", "#ECECEF", "#D2D4DC", "#A6AAB7"],
  copper: ["#F5CFAF", "#E3A071", "#D68E5C", "#B87333"],
};

const TRI_METAL_BLOOM_PALETTE: readonly string[] = [
  "#FFF1C1",
  "#F0D37A",
  "#E5C158",
  "#ECECEF",
  "#D68E5C",
];

function pickColor(palette: readonly string[], rng: () => number): string {
  const idx = Math.min(palette.length - 1, Math.floor(rng() * palette.length));
  return palette[idx];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function computeOpacityAndScale(ageSec: number, lifeSec: number): { opacity: number; scale: number } {
  const progress = clamp(ageSec / Math.max(0.05, lifeSec), 0, 1);
  // Silky 55ms ease-in followed by graceful exponential-like decay
  const fadeIn = clamp(ageSec / 0.055, 0, 1);
  const fadeOut = Math.pow(1 - progress, 1.75);
  const opacity = Number((fadeIn * fadeOut * 0.94).toFixed(3));
  // Subtle bloom near start, gentle taper toward end
  const scale = Number((0.45 + 0.65 * Math.sin(Math.min(1, progress * 1.15) * Math.PI * 0.65) * (1 - progress * 0.35)).toFixed(3));
  return { opacity, scale };
}

function computeTailPoint(
  x: number,
  y: number,
  vx: number,
  vy: number,
  kind: ParticleKind,
  lifeRatio: number
): { tailX: number; tailY: number } {
  if (kind !== "spark") {
    return { tailX: x, tailY: y };
  }
  const speed = Math.hypot(vx, vy);
  if (speed < 4) {
    return { tailX: x, tailY: y };
  }
  const streakLen = clamp(speed * 0.052 * (1 - lifeRatio * 0.45), 2.5, 13.5);
  const ux = vx / speed;
  const uy = vy / speed;
  return {
    tailX: Number((x - ux * streakLen).toFixed(1)),
    tailY: Number((y - uy * streakLen).toFixed(1)),
  };
}

/**
 * Spawns a directional departure burst at the origin stage node, biased along
 * the initial Bezier tangent so energy visibly launches toward the destination.
 */
export function spawnDepartureBurst(
  from: SakCycleStageDetail,
  to: SakCycleStageDetail,
  arc: SakCycleFlowArc,
  options: BurstSpawnOptions
): CycleParticle[] {
  const rng = options.rng ?? Math.random;
  const tangentX = arc.ctrlX - arc.x1;
  const tangentY = arc.ctrlY - arc.y1;
  const baseAngle = Math.atan2(tangentY, tangentX);
  const count = options.isCycleBloom ? 14 : 10;
  const fromPalette = METAL_PARTICLE_PALETTES[from.metal];
  const toPalette = METAL_PARTICLE_PALETTES[to.metal];

  const particles: CycleParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    // 70% focused in a forward launch cone, 30% delicate radial halo around the rim
    const isForwardCone = i < Math.ceil(count * 0.7);
    const angle = isForwardCone
      ? baseAngle + (rng() - 0.5) * 1.15
      : (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const speed = isForwardCone ? 58 + rng() * 92 : 34 + rng() * 44;
    const spawnDist = 34 + rng() * 6;
    const startX = Number((from.cx + Math.cos(angle) * spawnDist * 0.85).toFixed(1));
    const startY = Number((from.cy + Math.sin(angle) * spawnDist * 0.85).toFixed(1));
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const kind: ParticleKind = i % 3 === 0 ? "spark" : i % 4 === 1 ? "diamond" : "ember";
    const lifeSec = 0.44 + rng() * 0.34;
    const palette = rng() < 0.65 ? fromPalette : toPalette;
    const tail = computeTailPoint(startX, startY, vx, vy, kind, 0);

    particles.push({
      id: options.nextId(),
      x: startX,
      y: startY,
      vx,
      vy,
      tailX: tail.tailX,
      tailY: tail.tailY,
      radius: kind === "ember" ? Number((1.5 + rng() * 1.8).toFixed(2)) : Number((2.2 + rng() * 1.5).toFixed(2)),
      color: pickColor(palette, rng),
      kind,
      ageSec: 0,
      lifeSec,
      drag: 3.1 + rng() * 1.4,
      swirl: (rng() - 0.5) * 24,
      rotationDeg: Number(((angle * 180) / Math.PI).toFixed(1)),
      spinDegPerSec: (rng() - 0.5) * 160,
      opacity: 0.2,
      scale: 0.65,
    });
  }
  return particles;
}

/**
 * Spawns 1-2 fine wake motes behind the traveling signal pulse along the Bezier chord.
 */
export function spawnPulseWakeParticles(
  x: number,
  y: number,
  tangentDx: number,
  tangentDy: number,
  fromMetal: MetalTone,
  toMetal: MetalTone,
  progressT: number,
  options: BurstSpawnOptions
): CycleParticle[] {
  const rng = options.rng ?? Math.random;
  const speedNorm = Math.hypot(tangentDx, tangentDy) || 1;
  const ux = tangentDx / speedNorm;
  const uy = tangentDy / speedNorm;
  // Perpendicular normal for gentle ribbon scatter
  const nx = -uy;
  const ny = ux;

  const palette =
    options.isCycleBloom && rng() < 0.35
      ? TRI_METAL_BLOOM_PALETTE
      : rng() < progressT
        ? METAL_PARTICLE_PALETTES[toMetal]
        : METAL_PARTICLE_PALETTES[fromMetal];

  const count = progressT > 0.15 && progressT < 0.85 ? 2 : 1;
  const particles: CycleParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const lateral = (rng() - 0.5) * 44;
    const backward = -(14 + rng() * 28);
    const vx = ux * backward + nx * lateral;
    const vy = uy * backward + ny * lateral;
    const px = Number((x + nx * (rng() - 0.5) * 5).toFixed(1));
    const py = Number((y + ny * (rng() - 0.5) * 5).toFixed(1));
    const kind: ParticleKind = i === 0 && rng() < 0.45 ? "spark" : "ember";
    const tail = computeTailPoint(px, py, vx, vy, kind, 0);

    particles.push({
      id: options.nextId(),
      x: px,
      y: py,
      vx,
      vy,
      tailX: tail.tailX,
      tailY: tail.tailY,
      radius: Number((1.15 + rng() * 1.35).toFixed(2)),
      color: pickColor(palette, rng),
      kind,
      ageSec: 0,
      lifeSec: 0.34 + rng() * 0.24,
      drag: 3.8 + rng() * 1.2,
      swirl: 10 * (rng() - 0.5),
      rotationDeg: Number((rng() * 360).toFixed(1)),
      spinDegPerSec: (rng() - 0.5) * 110,
      opacity: 0.22,
      scale: 0.6,
    });
  }

  return particles;
}

/**
 * Spawns a luminous horological arrival burst radiating smoothly around the
 * newly active stage node (expanded tri-metal corona on Growth -> Dream bloom).
 */
export function spawnArrivalBurst(
  target: SakCycleStageDetail,
  options: BurstSpawnOptions
): CycleParticle[] {
  const rng = options.rng ?? Math.random;
  const isBloom = Boolean(options.isCycleBloom);
  const count = isBloom ? 26 : 18;
  const palette = isBloom ? TRI_METAL_BLOOM_PALETTE : METAL_PARTICLE_PALETTES[target.metal];

  const particles: CycleParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    // Even angular distribution with subtle organic jitter so bursts never clump awkwardly
    const goldenSlice = (i / count) * Math.PI * 2;
    const angle = goldenSlice + (rng() - 0.5) * ((Math.PI * 2) / count) * 0.58;
    const speed = isBloom ? 56 + rng() * 105 : 44 + rng() * 82;
    const rimRadius = 35 + rng() * 5;
    const startX = Number((target.cx + Math.cos(angle) * rimRadius).toFixed(1));
    const startY = Number((target.cy + Math.sin(angle) * rimRadius).toFixed(1));
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const kind: ParticleKind =
      i % 3 === 0 ? "spark" : i % 5 === 0 ? "diamond" : "ember";
    const lifeSec = (isBloom ? 0.68 : 0.56) + rng() * 0.34;
    const tail = computeTailPoint(startX, startY, vx, vy, kind, 0);

    particles.push({
      id: options.nextId(),
      x: startX,
      y: startY,
      vx,
      vy,
      tailX: tail.tailX,
      tailY: tail.tailY,
      radius:
        kind === "diamond"
          ? Number((2.5 + rng() * 1.5).toFixed(2))
          : kind === "spark"
            ? Number((1.4 + rng() * 1.0).toFixed(2))
            : Number((1.4 + rng() * 2.0).toFixed(2)),
      color: pickColor(palette, rng),
      kind,
      ageSec: 0,
      lifeSec,
      drag: 2.75 + rng() * 1.35,
      swirl: isBloom ? 26 : 16,
      rotationDeg: Number(((angle * 180) / Math.PI).toFixed(1)),
      spinDegPerSec: (rng() - 0.5) * 200,
      opacity: 0.25,
      scale: 0.72,
    });
  }

  return particles;
}

/**
 * Advances all live particles by `dtSec` using smooth viscous exponential drag
 * and gentle orbital tangent swirl around the compass center, pruning expired motes.
 */
export function stepCycleParticles(
  particles: readonly CycleParticle[],
  dtSec: number
): CycleParticle[] {
  if (particles.length === 0) {
    return [];
  }
  const safeDt = clamp(Number.isFinite(dtSec) ? dtSec : 0, 0, 0.05);
  if (safeDt === 0) {
    return [...particles];
  }

  const next: CycleParticle[] = [];
  for (const p of particles) {
    const ageSec = p.ageSec + safeDt;
    if (ageSec >= p.lifeSec) {
      continue;
    }

    // Subtle clockwise orbital swirl tangential to the compass center
    const rx = p.x - ORBIT_CENTER_X;
    const ry = p.y - ORBIT_CENTER_Y;
    const rLen = Math.hypot(rx, ry) || 1;
    const swirlAx = (-ry / rLen) * p.swirl;
    const swirlAy = (rx / rLen) * p.swirl;

    const damping = Math.exp(-p.drag * safeDt);
    const vx = (p.vx + swirlAx * safeDt) * damping;
    const vy = (p.vy + swirlAy * safeDt) * damping;

    const x = Number((p.x + vx * safeDt).toFixed(1));
    const y = Number((p.y + vy * safeDt).toFixed(1));
    const lifeRatio = ageSec / p.lifeSec;
    const { opacity, scale } = computeOpacityAndScale(ageSec, p.lifeSec);
    const tail = computeTailPoint(x, y, vx, vy, p.kind, lifeRatio);

    next.push({
      ...p,
      x,
      y,
      vx,
      vy,
      tailX: tail.tailX,
      tailY: tail.tailY,
      ageSec,
      rotationDeg: Number((p.rotationDeg + p.spinDegPerSec * safeDt).toFixed(1)),
      opacity,
      scale,
    });
  }

  return next;
}

/**
 * Merges newly spawned particles into the active pool while enforcing the
 * hard cap so rapid stage switching stays locked at 60fps.
 */
export function mergeCycleParticles(
  existing: readonly CycleParticle[],
  incoming: readonly CycleParticle[],
  maxParticles = MAX_CYCLE_PARTICLES
): CycleParticle[] {
  if (incoming.length === 0) return [...existing];
  const combined = [...existing, ...incoming];
  if (combined.length <= maxParticles) {
    return combined;
  }
  // Retain the newest particles so fresh bursts always appear crisp
  return combined.slice(combined.length - maxParticles);
}

/**
 * Computes the 4-point horological star/diamond SVG polygon string centered at (x, y).
 */
export function formatDiamondPoints(x: number, y: number, radius: number, scale = 1): string {
  const outer = Number((radius * Math.max(0.25, scale)).toFixed(2));
  const inner = Number((outer * 0.36).toFixed(2));
  return [
    `${x},${(y - outer).toFixed(1)}`,
    `${(x + inner).toFixed(1)},${(y - inner).toFixed(1)}`,
    `${(x + outer).toFixed(1)},${y}`,
    `${(x + inner).toFixed(1)},${(y + inner).toFixed(1)}`,
    `${x},${(y + outer).toFixed(1)}`,
    `${(x - inner).toFixed(1)},${(y + inner).toFixed(1)}`,
    `${(x - outer).toFixed(1)},${y}`,
    `${(x - inner).toFixed(1)},${(y - inner).toFixed(1)}`,
  ].join(" ");
}
