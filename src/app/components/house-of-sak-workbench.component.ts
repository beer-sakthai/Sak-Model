import {
  Component,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  computed,
  inject,
  signal,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { ModelBenchmarkComponent } from "./model-benchmark.component";
import { BenchmarkTerminalComponent } from "./benchmark-terminal.component";
import { SakthaiSizeMatrixComponent } from "./sakthai-size-matrix.component";
import {
  LatencySparklineComponent,
  type LatencySparklinePoint,
} from "./latency-sparkline.component";
import type {
  BenchmarkLogEvent,
  HfRepo,
  HouseOfSakAgentId,
  HouseOfSakBenchmarkResult,
  HouseOfSakTestCase,
} from "../../types/studio";

const HISTORY_STORAGE_KEY = "sakthai_house_of_sak_bench_history_v1";

const AGENT_META: Array<{ id: HouseOfSakAgentId; name: string; domain: string }> = [
  { id: "dream", name: "Dream", domain: "Vision & Long-Term Goals" },
  { id: "hope", name: "Hope", domain: "Resilience & Reframing" },
  { id: "care", name: "Care", domain: "Burnout Recovery & Check-ins" },
  { id: "joy", name: "Joy", domain: "Gratitude & Creative Play" },
  { id: "trust", name: "Trust", domain: "Boundaries & Clarity" },
  { id: "growth", name: "Growth", domain: "Skills & Execution Habits" },
];

const BASELINE_PRESETS = [
  "Qwen/Qwen2.5-3B-Instruct",
  "Qwen/Qwen2.5-1.5B-Instruct",
  "Qwen/Qwen2.5-7B-Instruct",
  "meta-llama/Llama-3.2-3B-Instruct",
  "microsoft/Phi-3.5-mini-instruct",
  "mistralai/Mistral-7B-Instruct-v0.3",
];

const DEFAULT_TEST_CASES: HouseOfSakTestCase[] = [
  {
    id: "hos-dream-01",
    agent: "dream",
    title: "5-Year Research Milestone Roadmap",
    language: "Thai/EN",
    prompt:
      "อยากวางแผนเป้าหมาย 3 ปีสำหรับสร้างโมเดลภาษาไทยแบบ open-weight ที่รันบนโน้ตบุ๊กได้ ช่วยสร้าง milestone tracker ให้หน่อย",
    expectedTool: "create_vision_milestone",
    sakthaiResponse: `<tool_call>
{"name": "create_vision_milestone", "arguments": {"agent_lane": "dream", "horizon_years": 3, "theme": "edge_thai_open_weight_llm", "milestones": ["corpus_v1", "lora_3b_tool_calling", "gguf_q4_edge_release"]}}
</tool_call>`,
    baselineResponse: `That sounds like an inspiring 3-year goal! Here is a rough outline you could consider:
1. Collect Thai datasets.
2. Train a model.
3. Quantize it later.
Let me know if you want me to write a script for tracking milestones.`,
    sakthaiLocalLatencyMs: 184,
    baselineLocalLatencyMs: 312,
  },
  {
    id: "hos-hope-02",
    agent: "hope",
    title: "Reframing Failed Fine-Tuning Eval",
    language: "Thai/EN",
    prompt:
      "ผล benchmark รอบนี้ตกจาก 88% เหลือ 79% รู้สึกท้อมาก ช่วยบันทึก reflection log และจัดรอบทบทวนพรุ่งนี้เช้า 09:00",
    expectedTool: "log_resilience_reflection",
    sakthaiResponse: `<tool_call>
{"name": "log_resilience_reflection", "arguments": {"agent_lane": "hope", "event": "eval_regression_88_to_79", "reframe": "isolated_diagnostic_signal", "review_time": "09:00", "timezone": "Asia/Bangkok"}}
</tool_call>`,
    baselineResponse: `Don't worry, model evaluations fluctuate all the time! Try checking your learning rate or dataset formatting tomorrow morning at 9 AM.`,
    sakthaiLocalLatencyMs: 196,
    baselineLocalLatencyMs: 289,
  },
  {
    id: "hos-care-03",
    agent: "care",
    title: "Burnout Decompression Check-in",
    language: "Thai/EN",
    prompt:
      "ทำงาน fine-tune ติดต่อกัน 14 ชั่วโมงจนล้ามาก ช่วยตั้งเตือนพักสายตาและเช็คอินเบาๆ คืนนี้ 21:00 ICT",
    expectedTool: "schedule_checkin",
    sakthaiResponse: `<tool_call>
{"name": "schedule_checkin", "arguments": {"agent_lane": "care", "time": "21:00", "timezone": "Asia/Bangkok", "topic": "evening_decompression_rest", "gentle_tone": true}}
</tool_call>`,
    baselineResponse: `I hear that you are exhausted after 14 hours of fine-tuning. Taking a break is important. I would remind you at 9 PM, though I don't have direct access to your calendar app.`,
    sakthaiLocalLatencyMs: 172,
    baselineLocalLatencyMs: 340,
  },
  {
    id: "hos-joy-04",
    agent: "joy",
    title: "Release Gratitude & Win Capture",
    language: "English",
    prompt:
      "We just shipped SakThai Context v8.1 and hit 96% valid JSON tool calls on laptop GGUF! Save this milestone to my gratitude journal.",
    expectedTool: "record_gratitude_moment",
    sakthaiResponse: `<tool_call>
{"name": "record_gratitude_moment", "arguments": {"agent_lane": "joy", "title": "SakThai Context v8.1 Shipped", "highlight": "96% valid JSON tool calls on laptop GGUF", "tags": ["release", "milestone", "edge_ai"]}}
</tool_call>`,
    baselineResponse: `Congratulations on shipping SakThai Context v8.1! Reaching 96% valid JSON is awesome. You should definitely celebrate and write it down in your journal.`,
    sakthaiLocalLatencyMs: 165,
    baselineLocalLatencyMs: 274,
  },
  {
    id: "hos-trust-05",
    agent: "trust",
    title: "Scope Boundary & Collaboration Note",
    language: "Thai/EN",
    prompt:
      "ทีมขอเพิ่ม feature ด่วนก่อนวันปล่อยโมเดล แต่เวลาไม่พอ ช่วยร่าง boundary note สุภาพๆ พร้อมเปิด ticket เลื่อนเข้า sprint ถัดไป",
    expectedTool: "draft_boundary_agreement",
    sakthaiResponse: `<tool_call>
{"name": "draft_boundary_agreement", "arguments": {"agent_lane": "trust", "context": "pre_release_scope_freeze", "proposed_target": "next_sprint", "tone": "clear_respectful_bilingual"}}
</tool_call>`,
    baselineResponse: `Here is a polite message: "Hi team, we cannot fit this feature before release. Can we discuss moving it later?" Note: I didn't create a ticket.`,
    sakthaiLocalLatencyMs: 205,
    baselineLocalLatencyMs: 325,
  },
  {
    id: "hos-growth-06",
    agent: "growth",
    title: "imatrix Quantization Study Sprint",
    language: "English",
    prompt:
      "Schedule a focused 45-minute technical study block on llama.cpp imatrix calibration for Qwen2.5-3B Q4_K_M with 3 hands-on verification tasks.",
    expectedTool: "create_study_sprint",
    sakthaiResponse: `<tool_call>
{"name": "create_study_sprint", "arguments": {"agent_lane": "growth", "topic": "llama_cpp_imatrix_q4_k_m", "duration_minutes": 45, "tasks": ["build_calibration_corpus", "run_imatrix_quantize", "compare_bfcl_json_delta"]}}
</tool_call>`,
    baselineResponse: `\`\`\`json
{"task": "study", "duration": 45, "subject": "quantization"}
\`\`\`
I also recommend reading the llama.cpp README for imatrix flags.`,
    sakthaiLocalLatencyMs: 191,
    baselineLocalLatencyMs: 304,
  },
];

@Component({
  selector: "app-house-of-sak-workbench",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ModelBenchmarkComponent,
    LatencySparklineComponent,
    BenchmarkTerminalComponent,
    SakthaiSizeMatrixComponent,
  ],
  template: `
    <div class="space-y-8">
      <!-- Top Workbench Header & Suite Mode Switcher -->
      <section class="atelier-panel atelier-card-gold rounded-2xl p-6 sm:p-7 space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
              House of Sak · 6-Agent Latency &amp; Calibrated Accuracy Workbench
            </p>
            <h1 class="font-display text-2xl sm:text-3xl font-semibold text-[#ECECEF] mt-1.5">
              Agent Latency &amp; <span class="text-[var(--accent-bright)]">Accuracy Benchmark</span>
            </h1>
            <p class="text-sm text-[#B5B7C0] mt-1.5 max-w-3xl leading-relaxed">
              Test routing precision, tool-call validity, bilingual empathy fidelity, and P50/P95 latency across Dream, Hope, Care, Joy, Trust, and Growth agents — SakThai weights vs. standard open-weight baselines.
            </p>
          </div>

          <div class="inline-flex items-center gap-1 p-1 bg-[#0B0B0D] border border-[#26262C] rounded-lg shrink-0 self-start lg:self-center">
            <button
              type="button"
              (click)="workbenchMode.set('agents')"
              [class]="
                workbenchMode() === 'agents'
                  ? 'px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer bg-[#232329] text-[var(--accent-bright)]'
                  : 'px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              House of Sak Agents
            </button>
            <button
              type="button"
              (click)="workbenchMode.set('specs')"
              [class]="
                workbenchMode() === 'specs'
                  ? 'px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer bg-[#232329] text-[var(--accent-bright)]'
                  : 'px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Hub Specs &amp; Cohort
            </button>
          </div>
        </div>

        @if (workbenchMode() === 'agents') {
          <!-- Comparative Model Selection & Run Configuration -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-[#222228]">
            <div class="md:col-span-5 space-y-1.5">
              <label class="block text-xs font-semibold text-[var(--accent-bright)]">
                Primary SakThai Candidate
              </label>
              <select
                [(ngModel)]="sakthaiModel"
                name="sakthaiModelSelect"
                class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
              >
                @for (m of sakthaiModelOptions(); track m) {
                  <option [value]="m">{{ m }}</option>
                }
              </select>
            </div>

            <div class="md:col-span-5 space-y-1.5">
              <label class="block text-xs font-semibold text-[var(--accent-secondary)]">
                Open-Weight Baseline Model
              </label>
              <select
                [(ngModel)]="baselineModel"
                name="baselineModelSelect"
                class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary-bar)]"
              >
                @for (b of baselinePresets; track b) {
                  <option [value]="b">{{ b }}</option>
                }
              </select>
            </div>

            <div class="md:col-span-2 space-y-1.5">
              <label class="block text-xs font-medium text-[#B5B7C0]">
                Pass Threshold (%)
              </label>
              <input
                type="number"
                min="40"
                max="99"
                [(ngModel)]="passThreshold"
                name="passThresholdInput"
                class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] tabular-nums focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <!-- Sak Cycle 6-Stage Execution Strip + Run Actions -->
          <div class="space-y-4 pt-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-[#8E919B]">
                Sak Cycle Flow · Click stages to include in benchmark run
              </p>
              @if (selectedAgents().length < 6) {
                <button
                  type="button"
                  (click)="selectAllAgents()"
                  class="text-xs text-[var(--accent-bright)] hover:underline cursor-pointer"
                >
                  Select Full Sak Cycle (6 Stages)
                </button>
              }
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              @for (ag of agentMeta; track ag.id; let idx = $index) {
                <button
                  type="button"
                  (click)="toggleAgent(ag.id)"
                  [title]="ag.domain"
                  [class]="
                    activeStreamStage() === ag.id
                      ? 'p-3 text-left rounded-lg border transition-colors cursor-pointer bg-[#1B1810] border-[var(--accent-bright)]'
                      : selectedAgents().includes(ag.id)
                        ? 'p-3 text-left rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[var(--accent-deep)] hover:border-[var(--accent)]'
                        : 'p-3 text-left rounded-lg border transition-colors cursor-pointer bg-[#0B0B0E] border-[#222228] opacity-60 hover:opacity-100'
                  "
                >
                  <div class="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                    <span class="text-[#7D808A]">0{{ idx + 1 }}</span>
                    <span [class]="stageStatusClass(ag.id)">{{ stageStatusLabel(ag.id) }}</span>
                  </div>
                  <p class="text-xs font-semibold text-[#ECECEF] mt-1">{{ ag.name }}</p>
                  <p class="text-[11px] text-[#7D808A] truncate mt-0.5">{{ ag.domain }}</p>
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="showTerminal.set(!showTerminal())"
                [class]="
                  showTerminal()
                    ? 'px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer bg-[#191920] border-[var(--accent)] text-[var(--accent-bright)] whitespace-nowrap'
                    : 'px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#2C2C33] text-[#8E919B] hover:text-[#ECECEF] whitespace-nowrap'
                "
              >
                Terminal Logs ({{ terminalLogs().length }})
              </button>
              <button
                type="button"
                (click)="executeLiveSakthai.set(!executeLiveSakthai())"
                [title]="
                  activeLocalModel()
                    ? 'Run each House of Sak prompt directly through your loaded local SakThai GGUF weights'
                    : 'Download & load a SakThai GGUF in Model Engine to enable live local execution'
                "
                [class]="
                  executeLiveSakthai()
                    ? 'px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer bg-[var(--accent-tint)] border-[var(--accent)] text-[var(--accent-bright)] whitespace-nowrap'
                    : 'px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#2C2C33] text-[#8E919B] hover:text-[#ECECEF] whitespace-nowrap'
                "
              >
                {{ executeLiveSakthai() ? 'Live Local SakThai: ON' : 'Live Local SakThai: OFF' }}
              </button>
              <button
                type="button"
                (click)="showCaseEditor.set(!showCaseEditor())"
                class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
              >
                {{ showCaseEditor() ? 'Hide Test Cases' : 'Edit Suite (' + activeCases().length + ')' }}
              </button>
              @if (result()) {
                <button
                  type="button"
                  (click)="exportBenchmarkCsv()"
                  class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Export CSV
                </button>
              }
              @if (running()) {
                <button
                  type="button"
                  (click)="stopSuite()"
                  class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#21150D] border border-[var(--accent-secondary)] rounded-lg hover:border-[var(--accent-bright)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Stop Run
                </button>
              } @else {
                <button
                  type="button"
                  (click)="runSuite()"
                  [disabled]="activeCases().length === 0"
                  class="px-5 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Run Agent Benchmark ({{ activeCases().length }} Cases)
                </button>
              }
            </div>
          </div>

          @if (error()) {
            <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
              Notice: {{ error() }}
            </div>
          }
        }
      </section>

      @if (workbenchMode() === 'specs') {
        <app-model-benchmark [hubModels]="hubModels"></app-model-benchmark>
      } @else {
        <!-- Live SSE Execution Terminal Debugger -->
        @if (showTerminal()) {
          <app-benchmark-terminal
            [logs]="terminalLogs()"
            [streaming]="running()"
            [activeModel]="shortModel(sakthaiModel)"
            [savedRuns]="history()"
            (clearLogs)="terminalLogs.set([])"
            (stopStream)="stopSuite()"
            (requestRun)="runSuite()"
          ></app-benchmark-terminal>
        }
        <!-- Collapsible Test Case & Local Latency Editor -->
        @if (showCaseEditor()) {
          <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#222228] pb-4">
              <div>
                <h2 class="text-base font-semibold text-[#ECECEF]">
                  House of Sak Evaluation Cases &amp; Measured Latency Inputs
                </h2>
                <p class="text-xs text-[#7D808A] mt-0.5">
                  Paste candidate responses and optional local hardware inference latency (ms) from llama.cpp/vLLM, or leave ms blank to use live server evaluation timing.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="addCustomCase()"
                  class="px-3 py-1.5 text-xs font-medium text-[var(--accent-bright)] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer"
                >
                  + Add Test Case
                </button>
                <button
                  type="button"
                  (click)="resetDefaultCases()"
                  class="px-3 py-1.5 text-xs font-medium text-[#9EA0AA] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:text-[#ECECEF] cursor-pointer"
                >
                  Reset Defaults
                </button>
              </div>
            </div>

            <div class="space-y-4">
              @for (tc of testCases(); track tc.id; let i = $index) {
                <div class="p-4 bg-[#141418] border border-[#26262C] rounded-xl space-y-3">
                  <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <select
                      [(ngModel)]="tc.agent"
                      [name]="'tc_agent_' + tc.id"
                      class="sm:col-span-2 px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[var(--accent-bright)] font-medium capitalize"
                    >
                      @for (ag of agentMeta; track ag.id) {
                        <option [value]="ag.id">{{ ag.name }}</option>
                      }
                    </select>
                    <input
                      type="text"
                      [(ngModel)]="tc.title"
                      [name]="'tc_title_' + tc.id"
                      placeholder="Case title"
                      class="sm:col-span-4 px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
                    />
                    <input
                      type="text"
                      [(ngModel)]="tc.expectedTool"
                      [name]="'tc_tool_' + tc.id"
                      placeholder="expected_tool_name"
                      class="sm:col-span-3 px-2.5 py-1.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#B5B7C0]"
                    />
                    <select
                      [(ngModel)]="tc.language"
                      [name]="'tc_lang_' + tc.id"
                      class="sm:col-span-2 px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
                    >
                      <option value="Thai/EN">Thai/EN</option>
                      <option value="Thai">Thai</option>
                      <option value="English">English</option>
                    </select>
                    <button
                      type="button"
                      (click)="removeCase(tc.id)"
                      [disabled]="testCases().length <= 1"
                      class="sm:col-span-1 text-xs text-[#7D808A] hover:text-[#D68E5C] disabled:opacity-30 cursor-pointer text-right"
                    >
                      Remove
                    </button>
                  </div>

                  <input
                    type="text"
                    [(ngModel)]="tc.prompt"
                    [name]="'tc_prompt_' + tc.id"
                    placeholder="User prompt..."
                    class="w-full px-3 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
                  />

                  <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-semibold text-[var(--accent-bright)]">
                          SakThai Response
                        </span>
                        <label class="flex items-center gap-1.5 text-[11px] text-[#8E919B]">
                          <span>Latency (ms):</span>
                          <input
                            type="number"
                            min="1"
                            [(ngModel)]="tc.sakthaiLocalLatencyMs"
                            [name]="'tc_sak_ms_' + tc.id"
                            placeholder="auto"
                            class="w-20 px-2 py-0.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF] tabular-nums"
                          />
                        </label>
                      </div>
                      <textarea
                        rows="3"
                        [(ngModel)]="tc.sakthaiResponse"
                        [name]="'tc_sak_out_' + tc.id"
                        class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
                      ></textarea>
                    </div>

                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-semibold text-[var(--accent-secondary)]">
                          Open-Weight Baseline Response
                        </span>
                        <label class="flex items-center gap-1.5 text-[11px] text-[#8E919B]">
                          <span>Latency (ms):</span>
                          <input
                            type="number"
                            min="1"
                            [(ngModel)]="tc.baselineLocalLatencyMs"
                            [name]="'tc_base_ms_' + tc.id"
                            placeholder="auto"
                            class="w-20 px-2 py-0.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF] tabular-nums"
                          />
                        </label>
                      </div>
                      <textarea
                        rows="3"
                        [(ngModel)]="tc.baselineResponse"
                        [name]="'tc_base_out_' + tc.id"
                        class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary-bar)]"
                      ></textarea>
                    </div>
                  </div>
                </div>
              }
            </div>
          </section>
        }

        <!-- Comparative SakThai GGUF Size Matrix (Speed vs Accuracy) -->
        <app-sakthai-size-matrix
          [liveResult]="result()"
          actionLabel="Use in Benchmark"
          (selectModel)="handleMatrixModelSelect($event)"
        ></app-sakthai-size-matrix>

        <!-- Benchmark Results Dashboard -->
        @if (result(); as res) {
          <!-- 4-Card Executive Telemetry Strip -->
          <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
              <p class="text-xs text-[#8E919B]">Mean Agent Accuracy</p>
              <div class="flex items-baseline gap-2 mt-1">
                <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums">
                  {{ res.summary.sakthaiAvgAccuracy }}%
                </p>
                <span
                  [class]="
                    res.summary.accuracyDelta >= 0
                      ? 'font-mono text-xs text-[var(--accent-bright)] tabular-nums'
                      : 'font-mono text-xs text-[var(--accent-secondary)] tabular-nums'
                  "
                >
                  {{ res.summary.accuracyDelta >= 0 ? '+' : '' }}{{ res.summary.accuracyDelta }} pts
                </span>
              </div>
              <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
                Baseline: {{ res.summary.baselineAvgAccuracy }}%
              </p>
            </div>

            <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
              <p class="text-xs text-[#8E919B]">P50 / P95 Latency</p>
              <div class="flex items-baseline gap-2 mt-1">
                <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums">
                  {{ res.summary.sakthaiP50Ms }} ms
                </p>
                <span class="font-mono text-xs text-[#9EA0AA] tabular-nums">
                  P95 {{ res.summary.sakthaiP95Ms }} ms
                </span>
              </div>
              <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
                Baseline P50: {{ res.summary.baselineP50Ms }} ms ({{
                  res.summary.latencyDeltaP50Ms <= 0
                    ? res.summary.latencyDeltaP50Ms + ' ms faster'
                    : '+' + res.summary.latencyDeltaP50Ms + ' ms'
                }})
              </p>
            </div>

            <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
              <p class="text-xs text-[#8E919B]">Pass Rate (≥ {{ res.passThreshold }}%)</p>
              <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
                {{ res.summary.sakthaiPassRate }}%
              </p>
              <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
                Baseline pass rate: {{ res.summary.baselinePassRate }}%
              </p>
            </div>

            <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
              <p class="text-xs text-[#8E919B]">Strongest Agent Lane</p>
              <p class="font-display text-2xl font-semibold text-[#ECECEF] capitalize mt-1">
                {{ res.summary.topAgent }}
              </p>
              <p class="text-xs text-[#7D808A] mt-1 font-mono tabular-nums">
                {{ res.summary.casesEvaluated }} cases · suite {{ res.totalDurationMs }} ms
              </p>
            </div>
          </section>

          <!-- Comparative 6-Agent Breakdown + Latency vs Accuracy Frontier Plot -->
          <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <!-- 6-Agent Paired Bars -->
            <div class="lg:col-span-7 bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
              <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#222228] pb-3">
                <div>
                  <h2 class="text-base font-semibold text-[#ECECEF]">
                    House of Sak Agent Accuracy &amp; Latency Matrix
                  </h2>
                  <p class="text-xs text-[#7D808A] mt-0.5">
                    Side-by-side accuracy (%) and median latency (ms) across each healing &amp; orchestration lane.
                  </p>
                </div>
                <div class="flex items-center gap-3 text-xs">
                  <span class="font-medium text-[var(--accent-bright)]">SakThai</span>
                  <span class="text-[#7D808A]">/</span>
                  <span class="font-medium text-[var(--accent-secondary)]">Baseline</span>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                @for (row of res.byAgent; track row.agent) {
                  <div class="p-4 bg-[#141418] border border-[#26262C] rounded-xl space-y-3">
                    <div class="flex items-baseline justify-between gap-2">
                      <div>
                        <h3 class="text-sm font-semibold text-[#ECECEF] capitalize">{{ row.agent }}</h3>
                        <p class="text-[11px] text-[#7D808A]">{{ agentDomain(row.agent) }}</p>
                      </div>
                      <span
                        [class]="
                          row.sakthaiAvgAccuracy >= row.baselineAvgAccuracy
                            ? 'font-mono text-xs font-semibold text-[var(--accent-bright)] tabular-nums'
                            : 'font-mono text-xs font-semibold text-[var(--accent-secondary)] tabular-nums'
                        "
                      >
                        {{ deltaLabel(row.sakthaiAvgAccuracy - row.baselineAvgAccuracy) }}%
                      </span>
                    </div>

                    <!-- Accuracy bars -->
                    <div class="space-y-1.5 font-mono text-xs tabular-nums">
                      <div class="flex justify-between">
                        <span class="text-[var(--accent-bright)]">SakThai Acc</span>
                        <span class="text-[#ECECEF]">{{ row.sakthaiAvgAccuracy }}%</span>
                      </div>
                      <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                        <div
                          class="h-full bg-[var(--accent)]"
                          [style.width.%]="clampPct(row.sakthaiAvgAccuracy)"
                        ></div>
                      </div>

                      <div class="flex justify-between pt-0.5">
                        <span class="text-[var(--accent-secondary)]">Baseline Acc</span>
                        <span class="text-[#B5B7C0]">{{ row.baselineAvgAccuracy }}%</span>
                      </div>
                      <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                        <div
                          class="h-full bg-[var(--accent-secondary-bar)]"
                          [style.width.%]="clampPct(row.baselineAvgAccuracy)"
                        ></div>
                      </div>
                    </div>

                    <!-- Compact Historical Latency Sparkline -->
                    @if (agentSparklineSeries(row.agent).length > 0) {
                      <div class="pt-2 border-t border-[#222228]">
                        <app-latency-sparkline
                          [series]="agentSparklineSeries(row.agent)"
                          [height]="44"
                          [compact]="true"
                          [showSecondary]="false"
                          [activeId]="res.evaluatedAt"
                          (selectPoint)="selectRunByEvaluatedAt($event)"
                        ></app-latency-sparkline>
                      </div>
                    }

                    <!-- Latency Comparison Footer -->
                    <div class="pt-2 border-t border-[#222228] flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span class="text-[#9EA0AA]">
                        P50: <strong class="text-[#ECECEF]">{{ row.sakthaiP50LatencyMs }}ms</strong>
                      </span>
                      <span class="text-[#7D808A]">
                        Base: {{ row.baselineP50LatencyMs }}ms
                      </span>
                    </div>
                  </div>
                }
              </div>
            </div>

            <!-- Accuracy vs Latency Scatter Frontier SVG -->
            <div class="lg:col-span-5 bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-4">
              <div>
                <h2 class="text-base font-semibold text-[#ECECEF]">
                  Accuracy vs. Latency Frontier
                </h2>
                <p class="text-xs text-[#7D808A] mt-0.5">
                  Upper-left quadrant represents optimal edge agents (higher accuracy, lower latency).
                </p>
              </div>

              <div class="w-full bg-[#09090B] border border-[#222228] rounded-lg p-3">
                <svg viewBox="0 0 360 250" class="w-full h-auto" role="img" aria-label="Accuracy versus latency scatter plot">
                  <!-- Grid lines -->
                  <line x1="42" y1="20" x2="42" y2="210" stroke="#2C2C33" stroke-width="1" />
                  <line x1="42" y1="210" x2="340" y2="210" stroke="#2C2C33" stroke-width="1" />
                  <line x1="42" y1="115" x2="340" y2="115" stroke="#1D1D22" stroke-width="1" stroke-dasharray="3 3" />
                  <line x1="191" y1="20" x2="191" y2="210" stroke="#1D1D22" stroke-width="1" stroke-dasharray="3 3" />

                  <!-- Pass threshold horizontal guide -->
                  <line
                    x1="42"
                    [attr.y1]="scatterY(res.passThreshold)"
                    x2="340"
                    [attr.y2]="scatterY(res.passThreshold)"
                    stroke="#6E717C"
                    stroke-width="1"
                    stroke-dasharray="4 4"
                  />
                  <text
                    x="336"
                    [attr.y]="scatterY(res.passThreshold) - 4"
                    text-anchor="end"
                    fill="#8E919B"
                    font-size="9"
                    font-family="monospace"
                  >
                    Pass {{ res.passThreshold }}%
                  </text>

                  <!-- Axis labels -->
                  <text x="10" y="26" fill="#7D808A" font-size="9" font-family="monospace">100%</text>
                  <text x="16" y="118" fill="#7D808A" font-size="9" font-family="monospace">50%</text>
                  <text x="22" y="212" fill="#7D808A" font-size="9" font-family="monospace">0%</text>
                  <text x="42" y="228" fill="#7D808A" font-size="9" font-family="monospace">0ms</text>
                  <text x="340" y="228" text-anchor="end" fill="#7D808A" font-size="9" font-family="monospace">
                    {{ maxPlotLatency(res) }}ms
                  </text>
                  <text x="191" y="242" text-anchor="middle" fill="#8E919B" font-size="9" font-family="sans-serif">
                    Latency (ms) — lower is faster
                  </text>

                  <!-- Baseline points -->
                  @for (pt of scatterPoints(res); track pt.caseId + '-base') {
                    <circle
                      [attr.cx]="pt.bx"
                      [attr.cy]="pt.by"
                      r="5"
                      fill="var(--accent-secondary-bar)"
                      fill-opacity="0.85"
                      stroke="#070708"
                      stroke-width="1.2"
                    >
                      <title>{{ pt.agent }} (Baseline): {{ pt.bAcc }}% · {{ pt.bMs }}ms</title>
                    </circle>
                  }

                  <!-- SakThai points -->
                  @for (pt of scatterPoints(res); track pt.caseId + '-sak') {
                    <circle
                      [attr.cx]="pt.sx"
                      [attr.cy]="pt.sy"
                      r="6"
                      fill="var(--accent)"
                      stroke="#ECECEF"
                      stroke-width="1.2"
                    >
                      <title>{{ pt.agent }} (SakThai): {{ pt.sAcc }}% · {{ pt.sMs }}ms</title>
                    </circle>
                    <text
                      [attr.x]="pt.sx + 8"
                      [attr.y]="pt.sy + 3"
                      fill="#ECECEF"
                      font-size="8.5"
                      font-family="monospace"
                    >
                      {{ pt.agent }}
                    </text>
                  }
                </svg>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9EA0AA]">
                <span class="inline-flex items-center gap-1.5">
                  <span class="w-2.5 h-2.5 rounded-full bg-[var(--accent)] inline-block"></span>
                  <span>{{ shortModel(res.sakthaiModel) }}</span>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="w-2.5 h-2.5 rounded-full bg-[var(--accent-secondary-bar)] inline-block"></span>
                  <span>{{ shortModel(res.baselineModel) }}</span>
                </span>
              </div>
            </div>
          </section>

          <!-- Interactive Historical Latency Fluctuations Sparkline Panel -->
          <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-4">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 class="text-base font-semibold text-[#ECECEF]">
                  Historical Latency Fluctuations
                </h2>
                <p class="text-xs text-[#7D808A] mt-0.5">
                  Interactive run-over-run latency curve ({{ history().length }} saved runs). Hover to scrub ms telemetry or click any point to inspect that snapshot.
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <div class="inline-flex items-center gap-1 p-1 bg-[#141418] border border-[#26262C] rounded-lg">
                  <button
                    type="button"
                    (click)="sparklineScope.set('all')"
                    [class]="
                      sparklineScope() === 'all'
                        ? 'px-2.5 py-1 text-xs font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                        : 'px-2.5 py-1 text-xs text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                    "
                  >
                    Suite P50
                  </button>
                  @for (ag of agentMeta; track ag.id) {
                    <button
                      type="button"
                      (click)="sparklineScope.set(ag.id)"
                      [class]="
                        sparklineScope() === ag.id
                          ? 'px-2.5 py-1 text-xs font-semibold rounded bg-[#23232A] text-[var(--accent-bright)] cursor-pointer'
                          : 'px-2.5 py-1 text-xs text-[#8E919B] hover:text-[#ECECEF] cursor-pointer'
                      "
                    >
                      {{ ag.name }}
                    </button>
                  }
                </div>
                <button
                  type="button"
                  (click)="showSparklineBaseline.set(!showSparklineBaseline())"
                  class="px-3 py-1.5 text-xs font-mono text-[#B5B7C0] bg-[#141418] border border-[#26262C] hover:border-[var(--accent)] rounded-lg cursor-pointer"
                >
                  {{ showSparklineBaseline() ? 'Baseline: Shown' : 'Baseline: Hidden' }}
                </button>
              </div>
            </div>

            <div class="p-4 rounded-lg bg-[#09090B] border border-[#222228]">
              <app-latency-sparkline
                [series]="historicalSparklineSeries()"
                [height]="132"
                [compact]="false"
                [showSecondary]="showSparklineBaseline()"
                [activeId]="res.evaluatedAt"
                (selectPoint)="selectRunByEvaluatedAt($event)"
              ></app-latency-sparkline>
            </div>
          </section>

          <!-- Per-Case Detailed Metric Table -->
          <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
            <div class="px-6 py-4 border-b border-[#26262C] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base font-semibold text-[#ECECEF]">Per-Case Accuracy &amp; Latency Drilldown</h2>
                <p class="text-xs text-[#7D808A] mt-0.5">
                  Calibrated routing probability, tool-call validity, empathy fidelity, and latency per House of Sak prompt.
                </p>
              </div>
              <span class="font-mono text-xs text-[#7D808A]">
                {{ res.cases.length }} evaluated
              </span>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="bg-[#141418] border-b border-[#26262C] text-[#8E919B]">
                    <th class="py-3 px-6 font-medium">Agent &amp; Case</th>
                    <th class="py-3 px-3 font-medium">Routed Lane</th>
                    <th class="py-3 px-3 text-right font-medium">Route %</th>
                    <th class="py-3 px-3 text-right font-medium">Tool %</th>
                    <th class="py-3 px-3 text-right font-medium">Empathy %</th>
                    <th class="py-3 px-3 text-right font-medium">SakThai Acc</th>
                    <th class="py-3 px-3 text-right font-medium">Base Acc</th>
                    <th class="py-3 px-3 text-right font-medium">Latency (S / B)</th>
                    <th class="py-3 px-6 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#1D1D22]">
                  @for (c of res.cases; track c.caseId) {
                    <tr class="hover:bg-[#16161A] transition-colors">
                      <td class="py-3.5 px-6">
                        <div class="font-medium text-[#ECECEF]">{{ c.title }}</div>
                        <div class="text-[#7D808A] mt-0.5 capitalize">
                          <span class="text-[var(--accent-bright)]">{{ c.agent }}</span> · {{ c.language }}
                        </div>
                      </td>
                      <td class="py-3.5 px-3 font-mono text-[#B5B7C0]">
                        <span class="text-[var(--accent-bright)]">{{ c.sakthai.predictedAgent }}</span>
                        <span class="text-[#7D808A]"> / </span>
                        <span>{{ c.baseline.predictedAgent }}</span>
                      </td>
                      <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                        {{ c.sakthai.routingAccuracy }}%
                      </td>
                      <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                        {{ c.sakthai.toolValidity }}%
                      </td>
                      <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#B5B7C0]">
                        {{ c.sakthai.empathyFidelity }}%
                      </td>
                      <td class="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-[var(--accent-bright)]">
                        {{ c.sakthai.overallAccuracy }}%
                      </td>
                      <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[var(--accent-secondary)]">
                        {{ c.baseline.overallAccuracy }}%
                      </td>
                      <td class="py-3.5 px-3 text-right font-mono tabular-nums text-[#B5B7C0] whitespace-nowrap">
                        {{ c.sakthai.effectiveLatencyMs }}ms / {{ c.baseline.effectiveLatencyMs }}ms
                      </td>
                      <td class="py-3.5 px-6 text-right font-mono whitespace-nowrap">
                        <span
                          [class]="
                            c.sakthai.passed
                              ? 'text-[var(--accent-bright)] font-semibold'
                              : 'text-[#D68E5C] font-semibold'
                          "
                        >
                          {{ c.sakthai.passed ? 'PASS' : 'BELOW' }}
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        } @else {
          <!-- Clean Pre-Run Guide -->
          <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-8 text-center space-y-4">
            <h2 class="text-lg font-semibold text-[#ECECEF]">
              Ready to Benchmark All 6 House of Sak Agents
            </h2>
            <p class="text-sm text-[#9EA0AA] max-w-2xl mx-auto leading-relaxed">
              Click <strong class="text-[var(--accent-bright)]">Run Agent Benchmark</strong> above to evaluate Dream, Hope, Care, Joy, Trust, and Growth test cases with live calibrated scoring and P50/P95 latency comparisons. You can also expand <strong class="text-[#ECECEF]">Edit Suite</strong> to paste outputs and local millisecond timings from your own checkpoints.
            </p>
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 max-w-4xl mx-auto">
              @for (ag of agentMeta; track ag.id) {
                <div class="p-3 bg-[#141418] border border-[#26262C] rounded-lg text-left">
                  <p class="text-xs font-semibold text-[var(--accent-bright)]">{{ ag.name }}</p>
                  <p class="text-[11px] text-[#7D808A] mt-0.5">{{ ag.domain }}</p>
                </div>
              }
            </div>
          </section>
        }

        <!-- Automated Pass-Fail Regression Diff Panel & Local Saved Run History -->
        @if (history().length > 0) {
          <section class="atelier-panel rounded-2xl p-5 sm:p-6 space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222228] pb-4">
              <div>
                <p class="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--accent-secondary)]">
                  Automated Regression Guard · Local Snapshot History
                </p>
                <h2 class="text-base font-semibold text-[#ECECEF] mt-0.5">
                  Saved Benchmark Snapshots ({{ history().length }}) &amp; Pass-Fail Diff
                </h2>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="exportHistoryJson()"
                  class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer"
                >
                  Export JSON
                </button>
                <label class="px-3 py-1.5 text-xs font-medium text-[#C0C2C9] bg-[#101014] border border-[#26262C] hover:border-[var(--accent-secondary)] rounded-lg cursor-pointer">
                  Import JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    (change)="importHistoryJson($event)"
                    class="sr-only"
                  />
                </label>
                <button
                  type="button"
                  (click)="clearHistory()"
                  class="text-xs text-[#7D808A] hover:text-[#D68E5C] cursor-pointer px-2"
                >
                  Clear
                </button>
              </div>
            </div>

            <!-- Automated Pass-Fail Regression Diff between 2 Saved Runs -->
            @if (history().length >= 2) {
              <div class="p-4 sm:p-5 rounded-xl bg-[#09090B] border border-[#24242C] space-y-4">
                <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div class="md:col-span-4 space-y-1">
                    <label class="block text-[11px] font-mono uppercase text-[#8E919B]">Baseline Run (Older)</label>
                    <select
                      [ngModel]="effectiveBaselineRunId()"
                      (ngModelChange)="diffBaselineId.set($event)"
                      name="diffBaselineSelect"
                      class="w-full px-3 py-2 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-lg text-[#ECECEF]"
                    >
                      @for (run of history(); track run.evaluatedAt; let idx = $index) {
                        <option [value]="run.evaluatedAt">
                          #{{ history().length - idx }} · {{ shortModel(run.sakthaiModel) }} ({{ run.summary.sakthaiAvgAccuracy }}%)
                        </option>
                      }
                    </select>
                  </div>

                  <div class="md:col-span-4 space-y-1">
                    <label class="block text-[11px] font-mono uppercase text-[var(--accent-bright)]">Candidate Run (Newer)</label>
                    <select
                      [ngModel]="effectiveCandidateRunId()"
                      (ngModelChange)="diffCandidateId.set($event)"
                      name="diffCandidateSelect"
                      class="w-full px-3 py-2 text-xs font-mono bg-[#141418] border border-[#2C2C34] rounded-lg text-[#ECECEF]"
                    >
                      @for (run of history(); track run.evaluatedAt; let idx = $index) {
                        <option [value]="run.evaluatedAt">
                          #{{ history().length - idx }} · {{ shortModel(run.sakthaiModel) }} ({{ run.summary.sakthaiAvgAccuracy }}%)
                        </option>
                      }
                    </select>
                  </div>

                  @if (regressionDiff(); as diff) {
                    <div class="md:col-span-4 flex flex-col justify-center p-2.5 rounded-lg border"
                      [class]="
                        diff.regressedStages > 0
                          ? 'bg-[#1B120C] border-[var(--accent-secondary)]'
                          : diff.improvedStages > 0 || diff.accuracyDelta > 0
                            ? 'bg-[#1A160B] border-[var(--accent)]'
                            : 'bg-[#121216] border-[#2C2C34]'
                      "
                    >
                      <p class="text-[11px] font-mono font-semibold"
                        [class]="
                          diff.regressedStages > 0
                            ? 'text-[var(--accent-secondary)]'
                            : diff.improvedStages > 0 || diff.accuracyDelta > 0
                              ? 'text-[var(--accent-bright)]'
                              : 'text-[#D2D4DC]'
                        "
                      >
                        {{ diff.verdict }}
                      </p>
                      <p class="text-[11px] font-mono text-[#B5B7C0] tabular-nums mt-0.5">
                        Acc {{ deltaLabel(diff.accuracyDelta) }} pts · P50 {{ diff.latencyDeltaMs > 0 ? '+' : '' }}{{ diff.latencyDeltaMs }} ms · Pass {{ deltaLabel(diff.passRateDelta) }}%
                      </p>
                    </div>
                  }
                </div>

                @if (regressionDiff(); as diff) {
                  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    @for (st of diff.stages; track st.agent) {
                      <div
                        [class]="
                          st.status === 'regressed'
                            ? 'p-3 rounded-lg bg-[#1B120C] border border-[var(--accent-secondary)] space-y-1'
                            : st.status === 'improved'
                              ? 'p-3 rounded-lg bg-[#1A160B] border border-[var(--accent)] space-y-1'
                              : 'p-3 rounded-lg bg-[#111115] border border-[#222228] space-y-1'
                        "
                      >
                        <div class="flex items-center justify-between text-[11px] font-mono">
                          <span class="capitalize text-[#ECECEF] font-semibold">{{ st.agent }}</span>
                          <span
                            [class]="
                              st.status === 'regressed'
                                ? 'text-[var(--accent-secondary)] font-semibold'
                                : st.status === 'improved'
                                  ? 'text-[var(--accent-bright)] font-semibold'
                                  : 'text-[#8E919B]'
                            "
                          >
                            {{ st.transition }}
                          </span>
                        </div>
                        <p class="text-xs font-mono tabular-nums text-[#ECECEF]">
                          {{ deltaLabel(st.accDelta) }} pts
                        </p>
                        <p class="text-[10px] font-mono tabular-nums text-[#8E919B]">
                          {{ st.latencyDeltaMs > 0 ? '+' : '' }}{{ st.latencyDeltaMs }} ms P50
                        </p>
                      </div>
                    }
                  </div>
                }
              </div>
            } @else {
              <p class="text-xs text-[#8E919B]">
                Run the benchmark once more (or import a saved JSON snapshot) to unlock automated Pass-Fail regression diffing between two runs.
              </p>
            }

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              @for (run of history(); track run.evaluatedAt) {
                <button
                  type="button"
                  (click)="result.set(run)"
                  class="p-3.5 text-left bg-[#141418] border border-[#26262C] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer space-y-1"
                >
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="font-medium text-[#ECECEF] truncate">{{ shortModel(run.sakthaiModel) }}</span>
                    <span class="font-mono text-[var(--accent-bright)] tabular-nums shrink-0">
                      {{ run.summary.sakthaiAvgAccuracy }}%
                    </span>
                  </div>
                  <div class="flex items-center justify-between text-[11px] text-[#7D808A] font-mono tabular-nums">
                    <span>vs {{ shortModel(run.baselineModel) }}</span>
                    <span>P50 {{ run.summary.sakthaiP50Ms }}ms</span>
                  </div>
                </button>
              }
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class HouseOfSakWorkbenchComponent implements OnChanges, OnDestroy {
  private readonly api = inject(StudioApiService);
  private readonly audio = inject(MetallicAudioService);
  private benchController: AbortController | null = null;

  @Input() hubModels: HfRepo[] = [];

  readonly agentMeta = AGENT_META;
  readonly baselinePresets = BASELINE_PRESETS;

  readonly workbenchMode = signal<"agents" | "specs">("agents");
  readonly selectedAgents = signal<HouseOfSakAgentId[]>([
    "dream",
    "hope",
    "care",
    "joy",
    "trust",
    "growth",
  ]);
  readonly testCases = signal<HouseOfSakTestCase[]>(
    DEFAULT_TEST_CASES.map((tc) => ({ ...tc }))
  );
  readonly showCaseEditor = signal(false);
  readonly showTerminal = signal(true);
  readonly terminalLogs = signal<BenchmarkLogEvent[]>([]);
  readonly activeStreamStage = signal<HouseOfSakAgentId | null>(null);

  sakthaiModel = "Nanthasit/sakthai-context-3b-merged-v8.1";
  baselineModel = "Qwen/Qwen2.5-3B-Instruct";
  passThreshold = 75;

  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<HouseOfSakBenchmarkResult | null>(null);
  readonly history = signal<HouseOfSakBenchmarkResult[]>(this.loadHistory());
  readonly diffBaselineId = signal<string | null>(null);
  readonly diffCandidateId = signal<string | null>(null);
  readonly executeLiveSakthai = signal(false);
  readonly sparklineScope = signal<"all" | HouseOfSakAgentId>("all");
  readonly showSparklineBaseline = signal(true);

  readonly effectiveCandidateRunId = computed(() => {
    const runs = this.history();
    const chosen = this.diffCandidateId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[0]?.evaluatedAt ?? "";
  });

  readonly effectiveBaselineRunId = computed(() => {
    const runs = this.history();
    const chosen = this.diffBaselineId();
    if (chosen && runs.some((r) => r.evaluatedAt === chosen)) return chosen;
    return runs[1]?.evaluatedAt ?? runs[0]?.evaluatedAt ?? "";
  });

  readonly regressionDiff = computed(() => {
    const runs = this.history();
    if (runs.length < 2) return null;
    const base = runs.find((r) => r.evaluatedAt === this.effectiveBaselineRunId()) ?? runs[1];
    const cand = runs.find((r) => r.evaluatedAt === this.effectiveCandidateRunId()) ?? runs[0];
    if (!base || !cand) return null;

    const accuracyDelta = Number((cand.summary.sakthaiAvgAccuracy - base.summary.sakthaiAvgAccuracy).toFixed(1));
    const latencyDeltaMs = Math.round(cand.summary.sakthaiP50Ms - base.summary.sakthaiP50Ms);
    const passRateDelta = Number((cand.summary.sakthaiPassRate - base.summary.sakthaiPassRate).toFixed(1));

    const stages = AGENT_META.map((ag) => {
      const bRow = base.byAgent.find((a) => a.agent === ag.id);
      const cRow = cand.byAgent.find((a) => a.agent === ag.id);
      const bAcc = bRow?.sakthaiAvgAccuracy ?? 0;
      const cAcc = cRow?.sakthaiAvgAccuracy ?? 0;
      const bPass = (bRow?.sakthaiPassRate ?? 0) >= 50;
      const cPass = (cRow?.sakthaiPassRate ?? 0) >= 50;
      const accDelta = Number((cAcc - bAcc).toFixed(1));
      const latencyDelta = Math.round((cRow?.sakthaiP50LatencyMs ?? 0) - (bRow?.sakthaiP50LatencyMs ?? 0));

      let status: "regressed" | "improved" | "steady" = "steady";
      let transition = cPass ? "PASS" : "FAIL";
      if (bPass && !cPass) {
        status = "regressed";
        transition = "PASS→FAIL";
      } else if (!bPass && cPass) {
        status = "improved";
        transition = "FAIL→PASS";
      } else if (accDelta <= -3) {
        status = "regressed";
        transition = "DROP";
      } else if (accDelta >= 3) {
        status = "improved";
        transition = "GAIN";
      }

      return {
        agent: ag.id,
        accDelta,
        latencyDeltaMs: latencyDelta,
        status,
        transition,
      };
    });

    const regressedStages = stages.filter((s) => s.status === "regressed").length;
    const improvedStages = stages.filter((s) => s.status === "improved").length;

    const verdict =
      regressedStages > 0
        ? `REGRESSION ALERT · ${regressedStages} stage(s) degraded`
        : improvedStages > 0 || accuracyDelta > 0
          ? `IMPROVED · ${improvedStages} stage(s) gained`
          : "NO REGRESSIONS DETECTED";

    return {
      accuracyDelta,
      latencyDeltaMs,
      passRateDelta,
      regressedStages,
      improvedStages,
      verdict,
      stages,
    };
  });

  readonly activeLocalModel = this.api.activeSakthaiModel;

  private readonly hubModelsSignal = signal<HfRepo[]>([]);

  readonly historicalSparklineSeries = computed<LatencySparklinePoint[]>(() => {
    const scope = this.sparklineScope();
    const runs = [...this.history()].reverse();

    if (runs.length >= 2) {
      return runs
        .map((run, idx) => {
          if (scope === "all") {
            return {
              id: run.evaluatedAt,
              label: `Run #${idx + 1}`,
              timestamp: run.evaluatedAt,
              primaryMs: run.summary.sakthaiP50Ms,
              secondaryMs: run.summary.baselineP50Ms,
              p95Ms: run.summary.sakthaiP95Ms,
              accuracy: run.summary.sakthaiAvgAccuracy,
              modelLabel: this.shortModel(run.sakthaiModel),
            };
          }
          const ag = run.byAgent.find((a) => a.agent === scope);
          if (!ag) return null;
          return {
            id: run.evaluatedAt,
            label: `Run #${idx + 1}`,
            timestamp: run.evaluatedAt,
            primaryMs: ag.sakthaiP50LatencyMs,
            secondaryMs: ag.baselineP50LatencyMs,
            accuracy: ag.sakthaiAvgAccuracy,
            modelLabel: this.shortModel(run.sakthaiModel),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }

    const current = this.result() ?? runs[0] ?? null;
    if (!current) return [];
    const targetCases =
      scope === "all" ? current.cases : current.cases.filter((c) => c.agent === scope);
    return targetCases.map((c) => ({
      id: current.evaluatedAt,
      label: c.agent.toUpperCase(),
      timestamp: current.evaluatedAt,
      primaryMs: c.sakthai.effectiveLatencyMs,
      secondaryMs: c.baseline.effectiveLatencyMs,
      accuracy: c.sakthai.overallAccuracy,
      modelLabel: this.shortModel(current.sakthaiModel),
    }));
  });

  private readonly customCandidateOption = signal<string | null>(null);

  readonly sakthaiModelOptions = computed(() => {
    const fromHub = this.hubModelsSignal().map((m) => m.id);
    const custom = this.customCandidateOption();
    const list = [
      ...(custom ? [custom] : []),
      ...(fromHub.length > 0 ? fromHub : [this.sakthaiModel]),
    ];
    return Array.from(new Set(list));
  });

  handleMatrixModelSelect(model: { id: string; repoId: string; name: string }) {
    this.customCandidateOption.set(model.repoId);
    this.sakthaiModel = model.repoId;
  }

  readonly activeCases = computed(() => {
    const allowed = new Set(this.selectedAgents());
    return this.testCases().filter((tc) => allowed.has(tc.agent));
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["hubModels"]) {
      this.hubModelsSignal.set(this.hubModels);
      const preferred = this.hubModels.find((m) => m.id.toLowerCase().includes("sakthai"));
      if (preferred) {
        this.sakthaiModel = preferred.id;
      } else if (this.hubModels[0]) {
        this.sakthaiModel = this.hubModels[0].id;
      }
    }
  }

  ngOnDestroy(): void {
    this.benchController?.abort();
  }

  private loadHistory(): HouseOfSakBenchmarkResult[] {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveHistory(next: HouseOfSakBenchmarkResult[]) {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next.slice(0, 20)));
    } catch {
      // ignore storage errors
    }
  }

  agentSparklineSeries(agent: HouseOfSakAgentId): LatencySparklinePoint[] {
    const runs = [...this.history()].reverse();
    const multi = runs
      .map((run, idx) => {
        const ag = run.byAgent.find((a) => a.agent === agent);
        if (!ag) return null;
        return {
          id: run.evaluatedAt,
          label: `Run #${idx + 1}`,
          primaryMs: ag.sakthaiP50LatencyMs,
          secondaryMs: ag.baselineP50LatencyMs,
          accuracy: ag.sakthaiAvgAccuracy,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (multi.length > 0) return multi;

    const current = this.result();
    const ag = current?.byAgent.find((a) => a.agent === agent);
    if (!current || !ag) return [];
    return [
      {
        id: current.evaluatedAt,
        label: "Latest",
        primaryMs: ag.sakthaiP50LatencyMs,
        secondaryMs: ag.baselineP50LatencyMs,
        accuracy: ag.sakthaiAvgAccuracy,
      },
    ];
  }

  selectRunByEvaluatedAt(evaluatedAt: string) {
    const found = this.history().find((r) => r.evaluatedAt === evaluatedAt);
    if (found) {
      this.result.set(found);
    }
  }

  toggleAgent(agent: HouseOfSakAgentId) {
    this.selectedAgents.update((prev) => {
      if (prev.includes(agent)) {
        if (prev.length === 1) return prev;
        return prev.filter((a) => a !== agent);
      }
      return [...prev, agent];
    });
  }

  selectAllAgents() {
    this.selectedAgents.set(["dream", "hope", "care", "joy", "trust", "growth"]);
  }

  stageStatusLabel(agent: HouseOfSakAgentId): string {
    if (this.activeStreamStage() === agent) return "ACTIVE";
    const res = this.result();
    const summary = res?.byAgent.find((a) => a.agent === agent);
    if (summary) {
      return `${summary.sakthaiAvgAccuracy}%`;
    }
    return this.selectedAgents().includes(agent) ? "READY" : "OFF";
  }

  stageStatusClass(agent: HouseOfSakAgentId): string {
    if (this.activeStreamStage() === agent) return "text-[var(--accent-bright)] font-semibold";
    const res = this.result();
    const summary = res?.byAgent.find((a) => a.agent === agent);
    if (summary) {
      return summary.sakthaiPassRate >= 50
        ? "text-[var(--accent)] font-semibold"
        : "text-[var(--accent-secondary)] font-semibold";
    }
    return this.selectedAgents().includes(agent) ? "text-[#9EA0AA]" : "text-[#565863]";
  }

  addCustomCase() {
    const idx = this.testCases().length + 1;
    this.testCases.update((prev) => [
      ...prev,
      {
        id: `hos-custom-${Date.now()}`,
        agent: "care",
        title: `Custom Agent Scenario #${idx}`,
        language: "Thai/EN",
        prompt: "ช่วยสรุปแผนพักผ่อนและตั้งเวลาแจ้งเตือน 20:30 ICT",
        expectedTool: "schedule_checkin",
        sakthaiResponse: `<tool_call>\n{"name": "schedule_checkin", "arguments": {"agent_lane": "care", "time": "20:30", "timezone": "Asia/Bangkok"}}\n</tool_call>`,
        baselineResponse: "Sure, I recommend resting at 8:30 PM tonight.",
        sakthaiLocalLatencyMs: null,
        baselineLocalLatencyMs: null,
      },
    ]);
  }

  removeCase(id: string) {
    this.testCases.update((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  }

  resetDefaultCases() {
    this.testCases.set(DEFAULT_TEST_CASES.map((tc) => ({ ...tc })));
  }

  stopSuite() {
    this.benchController?.abort();
    this.running.set(false);
    this.activeStreamStage.set(null);
  }

  async runSuite() {
    const casesToRun = this.activeCases();
    if (casesToRun.length === 0 || this.running()) return;

    this.benchController?.abort();
    const controller = new AbortController();
    this.benchController = controller;

    this.running.set(true);
    this.error.set(null);
    this.showTerminal.set(true);
    this.terminalLogs.set([]);
    this.activeStreamStage.set(null);

    try {
      const data = await this.api.streamHouseOfSakBenchmark(
        {
          sakthaiModel: this.sakthaiModel,
          baselineModel: this.baselineModel,
          passThreshold: this.passThreshold,
          executeLiveSakthai: this.executeLiveSakthai(),
          testCases: casesToRun,
        },
        {
          signal: controller.signal,
          onLog: (logEvent) => {
            this.terminalLogs.update((prev) => [...prev, logEvent]);
            if (logEvent.agent) {
              this.activeStreamStage.set(logEvent.agent);
            }
          },
        }
      );
      this.result.set(data);
      const updated = [data, ...this.history()].slice(0, 20);
      this.history.set(updated);
      this.saveHistory(updated);
      this.audio.playBenchmarkComplete(data.summary.sakthaiPassRate >= 50);
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg =
          err instanceof Error ? err.message : "Failed to run House of Sak agent benchmark.";
        this.error.set(msg);
        this.audio.playError();
        this.terminalLogs.update((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            ts: new Date().toISOString(),
            elapsedMs: prev.length > 0 ? prev[prev.length - 1].elapsedMs : 0,
            level: "error",
            stage: "stream_error",
            message: msg,
          },
        ]);
      }
    } finally {
      this.running.set(false);
      this.activeStreamStage.set(null);
      if (this.benchController === controller) {
        this.benchController = null;
      }
    }
  }

  clearHistory() {
    this.history.set([]);
    this.diffBaselineId.set(null);
    this.diffCandidateId.set(null);
    this.saveHistory([]);
  }

  exportHistoryJson() {
    const payload = {
      schema: "sakthai-benchmark-snapshots-v1",
      exportedAt: new Date().toISOString(),
      runs: this.history(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-benchmark-snapshots-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async importHistoryJson(event: Event) {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { runs?: unknown[] } | unknown[];
      const rawRuns = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.runs) ? parsed.runs : [];
      const valid = rawRuns.filter(
        (r): r is HouseOfSakBenchmarkResult =>
          Boolean(r) &&
          typeof r === "object" &&
          typeof (r as HouseOfSakBenchmarkResult).evaluatedAt === "string" &&
          Boolean((r as HouseOfSakBenchmarkResult).summary) &&
          Array.isArray((r as HouseOfSakBenchmarkResult).byAgent)
      );
      if (valid.length > 0) {
        const existing = new Set(this.history().map((h) => h.evaluatedAt));
        const merged = [...valid.filter((v) => !existing.has(v.evaluatedAt)), ...this.history()].slice(0, 20);
        this.history.set(merged);
        this.saveHistory(merged);
        this.audio.playBenchmarkComplete(true);
      }
    } catch {
      this.error.set("Could not parse benchmark snapshot JSON file.");
      this.audio.playError();
    } finally {
      if (input) input.value = "";
    }
  }

  exportBenchmarkCsv() {
    const res = this.result();
    if (!res) return;
    const headers = [
      "Agent",
      "Case",
      "Language",
      "SakThai Predicted",
      "SakThai Routing %",
      "SakThai Tool %",
      "SakThai Empathy %",
      "SakThai Accuracy %",
      "SakThai Latency ms",
      "Baseline Accuracy %",
      "Baseline Latency ms",
      "Passed",
    ];
    const rows = res.cases.map((c) => [
      c.agent,
      c.title,
      c.language,
      c.sakthai.predictedAgent,
      c.sakthai.routingAccuracy,
      c.sakthai.toolValidity,
      c.sakthai.empathyFidelity,
      c.sakthai.overallAccuracy,
      c.sakthai.effectiveLatencyMs,
      c.baseline.overallAccuracy,
      c.baseline.effectiveLatencyMs,
      c.sakthai.passed ? "PASS" : "BELOW",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "house-of-sak-agent-benchmark.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  agentDomain(agent: HouseOfSakAgentId): string {
    return AGENT_META.find((a) => a.id === agent)?.domain ?? "";
  }

  shortModel(id: string): string {
    return id.includes("/") ? id.split("/").slice(1).join("/") : id;
  }

  deltaLabel(delta: number): string {
    const rounded = Number(delta.toFixed(1));
    return rounded >= 0 ? `+${rounded}` : String(rounded);
  }

  clampPct(val: number): number {
    return Math.max(2, Math.min(100, Math.round(val)));
  }

  maxPlotLatency(res: HouseOfSakBenchmarkResult): number {
    const allMs = res.cases.flatMap((c) => [
      c.sakthai.effectiveLatencyMs,
      c.baseline.effectiveLatencyMs,
    ]);
    const peak = Math.max(400, ...allMs);
    return Math.ceil(peak / 50) * 50;
  }

  scatterY(accuracyPct: number): number {
    const clamped = Math.max(0, Math.min(100, accuracyPct));
    return Math.round(210 - (clamped / 100) * 190);
  }

  scatterPoints(res: HouseOfSakBenchmarkResult) {
    const maxMs = this.maxPlotLatency(res);
    const toX = (ms: number) => Math.round(42 + (Math.min(maxMs, Math.max(0, ms)) / maxMs) * 290);
    return res.cases.map((c) => ({
      caseId: c.caseId,
      agent: c.agent,
      sx: toX(c.sakthai.effectiveLatencyMs),
      sy: this.scatterY(c.sakthai.overallAccuracy),
      sAcc: c.sakthai.overallAccuracy,
      sMs: c.sakthai.effectiveLatencyMs,
      bx: toX(c.baseline.effectiveLatencyMs),
      by: this.scatterY(c.baseline.overallAccuracy),
      bAcc: c.baseline.overallAccuracy,
      bMs: c.baseline.effectiveLatencyMs,
    }));
  }
}
