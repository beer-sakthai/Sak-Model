import { CommonModule } from "@angular/common";
import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  computed,
  signal,
} from "@angular/core";
import type {
  BenchmarkLogEvent,
  HouseOfSakBenchmarkResult,
} from "../../types/studio";
import {
  type TerminalBadgeTone,
  advanceTypewriterProgress,
  countGraphemes,
  deriveTerminalStreamState,
  sliceTypewriterText,
} from "../utils/terminal-typewriter";
import {
  TerminalStreamPanelComponent,
  type TerminalAgentFilter,
  type TerminalLevelFilter,
} from "./benchmark-terminal/terminal-stream-panel.component";
import {
  TerminalDiffPanelComponent,
  type TerminalDiffFilter,
  computeTerminalDiff,
  formatUnifiedDiffText,
} from "./benchmark-terminal/terminal-diff-panel.component";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";
import { runViewTransition } from "../utils/view-transition";

type TerminalViewMode = "stream" | "diff";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

@Component({
  selector: "app-benchmark-terminal",
  standalone: true,
  imports: [
    CommonModule,
    TerminalStreamPanelComponent,
    TerminalDiffPanelComponent,
    SlidingTabIndicatorDirective,
  ],
  template: `
    <section class="atelier-panel rounded-2xl overflow-hidden">
      <div class="metallic-hairline"></div>
      <!-- Terminal Header Bar -->
      <div class="px-4 sm:px-5 py-3.5 bg-[#121216] border-b border-[#26262C] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs">
          <div class="flex items-center gap-2.5">
            <span class="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span class="w-2 h-2 rounded-full bg-[#D4AF37]"></span>
              <span class="w-2 h-2 rounded-full bg-[#C0C2C9]"></span>
              <span class="w-2 h-2 rounded-full bg-[#B87333]"></span>
            </span>
            <h2 class="text-sm font-semibold text-[#ECECEF]">
              Live Execution Terminal
            </h2>
          </div>

          <!-- Glowing Live Stream Status Badge -->
          <span
            [class]="statusBadgeClasses()"
            role="status"
            aria-live="polite"
          >
            <span [class]="statusDotClasses()" aria-hidden="true"></span>
            <span>{{ activeBadgeLabel() }}</span>
          </span>

          <!-- Active Sak Cycle Stage Glowing Badge (shown while streaming / typing) -->
          @if (isVisuallyStreaming() && streamStatus().activeStageLabel) {
            <span [class]="stageBadgeClasses(streamStatus().activeStageTone)">
              <span>{{ streamStatus().activeStageLabel }}</span>
            </span>
          }

          <!-- Terminal View Switcher: Live Stream | Regression Diff -->
          <div
            sakTabRail
            [sakTabKey]="viewMode()"
            class="sak-tab-rail inline-flex items-center gap-0.5 p-0.5 bg-[#0A0A0D] border border-[#26262C] rounded-lg"
          >
            <span class="sak-tab-pill" aria-hidden="true"></span>
            <button
              type="button"
              data-sound="tab"
              [attr.data-tab-active]="viewMode() === 'stream'"
              (click)="setViewMode('stream')"
              [class]="
                viewMode() === 'stream'
                  ? 'px-2.5 py-1 text-[11px] font-semibold rounded text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap'
              "
            >
              Live Stream ({{ logsSignal().length }})
            </button>
            <button
              type="button"
              data-sound="tab"
              [attr.data-tab-active]="viewMode() === 'diff'"
              (click)="setViewMode('diff')"
              [class]="
                viewMode() === 'diff'
                  ? 'px-2.5 py-1 text-[11px] font-semibold rounded text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap'
                  : 'px-2.5 py-1 text-[11px] font-medium rounded text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap'
              "
            >
              Regression Diff ({{ savedRunsSignal().length }})
            </button>
          </div>

          @if (viewMode() === 'stream' && latestElapsedMs() > 0) {
            <span class="font-mono text-[var(--accent-bright)] tabular-nums">
              {{ latestElapsedMs() }} ms elapsed
            </span>
          }
          @if (activeModel && viewMode() === 'stream') {
            <span class="font-mono text-[#7D808A] truncate max-w-[220px] hidden xl:inline">
              {{ activeModel }}
            </span>
          }
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          @if (streaming) {
            <button
              type="button"
              (click)="stopStream.emit()"
              class="px-3 py-1.5 text-xs font-semibold text-[#ECECEF] bg-[#21150D] border border-[var(--accent-secondary)] rounded-md hover:border-[var(--accent-bright)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Stop Stream
            </button>
          }

          @if (viewMode() === 'stream') {
            <button
              type="button"
              (click)="toggleTypewriterMode()"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              title="Toggle smooth typewriter animation or instant reveal"
            >
              Type: {{ typewriterEnabled() ? 'Smooth' : 'Instant' }}
            </button>
            <button
              type="button"
              (click)="autoScroll.set(!autoScroll())"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Follow: {{ autoScroll() ? 'ON' : 'OFF' }}
            </button>
            <button
              type="button"
              (click)="expandAll.set(!expandAll())"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Payloads: {{ expandAll() ? 'Open' : 'Compact' }}
            </button>
            <button
              type="button"
              (click)="copyLogs()"
              [disabled]="filteredLogs().length === 0"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              {{ copied() ? 'Copied' : 'Copy' }}
            </button>
            <button
              type="button"
              (click)="downloadLogFile()"
              [disabled]="filteredLogs().length === 0"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export .log
            </button>
            <button
              type="button"
              (click)="handleClear()"
              [disabled]="logsSignal().length === 0 || streaming"
              class="px-2.5 py-1.5 text-xs font-medium text-[#8E919B] hover:text-[#D68E5C] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Clear
            </button>
          } @else {
            <button
              type="button"
              (click)="swapDiffRuns()"
              [disabled]="savedRunsSignal().length < 2"
              class="px-2.5 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Swap A ⇄ B
            </button>
            <button
              type="button"
              (click)="copyDiff()"
              [disabled]="!terminalDiff()"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              {{ diffCopied() ? 'Copied' : 'Copy Diff' }}
            </button>
            <button
              type="button"
              (click)="downloadDiffFile()"
              [disabled]="!terminalDiff()"
              class="px-2.5 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#0B0B0D] border border-[#26262C] hover:border-[var(--accent)] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Export .diff
            </button>
          }
        </div>
      </div>

      <!-- LIVE STREAM MODE -->
      @if (viewMode() === 'stream') {
        <app-terminal-stream-panel
          class="block sak-view-enter"
          [levelFilter]="levelFilter()"
          [agentFilter]="agentFilter()"
          [searchTerm]="searchTerm()"
          [showTokenRibbon]="showTokenRibbon()"
          [isTokenRibbonTyping]="isTokenRibbonTyping()"
          [streamStatus]="streamStatus()"
          [visibleTokenText]="visibleTokenText()"
          [filteredLogs]="filteredLogs()"
          [totalLogsCount]="logsSignal().length"
          [lastLogId]="lastLogId()"
          [streaming]="streamingSignal()"
          [typewriterEnabled]="typewriterEnabled()"
          [rowRevealMap]="rowRevealMap()"
          [activeTypingRowId]="activeTypingRowId()"
          [expandAll]="expandAll()"
          [expandedIds]="expandedIds()"
          (levelFilterChange)="levelFilter.set($event)"
          (agentFilterChange)="agentFilter.set($event)"
          (searchTermChange)="searchTerm.set($event)"
          (toggleRow)="toggleRow($event)"
        />
      } @else {
        <app-terminal-diff-panel
          class="block sak-view-enter"
          [savedRuns]="savedRunsSignal()"
          [effectiveBaseId]="effectiveBaseId()"
          [effectiveCandId]="effectiveCandId()"
          [diffFilter]="diffFilter()"
          [terminalDiff]="terminalDiff()"
          [filteredDiffRows]="filteredDiffRows()"
          [streaming]="streaming"
          (selectedBaseIdChange)="selectedBaseId.set($event)"
          (selectedCandIdChange)="selectedCandId.set($event)"
          (diffFilterChange)="diffFilter.set($event)"
          (requestRun)="requestRun.emit()"
        />
      }
    </section>
  `,
})
export class BenchmarkTerminalComponent implements OnChanges, OnDestroy {
  @Input() logs: BenchmarkLogEvent[] = [];
  @Input() streaming = false;
  @Input() activeModel = "";
  @Input() savedRuns: HouseOfSakBenchmarkResult[] = [];

