import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MarkdownPipe } from "../utils/markdown.pipe";
import type { StructuredDocExtraction } from "../../types/studio";

@Component({
  selector: "app-doc-analyzer",
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
  template: `
    <div class="space-y-8">
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-6">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p class="text-xs text-[#C87D4B]">
              SakThai Local Document Engine · Markdown, JSON, CSV, Code &amp; Text Extraction
            </p>
            <h1 class="text-2xl font-semibold text-[var(--accent-bright)] mt-1">
              Document &amp; Model Card Analyzer
            </h1>
            <p class="text-sm text-[#B5B7C0] mt-1 max-w-3xl">
              Upload Markdown model cards, CSV benchmark logs, JSON configs, YAML specs, or source files for local SakThai summaries, structured JSON extraction, or grounded Q&amp;A.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="loadSampleCard()"
              class="px-3.5 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
            >
              Load Sample Card
            </button>
            <label class="inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer">
              <input
                type="file"
                accept=".md,.txt,.csv,.json,.yaml,.yml,.ts,.js,.py"
                (change)="handleFileChange($event)"
                class="hidden"
              />
              <span>Upload File</span>
            </label>
          </div>
        </div>

        <form (ngSubmit)="handleAnalyze()" class="space-y-4">
          @if (file(); as f) {
            <div class="p-4 bg-[#141418] border border-[var(--accent)]/60 rounded-lg flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-medium text-[#ECECEF]">{{ f.name }}</p>
                <p class="text-xs text-[#7D808A] font-mono">{{ (f.size / 1024).toFixed(1) }} KB</p>
              </div>
              <button
                type="button"
                (click)="clearFile()"
                class="text-xs text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer"
              >
                Remove
              </button>
            </div>
          } @else {
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <label class="text-xs font-medium text-[#B5B7C0]">
                  Source Text / Model Card ({{ sourceLabel || 'Paste or hand off from Repositories' }})
                </label>
                @if (rawText) {
                  <button
                    type="button"
                    (click)="rawText = ''; sourceLabel = ''"
                    class="text-xs text-[#7D808A] hover:text-[#ECECEF] cursor-pointer"
                  >
                    Clear
                  </button>
                }
              </div>
              <textarea
                rows="6"
                [(ngModel)]="rawText"
                name="docRawText"
                placeholder="Upload a .md, .txt, .csv, .json, .yaml, or code file above, or paste a Hugging Face model card here..."
                class="w-full px-3.5 py-2.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
              ></textarea>
            </div>
          }

          <div class="flex flex-wrap items-center gap-2">
            @for (m of modes; track m.id) {
              <button
                type="button"
                (click)="mode = m.id"
                [class]="
                  mode === m.id
                    ? 'px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer bg-[#232329] text-[var(--accent-bright)]'
                    : 'px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
                "
              >
                {{ m.label }}
              </button>
            }
          </div>

          @if (mode === 'qa' || mode === 'structured') {
            <input
              type="text"
              [(ngModel)]="question"
              name="docQuestion"
              [placeholder]="
                mode === 'qa'
                  ? 'Ask a grounded question about this file...'
                  : 'Optional extraction focus (e.g. LoRA hyperparameters, dataset counts, VRAM specs)'
              "
              class="w-full px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
            />
          }

          <div class="flex justify-end">
            <button
              type="submit"
              [disabled]="analyzing() || (!file() && !rawText.trim())"
              class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {{ analyzing() ? 'Analyzing locally with SakThai...' : 'Run Document Analysis' }}
            </button>
          </div>
        </form>

        @if (error()) {
          <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
            Notice: {{ error() }}
          </div>
        }
      </section>

      @if (resultStructured(); as s) {
        <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-6">
          <div class="border-b border-[#222228] pb-4">
            <p class="text-xs text-[#C87D4B]">{{ s.documentType }}</p>
            <h2 class="text-xl font-semibold text-[var(--accent-bright)] mt-1">{{ s.title }}</h2>
            <p class="text-sm text-[#B5B7C0] mt-2 leading-relaxed">{{ s.executiveSummary }}</p>
          </div>

          @if (s.extractedMetrics.length > 0) {
            <div class="space-y-2">
              <h3 class="text-sm font-semibold text-[#ECECEF]">Extracted Quantitative Metrics</h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                @for (m of s.extractedMetrics; track m.label) {
                  <div class="p-3.5 bg-[#141418] border border-[#26262C] rounded-lg">
                    <p class="text-xs text-[#8E919B]">{{ m.label }}</p>
                    <p class="font-mono text-base font-semibold text-[var(--accent-bright)] mt-0.5">
                      {{ m.value }}
                    </p>
                    @if (m.context) {
                      <p class="text-xs text-[#7D808A] mt-1">{{ m.context }}</p>
                    }
                  </div>
                }
              </div>
            </div>
          }

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="space-y-2">
              <h3 class="text-sm font-semibold text-[#ECECEF]">Key Findings</h3>
              <ul class="list-disc pl-5 space-y-1.5 text-sm text-[#B5B7C0]">
                @for (pt of s.keyPoints; track pt) {
                  <li>{{ pt }}</li>
                }
              </ul>
            </div>

            <div class="space-y-4">
              @if (s.entities.length > 0) {
                <div class="space-y-2">
                  <h3 class="text-sm font-semibold text-[#ECECEF]">Technical Entities</h3>
                  <p class="text-xs text-[#B5B7C0] leading-relaxed">{{ s.entities.join(' · ') }}</p>
                </div>
              }
              @if (s.openQuestions && s.openQuestions.length > 0) {
                <div class="space-y-2">
                  <h3 class="text-sm font-semibold text-[var(--accent-secondary)]">Open Questions &amp; Gaps</h3>
                  <ul class="list-disc pl-5 space-y-1 text-xs text-[#B5B7C0]">
                    @for (q of s.openQuestions; track q) {
                      <li>{{ q }}</li>
                    }
                  </ul>
                </div>
              }
            </div>
          </div>
        </section>
      }

      @if (resultMarkdown(); as md) {
        <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-3">
          @if (analyzedMeta(); as meta) {
            <p class="text-xs font-mono text-[#7D808A]">
              {{ meta.fileName }} · {{ meta.mimeType }}
            </p>
          }
          <div class="prose-atelier" [innerHTML]="md | markdown"></div>
        </section>
      }
    </div>
  `,
})
export class DocAnalyzerComponent implements OnChanges {
  private readonly api = inject(StudioApiService);

