import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
  INTENSITY_LABELS,
  SAK_FAMILY_COMPANIONS,
  type SakJournalEntry,
} from "../../utils/sak-journal";
import type { HouseOfSakAgentId } from "../../../types/studio";

@Component({
  selector: "app-journal-timeline",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Saved Personal Reflections Timeline -->
    <div class="lg:col-span-7 atelier-panel rounded-2xl p-5 sm:p-6 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#222228]">
        <div class="flex items-center gap-2.5">
          <h3 class="text-sm font-semibold text-[#ECECEF] whitespace-nowrap">
            Personal Timeline ({{ filteredEntries.length }})
          </h3>
          <button
            type="button"
            (click)="pinnedOnlyChange.emit(!pinnedOnly)"
            [attr.aria-pressed]="pinnedOnly"
            [class]="
              pinnedOnly
                ? 'px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                : 'px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#0E0E12] border border-[#26262C] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
            "
          >
            Pinned Only
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            [ngModel]="filterStage"
            (ngModelChange)="filterStageChange.emit($event)"
            name="journalFilterStage"
            aria-label="Filter reflections by Sak Cycle stage"
            class="px-2.5 py-1.5 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-md text-[#ECECEF]"
          >
            <option value="all">All 6 Stages</option>
            @for (comp of companions; track comp.stage) {
              <option [value]="comp.stage">{{ comp.step }} · {{ comp.stageLabel }} ({{ comp.name }})</option>
            }
          </select>

          @if (availableTags.length > 0) {
            <select
              [ngModel]="filterTag"
              (ngModelChange)="filterTagChange.emit($event)"
              name="journalFilterTag"
              aria-label="Filter reflections by tag"
              class="px-2.5 py-1.5 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-md text-[var(--accent-bright)]"
            >
              <option value="all">All Tags</option>
              @for (tg of availableTags; track tg) {
                <option [value]="tg">#{{ tg }}</option>
              }
            </select>
          }

          <input
            type="search"
            [ngModel]="searchTerm"
            (ngModelChange)="searchTermChange.emit($event)"
            name="journalSearch"
            placeholder="Search emotions, notes, #tags..."
            class="px-3 py-1.5 text-xs bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-md text-[#ECECEF] placeholder-[#6B6E78] w-44 sm:w-52"
          />
        </div>
      </div>

      <!-- Undo Delete Recovery Banner -->
      @if (lastDeletedEntry; as deleted) {
        <div class="sak-view-enter px-4 py-2.5 rounded-lg bg-[#14110C] border border-[#4D3D1A] flex items-center justify-between gap-3 text-xs">
          <span class="text-[#C0C2C9]">
            Removed reflection &ldquo;{{ deleted.title }}&rdquo;.
          </span>
          <button
            type="button"
            (click)="undoDelete.emit()"
            class="font-mono font-semibold text-[var(--accent-bright)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Undo Delete
          </button>
        </div>
      }

      @if (filteredEntries.length === 0) {
        <div class="py-12 px-4 text-center space-y-3">
          <p class="font-display text-xl text-[var(--accent-bright)]">
            {{ totalEntriesCount === 0 ? 'A quiet space for your fresh start' : 'No matching reflections' }}
          </p>
          <p class="text-xs sm:text-sm text-[#8E919B] max-w-md mx-auto leading-relaxed">
            @if (totalEntriesCount === 0) {
              Pick how you feel on the left — Dream with SakThai, Hope with SakKing, Care with SakSit,
              Joy with SakTan, Trust with SakJules, or Growth with SakSee. Every note stays private in local storage.
            } @else {
              Try clearing your stage, tag, pinned, or search filter to view all saved reflections.
            }
          </p>
          @if (totalEntriesCount > 0) {
            <button
              type="button"
              (click)="resetFilters.emit()"
              class="px-3.5 py-1.5 text-xs font-mono text-[var(--accent-bright)] bg-[#14120D] border border-[#4D3D1A] hover:border-[var(--accent)] rounded-lg cursor-pointer"
            >
              Reset Filters
            </button>
          }
        </div>
      } @else {
        <div class="space-y-3 max-h-[640px] overflow-y-auto pr-1">
          @for (entry of filteredEntries; track entry.id; let idx = $index) {
            <article
              [style.--stagger-index]="idx"
              [class]="
                entry.pinned
                  ? 'sak-stagger-item p-4 rounded-xl bg-[#0F0E0B] border border-[#4D3D1A] transition-colors space-y-2.5'
                  : 'sak-stagger-item p-4 rounded-xl bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] transition-colors space-y-2.5'
              "
            >
              <!-- Clean Unboxed Metadata Line -->
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[var(--accent-bright)] font-semibold uppercase">
                    {{ entry.stage }}
                  </span>
                  <span class="text-[#565863]" aria-hidden="true">·</span>
                  <span class="text-[#D2D4DC]">{{ entry.companion }}</span>
                  <span class="text-[#565863]" aria-hidden="true">·</span>
                  <span class="text-[var(--accent-secondary)]">{{ entry.emotion }}</span>
                  <span class="text-[#565863]" aria-hidden="true">·</span>
                  <span class="text-[#9EA0AA] tabular-nums">
                    {{ entry.intensity }}/5 {{ intensityLabel(entry.intensity) }}
                  </span>
                  @if (entry.pinned) {
                    <span class="text-[#565863]" aria-hidden="true">·</span>
                    <span class="text-[var(--accent-bright)]">Pinned</span>
                  }
                </div>
                <span class="text-[#7D808A] tabular-nums">{{ formatTime(entry.createdAt) }}</span>
              </div>

              @if (entry.title) {
                <h4 class="text-sm font-semibold text-[#ECECEF]">{{ entry.title }}</h4>
              }
              <p class="text-xs sm:text-sm text-[#B5B7C0] whitespace-pre-wrap leading-relaxed">
                {{ entry.note }}
              </p>

              @if (entry.tags.length > 0) {
                <div class="flex flex-wrap items-center gap-2 pt-0.5">
                  @for (tg of entry.tags; track tg) {
                    <button
                      type="button"
                      (click)="filterTagChange.emit(filterTag === tg ? 'all' : tg)"
                      [class]="
                        filterTag === tg
                          ? 'text-[11px] font-mono text-[var(--accent-bright)] underline underline-offset-2 cursor-pointer'
                          : 'text-[11px] font-mono text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] cursor-pointer'
                      "
                    >
                      #{{ tg }}
                    </button>
                  }
                </div>
              }

              <div class="pt-2.5 border-t border-[#1A1A20] flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  (click)="reflectEntry.emit(entry)"
                  class="text-[var(--accent-bright)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Reflect with {{ entry.companion }} →
                </button>

                <div class="flex items-center gap-3 font-mono text-[11px]">
                  <button
                    type="button"
                    (click)="togglePin.emit(entry.id)"
                    class="text-[#9EA0AA] hover:text-[var(--accent-bright)] cursor-pointer"
                  >
                    {{ entry.pinned ? 'Unpin' : 'Pin' }}
                  </button>
                  <button
                    type="button"
                    (click)="startEdit.emit(entry)"
                    class="text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    (click)="deleteEntry.emit(entry.id)"
                    class="text-[#7D808A] hover:text-[var(--accent-secondary)] cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
})
export class JournalTimelineComponent {
  readonly companions = SAK_FAMILY_COMPANIONS;

  @Input() totalEntriesCount = 0;
  @Input() filteredEntries: SakJournalEntry[] = [];
  @Input() availableTags: string[] = [];
  @Input() filterStage: "all" | HouseOfSakAgentId = "all";
  @Input() filterTag = "all";
  @Input() pinnedOnly = false;
  @Input() searchTerm = "";
  @Input() lastDeletedEntry: SakJournalEntry | null = null;

  @Output() filterStageChange = new EventEmitter<"all" | HouseOfSakAgentId>();
  @Output() filterTagChange = new EventEmitter<string>();
  @Output() pinnedOnlyChange = new EventEmitter<boolean>();
  @Output() searchTermChange = new EventEmitter<string>();
  @Output() resetFilters = new EventEmitter<void>();
  @Output() undoDelete = new EventEmitter<void>();
  @Output() reflectEntry = new EventEmitter<SakJournalEntry>();
  @Output() togglePin = new EventEmitter<string>();
  @Output() startEdit = new EventEmitter<SakJournalEntry>();
  @Output() deleteEntry = new EventEmitter<string>();

  intensityLabel(score: number): string {
    return INTENSITY_LABELS[score] ?? "Steady";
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
}
