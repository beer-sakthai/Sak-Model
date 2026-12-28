import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MarkdownPipe } from "../utils/markdown.pipe";

const DEEP_PRESETS = [
  {
    label: "LoRA & GGUF Quantization",
    prompt:
      "Design an end-to-end QLoRA fine-tuning and post-training GGUF quantization strategy for Qwen2.5-3B (SakThai Context) so JSON tool-calling accuracy degrades by less than 1.5% when moving from BF16 merged weights to Q4_K_M on edge devices. Include LoRA rank/alpha, target modules, imatrix calibration corpus design, and evaluation checks.",
  },
  {
    label: "House of Sak Router Design",
    prompt:
      "Architect a low-latency multi-agent routing and memory handoff system for the six House of Sak healing agents (Dream, Hope, Care, Joy, Trust, Growth). Address intent drift across multi-turn conversations, adapter hot-swapping vs unified LoRA merging, and safety boundary guardrails.",
  },
  {
    label: "Dataset Balancing (sakthai-combined)",
    prompt:
      "Analyze common failure modes when mixing Thai/English conversational data with strict JSON tool-calling schemas in a combined fine-tuning corpus (like sakthai-combined-v13). Propose exact curriculum scheduling, negative sampling ratios for no-tool turns, and token-loss masking rules.",
  },
];

@Component({
  selector: "app-deep-reasoner",
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
  template: `
    <div class="space-y-8">
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
        <div>
          <p class="text-xs text-[#C87D4B]">
            SakThai Local GGUF · Structured Reasoning · Fine-Tuning &amp; Systems Architecture
          </p>
          <h1 class="text-2xl font-semibold text-[var(--accent-bright)] mt-1">Deep Reasoning Lab</h1>
          <p class="text-sm text-[#B5B7C0] mt-1 max-w-3xl">
            Tackle complex fine-tuning math, LoRA adapter composition, GGUF quantization trade-offs, and House of Sak multi-agent orchestration with high thinking depth enabled.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-xs text-[#7D808A]">
          <span>Presets:</span>
          @for (p of presets; track p.label) {
            <button
              type="button"
              (click)="prompt = p.prompt"
              class="text-[#B5B7C0] hover:text-[var(--accent-bright)] underline underline-offset-2 decoration-[#3A3A44] cursor-pointer"
            >
              {{ p.label }}
            </button>
          }
        </div>

        <form (ngSubmit)="handleRun()" class="space-y-4">
          @if (contextText) {
            <div class="p-4 bg-[#141418] border border-[#2C2C33] rounded-lg space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[var(--accent-bright)]">
                  Attached Hub Context: {{ contextTitle || 'Repository Card' }}
                </span>
                <button
                  type="button"
                  (click)="contextText = ''; contextTitle = ''"
                  class="text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer"
                >
                  Clear context
                </button>
              </div>
              <p class="text-xs text-[#7D808A] font-mono line-clamp-2">{{ contextText }}</p>
            </div>
          }

          <textarea
            rows="5"
            [(ngModel)]="prompt"
            name="reasonPrompt"
            placeholder="Ask a deep architectural, quantization, or fine-tuning question..."
            class="w-full px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
          ></textarea>

          <div class="flex justify-end">
            <button
              type="submit"
              [disabled]="running() || !prompt.trim()"
              class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {{ running() ? 'Reasoning locally with SakThai...' : 'Run Deep Reasoner' }}
            </button>
          </div>
        </form>

        @if (error()) {
          <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
            Notice: {{ error() }}
          </div>
        }
      </section>

      @if (thoughtSummaries().length > 0) {
        <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
          <button
            type="button"
            (click)="showThoughts.set(!showThoughts())"
            class="w-full px-6 py-4 flex items-center justify-between text-xs font-medium text-[var(--accent-secondary)] hover:bg-[#141418] cursor-pointer"
          >
            <span>Reasoning Trace Summary ({{ thoughtSummaries().length }} steps)</span>
            <span>{{ showThoughts() ? 'Hide ▴' : 'Show ▾' }}</span>
          </button>
          @if (showThoughts()) {
            <div class="px-6 pb-5 space-y-3 border-t border-[#222228] pt-4">
              @for (thought of thoughtSummaries(); track $index) {
                <div class="p-3.5 bg-[#141418] border border-[#26262C] rounded-lg text-xs text-[#B5B7C0] whitespace-pre-wrap leading-relaxed">
                  {{ thought }}
                </div>
              }
            </div>
          }
        </section>
      }

      @if (answer()) {
        <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6">
          <div class="prose-atelier" [innerHTML]="answer() | markdown"></div>
        </section>
      }
    </div>
  `,
})
export class DeepReasonerComponent implements OnChanges {
  private readonly api = inject(StudioApiService);

  @Input() incomingContext: { title: string; content: string } | null = null;
  @Output() clearIncoming = new EventEmitter<void>();

  readonly presets = DEEP_PRESETS;

  prompt = DEEP_PRESETS[0].prompt;
  contextTitle = "";
  contextText = "";

  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly answer = signal("");
  readonly thoughtSummaries = signal<string[]>([]);
  readonly showThoughts = signal(false);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["incomingContext"] && this.incomingContext) {
      this.contextTitle = this.incomingContext.title;
      this.contextText = this.incomingContext.content;
      this.prompt = `Audit the architecture, fine-tuning trade-offs, and deployment optimization opportunities for ${this.incomingContext.title}. Identify edge cases and concrete next experiments.`;
      this.clearIncoming.emit();
    }
  }

  async handleRun() {
    if (!this.prompt.trim()) return;
    this.running.set(true);
    this.error.set(null);

    try {
      const data = await this.api.runDeepReasoning({
        prompt: this.prompt.trim(),
        context: this.contextText.trim() || undefined,
      });
      this.answer.set(data.answer || "");
      this.thoughtSummaries.set(Array.isArray(data.thoughtSummaries) ? data.thoughtSummaries : []);
    } catch (err) {
      this.error.set(
        err instanceof Error ? err.message : "Network error contacting deep reasoning service."
      );
    } finally {
      this.running.set(false);
    }
  }
}