  @Output() clearLogs = new EventEmitter<void>();
  @Output() stopStream = new EventEmitter<void>();
  @Output() requestRun = new EventEmitter<void>();

  @ViewChild(TerminalStreamPanelComponent) streamPanel?: TerminalStreamPanelComponent;

  readonly viewMode = signal<TerminalViewMode>("stream");
  readonly logsSignal = signal<BenchmarkLogEvent[]>([]);
  readonly streamingSignal = signal<boolean>(false);
  readonly savedRunsSignal = signal<HouseOfSakBenchmarkResult[]>([]);
  readonly levelFilter = signal<TerminalLevelFilter>("all");
  readonly agentFilter = signal<TerminalAgentFilter>("all");
  readonly diffFilter = signal<TerminalDiffFilter>("all");
  readonly selectedBaseId = signal<string | null>(null);
  readonly selectedCandId = signal<string | null>(null);
  readonly searchTerm = signal<string>("");
  readonly autoScroll = signal<boolean>(true);
  readonly expandAll = signal<boolean>(false);
  readonly expandedIds = signal<Set<string>>(new Set());
  readonly copied = signal<boolean>(false);
  readonly diffCopied = signal<boolean>(false);
  readonly typewriterEnabled = signal<boolean>(!prefersReducedMotion());

