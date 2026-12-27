import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, OnDestroy, inject, signal, computed } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { formatBytes, formatContext, formatNumber, formatParams } from "../utils/formatters";
import type {
  CalibratedModelScore,
  HeadToHeadEvalResult,
  HfRepo,
  LocalEvalEntry,
  ModelComparisonSpec,
} from "../../types/studio";

const STANDARD_OPEN_WEIGHTS = [
  { id: "Qwen/Qwen2.5-3B-Instruct", label: "Qwen2.5-3B-Instruct" },
  { id: "Qwen/Qwen2.5-1.5B-Instruct", label: "Qwen2.5-1.5B-Instruct" },
  { id: "Qwen/Qwen2.5-7B-Instruct", label: "Qwen2.5-7B-Instruct" },
  { id: "Qwen/Qwen2.5-0.5B-Instruct", label: "Qwen2.5-0.5B-Instruct" },
  { id: "meta-llama/Llama-3.2-3B-Instruct", label: "Llama-3.2-3B-Instruct" },
  { id: "microsoft/Phi-3.5-mini-instruct", label: "Phi-3.5-mini-instruct" },
  { id: "mistralai/Mistral-7B-Instruct-v0.3", label: "Mistral-7B-Instruct-v0.3" },
];

const LOCAL_EVAL_STORAGE_KEY = "sakthai_local_benchmarks_v1";

const H2H_SAMPLES = [
  {
    label: "Thai/EN Tool Call",
    prompt:
      "เช็คสภาพอากาศที่กรุงเทพฯ วันนี้แบบเซลเซียส แล้วแจ้งเตือนถ้าฝนจะตก (Check Bangkok weather in Celsius and alert if rain is expected).",
    sakthaiOutput: `<tool_call>
{"name": "get_weather_forecast", "arguments": {"city": "Bangkok", "country": "TH", "units": "celsius", "include_rain_alert": true}}
</tool_call>`,
    baselineOutput: `Sure! To check the weather in Bangkok today, I can call the weather tool for you:
\`\`\`json
{"function": "weather", "location": "Bangkok"}
\`\`\`
Please let me know if you also want humidity details!`,
  },
  {
    label: "House of Sak Triage",
    prompt:
      "User feels overwhelmed by career burnout and asks to log a gentle evening check-in reminder at 21:00 ICT.",
    sakthaiOutput: `<tool_call>
{"name": "schedule_checkin", "arguments": {"agent_lane": "care", "time": "21:00", "timezone": "Asia/Bangkok", "topic": "evening_decompression"}}
</tool_call>`,
    baselineOutput:
      "I hear that you are feeling overwhelmed by burnout. Taking a break is important. I would set a reminder for 9 PM, though I am not sure which calendar tool is connected.",
  },
];

