export type DreamSeedArchetypeId =
  | "sovereign-edge"
  | "bilingual-empathy"
  | "structured-craft"
  | "civic-commons";

export type DreamInterpolationMode = "slerp" | "lerp";
export type DreamDriftRadius = 0.15 | 0.45 | 0.85;
export type DreamLatentPosture = "Focused Anchor" | "Balanced Synthesis" | "Frontier Discovery";
export type DreamNeighborRole = "Core Anchor" | "Bridge Concept" | "Frontier Seed";

export interface DreamSeedArchetype {
  id: DreamSeedArchetypeId;
  name: string;
  shortLabel: string;
  thaiLabel: string;
  cluster: string;
  x: number;
  y: number;
  /** 8D semantic embedding basis (normalized at runtime). */
  embedding: readonly number[];
}

export interface DiscoveredConceptSeed {
  id: string;
  title: string;
  thaiHint: string;
  cluster: string;
  x: number;
  y: number;
  cosineAffinityPct: number;
  role: DreamNeighborRole;
}

export interface ComputedDreamLatentReport {
  seedA: DreamSeedArchetype;
  seedB: DreamSeedArchetype;
  interpolationMode: DreamInterpolationMode;
  alpha: number;
  driftRadius: DreamDriftRadius;
  seedNumber: number;
  posture: DreamLatentPosture;
  probeX: number;
  probeY: number;
  cosineSimAPct: number;
  cosineSimBPct: number;
  geodesicAngleDeg: number;
  noveltyScorePct: number;
  coherenceScorePct: number;
  discoveredSeeds: DiscoveredConceptSeed[];
  topSeed: DiscoveredConceptSeed;
  interpolationPathD: string;
  seedBriefJson: string;
  chatPrompt: string;
}

export const DREAM_SEED_ARCHETYPES: readonly DreamSeedArchetype[] = [
  {
    id: "sovereign-edge",
    name: "Sovereign Local Edge",
    shortLabel: "Local Edge",
    thaiLabel: "อิสระไร้คีย์",
    cluster: "Zero-Key Runtime",
    x: -0.66,
    y: 0.58,
    embedding: [0.92, 0.25, 0.18, 0.1, 0.65, 0.14, 0.32, 0.2],
  },
  {
    id: "bilingual-empathy",
    name: "Bilingual Thai Empathy",
    shortLabel: "Thai Empathy",
    thaiLabel: "ภาษาไทยเข้าใจคน",
    cluster: "Cultural Fluency",
    x: 0.66,
    y: 0.56,
    embedding: [0.16, 0.94, 0.22, 0.52, 0.14, 0.78, 0.2, 0.35],
  },
  {
    id: "structured-craft",
    name: "Structured Tool Craft",
    shortLabel: "Tool Craft",
    thaiLabel: "เครื่องมือแม่นยำ",
    cluster: "Schema Precision",
    x: -0.62,
    y: -0.58,
    embedding: [0.42, 0.18, 0.95, 0.15, 0.58, 0.12, 0.84, 0.24],
  },
  {
    id: "civic-commons",
    name: "Community AI Commons",
    shortLabel: "Civic Commons",
    thaiLabel: "ปัญญาเพื่อชุมชน",
    cluster: "Open Stewardship",
    x: 0.64,
    y: -0.56,
    embedding: [0.24, 0.62, 0.28, 0.92, 0.22, 0.64, 0.25, 0.88],
  },
];

interface LatentConceptCatalogItem {
  id: string;
  title: string;
  thaiHint: string;
  cluster: string;
  x: number;
  y: number;
  embedding: readonly number[];
}

