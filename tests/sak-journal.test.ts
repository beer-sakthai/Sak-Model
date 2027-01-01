import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SAK_FAMILY_COMPANIONS,
  SAK_STORY_ASSET_PATH,
  computeBalanceRadarPoints,
  computeEmotionalBalance,
  computeJournalingStreak,
  formatJournalMarkdown,
  getSakCompanion,
  normalizeJournalEntry,
  sanitizeTag,
  type SakJournalEntry,
} from "../src/app/utils/sak-journal.ts";

describe("Sak Family personal reflection & emotional state journal utilities", () => {
  it("maps all 6 Sak Family companions accurately to the 6 Sak Cycle stages", () => {
    assert.equal(SAK_FAMILY_COMPANIONS.length, 6);
    assert.deepEqual(
      SAK_FAMILY_COMPANIONS.map((c) => `${c.stage}:${c.name}`),
      [
        "dream:SakThai",
        "hope:SakKing",
        "care:SakSit",
        "joy:SakTan",
        "trust:SakJules",
        "growth:SakSee",
      ]
    );
    assert.equal(SAK_STORY_ASSET_PATH, "/assets/aistudio/STORY_885f1e8d.md");

    for (const comp of SAK_FAMILY_COMPANIONS) {
      assert.ok(comp.emotions.length >= 4);
      assert.ok(comp.emotions.includes(comp.defaultEmotion));
      assert.equal(getSakCompanion(comp.stage).name, comp.name);
    }
  });

  it("migrates legacy journal entries and rejects invalid payloads safely", () => {
    assert.equal(normalizeJournalEntry(null), null);
    assert.equal(normalizeJournalEntry({ stage: "invalid", note: "hello" }), null);
    assert.equal(normalizeJournalEntry({ stage: "care", note: "   " }), null);

    // Legacy v1 entry without companion/emotion/intensity/pinned fields
    const migrated = normalizeJournalEntry(
      {
        id: "legacy-1",
        stage: "hope",
        title: "Starting fresh",
        note: "Taking one small step today.",
        tags: ["#Fresh-Start!", "healing", "healing"],
        clarityScore: 5,
        createdAt: "2026-12-28T10:00:00.000Z",
      },
      "fallback-id"
    );

    assert.ok(migrated);
    assert.equal(migrated.companion, "SakKing");
    assert.equal(migrated.emotion, "Rebuilding");
    assert.equal(migrated.intensity, 5);
    assert.equal(migrated.clarityScore, 5);
    assert.equal(migrated.pinned, false);
    assert.deepEqual(migrated.tags, ["fresh-start", "healing"]);
    assert.equal(sanitizeTag("  #ความหวัง!! "), "ความหวัง");
  });

  it("computes journaling streaks, emotional balance, and 6-vertex radar coordinates", () => {
    const now = new Date("2026-12-28T18:00:00.000Z");
    const sampleEntries: SakJournalEntry[] = [
      normalizeJournalEntry({
        id: "e1",
        stage: "dream",
        emotion: "Starting Again",
        intensity: 4,
        note: "Writing down my new path.",
        createdAt: "2026-12-28T09:00:00.000Z",
      })!,
      normalizeJournalEntry({
        id: "e2",
        stage: "care",
        emotion: "Reaching Out",
        intensity: 3,
        note: "Messaged a friend today.",
        createdAt: "2026-12-27T14:00:00.000Z",
      })!,
      normalizeJournalEntry({
        id: "e3",
        stage: "dream",
        emotion: "Starting Again",
        intensity: 5,
        note: "Built a small piece of SakThai.",
        createdAt: "2026-12-26T11:00:00.000Z",
      })!,
    ];

    assert.equal(computeJournalingStreak(sampleEntries, now), 3);

    const balance = computeEmotionalBalance(sampleEntries, now);
    assert.equal(balance.totalEntries, 3);
    assert.equal(balance.completedStages, 2);
    assert.equal(balance.streakDays, 3);
    assert.equal(balance.dominantStage, "dream");
    assert.equal(balance.topEmotion, "Starting Again");
    assert.equal(balance.averageIntensity, 4);

    const radar = computeBalanceRadarPoints(balance.byStage);
    const vertices = radar.split(" ");
    assert.equal(vertices.length, 6);
    for (const v of vertices) {
      const [x, y] = v.split(",").map(Number);
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
    }
  });

  it("exports human-readable Markdown diary with Sak Family companion metadata", () => {
    const entry = normalizeJournalEntry({
      id: "md-1",
      stage: "trust",
      emotion: "Rebuilding Trust",
      intensity: 4,
      title: "Careful check",
      note: "Verified every step slowly with SakJules.",
      tags: ["boundary"],
      pinned: true,
      createdAt: "2026-12-28T12:00:00.000Z",
    })!;

    const md = formatJournalMarkdown([entry]);
    assert.match(md, /# Sak Cycle Personal Reflection Journal/);
    assert.match(md, /05 · Trust \(SakJules\) \[Pinned\] — Careful check/);
    assert.match(md, /Rebuilding Trust \(4\/5 · Clear\)/);
    assert.match(md, /#boundary/);

    // Unpinned entry with no tags omits [Pinned] and Tags line
    const plain = normalizeJournalEntry({
      id: "md-2",
      stage: "growth",
      note: "Steady daily practice.",
      createdAt: "2026-12-28T13:00:00.000Z",
    })!;
    const plainMd = formatJournalMarkdown([plain]);
    assert.doesNotMatch(plainMd, /\[Pinned\]/);
    assert.doesNotMatch(plainMd, /\*\*Tags\*\*:/);
  });

  it("handles yesterday-anchored streaks, broken streaks, corrupt timestamps, empty balance, and field clamping", () => {
    const now = new Date("2026-12-28T18:00:00.000Z");

    // Empty journal -> 0 streak & zeroed balance summary
    assert.equal(computeJournalingStreak([], now), 0);
    const emptyBalance = computeEmotionalBalance([], now);
    assert.equal(emptyBalance.totalEntries, 0);
    assert.equal(emptyBalance.completedStages, 0);
    assert.equal(emptyBalance.dominantStage, null);
    assert.equal(emptyBalance.topEmotion, null);
    assert.equal(emptyBalance.averageIntensity, 0);

    // Corrupt ISO timestamp entries -> streak 0
    const corruptEntries = [
      {
        ...normalizeJournalEntry({ stage: "dream", note: "test" })!,
        createdAt: "not-a-timestamp",
      },
    ];
    assert.equal(computeJournalingStreak(corruptEntries, now), 0);

    // Yesterday-anchored 2-day streak (no entry today, entries on 27th & 26th)
    const yesterdayEntries: SakJournalEntry[] = [
      normalizeJournalEntry({
        id: "y1",
        stage: "hope",
        note: "Yesterday entry",
        createdAt: "2026-12-27T20:00:00.000Z",
      })!,
      normalizeJournalEntry({
        id: "y2",
        stage: "care",
        note: "Two days ago entry",
        createdAt: "2026-12-26T08:00:00.000Z",
      })!,
    ];
    assert.equal(computeJournalingStreak(yesterdayEntries, now), 2);

    // Broken streak (>1 day gap: latest entry 3 days ago) -> 0
    const staleEntries: SakJournalEntry[] = [
      normalizeJournalEntry({
        id: "old-1",
        stage: "joy",
        note: "Older entry",
        createdAt: "2026-12-25T10:00:00.000Z",
      })!,
    ];
    assert.equal(computeJournalingStreak(staleEntries, now), 0);

    // Clamping oversized id/companion/emotion/title/note, invalid numbers, >6 tags, and valid updatedAt
    const clamped = normalizeJournalEntry({
      id: "x".repeat(120),
      stage: "growth",
      companion: "SakSee".repeat(10),
      emotion: "E".repeat(60),
      intensity: Number.NaN,
      title: "T".repeat(200),
      note: "N".repeat(3000),
      tags: ["t1", "t2", "t3", "t4", "t5", "t6", "t7", 123 as unknown as string],
      createdAt: "invalid-date",
      updatedAt: "2026-12-28T15:30:00.000Z",
    });
    assert.ok(clamped);
    assert.equal(clamped.id.length, 80);
    assert.equal(clamped.companion.length, 32);
    assert.equal(clamped.emotion.length, 40);
    assert.equal(clamped.intensity, 4);
    assert.equal(clamped.title.length, 120);
    assert.equal(clamped.note.length, 2400);
    assert.equal(clamped.tags.length, 6);
    assert.equal(clamped.updatedAt, "2026-12-28T15:30:00.000Z");
    assert.ok(!Number.isNaN(Date.parse(clamped.createdAt)));
  });
});
