import type { HouseOfSakAgentId } from "../../types/studio";

export interface SakCycleStageDetail {
  id: HouseOfSakAgentId;
  step: string;
  index: number;
  angleDeg: number;
  label: string;
  companion: string;
  thai: string;
  subtitle: string;
  principle: string;
  essence: string;
  transitionVerb: string;
  expectedTool: string;
  toolPreview: string;
  prompt: string;
  nextHint: string;
  metal: "gold" | "silver" | "copper";
  cx: number;
  cy: number;
}

export interface SakCycleFlowArc {
  fromId: HouseOfSakAgentId;
  toId: HouseOfSakAgentId;
  x1: number;
  y1: number;
  ctrlX: number;
  ctrlY: number;
  x2: number;
  y2: number;
  d: string;
}

export interface SakCycleTransitionMeta {
  from: SakCycleStageDetail;
  to: SakCycleStageDetail;
  direction: "forward" | "backward" | "jump" | "same";
  stepDelta: number;
  narrative: string;
}

export const ORBIT_CENTER_X = 220;
export const ORBIT_CENTER_Y = 214;
export const ORBIT_RADIUS = 154;

function polarCoords(angleDeg: number): { cx: number; cy: number } {
  // 0 deg at 12 o'clock (top), progressing clockwise
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    cx: Number((ORBIT_CENTER_X + ORBIT_RADIUS * Math.cos(rad)).toFixed(1)),
    cy: Number((ORBIT_CENTER_Y + ORBIT_RADIUS * Math.sin(rad)).toFixed(1)),
  };
}