@Component({
  selector: "app-model-benchmark",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Cohort Selection Panel -->
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p class="text-xs text-[#C87D4B]">
              Comparative Evaluation · Live Hugging Face Specs + Calibrated Scoring
            </p>
            <h2 class="text-2xl font-semibold text-[var(--accent-bright)] mt-1">
              SakThai vs. Standard Open-Weight Models
            </h2>
            <p class="text-sm text-[#B5B7C0] mt-1 max-w-3xl">
              Compare parameter footprints, estimated Q4_K_M edge RAM, native tool-call templates, GGUF portability, and calibrated readiness scores side by side.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="fetchLiveComparison()"
              [disabled]="specsLoading() || selectedPayload().length === 0"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span>{{ specsLoading() ? 'Syncing...' : 'Refresh Specs' }}</span>
            </button>
            <button
              type="button"
              (click)="handleRunCalibratedSuite()"
              [disabled]="scoringLoading() || specs().length === 0"
              class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span>{{ scoringLoading() ? 'Scoring Cohort...' : 'Run Calibrated Suite' }}</span>
            </button>
            <button
              type="button"
              (click)="handleExportCsv()"
              [disabled]="specs().length === 0"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-[#222228]">
          <!-- SakThai Selector -->
          <div class="space-y-2.5">
            <div class="flex items-baseline justify-between">
              <h3 class="text-xs font-semibold text-[var(--accent-bright)]">
                SakThai &amp; Nanthasit Models ({{ selectedSakthaiIds().length }}/4)
              </h3>
              <span class="text-xs text-[#7D808A]">Live from Hub</span>
            </div>
            @if (hubModels.length === 0) {
              <p class="text-xs text-[#7D808A]">Loading Nanthasit Hub models...</p>
            } @else {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                @for (m of hubModels.slice(0, 14); track m.id) {
                  <button
                    type="button"
                    (click)="toggleSakthai(m.id)"
                    [class]="
                      selectedSakthaiIds().includes(m.id)
                        ? 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[var(--accent-tint)] border-[var(--accent)] text-[var(--accent-bright)]'
                        : 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#26262C] text-[#B5B7C0] hover:border-[#4A4B54]'
                    "
                  >
                    <span class="truncate font-medium">{{ m.shortName }}</span>
                    @if (selectedSakthaiIds().includes(m.id)) {
                      <span class="text-[var(--accent)] shrink-0 font-bold">✓</span>
                    }
                  </button>
                }
              </div>
            }
          </div>

          <!-- Open-Weight Baselines Selector -->
          <div class="space-y-2.5">
            <div class="flex items-baseline justify-between">
              <h3 class="text-xs font-semibold text-[var(--accent-secondary)]">
                Standard Open-Weight Baselines ({{ selectedBaselineIds().length }}/4)
              </h3>
              <span class="text-xs text-[#7D808A]">Qwen2.5 · Llama · Phi · Mistral</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              @for (b of allBaselineOptions(); track b.id) {
                <button
                  type="button"
                  (click)="toggleBaseline(b.id)"
                  [class]="
                    selectedBaselineIds().includes(b.id)
                      ? 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[#1B130E] border-[#B87333] text-[#E6A16E]'
                      : 'flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer bg-[#141418] border-[#26262C] text-[#B5B7C0] hover:border-[#4A4B54]'
                  "
                >
                  <span class="truncate font-medium">{{ b.label }}</span>
                  @if (selectedBaselineIds().includes(b.id)) {
                    <span class="text-[#CE824B] shrink-0 font-bold">✓</span>
                  }
                </button>
              }
            </div>
            <form (ngSubmit)="handleAddCustomBaseline()" class="flex gap-2 pt-1">
              <input
                type="text"
                [(ngModel)]="customBaselineInput"
                name="customBaselineInput"
                placeholder="Add any public HF model (e.g. google/gemma-2-2b-it)"
                class="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer shrink-0"
              >
                <span>+ Add</span>
              </button>
            </form>
          </div>
        </div>

        @if (specsError()) {
          <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
            Notice: {{ specsError() }}
          </div>
        }
        @if (scoringError()) {
          <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
            Notice: {{ scoringError() }}
          </div>
        }
      </section>

      <!-- KPI Summary Strip -->
      @if (specs().length > 0) {
        <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
            <p class="text-xs text-[#8E919B]">SakThai Avg Q4 Edge RAM</p>
            <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
              {{ cohortSummary().avgSakRam !== null ? cohortSummary().avgSakRam + ' GB' : '—' }}
            </p>
            <p class="text-xs text-[#7D808A] mt-1">
              Baseline avg:
              {{ cohortSummary().avgBaseRam !== null ? cohortSummary().avgBaseRam + ' GB' : '—' }}
            </p>
          </div>

          <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
            <p class="text-xs text-[#8E919B]">Native Tool-Call Templates</p>
            <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
              {{ cohortSummary().sakToolReady }}/{{ cohortSummary().sakCount }}
            </p>
            <p class="text-xs text-[#7D808A] mt-1">
              Baselines ready: {{ cohortSummary().baseToolReady }}/{{ cohortSummary().baseCount }}
            </p>
          </div>

          <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
            <p class="text-xs text-[#8E919B]">Calibrated Composite Delta</p>
            <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
              {{
                cohortSummary().avgSakComposite !== null && cohortSummary().avgBaseComposite !== null
                  ? ((cohortSummary().avgSakComposite! - cohortSummary().avgBaseComposite!) >= 0 ? '+' : '') +
                    (cohortSummary().avgSakComposite! - cohortSummary().avgBaseComposite!).toFixed(1) +
                    ' pts'
                  : 'Run Suite'
              }}
            </p>
            <p class="text-xs text-[#7D808A] mt-1">
              {{
                cohortSummary().avgSakComposite !== null
                  ? 'SakThai ' + cohortSummary().avgSakComposite + ' vs Open ' + (cohortSummary().avgBaseComposite ?? '—')
                  : 'Click Run Calibrated Suite above'
              }}
            </p>
          </div>

          <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-5">
            <p class="text-xs text-[#8E919B]">Models Under Comparison</p>
            <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
              {{ specs().length }}
            </p>
            <p class="text-xs text-[#7D808A] mt-1">
              {{ cohortSummary().sakCount }} SakThai · {{ cohortSummary().baseCount }} Open Weight
            </p>
          </div>
        </section>
      }

      <!-- Section A: Live Architecture, Footprint & Edge Efficiency Matrix -->
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
        <div class="px-6 py-4 border-b border-[#26262C] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-semibold text-[#ECECEF]">
              Live Specification &amp; Footprint Comparison Matrix
            </h3>
            <p class="text-xs text-[#7D808A] mt-0.5">
              Measured directly from live Hugging Face safetensors, config.json, tokenizer chat templates, and GGUF trees.
            </p>
          </div>
          <div class="flex items-center gap-3 text-xs">
            <span class="font-medium text-[var(--accent-bright)]">Primary · SakThai Cohort</span>
            <span class="text-[#7D808A]">/</span>
            <span class="font-medium text-[var(--accent-secondary)]">Secondary · Open-Weight Baselines</span>
          </div>
        </div>

        @if (specsLoading() && specs().length === 0) {
          <div class="p-8 text-sm text-[#9EA0AA]">
            Querying live Hugging Face configs and weight trees...
          </div>
        } @else if (specs().length === 0) {
          <div class="p-10 text-center text-sm text-[#7D808A]">
            Select at least one SakThai model and one open-weight baseline above to compare specifications.
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-[#26262C] bg-[#141418] text-xs font-medium text-[#8E919B]">
                  <th class="py-3 px-6">Model &amp; Lineage</th>
                  <th class="py-3 px-4">Type</th>
                  <th class="py-3 px-4 text-right">Params</th>
                  <th class="py-3 px-4 text-right">Est. Q4 RAM</th>
                  <th class="py-3 px-4 text-right">Context</th>
                  <th class="py-3 px-4">Tool Template</th>
                  <th class="py-3 px-4 text-right">Hub Downloads</th>
                  <th class="py-3 px-6 text-right">Composite Score</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#1D1D22] text-sm">
                @for (m of specs(); track m.id) {
                  <tr class="hover:bg-[#16161A] transition-colors">
                    <td class="py-3.5 px-6">
                      <div class="flex items-center gap-2">
                        <a
                          [href]="m.url"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="font-medium text-[#ECECEF] hover:text-[var(--accent-bright)] transition-colors"
                        >
                          {{ m.shortName }} ↗
                        </a>
                      </div>
                      <div class="text-xs text-[#7D808A] mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span
                          [class]="
                            m.group === 'sakthai'
                              ? 'font-medium text-[var(--accent-bright)]'
                              : 'font-medium text-[var(--accent-secondary)]'
                          "
                        >
                          {{ m.group === 'sakthai' ? 'SakThai' : 'Open Weight' }}
                        </span>
                        <span>·</span>
                        <span>{{ m.architecture }}</span>
                        @if (m.baseModel) {
                          <span>·</span>
                          <span class="truncate max-w-[200px]">base: {{ m.baseModel }}</span>
                        }
                      </div>
                      @if (m.error) {
                        <p class="text-xs text-[#D68E5C] mt-1">{{ m.error }}</p>
                      }
                    </td>
                    <td class="py-3.5 px-4 text-xs text-[#B5B7C0] whitespace-nowrap">
                      <div>{{ m.artifactType }}</div>
                      <div class="text-[#7D808A] mt-0.5">
                        {{ m.ggufFiles.length > 0 ? m.ggufFiles.length + ' GGUF' : fmtBytes(m.totalWeightBytes) }}
                      </div>
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono text-xs text-[#ECECEF] tabular-nums">
                      {{ fmtParams(m.parameterCount) }}
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                      @if (m.estimatedQ4Gb !== null) {
                        <div class="inline-flex flex-col items-end gap-1">
                          <span class="text-[#ECECEF]">{{ m.estimatedQ4Gb }} GB</span>
                          <div class="w-16 h-1 bg-[#222228] rounded-full overflow-hidden">
                            <div
                              [class]="m.group === 'sakthai' ? 'h-full bg-[var(--accent)]' : 'h-full bg-[var(--accent-secondary-bar)]'"
                              [style.width.%]="ramBarPct(m.estimatedQ4Gb)"
                            ></div>
                          </div>
                        </div>
                      } @else {
                        <span class="text-[#7D808A]">—</span>
                      }
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono text-xs text-[#B5B7C0] tabular-nums">
                      {{ fmtContext(m.contextWindow) }}
                    </td>
                    <td class="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        [class]="
                          m.hasToolCallTemplate
                            ? 'text-[var(--accent-bright)] font-medium'
                            : 'text-[#7D808A]'
                        "
                      >
                        {{ m.hasToolCallTemplate ? 'Verified' : 'Standard Chat' }}
                      </span>
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono text-xs text-[#B5B7C0] tabular-nums">
                      {{ fmtNum(m.downloads) }}
                    </td>
                    <td class="py-3.5 px-6 text-right font-mono text-xs tabular-nums">
                      @if (scores()[m.id]; as sc) {
                        <span class="font-semibold text-[var(--accent-bright)] text-sm">
                          {{ sc.compositeScore.toFixed(1) }}
                        </span>
                      } @else {
                        <span class="text-[#7D808A]">—</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <!-- Section B: Sub-Tabs for Calibrated Breakdown, Head-to-Head Judge, and Local Eval Log -->
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
        <div class="px-6 py-3 bg-[#141418] border-b border-[#26262C] flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-1 p-1 bg-[#0B0B0D] border border-[#26262C] rounded-lg overflow-x-auto">
            <button
              type="button"
              (click)="evalSubTab.set('calibrated')"
              [class]="
                evalSubTab() === 'calibrated'
                  ? 'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-[#26262C] text-[var(--accent-bright)]'
                  : 'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Calibrated Rubric Breakdown
            </button>
            <button
              type="button"
              (click)="evalSubTab.set('headtohead')"
              [class]="
                evalSubTab() === 'headtohead'
                  ? 'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-[#26262C] text-[var(--accent-bright)]'
                  : 'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Head-to-Head Output Judge
            </button>
            <button
              type="button"
              (click)="evalSubTab.set('local')"
              [class]="
                evalSubTab() === 'local'
                  ? 'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-[#26262C] text-[var(--accent-bright)]'
                  : 'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
              "
            >
              Local Eval Log ({{ localEvals().length }})
            </button>
          </div>
          <p class="text-xs text-[#7D808A]">
            Gemini Decision 2 calibrated scoring &amp; browser-persisted eval logs
          </p>
        </div>

        <!-- Sub-tab 1: Calibrated Rubric Breakdown -->
        @if (evalSubTab() === 'calibrated') {
          <div class="p-6">
            @if (!hasAnyScores()) {
              <div class="py-10 text-center space-y-3">
                <p class="text-base font-medium text-[#ECECEF]">
                  No calibrated rubric run yet for this cohort
                </p>
                <p class="text-sm text-[#9EA0AA] max-w-xl mx-auto">
                  Evaluate every selected SakThai model and open-weight baseline across Tool-Calling Specialization, Edge Efficiency, Thai/Multilingual Context, and Documentation Reproducibility using live Hub metadata.
                </p>
                <button
                  type="button"
                  (click)="handleRunCalibratedSuite()"
                  [disabled]="scoringLoading() || specs().length === 0"
                  class="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {{ scoringLoading() ? 'Running Calibrated Suite...' : 'Run Calibrated Suite Now' }}
                </button>
              </div>
            } @else {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                @for (m of scoredSpecs(); track m.id) {
                  @if (scores()[m.id]; as sc) {
                    <div class="p-5 bg-[#141418] border border-[#26262C] rounded-xl space-y-4">
                      <div class="flex items-baseline justify-between gap-3 border-b border-[#222228] pb-3">
                        <div class="min-w-0">
                          <p class="text-xs text-[#7D808A]">
                            <span
                              [class]="
                                m.group === 'sakthai'
                                  ? 'font-medium text-[var(--accent-bright)]'
                                  : 'font-medium text-[var(--accent-secondary)]'
                              "
                            >
                              {{ m.group === 'sakthai' ? 'SakThai' : 'Open Weight' }}
                            </span>
                            · {{ fmtParams(m.parameterCount) }}
                          </p>
                          <h4 class="text-sm font-semibold text-[#ECECEF] truncate mt-0.5">
                            {{ m.shortName }}
                          </h4>
                        </div>
                        <div class="text-right shrink-0">
                          <span class="font-mono text-xl font-semibold text-[var(--accent-bright)] tabular-nums">
                            {{ sc.compositeScore.toFixed(1) }}
                          </span>
                          <span class="text-xs text-[#7D808A]"> / 100</span>
                        </div>
                      </div>

                      <div class="space-y-3">
                        @for (d of scoreDimensions(sc); track d.label) {
                          <div class="space-y-1">
                            <div class="flex justify-between text-xs">
                              <span class="text-[#B5B7C0]">{{ d.label }}</span>
                              <span class="font-mono font-medium text-[#ECECEF] tabular-nums">
                                {{ d.val.toFixed(1) }}
                              </span>
                            </div>
                            <div class="h-1.5 w-full bg-[#222228] rounded-full overflow-hidden">
                              <div
                                [class]="m.group === 'sakthai' ? 'h-full bg-[var(--accent)]' : 'h-full bg-[var(--accent-secondary-bar)]'"
                                [style.width.%]="clampBar(d.val)"
                              ></div>
                            </div>
                          </div>
                        }
                      </div>

                      <div class="pt-2 border-t border-[#222228] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#7D808A] tabular-nums">
                        <span>P(tool-specialized): {{ sc.isToolSpecializedProb }}%</span>
                        <span>P(edge-ready): {{ sc.isEdgeReadyProb }}%</span>
                      </div>
                    </div>
                  }
                }
              </div>
            }
          </div>
        }

        <!-- Sub-tab 2: Head-to-Head Output Judge -->
        @if (evalSubTab() === 'headtohead') {
          <div class="p-6 space-y-6">
            <form (ngSubmit)="handleRunHeadToHead()" class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7D808A]">
                <span>
                  Paste real inference outputs from a SakThai checkpoint and a standard open-weight baseline on the same prompt.
                </span>
                <div class="flex items-center gap-3">
                  <span>Load sample:</span>
                  @for (s of h2hSamples; track s.label) {
                    <button
                      type="button"
                      (click)="loadH2hSample(s)"
                      class="text-[#B5B7C0] hover:text-[var(--accent-bright)] underline underline-offset-2 decoration-[#3A3A44] cursor-pointer"
                    >
                      {{ s.label }}
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-1.5">
                <label class="text-xs font-medium text-[#B5B7C0]">Shared Benchmark Prompt</label>
                <textarea
                  rows="2"
                  [(ngModel)]="h2hPrompt"
                  name="h2hPrompt"
                  class="w-full px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
                ></textarea>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <label class="text-xs font-semibold text-[var(--accent-bright)]">
                      SakThai Candidate Output
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="h2hSakthaiModel"
                      name="h2hSakthaiModel"
                      placeholder="Nanthasit/sakthai-context-3b-merged-v8.1"
                      class="w-56 px-2.5 py-1 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
                    />
                  </div>
                  <textarea
                    rows="5"
                    [(ngModel)]="h2hSakthaiOutput"
                    name="h2hSakthaiOutput"
                    class="w-full px-3.5 py-2.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
                  ></textarea>
                </div>

                <div class="space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <label class="text-xs font-semibold text-[var(--accent-secondary)]">
                      Open-Weight Baseline Output
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="h2hBaselineModel"
                      name="h2hBaselineModel"
                      placeholder="Qwen/Qwen2.5-3B-Instruct"
                      class="w-56 px-2.5 py-1 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
                    />
                  </div>
                  <textarea
                    rows="5"
                    [(ngModel)]="h2hBaselineOutput"
                    name="h2hBaselineOutput"
                    class="w-full px-3.5 py-2.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary-bar)]"
                  ></textarea>
                </div>
              </div>

              <div class="flex justify-end">
                <button
                  type="submit"
                  [disabled]="h2hRunning()"
                  class="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {{ h2hRunning() ? 'Scoring Both Outputs...' : 'Judge Head-to-Head' }}
                </button>
              </div>
            </form>

            @if (h2hError()) {
              <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
                Notice: {{ h2hError() }}
              </div>
            }

            @if (h2hResult(); as res) {
              <div class="border-t border-[#26262C] pt-6 space-y-5">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p class="text-xs text-[#7D808A]">Head-to-Head Verdict</p>
                    <h4 class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                      {{ h2hVerdict(res) }}
                    </h4>
                  </div>
                  <div class="font-mono text-sm tabular-nums">
                    <span class="font-semibold text-[var(--accent-bright)]">
                      SakThai {{ res.sakthai.composite }}
                    </span>
                    <span class="text-[#7D808A]"> vs </span>
                    <span class="font-semibold text-[var(--accent-secondary)]">
                      Baseline {{ res.baseline.composite }}
                    </span>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  @for (metric of h2hMetrics(res); track metric.label) {
                    <div class="p-4 bg-[#141418] border border-[#26262C] rounded-lg space-y-2.5">
                      <p class="text-xs font-medium text-[#ECECEF]">{{ metric.label }}</p>
                      <div class="space-y-1.5 font-mono text-xs tabular-nums">
                        <div class="flex justify-between">
                          <span class="text-[var(--accent-bright)]">SakThai</span>
                          <span class="font-semibold text-[#ECECEF]">{{ metric.s }}%</span>
                        </div>
                        <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                          <div class="h-full bg-[var(--accent)]" [style.width.%]="clampBar(metric.s)"></div>
                        </div>
                        <div class="flex justify-between pt-1">
                          <span class="text-[var(--accent-secondary)]">Baseline</span>
                          <span class="font-semibold text-[#B5B7C0]">{{ metric.b }}%</span>
                        </div>
                        <div class="h-1.5 bg-[#222228] rounded-full overflow-hidden">
                          <div class="h-full bg-[var(--accent-secondary-bar)]" [style.width.%]="clampBar(metric.b)"></div>
                        </div>
                      </div>
                      <p
                        [class]="
                          metric.diff > 0
                            ? 'font-mono text-[11px] tabular-nums text-[var(--accent-bright)]'
                            : metric.diff < 0
                              ? 'font-mono text-[11px] tabular-nums text-[var(--accent-secondary)]'
                              : 'font-mono text-[11px] tabular-nums text-[#7D808A]'
                        "
                      >
                        Delta: {{ metric.diff > 0 ? '+' + metric.diff : metric.diff }} pts
                      </p>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- Sub-tab 3: Local Eval Log -->
        @if (evalSubTab() === 'local') {
          <div class="p-6 space-y-6">
            <form
              (ngSubmit)="handleAddLocalEval()"
              class="p-5 bg-[#141418] border border-[#26262C] rounded-xl space-y-4"
            >
              <div class="flex items-baseline justify-between">
                <h4 class="text-sm font-semibold text-[#ECECEF]">
                  Record Measured Local Run (BFCL, lm-eval, llama-bench)
                </h4>
                <span class="text-xs text-[#7D808A]">Saved locally in your browser</span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  [(ngModel)]="logModelId"
                  name="logModelId"
                  placeholder="Model ID (e.g. Nanthasit/sakthai-context-3b-merged-v8.1)"
                  class="sm:col-span-2 px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <select
                  [(ngModel)]="logGroup"
                  name="logGroup"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
                >
                  <option value="sakthai">SakThai Model</option>
                  <option value="baseline">Open-Weight Baseline</option>
                </select>
                <input
                  type="text"
                  [(ngModel)]="logQuant"
                  name="logQuant"
                  placeholder="Quant (BF16 / Q4_K_M)"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <input
                  type="text"
                  [(ngModel)]="logSuite"
                  name="logSuite"
                  placeholder="Suite (e.g. BFCL-v3)"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <input
                  type="number"
                  step="0.1"
                  [(ngModel)]="logToolAcc"
                  name="logToolAcc"
                  placeholder="Tool Acc %"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <input
                  type="number"
                  step="0.1"
                  [(ngModel)]="logJsonValid"
                  name="logJsonValid"
                  placeholder="JSON Valid %"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <input
                  type="number"
                  step="0.1"
                  [(ngModel)]="logTokSec"
                  name="logTokSec"
                  placeholder="Tokens / sec"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <input
                  type="number"
                  step="0.1"
                  [(ngModel)]="logVram"
                  name="logVram"
                  placeholder="Peak VRAM (GB)"
                  class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <input
                  type="text"
                  [(ngModel)]="logNotes"
                  name="logNotes"
                  placeholder="Hardware / notes (e.g. M3 Max llama.cpp)"
                  class="sm:col-span-2 px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
                />
                <button
                  type="submit"
                  class="px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer"
                >
                  Save Benchmark Row
                </button>
              </div>
            </form>

            @if (localEvals().length === 0) {
              <p class="text-sm text-[#7D808A] text-center py-6">
                No local benchmark runs logged yet. Add your first BFCL, lm-eval, or llama-bench measurement above.
              </p>
            } @else {
              <div class="overflow-x-auto border border-[#26262C] rounded-lg">
                <table class="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr class="bg-[#141418] border-b border-[#26262C] text-[#8E919B]">
                      <th class="py-2.5 px-4 font-medium">Model</th>
                      <th class="py-2.5 px-3 font-medium">Suite · Quant</th>
                      <th class="py-2.5 px-3 text-right font-medium">Tool Acc</th>
                      <th class="py-2.5 px-3 text-right font-medium">JSON Valid</th>
                      <th class="py-2.5 px-3 text-right font-medium">Tok/s</th>
                      <th class="py-2.5 px-3 text-right font-medium">VRAM</th>
                      <th class="py-2.5 px-3 font-medium">Notes</th>
                      <th class="py-2.5 px-3 text-right font-medium"></th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#1D1D22]">
                    @for (row of localEvals(); track row.id) {
                      <tr>
                        <td class="py-3 px-4">
                          <div class="font-medium text-[#ECECEF]">{{ row.modelId }}</div>
                          <div
                            [class]="
                              row.group === 'sakthai'
                                ? 'text-[var(--accent-bright)]'
                                : 'text-[var(--accent-secondary)]'
                            "
                          >
                            {{ row.group === 'sakthai' ? 'SakThai' : 'Open Weight' }}
                          </div>
                        </td>
                        <td class="py-3 px-3 text-[#B5B7C0]">
                          {{ row.suiteName }} · {{ row.quantization }}
                        </td>
                        <td class="py-3 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                          {{ row.toolAccuracyPct !== null ? row.toolAccuracyPct + '%' : '—' }}
                        </td>
                        <td class="py-3 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                          {{ row.jsonValidPct !== null ? row.jsonValidPct + '%' : '—' }}
                        </td>
                        <td class="py-3 px-3 text-right font-mono tabular-nums text-[#B5B7C0]">
                          {{ row.tokensPerSec !== null ? row.tokensPerSec : '—' }}
                        </td>
                        <td class="py-3 px-3 text-right font-mono tabular-nums text-[#B5B7C0]">
                          {{ row.vramGb !== null ? row.vramGb + ' GB' : '—' }}
                        </td>
                        <td class="py-3 px-3 text-[#7D808A] max-w-[180px] truncate">
                          {{ row.notes || '—' }}
                        </td>
                        <td class="py-3 px-3 text-right">
                          <button
                            type="button"
                            (click)="deleteLocalEval(row.id)"
                            class="px-2 py-1 text-xs text-[#7D808A] hover:text-[#D68E5C] cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class ModelBenchmarkComponent implements OnChanges, OnDestroy {
  private readonly api = inject(StudioApiService);
  private compareController: AbortController | null = null;

  @Input() hubModels: HfRepo[] = [];
  @Input() initialPinnedModelId: string | null = null;
  @Output() clearPinnedModel = new EventEmitter<void>();

  readonly h2hSamples = H2H_SAMPLES;

  readonly selectedSakthaiIds = signal<string[]>([]);
  readonly selectedBaselineIds = signal<string[]>([
    "Qwen/Qwen2.5-3B-Instruct",
    "Qwen/Qwen2.5-1.5B-Instruct",
  ]);
  readonly customBaselines = signal<Array<{ id: string; label: string }>>([]);
  customBaselineInput = "";

  readonly specs = signal<ModelComparisonSpec[]>([]);
  readonly specsLoading = signal(false);
  readonly specsError = signal<string | null>(null);

  readonly scores = signal<Record<string, CalibratedModelScore>>({});
  readonly scoringLoading = signal(false);
  readonly scoringError = signal<string | null>(null);

  readonly evalSubTab = signal<"calibrated" | "headtohead" | "local">("calibrated");

  h2hPrompt = H2H_SAMPLES[0].prompt;
  h2hSakthaiModel = "";
  h2hBaselineModel = "Qwen/Qwen2.5-3B-Instruct";
  h2hSakthaiOutput = H2H_SAMPLES[0].sakthaiOutput;
  h2hBaselineOutput = H2H_SAMPLES[0].baselineOutput;
  readonly h2hRunning = signal(false);
  readonly h2hError = signal<string | null>(null);
  readonly h2hResult = signal<HeadToHeadEvalResult | null>(null);

  readonly localEvals = signal<LocalEvalEntry[]>(this.loadLocalEvals());
  logModelId = "";
  logGroup: "sakthai" | "baseline" = "sakthai";
  logQuant = "Q4_K_M";
  logSuite = "BFCL-v3";
  logToolAcc = "";
  logJsonValid = "";
  logTokSec = "";
  logVram = "";
  logNotes = "";

  readonly allBaselineOptions = computed(() => [
    ...STANDARD_OPEN_WEIGHTS,
    ...this.customBaselines(),
  ]);

  readonly selectedPayload = computed(() => [
    ...this.selectedSakthaiIds().map((id) => ({ id, group: "sakthai" as const })),
    ...this.selectedBaselineIds().map((id) => ({ id, group: "baseline" as const })),
  ]);

  readonly hasAnyScores = computed(() => Object.keys(this.scores()).length > 0);

  readonly scoredSpecs = computed(() => {
    const sc = this.scores();
    return this.specs().filter((m) => Boolean(sc[m.id]));
  });

  readonly cohortSummary = computed(() => {
    const list = this.specs();
    const sc = this.scores();
    const sak = list.filter((s) => s.group === "sakthai" && !s.error);
    const base = list.filter((s) => s.group === "baseline" && !s.error);

    const avg = (nums: number[]) =>
      nums.length > 0 ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) : null;

    const avgSakRam = avg(
      sak.map((m) => m.estimatedQ4Gb).filter((v): v is number => v !== null)
    );
    const avgBaseRam = avg(
      base.map((m) => m.estimatedQ4Gb).filter((v): v is number => v !== null)
    );

    const sakToolReady = sak.filter((m) => m.hasToolCallTemplate).length;
    const baseToolReady = base.filter((m) => m.hasToolCallTemplate).length;

    const sakScores = sak.map((m) => sc[m.id]?.compositeScore).filter((v): v is number => typeof v === "number");
    const baseScores = base.map((m) => sc[m.id]?.compositeScore).filter((v): v is number => typeof v === "number");

    return {
      avgSakRam,
      avgBaseRam,
      sakToolReady,
      sakCount: sak.length,
      baseToolReady,
      baseCount: base.length,
      avgSakComposite: avg(sakScores),
      avgBaseComposite: avg(baseScores),
    };
  });

  fmtParams = formatParams;
  fmtBytes = formatBytes;
  fmtContext = formatContext;
  fmtNum = formatNumber;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["hubModels"] && this.hubModels.length > 0 && this.selectedSakthaiIds().length === 0) {
      const defaults = this.hubModels
        .filter((m) => m.id.toLowerCase().includes("sakthai"))
        .slice(0, 2)
        .map((m) => m.id);
      const next = defaults.length > 0 ? defaults : this.hubModels.slice(0, 2).map((m) => m.id);
      this.selectedSakthaiIds.set(next);
      if (!this.h2hSakthaiModel && next[0]) this.h2hSakthaiModel = next[0];
      if (!this.logModelId && next[0]) this.logModelId = next[0];
      this.fetchLiveComparison();
    }

    if (changes["initialPinnedModelId"] && this.initialPinnedModelId) {
      const pinned = this.initialPinnedModelId;
      this.selectedSakthaiIds.update((prev) =>
        prev.includes(pinned) ? prev : [pinned, ...prev.slice(0, 3)]
      );
      this.h2hSakthaiModel = pinned;
      this.logModelId = pinned;
      this.clearPinnedModel.emit();
      this.fetchLiveComparison();
    }
  }

  ngOnDestroy(): void {
    this.compareController?.abort();
  }

  private loadLocalEvals(): LocalEvalEntry[] {
    try {
      const raw = localStorage.getItem(LOCAL_EVAL_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private persistLocalEvals(list: LocalEvalEntry[]) {
    try {
      localStorage.setItem(LOCAL_EVAL_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
  }

  async fetchLiveComparison() {
    const payload = this.selectedPayload();
    if (payload.length === 0) {
      this.specs.set([]);
      return;
    }

    this.compareController?.abort();
    const controller = new AbortController();
    this.compareController = controller;

    this.specsLoading.set(true);
    this.specsError.set(null);

    try {
      const data = await this.api.compareModels(payload, controller.signal);
      if (!controller.signal.aborted) {
        this.specs.set(data.models ?? []);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      this.specsError.set(
        err instanceof Error ? err.message : "Network error fetching live Hugging Face comparison specs."
      );
    } finally {
      if (!controller.signal.aborted) {
        this.specsLoading.set(false);
      }
    }
  }

  toggleSakthai(id: string) {
    this.selectedSakthaiIds.update((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
    this.fetchLiveComparison();
  }

  toggleBaseline(id: string) {
    this.selectedBaselineIds.update((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
    this.fetchLiveComparison();
  }

  handleAddCustomBaseline() {
    const cleaned = this.customBaselineInput
      .trim()
      .replace(/^https?:\/\/huggingface\.co\//i, "")
      .replace(/\/$/, "");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
      this.specsError.set("Enter a valid Hugging Face model ID like org/model-name.");
      return;
    }
    if (!this.allBaselineOptions().some((b) => b.id === cleaned)) {
      this.customBaselines.update((prev) => [
        ...prev,
        { id: cleaned, label: cleaned.split("/")[1] || cleaned },
      ]);
    }
    if (!this.selectedBaselineIds().includes(cleaned)) {
      this.selectedBaselineIds.update((prev) => [...prev.slice(0, 3), cleaned]);
    }
    this.customBaselineInput = "";
    this.specsError.set(null);
    this.fetchLiveComparison();
  }

  async handleRunCalibratedSuite() {
    const validSpecs = this.specs().filter((s) => !s.error);
    if (validSpecs.length === 0) {
      this.scoringError.set("Load at least one valid model specification before running benchmarks.");
      return;
    }

    this.scoringLoading.set(true);
    this.scoringError.set(null);

    try {
      const data = await this.api.evaluateBenchmarkModels(
        validSpecs.map((s) => ({
          id: s.id,
          architecture: s.architecture,
          artifactType: s.artifactType,
          parameterCount: s.parameterCount,
          contextWindow: s.contextWindow,
          estimatedQ4Gb: s.estimatedQ4Gb,
          hasToolCallTemplate: s.hasToolCallTemplate,
          baseModel: s.baseModel,
          tags: s.tags,
          readmeExcerpt: s.readmeExcerpt,
        }))
      );
      const next: Record<string, CalibratedModelScore> = {};
      for (const row of data.evaluations ?? []) {
        next[row.modelId] = row;
      }
      this.scores.set(next);
    } catch (err) {
      this.scoringError.set(
        err instanceof Error ? err.message : "Network error calling calibrated benchmark endpoint."
      );
    } finally {
      this.scoringLoading.set(false);
    }
  }

  loadH2hSample(sample: (typeof H2H_SAMPLES)[number]) {
    this.h2hPrompt = sample.prompt;
    this.h2hSakthaiOutput = sample.sakthaiOutput;
    this.h2hBaselineOutput = sample.baselineOutput;
    this.h2hResult.set(null);
  }

  async handleRunHeadToHead() {
    if (!this.h2hPrompt.trim() || !this.h2hSakthaiOutput.trim() || !this.h2hBaselineOutput.trim()) {
      return;
    }
    this.h2hRunning.set(true);
    this.h2hError.set(null);
    try {
      const data = await this.api.evaluateHeadToHead({
        prompt: this.h2hPrompt.trim(),
        sakthaiModel: this.h2hSakthaiModel || "SakThai Model",
        sakthaiOutput: this.h2hSakthaiOutput.trim(),
        baselineModel: this.h2hBaselineModel || "Standard Open Weight",
        baselineOutput: this.h2hBaselineOutput.trim(),
      });
      this.h2hResult.set(data);
    } catch (err) {
      this.h2hError.set(err instanceof Error ? err.message : "Network error while evaluating outputs.");
    } finally {
      this.h2hRunning.set(false);
    }
  }

  handleAddLocalEval() {
    if (!this.logModelId.trim()) return;
    const parseOpt = (val: string) => {
      const n = Number(val);
      return String(val).trim() !== "" && Number.isFinite(n) ? n : null;
    };
    const entry: LocalEvalEntry = {
      id: `eval-${Date.now()}`,
      modelId: this.logModelId.trim(),
      group: this.logGroup,
      quantization: this.logQuant.trim() || "BF16",
      suiteName: this.logSuite.trim() || "Custom Eval",
      toolAccuracyPct: parseOpt(this.logToolAcc),
      jsonValidPct: parseOpt(this.logJsonValid),
      tokensPerSec: parseOpt(this.logTokSec),
      vramGb: parseOpt(this.logVram),
      notes: this.logNotes.trim(),
      recordedAt: new Date().toISOString(),
    };
    const updated = [entry, ...this.localEvals()];
    this.localEvals.set(updated);
    this.persistLocalEvals(updated);
    this.logToolAcc = "";
    this.logJsonValid = "";
    this.logTokSec = "";
    this.logVram = "";
    this.logNotes = "";
  }

  deleteLocalEval(id: string) {
    const updated = this.localEvals().filter((x) => x.id !== id);
    this.localEvals.set(updated);
    this.persistLocalEvals(updated);
  }

  handleExportCsv() {
    const sc = this.scores();
    const headers = [
      "Model ID",
      "Cohort",
      "Architecture",
      "Artifact",
      "Parameters",
      "Est Q4 RAM (GB)",
      "Context Window",
      "Tool Template",
      "Downloads",
      "Composite Score",
    ];
    const rows = this.specs().map((m) => [
      m.id,
      m.group,
      m.architecture,
      m.artifactType,
      formatParams(m.parameterCount),
      m.estimatedQ4Gb ?? "",
      m.contextWindow ?? "",
      m.hasToolCallTemplate ? "Yes" : "No",
      m.downloads,
      sc[m.id]?.compositeScore ?? "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sakthai-model-benchmarks.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  ramBarPct(gb: number): number {
    return Math.min(100, Math.round((gb / 6) * 100));
  }

  clampBar(v: number): number {
    return Math.max(2, Math.round(v));
  }

  scoreDimensions(sc: CalibratedModelScore) {
    return [
      { label: "Tool-Calling Readiness", val: sc.toolCallingScore },
      { label: "Edge Deployment Efficiency", val: sc.edgeEfficiencyScore },
      { label: "Thai & Multilingual Context", val: sc.multilingualScore },
      { label: "Reproducibility & Docs", val: sc.reproducibilityScore },
    ];
  }

  h2hVerdict(res: HeadToHeadEvalResult): string {
    if (res.sakthai.composite > res.baseline.composite) {
      return `${res.sakthaiModel} leads by +${(res.sakthai.composite - res.baseline.composite).toFixed(1)} pts`;
    }
    if (res.baseline.composite > res.sakthai.composite) {
      return `${res.baselineModel} leads by +${(res.baseline.composite - res.sakthai.composite).toFixed(1)} pts`;
    }
    return "Tie between SakThai and Open-Weight baseline";
  }

  h2hMetrics(res: HeadToHeadEvalResult) {
    return [
      { label: "Valid JSON Tool Call", s: res.sakthai.validJsonProb, b: res.baseline.validJsonProb },
      { label: "Argument Precision", s: res.sakthai.argumentPrecision, b: res.baseline.argumentPrecision },
      { label: "Bilingual Fidelity", s: res.sakthai.bilingualFidelity, b: res.baseline.bilingualFidelity },
      { label: "Output Conciseness", s: res.sakthai.conciseness, b: res.baseline.conciseness },
    ].map((m) => ({ ...m, diff: Number((m.s - m.b).toFixed(1)) }));
  }
}
