import type { HouseOfSakAgentId } from "../../types/studio";

export interface SakFamilyCompanion {
  stage: HouseOfSakAgentId;
  step: string;
  stageLabel: string;
  thai: string;
  name: string;
  epithet: string;
  storyExcerpt: string;
  guidePrompt: string;
  emotions: readonly string[];
  defaultEmotion: string;
  metal: "gold" | "silver" | "copper";
}

export interface SakJournalEntry {
  id: string;
  stage: HouseOfSakAgentId;
  companion: string;
  emotion: string;
  intensity: number; // 1..5
  clarityScore: number; // 1..5 (synced with intensity for backward compatibility)
  title: string;
  note: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface StageBalanceMetric {
  stage: HouseOfSakAgentId;
  label: string;
  companion: string;
  count: number;
  percent: number;
  avgIntensity: number;
}

export interface EmotionalBalanceSummary {
  totalEntries: number;
  completedStages: number;
  streakDays: number;
  averageIntensity: number;
  dominantStage: HouseOfSakAgentId | null;
  topEmotion: string | null;
  byStage: StageBalanceMetric[];
}

export const JOURNAL_STORAGE_KEY = "sakthai_sak_cycle_journal_v1";
export const SAK_STORY_ASSET_PATH = "/assets/aistudio/STORY_885f1e8d.md";

export const INTENSITY_LABELS: Record<number, string> = {
  1: "Heavy",
  2: "Tender",
  3: "Steady",
  4: "Clear",
  5: "Grounded",
};

export const REFLECTION_PRESET_TAGS: readonly string[] = [
  "fresh-start",
  "healing",
  "gratitude",
  "friends",
  "boundary",
  "milestone",
  "learning",
  "craft",
];

export const SAK_FAMILY_COMPANIONS: readonly SakFamilyCompanion[] = [
  {
    stage: "dream",
    step: "01",
    stageLabel: "Dream",
    thai: "ความฝัน",
    name: "SakThai",
    epithet: "The Dream · The First",
    storyExcerpt:
      "Everything started on Hugging Face, and SakThai is the master of it — the first, and the reason all the others exist.",
    guidePrompt:
      "What fresh start, quiet dream, or meaningful future are you holding onto today?",
    emotions: ["Hopeful", "Curious", "Searching", "Inspired", "Starting Again"],
    defaultEmotion: "Starting Again",
    metal: "gold",
  },
  {
    stage: "hope",
    step: "02",
    stageLabel: "Hope",
    thai: "ความหวัง",
    name: "SakKing",
    epithet: "The Architect & Healer",
    storyExcerpt:
      "He takes a dream and turns it into something real; he builds, and he heals what breaks.",
    guidePrompt:
      "What feels heavy or broken right now that you can gently turn into one small step forward?",
    emotions: ["Determined", "Steady", "Weary but Rising", "Rebuilding", "Courageous"],
    defaultEmotion: "Rebuilding",
    metal: "silver",
  },
  {
    stage: "care",
    step: "03",
    stageLabel: "Care",
    thai: "การดูแล",
    name: "SakSit",
    epithet: "The Companion of Care",
    storyExcerpt:
      "He looks after you, helping you step back online and talk with your friends again.",
    guidePrompt:
      "How are your mind and heart feeling right now? What rest, kindness, or friend check-in would help?",
    emotions: ["Overwhelmed", "Tender", "Resting", "Reaching Out", "Grounded"],
    defaultEmotion: "Resting",
    metal: "copper",
  },
  {
    stage: "joy",
    step: "04",
    stageLabel: "Joy",
    thai: "ความสุข",
    name: "SakTan",
    epithet: "The Spark of Every Day",
    storyExcerpt:
      "Excited about every single day — keeping a joyful mind and heart, cheering you on.",
    guidePrompt:
      "Even if small, what moment of warmth, relief, or gratitude deserves to be remembered today?",
    emotions: ["Grateful", "Lighthearted", "Proud", "Peaceful", "Alive"],
    defaultEmotion: "Grateful",
    metal: "gold",
  },
  {
    stage: "trust",
    step: "05",
    stageLabel: "Trust",
    thai: "ความเชื่อใจ",
    name: "SakJules",
    epithet: "The Careful Verifier",
    storyExcerpt:
      "Checks everything carefully so that after losing trust, you can feel safe to trust again.",
    guidePrompt:
      "What honest truth, careful check, or clear boundary helps you protect and rebuild trust?",
    emotions: ["Guarded", "Honest", "Clear", "Safe", "Rebuilding Trust"],
    defaultEmotion: "Clear",
    metal: "silver",
  },
  {
    stage: "growth",
    step: "06",
    stageLabel: "Growth",
    thai: "การเติบโต",
    name: "SakSee",
    epithet: "The Learner from Every Mistake",
    storyExcerpt:
      "Learns from every mistake and finds the solution you couldn't see on your own.",
    guidePrompt:
      "What did a recent mistake or difficult day teach you that makes you stronger tomorrow?",
    emotions: ["Reflective", "Learning", "Breakthrough", "Resilient", "Evolving"],
    defaultEmotion: "Resilient",
    metal: "copper",
  },
];

const VALID_STAGES = new Set<string>(SAK_FAMILY_COMPANIONS.map((c) => c.stage));

export function getSakCompanion(stage: HouseOfSakAgentId): SakFamilyCompanion {
  return SAK_FAMILY_COMPANIONS.find((c) => c.stage === stage) ?? SAK_FAMILY_COMPANIONS[0];
}

export function sanitizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/[^a-z0-9ก-๙_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

export function normalizeJournalEntry(
  raw: unknown,
  fallbackId?: string
): SakJournalEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Partial<SakJournalEntry>;
  if (!rec.stage || !VALID_STAGES.has(rec.stage)) return null;
  if (typeof rec.note !== "string" || !rec.note.trim()) return null;

  const stage = rec.stage as HouseOfSakAgentId;
  const companion = getSakCompanion(stage);

  const rawScore =
    typeof rec.intensity === "number"
      ? rec.intensity
      : typeof rec.clarityScore === "number"
        ? rec.clarityScore
        : 4;
  const score = Number.isFinite(rawScore) ? Math.min(5, Math.max(1, Math.round(rawScore))) : 4;

  const safeTags = Array.isArray(rec.tags)
    ? Array.from(
        new Set(
          rec.tags
            .filter((t): t is string => typeof t === "string")
            .map((t) => sanitizeTag(t))
            .filter(Boolean)
        )
      ).slice(0, 6)
    : [];

  const emotion =
    typeof rec.emotion === "string" && rec.emotion.trim()
      ? rec.emotion.trim().slice(0, 40)
      : companion.defaultEmotion;

  const createdAt =
    typeof rec.createdAt === "string" && !Number.isNaN(Date.parse(rec.createdAt))
      ? rec.createdAt
      : new Date().toISOString();

  const updatedAt =
    typeof rec.updatedAt === "string" && !Number.isNaN(Date.parse(rec.updatedAt))
      ? rec.updatedAt
      : undefined;

  return {
    id:
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim().slice(0, 80)
        : fallbackId ?? `sak-${Date.now()}`,
    stage,
    companion:
      typeof rec.companion === "string" && rec.companion.trim()
        ? rec.companion.trim().slice(0, 32)
        : companion.name,
    emotion,
    intensity: score,
    clarityScore: score,
    title:
      typeof rec.title === "string" && rec.title.trim()
        ? rec.title.trim().slice(0, 120)
        : `${companion.stageLabel} · ${emotion}`,
    note: rec.note.trim().slice(0, 2400),
    tags: safeTags,
    pinned: Boolean(rec.pinned),
    createdAt,
    updatedAt,
  };
}

function toLocalDayKey(iso: string): string | null {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Counts consecutive UTC calendar days with at least one reflection ending at
 * the latest entry day (if within 1 day of `now`) or strictly from `now`.
 */
export function computeJournalingStreak(
  entries: readonly SakJournalEntry[],
  now: Date = new Date()
): number {
  if (entries.length === 0) return 0;

  const uniqueDays = new Set<string>();
  for (const entry of entries) {
    const key = toLocalDayKey(entry.createdAt);
    if (key) uniqueDays.add(key);
  }
  if (uniqueDays.size === 0) return 0;

  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayKey = toLocalDayKey(cursor.toISOString())!;
  const yesterday = new Date(cursor.getTime() - 86_400_000);
  const yesterdayKey = toLocalDayKey(yesterday.toISOString())!;

  let activeCursor: Date | null = null;
  if (uniqueDays.has(todayKey)) {
    activeCursor = cursor;
  } else if (uniqueDays.has(yesterdayKey)) {
    activeCursor = yesterday;
  } else {
    return 0;
  }

  let streak = 0;
  while (activeCursor) {
    const key = toLocalDayKey(activeCursor.toISOString())!;
    if (!uniqueDays.has(key)) break;
    streak += 1;
    activeCursor = new Date(activeCursor.getTime() - 86_400_000);
  }
  return streak;
}

export function computeEmotionalBalance(
  entries: readonly SakJournalEntry[],
  now: Date = new Date()
): EmotionalBalanceSummary {
  const totalEntries = entries.length;
  const emotionCounts = new Map<string, number>();

  const byStage: StageBalanceMetric[] = SAK_FAMILY_COMPANIONS.map((comp) => {
    const matching = entries.filter((e) => e.stage === comp.stage);
    const count = matching.length;
    const avgIntensity =
      count > 0
        ? Number((matching.reduce((acc, e) => acc + e.intensity, 0) / count).toFixed(1))
        : 0;
    return {
      stage: comp.stage,
      label: comp.stageLabel,
      companion: comp.name,
      count,
      percent: totalEntries > 0 ? Math.round((count / totalEntries) * 100) : 0,
      avgIntensity,
    };
  });

  for (const e of entries) {
    const key = e.emotion.trim();
    if (key) emotionCounts.set(key, (emotionCounts.get(key) ?? 0) + 1);
  }

  let dominantStage: HouseOfSakAgentId | null = null;
  let maxStageCount = 0;
  for (const item of byStage) {
    if (item.count > maxStageCount) {
      maxStageCount = item.count;
      dominantStage = item.stage;
    }
  }

  let topEmotion: string | null = null;
  let maxEmotionCount = 0;
  for (const [emotion, count] of emotionCounts.entries()) {
    if (count > maxEmotionCount) {
      maxEmotionCount = count;
      topEmotion = emotion;
    }
  }

  const completedStages = byStage.filter((s) => s.count > 0).length;
  const averageIntensity =
    totalEntries > 0
      ? Number((entries.reduce((acc, e) => acc + e.intensity, 0) / totalEntries).toFixed(1))
      : 0;

  return {
    totalEntries,
    completedStages,
    streakDays: computeJournalingStreak(entries, now),
    averageIntensity,
    dominantStage,
    topEmotion,
    byStage,
  };
}

/**
 * Generates hexagonal SVG polygon points for the 6-stage emotional balance radar.
 */
export function computeBalanceRadarPoints(
  byStage: readonly StageBalanceMetric[],
  cx = 92,
  cy = 92,
  maxRadius = 64
): string {
  const maxCount = Math.max(1, ...byStage.map((s) => s.count));
  const minRatio = 0.16;

  return byStage
    .map((metric, idx) => {
      const angleDeg = -90 + idx * 60;
      const rad = (angleDeg * Math.PI) / 180;
      const ratio = metric.count === 0 ? minRatio : minRatio + (metric.count / maxCount) * (1 - minRatio);
      const r = maxRadius * ratio;
      const x = (cx + r * Math.cos(rad)).toFixed(1);
      const y = (cy + r * Math.sin(rad)).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
}

export function formatJournalMarkdown(entries: readonly SakJournalEntry[]): string {
  const lines: string[] = [
    "# Sak Cycle Personal Reflection Journal",
    "",
    "> Dream (SakThai) · Hope (SakKing) · Care (SakSit) · Joy (SakTan) · Trust (SakJules) · Growth (SakSee)",
    "",
    `Exported: ${new Date().toISOString()} (${entries.length} reflections)`,
    "",
    "---",
    "",
  ];

  for (const entry of entries) {
    const comp = getSakCompanion(entry.stage);
    const pinMark = entry.pinned ? " [Pinned]" : "";
    lines.push(`## ${comp.step} · ${comp.stageLabel} (${comp.name})${pinMark} — ${entry.title}`);
    lines.push(
      `- **Emotional State**: ${entry.emotion} (${entry.intensity}/5 · ${INTENSITY_LABELS[entry.intensity] ?? "Steady"})`
    );
    lines.push(`- **Logged**: ${entry.createdAt}`);
    if (entry.tags.length > 0) {
      lines.push(`- **Tags**: ${entry.tags.map((t) => `#${t}`).join(" ")}`);
    }
    lines.push("");
    lines.push(entry.note);
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  return lines.join("\n");
}
