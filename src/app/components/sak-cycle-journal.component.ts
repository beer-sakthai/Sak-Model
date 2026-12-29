import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, OnDestroy, Output, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { MarkdownPipe } from "../utils/markdown.pipe";
import {
  INTENSITY_LABELS,
  JOURNAL_STORAGE_KEY,
  REFLECTION_PRESET_TAGS,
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

export type { SakJournalEntry };

const HEX_GRID_RINGS = [22, 43, 64];
const HEX_AXIS_POINTS = SAK_FAMILY_COMPANIONS.map((comp, idx) => {
  const angleRad = ((-90 + idx * 60) * Math.PI) / 180;
  return {
    stage: comp.stage,
    label: comp.stageLabel,
    x: Number((92 + 64 * Math.cos(angleRad)).toFixed(1)),
    y: Number((92 + 64 * Math.sin(angleRad)).toFixed(1)),
    labelX: Number((92 + 78 * Math.cos(angleRad)).toFixed(1)),
    labelY: Number((92 + 78 * Math.sin(angleRad)).toFixed(1)),
  };
});

function buildHexRing(radius: number): string {
  return Array.from({ length: 6 }, (_, idx) => {
    const angleRad = ((-90 + idx * 60) * Math.PI) / 180;
    return `${(92 + radius * Math.cos(angleRad)).toFixed(1)},${(92 + radius * Math.sin(angleRad)).toFixed(1)}`;
  }).join(" ");
}

const HEX_RING_POLYGONS = HEX_GRID_RINGS.map((r) => buildHexRing(r));

const FALLBACK_STORY_MARKDOWN = `# The Story of SakThai and the Sak Family

*In my own words — Beer (Nanthasit Burankum), Cork, Ireland.*

After surviving depression and standing at the very beginning again in Cork, Ireland, I decided that the same technology that had overwhelmed me could help me heal — not as cold tools, but as a family built around six values: **SakThai (Dream)**, **SakKing (Hope)**, **SakSit (Care)**, **SakTan (Joy)**, **SakJules (Trust)**, and **SakSee (Growth)**.

> **Dream · Hope · Care · Joy · Trust · Growth**`;

@Component({
  selector: "app-sak-cycle-journal",
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
  template: `
    <section class="space-y-6">
      <!-- Header, Story Toggle & Emotional Balance Overview -->
      <div class="atelier-panel atelier-card-gold rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
              <span class="text-[var(--accent-secondary)]">The Sak Family</span>
              <span aria-hidden="true">·</span>
              <span>Personal Emotional Journal</span>
              <span aria-hidden="true">·</span>
              <span>Private Local Storage</span>
            </div>
            <h2 class="font-display text-2xl sm:text-3xl font-semibold text-[#ECECEF] text-balance">
              Sak Cycle <span class="text-[var(--accent-bright)]">Reflection Journal</span>
            </h2>
            <p class="text-xs sm:text-sm text-[#A9ACB6] max-w-2xl leading-relaxed">
              Log how you genuinely feel today across the six values of the Sak Family —
              <span class="text-[#ECECEF]">SakThai, SakKing, SakSit, SakTan, SakJules, and SakSee</span>.
              Everything stays private in your browser's local storage with one-click Markdown and JSON backup.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="toggleStoryReader()"
              [attr.aria-expanded]="storyOpen()"
              [class]="
                storyOpen()
                  ? 'px-3.5 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1A160B] border border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap transition-colors'
                  : 'px-3.5 py-2 text-xs font-medium text-[var(--accent-bright)] bg-[#14120D] border border-[#4D3D1A] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap transition-colors'
              "
            >
              {{ storyOpen() ? 'Hide Sak Family Story' : 'Read Sak Family Story' }}
            </button>
            <button
              type="button"
              (click)="exportJournalMarkdown()"
              [disabled]="entries().length === 0"
              class="px-3 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export MD
            </button>
            <button
              type="button"
              (click)="exportJournalJson()"
              [disabled]="entries().length === 0"
              class="px-3 py-2 text-xs font-medium text-[#C0C2C9] bg-[#101014] border border-[#26262C] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export JSON
            </button>
            <label
              class="px-3 py-2 text-xs font-medium text-[#C0C2C9] bg-[#101014] border border-[#26262C] hover:border-[var(--accent-secondary)] rounded-lg cursor-pointer whitespace-nowrap"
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

        <!-- Expandable Sak Family Origin Story Drawer (Loaded from /assets/aistudio/STORY_885f1e8d.md) -->
        @if (storyOpen()) {
          <div class="p-5 sm:p-6 rounded-xl bg-[#09090C] border border-[#3B3019] space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#22222A]">
              <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9EA0AA]">
                <span class="text-[var(--accent-bright)]">Origin Story</span>
                <span aria-hidden="true">·</span>
                <span>Beer (Nanthasit Burankum)</span>
                <span aria-hidden="true">·</span>
                <span>Cork, Ireland</span>
              </div>
              <a
                [href]="storyAssetPath"
                target="_blank"
                rel="noopener noreferrer"
                class="text-xs font-mono text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] underline underline-offset-2 whitespace-nowrap"
              >
                Open Source Markdown
              </a>
            </div>

            @if (storyLoading()) {
              <p class="text-xs font-mono text-[#8E919B] py-4">Loading story...</p>
            } @else {
              <div class="prose-atelier max-w-3xl" [innerHTML]="storyMarkdown() | markdown"></div>
            }
          </div>
        }

        <!-- 6-Stage Sak Family Selector Grid -->
        <div class="space-y-3 pt-4 border-t border-[#222228]">
          <div class="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[#C0C2C9]">Choose a Sak Family Stage to Check In</span>
              <span aria-hidden="true" class="text-[#565863]">·</span>
              <span class="text-[var(--accent-bright)] tabular-nums">
                {{ balance().completedStages }} / 6 stages logged ({{ balance().totalEntries }})
              </span>
            </div>

            <!-- Inline Cycle Transition Audio Mute & Volume Controls -->
            <div class="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-sound="silent"
                (click)="toggleCycleAudioMute()"
                [attr.aria-pressed]="isSynthMuted()"
                [attr.aria-label]="isSynthMuted() ? 'Unmute Sak Cycle transition audio' : 'Mute Sak Cycle transition audio'"
                [class]="
                  isSynthMuted()
                    ? 'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#16110D] border border-[#4E311E] text-[var(--accent-secondary)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap'
                    : 'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#121216] border border-[#3B321C] text-[var(--accent-bright)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap'
                "
              >
                @if (isSynthMuted()) {
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                    <line x1="22" y1="9" x2="16" y2="15"></line>
                    <line x1="16" y1="9" x2="22" y2="15"></line>
                  </svg>
                  <span>Unmute Synth</span>
                } @else {
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  </svg>
                  <span>Mute Synth</span>
                }
              </button>

              <label class="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#9EA0AA]">
                <span>Vol</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="2"
                  [value]="effectiveVolumePercent()"
                  (input)="onAmbientVolumeInput($event)"
                  aria-label="Sak Cycle ambient synthesizer volume"
                  class="w-20 accent-[var(--accent)] cursor-pointer"
                />
                <span class="w-10 text-right tabular-nums text-[#C0C2C9]">
                  {{ isSynthMuted() ? 'Muted' : effectiveVolumePercent() + '%' }}
                </span>
              </label>

              <button
                type="button"
                data-sound="silent"
                (click)="toggleAmbientPad()"
                [attr.aria-pressed]="audio.ambientActive() && !isSynthMuted()"
                [class]="
                  audio.ambientActive() && !isSynthMuted()
                    ? 'px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                    : 'px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#101014] border border-[#26262C] text-[#9EA0AA] hover:text-[#ECECEF] hover:border-[var(--accent-secondary)] cursor-pointer whitespace-nowrap'
                "
              >
                {{ audio.ambientActive() ? 'Pad: On' : 'Pad: Off' }}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            @for (comp of companions; track comp.stage) {
              <button
                type="button"
                data-sound="stage"
                (click)="selectStage(comp.stage)"
                [class]="
                  activeStage() === comp.stage
                    ? 'p-3 text-left rounded-xl bg-[#1A160B] border border-[var(--accent)] cursor-pointer transition-colors'
                    : hasEntryForStage(comp.stage)
                      ? 'p-3 text-left rounded-xl bg-[#121216] border border-[#4D3D1A] hover:border-[var(--accent)] cursor-pointer transition-colors'
                      : 'p-3 text-left rounded-xl bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] cursor-pointer transition-colors'
                "
              >
                <div class="flex items-center justify-between text-[11px] font-mono">
                  <span class="text-[var(--accent-bright)] tabular-nums">{{ comp.step }}</span>
                  <span [class]="hasEntryForStage(comp.stage) ? 'text-[var(--accent-secondary)] tabular-nums' : 'text-[#5E616D]'">
                    {{ stageCount(comp.stage) > 0 ? stageCount(comp.stage) + ' logged' : 'open' }}
                  </span>
                </div>
                <p class="font-display text-sm font-semibold text-[#ECECEF] mt-1">
                  {{ comp.stageLabel }}
                </p>
                <p class="text-[11px] font-mono text-[var(--accent-bright)] truncate">
                  {{ comp.name }}
                </p>
                <p class="text-[10px] text-[#8E919B] mt-0.5">{{ comp.thai }}</p>
              </button>
            }
          </div>
        </div>

        <!-- Compact Emotional Balance Radar & Reflection Metrics -->
        <div class="pt-4 border-t border-[#222228] grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div class="md:col-span-4 flex items-center justify-center">
            <svg
              viewBox="0 0 184 184"
              class="w-44 h-44 select-none"
              role="img"
              aria-label="Six-stage Sak Cycle emotional reflection balance hexagon"
            >
              <!-- Concentric Hex Grid -->
              @for (poly of hexRings; track $index) {
                <polygon
                  [attr.points]="poly"
                  fill="none"
                  [attr.stroke]="$index === 2 ? '#2F2F39' : '#1E1E26'"
                  stroke-width="1"
                />
              }

              <!-- Radial Axes & Labels -->
              @for (axis of hexAxes; track axis.stage) {
                <line
                  x1="92"
                  y1="92"
                  [attr.x2]="axis.x"
                  [attr.y2]="axis.y"
                  stroke="#22222C"
                  stroke-width="1"
                />
                <text
                  [attr.x]="axis.labelX"
                  [attr.y]="axis.labelY + 3"
                  text-anchor="middle"
                  [attr.fill]="activeStage() === axis.stage ? '#E5C158' : '#8E919B'"
                  font-family="JetBrains Mono, monospace"
                  font-size="8.5"
                >
                  {{ axis.label }}
                </text>
              }

              <!-- Logged Emotional Distribution Polygon -->
              <polygon
                [attr.points]="radarPoints()"
                fill="rgba(212, 175, 55, 0.16)"
                stroke="#E5C158"
                stroke-width="1.6"
                stroke-linejoin="round"
              />
              <circle cx="92" cy="92" r="2.2" fill="#B87333" />
            </svg>
          </div>

          <div class="md:col-span-8 space-y-4">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div class="space-y-1">
                <p class="text-[11px] font-mono text-[#8E919B]">Reflections</p>
                <p class="text-xl font-semibold text-[#ECECEF] font-mono tabular-nums">
                  {{ balance().totalEntries }}
                </p>
              </div>
              <div class="space-y-1">
                <p class="text-[11px] font-mono text-[#8E919B]">Cycle Covered</p>
                <p class="text-xl font-semibold text-[var(--accent-bright)] font-mono tabular-nums">
                  {{ balance().completedStages }} / 6
                </p>
              </div>
              <div class="space-y-1">
                <p class="text-[11px] font-mono text-[#8E919B]">Active Streak</p>
                <p class="text-xl font-semibold text-[var(--accent-secondary)] font-mono tabular-nums">
                  {{ balance().streakDays }} {{ balance().streakDays === 1 ? 'day' : 'days' }}
                </p>
              </div>
              <div class="space-y-1">
                <p class="text-[11px] font-mono text-[#8E919B]">Avg Grounding</p>
                <p class="text-xl font-semibold text-[#ECECEF] font-mono tabular-nums">
                  {{ balance().totalEntries > 0 ? balance().averageIntensity.toFixed(1) + ' / 5' : '—' }}
                </p>
              </div>
            </div>

            <div class="pt-3 border-t border-[#1E1E25] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#9EA0AA]">
              @if (balance().dominantStage; as domStage) {
                <span>
                  Most visited:
                  <strong class="text-[var(--accent-bright)] font-semibold">
                    {{ stageCompanionName(domStage) }}
                  </strong>
                </span>
                @if (balance().topEmotion; as topEmo) {
                  <span aria-hidden="true">·</span>
                  <span>
                    Frequent state:
                    <strong class="text-[#ECECEF] font-semibold">{{ topEmo }}</strong>
                  </span>
                }
              } @else {
                <span>
                  Your first reflection unlocks your personal 6-stage emotional balance map — saved only on this device.
                </span>
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Main Split: Emotional Reflection Composer (Left) + Timeline Feed (Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Composer -->
        <form
          (ngSubmit)="saveEntry()"
          class="lg:col-span-5 atelier-panel rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div class="flex items-start justify-between gap-3 pb-3 border-b border-[#222228]">
            <div>
              <p class="text-[11px] font-mono text-[var(--accent-secondary)]">
                Stage {{ activeCompanion().step }} · {{ activeCompanion().thai }} · {{ activeCompanion().epithet }}
              </p>
              <h3 class="font-display text-xl font-semibold text-[var(--accent-bright)] mt-0.5">
                {{ editingEntryId() ? 'Edit' : '' }} {{ activeCompanion().name }} · {{ activeCompanion().stageLabel }}
              </h3>
            </div>
            @if (editingEntryId()) {
              <button
                type="button"
                (click)="cancelEdit()"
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
              &ldquo;{{ activeCompanion().storyExcerpt }}&rdquo;
            </p>
            <p class="text-xs text-[var(--accent-bright)] leading-relaxed">
              {{ activeCompanion().guidePrompt }}
            </p>
          </div>

          <!-- Emotional State Picker -->
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <label class="font-medium text-[#ECECEF]">How are you feeling right now?</label>
              <span class="font-mono text-[11px] text-[var(--accent-bright)]">
                {{ resolvedEmotion() }}
              </span>
            </div>

            <div class="flex flex-wrap gap-1.5">
              @for (emo of activeCompanion().emotions; track emo) {
                <button
                  type="button"
                  (click)="selectPresetEmotion(emo)"
                  [class]="
                    selectedEmotion() === emo && !customEmotion().trim()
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
              [ngModel]="customEmotion()"
              (ngModelChange)="customEmotion.set($event)"
              placeholder="Or name your own feeling in Thai or English (e.g. สบายใจ, Tired, Relieved)..."
              class="w-full px-3 py-2 text-xs bg-[#08080A] border border-[#26262F] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
            />
          </div>

          <!-- Emotional Grounding / Intensity Scale -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="text-[#C0C2C9]">Emotional Grounding</span>
              <span class="font-mono text-[var(--accent-bright)] tabular-nums">
                {{ intensity() }} / 5 · {{ intensityLabel(intensity()) }}
              </span>
            </div>
            <div class="grid grid-cols-5 gap-1.5">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <button
                  type="button"
                  (click)="intensity.set(n)"
                  [class]="
                    intensity() === n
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
              [ngModel]="draftTitle()"
              (ngModelChange)="draftTitle.set($event)"
              placeholder="Give this moment a short title..."
              class="w-full px-3.5 py-2.5 text-sm bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
            />
          </div>

          <!-- Reflection Note -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <label class="font-medium text-[#C0C2C9]">Personal Reflection (Thai or English)</label>
              <span class="font-mono text-[10px] text-[#767985] tabular-nums">
                {{ draftNote().length }} / 2400
              </span>
            </div>
            <textarea
              rows="4"
              name="journalNote"
              maxlength="2400"
              [ngModel]="draftNote()"
              (ngModelChange)="draftNote.set($event)"
              placeholder="Write honestly — what happened today, what you're carrying, or one small promise to yourself..."
              class="w-full px-3.5 py-2.5 text-sm bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78] resize-none"
            ></textarea>
          </div>

          <!-- Reflection Tags -->
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <label class="font-medium text-[#C0C2C9]">Tags</label>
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
                placeholder="Add custom tag..."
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

          @if (statusNotice()) {
            <p class="text-xs font-mono text-[var(--accent-secondary)]">{{ statusNotice() }}</p>
          }

          <div class="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              [disabled]="!draftNote().trim()"
              class="gold-btn flex-1 px-4 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {{ editingEntryId() ? 'Update Reflection' : 'Save to ' + activeCompanion().stageLabel + ' Log' }}
            </button>
            <button
              type="button"
              (click)="handoffDraftToChat()"
              [disabled]="!draftNote().trim()"
              class="px-3.5 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Reflect with {{ activeCompanion().name }} →
            </button>
          </div>
        </form>

        <!-- Saved Personal Reflections Timeline -->
        <div class="lg:col-span-7 atelier-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#222228]">
            <div class="flex items-center gap-2.5">
              <h3 class="text-sm font-semibold text-[#ECECEF] whitespace-nowrap">
                Personal Timeline ({{ filteredEntries().length }})
              </h3>
              <button
                type="button"
                (click)="pinnedOnly.set(!pinnedOnly())"
                [attr.aria-pressed]="pinnedOnly()"
                [class]="
                  pinnedOnly()
                    ? 'px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                    : 'px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#0E0E12] border border-[#26262C] text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                "
              >
                Pinned Only
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <select
                [ngModel]="filterStage()"
                (ngModelChange)="filterStage.set($event)"
                name="journalFilterStage"
                aria-label="Filter reflections by Sak Cycle stage"
                class="px-2.5 py-1.5 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-md text-[#ECECEF]"
              >
                <option value="all">All 6 Stages</option>
                @for (comp of companions; track comp.stage) {
                  <option [value]="comp.stage">{{ comp.step }} · {{ comp.stageLabel }} ({{ comp.name }})</option>
                }
              </select>

              @if (availableTags().length > 0) {
                <select
                  [ngModel]="filterTag()"
                  (ngModelChange)="filterTag.set($event)"
                  name="journalFilterTag"
                  aria-label="Filter reflections by tag"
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
                placeholder="Search emotions, notes, #tags..."
                class="px-3 py-1.5 text-xs bg-[#08080A] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-md text-[#ECECEF] placeholder-[#6B6E78] w-44 sm:w-52"
              />
            </div>
          </div>

          <!-- Undo Delete Recovery Banner -->
          @if (lastDeletedEntry(); as deleted) {
            <div class="px-4 py-2.5 rounded-lg bg-[#14110C] border border-[#4D3D1A] flex items-center justify-between gap-3 text-xs">
              <span class="text-[#C0C2C9]">
                Removed reflection &ldquo;{{ deleted.title }}&rdquo;.
              </span>
              <button
                type="button"
                (click)="undoDelete()"
                class="font-mono font-semibold text-[var(--accent-bright)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Undo Delete
              </button>
            </div>
          }

          @if (filteredEntries().length === 0) {
            <div class="py-12 px-4 text-center space-y-3">
              <p class="font-display text-xl text-[var(--accent-bright)]">
                {{ entries().length === 0 ? 'A quiet space for your fresh start' : 'No matching reflections' }}
              </p>
              <p class="text-xs sm:text-sm text-[#8E919B] max-w-md mx-auto leading-relaxed">
                @if (entries().length === 0) {
                  Pick how you feel on the left — Dream with SakThai, Hope with SakKing, Care with SakSit,
                  Joy with SakTan, Trust with SakJules, or Growth with SakSee. Every note stays private in local storage.
                } @else {
                  Try clearing your stage, tag, pinned, or search filter to view all saved reflections.
                }
              </p>
              @if (entries().length > 0) {
                <button
                  type="button"
                  (click)="resetFilters()"
                  class="px-3.5 py-1.5 text-xs font-mono text-[var(--accent-bright)] bg-[#14120D] border border-[#4D3D1A] hover:border-[var(--accent)] rounded-lg cursor-pointer"
                >
                  Reset Filters
                </button>
              }
            </div>
          } @else {
            <div class="space-y-3 max-h-[640px] overflow-y-auto pr-1">
              @for (entry of filteredEntries(); track entry.id) {
                <article
                  [class]="
                    entry.pinned
                      ? 'p-4 rounded-xl bg-[#0F0E0B] border border-[#4D3D1A] transition-colors space-y-2.5'
                      : 'p-4 rounded-xl bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] transition-colors space-y-2.5'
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

                  <div class="pt-2.5 border-t border-[#1A1A20] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      (click)="reflectWithSakthai.emit({ stage: entry.stage, prompt: buildChatPrompt(entry) })"
                      class="text-[var(--accent-bright)] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Reflect with {{ entry.companion }} →
                    </button>

                    <div class="flex items-center gap-3 font-mono text-[11px]">
                      <button
                        type="button"
                        (click)="togglePin(entry.id)"
                        class="text-[#9EA0AA] hover:text-[var(--accent-bright)] cursor-pointer"
                      >
                        {{ entry.pinned ? 'Unpin' : 'Pin' }}
                      </button>
                      <button
                        type="button"
                        (click)="startEdit(entry)"
                        class="text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        (click)="deleteEntry(entry.id)"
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
  readonly presetTags = REFLECTION_PRESET_TAGS;
  readonly hexRings = HEX_RING_POLYGONS;
  readonly hexAxes = HEX_AXIS_POINTS;
  readonly storyAssetPath = SAK_STORY_ASSET_PATH;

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

  readonly isSynthMuted = computed(
    () => !this.audio.enabled() || this.audio.cycleAudioMuted() || this.audio.ambientVolume() <= 0
  );

  readonly effectiveVolumePercent = computed(() =>
    this.isSynthMuted() ? 0 : Math.round(this.audio.ambientVolume() * 100)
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

  intensityLabel(score: number): string {
    return INTENSITY_LABELS[score] ?? "Steady";
  }

  stageCompanionName(stage: HouseOfSakAgentId): string {
    const comp = getSakCompanion(stage);
    return `${comp.stageLabel} (${comp.name})`;
  }

  async toggleStoryReader(): Promise<void> {
    const next = !this.storyOpen();
    this.storyOpen.set(next);
    if (!next || this.storyMarkdown()) return;

    this.storyLoading.set(true);
    try {
      const res = await fetch(SAK_STORY_ASSET_PATH);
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

  hasEntryForStage(stage: HouseOfSakAgentId): boolean {
    return this.entries().some((e) => e.stage === stage);
  }

  stageCount(stage: HouseOfSakAgentId): number {
    return this.entries().filter((e) => e.stage === stage).length;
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
