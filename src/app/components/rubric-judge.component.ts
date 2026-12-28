import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import type { DecisionAnswer } from "../../types/studio";

type SuiteId = "house_of_sak" | "model_readiness" | "custom";

interface CustomRule {
  id: string;
  key: string;
  type: "noul" | "choice" | "score";
  instructions: string;
  optionsText: string;
}

const SUITE_QUESTIONS = {
  house_of_sak: {
    has_tool_intent: {
      type: "noul" as const,
      instructions:
        "Does this input require structured external tool-calling or API execution rather than pure conversational support?",
      criteria: {
        true_description: "Actionable request needing function call, scheduling, lookup, or tool execution.",
        false_description: "Purely conversational, reflective, or emotional support turn.",
      },
    },
    house_of_sak_agent: {
      type: "choice" as const,
      instructions: "Route this message to the best-fitting House of Sak healing or orchestration agent.",
      criteria: {
        dream: "Long-term aspirations, creative vision, future planning",
        hope: "Resilience, encouragement during setbacks, reframing difficulty",
        care: "Burnout recovery, gentle check-ins, emotional grounding",
        joy: "Celebration, gratitude, creative play, positive momentum",
        trust: "Boundaries, communication clarity, relationship reliability",
        growth: "Skill acquisition, technical study, habit building, execution",
      },
    },
    response_clarity: {
      type: "score" as const,
      instructions: "Score how clearly and unambiguously the user's intent and constraints are specified.",
      criteria: [
        "Completely ambiguous or missing context",
        "Vague request needing major clarification",
        "Partially specified with minor open details",
        "Clear request with concrete goal",
        "Crystal-clear, unambiguous request ready for immediate execution",
      ],
    },
  },
  model_readiness: {
    edge_deployable: {
      type: "noul" as const,
      instructions: "Is this release practical to quantize and run locally on consumer laptop or edge hardware?",
      criteria: {
        true_description: "Compact parameter count (<=4B), PEFT adapter, or GGUF edge artifacts available.",
        false_description: "Large server-class model without compact deployment path.",
      },
    },
    release_tier: {
      type: "choice" as const,
      instructions: "Classify the production maturity tier of this model or repository card.",
      criteria: {
        production_ready: "Complete card, reproducible usage, clear lineage and benchmarks",
        beta_candidate: "Solid weights and base lineage, minor documentation gaps",
        experimental: "Early checkpoint, sparse README, or research prototype",
      },
    },
    documentation_quality: {
      type: "score" as const,
      instructions: "Score the technical documentation completeness and reproducibility of this artifact.",
      criteria: [
        "Stub or missing metadata",
        "Minimal tags without usage guidance",
        "Basic model description and base model reference",
        "Well-documented config, templates, and inference example",
        "Exemplary model card with training details, evaluations, and edge deployment recipe",
      ],
    },
  },
};