  // Typewriter animation reactive state
  readonly rowRevealMap = signal<Record<string, number>>({});
  readonly activeTypingRowId = signal<string | null>(null);
  private readonly tokenVisibleUnits = signal<number>(0);

  // Internal animation bookkeeping (non-reactive for zero GC churn per rAF frame)
  private readonly seenLogIds = new Set<string>();
  private readonly rowProgressMap = new Map<string, number>();
  private readonly rowTargetLengthMap = new Map<string, number>();
  private readonly typingQueue: string[] = [];
  private currentTokenText = "";
  private currentTokenCaseKey: string | null = null;
  private tokenProgress = 0;
  private tokenTargetLength = 0;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;
  private diffCopiedTimer: ReturnType<typeof setTimeout> | null = null;

  readonly streamStatus = computed(() =>
    deriveTerminalStreamState(this.logsSignal(), this.streamingSignal())
  );

  readonly lastLogId = computed(() => {
    const list = this.logsSignal();
    return list.length > 0 ? list[list.length - 1].id : null;
  });

  readonly isTokenRibbonTyping = computed(() => {
    if (!this.typewriterEnabled()) return false;
    const text = this.streamStatus().liveTokenText;
    if (!text) return false;
    return this.tokenVisibleUnits() < countGraphemes(text);
  });

  readonly isVisuallyStreaming = computed(() => {
    return (
      this.streamingSignal() ||
      this.activeTypingRowId() !== null ||
      this.isTokenRibbonTyping()
    );
  });

  readonly showTokenRibbon = computed(() => {
    return (
      this.viewMode() === "stream" &&
      this.streamStatus().liveTokenText.trim().length > 0
    );
  });

  readonly visibleTokenText = computed(() => {
    const full = this.streamStatus().liveTokenText;
    if (!full) return "";
    if (!this.typewriterEnabled()) return full;
    return sliceTypewriterText(full, this.tokenVisibleUnits());
  });

