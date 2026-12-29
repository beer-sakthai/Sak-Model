import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { SAK_CYCLE_FLOW_STAGES } from "./sak-cycle-flow.component";
import { MetallicAudioService } from "../services/metallic-audio.service";
import type { HouseOfSakAgentId } from "../../types/studio";

export interface SakJournalEntry {
  id: string;
  stage: HouseOfSakAgentId;
  title: string;
  note: string;
  tags: string[];
  clarityScore: number; // 1..5
  createdAt: string;
}

const JOURNAL_STORAGE_KEY = "sakthai_sak_cycle_journal_v1";

const DEVELOPER_PRESET_TAGS = [
  "gguf",
  "qlora",
  "benchmark",
  "tool-call",
  "architecture",
  "burnout-care",
  "milestone",
  "boundary",
];

const STAGE_GUIDES: Record<HouseOfSakAgentId, string> = {
  dream: "What bold milestone or long-term system are you building toward this year?",
  hope: "Which recent setback or dipped metric can you reframe as a calm diagnostic signal?",
  care: "What rest boundary, breathing pause, or gentle check-in do you need right now?",
  joy: "What shipped craft, small win, or moment of gratitude deserves to be remembered today?",
  trust: "Which clear scope boundary or honest promise will strengthen trust with your team?",
  growth: "What single focused technical habit or 45-minute study sprint will compound your craft?",
};

