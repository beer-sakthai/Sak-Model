import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
  INTENSITY_LABELS,
  REFLECTION_PRESET_TAGS,
  SAK_FAMILY_COMPANIONS,
} from "../../utils/sak-journal";

export type SakCompanionInfo = (typeof SAK_FAMILY_COMPANIONS)[number];

@Component({
  selector: "app-journal-composer",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Composer -->
    <form
      (ngSubmit)="saveEntry.emit()"
      class="lg:col-span-5 atelier-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-[#222228]">
        <div>
          <p class="text-[11px] font-mono text-[var(--accent-secondary)]">
            Stage {{ activeCompanion.step }} · {{ activeCompanion.thai }} · {{ activeCompanion.epithet }}
          </p>
          <h3 class="font-display text-xl font-semibold text-[var(--accent-bright)] mt-0.5">
            {{ editingEntryId ? 'Edit' : '' }} {{ activeCompanion.name }} · {{ activeCompanion.stageLabel }}
          </h3>
        </div>
        @if (editingEntryId) {
          <button
            type="button"
            (click)="cancelEdit.emit()"
            class="text-xs font-mono text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] cursor-pointer shrink-0"
          >
            Cancel Edit
          </button>
        } @else {
          <span class="text-[11px] font-mono text-[#8E919B] shrink-0">Saved Locally</span>
        }
      </div>

      <!-- Sak Family Companion Voice & Reflection Prompt -->
      <div class="px-3.5 py-3 rounded-xl bg-[#0A0A0D] border border-[#24242C] space-y-1.5">
        <p class="text-xs text-[#C0C2C9] italic leading-relaxed">
          &ldquo;{{ activeCompanion.storyExcerpt }}&rdquo;
        </p>
        <p class="text-xs text-[var(--accent-bright)] leading-relaxed">
          {{ activeCompanion.guidePrompt }}
        </p>
      </div>

      <!-- Emotional State Picker -->
      <div class="space-y-2">
        <div class="flex items-center justify-between text-xs">
          <label class="font-medium text-[#ECECEF]">How are you feeling right now?</label>
          <span class="font-mono text-[11px] text-[var(--accent-bright)]">
            {{ resolvedEmotion }}
          </span>
        </div>

        <div class="flex flex-wrap gap-1.5">
          @for (emo of activeCompanion.emotions; track emo) {
            <button
              type="button"
              (click)="selectPresetEmotion.emit(emo)"
              [class]="
                selectedEmotion === emo && !customEmotion.trim()
                  ? 'px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer transition-colors'
                  : 'px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0C0C0F] border border-[#24242C] text-[#B5B7C0] hover:text-[#ECECEF] hover:border-[#3A3A44] cursor-pointer transition-colors'
              "
            >
              {{ emo }}
            </button>
          }
        </div>

        <input
          type="text"
          name="customEmotion"
          [ngModel]="customEmotion"
          (ngModelChange)="customEmotionChange.emit($event)"
          placeholder="Or name your own feeling in Thai or English (e.g. สบายใจ, Tired, Relieved)..."
          class="w-full px-3 py-2 text-xs bg-[#08080A] border border-[#26262F] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
        />
      </div>

      <!-- Emotional Grounding / Intensity Scale -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <span class="text-[#C0C2C9]">Emotional Grounding</span>
          <span class="font-mono text-[var(--accent-bright)] tabular-nums">
            {{ intensity }} / 5 · {{ intensityLabel(intensity) }}
          </span>
        </div>
        <div class="grid grid-cols-5 gap-1.5">
          @for (n of [1, 2, 3, 4, 5]; track n) {
            <button
              type="button"
              (click)="intensityChange.emit(n)"
              [class]="
                intensity === n
                  ? 'py-2 text-xs font-mono font-semibold rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer transition-colors'
                  : 'py-2 text-xs font-mono rounded-lg bg-[#0C0C0F] border border-[#24242C] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer transition-colors'
              "
            >
              {{ n }}
            </button>
          }
        </div>
        <div class="flex justify-between text-[10px] font-mono text-[#767985]">
          <span>1 · Heavy</span>
          <span>3 · Steady</span>
          <span>5 · Grounded</span>
        </div>
      </div>

      <!-- Headline -->
      <div class="space-y-1.5">
        <label class="block text-xs font-medium text-[#C0C2C9]">Moment Headline</label>
        <input
          type="text"
          name="journalTitle"
          [ngModel]="draftTitle"
          (ngModelChange)="draftTitleChange.emit($event)"
          placeholder="Give this moment a short title..."
          class="w-full px-3.5 py-2.5 text-sm bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
        />
      </div>

      <!-- Reflection Note -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <label class="font-medium text-[#C0C2C9]">Personal Reflection (Thai or English)</label>
          <span class="font-mono text-[10px] text-[#767985] tabular-nums">
            {{ draftNote.length }} / 2400
          </span>
        </div>
        <textarea
          rows="4"
          name="journalNote"
          maxlength="2400"
          [ngModel]="draftNote"
          (ngModelChange)="draftNoteChange.emit($event)"
          placeholder="Write honestly — what happened today, what you're carrying, or one small promise to yourself..."
          class="w-full px-3.5 py-2.5 text-sm bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78] resize-none"
        ></textarea>
      </div>

      <!-- Reflection Tags -->
      <div class="space-y-2">
        <div class="flex items-center justify-between text-xs">
          <label class="font-medium text-[#C0C2C9]">Tags</label>
          <span class="font-mono text-[11px] text-[#8E919B] tabular-nums">{{ draftTags.length }} / 6</span>
        </div>

        <div class="flex flex-wrap gap-1.5">
          @for (tag of presetTags; track tag) {
            <button
              type="button"
              (click)="toggleDraftTag.emit(tag)"
              [class]="
                draftTags.includes(tag)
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
            [ngModel]="customTagInput"
            (ngModelChange)="customTagInputChange.emit($event)"
            (keydown.enter)="addCustomTag.emit($event)"
            placeholder="Add custom tag..."
            class="flex-1 px-3 py-1.5 text-xs font-mono bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-md text-[#ECECEF] placeholder-[#6B6E78]"
          />
          <button
            type="button"
            (click)="addCustomTag.emit()"
            class="px-3 py-1.5 text-xs font-mono text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-md cursor-pointer shrink-0"
          >
            + Tag
          </button>
        </div>

        @if (draftTags.length > 0) {
          <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
            @for (t of draftTags; track t) {
              <button
                type="button"
                (click)="removeDraftTag.emit(t)"
                class="px-2 py-0.5 text-[11px] font-mono rounded bg-[#14110B] border border-[#4D3D1A] text-[var(--accent-bright)] hover:border-[var(--accent-secondary)] cursor-pointer"
                title="Remove tag"
              >
                #{{ t }} ×
              </button>
            }
          </div>
        }
      </div>

      @if (statusNotice) {
        <p class="text-xs font-mono text-[var(--accent-secondary)]">{{ statusNotice }}</p>
      }

      <div class="flex flex-wrap items-center gap-2.5 pt-2">
        <button
          type="submit"
          [disabled]="!draftNote.trim()"
          class="gold-btn flex-1 px-4 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-45 whitespace-nowrap"
        >
          {{ editingEntryId ? 'Update Reflection' : 'Save to ' + activeCompanion.stageLabel + ' Log' }}
        </button>
        <button
          type="button"
          (click)="handoffDraftToChat.emit()"
          [disabled]="!draftNote.trim()"
          class="px-3.5 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
        >
          Reflect with {{ activeCompanion.name }} →
        </button>
      </div>
    </form>
  `,
})
export class JournalComposerComponent {
  readonly presetTags = REFLECTION_PRESET_TAGS;

  @Input() activeCompanion: SakCompanionInfo = SAK_FAMILY_COMPANIONS[0];
  @Input() editingEntryId: string | null = null;
  @Input() selectedEmotion = "";
  @Input() customEmotion = "";
  @Input() resolvedEmotion = "";
  @Input() intensity = 4;
  @Input() draftTitle = "";
  @Input() draftNote = "";
  @Input() draftTags: string[] = [];
  @Input() customTagInput = "";
  @Input() statusNotice: string | null = null;

  @Output() selectPresetEmotion = new EventEmitter<string>();
  @Output() customEmotionChange = new EventEmitter<string>();
  @Output() intensityChange = new EventEmitter<number>();
  @Output() draftTitleChange = new EventEmitter<string>();
  @Output() draftNoteChange = new EventEmitter<string>();
  @Output() toggleDraftTag = new EventEmitter<string>();
  @Output() customTagInputChange = new EventEmitter<string>();
  @Output() addCustomTag = new EventEmitter<Event | undefined>();
  @Output() removeDraftTag = new EventEmitter<string>();
  @Output() cancelEdit = new EventEmitter<void>();
  @Output() saveEntry = new EventEmitter<void>();
  @Output() handoffDraftToChat = new EventEmitter<void>();

  intensityLabel(score: number): string {
    return INTENSITY_LABELS[score] ?? "Steady";
  }
}
