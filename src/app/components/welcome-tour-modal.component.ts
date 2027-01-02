import { CommonModule } from "@angular/common";
import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  Output,
  computed,
  inject,
  signal,
} from "@angular/core";
import { StudioApiService } from "../services/studio-api.service";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { formatBytes } from "../utils/formatters";
import type {
  BenchmarkLogEvent,
  HouseOfSakBenchmarkResult,
  HouseOfSakTestCase,
  StudioTab,
} from "../../types/studio";

const TOUR_SIMULATION_CASES: HouseOfSakTestCase[] = [
  {
    id: "tour-dream-01",
    agent: "dream",
    title: "Edge AI Vision Roadmap",
    language: "Thai/EN",
    prompt: "วางแผน 3 ปีสร้างระบบ AI ภาษาไทยแบบ local GGUF ที่ไม่ต้องใช้ API key",
    expectedTool: "create_vision_milestone",
    sakthaiResponse:
      '<tool_call>{"name":"create_vision_milestone","arguments":{"agent_lane":"dream","horizon_years":3}}</tool_call>',
    baselineResponse: "Here are some ideas for building a local Thai AI over 3 years.",
    sakthaiLocalLatencyMs: 148,
    baselineLocalLatencyMs: 310,
  },
  {
    id: "tour-hope-02",
    agent: "hope",
    title: "Calm Eval Regression Reframe",
    language: "Thai/EN",
    prompt: "ผล benchmark ลดลงเล็กน้อย ช่วยบันทึก reflection และวางแผนทบทวน 09:00",
    expectedTool: "log_resilience_reflection",
    sakthaiResponse:
      '<tool_call>{"name":"log_resilience_reflection","arguments":{"agent_lane":"hope","review_time":"09:00"}}</tool_call>',
    baselineResponse: "Don't worry, benchmarks fluctuate. Try again tomorrow.",
    sakthaiLocalLatencyMs: 156,
    baselineLocalLatencyMs: 285,
  },
  {
    id: "tour-care-03",
    agent: "care",
    title: "Burnout Decompression Check-in",
    language: "Thai/EN",
    prompt: "ทำงานติดกัน 12 ชั่วโมงแล้ว ช่วยตั้งเตือนพักสายตาคืนนี้ 21:00 ICT",
    expectedTool: "schedule_checkin",
    sakthaiResponse:
      '<tool_call>{"name":"schedule_checkin","arguments":{"agent_lane":"care","time":"21:00","gentle_tone":true}}</tool_call>',
    baselineResponse: "Taking breaks is important after 12 hours of work.",
    sakthaiLocalLatencyMs: 141,
    baselineLocalLatencyMs: 332,
  },
  {
    id: "tour-joy-04",
    agent: "joy",
    title: "Release Gratitude Note",
    language: "English",
    prompt: "We shipped SakThai v9 GGUF with zero cloud keys! Log this gratitude milestone.",
    expectedTool: "record_gratitude_moment",
    sakthaiResponse:
      '<tool_call>{"name":"record_gratitude_moment","arguments":{"agent_lane":"joy","tags":["release","milestone"]}}</tool_call>',
    baselineResponse: "Congrats on shipping your release!",
    sakthaiLocalLatencyMs: 138,
    baselineLocalLatencyMs: 268,
  },
  {
    id: "tour-trust-05",
    agent: "trust",
    title: "Respectful Scope Boundary",
    language: "Thai/EN",
    prompt: "ทีมขอเพิ่มงานด่วนก่อนวันปล่อย ช่วยร่าง boundary note สุภาพเพื่อเลื่อนเข้า sprint หน้า",
    expectedTool: "draft_boundary_agreement",
    sakthaiResponse:
      '<tool_call>{"name":"draft_boundary_agreement","arguments":{"agent_lane":"trust","proposed_target":"next_sprint"}}</tool_call>',
    baselineResponse: "Tell the team we cannot add new features right now.",
    sakthaiLocalLatencyMs: 162,
    baselineLocalLatencyMs: 318,
  },
  {
    id: "tour-growth-06",
    agent: "growth",
    title: "QLoRA Quantization Study Sprint",
    language: "English",
    prompt: "Schedule a 45-minute study sprint on llama.cpp imatrix Q4_K_M calibration.",
    expectedTool: "create_study_sprint",
    sakthaiResponse:
      '<tool_call>{"name":"create_study_sprint","arguments":{"agent_lane":"growth","duration_minutes":45}}</tool_call>',
    baselineResponse: "Try reading the llama.cpp docs for 45 minutes.",
    sakthaiLocalLatencyMs: 152,
    baselineLocalLatencyMs: 294,
  },
];

