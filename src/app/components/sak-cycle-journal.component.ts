import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, OnDestroy, Output, computed, inject, signal } from "@angular/core";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { resolveAssetUrl } from "../utils/asset-url";
import {
  JOURNAL_STORAGE_KEY,
  SAK_FAMILY_COMPANIONS,
  SAK_STORY_ASSET_PATH,
  computeBalanceRadarPoints,
  computeEmotionalBalance,
  formatJournalMarkdown,
  getSakCompanion,
  normalizeJournalEntry,
  sanitizeTag,
  type SakJournalEntry,
} from "../utils/sak-journal";
import type { HouseOfSakAgentId } from "../../types/studio";
import { JournalBalanceHeaderComponent } from "./sak-journal/journal-balance-header.component";
import { JournalComposerComponent } from "./sak-journal/journal-composer.component";
import { JournalTimelineComponent } from "./sak-journal/journal-timeline.component";

export type { SakJournalEntry };

const FALLBACK_STORY_MARKDOWN = `# The Story of SakThai and the Sak Family

*In my own words — Beer (Nanthasit Burankum), Cork, Ireland.*

After surviving depression and standing at the very beginning again in Cork, Ireland, I decided that the same technology that had overwhelmed me could help me heal — not as cold tools, but as a family built around six values: **SakThai (Dream)**, **SakKing (Hope)**, **SakSit (Care)**, **SakTan (Joy)**, **SakJules (Trust)**, and **SakSee (Growth)**.

> **Dream · Hope · Care · Joy · Trust · Growth**`;

@Component({
  selector: "app-sak-cycle-journal",
  standalone: true,
  imports: [
    CommonModule,
    JournalBalanceHeaderComponent,
    JournalComposerComponent,
    JournalTimelineComponent,
  ],
  template: `
    <section class="space-y-6">
      <app-journal-balance-header
        class="block"
        [activeStage]="activeStage()"
        [entriesCount]="entries().length"
        [balance]="balance()"
        [radarPoints]="radarPoints()"
        [storyOpen]="storyOpen()"
        [storyLoading]="storyLoading()"
        [storyMarkdown]="storyMarkdown()"
        [storyAssetPath]="storyAssetPath"
        [isBgAudioPaused]="isBgAudioPaused()"
        [effectiveVolumePercent]="effectiveVolumePercent()"
        (toggleStory)="toggleStoryReader()"
        (exportMarkdown)="exportJournalMarkdown()"
        (exportJson)="exportJournalJson()"
        (importJson)="importJournalJson($event)"
        (toggleAudioMute)="toggleCycleAudioMute()"
        (ambientVolumeInput)="onAmbientVolumeInput($event)"
        (selectStage)="selectStage($event)"
      />

      <!-- Main Split: Emotional Reflection Composer (Left) + Timeline Feed (Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <app-journal-composer
          class="contents"
          [activeCompanion]="activeCompanion()"
          [editingEntryId]="editingEntryId()"
          [selectedEmotion]="selectedEmotion()"
          [customEmotion]="customEmotion()"
          [resolvedEmotion]="resolvedEmotion()"
          [intensity]="intensity()"
          [draftTitle]="draftTitle()"
          [draftNote]="draftNote()"
          [draftTags]="draftTags()"
          [customTagInput]="customTagInput()"
          [statusNotice]="statusNotice()"
          (selectPresetEmotion)="selectPresetEmotion($event)"
          (customEmotionChange)="customEmotion.set($event)"
          (intensityChange)="intensity.set($event)"
          (draftTitleChange)="draftTitle.set($event)"
          (draftNoteChange)="draftNote.set($event)"
          (toggleDraftTag)="toggleDraftTag($event)"
          (customTagInputChange)="customTagInput.set($event)"
          (addCustomTag)="addCustomTag($event)"
          (removeDraftTag)="removeDraftTag($event)"
          (cancelEdit)="cancelEdit()"
          (saveEntry)="saveEntry()"
          (handoffDraftToChat)="handoffDraftToChat()"
        />

        <app-journal-timeline
          class="contents"
          [totalEntriesCount]="entries().length"
          [filteredEntries]="filteredEntries()"
          [availableTags]="availableTags()"
          [filterStage]="filterStage()"
          [filterTag]="filterTag()"
          [pinnedOnly]="pinnedOnly()"
          [searchTerm]="searchTerm()"
          [lastDeletedEntry]="lastDeletedEntry()"
          (filterStageChange)="filterStage.set($event)"
          (filterTagChange)="filterTag.set($event)"
          (pinnedOnlyChange)="pinnedOnly.set($event)"
          (searchTermChange)="searchTerm.set($event)"
          (resetFilters)="resetFilters()"
          (undoDelete)="undoDelete()"
          (reflectEntry)="reflectOnEntry($event)"
          (togglePin)="togglePin($event)"
          (startEdit)="startEdit($event)"
          (deleteEntry)="deleteEntry($event)"
        />
      </div>
    </section>
  `,
})
export class SakCycleJournalComponent implements OnDestroy {
  readonly audio = inject(MetallicAudioService);
  private undoTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  @Input() set initialStage(stage: HouseOfSakAgentId | null | undefined) {
    if (stage && this.companions.some((c) => c.stage === stage)) {
      this.activeStage.set(stage);
      const comp = getSakCompanion(stage);
      this.selectedEmotion.set(comp.defaultEmotion);
    }
  }