export const SAK_CYCLE_STAGES: SakCycleStageDetail[] = [
  {
    id: "dream",
    step: "01",
    index: 0,
    angleDeg: 0,
    label: "Dream",
    companion: "SakThai",
    thai: "ความฝัน",
    subtitle: "Vision Clarity & Long-Term Horizon",
    principle: "Every resilient system begins with an honest human intention worth building toward.",
    essence: "Clarify multi-year aspirations and break bold goals into concrete milestones.",
    transitionVerb: "Ignites Vision",
    expectedTool: "create_vision_milestone",
    toolPreview:
      '{"name":"create_vision_milestone","arguments":{"agent_lane":"dream","horizon_years":3}}',
    prompt:
      "I want to build an offline Thai/English edge AI workstation powered by SakThai with zero cloud keys. Outline 3 concrete milestones.",
    nextHint: "Turns bold vision into calm resilience when obstacles appear → Hope",
    metal: "gold",
    ...polarCoords(0),
  },
  {
    id: "hope",
    step: "02",
    index: 1,
    angleDeg: 60,
    label: "Hope",
    companion: "SakKing",
    thai: "ความหวัง",
    subtitle: "Resilience & Calm Reframing",
    principle: "Setbacks and benchmark dips are diagnostic signals — never final verdicts.",
    essence: "Reframe difficult moments into grounded, structured next steps without panic.",
    transitionVerb: "Steadies Momentum",
    expectedTool: "log_resilience_reflection",
    toolPreview:
      '{"name":"log_resilience_reflection","arguments":{"agent_lane":"hope","reframe":"diagnostic_signal"}}',
    prompt:
      "ผล benchmark รอบนี้ลดลงเล็กน้อย รู้สึกกังวล ช่วยวิเคราะห์มุมมองใหม่และจัดแผนทบทวนแบบใจเย็น 3 ขั้นตอน",
    nextHint: "Sustains emotional energy so endurance never becomes burnout → Care",
    metal: "silver",
    ...polarCoords(60),
  },
  {
    id: "care",
    step: "03",
    index: 2,
    angleDeg: 120,
    label: "Care",
    companion: "SakSit",
    thai: "การดูแล",
    subtitle: "Burnout Recovery & Gentle Grounding",
    principle: "Protect the builder's mind and rhythm before chasing the next sprint.",
    essence: "Schedule decompression pauses, empathetic check-ins, and sustainable pacing.",
    transitionVerb: "Restores Balance",
    expectedTool: "schedule_checkin",
    toolPreview:
      '{"name":"schedule_checkin","arguments":{"agent_lane":"care","time":"21:00","gentle_tone":true}}',
    prompt:
      "วันนี้ทำงานเขียนโค้ดติดกัน 10 ชั่วโมง รู้สึกหมดไฟมาก ช่วยแนะนำวิธีพักใจสั้นๆ พร้อมตั้งเตือนพัก 15 นาที",
    nextHint: "Restored energy makes room for gratitude and creative delight → Joy",
    metal: "copper",
    ...polarCoords(120),
  },
  {
    id: "joy",
    step: "04",
    index: 3,
    angleDeg: 180,
    label: "Joy",
    companion: "SakTan",
    thai: "ความสุข",
    subtitle: "Gratitude & Celebrated Progress",
    principle: "Honor shipped craft and small victories so momentum feels meaningful.",
    essence: "Capture wins, creative breakthroughs, and sincere appreciation along the journey.",
    transitionVerb: "Honors Progress",
    expectedTool: "record_gratitude_moment",
    toolPreview:
      '{"name":"record_gratitude_moment","arguments":{"agent_lane":"joy","tags":["release","milestone"]}}',
    prompt:
      "We just shipped our local SakThai release with passing security checks and real-time terminal telemetry. Capture a gratitude milestone note.",
    nextHint: "Shared joy deepens respectful collaboration and honest boundaries → Trust",
    metal: "gold",
    ...polarCoords(180),
  },
  {
    id: "trust",
    step: "05",
    index: 4,
    angleDeg: 240,
    label: "Trust",
    companion: "SakJules",
    thai: "ความเชื่อใจ",
    subtitle: "Trustworthiness, Boundaries & Clarity",
    principle: "Reliability is built through transparent promises, zero hidden keys, and clear scope.",
    essence: "Draft respectful boundaries, safe consent agreements, and dependable commitments.",
    transitionVerb: "Anchors Safety",
    expectedTool: "draft_boundary_agreement",
    toolPreview:
      '{"name":"draft_boundary_agreement","arguments":{"agent_lane":"trust","tone":"clear_respectful"}}',
    prompt:
      "ทีมขอเพิ่มงานด่วนก่อนวันปล่อยระบบ ช่วยร่างข้อความสื่อสารขอบเขตที่สุภาพ ชัดเจน และสร้างความไว้วางใจทั้งสองฝ่าย",
    nextHint: "Psychological safety unlocks disciplined technical mastery → Growth",
    metal: "silver",
    ...polarCoords(240),
  },
  {
    id: "growth",
    step: "06",
    index: 5,
    angleDeg: 300,
    label: "Growth",
    companion: "SakSee",
    thai: "การเติบโต",
    subtitle: "Measured Craft & Iterative Learning",
    principle: "Compound small, testable technical habits into enduring mastery.",
    essence: "Structure focused QLoRA/GGUF study sprints, eval loops, and repeatable engineering skills.",
    transitionVerb: "Compounds Mastery",
    expectedTool: "create_study_sprint",
    toolPreview:
      '{"name":"create_study_sprint","arguments":{"agent_lane":"growth","duration_minutes":45}}',
    prompt:
      "Design a concise 3-step QLoRA fine-tuning study checklist for improving Thai JSON tool-calling accuracy on a 1.5B SakThai checkpoint.",
    nextHint: "Higher mastery expands what you can envision next → Dream",
    metal: "copper",
    ...polarCoords(300),
  },
];

export function getSakStageById(id: string | null | undefined): SakCycleStageDetail {
  return SAK_CYCLE_STAGES.find((s) => s.id === id) ?? SAK_CYCLE_STAGES[0];
}

export function getNextStageIndex(currentIndex: number, delta: number, total = SAK_CYCLE_STAGES.length): number {
  const safeTotal = Math.max(1, total);
  return ((currentIndex + delta) % safeTotal + safeTotal) % safeTotal;
}

/**
 * Computes the shortest continuous rotation angle from currentAngleDeg to the target stage,
 * avoiding jarring 300-degree backward snap when wrapping from Growth (06) to Dream (01).
 */
