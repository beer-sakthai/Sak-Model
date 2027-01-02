import { CommonModule } from "@angular/common";
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type {
  BenchmarkLogEvent,
  BenchmarkLogLevel,
  HouseOfSakAgentId,
} from "../../../types/studio";
import {
  deriveTerminalStreamState,
  sliceTypewriterText,
} from "../../utils/terminal-typewriter";

export type TerminalLevelFilter = "all" | "agent" | "runtime" | "metric" | "alerts";
export type TerminalAgentFilter = "all" | HouseOfSakAgentId;
export type TerminalStreamState = ReturnType<typeof deriveTerminalStreamState>;

const LEVEL_OPTIONS: Array<{ id: TerminalLevelFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "agent", label: "Agent" },
  { id: "runtime", label: "Runtime" },
  { id: "metric", label: "Metric" },
  { id: "alerts", label: "Warn / Err" },
];

const AGENT_OPTIONS: Array<{ id: TerminalAgentFilter; label: string }> = [
  { id: "all", label: "All Stages" },
  { id: "dream", label: "Dream" },
  { id: "hope", label: "Hope" },
  { id: "care", label: "Care" },
  { id: "joy", label: "Joy" },
  { id: "trust", label: "Trust" },
  { id: "growth", label: "Growth" },
];