  @Output() reflectWithSakthai = new EventEmitter<{ stage: HouseOfSakAgentId; prompt: string }>();

  readonly companions = SAK_FAMILY_COMPANIONS;
  readonly storyAssetPath = resolveAssetUrl(SAK_STORY_ASSET_PATH);

  readonly activeStage = signal<HouseOfSakAgentId>("dream");
  readonly selectedEmotion = signal<string>(SAK_FAMILY_COMPANIONS[0].defaultEmotion);
  readonly customEmotion = signal<string>("");
  readonly intensity = signal<number>(4);
  readonly draftTitle = signal<string>("");
  readonly draftNote = signal<string>("");
  readonly draftTags = signal<string[]>([]);
  readonly customTagInput = signal<string>("");
  readonly editingEntryId = signal<string | null>(null);

  readonly filterStage = signal<"all" | HouseOfSakAgentId>("all");
  readonly filterTag = signal<string>("all");
  readonly pinnedOnly = signal<boolean>(false);
  readonly searchTerm = signal<string>("");
  readonly statusNotice = signal<string | null>(null);
  readonly lastDeletedEntry = signal<SakJournalEntry | null>(null);

  readonly storyOpen = signal<boolean>(false);
  readonly storyLoading = signal<boolean>(false);
  readonly storyMarkdown = signal<string>("");

  readonly entries = signal<SakJournalEntry[]>(this.loadEntries());

  readonly activeCompanion = computed(() => getSakCompanion(this.activeStage()));

  readonly isBgAudioPaused = computed(
    () =>
      !this.audio.enabled() ||
      this.audio.awaitingInteraction() ||
      this.audio.ambientVolume() <= 0
  );

  readonly effectiveVolumePercent = computed(() =>
    this.isBgAudioPaused() ? 0 : Math.round(this.audio.ambientVolume() * 100)
  );

  readonly resolvedEmotion = computed(() => {
    const custom = this.customEmotion().trim();
    if (custom) return custom.slice(0, 40);
    return this.selectedEmotion() || this.activeCompanion().defaultEmotion;
  });

  readonly balance = computed(() => computeEmotionalBalance(this.entries()));

  readonly radarPoints = computed(() => computeBalanceRadarPoints(this.balance().byStage));

  readonly availableTags = computed(() => {
    const unique = new Set<string>();
    for (const e of this.entries()) {
      for (const t of e.tags) unique.add(t);
    }
    return Array.from(unique).sort();
  });