@Component({
  selector: "app-rubric-judge",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-8">
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-6">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p class="text-xs text-[#C87D4B]">
              SakThai Local Rubric Judge · Calibrated Probabilities &amp; Structured Scoring
            </p>
            <h1 class="text-2xl font-semibold text-[var(--accent-bright)] mt-1">
              Sort, Score &amp; Decide Workbench
            </h1>
            <p class="text-sm text-[#B5B7C0] mt-1 max-w-3xl">
              Evaluate prompts, agent turns, or model cards with calibrated Yes/No probabilities, multi-class routing, and rubric scores.
            </p>
          </div>
          <label class="inline-flex items-center justify-center px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer shrink-0">
            <input type="file" accept=".md,.txt,.json,.csv" (change)="handleTextFileLoad($event)" class="hidden" />
            <span>Load Text / Card (.md, .txt)</span>
          </label>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            @for (s of suites; track s.id) {
              <button
                type="button"
                (click)="suite = s.id"
                [class]="
                  suite === s.id
                    ? 'px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer bg-[#232329] text-[var(--accent-bright)]'
                    : 'px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
                "
              >
                {{ s.label }}
              </button>
            }
          </div>
          <div class="flex flex-wrap items-center gap-2.5 text-xs text-[#7D808A]">
            <span>Samples:</span>
            @for (sample of sakCycleSamples; track sample.label) {
              <button
                type="button"
                (click)="loadSample(sample)"
                class="text-[#B5B7C0] hover:text-[var(--accent-bright)] underline underline-offset-2 decoration-[#3A3A44] cursor-pointer"
              >
                {{ sample.label }}
              </button>
            }
          </div>
        </div>

        <form (ngSubmit)="handleEvaluate()" class="space-y-4">
          <textarea
            rows="5"
            [(ngModel)]="inputText"
            name="rubricInput"
            placeholder="Paste a user prompt, tool-call trace, or Hugging Face model card to evaluate..."
            class="w-full px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
          ></textarea>

          @if (loadedFileName()) {
            <div class="flex items-center justify-between px-3.5 py-2 bg-[#141418] border border-[#26262C] rounded-lg text-xs">
              <span class="text-[var(--accent-secondary)]">Loaded into editor: {{ loadedFileName() }}</span>
              <button type="button" (click)="loadedFileName.set(null)" class="text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer">
                Dismiss
              </button>
            </div>
          }

          @if (suite === 'custom') {
            <div class="space-y-3 p-4 bg-[#141418] border border-[#26262C] rounded-xl">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-semibold text-[#ECECEF]">Custom Decision Rules</h3>
                <button
                  type="button"
                  (click)="addCustomRule()"
                  class="px-3 py-1 text-xs font-medium text-[var(--accent-bright)] bg-[#1D1D22] rounded-md cursor-pointer"
                >
                  + Add Rule
                </button>
              </div>
              @for (rule of customRules; track rule.id) {
                <div class="p-3.5 bg-[#0F0F12] border border-[#26262C] rounded-lg space-y-2">
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      [(ngModel)]="rule.key"
                      [name]="'key_' + rule.id"
                      placeholder="rule_key"
                      class="px-2.5 py-1.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
                    />
                    <select
                      [(ngModel)]="rule.type"
                      [name]="'type_' + rule.id"
                      class="px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
                    >
                      <option value="noul">Yes / No (noul)</option>
                      <option value="choice">Multi-class Choice</option>
                      <option value="score">Rubric Score</option>
                    </select>
                    <button
                      type="button"
                      (click)="removeCustomRule(rule.id)"
                      class="text-xs text-[#9EA0AA] hover:text-[#D68E5C] text-right cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    type="text"
                    [(ngModel)]="rule.instructions"
                    [name]="'inst_' + rule.id"
                    placeholder="Evaluation instruction..."
                    class="w-full px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
                  />
                  @if (rule.type !== 'noul') {
                    <textarea
                      rows="3"
                      [(ngModel)]="rule.optionsText"
                      [name]="'opts_' + rule.id"
                      placeholder="One option per line (choice: key: description; score: level description)"
                      class="w-full px-2.5 py-1.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF]"
                    ></textarea>
                  }
                </div>
              }
            </div>
          }

          <div class="flex justify-end">
            <button
              type="submit"
              [disabled]="evaluating() || !inputText.trim()"
              class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {{ evaluating() ? 'Evaluating locally with SakThai...' : 'Compute Calibrated Probabilities' }}
            </button>
          </div>
        </form>

        @if (error()) {
          <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
            Notice: {{ error() }}
          </div>
        }
      </section>

      @if (answerEntries().length > 0) {
        <section class="space-y-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-lg font-semibold text-[var(--accent-bright)]">
              Calibrated Decision Probabilities
            </h2>
            @if (localTelemetrySummary(); as telemetry) {
              <p class="text-xs font-mono text-[#7D808A] tabular-nums">
                {{ telemetry }}
              </p>
            }
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            @for (item of answerEntries(); track item.key) {
              <div class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-4">
                <div class="flex items-baseline justify-between gap-2 border-b border-[#222228] pb-3">
                  <h3 class="text-base font-semibold text-[#ECECEF]">{{ item.label }}</h3>
                  <span class="text-xs font-mono text-[#C87D4B] tabular-nums">
                    {{ item.ans.type }} · conf {{ (item.ans.confidence * 100).toFixed(1) }}%
                  </span>
                </div>

                @if (item.ans.type === 'noul') {
                  <div class="space-y-3">
                    <div class="flex items-baseline justify-between">
                      <span
                        [class]="
                          item.ans.noul >= 0.5
                            ? 'text-lg font-semibold text-[var(--accent-bright)]'
                            : 'text-lg font-semibold text-[#B5B7C0]'
                        "
                      >
                        {{ item.ans.noul >= 0.5 ? 'Yes' : 'No' }}
                      </span>
                      <span class="font-mono text-sm font-semibold text-[#ECECEF] tabular-nums">
                        P(yes) = {{ (item.ans.noul * 100).toFixed(1) }}%
                      </span>
                    </div>
                    <div class="h-2 w-full bg-[#222228] rounded-full overflow-hidden">
                      <div
                        class="h-full bg-[var(--accent)] transition-all duration-300"
                        [style.width.%]="roundPct(item.ans.noul)"
                      ></div>
                    </div>
                  </div>
                }

                @if (item.ans.type === 'choice') {
                  <div class="space-y-3">
                    <div class="flex items-baseline justify-between">
                      <span class="text-sm text-[#7D808A]">Top route</span>
                      <span class="font-mono text-sm font-semibold text-[var(--accent-bright)]">
                        {{ item.ans.choice }}
                      </span>
                    </div>
                    <div class="space-y-2">
                      @for (opt of sortedChoiceProbs(item.ans.probabilities); track opt.name) {
                        <div class="space-y-1">
                          <div class="flex justify-between text-xs">
                            <span
                              [class]="
                                opt.name === item.ans.choice
                                  ? 'font-semibold text-[#ECECEF]'
                                  : 'text-[#9EA0AA]'
                              "
                            >
                              {{ opt.name }}
                            </span>
                            <span class="font-mono text-[#B5B7C0] tabular-nums">
                              {{ (opt.prob * 100).toFixed(1) }}%
                            </span>
                          </div>
                          <div class="h-1.5 w-full bg-[#222228] rounded-full overflow-hidden">
                            <div
                              [class]="
                                opt.name === item.ans.choice
                                  ? 'h-full bg-[var(--accent)]'
                                  : 'h-full bg-[var(--accent-secondary-bar)]/75'
                              "
                              [style.width.%]="clampPct(opt.prob)"
                            ></div>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }

                @if (item.ans.type === 'score') {
                  <div class="space-y-3">
                    <div class="flex items-baseline justify-between">
                      <span class="text-sm text-[#7D808A]">Expected rubric score</span>
                      <span class="font-mono text-lg font-semibold text-[var(--accent-bright)] tabular-nums">
                        {{ item.ans.score.toFixed(2) }} / {{ scoreMax(item.ans.legend) }}
                      </span>
                    </div>
                    <div class="space-y-2">
                      @for (lvl of scoreLegendEntries(item.ans.legend, item.ans.probabilities); track lvl.idx) {
                        <div class="space-y-1">
                          <div class="flex justify-between gap-2 text-xs">
                            <span class="text-[#B5B7C0] truncate">{{ lvl.idx }}. {{ lvl.label }}</span>
                            <span class="font-mono text-[#9EA0AA] tabular-nums shrink-0">
                              {{ (lvl.prob * 100).toFixed(1) }}%
                            </span>
                          </div>
                          <div class="h-1.5 w-full bg-[#222228] rounded-full overflow-hidden">
                            <div class="h-full bg-[#C0C2C9]" [style.width.%]="clampPct(lvl.prob)"></div>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class RubricJudgeComponent implements OnChanges {
  private readonly api = inject(StudioApiService);

  @Input() incomingSample: { title: string; content: string } | null = null;
  @Output() clearIncoming = new EventEmitter<void>();

  readonly suites = [
    { id: "house_of_sak" as const, label: "House of Sak Router" },
    { id: "model_readiness" as const, label: "Model Release Readiness" },
    { id: "custom" as const, label: "Custom Rubric" },
  ];

  suite: SuiteId = "house_of_sak";
  inputText =
    "I feel overwhelmed preparing our Qwen2.5-3B SakThai Context release tonight — can you schedule a gentle 20-minute decompression reminder at 21:00 ICT and summarize what we accomplished?";

  customRules: CustomRule[] = [
    {
      id: "r-1",
      key: "needs_followup",
      type: "noul",
      instructions: "Does this submission require engineering follow-up before release?",
      optionsText: "",
    },
  ];

  readonly sakCycleSamples = [
    {
      label: "Care · Burnout",
      suite: "house_of_sak" as SuiteId,
      text: "I feel overwhelmed preparing our Qwen2.5-3B SakThai Context release tonight — can you schedule a gentle 20-minute decompression reminder at 21:00 ICT and summarize what we accomplished?",
    },
    {
      label: "Dream · Roadmap",
      suite: "house_of_sak" as SuiteId,
      text: "Help me define a 2-year offline Thai/English edge AI milestone plan for SakThai Context running on consumer laptops with zero cloud API keys.",
    },
    {
      label: "Trust · Boundary",
      suite: "house_of_sak" as SuiteId,
      text: "Our partner asked for an unverified cloud shortcut before release. Draft a clear boundary agreement that protects user privacy and zero-key trust.",
    },
    {
      label: "Model Readiness",
      suite: "model_readiness" as SuiteId,
      text: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF\nBase: Qwen2.5-0.5B-Instruct | Quantization: Q4_K_M (379 MB) | Native <tool_call> template | Bilingual Thai/English | Tested locally with node-llama-cpp and BFCL-style JSON schemas.",
    },
  ];

  readonly loadedFileName = signal<string | null>(null);
  readonly evaluating = signal(false);
  readonly error = signal<string | null>(null);
  readonly answers = signal<Record<string, DecisionAnswer> | null>(null);
  readonly usageMeta = signal<Record<string, unknown> | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["incomingSample"] && this.incomingSample) {
      this.suite = "model_readiness";
      this.inputText = `${this.incomingSample.title}\n\n${this.incomingSample.content.slice(0, 6000)}`;
      this.answers.set(null);
      this.error.set(null);
      this.clearIncoming.emit();
    }
  }

  loadSample(sample: { suite: SuiteId; text: string }) {
    this.suite = sample.suite;
    this.inputText = sample.text;
    this.loadedFileName.set(null);
    this.error.set(null);
  }

  handleTextFileLoad(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      this.error.set("Text file is too large (max 1 MB).");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "").trim();
      if (!content) {
        this.error.set("Selected file is empty.");
        return;
      }
      this.inputText = content.slice(0, 6000);
      this.loadedFileName.set(file.name);
      this.error.set(null);
    };
    reader.readAsText(file);
    input.value = "";
  }

  addCustomRule() {
    this.customRules.push({
      id: `r-${Date.now()}`,
      key: `rule_${this.customRules.length + 1}`,
      type: "choice",
      instructions: "Classify this input into the best matching category.",
      optionsText: "technical: Code, weights, or benchmarks\nresearch: Papers or theory\nother: General discussion",
    });
  }

  removeCustomRule(id: string) {
    this.customRules = this.customRules.filter((r) => r.id !== id);
  }

  private buildQuestionsPayload(): Record<string, unknown> {
    if (this.suite === "house_of_sak") return SUITE_QUESTIONS.house_of_sak;
    if (this.suite === "model_readiness") return SUITE_QUESTIONS.model_readiness;

    const built: Record<string, unknown> = {};
    for (const r of this.customRules) {
      const key = r.key.trim().replace(/[^A-Za-z0-9_-]/g, "_");
      if (!key || !r.instructions.trim()) continue;
      if (r.type === "noul") {
        built[key] = { type: "noul", instructions: r.instructions.trim() };
      } else if (r.type === "choice") {
        const lines = r.optionsText.split("\n").map((l) => l.trim()).filter(Boolean);
        const criteria: Record<string, string> = {};
        for (const line of lines) {
          const [k, ...rest] = line.split(":");
          const ck = k.trim().replace(/[^A-Za-z0-9_-]/g, "_");
          if (ck) criteria[ck] = rest.join(":").trim() || ck;
        }
        if (Object.keys(criteria).length >= 2) {
          built[key] = { type: "choice", instructions: r.instructions.trim(), criteria };
        }
      } else {
        const criteria = r.optionsText.split("\n").map((l) => l.trim()).filter(Boolean);
        if (criteria.length >= 2) {
          built[key] = { type: "score", instructions: r.instructions.trim(), criteria };
        }
      }
    }
    return built;
  }

  async handleEvaluate() {
    if (!this.inputText.trim()) return;
    const questions = this.buildQuestionsPayload();
    if (Object.keys(questions).length === 0) {
      this.error.set("Define at least one valid decision rule (choice/score rules need 2+ lines).");
      return;
    }

    this.evaluating.set(true);
    this.error.set(null);

    try {
      const data = await this.api.evaluateDecisions({
        inputText: this.inputText.trim(),
        questions,
      });
      this.answers.set(data.answers || null);
      this.usageMeta.set(data.usage || null);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : "Network error while calling SakThai Rubric Judge.");
    } finally {
      this.evaluating.set(false);
    }
  }

  answerEntries() {
    const map = this.answers();
    if (!map) return [];
    return Object.entries(map).map(([key, ans]) => ({
      key,
      label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      ans,
    }));
  }

  localTelemetrySummary(): string | null {
    const meta = this.usageMeta();
    if (!meta || typeof meta !== "object") return null;
    const m = meta as { latencyMs?: number; tokensGenerated?: number; tokensPerSec?: number };
    if (typeof m.latencyMs === "number") {
      const tokPart = typeof m.tokensGenerated === "number" ? ` · ${m.tokensGenerated} tok` : "";
      const tpsPart = typeof m.tokensPerSec === "number" ? ` (${m.tokensPerSec} tok/s)` : "";
      return `Local SakThai · ${m.latencyMs} ms${tokPart}${tpsPart}`;
    }
    return null;
  }

  sortedChoiceProbs(probs: Record<string, number>) {
    return Object.entries(probs)
      .sort(([, a], [, b]) => b - a)
      .map(([name, prob]) => ({ name, prob }));
  }

  scoreMax(legend: Record<string, string>): number {
    return Math.max(1, Object.keys(legend).length - 1);
  }

  scoreLegendEntries(legend: Record<string, string>, probs: Record<string, number>) {
    return Object.entries(legend).map(([idx, label]) => ({
      idx,
      label,
      prob: probs[idx] ?? 0,
    }));
  }

  roundPct(v: number): number {
    return Math.round(v * 100);
  }

  clampPct(v: number): number {
    return Math.max(1, Math.round(v * 100));
  }
}
