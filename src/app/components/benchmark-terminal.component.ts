import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
  computed,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import type {
  BenchmarkLogEvent,
  BenchmarkLogLevel,
  HouseOfSakAgentId,
} from "../../types/studio";

type LevelFilter = "all" | "agent" | "runtime" | "metric" | "alerts";
type AgentFilter = "all" | HouseOfSakAgentId;

const LEVEL_OPTIONS: Array<{ id: LevelFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "agent", label: "Agent" },
  { id: "runtime", label: "Runtime" },
  { id: "metric", label: "Metric" },
  { id: "alerts", label: "Warn / Err" },
];

const AGENT_OPTIONS: Array<{ id: AgentFilter; label: string }> = [
  { id: "all", label: "All Stages" },
  { id: "dream", label: "Dream" },
  { id: "hope", label: "Hope" },
  { id: "care", label: "Care" },
  { id: "joy", label: "Joy" },
  { id: "trust", label: "Trust" },
  { id: "growth", label: "Growth" },
];

@Component({
  selector: "app-benchmark-terminal",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="atelier-panel rounded-2xl overflow-hidden">
      <div class="metallic-hairline"></div>
      <!-- Terminal Header Bar -->
      <div class="px-5 py-3.5 bg-[#121216] border-b border-[#26262C] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3 text-xs">
          <div class="flex items-center gap-2.5">
            <span class="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span class="w-2 h-2 rounded-full bg-[#D4AF37]"></span>
              <span class="w-2 h-2 rounded-full bg-[#C0C2C9]"></span>
              <span class="w-2 h-2 rounded-full bg-[#B87333]"></span>
            </span>
            @if (streaming) {
              <span
                class="w-2 h-2 rounded-full bg-[var(--accent-bright)] animate-pulse shrink-0"
                aria-hidden="true"
              ></span>
            }
            <h2 class="text-sm font-semibold text-[#ECECEF]">
              Live Execution Terminal
            </h2>
          </div>
          <span class="text-[#565863]" aria-hidden="true">·</span>
          <span class="font-mono text-[#9EA0AA] tabular-nums">
            {{ filteredLogs().length }} / {{ logsSignal().length }} events
          </span>
          @if (latestElapsedMs() > 0) {
            <span class="text-[#565863]" aria-hidden="true">·</span>
            <span class="font-mono text-[var(--accent-bright)] tabular-nums">
              {{ latestElapsedMs() }} ms elapsed
            </span>
          }
          @if (activeModel) {
            <span class="text-[#565863] hidden sm:inline" aria-hidden="true">·</span>
            <span class="font-mono text-[#7D808A] truncate max-w-[260px] hidden sm:inline">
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
        </div>
      </div>

      <!-- Filter & Search Rail -->
      <div class="px-5 py-2.5 bg-[#0B0B0D] border-b border-[#222228] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <!-- Level filter -->
          <div class="inline-flex items-center gap-0.5 p-0.5 bg-[#141418] border border-[#26262C] rounded-lg">
            @for (opt of levelOptions; track opt.id) {
              <button
                type="button"
                (click)="levelFilter.set(opt.id)"
                [class]="
                  levelFilter() === opt.id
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
                (click)="agentFilter.set(ag.id)"
                [class]="
                  agentFilter() === ag.id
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
          [ngModel]="searchTerm()"
          (ngModelChange)="searchTerm.set($event)"
          placeholder="Filter events by stage, tool, prompt, or ms..."
          class="w-full xl:w-72 px-3 py-1.5 text-xs font-mono bg-[#141418] border border-[#26262C] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78]"
        />
      </div>

      <!-- Streaming Log Viewport -->
      <div
        #scrollContainer
        class="bg-[#070708] font-mono text-xs leading-relaxed max-h-[340px] min-h-[190px] overflow-y-auto divide-y divide-[#141418]"
      >
        @if (filteredLogs().length === 0) {
          <div class="py-12 px-6 text-center space-y-1.5">
            <p class="text-sm font-sans font-medium text-[#B5B7C0]">
              @if (logsSignal().length === 0) {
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
          @for (ev of filteredLogs(); track ev.id) {
            <div
              (click)="ev.detail ? toggleRow(ev.id) : null"
              [class]="
                ev.detail
                  ? 'px-5 py-2 hover:bg-[#111116] transition-colors cursor-pointer'
                  : 'px-5 py-2 hover:bg-[#111116] transition-colors'
              "
            >
              <div class="flex items-start gap-3">
                <span class="text-[#6B6E78] tabular-nums shrink-0 w-[66px]">
                  +{{ ev.elapsedMs }}ms
                </span>

                <span [class]="levelClass(ev.level) + ' shrink-0 w-[64px] font-semibold uppercase'">
                  {{ ev.level }}
                </span>

                <span class="text-[#8E919B] shrink-0 w-[112px] truncate">
                  {{ ev.stage }}
                </span>

                @if (ev.agent) {
                  <span class="text-[var(--accent)] shrink-0 w-[56px] capitalize">
                    {{ ev.agent }}
                  </span>
                } @else {
                  <span class="text-[#4B4D57] shrink-0 w-[56px]">cycle</span>
                }

                <span class="text-[#ECECEF] flex-1 min-w-0 break-words">
                  {{ ev.message }}
                </span>

                @if (ev.detail) {
                  <span class="text-[#7D808A] shrink-0 text-[11px] select-none">
                    {{ isExpanded(ev.id) ? 'hide' : 'inspect' }}
                  </span>
                }
              </div>

              @if (ev.detail && isExpanded(ev.id)) {
                <pre class="mt-2 ml-[66px] p-3 rounded-lg bg-[#0D0D11] border border-[#222228] text-[11px] text-[#C5C7D0] whitespace-pre-wrap break-words overflow-x-auto">{{ ev.detail }}</pre>
              }
            </div>
          }
        }
      </div>
    </section>
  `,
})
export class BenchmarkTerminalComponent implements OnChanges {
  @Input() logs: BenchmarkLogEvent[] = [];
  @Input() streaming = false;
  @Input() activeModel = "";

  @Output() clearLogs = new EventEmitter<void>();
  @Output() stopStream = new EventEmitter<void>();

  @ViewChild("scrollContainer") scrollContainer?: ElementRef<HTMLDivElement>;

  readonly levelOptions = LEVEL_OPTIONS;
  readonly agentOptions = AGENT_OPTIONS;

  readonly logsSignal = signal<BenchmarkLogEvent[]>([]);
  readonly levelFilter = signal<LevelFilter>("all");
  readonly agentFilter = signal<AgentFilter>("all");
  readonly searchTerm = signal<string>("");
  readonly autoScroll = signal<boolean>(true);
  readonly expandAll = signal<boolean>(false);
  readonly expandedIds = signal<Set<string>>(new Set());
  readonly copied = signal<boolean>(false);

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

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["logs"]) {
      this.logsSignal.set(this.logs ?? []);
      if (this.autoScroll()) {
        queueMicrotask(() => {
          const el = this.scrollContainer?.nativeElement;
          if (el) {
            el.scrollTop = el.scrollHeight;
          }
        });
      }
    }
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

  isExpanded(id: string): boolean {
    return this.expandAll() || this.expandedIds().has(id);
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
      setTimeout(() => this.copied.set(false), 1800);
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
}