  readonly activeBadgeLabel = computed(() => {
    const status = this.streamStatus();
    if (status.isActive) return status.badgeLabel;
    if (this.isTokenRibbonTyping() || this.activeTypingRowId() !== null) {
      return status.liveTokenSource === "gguf" ? "Streaming Tokens" : "Streaming Output";
    }
    return status.badgeLabel;
  });

  readonly latestElapsedMs = computed(() => {
    const list = this.logsSignal();
    return list.length > 0 ? list[list.length - 1].elapsedMs : 0;
  });

  readonly filteredLogs = computed(() => {
    const level = this.levelFilter();
    const agent = this.agentFilter();
    const q = this.searchTerm().trim().toLowerCase();

    return this.logsSignal().filter((ev) => {
      if (level === "alerts") {
        if (ev.level !== "warn" && ev.level !== "error") return false;
      } else if (level !== "all" && ev.level !== level) {
        return false;
      }
      if (agent !== "all" && ev.agent !== agent) {
        return false;
      }
      if (q) {
        const hay = `${ev.stage} ${ev.agent ?? ""} ${ev.message} ${ev.detail ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly effectiveCandId = computed(() => {
    const runs = this.savedRunsSignal();
    const chosen = this.selectedCandId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[0]?.evaluatedAt ?? "";
  });

  readonly effectiveBaseId = computed(() => {
    const runs = this.savedRunsSignal();
    const chosen = this.selectedBaseId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[1]?.evaluatedAt ?? runs[0]?.evaluatedAt ?? "";
  });

  readonly terminalDiff = computed(() =>
    computeTerminalDiff(this.savedRunsSignal(), this.effectiveBaseId(), this.effectiveCandId())
  );

  readonly filteredDiffRows = computed(() => {
    const diff = this.terminalDiff();
    if (!diff) return [];
    const filter = this.diffFilter();
    if (filter === "regressions") return diff.rows.filter((r) => r.status === "regressed");
    if (filter === "changes") return diff.rows.filter((r) => r.status !== "steady");
    return diff.rows;
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["streaming"]) {
      this.streamingSignal.set(Boolean(this.streaming));
    }

    if (changes["logs"]) {
      const incoming = this.logs ?? [];
      this.logsSignal.set(incoming);
      this.ingestLogsForTypewriter(incoming);
      this.scrollToBottomIfFollowing();
    }

    if (changes["savedRuns"]) {
      this.savedRunsSignal.set(this.savedRuns ?? []);
    }
  }

  ngOnDestroy(): void {
    this.stopAnimationLoop();
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    if (this.diffCopiedTimer) clearTimeout(this.diffCopiedTimer);
  }

  setViewMode(mode: TerminalViewMode): void {
    if (this.viewMode() === mode) return;
    runViewTransition(() => {
      this.viewMode.set(mode);
    });
  }

  toggleTypewriterMode(): void {
    const next = !this.typewriterEnabled();
    this.typewriterEnabled.set(next);
    if (!next) {
      this.flushAllPendingTypewriter();
    }
  }

  statusBadgeClasses(): string {
    const status = this.streamStatus();
    const glowing = this.isVisuallyStreaming();
    if (glowing) {
      const tone: TerminalBadgeTone = status.isActive ? status.badgeTone : "gold";
      return `terminal-glow-badge terminal-glow-badge--${tone} terminal-glow-badge--active`;
    }
    if (status.phase === "error") {
      return "terminal-glow-badge terminal-glow-badge--copper";
    }
    return "terminal-glow-badge terminal-glow-badge--settled";
  }

  statusDotClasses(): string {
    const status = this.streamStatus();
    const glowing = this.isVisuallyStreaming();
    if (glowing) {
      const tone: TerminalBadgeTone = status.isActive ? status.badgeTone : "gold";
      return `terminal-glow-dot terminal-glow-dot--${tone} terminal-glow-dot--pulsing`;
    }
    if (status.phase === "error") {
      return "terminal-glow-dot terminal-glow-dot--copper";
    }
    if (status.phase === "complete") {
      return "terminal-glow-dot terminal-glow-dot--silver";
    }
    return "w-1.5 h-1.5 rounded-full bg-[#6B6E78] shrink-0";
  }

  stageBadgeClasses(tone: TerminalBadgeTone): string {
    return `terminal-glow-badge terminal-glow-badge--${tone}`;
  }

  private ingestLogsForTypewriter(incoming: BenchmarkLogEvent[]): void {
    if (incoming.length === 0) {
      this.resetTypewriterState();
      return;
    }

    const firstId = incoming[0].id;
    if (this.seenLogIds.size > 0 && !this.seenLogIds.has(firstId)) {
      this.resetTypewriterState();
    }

    const animateIncoming = this.typewriterEnabled() && (this.streamingSignal() || this.seenLogIds.size > 0 || incoming.length <= 24);
    const nextRevealSnapshot: Record<string, number> = { ...this.rowRevealMap() };
    let queuedAny = false;

    for (const ev of incoming) {
      if (this.seenLogIds.has(ev.id)) continue;
      this.seenLogIds.add(ev.id);

      const totalUnits = countGraphemes(ev.message);
      this.rowTargetLengthMap.set(ev.id, totalUnits);

      if (animateIncoming && totalUnits > 0) {
        this.rowProgressMap.set(ev.id, 0);
        nextRevealSnapshot[ev.id] = 0;
        this.typingQueue.push(ev.id);
        queuedAny = true;
      } else {
        this.rowProgressMap.set(ev.id, totalUnits);
        nextRevealSnapshot[ev.id] = totalUnits;
      }
    }

    this.rowRevealMap.set(nextRevealSnapshot);

    const status = this.streamStatus();
    const nextTokenText = status.liveTokenText;
    const nextCaseKey = status.activeCaseId ?? status.activeStage ?? null;

    if (!nextTokenText) {
      this.currentTokenText = "";
      this.currentTokenCaseKey = null;
      this.tokenProgress = 0;
      this.tokenTargetLength = 0;
      this.tokenVisibleUnits.set(0);
    } else {
      const targetLen = countGraphemes(nextTokenText);
      const isContinuation =
        this.currentTokenCaseKey === nextCaseKey &&
        this.currentTokenText.length > 0 &&
        nextTokenText.startsWith(this.currentTokenText);

      this.currentTokenCaseKey = nextCaseKey;
      this.currentTokenText = nextTokenText;
      this.tokenTargetLength = targetLen;

      if (!this.typewriterEnabled()) {
        this.tokenProgress = targetLen;
        this.tokenVisibleUnits.set(targetLen);
      } else if (!isContinuation) {
        this.tokenProgress = 0;
        this.tokenVisibleUnits.set(0);
        queuedAny = true;
      } else if (this.tokenProgress < targetLen) {
        queuedAny = true;
      }
    }

    if (queuedAny && this.typewriterEnabled()) {
      this.ensureAnimationLoop();
    }
  }

  private ensureAnimationLoop(): void {
    if (this.rafId !== null) return;
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      this.flushAllPendingTypewriter();
      return;
    }

    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const deltaMs = Math.max(0, now - this.lastFrameMs);
      this.lastFrameMs = now;

      let workRemaining = false;

      while (this.typingQueue.length > 0) {
        const headId = this.typingQueue[0];
        const target = this.rowTargetLengthMap.get(headId) ?? 0;
        const current = this.rowProgressMap.get(headId) ?? 0;

        if (current >= target) {
          this.typingQueue.shift();
          continue;
        }

        const queueBoost = Math.min(280, Math.max(0, this.typingQueue.length - 1) * 42);
        const step = advanceTypewriterProgress(current, target, deltaMs, 155 + queueBoost);
        this.rowProgressMap.set(headId, step.progress);

        this.rowRevealMap.update((prev) => ({
          ...prev,
          [headId]: step.visibleCount,
        }));

        if (step.done) {
          this.typingQueue.shift();
        } else {
          this.activeTypingRowId.set(headId);
          workRemaining = true;
        }
        break;
      }

      if (this.typingQueue.length === 0) {
        if (this.activeTypingRowId() !== null) {
          this.activeTypingRowId.set(null);
        }
      } else if (!workRemaining) {
        this.activeTypingRowId.set(this.typingQueue[0] ?? null);
        workRemaining = true;
      }

      if (this.tokenTargetLength > 0 && this.tokenProgress < this.tokenTargetLength) {
        const tokenStep = advanceTypewriterProgress(
          this.tokenProgress,
          this.tokenTargetLength,
          deltaMs,
          125
        );
        this.tokenProgress = tokenStep.progress;
        this.tokenVisibleUnits.set(tokenStep.visibleCount);
        if (!tokenStep.done) {
          workRemaining = true;
        }
      }

      this.scrollToBottomIfFollowing();

      if (workRemaining && this.typewriterEnabled()) {
        this.rafId = window.requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private flushAllPendingTypewriter(): void {
    this.stopAnimationLoop();
    this.typingQueue.length = 0;
    this.activeTypingRowId.set(null);

    const fullMap: Record<string, number> = {};
    for (const [id, target] of this.rowTargetLengthMap.entries()) {
      this.rowProgressMap.set(id, target);
      fullMap[id] = target;
    }
    this.rowRevealMap.set(fullMap);

    this.tokenProgress = this.tokenTargetLength;
    this.tokenVisibleUnits.set(this.tokenTargetLength);
  }

  private resetTypewriterState(): void {
    this.stopAnimationLoop();
    this.seenLogIds.clear();
    this.rowProgressMap.clear();
    this.rowTargetLengthMap.clear();
    this.typingQueue.length = 0;
    this.rowRevealMap.set({});
    this.activeTypingRowId.set(null);
    this.currentTokenText = "";
    this.currentTokenCaseKey = null;
    this.tokenProgress = 0;
    this.tokenTargetLength = 0;
    this.tokenVisibleUnits.set(0);
  }

  private stopAnimationLoop(): void {
    if (this.rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  private scrollToBottomIfFollowing(): void {
    if (!this.autoScroll() || this.viewMode() !== "stream") return;
    queueMicrotask(() => {
      this.streamPanel?.scrollToBottom();
    });
  }

  swapDiffRuns(): void {
    const prevBase = this.effectiveBaseId();
    const prevCand = this.effectiveCandId();
    this.selectedBaseId.set(prevCand);
    this.selectedCandId.set(prevBase);
  }

  toggleRow(id: string): void {
    this.expandedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  handleClear(): void {
    this.expandedIds.set(new Set());
    this.resetTypewriterState();
    this.clearLogs.emit();
  }

  private formatPlainText(): string {
    return this.filteredLogs()
      .map((ev) => {
        const header = `[+${ev.elapsedMs}ms] [${ev.level.toUpperCase()}] [${ev.stage}]${ev.agent ? ` [${ev.agent}]` : ""} ${ev.message}`;
        return ev.detail ? `${header}\n  ${ev.detail.replace(/\n/g, "\n  ")}` : header;
      })
      .join("\n");
  }

  async copyLogs(): Promise<void> {
    const text = this.formatPlainText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      if (this.copiedTimer) clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }

  downloadLogFile(): void {
    const text = this.formatPlainText();
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-benchmark-trace-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async copyDiff(): Promise<void> {
    const text = formatUnifiedDiffText(this.terminalDiff());
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.diffCopied.set(true);
      if (this.diffCopiedTimer) clearTimeout(this.diffCopiedTimer);
      this.diffCopiedTimer = setTimeout(() => this.diffCopied.set(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }

  downloadDiffFile(): void {
    const text = formatUnifiedDiffText(this.terminalDiff());
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-regression-${Date.now()}.diff`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