  @Input() incomingDoc: { title: string; content: string } | null = null;
  @Output() clearIncoming = new EventEmitter<void>();

  readonly modes = [
    { id: "summary" as const, label: "Executive Summary" },
    { id: "structured" as const, label: "Structured JSON Extraction" },
    { id: "qa" as const, label: "Grounded Q&A" },
  ];

  readonly file = signal<File | null>(null);
  rawText = "";
  sourceLabel = "";
  mode: "summary" | "structured" | "qa" = "summary";
  question = "";

  readonly analyzing = signal(false);
  readonly error = signal<string | null>(null);
  readonly resultMarkdown = signal<string | null>(null);
  readonly resultStructured = signal<StructuredDocExtraction | null>(null);
  readonly analyzedMeta = signal<{ fileName: string; mimeType: string } | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["incomingDoc"] && this.incomingDoc) {
      this.file.set(null);
      this.sourceLabel = this.incomingDoc.title;
      this.rawText = this.incomingDoc.content;
      this.resultMarkdown.set(null);
      this.resultStructured.set(null);
      this.error.set(null);
      this.clearIncoming.emit();
    }
  }

  handleFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    this.file.set(f);
    this.sourceLabel = f.name;
    this.error.set(null);
    input.value = "";
  }

  clearFile() {
    this.file.set(null);
    this.sourceLabel = "";
  }

  loadSampleCard() {
    this.file.set(null);
    this.sourceLabel = "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF";
    this.rawText = `# SakThai Context 0.5B Merged v9 (GGUF)

- Base model: Qwen2.5-0.5B-Instruct
- Fine-tuning dataset: Nanthasit/sakthai-combined (Thai + English tool calling & House of Sak 6-stage personas)
- Quantizations: Q4_K_M (~379 MB, ~0.9 GB RAM), Q8_0 (~506 MB, ~1.1 GB RAM)
- Native <tool_call> JSON schema support for Dream, Hope, Care, Joy, Trust, and Growth agents
- Runtime: 100% local node-llama-cpp CPU execution with zero external API keys`;
    this.error.set(null);
  }

  async handleAnalyze() {
    const selectedFile = this.file();
    if (!selectedFile && !this.rawText.trim()) {
      this.error.set("Upload a document or paste model card text first.");
      return;
    }
    if (this.mode === "qa" && !this.question.trim()) {
      this.error.set("Enter a question to answer from the uploaded document.");
      return;
    }

    this.analyzing.set(true);
    this.error.set(null);

    try {
      const formData = new FormData();
      if (selectedFile) {
        formData.append("file", selectedFile);
      } else {
        formData.append("rawText", this.rawText.trim());
        formData.append("sourceLabel", this.sourceLabel || "Model Card");
      }
      formData.append("mode", this.mode);
      if (this.question.trim()) {
        formData.append("question", this.question.trim());
      }

      const data = await this.api.analyzeDocument(formData);
      this.analyzedMeta.set({ fileName: data.fileName, mimeType: data.mimeType });
      this.resultMarkdown.set(data.markdown || null);
      this.resultStructured.set(data.structured || null);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : "Network error while analyzing document.");
    } finally {
      this.analyzing.set(false);
    }
  }
}