const LATENT_CONCEPT_CATALOG: readonly LatentConceptCatalogItem[] = [
  {
    id: "offline-village-tutor",
    title: "Offline Bilingual Village Tutor",
    thaiHint: "ครูคู่คิดออฟไลน์ประจำชุมชน",
    cluster: "Edge × Empathy",
    x: 0.04,
    y: 0.62,
    embedding: [0.68, 0.78, 0.22, 0.44, 0.48, 0.58, 0.28, 0.38],
  },
  {
    id: "voice-first-local-agent",
    title: "Zero-Key Thai Voice Companion",
    thaiHint: "เพื่อนคู่คิดเสียงไทยในเครื่อง",
    cluster: "Runtime × Culture",
    x: -0.22,
    y: 0.44,
    embedding: [0.76, 0.64, 0.3, 0.28, 0.52, 0.48, 0.32, 0.26],
  },
  {
    id: "deterministic-json-planner",
    title: "Deterministic Thai JSON Planner",
    thaiHint: "ตัววางแผนโครงสร้างแม่นยำ",
    cluster: "Edge × Schema",
    x: -0.68,
    y: -0.04,
    embedding: [0.74, 0.22, 0.82, 0.16, 0.68, 0.14, 0.72, 0.22],
  },
  {
    id: "sak-council-orchestrator",
    title: "House of Sak Multi-Agent Router",
    thaiHint: "เราเตอร์ประสานหกพลังสัก",
    cluster: "Synthesis Core",
    x: -0.02,
    y: -0.02,
    embedding: [0.56, 0.58, 0.62, 0.54, 0.48, 0.48, 0.52, 0.48],
  },
  {
    id: "clinic-intake-bridge",
    title: "Rural Clinic Bilingual Triage Seed",
    thaiHint: "ต้นแบบคัดกรองคลินิกท้องถิ่น",
    cluster: "Empathy × Commons",
    x: 0.66,
    y: 0.02,
    embedding: [0.22, 0.84, 0.32, 0.78, 0.22, 0.76, 0.28, 0.68],
  },
  {
    id: "open-gguf-cooperative",
    title: "Civic Open-Weights GGUF Cooperative",
    thaiHint: "สหกรณ์โมเดลเปิดเพื่อสังคม",
    cluster: "Schema × Commons",
    x: 0.02,
    y: -0.62,
    embedding: [0.38, 0.42, 0.72, 0.74, 0.46, 0.42, 0.62, 0.68],
  },
  {
    id: "dialect-preserving-memory",
    title: "Regional Thai Dialect Memory Graph",
    thaiHint: "กราฟความทรงจำภาษาถิ่น",
    cluster: "Cultural Frontier",
    x: 0.36,
    y: 0.3,
    embedding: [0.32, 0.86, 0.28, 0.64, 0.26, 0.74, 0.24, 0.54],
  },
  {
    id: "airgapped-code-guild",
    title: "Air-Gapped Local Code & Audit Guild",
    thaiHint: "สตูดิโอโค้ดปลอดภัยไร้คลาวด์",
    cluster: "Precision Frontier",
    x: -0.34,
    y: -0.36,
    embedding: [0.64, 0.24, 0.86, 0.32, 0.62, 0.22, 0.76, 0.36],
  },
];

export const DREAM_DRIFT_OPTIONS: Array<{ value: DreamDriftRadius; label: string }> = [
  { value: 0.15, label: "Focused (0.15)" },
  { value: 0.45, label: "Exploratory (0.45)" },
  { value: 0.85, label: "Divergent (0.85)" },
];

function round1(val: number): number {
  return Number(val.toFixed(1));
}