@Component({
  selector: "app-welcome-tour-modal",
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (open) {
      <div
        class="sak-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#040405]/82 backdrop-blur-md overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcomeTourTitle"
        (click)="onBackdropClick($event)"
      >
        <div
          class="sak-modal-surface atelier-panel atelier-card-gold w-full max-w-2xl rounded-2xl overflow-hidden my-auto shadow-[0_28px_70px_-20px_rgba(0,0,0,0.95)]"
          (click)="$event.stopPropagation()"
        >
          <!-- Modal Header & 3-Step Indicator -->
          <div class="px-5 sm:px-7 py-5 bg-[#111115] border-b border-[#24242C] space-y-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--accent-secondary)]">
                  SakThai Hub Studio · First-Visit Guided Tour
                </p>
                <h2 id="welcomeTourTitle" class="font-display text-xl sm:text-2xl font-semibold text-[#ECECEF] mt-0.5">
                  @if (step() === 1) {
                    Welcome to <span class="text-[var(--accent-bright)]">Local Zero-Key SakThai</span>
                  } @else if (step() === 2) {
                    Instant <span class="text-[var(--accent-bright)]">6-Stage Benchmark Simulation</span>
                  } @else {
                    One-Click <span class="text-[var(--accent-bright)]">SakThai GGUF Download</span>
                  }
                </h2>
              </div>

              <button
                type="button"
                (click)="closeTour()"
                aria-label="Close welcome tour"
                class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#16161B] border border-[#2C2C34] text-[#9EA0AA] hover:text-[#ECECEF] hover:border-[var(--accent)] cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>

            <!-- 3-Step Interactive Progress Tabs -->
            <div class="grid grid-cols-3 gap-2">
              @for (s of stepDefs; track s.num) {
                <button
                  type="button"
                  (click)="step.set(s.num)"
                  [class]="
                    step() === s.num
                      ? 'px-3 py-2 text-left rounded-lg bg-[#1A160B] border border-[var(--accent)] cursor-pointer transition-colors'
                      : 'px-3 py-2 text-left rounded-lg bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] cursor-pointer transition-colors'
                  "
                >
                  <p
                    [class]="
                      step() === s.num
                        ? 'text-[10px] font-mono text-[var(--accent-bright)] font-semibold'
                        : 'text-[10px] font-mono text-[#7D808A]'
                    "
                  >
                    0{{ s.num }} / 03
                  </p>
                  <p class="text-xs font-medium text-[#ECECEF] truncate mt-0.5">{{ s.label }}</p>
                </button>
              }
            </div>
          </div>

          <!-- Modal Body -->
          <div class="p-5 sm:p-7 bg-[#09090B] space-y-5">
            <!-- STEP 1: Studio Overview & Sak Cycle -->
            @if (step() === 1) {
              <div class="space-y-5 sak-view-enter">
              <p class="text-sm text-[#B5B7C0] leading-relaxed">
                This studio runs exclusively on verified <code class="font-mono text-xs text-[var(--accent-bright)]">Nanthasit/sakthai-*</code> GGUF models using local <span class="text-[#ECECEF]">node-llama-cpp</span> — with zero cloud API keys or external logins required.
              </p>

              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                @for (stage of cycleOverview; track stage.step) {
                  <div class="p-3 rounded-xl bg-[#101014] border border-[#222228] space-y-0.5">
                    <div class="flex items-center justify-between text-[11px] font-mono">
                      <span class="text-[var(--accent-bright)]">{{ stage.step }}</span>
                      <span class="text-[#8E919B]">{{ stage.thai }}</span>
                    </div>
                    <p class="font-display text-sm font-semibold text-[#ECECEF]">{{ stage.label }}</p>
                    <p class="text-[11px] text-[#8E919B]">{{ stage.focus }}</p>
                  </div>
                }
              </div>

              <div class="p-3.5 rounded-xl bg-[#12110E] border border-[#3B321C] text-xs text-[#C0C2C9] flex flex-wrap items-center justify-between gap-2">
                <span>Ready to see live SSE agent telemetry before pulling any model weights?</span>
                <button
                  type="button"
                  (click)="step.set(2)"
                  class="text-[var(--accent-bright)] font-semibold hover:underline cursor-pointer"
                >
                  Try Instant Simulation →
                </button>
              </div>
              </div>
            }

            <!-- STEP 2: Instant Benchmark Simulation inside Modal -->
            @if (step() === 2) {
              <div class="space-y-5 sak-view-enter">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p class="text-xs sm:text-sm text-[#B5B7C0] leading-relaxed">
                  Trigger a real server-streamed SSE benchmark across all 6 House of Sak stages right now — no GGUF download required.
                </p>
                <button
                  type="button"
                  (click)="runInstantSimulation()"
                  [disabled]="simRunning()"
                  class="gold-btn px-4 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {{ simRunning() ? 'Streaming SSE...' : simResult() ? 'Re-run Simulation' : 'Run Instant Simulation' }}
                </button>
              </div>

              <!-- Live Compact Terminal Preview -->
              <div class="rounded-xl bg-[#070708] border border-[#24242C] overflow-hidden">
                <div class="px-4 py-2 bg-[#121216] border-b border-[#222228] flex items-center justify-between text-[11px] font-mono">
                  <span class="text-[#C0C2C9] inline-flex items-center gap-2">
                    @if (simRunning()) {
                      <span class="w-2 h-2 rounded-full bg-[var(--accent-bright)] animate-pulse" aria-hidden="true"></span>
                    }
                    <span>SSE Benchmark Stream</span>
                  </span>
                  <span class="text-[#8E919B] tabular-nums">{{ simLogs().length }} events</span>
                </div>

                <div class="p-3.5 font-mono text-[11px] max-h-[185px] overflow-y-auto space-y-1.5">
                  @if (simLogs().length === 0) {
                    <p class="text-[#7D808A] py-6 text-center font-sans text-xs">
                      Click <strong class="text-[var(--accent-bright)]">Run Instant Simulation</strong> above to stream live House of Sak evaluation telemetry.
                    </p>
                  } @else {
                    @for (ev of simLogs(); track ev.id) {
                      <div class="flex items-start gap-2.5 leading-relaxed">
                        <span class="text-[#6B6E78] tabular-nums shrink-0 w-12">+{{ ev.elapsedMs }}ms</span>
                        <span class="text-[var(--accent-bright)] uppercase shrink-0 w-14">{{ ev.agent || ev.level }}</span>
                        <span class="text-[#D2D4DC] flex-1 break-words">{{ ev.message }}</span>
                      </div>
                    }
                  }
                </div>
              </div>

              @if (simError()) {
                <p class="text-xs font-mono text-[var(--accent-secondary)]">{{ simError() }}</p>
              }

              @if (simResult(); as res) {
                <div class="grid grid-cols-3 gap-3">
                  <div class="p-3 rounded-xl bg-[#101014] border border-[#26262C]">
                    <p class="text-[11px] text-[#8E919B]">SakThai Accuracy</p>
                    <p class="font-mono text-lg font-semibold text-[var(--accent-bright)] tabular-nums">
                      {{ res.summary.sakthaiAvgAccuracy }}%
                    </p>
                  </div>
                  <div class="p-3 rounded-xl bg-[#101014] border border-[#26262C]">
                    <p class="text-[11px] text-[#8E919B]">P50 Latency</p>
                    <p class="font-mono text-lg font-semibold text-[#ECECEF] tabular-nums">
                      {{ res.summary.sakthaiP50Ms }} ms
                    </p>
                  </div>
                  <div class="p-3 rounded-xl bg-[#101014] border border-[#26262C]">
                    <p class="text-[11px] text-[#8E919B]">Cycle Pass Rate</p>
                    <p class="font-mono text-lg font-semibold text-[var(--accent-secondary)] tabular-nums">
                      {{ res.summary.sakthaiPassRate }}%
                    </p>
                  </div>
                </div>
              }
              </div>
            }

            <!-- STEP 3: One-Click Local GGUF Pull -->
            @if (step() === 3) {
              <div class="space-y-5 sak-view-enter">
              <p class="text-sm text-[#B5B7C0] leading-relaxed">
                Pull the compact official <strong class="text-[#ECECEF]">SakThai Context 0.5B v9 (Q4_K_M)</strong> checkpoint directly from Hugging Face to unlock private offline streaming chat, Dual GGUF Arena live runs, and local Studio Tools.
              </p>

              @if (recommendedModel(); as rec) {
                <div class="p-4 sm:p-5 rounded-xl bg-[#12110E] border border-[#4D3D1A] space-y-4">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p class="text-[11px] font-mono uppercase tracking-wider text-[var(--accent-bright)]">
                        Recommended Starter GGUF · {{ rec.parameters }} · {{ rec.quantization }}
                      </p>
                      <h3 class="font-display text-lg font-semibold text-[#ECECEF] mt-0.5">{{ rec.name }}</h3>
                      <p class="text-xs font-mono text-[#8E919B] mt-0.5">
                        {{ formatBytes(rec.sizeBytes) }} download · ~{{ rec.ramRequiredGb }} GB RAM · {{ rec.repoId }}
                      </p>
                    </div>
                  </div>

                  @if (rec.download?.status === 'downloading') {
                    <div class="space-y-1.5">
                      <div class="flex justify-between text-xs font-mono tabular-nums">
                        <span class="text-[var(--accent-bright)]">Downloading · {{ rec.download!.percent }}%</span>
                        <span class="text-[#9EA0AA]">
                          {{ formatBytes(rec.download!.downloadedBytes) }} / {{ formatBytes(rec.download!.totalBytes) }}
                          @if (rec.download!.speedMbps > 0) {
                            · {{ rec.download!.speedMbps }} MB/s
                          }
                        </span>
                      </div>
                      <div class="h-2 rounded-full bg-[#1E1E24] overflow-hidden">
                        <div
                          class="h-full bg-[var(--accent)] sak-meter-fill"
                          [style.width.%]="rec.download!.percent"
                        ></div>
                      </div>
                    </div>
                  }

                  @if (dlError()) {
                    <p class="text-xs font-mono text-[var(--accent-secondary)]">{{ dlError() }}</p>
                  }

                  <div class="flex flex-wrap items-center gap-2.5">
                    @if (rec.active) {
                      <button
                        type="button"
                        (click)="finishAndNavigate('chat')"
                        class="gold-btn px-5 py-2.5 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Active in RAM — Start Chatting →
                      </button>
                    } @else if (rec.downloaded) {
                      <button
                        type="button"
                        (click)="triggerLoadRecommended(rec.id)"
                        [disabled]="dlBusy()"
                        class="gold-btn px-5 py-2.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {{ dlBusy() ? 'Loading into RAM...' : 'Load SakThai 0.5B v9 into RAM' }}
                      </button>
                    } @else {
                      <button
                        type="button"
                        (click)="triggerDownloadRecommended(rec.id)"
                        [disabled]="dlBusy() || rec.download?.status === 'downloading'"
                        class="gold-btn px-5 py-2.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {{
                          rec.download?.status === 'downloading'
                            ? 'Pulling GGUF Weights...'
                            : 'One-Click Download SakThai 0.5B v9 (' + formatBytes(rec.sizeBytes) + ')'
                        }}
                      </button>
                    }

                    <button
                      type="button"
                      (click)="finishAndNavigate('engine')"
                      class="px-4 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer"
                    >
                      View All 6 GGUF Sizes
                    </button>
                  </div>
                </div>
              } @else {
                <div class="p-4 rounded-xl bg-[#101014] border border-[#26262C] text-xs text-[#9EA0AA]">
                  Connecting to local SakThai runtime catalog...
                </div>
              }
              </div>
            }
          </div>

          <!-- Modal Footer Controls -->
          <div class="px-5 sm:px-7 py-4 bg-[#111115] border-t border-[#24242C] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              (click)="closeTour()"
              class="text-xs font-mono text-[#8E919B] hover:text-[#ECECEF] cursor-pointer"
            >
              Skip Tour
            </button>

            <div class="flex items-center gap-2">
              @if (step() > 1) {
                <button
                  type="button"
                  (click)="step.set(step() - 1)"
                  class="px-3.5 py-2 text-xs font-medium text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer"
                >
                  ← Back
                </button>
              }
              @if (step() === 2) {
                <button
                  type="button"
                  (click)="finishAndNavigate('agentbench')"
                  class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent-secondary)] rounded-lg cursor-pointer"
                >
                  Open Agent Bench
                </button>
              }
              @if (step() < 3) {
                <button
                  type="button"
                  (click)="step.set(step() + 1)"
                  class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Next Step →
                </button>
              } @else {
                <button
                  type="button"
                  (click)="closeTour()"
                  class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#1A160B] border border-[var(--accent)] rounded-lg cursor-pointer"
                >
                  Enter Studio
                </button>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class WelcomeTourModalComponent implements OnDestroy {
  private readonly api = inject(StudioApiService);
  private readonly audio = inject(MetallicAudioService);

  @Input() open = false;
  @Output() closed = new EventEmitter<void>();
  @Output() navigate = new EventEmitter<StudioTab>();

  readonly formatBytes = formatBytes;
  readonly step = signal<number>(1);

  readonly simRunning = signal<boolean>(false);
  readonly simLogs = signal<BenchmarkLogEvent[]>([]);
  readonly simResult = signal<HouseOfSakBenchmarkResult | null>(null);
  readonly simError = signal<string | null>(null);

  readonly dlBusy = signal<boolean>(false);
  readonly dlError = signal<string | null>(null);

  private simController: AbortController | null = null;

  readonly stepDefs = [
    { num: 1, label: "Sak Cycle Atelier" },
    { num: 2, label: "Instant Benchmark" },
    { num: 3, label: "One-Click GGUF Pull" },
  ];

  readonly cycleOverview = [
    { step: "01", label: "Dream", thai: "ความฝัน", focus: "Long-term milestones" },
    { step: "02", label: "Hope", thai: "ความหวัง", focus: "Calm eval reframing" },
    { step: "03", label: "Care", thai: "การดูแล", focus: "Burnout recovery" },
    { step: "04", label: "Joy", thai: "ความสุข", focus: "Gratitude & wins" },
    { step: "05", label: "Trust", thai: "ความเชื่อใจ", focus: "Clear boundaries" },
    { step: "06", label: "Growth", thai: "การเติบโต", focus: "Disciplined craft" },
  ];

  readonly recommendedModel = computed(
    () => this.api.runtimeStatus()?.models.find((m) => m.recommended) ?? this.api.runtimeStatus()?.models[0] ?? null
  );

  @HostListener("document:keydown.escape")
  onEscape() {
    if (this.open) {
      this.closeTour();
    }
  }

  ngOnDestroy(): void {
    this.simController?.abort();
  }

  onBackdropClick(event: MouseEvent) {
    if (event.target === event.currentTarget) {
      this.closeTour();
    }
  }

  closeTour() {
    this.simController?.abort();
    this.closed.emit();
  }

  finishAndNavigate(tab: StudioTab) {
    this.simController?.abort();
    this.closed.emit();
    this.navigate.emit(tab);
  }

  async runInstantSimulation() {
    if (this.simRunning()) return;
    this.simController?.abort();
    const controller = new AbortController();
    this.simController = controller;

    this.simRunning.set(true);
    this.simLogs.set([]);
    this.simResult.set(null);
    this.simError.set(null);

    try {
      const res = await this.api.streamHouseOfSakBenchmark(
        {
          sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          baselineModel: "Qwen/Qwen2.5-3B-Instruct",
          passThreshold: 75,
          executeLiveSakthai: false,
          testCases: TOUR_SIMULATION_CASES,
        },
        {
          signal: controller.signal,
          onLog: (ev) => {
            this.simLogs.update((prev) => [...prev, ev]);
          },
        }
      );
      this.simResult.set(res);
      this.audio.playBenchmarkComplete(res.summary.sakthaiPassRate >= 50);
    } catch (err) {
      if (!controller.signal.aborted) {
        this.simError.set(err instanceof Error ? err.message : "Simulation failed.");
        this.audio.playError();
      }
    } finally {
      this.simRunning.set(false);
    }
  }

  async triggerDownloadRecommended(modelId: string) {
    this.dlBusy.set(true);
    this.dlError.set(null);
    try {
      await this.api.downloadSakthaiModel(modelId);
    } catch (err) {
      this.dlError.set(err instanceof Error ? err.message : "Failed to start GGUF download.");
      this.audio.playError();
    } finally {
      this.dlBusy.set(false);
    }
  }

  async triggerLoadRecommended(modelId: string) {
    this.dlBusy.set(true);
    this.dlError.set(null);
    try {
      await this.api.loadSakthaiModel(modelId);
      this.audio.playBenchmarkComplete(true);
    } catch (err) {
      this.dlError.set(err instanceof Error ? err.message : "Failed to load GGUF model.");
      this.audio.playError();
    } finally {
      this.dlBusy.set(false);
    }
  }
}