@Component({
  selector: "app-sak-cycle-journal",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="space-y-6">
      <!-- Header & 6-Stage Completion Progress -->
      <div class="atelier-panel atelier-card-gold rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1">
            <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
              House of Sak · Personal Reflection &amp; Builder Rhythm
            </p>
            <h2 class="font-display text-2xl font-semibold text-[#ECECEF]">
              Interactive <span class="text-[var(--accent-bright)]">Sak Cycle Journal</span>
            </h2>
            <p class="text-xs sm:text-sm text-[#9EA0AA] max-w-2xl">
              Capture structured notes across Dream, Hope, Care, Joy, Trust, and Growth. Saved locally in your browser with one-click JSON export/import so you can carry your reflections across devices with zero cloud accounts.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="exportJournalJson()"
              [disabled]="entries().length === 0"
              class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export JSON
            </button>
            <label
              class="px-3.5 py-2 text-xs font-medium text-[#C0C2C9] bg-[#101014] border border-[#26262C] hover:border-[var(--accent-secondary)] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Import JSON
              <input
                type="file"
                accept="application/json,.json"
                (change)="importJournalJson($event)"
                class="sr-only"
              />
            </label>
          </div>
        </div>

        <!-- 6-Stage Cycle Completion Tracker -->
        <div class="space-y-2.5 pt-4 border-t border-[#222228]">
          <div class="flex items-center justify-between text-xs font-mono">
            <span class="text-[#C0C2C9]">Sak Cycle Coverage</span>
            <span class="text-[var(--accent-bright)] tabular-nums">
              {{ completedStagesCount() }} / 6 Stages Logged ({{ entries().length }} total entries)
            </span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            @for (st of stages; track st.id) {
              <button
                type="button"
                data-sound="stage"
                (click)="selectStage(st.id)"
                [class]="
                  activeStage() === st.id
                    ? 'p-2.5 text-left rounded-lg bg-[#1A160B] border border-[var(--accent)] cursor-pointer transition-colors'
                    : hasEntryForStage(st.id)
                      ? 'p-2.5 text-left rounded-lg bg-[#131318] border border-[#4D3D1A] hover:border-[var(--accent)] cursor-pointer transition-colors'
                      : 'p-2.5 text-left rounded-lg bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] cursor-pointer transition-colors'
                "
              >
                <div class="flex items-center justify-between text-[11px] font-mono">
                  <span class="text-[var(--accent-bright)]">{{ st.step }}</span>
                  <span [class]="hasEntryForStage(st.id) ? 'text-[var(--accent-bright)]' : 'text-[#565863]'">
                    {{ stageCount(st.id) > 0 ? stageCount(st.id) + ' logged' : 'open' }}
                  </span>
                </div>
                <p class="font-display text-sm font-semibold text-[#ECECEF] mt-0.5">{{ st.label }}</p>
                <p class="text-[10px] text-[#8E919B]">{{ st.thai }}</p>
              </button>
            }
          </div>
        </div>
      </div>

      <!-- Main Split: Reflection Composer (Left) + Timeline Feed (Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Composer -->
        <form
          (ngSubmit)="saveEntry()"
          class="lg:col-span-5 atelier-panel rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div class="flex items-center justify-between gap-2 pb-3 border-b border-[#222228]">
            <div>
              <p class="text-[11px] font-mono uppercase tracking-wider text-[var(--accent-secondary)]">
                Stage {{ activeStageMeta().step }} · {{ activeStageMeta().thai }}
              </p>
              <h3 class="font-display text-xl font-semibold text-[var(--accent-bright)]">
                {{ activeStageMeta().label }} Reflection
              </h3>
            </div>
            <span class="text-[11px] font-mono text-[#8E919B]">Local Storage</span>
          </div>

          <p class="text-xs text-[#B5B7C0] leading-relaxed px-3.5 py-2.5 rounded-lg bg-[#0A0A0D] border border-[#24242C]">
            {{ stageGuide() }}
          </p>

          <div class="space-y-1.5">
            <label class="block text-xs font-medium text-[#C0C2C9]">Headline</label>
            <input
              type="text"
              name="journalTitle"
              [ngModel]="draftTitle()"
              (ngModelChange)="draftTitle.set($event)"
              placeholder="Short title for this stage note..."
              class="w-full px-3.5 py-2.5 text-sm bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
            />
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-medium text-[#C0C2C9]">Reflection Note (Thai or English)</label>
            <textarea
              rows="4"
              name="journalNote"
              [ngModel]="draftNote()"
              (ngModelChange)="draftNote.set($event)"
              placeholder="Write your honest reflection, boundary, gratitude moment, or next milestone..."
              class="w-full px-3.5 py-2.5 text-sm bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78] resize-none"
            ></textarea>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <label class="font-medium text-[#C0C2C9]">Developer Tags</label>
              <span class="font-mono text-[11px] text-[#8E919B] tabular-nums">{{ draftTags().length }} / 6</span>
            </div>

            <div class="flex flex-wrap gap-1.5">
              @for (tag of presetTags; track tag) {
                <button
                  type="button"
                  (click)="toggleDraftTag(tag)"
                  [class]="
                    draftTags().includes(tag)
                      ? 'px-2 py-1 text-[11px] font-mono rounded bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer'
                      : 'px-2 py-1 text-[11px] font-mono rounded bg-[#0C0C0F] border border-[#24242C] text-[#8E919B] hover:text-[#ECECEF] hover:border-[#3A3A44] cursor-pointer'
                  "
                >
                  #{{ tag }}
                </button>
              }
            </div>

            <div class="flex gap-2">
              <input
                type="text"
                name="customJournalTag"
                [ngModel]="customTagInput()"
                (ngModelChange)="customTagInput.set($event)"
                (keydown.enter)="addCustomTag($event)"
                placeholder="Add custom tag (e.g. v9-eval)..."
                class="flex-1 px-3 py-1.5 text-xs font-mono bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-md text-[#ECECEF] placeholder-[#6B6E78]"
              />
              <button
                type="button"
                (click)="addCustomTag()"
                class="px-3 py-1.5 text-xs font-mono text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-md cursor-pointer shrink-0"
              >
                + Tag
              </button>
            </div>

            @if (draftTags().length > 0) {
              <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                @for (t of draftTags(); track t) {
                  <button
                    type="button"
                    (click)="removeDraftTag(t)"
                    class="px-2 py-0.5 text-[11px] font-mono rounded bg-[#14110B] border border-[#4D3D1A] text-[var(--accent-bright)] hover:border-[var(--accent-secondary)] cursor-pointer"
                    title="Remove tag"
                  >
                    #{{ t }} ×
                  </button>
                }
              </div>
            }
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="text-[#A0A3AE]">Clarity &amp; Calmness Level</span>
              <span class="font-mono text-[var(--accent-bright)] tabular-nums">{{ clarityScore() }} / 5</span>
            </div>
            <div class="grid grid-cols-5 gap-1.5">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <button
                  type="button"
                  (click)="clarityScore.set(n)"
                  [class]="
                    clarityScore() === n
                      ? 'py-1.5 text-xs font-mono font-semibold rounded-md bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer'
                      : 'py-1.5 text-xs font-mono rounded-md bg-[#0C0C0F] border border-[#24242C] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                  "
                >
                  {{ n }}
                </button>
              }
            </div>
          </div>

          @if (statusNotice()) {
            <p class="text-xs font-mono text-[var(--accent-secondary)]">{{ statusNotice() }}</p>
          }

          <div class="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              [disabled]="!draftNote().trim()"
              class="gold-btn flex-1 px-4 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-45"
            >
              Save to {{ activeStageMeta().label }} Log
            </button>
            <button
              type="button"
              (click)="handoffDraftToChat()"
              [disabled]="!draftNote().trim()"
              class="px-3.5 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Reflect in Chat →
            </button>
          </div>
        </form>

        <!-- Saved Journal Feed -->
        <div class="lg:col-span-7 atelier-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#222228]">
            <h3 class="text-sm font-semibold text-[#ECECEF]">
              Saved Reflections ({{ filteredEntries().length }})
            </h3>

            <div class="flex flex-wrap items-center gap-2">
              <select
                [ngModel]="filterStage()"
                (ngModelChange)="filterStage.set($event)"
                name="journalFilterStage"
                class="px-2.5 py-1.5 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-md text-[#ECECEF]"
              >
                <option value="all">All 6 Stages</option>
                @for (st of stages; track st.id) {
                  <option [value]="st.id">{{ st.step }} · {{ st.label }}</option>
                }
              </select>
              @if (availableTags().length > 0) {
                <select
                  [ngModel]="filterTag()"
                  (ngModelChange)="filterTag.set($event)"
                  name="journalFilterTag"
                  class="px-2.5 py-1.5 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-md text-[var(--accent-bright)]"
                >
                  <option value="all">All Tags</option>
                  @for (tg of availableTags(); track tg) {
                    <option [value]="tg">#{{ tg }}</option>
                  }
                </select>
              }
              <input
                type="search"
                [ngModel]="searchTerm()"
                (ngModelChange)="searchTerm.set($event)"
                name="journalSearch"
                placeholder="Search notes or #tags..."
                class="px-3 py-1.5 text-xs bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-md text-[#ECECEF] placeholder-[#6B6E78] w-40 sm:w-48"
              />
            </div>
          </div>

          @if (filteredEntries().length === 0) {
            <div class="py-12 text-center space-y-2">
              <p class="font-display text-lg text-[var(--accent-bright)]">No reflections logged yet</p>
              <p class="text-xs text-[#8E919B] max-w-md mx-auto">
                Start with any stage on the left — Dream, Hope, Care, Joy, Trust, or Growth — tag your note, or send a reflection straight to SakThai Chat.
              </p>
            </div>
          } @else {
            <div class="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              @for (entry of filteredEntries(); track entry.id) {
                <article class="p-4 rounded-xl bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] transition-colors space-y-2.5">
                  <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div class="flex items-center gap-2">
                      <span class="text-[var(--accent-bright)] uppercase font-semibold">{{ entry.stage }}</span>
                      <span class="text-[#565863]">·</span>
                      <span class="text-[#9EA0AA]">Clarity {{ entry.clarityScore }}/5</span>
                    </div>
                    <span class="text-[#7D808A]">{{ formatTime(entry.createdAt) }}</span>
                  </div>

                  @if (entry.title) {
                    <h4 class="text-sm font-semibold text-[#ECECEF]">{{ entry.title }}</h4>
                  }
                  <p class="text-xs sm:text-sm text-[#B5B7C0] whitespace-pre-wrap leading-relaxed">{{ entry.note }}</p>

                  @if (entry.tags.length > 0) {
                    <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                      @for (tg of entry.tags; track tg) {
                        <button
                          type="button"
                          (click)="filterTag.set(filterTag() === tg ? 'all' : tg)"
                          [class]="
                            filterTag() === tg
                              ? 'text-[11px] font-mono text-[var(--accent-bright)] underline underline-offset-2 cursor-pointer'
                              : 'text-[11px] font-mono text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] cursor-pointer'
                          "
                        >
                          #{{ tg }}
                        </button>
                      }
                    </div>
                  }

                  <div class="pt-2 border-t border-[#1A1A20] flex items-center justify-between text-xs">
                    <button
                      type="button"
                      (click)="reflectWithSakthai.emit({ stage: entry.stage, prompt: buildChatPrompt(entry) })"
                      class="text-[var(--accent-bright)] hover:underline cursor-pointer"
                    >
                      Continue in SakThai Chat →
                    </button>
                    <button
                      type="button"
                      (click)="deleteEntry(entry.id)"
                      class="text-[#7D808A] hover:text-[var(--accent-secondary)] cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              }
            </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class SakCycleJournalComponent {
  private readonly audio = inject(MetallicAudioService);

  @Input() set initialStage(stage: HouseOfSakAgentId | null | undefined) {
    if (stage && this.stages.some((s) => s.id === stage)) {
      this.activeStage.set(stage);
    }
  }

  @Output() reflectWithSakthai = new EventEmitter<{ stage: HouseOfSakAgentId; prompt: string }>();

  readonly stages = SAK_CYCLE_FLOW_STAGES;
  readonly presetTags = DEVELOPER_PRESET_TAGS;
  readonly activeStage = signal<HouseOfSakAgentId>("dream");
  readonly draftTitle = signal<string>("");
  readonly draftNote = signal<string>("");
  readonly draftTags = signal<string[]>([]);
  readonly customTagInput = signal<string>("");
  readonly clarityScore = signal<number>(4);
  readonly filterStage = signal<"all" | HouseOfSakAgentId>("all");
  readonly filterTag = signal<string>("all");
  readonly searchTerm = signal<string>("");
  readonly statusNotice = signal<string | null>(null);
  readonly entries = signal<SakJournalEntry[]>(this.loadEntries());

  readonly activeStageMeta = computed(
    () => this.stages.find((s) => s.id === this.activeStage()) ?? this.stages[0]
  );

  readonly stageGuide = computed(() => STAGE_GUIDES[this.activeStage()]);

  readonly completedStagesCount = computed(() => {
    const seen = new Set(this.entries().map((e) => e.stage));
    return seen.size;
  });

  readonly availableTags = computed(() => {
    const unique = new Set<string>();
    for (const e of this.entries()) {
      for (const t of e.tags ?? []) unique.add(t);
    }
    return Array.from(unique).sort();
  });

  readonly filteredEntries = computed(() => {
    const stage = this.filterStage();
    const tag = this.filterTag();
    const q = this.searchTerm().trim().toLowerCase();
    return this.entries().filter((e) => {
      if (stage !== "all" && e.stage !== stage) return false;
      if (tag !== "all" && !(e.tags ?? []).includes(tag)) return false;
      if (
        q &&
        !`${e.title} ${e.note} ${e.stage} ${(e.tags ?? []).map((t) => "#" + t).join(" ")}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  });

  toggleDraftTag(tag: string) {
    this.draftTags.update((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 6) return prev;
      return [...prev, tag];
    });
  }

  addCustomTag(event?: Event) {
    if (event) event.preventDefault();
    const cleaned = this.customTagInput()
      .trim()
      .toLowerCase()
      .replace(/^#+/, "")
      .replace(/[^a-z0-9ก-๙_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24);
    if (!cleaned) return;
    this.draftTags.update((prev) =>
      prev.includes(cleaned) || prev.length >= 6 ? prev : [...prev, cleaned]
    );
    this.customTagInput.set("");
  }

  removeDraftTag(tag: string) {
    this.draftTags.update((prev) => prev.filter((t) => t !== tag));
  }

  selectStage(stage: HouseOfSakAgentId) {
    this.activeStage.set(stage);
    const idx = this.stages.findIndex((s) => s.id === stage);
    this.audio.playStageChime(idx >= 0 ? idx : 0);
  }

  hasEntryForStage(stage: HouseOfSakAgentId): boolean {
    return this.entries().some((e) => e.stage === stage);
  }

  stageCount(stage: HouseOfSakAgentId): number {
    return this.entries().filter((e) => e.stage === stage).length;
  }

  saveEntry() {
    const note = this.draftNote().trim();
    if (!note) return;

    const entry: SakJournalEntry = {
      id: `sak-${Date.now()}`,
      stage: this.activeStage(),
      title: this.draftTitle().trim() || `${this.activeStageMeta().label} Note`,
      note,
      tags: [...this.draftTags()],
      clarityScore: this.clarityScore(),
      createdAt: new Date().toISOString(),
    };

    const next = [entry, ...this.entries()].slice(0, 120);
    this.entries.set(next);
    this.persistEntries(next);
    this.draftTitle.set("");
    this.draftNote.set("");
    this.draftTags.set([]);
    this.customTagInput.set("");
    this.statusNotice.set(`Saved to ${this.activeStageMeta().label} log.`);
    this.audio.playBenchmarkComplete(true);
    setTimeout(() => this.statusNotice.set(null), 2500);
  }

  handoffDraftToChat() {
    const note = this.draftNote().trim();
    if (!note) return;
    const title = this.draftTitle().trim();
    const stage = this.activeStage();
    const tagLine = this.draftTags().length > 0 ? ` [${this.draftTags().map((t) => "#" + t).join(" ")}]` : "";
    const prompt = `[Sak Cycle · ${stage.toUpperCase()}]${tagLine} ${title ? title + ": " : ""}${note}\n\nPlease respond warmly in the ${stage} agent voice with one concrete next step.`;
    this.reflectWithSakthai.emit({ stage, prompt });
  }

  buildChatPrompt(entry: SakJournalEntry): string {
    const tagLine = entry.tags.length > 0 ? ` (${entry.tags.map((t) => "#" + t).join(" ")})` : "";
    return `[Sak Cycle Journal · ${entry.stage.toUpperCase()}]${tagLine} ${entry.title}\n${entry.note}\n\nHelp me reflect on this entry and suggest a grounded next step.`;
  }

  deleteEntry(id: string) {
    const next = this.entries().filter((e) => e.id !== id);
    this.entries.set(next);
    this.persistEntries(next);
  }

  exportJournalJson() {
    const payload = {
      schema: "sakthai-sak-cycle-journal-v1",
      exportedAt: new Date().toISOString(),
      entries: this.entries(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sak-cycle-journal-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async importJournalJson(event: Event) {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { entries?: unknown[] } | unknown[];
      const rawList = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.entries) ? parsed.entries : [];
      const validStages = new Set<string>(["dream", "hope", "care", "joy", "trust", "growth"]);
      const imported: SakJournalEntry[] = [];
      for (const item of rawList) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Partial<SakJournalEntry>;
        if (!rec.stage || !validStages.has(rec.stage) || typeof rec.note !== "string" || !rec.note.trim()) {
          continue;
        }
        const safeTags = Array.isArray(rec.tags)
          ? rec.tags
              .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
              .map((t) => t.trim().toLowerCase().slice(0, 24))
              .slice(0, 6)
          : [];
        imported.push({
          id: typeof rec.id === "string" ? rec.id : `imp-${Date.now()}-${imported.length}`,
          stage: rec.stage as HouseOfSakAgentId,
          title: typeof rec.title === "string" ? rec.title.slice(0, 120) : `${rec.stage} note`,
          note: rec.note.slice(0, 2000),
          tags: safeTags,
          clarityScore: typeof rec.clarityScore === "number" ? Math.min(5, Math.max(1, Math.round(rec.clarityScore))) : 4,
          createdAt: typeof rec.createdAt === "string" ? rec.createdAt : new Date().toISOString(),
        });
      }
      if (imported.length > 0) {
        const existingIds = new Set(this.entries().map((e) => e.id));
        const merged = [...imported.filter((e) => !existingIds.has(e.id)), ...this.entries()].slice(0, 120);
        this.entries.set(merged);
        this.persistEntries(merged);
        this.statusNotice.set(`Imported ${imported.length} journal entries.`);
        this.audio.playBenchmarkComplete(true);
      } else {
        this.statusNotice.set("No valid Sak Cycle entries found in JSON file.");
        this.audio.playError();
      }
    } catch {
      this.statusNotice.set("Could not parse journal JSON file.");
      this.audio.playError();
    } finally {
      if (input) input.value = "";
      setTimeout(() => this.statusNotice.set(null), 3000);
    }
  }

  formatTime(iso: string): string {
    try {
      return new Date(iso).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  private loadEntries(): SakJournalEntry[] {
    try {
      const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((e: Partial<SakJournalEntry>) => ({
        id: e.id ?? `sak-${Date.now()}`,
        stage: (e.stage ?? "dream") as HouseOfSakAgentId,
        title: e.title ?? "",
        note: e.note ?? "",
        tags: Array.isArray(e.tags) ? e.tags : [],
        clarityScore: typeof e.clarityScore === "number" ? e.clarityScore : 4,
        createdAt: e.createdAt ?? new Date().toISOString(),
      }));
    } catch {
      return [];
    }
  }

  private persistEntries(list: SakJournalEntry[]) {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }
}