function round2(val: number): number {
  return Number(val.toFixed(2));
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function normalizeVector(vec: readonly number[]): number[] {
  const norm = Math.hypot(...vec);
  if (!Number.isFinite(norm) || norm <= 1e-9) {
    return vec.map(() => 0);
  }
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const na = normalizeVector(a);
  const nb = normalizeVector(b);
  let dot = 0;
  const len = Math.min(na.length, nb.length);
  for (let i = 0; i < len; i += 1) {
    dot += na[i] * nb[i];
  }
  return clamp(dot, -1, 1);
}

/**
 * Deterministic PRNG (Mulberry32) so conceptual seed discovery is reproducible
 * for any integer seedNumber across browser and Node test runs.
 */
function seededUnit(seed: number, channel: number): number {
  let t = ((seed * 2654435761 + channel * 1013904223) >>> 0) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Computes SLERP (spherical linear interpolation) or LERP between two unit vectors.
 */
export function interpolateEmbeddings(
  a: readonly number[],
  b: readonly number[],
  alpha: number,
  mode: DreamInterpolationMode
): number[] {
  const t = clamp(alpha, 0, 1);
  const na = normalizeVector(a);
  const nb = normalizeVector(b);

  if (mode === "lerp") {
    return normalizeVector(na.map((v, i) => v * (1 - t) + nb[i] * t));
  }

  const dot = clamp(
    na.reduce((sum, v, i) => sum + v * nb[i], 0),
    -1,
    1
  );
  const omega = Math.acos(dot);
  if (omega < 1e-4) {
    return na;
  }
  const sinOmega = Math.sin(omega);
  const wA = Math.sin((1 - t) * omega) / sinOmega;
  const wB = Math.sin(t * omega) / sinOmega;
  return normalizeVector(na.map((v, i) => v * wA + nb[i] * wB));
}

export function getDreamArchetypeById(id: DreamSeedArchetypeId): DreamSeedArchetype {
  return DREAM_SEED_ARCHETYPES.find((a) => a.id === id) ?? DREAM_SEED_ARCHETYPES[0];
}

export function classifyLatentPosture(
  noveltyScorePct: number,
  driftRadius: DreamDriftRadius
): DreamLatentPosture {
  if (driftRadius >= 0.85 || noveltyScorePct >= 34) {
    return "Frontier Discovery";
  }
  if (driftRadius <= 0.15 || noveltyScorePct < 14) {
    return "Focused Anchor";
  }
  return "Balanced Synthesis";
}

/** Maps normalized latent coordinates [-1, 1] -> SVG canvas [pad..width-pad, pad..height-pad]. */
export function latentToSvg(
  x: number,
  y: number,
  width = 360,
  height = 220,
  padX = 38,
  padY = 26
): { sx: number; sy: number } {
  const sx = padX + ((clamp(x, -1, 1) + 1) / 2) * (width - padX * 2);
  const sy = height - padY - ((clamp(y, -1, 1) + 1) / 2) * (height - padY * 2);
  return { sx: round1(sx), sy: round1(sy) };
}

export function computeDreamLatentReport(
  seedAId: DreamSeedArchetypeId,
  seedBId: DreamSeedArchetypeId,
  interpolationMode: DreamInterpolationMode,
  rawAlpha: number,
  driftRadius: DreamDriftRadius,
  seedNumber: number
): ComputedDreamLatentReport {
  const seedA = getDreamArchetypeById(seedAId);
  const seedB = getDreamArchetypeById(seedBId);
  const alpha = round2(clamp(Number.isFinite(rawAlpha) ? rawAlpha : 0.5, 0, 1));
  const safeSeed = Number.isFinite(seedNumber) ? Math.max(1, Math.trunc(seedNumber)) : 42;

  const baseVec = interpolateEmbeddings(seedA.embedding, seedB.embedding, alpha, interpolationMode);
  const perturbedVec = normalizeVector(
    baseVec.map((v, i) => {
      const noise = (seededUnit(safeSeed, i + 1) - 0.5) * 2;
      return Math.max(0.02, v + noise * driftRadius * 0.28);
    })
  );

  // Compute 2D probe position (curved geodesic bow in SLERP mode vs straight chord in LERP)
  const midX = (seedA.x + seedB.x) / 2;
  const midY = (seedA.y + seedB.y) / 2;
  const dx = seedB.x - seedA.x;
  const dy = seedB.y - seedA.y;
  const dist = Math.hypot(dx, dy) || 1;
  const bow = interpolationMode === "slerp" && seedA.id !== seedB.id ? 0.22 : 0;
  const ctrlX = clamp(midX + (-dy / dist) * bow, -0.92, 0.92);
  const ctrlY = clamp(midY + (dx / dist) * bow, -0.92, 0.92);

  const inv = 1 - alpha;
  const curveX = inv * inv * seedA.x + 2 * inv * alpha * ctrlX + alpha * alpha * seedB.x;
  const curveY = inv * inv * seedA.y + 2 * inv * alpha * ctrlY + alpha * alpha * seedB.y;

  const jitterAngle = seededUnit(safeSeed, 99) * Math.PI * 2;
  const jitterMag = driftRadius * 0.14;
  const probeX = round2(clamp(curveX + Math.cos(jitterAngle) * jitterMag, -0.92, 0.92));
  const probeY = round2(clamp(curveY + Math.sin(jitterAngle) * jitterMag, -0.92, 0.92));

  const simA = cosineSimilarity(perturbedVec, seedA.embedding);
  const simB = cosineSimilarity(perturbedVec, seedB.embedding);
  const pairDot = cosineSimilarity(seedA.embedding, seedB.embedding);
  const geodesicAngleDeg = round1((Math.acos(pairDot) * 180) / Math.PI);

  const cosineSimAPct = round1(simA * 100);
  const cosineSimBPct = round1(simB * 100);

  const balanceFactor = 1 - Math.abs(alpha - 0.5) * 2; // peaks at 1.0 when alpha = 0.5
  const noveltyScorePct = round1(
    clamp(
      (1 - Math.max(simA, simB)) * 115 +
        driftRadius * 18 +
        (interpolationMode === "slerp" ? 3.5 : 0) +
        balanceFactor * 5.2,
      4.5,
      94.0
    )
  );
  const coherenceScorePct = round1(
    clamp(
      ((simA + simB) / 2) * 104 -
        driftRadius * 11 +
        (interpolationMode === "slerp" ? 2.8 : 0),
      58.0,
      99.2
    )
  );
  const posture = classifyLatentPosture(noveltyScorePct, driftRadius);

  const ranked = LATENT_CONCEPT_CATALOG.map((item) => {
    const embSim = cosineSimilarity(perturbedVec, item.embedding);
    const spatialDist = Math.hypot(item.x - probeX, item.y - probeY);
    const spatialBonus = Math.max(0, 1 - spatialDist / 1.8) * 0.22;
    const affinity = clamp(embSim * 0.82 + spatialBonus, 0.1, 0.995);
    const cosineAffinityPct = round1(affinity * 100);
    const role: DreamNeighborRole =
      cosineAffinityPct >= 86
        ? "Core Anchor"
        : cosineAffinityPct >= 74
          ? "Bridge Concept"
          : "Frontier Seed";

    return {
      id: item.id,
      title: item.title,
      thaiHint: item.thaiHint,
      cluster: item.cluster,
      x: item.x,
      y: item.y,
      cosineAffinityPct,
      role,
    };
  })
    .sort((a, b) => b.cosineAffinityPct - a.cosineAffinityPct)
    .slice(0, 4);

  const topSeed = ranked[0];

  const svgA = latentToSvg(seedA.x, seedA.y);
  const svgCtrl = latentToSvg(ctrlX, ctrlY);
  const svgB = latentToSvg(seedB.x, seedB.y);
  const interpolationPathD =
    interpolationMode === "slerp" && seedA.id !== seedB.id
      ? `M ${svgA.sx} ${svgA.sy} Q ${svgCtrl.sx} ${svgCtrl.sy} ${svgB.sx} ${svgB.sy}`
      : `M ${svgA.sx} ${svgA.sy} L ${svgB.sx} ${svgB.sy}`;

  const seedBriefJson = JSON.stringify(
    {
      stage: "01-dream",
      companion: "SakThai",
      seed_id: `sak-seed-${safeSeed}`,
      interpolation: interpolationMode,
      alpha,
      drift_radius: driftRadius,
      seed_a: seedA.id,
      seed_b: seedB.id,
      probe_coords: [probeX, probeY],
      geodesic_deg: geodesicAngleDeg,
      novelty_pct: noveltyScorePct,
      coherence_pct: coherenceScorePct,
      top_discovered_concept: topSeed.title,
    },
    null,
    2
  );

  const chatPrompt =
    `Explore a Sak Cycle Dream-stage conceptual seed in latent space (#${safeSeed}, ${interpolationMode.toUpperCase()} α=${alpha}, drift=${driftRadius}) ` +
    `blending "${seedA.name}" (${cosineSimAPct}%) and "${seedB.name}" (${cosineSimBPct}%) — ` +
    `top discovered concept: "${topSeed.title}" (${topSeed.thaiHint}, affinity ${topSeed.cosineAffinityPct}%, posture: ${posture}). ` +
    `Propose 3 concrete Thai/English local GGUF product hypotheses and an early validation milestone.`;

  return {
    seedA,
    seedB,
    interpolationMode,
    alpha,
    driftRadius,
    seedNumber: safeSeed,
    posture,
    probeX,
    probeY,
    cosineSimAPct,
    cosineSimBPct,
    geodesicAngleDeg,
    noveltyScorePct,
    coherenceScorePct,
    discoveredSeeds: ranked,
    topSeed,
    interpolationPathD,
    seedBriefJson,
    chatPrompt,
  };
}