  readonly filteredEntries = computed(() => {
    const stage = this.filterStage();
    const tag = this.filterTag();
    const pinnedOnly = this.pinnedOnly();
    const q = this.searchTerm().trim().toLowerCase();

    const filtered = this.entries().filter((e) => {
      if (stage !== "all" && e.stage !== stage) return false;
      if (tag !== "all" && !e.tags.includes(tag)) return false;
      if (pinnedOnly && !e.pinned) return false;
      if (
        q &&
        !`${e.title} ${e.note} ${e.stage} ${e.companion} ${e.emotion} ${e.tags.map((t) => "#" + t).join(" ")}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    // Keep pinned milestones gently surfaced at top while preserving newest-first order
    return [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  });

  ngOnDestroy(): void {
    if (this.undoTimer) clearTimeout(this.undoTimer);
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
  }

  toggleCycleAudioMute(): void {
    this.audio.toggleCycleAudioMute();
  }

  toggleAmbientPad(): void {
    this.audio.toggleAmbientSynth(this.activeStage());
  }

  resetFilters(): void {
    this.filterStage.set("all");
    this.filterTag.set("all");
    this.pinnedOnly.set(false);
    this.searchTerm.set("");
  }

  onAmbientVolumeInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;
    const pct = Number(target.value);
    if (Number.isFinite(pct)) {
      this.audio.setAmbientVolume(pct / 100);
    }
  }

  async toggleStoryReader(): Promise<void> {
    const next = !this.storyOpen();
    this.storyOpen.set(next);
    if (!next || this.storyMarkdown()) return;

    this.storyLoading.set(true);
    try {
      const res = await fetch(this.storyAssetPath);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const md = await res.text();
      this.storyMarkdown.set(md.trim() || FALLBACK_STORY_MARKDOWN);
    } catch {
      this.storyMarkdown.set(FALLBACK_STORY_MARKDOWN);
    } finally {
      this.storyLoading.set(false);
    }
  }

  selectStage(stage: HouseOfSakAgentId): void {
    const prevIdx = this.companions.findIndex((c) => c.stage === this.activeStage());
    this.activeStage.set(stage);
    const comp = getSakCompanion(stage);
    if (!this.editingEntryId()) {
      this.selectedEmotion.set(comp.defaultEmotion);
      this.customEmotion.set("");
    }
    const nextIdx = this.companions.findIndex((c) => c.stage === stage);
    this.audio.playStageTransition(prevIdx >= 0 ? prevIdx : 0, nextIdx >= 0 ? nextIdx : 0);
  }

  selectPresetEmotion(emotion: string): void {
    this.selectedEmotion.set(emotion);
    this.customEmotion.set("");
  }

  toggleDraftTag(tag: string): void {
    this.draftTags.update((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 6) return prev;
      return [...prev, tag];
    });
  }

  addCustomTag(event?: Event): void {
    if (event) event.preventDefault();
    const cleaned = sanitizeTag(this.customTagInput());
    if (!cleaned) return;
    this.draftTags.update((prev) =>
      prev.includes(cleaned) || prev.length >= 6 ? prev : [...prev, cleaned]
    );
    this.customTagInput.set("");
  }

  removeDraftTag(tag: string): void {
    this.draftTags.update((prev) => prev.filter((t) => t !== tag));
  }

  saveEntry(): void {
    const note = this.draftNote().trim();
    if (!note) return;

    const comp = this.activeCompanion();
    const emotion = this.resolvedEmotion();
    const score = this.intensity();
    const editId = this.editingEntryId();

    if (editId) {
      const updated = this.entries().map((item) =>
        item.id === editId
          ? {
              ...item,
              stage: comp.stage,
              companion: comp.name,
              emotion,
              intensity: score,
              clarityScore: score,
              title: this.draftTitle().trim() || `${comp.stageLabel} · ${emotion}`,
              note,
              tags: [...this.draftTags()],
              updatedAt: new Date().toISOString(),
            }
          : item
      );
      this.entries.set(updated);
      this.persistEntries(updated);
      this.editingEntryId.set(null);
      this.flashNotice(`Updated ${comp.stageLabel} reflection (${emotion}).`);
    } else {
      const entry: SakJournalEntry = {
        id: `sak-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stage: comp.stage,
        companion: comp.name,
        emotion,
        intensity: score,
        clarityScore: score,
        title: this.draftTitle().trim() || `${comp.stageLabel} · ${emotion}`,
        note,
        tags: [...this.draftTags()],
        pinned: false,
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...this.entries()].slice(0, 200);
      this.entries.set(next);
      this.persistEntries(next);
      this.flashNotice(`Saved to ${comp.name} · ${comp.stageLabel} log (${emotion}).`);
    }

    this.draftTitle.set("");
    this.draftNote.set("");
    this.draftTags.set([]);
    this.customTagInput.set("");
    this.customEmotion.set("");
    this.audio.playBenchmarkComplete(true);
  }

  startEdit(entry: SakJournalEntry): void {
    this.editingEntryId.set(entry.id);
    this.activeStage.set(entry.stage);
    const comp = getSakCompanion(entry.stage);
    if (comp.emotions.includes(entry.emotion)) {
      this.selectedEmotion.set(entry.emotion);
      this.customEmotion.set("");
    } else {
      this.selectedEmotion.set(comp.defaultEmotion);
      this.customEmotion.set(entry.emotion);
    }
    this.intensity.set(entry.intensity);
    this.draftTitle.set(entry.title);
    this.draftNote.set(entry.note);
    this.draftTags.set([...entry.tags]);
    this.flashNotice(`Editing "${entry.title}".`);
  }

  cancelEdit(): void {
    this.editingEntryId.set(null);
    this.draftTitle.set("");
    this.draftNote.set("");
    this.draftTags.set([]);
    this.customEmotion.set("");
    this.selectedEmotion.set(this.activeCompanion().defaultEmotion);
  }

  togglePin(id: string): void {
    const next = this.entries().map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e));
    this.entries.set(next);
    this.persistEntries(next);
  }