export function computeShortestRotation(currentAngleDeg: number, targetIndex: number): number {
  const targetStage = SAK_CYCLE_STAGES[getNextStageIndex(targetIndex, 0)];
  const targetMod = targetStage.angleDeg;
  const currentMod = ((currentAngleDeg % 360) + 360) % 360;
  let diff = targetMod - currentMod;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return currentAngleDeg + diff;
}

export function computeTransitionArc(
  from: SakCycleStageDetail,
  to: SakCycleStageDetail,
  bend = 20
): SakCycleFlowArc {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const dist = Math.hypot(dx, dy) || 1;
  const pad = 40;
  const x1 = Number((from.cx + (dx / dist) * pad).toFixed(1));
  const y1 = Number((from.cy + (dy / dist) * pad).toFixed(1));
  const x2 = Number((to.cx - (dx / dist) * pad).toFixed(1));
  const y2 = Number((to.cy - (dy / dist) * pad).toFixed(1));

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const ox = mx - ORBIT_CENTER_X;
  const oy = my - ORBIT_CENTER_Y;
  const od = Math.hypot(ox, oy);

  // If chord passes directly through center (opposite nodes), bow gently using perpendicular vector
  const ctrlX = Number(
    (od > 6 ? mx + (ox / od) * bend : mx + (-dy / dist) * (bend * 1.4)).toFixed(1)
  );
  const ctrlY = Number(
    (od > 6 ? my + (oy / od) * bend : my + (dx / dist) * (bend * 1.4)).toFixed(1)
  );

  return {
    fromId: from.id,
    toId: to.id,
    x1,
    y1,
    ctrlX,
    ctrlY,
    x2,
    y2,
    d: `M ${x1} ${y1} Q ${ctrlX} ${ctrlY} ${x2} ${y2}`,
  };
}

export function computeStageArcs(stages: SakCycleStageDetail[] = SAK_CYCLE_STAGES): SakCycleFlowArc[] {
  return stages.map((from, idx) => {
    const to = stages[(idx + 1) % stages.length];
    return computeTransitionArc(from, to, 20);
  });
}

export function sampleQuadraticBezier(arc: SakCycleFlowArc, t: number): { x: number; y: number } {
  const clamped = Math.min(1, Math.max(0, t));
  const inv = 1 - clamped;
  const x = inv * inv * arc.x1 + 2 * inv * clamped * arc.ctrlX + clamped * clamped * arc.x2;
  const y = inv * inv * arc.y1 + 2 * inv * clamped * arc.ctrlY + clamped * clamped * arc.y2;
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

export function getTransitionMeta(
  fromId: HouseOfSakAgentId,
  toId: HouseOfSakAgentId
): SakCycleTransitionMeta {
  const from = getSakStageById(fromId);
  const to = getSakStageById(toId);
  const total = SAK_CYCLE_STAGES.length;
  const forwardDelta = (to.index - from.index + total) % total;

  if (forwardDelta === 0) {
    return {
      from,
      to,
      direction: "same",
      stepDelta: 0,
      narrative: `Anchored in ${to.label} (${to.thai}) — ready to transition into ${SAK_CYCLE_STAGES[(to.index + 1) % total].label}.`,
    };
  }
  if (forwardDelta === 1) {
    return {
      from,
      to,
      direction: "forward",
      stepDelta: 1,
      narrative: `${from.label} → ${to.label}: ${from.nextHint.replace(/\s*→.*$/, "")}.`,
    };
  }
  if (forwardDelta === total - 1) {
    return {
      from,
      to,
      direction: "backward",
      stepDelta: -1,
      narrative: `Stepping back from ${from.label} to revisit ${to.label} (${to.subtitle}).`,
    };
  }
  return {
    from,
    to,
    direction: "jump",
    stepDelta: forwardDelta,
    narrative: `Direct cycle shift from ${from.label} (${from.step}) to ${to.label} (${to.step}) — ${to.transitionVerb.toLowerCase()}.`,
  };
}
