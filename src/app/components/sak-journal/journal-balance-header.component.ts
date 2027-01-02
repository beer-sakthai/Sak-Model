import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output } from "@angular/core";
import { MarkdownPipe } from "../../utils/markdown.pipe";
import {
  SAK_FAMILY_COMPANIONS,
  computeEmotionalBalance,
  getSakCompanion,
} from "../../utils/sak-journal";
import type { HouseOfSakAgentId } from "../../../types/studio";

export type JournalBalanceStats = ReturnType<typeof computeEmotionalBalance>;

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

@Component({
  selector: "app-journal-balance-header",
  standalone: true,
  imports: [CommonModule, MarkdownPipe],
  template: `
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
            (click)="toggleStory.emit()"
            [attr.aria-expanded]="storyOpen"
            [class]="
              storyOpen
                ? 'px-3.5 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1A160B] border border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap transition-colors'
                : 'px-3.5 py-2 text-xs font-medium text-[var(--accent-bright)] bg-[#14120D] border border-[#4D3D1A] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap transition-colors'
            "
          >
            {{ storyOpen ? 'Hide Sak Family Story' : 'Read Sak Family Story' }}
          </button>
          <button
            type="button"
            (click)="exportMarkdown.emit()"
            [disabled]="entriesCount === 0"
            class="px-3 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            Export MD
          </button>
          <button
            type="button"
            (click)="exportJson.emit()"
            [disabled]="entriesCount === 0"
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
              (change)="importJson.emit($event)"
              class="sr-only"
            />
          </label>
        </div>
      </div>

      <!-- Expandable Sak Family Origin Story Drawer (Loaded from /assets/aistudio/STORY_885f1e8d.md) -->
      <div
        class="sak-collapse"
        [class.sak-collapse-open]="storyOpen"
        [attr.aria-hidden]="!storyOpen"
        [attr.inert]="!storyOpen ? '' : null"
      >
        <div class="sak-collapse-inner">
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

            @if (storyLoading) {
              <p class="text-xs font-mono text-[#8E919B] py-4">Loading story...</p>
            } @else {
              <div class="prose-atelier max-w-3xl" [innerHTML]="storyMarkdown | markdown"></div>
            }
          </div>
        </div>
      </div>

      <!-- 6-Stage Sak Family Selector Grid -->
      <div class="space-y-3 pt-4 border-t border-[#222228]">
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[#C0C2C9]">Choose a Sak Family Stage to Check In</span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="text-[var(--accent-bright)] tabular-nums">
              {{ balance.completedStages }} / 6 stages logged ({{ balance.totalEntries }})
            </span>
          </div>

          <!-- Inline Background Music Loop Mute & Volume Controls -->
          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-sound="silent"
              data-audio-toggle="true"
              (click)="toggleAudioMute.emit()"
              [attr.aria-pressed]="!isBgAudioPaused"
              [attr.aria-label]="isBgAudioPaused ? 'Play background music loop' : 'Mute background music loop'"
              [class]="
                isBgAudioPaused
                  ? 'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#16110D] border border-[#4E311E] text-[var(--accent-secondary)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap'
                  : 'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#121216] border border-[#3B321C] text-[var(--accent-bright)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap'
              "
            >
              @if (isBgAudioPaused) {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <line x1="22" y1="9" x2="16" y2="15"></line>
                  <line x1="16" y1="9" x2="22" y2="15"></line>
                </svg>
                <span>Play Loop</span>
              } @else {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                </svg>
                <span>Mute Music</span>
              }
            </button>

            <label class="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#9EA0AA]">
              <span>Vol</span>
              <input
                type="range"
                min="0"
                max="100"
                step="2"
                [value]="effectiveVolumePercent"
                (input)="ambientVolumeInput.emit($event)"
                aria-label="Background music loop volume"
                class="w-20 accent-[var(--accent)] cursor-pointer"
              />
              <span class="w-10 text-right tabular-nums text-[#C0C2C9]">
                {{ isBgAudioPaused ? 'Muted' : effectiveVolumePercent + '%' }}
              </span>
            </label>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          @for (comp of companions; track comp.stage; let idx = $index) {
            <button
              type="button"
              data-sound="stage"
              (click)="selectStage.emit(comp.stage)"
              [style.--stagger-index]="idx"
              [class]="
                activeStage === comp.stage
                  ? 'sak-stagger-item p-3 text-left rounded-xl bg-[#1A160B] border border-[var(--accent)] cursor-pointer transition-all'
                  : stageCount(comp.stage) > 0
                    ? 'sak-stagger-item p-3 text-left rounded-xl bg-[#121216] border border-[#4D3D1A] hover:border-[var(--accent)] cursor-pointer transition-all'
                    : 'sak-stagger-item p-3 text-left rounded-xl bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] cursor-pointer transition-all'
              "
            >
              <div class="flex items-center justify-between text-[11px] font-mono">
                <span class="text-[var(--accent-bright)] tabular-nums">{{ comp.step }}</span>
                <span [class]="stageCount(comp.stage) > 0 ? 'text-[var(--accent-secondary)] tabular-nums' : 'text-[#5E616D]'">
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
                [attr.fill]="activeStage === axis.stage ? '#E5C158' : '#8E919B'"
                font-family="JetBrains Mono, monospace"
                font-size="8.5"
              >
                {{ axis.label }}
              </text>
            }

            <!-- Logged Emotional Distribution Polygon -->
            <polygon
              [attr.points]="radarPoints"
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
                {{ balance.totalEntries }}
              </p>
            </div>
            <div class="space-y-1">
              <p class="text-[11px] font-mono text-[#8E919B]">Cycle Covered</p>
              <p class="text-xl font-semibold text-[var(--accent-bright)] font-mono tabular-nums">
                {{ balance.completedStages }} / 6
              </p>
            </div>
            <div class="space-y-1">
              <p class="text-[11px] font-mono text-[#8E919B]">Active Streak</p>
              <p class="text-xl font-semibold text-[var(--accent-secondary)] font-mono tabular-nums">
                {{ balance.streakDays }} {{ balance.streakDays === 1 ? 'day' : 'days' }}
              </p>
            </div>
            <div class="space-y-1">
              <p class="text-[11px] font-mono text-[#8E919B]">Avg Grounding</p>
              <p class="text-xl font-semibold text-[#ECECEF] font-mono tabular-nums">
                {{ balance.totalEntries > 0 ? balance.averageIntensity.toFixed(1) + ' / 5' : '—' }}
              </p>
            </div>
          </div>

          <div class="pt-3 border-t border-[#1E1E25] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#9EA0AA]">
            @if (balance.dominantStage; as domStage) {
              <span>
                Most visited:
                <strong class="text-[var(--accent-bright)] font-semibold">
                  {{ stageCompanionName(domStage) }}
                </strong>
              </span>
              @if (balance.topEmotion; as topEmo) {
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
  `,
})
export class JournalBalanceHeaderComponent {
  readonly companions = SAK_FAMILY_COMPANIONS;
  readonly hexRings = HEX_RING_POLYGONS;
  readonly hexAxes = HEX_AXIS_POINTS;

  @Input() activeStage: HouseOfSakAgentId = "dream";
  @Input() entriesCount = 0;
  @Input() balance: JournalBalanceStats = computeEmotionalBalance([]);
  @Input() radarPoints = "";
  @Input() storyOpen = false;
  @Input() storyLoading = false;
  @Input() storyMarkdown = "";
  @Input() storyAssetPath = "";
  @Input() isBgAudioPaused = true;
  @Input() effectiveVolumePercent = 0;

  @Output() toggleStory = new EventEmitter<void>();
  @Output() exportMarkdown = new EventEmitter<void>();
  @Output() exportJson = new EventEmitter<void>();
  @Output() importJson = new EventEmitter<Event>();
  @Output() toggleAudioMute = new EventEmitter<void>();
  @Output() ambientVolumeInput = new EventEmitter<Event>();
  @Output() selectStage = new EventEmitter<HouseOfSakAgentId>();

  stageCount(stage: HouseOfSakAgentId): number {
    return this.balance.byStage.find((m) => m.stage === stage)?.count ?? 0;
  }

  stageCompanionName(stage: HouseOfSakAgentId): string {
    const comp = getSakCompanion(stage);
    return `${comp.stageLabel} (${comp.name})`;
  }
}