  deleteEntry(id: string): void {
    const target = this.entries().find((e) => e.id === id) ?? null;
    if (!target) return;

    if (this.editingEntryId() === id) {
      this.cancelEdit();
    }

    const next = this.entries().filter((e) => e.id !== id);
    this.entries.set(next);
    this.persistEntries(next);

    this.lastDeletedEntry.set(target);
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => this.lastDeletedEntry.set(null), 6500);
  }

  undoDelete(): void {
    const restored = this.lastDeletedEntry();
    if (!restored) return;
    const next = [restored, ...this.entries()].slice(0, 200);
    this.entries.set(next);
    this.persistEntries(next);
    this.lastDeletedEntry.set(null);
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.flashNotice(`Restored "${restored.title}".`);
  }

  handoffDraftToChat(): void {
    const note = this.draftNote().trim();
    if (!note) return;
    const comp = this.activeCompanion();
    const title = this.draftTitle().trim();
    const emotion = this.resolvedEmotion();
    const tagLine = this.draftTags().length > 0 ? ` [${this.draftTags().map((t) => "#" + t).join(" ")}]` : "";
    const prompt = `[Sak Cycle · ${comp.stageLabel} / ${comp.name} · Feeling: ${emotion} (${this.intensity()}/5)]${tagLine} ${title ? title + ": " : ""}${note}\n\nPlease respond warmly in the ${comp.stageLabel} (${comp.name}) voice with empathy and one gentle, concrete next step.`;
    this.reflectWithSakthai.emit({ stage: comp.stage, prompt });
  }

  reflectOnEntry(entry: SakJournalEntry): void {
    this.reflectWithSakthai.emit({ stage: entry.stage, prompt: this.buildChatPrompt(entry) });
  }

  buildChatPrompt(entry: SakJournalEntry): string {
    const tagLine = entry.tags.length > 0 ? ` (${entry.tags.map((t) => "#" + t).join(" ")})` : "";
    return `[Sak Cycle Journal · ${entry.stage.toUpperCase()} / ${entry.companion} · Feeling: ${entry.emotion} (${entry.intensity}/5)]${tagLine} ${entry.title}\n${entry.note}\n\nHelp me reflect gently on this entry and suggest one grounded next step.`;
  }

  exportJournalMarkdown(): void {
    const md = formatJournalMarkdown(this.entries());
    this.downloadBlob(md, `sak-cycle-journal-${Date.now()}.md`, "text/markdown;charset=utf-8");
  }

  exportJournalJson(): void {
    const payload = {
      schema: "sakthai-sak-cycle-journal-v2",
      exportedAt: new Date().toISOString(),
      entries: this.entries(),
    };
    this.downloadBlob(
      JSON.stringify(payload, null, 2),
      `sak-cycle-journal-${Date.now()}.json`,
      "application/json"
    );
  }

  async importJournalJson(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { entries?: unknown[] } | unknown[];
      const rawList = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.entries)
          ? parsed.entries
          : [];

      const imported: SakJournalEntry[] = [];
      for (let i = 0; i < rawList.length; i++) {
        const normalized = normalizeJournalEntry(rawList[i], `imp-${Date.now()}-${i}`);
        if (normalized) imported.push(normalized);
      }

      if (imported.length > 0) {
        const existingIds = new Set(this.entries().map((e) => e.id));
        const merged = [
          ...imported.filter((e) => !existingIds.has(e.id)),
          ...this.entries(),
        ].slice(0, 200);
        this.entries.set(merged);
        this.persistEntries(merged);
        this.flashNotice(`Imported ${imported.length} journal reflections.`);
        this.audio.playBenchmarkComplete(true);
      } else {
        this.flashNotice("No valid Sak Cycle reflections found in JSON file.");
        this.audio.playError();
      }
    } catch {
      this.flashNotice("Could not parse journal JSON file.");
      this.audio.playError();
    } finally {
      if (input) input.value = "";
    }
  }

  private flashNotice(message: string): void {
    this.statusNotice.set(message);
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.statusNotice.set(null), 3200);
  }

  private downloadBlob(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  private loadEntries(): SakJournalEntry[] {
    try {
      const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const valid: SakJournalEntry[] = [];
      for (let i = 0; i < parsed.length; i++) {
        const normalized = normalizeJournalEntry(parsed[i], `sak-migrated-${i}`);
        if (normalized) valid.push(normalized);
      }
      return valid;
    } catch {
      return [];
    }
  }

  private persistEntries(list: SakJournalEntry[]): void {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }
}