@Component({
  selector: "app-terminal-stream-panel",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Filter & Search Rail -->
    <div class="px-4 sm:px-5 py-2.5 bg-[#0B0B0D] border-b border-[#222228] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <!-- Level filter -->
        <div class="inline-flex items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg">
          @for (opt of levelOptions; track opt.id) {
            <button
              type="button"
              (click)="levelFilterChange.emit(opt.id)"
              [class]="
                levelFilter === opt.id
                  ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
              "
            >
              {{ opt.label }}
            </button>
          }
        </div>

        <!-- Sak Cycle stage filter -->
        <div class="inline-flex flex-wrap items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg">
          @for (ag of agentOptions; track ag.id) {
            <button
              type="button"
              (click)="agentFilterChange.emit(ag.id)"
              [class]="
                agentFilter === ag.id
                  ? 'px-2.5 py-1 text-[11px] font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
              "
            >
              {{ ag.label }}
            </button>
          }
        </div>
      </div>

      <input
        type="text"
        [ngModel]="searchTerm"
        (ngModelChange)="searchTermChange.emit($event)"
        placeholder="Filter events by stage, tool, prompt, or ms..."
        class="w-full xl:w-72 px-3 py-1.5 text-xs font-mono bg-[#141418] border border-[#26262C] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
      />
    </div>

    <!-- Live Model Token Generation Ribbon (Typewriter Stream Preview) -->
    @if (showTokenRibbon) {
      <div class="terminal-token-ribbon px-4 sm:px-5 py-3">
        @if (isTokenRibbonTyping || streamStatus.isGeneratingTokens) {
          <div class="terminal-token-ribbon-sheen" aria-hidden="true"></div>
        }
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div class="flex flex-wrap items-center gap-2">
            <span [class]="tokenRibbonBadgeClasses()">
              <span [class]="tokenRibbonDotClasses()" aria-hidden="true"></span>
              <span>
                {{
                  streamStatus.liveTokenSource === 'gguf'
                    ? (isTokenRibbonTyping || streamStatus.isGeneratingTokens ? 'Live GGUF Token Stream' : 'GGUF Output Captured')
                    : (isTokenRibbonTyping || streamStatus.isGeneratingTokens ? 'Streaming Model Output' : 'Latest Model Output')
                }}
              </span>
            </span>
            @if (streamStatus.activeStageLabel) {
              <span class="font-mono text-[11px] text-[#C5C7D0]">
                {{ streamStatus.activeStageLabel }}
              </span>
            }
          </div>

          <div class="flex items-center gap-3 font-mono text-[11px] tabular-nums">
            @if (streamStatus.totalTokens > 0) {
              <span class="text-[#F0D37A]">
                {{ streamStatus.totalTokens }} tok
              </span>
            }
            @if (streamStatus.tokensPerSec) {
              <span class="text-[#C0C2C9]">
                {{ streamStatus.tokensPerSec }} tok/s
              </span>
            }
            @if (streamStatus.completedCases > 0) {
              <span class="text-[#8E919B]">
                {{ streamStatus.completedCases }} scored
              </span>
            }
          </div>
        </div>

        <div class="font-mono text-xs leading-relaxed text-[#ECECEF] bg-[#070709]/90 border border-[#25252D] rounded-lg px-3.5 py-2.5 max-h-[110px] overflow-y-auto whitespace-pre-wrap break-words">
          <span>{{ visibleTokenText }}</span>@if (isTokenRibbonTyping || streamStatus.isGeneratingTokens) {<span class="terminal-typewriter-caret" aria-hidden="true"></span>}
        </div>
      </div>
    }

    <!-- Streaming Log Viewport -->
    <div
      #scrollContainer
      class="bg-[#070708] font-mono text-xs leading-relaxed max-h-[340px] min-h-[190px] overflow-y-auto divide-y divide-[#141418]"
    >
      @if (filteredLogs.length === 0) {
        <div class="py-12 px-6 text-center space-y-1.5">
          <p class="text-sm font-sans font-medium text-[#B5B7C0]">
            @if (totalLogsCount === 0) {
              Terminal stream idle — click Run Agent Benchmark to observe real-time Sak Cycle execution
            } @else {
              No log events match your active filters
            }
          </p>
          <p class="text-xs font-sans text-[#7D808A]">
            Streams live SSE events from the Express benchmark pipeline: suite init, agent dispatch, local GGUF token chunks, routing accuracy, and tool-call JSON payloads.
          </p>
        </div>
      } @else {
        @for (ev of filteredLogs; track ev.id) {
          <div
            (click)="ev.detail ? toggleRow.emit(ev.id) : null"
            [class]="rowContainerClass(ev)"
          >
            <div class="flex items-start gap-2.5 sm:gap-3">
              <span class="text-[#6B6E78] tabular-nums shrink-0 w-[62px]">
                +{{ ev.elapsedMs }}ms
              </span>

              <span [class]="levelClass(ev.level) + ' shrink-0 w-[60px] font-semibold uppercase'">
                {{ ev.level }}
              </span>

              <span class="text-[#8E919B] shrink-0 w-[108px] truncate hidden sm:inline">
                {{ ev.stage }}
              </span>

              @if (ev.agent) {
                <span [class]="agentCellClass(ev)">
                  {{ ev.agent }}
                </span>
              } @else {
                <span class="text-[#4B4D57] shrink-0 w-[54px]">cycle</span>
              }

              <span class="text-[#ECECEF] flex-1 min-w-0 break-words">
                <span>{{ visibleMessageFor(ev) }}</span>@if (isRowActivelyTyping(ev.id)) {<span class="terminal-typewriter-caret" aria-hidden="true"></span>}
              </span>

              @if (ev.stage === 'gguf_stream' && ev.tokenCount) {
                <span class="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-[#1A160B] border border-[#D4AF37]/40 text-[10px] text-[#F0D37A] tabular-nums shrink-0">
                  {{ ev.tokenCount }} tok
                </span>
              }

              @if (ev.detail) {
                <span class="text-[#7D808A] shrink-0 text-[11px] select-none">
                  {{ isExpanded(ev.id) ? 'hide' : 'inspect' }}
                </span>
              }
            </div>

            @if (ev.detail && isExpanded(ev.id)) {
              <pre class="mt-2 sm:ml-[62px] p-3 rounded-lg bg-[#0D0D11] border border-[#222228] text-[11px] text-[#C5C7D0] whitespace-pre-wrap break-words overflow-x-auto">{{ ev.detail }}</pre>
            }
          </div>
        }
      }
    </div>
  `,
})
export class TerminalStreamPanelComponent {
  readonly levelOptions = LEVEL_OPTIONS;
  readonly agentOptions = AGENT_OPTIONS;

  @ViewChild("scrollContainer") scrollContainer?: ElementRef<HTMLDivElement>;

  @Input() levelFilter: TerminalLevelFilter = "all";
  @Input() agentFilter: TerminalAgentFilter = "all";
  @Input() searchTerm = "";
  @Input() showTokenRibbon = false;
  @Input() isTokenRibbonTyping = false;
  @Input() streamStatus: TerminalStreamState = deriveTerminalStreamState([], false);
  @Input() visibleTokenText = "";
  @Input() filteredLogs: BenchmarkLogEvent[] = [];
  @Input() totalLogsCount = 0;
  @Input() lastLogId: string | null = null;
  @Input() streaming = false;
  @Input() typewriterEnabled = true;
  @Input() rowRevealMap: Record<string, number> = {};
  @Input() activeTypingRowId: string | null = null;
  @Input() expandAll = false;
  @Input() expandedIds: Set<string> = new Set();

  @Output() levelFilterChange = new EventEmitter<TerminalLevelFilter>();
  @Output() agentFilterChange = new EventEmitter<TerminalAgentFilter>();
  @Output() searchTermChange = new EventEmitter<string>();
  @Output() toggleRow = new EventEmitter<string>();

  scrollToBottom(): void {
    const el = this.scrollContainer?.nativeElement;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }

  tokenRibbonBadgeClasses(): string {
    const active = this.isTokenRibbonTyping || this.streamStatus.isGeneratingTokens;
    return active
      ? "terminal-glow-badge terminal-glow-badge--gold terminal-glow-badge--active"
      : "terminal-glow-badge terminal-glow-badge--settled";
  }

  tokenRibbonDotClasses(): string {
    const active = this.isTokenRibbonTyping || this.streamStatus.isGeneratingTokens;
    return active
      ? "terminal-glow-dot terminal-glow-dot--gold terminal-glow-dot--pulsing"
      : "terminal-glow-dot terminal-glow-dot--silver";
  }

  rowContainerClass(ev: BenchmarkLogEvent): string {
    const base = "px-4 sm:px-5 py-2 hover:bg-[#111116] transition-colors terminal-row-enter";
    const pointer = ev.detail ? " cursor-pointer" : "";
    const active =
      this.isRowActivelyTyping(ev.id) ||
      (this.streaming && ev.stage === "gguf_stream" && this.lastLogId === ev.id)
        ? " terminal-row-streaming"
        : "";
    return `${base}${pointer}${active}`;
  }

  agentCellClass(ev: BenchmarkLogEvent): string {
    const isCurrent = this.isRowActivelyTyping(ev.id);
    return isCurrent
      ? "text-[#F0D37A] font-semibold shrink-0 w-[54px] capitalize"
      : "text-[var(--accent)] shrink-0 w-[54px] capitalize";
  }

  levelClass(level: BenchmarkLogLevel): string {
    switch (level) {
      case "agent":
        return "text-[var(--accent-bright)]";
      case "runtime":
        return "text-[#D2D4DC]";
      case "metric":
        return "text-[var(--accent)]";
      case "warn":
      case "error":
        return "text-[var(--accent-secondary)]";
      default:
        return "text-[#9EA0AA]";
    }
  }

  visibleMessageFor(ev: BenchmarkLogEvent): string {
    if (!this.typewriterEnabled) {
      return ev.message;
    }
    const revealed = this.rowRevealMap[ev.id];
    if (revealed === undefined) {
      return ev.message;
    }
    return sliceTypewriterText(ev.message, revealed);
  }

  isRowActivelyTyping(id: string): boolean {
    return this.typewriterEnabled && this.activeTypingRowId === id;
  }

  isExpanded(id: string): boolean {
    return this.expandAll || this.expandedIds.has(id);
  }
}
