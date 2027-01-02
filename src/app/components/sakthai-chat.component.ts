import { CommonModule } from "@angular/common";
import { Component, EventEmitter, OnDestroy, OnInit, Output, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MarkdownPipe } from "../utils/markdown.pipe";
import { formatBytes } from "../utils/formatters";
import { resolveAssetUrl } from "../utils/asset-url";
import {
  SAK_CYCLE_STAGES,
  type SakCycleStageDetail,
} from "../utils/sak-cycle";
import { SakCycleVisualizerComponent } from "./sak-cycle-visualizer.component";
import { SakthaiArenaComponent } from "./sakthai-arena.component";
import { SakCycleJournalComponent } from "./sak-cycle-journal.component";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";
import { runViewTransition } from "../utils/view-transition";
import type { HouseOfSakAgentId, SakthaiChatMessage, StudioTab } from "../../types/studio";

interface PersonaOption {
  id: string;
  label: string;
  role: string;
}

const PERSONAS: PersonaOption[] = [
  { id: "core", label: "SakThai Core", role: "Bilingual Thai/EN assistant" },
  { id: "tools", label: "Tool Caller", role: "Structured <tool_call> JSON" },
  { id: "dream", label: "Dream · SakThai", role: "Vision & fresh starts" },
  { id: "hope", label: "Hope · SakKing", role: "Building & healing" },
  { id: "care", label: "Care · SakSit", role: "Support & connection" },
  { id: "joy", label: "Joy · SakTan", role: "Gratitude & warmth" },
  { id: "trust", label: "Trust · SakJules", role: "Careful verification" },
  { id: "growth", label: "Growth · SakSee", role: "Learning from mistakes" },
];

const STARTER_PROMPTS = [
  {
    label: "01. Dream · Edge Roadmap",
    persona: "dream",
    prompt: SAK_CYCLE_STAGES[0].prompt,
  },
  {
    label: "02. Hope · Calm Reframe",
    persona: "hope",
    prompt: SAK_CYCLE_STAGES[1].prompt,
  },
  {
    label: "03. Care · Rest Check-in",
    persona: "care",
    prompt: SAK_CYCLE_STAGES[2].prompt,
  },
  {
    label: "04. Joy · Win Gratitude",
    persona: "joy",
    prompt: SAK_CYCLE_STAGES[3].prompt,
  },
  {
    label: "05. Trust · Clear Boundary",
    persona: "trust",
    prompt: SAK_CYCLE_STAGES[4].prompt,
  },
  {
    label: "06. Growth · LoRA Craft",
    persona: "growth",
    prompt: SAK_CYCLE_STAGES[5].prompt,
  },
];

@Component({
  selector: "app-sakthai-chat",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MarkdownPipe,
    SakCycleVisualizerComponent,
    SakthaiArenaComponent,
    SakCycleJournalComponent,
    SlidingTabIndicatorDirective,
  ],
  template: `
    <section class="space-y-8">
      <!-- Editorial Obsidian, Gold, Copper & Silver Hero Gallery -->
      <div class="atelier-panel rounded-2xl overflow-hidden">
        <div class="grid grid-cols-1 lg:grid-cols-12">
          <!-- Hero Copy & Primary Actions -->
          <div class="lg:col-span-7 p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
            <div class="space-y-3.5">
              <p class="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--accent-secondary)]">
                100% Local SakThai GGUF · Zero External API Keys
              </p>
              <h1 class="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold text-[#ECECEF] tracking-tight leading-[1.12] text-balance">
                SakThai Live <span class="text-[var(--accent-bright)]">Atelier</span>
              </h1>
              <p class="text-sm sm:text-[15px] text-[#B5B7C0] leading-relaxed max-w-xl">
                Run official <code class="font-mono text-xs text-[var(--accent-bright)]">Nanthasit/sakthai-*</code> weights locally via <span class="text-[#ECECEF]">llama.cpp</span>, explore live Hugging Face releases, and observe the 6-stage <span class="text-[var(--accent-secondary)]">House of Sak</span> agent benchmark stream in real time.
              </p>
            </div>

            <!-- Live Runtime Readout or Download Progress -->
            <div class="space-y-4">
              @if (recommendedModel()?.download?.status === 'downloading') {
                <div class="p-3.5 rounded-xl bg-[#09090B] border border-[#2C2C34] space-y-2 max-w-lg">
                  <div class="flex justify-between text-xs font-mono tabular-nums">
                    <span class="text-[var(--accent-bright)]">
                      Downloading {{ recommendedModel()!.name }} · {{ recommendedModel()!.download!.percent }}%
                    </span>
                    <span class="text-[#9EA0AA]">
                      {{ formatBytes(recommendedModel()!.download!.downloadedBytes) }} / {{ formatBytes(recommendedModel()!.download!.totalBytes) }}
                    </span>
                  </div>
                  <div class="h-1.5 rounded-full bg-[#1C1C22] overflow-hidden">
                    <div
                      class="h-full bg-[var(--accent)] sak-meter-fill"
                      [style.width.%]="recommendedModel()!.download!.percent"
                    ></div>
                  </div>
                </div>
              } @else {
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
                  <span class="text-[#8E919B]">Runtime:</span>
                  @if (activeModel()) {
                    <span class="text-[var(--accent-bright)] font-semibold">{{ activeModel()!.name }} ({{ activeModel()!.quantization }})</span>
                  } @else if (firstDownloadedModel()) {
                    <span class="text-[#ECECEF]">{{ firstDownloadedModel()!.name }} ready on disk</span>
                  } @else {
                    <span class="text-[var(--accent-secondary)]">Ready to pull SakThai 0.5B v9 (379 MB)</span>
                  }
                </div>
              }

              <div class="flex flex-wrap items-center gap-3">
                @if (!activeModel() && firstDownloadedModel()) {
                  <button
                    type="button"
                    (click)="quickLoad(firstDownloadedModel()!.id)"
                    [disabled]="quickBusy()"
                    class="gold-btn px-5 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    {{ quickBusy() ? 'Loading into RAM...' : 'Load ' + firstDownloadedModel()!.name }}
                  </button>
                } @else if (!activeModel() && recommendedModel()?.download?.status !== 'downloading') {
                  <button
                    type="button"
                    (click)="quickDownloadRecommended()"
                    [disabled]="quickBusy()"
                    class="gold-btn px-5 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Download SakThai 0.5B v9 (379 MB)
                  </button>
                } @else if (activeModel()) {
                  <button
                    type="button"
                    (click)="openTab.emit('engine')"
                    class="gold-btn px-5 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    Switch SakThai Weights
                  </button>
                }

                <button
                  type="button"
                  (click)="openTab.emit('agentbench')"
                  class="px-4 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#32323C] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Open Agent Bench &amp; Terminal
                </button>
                <button
                  type="button"
                  (click)="openTab.emit('repositories')"
                  class="px-4 py-2.5 text-xs font-medium text-[#C0C2C9] bg-[#0D0D10] border border-[#26262C] hover:border-[var(--accent-secondary)] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Explore HF Releases
                </button>
              </div>
            </div>
          </div>

          <!-- Framed Metallic Visual Showcase -->
          <div class="lg:col-span-5 relative min-h-[210px] sm:min-h-[250px] border-t lg:border-t-0 lg:border-l border-[#26262C] bg-[#070708]">
            <img
              [src]="heroBannerSrc"
              alt="SakThai House of Sak six orbital rings forged in gold, silver, and copper on dark obsidian"
              class="w-full h-full object-cover opacity-90"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-[#070708]/92 via-[#070708]/25 to-transparent"></div>
            <div class="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
              <div>
                <p class="font-display text-sm font-semibold text-[var(--accent-bright)]">
                  House of Sak · 6-Stage Cycle
                </p>
                <p class="text-[11px] font-mono text-[#C0C2C9] mt-0.5">
                  Dream · Hope · Care · Joy · Trust · Growth
                </p>
              </div>
              <button
                type="button"
                (click)="openTab.emit('engine')"
                class="text-[11px] font-mono text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] transition-colors cursor-pointer whitespace-nowrap"
              >
                6 GGUFs →
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Atelier Sub-Workspace Switcher: Live Chat | Dual GGUF Arena | Sak Cycle Journal -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div
          sakTabRail
          [sakTabKey]="atelierMode()"
          class="sak-tab-rail flex items-center gap-1 p-1 bg-[#0C0C0F] border border-[#24242C] rounded-xl overflow-x-auto max-w-full"
        >
          <span class="sak-tab-pill" aria-hidden="true"></span>
          <button
            type="button"
            data-sound="tab"
            [attr.data-tab-active]="atelierMode() === 'chat'"
            (click)="setAtelierMode('chat')"
            [class]="
              atelierMode() === 'chat'
                ? 'px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
                : 'px-3.5 sm:px-4 py-2 text-xs font-medium rounded-lg text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
            "
          >
            Live Chat &amp; Flow
          </button>
          <button
            type="button"
            data-sound="tab"
            [attr.data-tab-active]="atelierMode() === 'arena'"
            (click)="setAtelierMode('arena')"
            [class]="
              atelierMode() === 'arena'
                ? 'px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
                : 'px-3.5 sm:px-4 py-2 text-xs font-medium rounded-lg text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
            "
          >
            Dual GGUF Arena
          </button>
          <button
            type="button"
            data-sound="tab"
            [attr.data-tab-active]="atelierMode() === 'journal'"
            (click)="setAtelierMode('journal')"
            [class]="
              atelierMode() === 'journal'
                ? 'px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
                : 'px-3.5 sm:px-4 py-2 text-xs font-medium rounded-lg text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0'
            "
          >
            Sak Cycle Journal
          </button>
        </div>

        <button
          type="button"
          (click)="openTour.emit()"
          class="self-start sm:self-center text-xs font-mono text-[#9EA0AA] hover:text-[var(--accent-bright)] transition-colors cursor-pointer whitespace-nowrap"
        >
          Guided Welcome Tour →
        </button>
      </div>

      @if (atelierMode() === 'arena') {
        <app-sakthai-arena
          class="block sak-view-enter"
          (openTab)="openTab.emit($event)"
        ></app-sakthai-arena>
      } @else if (atelierMode() === 'journal') {
        <app-sak-cycle-journal
          class="block sak-view-enter"
          [initialStage]="journalStageHandoff()"
          (reflectWithSakthai)="handleJournalReflection($event)"
        ></app-sak-cycle-journal>
      } @else {
      <div class="space-y-8 sak-view-enter">
      <!-- Interactive 6-Stage Sak Cycle Visualizer with Animated State Transitions -->
      <app-sak-cycle-visualizer
        [selectedStageId]="selectedPersona()"
        (stageChanged)="handleFlowStageSelected($event)"
        (tryStagePrompt)="handleFlowTryPrompt($event)"
        (tryCustomPrompt)="handleFlowCustomPrompt($event)"
        (journalStage)="handleVisualizerJournal($event)"
      ></app-sak-cycle-visualizer>

      <!-- Main Split Workspace: Controls Rail + Streaming Chat -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left Controls Rail -->
        <aside class="lg:col-span-4 space-y-5 p-5 rounded-2xl atelier-panel">
          <!-- Persona Selector -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between">
              <label class="text-xs font-semibold text-[#ECECEF]">House of Sak Persona</label>
              <span class="text-xs font-mono text-[var(--accent-bright)]">{{ selectedPersona() }}</span>
            </div>
            <div class="grid grid-cols-2 gap-2">
              @for (p of personas; track p.id) {
                <button
                  type="button"
                  (click)="selectedPersona.set(p.id)"
                  [class]="
                    selectedPersona() === p.id
                      ? 'p-2.5 text-left rounded-lg bg-[#1A1710] border border-[var(--accent)] transition-colors cursor-pointer'
                      : 'p-2.5 text-left rounded-lg bg-[#0A0A0D] border border-[#222228] hover:border-[#3A3A44] transition-colors cursor-pointer'
                  "
                >
                  <div class="text-xs font-semibold text-[#ECECEF]">{{ p.label }}</div>
                  <div class="text-[11px] text-[#8E919B] truncate mt-0.5">{{ p.role }}</div>
                </button>
              }
            </div>
          </div>

          <!-- Local Sampling Parameters -->
          <div class="space-y-4 pt-4 border-t border-[#222228]">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="text-[#A0A3AE]">Temperature</span>
                <span class="font-mono text-[#ECECEF] tabular-nums">{{ temperature().toFixed(2) }}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1.0"
                step="0.05"
                [ngModel]="temperature()"
                (ngModelChange)="temperature.set(+$event)"
                class="w-full accent-[var(--accent)] cursor-pointer"
              />
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="text-[#A0A3AE]">Max Tokens</span>
                <span class="font-mono text-[#ECECEF] tabular-nums">{{ maxTokens() }}</span>
              </div>
              <input
                type="range"
                min="64"
                max="768"
                step="32"
                [ngModel]="maxTokens()"
                (ngModelChange)="maxTokens.set(+$event)"
                class="w-full accent-[var(--accent)] cursor-pointer"
              />
            </div>
          </div>

          <!-- Curated Bilingual Quick Prompts -->
          <div class="space-y-2 pt-4 border-t border-[#222228]">
            <p class="text-xs font-semibold text-[#ECECEF]">Sak Cycle Prompts</p>
            <div class="space-y-2">
              @for (item of starterPrompts; track item.label) {
                <button
                  type="button"
                  (click)="applyStarter(item)"
                  class="w-full p-2.5 text-left rounded-lg bg-[#0A0A0D] border border-[#222228] hover:border-[var(--accent-deep)] hover:bg-[#12110E] transition-colors cursor-pointer"
                >
                  <div class="text-xs font-medium text-[var(--accent-bright)]">{{ item.label }}</div>
                  <div class="text-[11px] text-[#8E919B] line-clamp-2 mt-0.5">{{ item.prompt }}</div>
                </button>
              }
            </div>
          </div>
        </aside>

        <!-- Right Streaming Conversation Viewport -->
        <div class="lg:col-span-8 flex flex-col rounded-2xl atelier-panel min-h-[600px] overflow-hidden">
          <!-- Chat Toolbar -->
          <div class="px-5 py-3.5 bg-[#121216] border-b border-[#222228] flex items-center justify-between gap-3">
            <div class="flex items-center gap-2 text-xs text-[#A0A3AE] font-mono truncate">
              @if (streaming()) {
                <span class="w-2 h-2 rounded-full bg-[var(--accent-bright)] animate-pulse shrink-0" aria-hidden="true"></span>
              }
              <span class="text-[#ECECEF] font-semibold">Local Stream</span>
              <span aria-hidden="true">·</span>
              <span>{{ messages().length }} turns</span>
              @if (lastStats()) {
                <span aria-hidden="true">·</span>
                <span class="text-[var(--accent-bright)] tabular-nums">
                  {{ lastStats()!.latencyMs }} ms · {{ lastStats()!.tokensPerSec }} tok/s
                </span>
              }
            </div>

            <button
              type="button"
              (click)="clearChat()"
              [disabled]="messages().length === 0 || streaming()"
              class="text-xs text-[#8E919B] hover:text-[var(--accent-secondary)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Clear Thread
            </button>
          </div>

          <!-- Messages Feed -->
          <div class="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[540px] bg-[#08080A]">
            @if (messages().length === 0) {
              <div class="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-6 space-y-4">
                <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true" class="opacity-85">
                  <circle cx="24" cy="24" r="21" stroke="#D4AF37" stroke-width="1.2" />
                  <circle cx="24" cy="24" r="14" stroke="#C0C2C9" stroke-width="1" stroke-dasharray="4 3" />
                  <circle cx="24" cy="24" r="7" stroke="#B87333" stroke-width="1.2" />
                  <circle cx="24" cy="24" r="2.5" fill="#E5C158" />
                </svg>
                <p class="font-display text-2xl text-[var(--accent-bright)]">
                  Ready for SakThai Local Inference
                </p>
                <p class="text-sm text-[#9EA0AA] max-w-md leading-relaxed">
                  Type a Thai or English prompt below, or pick any Sak Cycle stage above. Every
                  token is generated directly by your local SakThai GGUF weights.
                </p>
              </div>
            }

            @for (msg of messages(); track msg.id) {
              <div
                [class]="
                  msg.role === 'user'
                    ? 'ml-auto max-w-[84%] p-4 rounded-xl bg-[#16161B] border border-[#32323C]'
                    : 'mr-auto max-w-[92%] p-4 rounded-xl bg-[#0E0E12] border border-[#3D3219]'
                "
              >
                <div class="flex items-center justify-between gap-4 mb-2 text-[11px] font-mono text-[#8E919B]">
                  <span [class]="msg.role === 'assistant' ? 'text-[var(--accent-bright)] font-semibold' : 'text-[#D2D4DC] font-semibold'">
                    {{ msg.role === 'user' ? 'You' : (msg.modelName || 'SakThai') }}
                  </span>
                  <span class="tabular-nums">
                    @if (msg.latencyMs) {
                      {{ msg.latencyMs }} ms · {{ msg.tokensPerSec }} tok/s
                    } @else {
                      {{ msg.timestamp }}
                    }
                  </span>
                </div>

                @if (msg.role === 'user') {
                  <p class="text-sm text-[#ECECEF] whitespace-pre-wrap leading-relaxed">{{ msg.content }}</p>
                } @else {
                  <div class="prose-atelier text-sm" [innerHTML]="msg.content | markdown"></div>
                  @if (extractToolCall(msg.content); as toolJson) {
                    <div class="mt-3 p-3.5 rounded-lg bg-[#12110E] border border-[#5E4718]">
                      <p class="text-[11px] font-mono text-[var(--accent-secondary)] mb-1.5">
                        Parsed &lt;tool_call&gt; JSON
                      </p>
                      <pre class="text-xs font-mono text-[#ECECEF] overflow-x-auto m-0">{{ toolJson }}</pre>
                    </div>
                  }
                }
              </div>
            }

            @if (streaming() && streamingDraft()) {
              <div class="mr-auto max-w-[92%] p-4 rounded-xl bg-[#0E0E12] border border-[#5A4519]">
                <div class="flex items-center justify-between gap-4 mb-2 text-[11px] font-mono">
                  <span class="text-[var(--accent-bright)] font-semibold">
                    {{ activeModel()?.name || 'SakThai' }} · Streaming...
                  </span>
                </div>
                <div class="prose-atelier text-sm" [innerHTML]="streamingDraft() | markdown"></div>
              </div>
            }
          </div>

          <!-- Error Notice -->
          @if (chatError()) {
            <div class="mx-5 mb-3 px-4 py-2.5 rounded-lg bg-[#1A130D] border border-[var(--accent-secondary)] text-xs text-[#ECECEF] flex items-center justify-between gap-3">
              <span>{{ chatError() }}</span>
              <button
                type="button"
                (click)="openTab.emit('engine')"
                class="text-[var(--accent-bright)] font-semibold hover:underline cursor-pointer shrink-0"
              >
                Open Engine
              </button>
            </div>
          }

          <!-- Composer -->
          <form (ngSubmit)="sendMessage()" class="p-4 bg-[#111115] border-t border-[#222228] flex flex-col sm:flex-row gap-3">
            <textarea
              name="prompt"
              rows="2"
              [ngModel]="draftInput()"
              (ngModelChange)="draftInput.set($event)"
              (keydown.control.enter)="sendMessage()"
              (keydown.meta.enter)="sendMessage()"
              placeholder="Ask SakThai in Thai or English (Ctrl/Cmd + Enter to send)..."
              class="flex-1 px-4 py-3 text-sm bg-[#070708] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78] resize-none"
            ></textarea>

            <div class="flex sm:flex-col gap-2 shrink-0">
              @if (streaming()) {
                <button
                  type="button"
                  (click)="stopStreaming()"
                  class="px-5 py-2.5 text-xs font-semibold text-[#ECECEF] bg-[#1E1610] border border-[var(--accent-secondary)] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Stop
                </button>
              } @else {
                <button
                  type="submit"
                  [disabled]="!draftInput().trim()"
                  class="gold-btn px-5 py-3 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-40"
                >
                  Send to SakThai
                </button>
              }
            </div>
          </form>
        </div>
      </div>
      </div>
      }
    </section>
  `,
})
export class SakthaiChatComponent implements OnInit, OnDestroy {
  readonly api = inject(StudioApiService);
  @Output() openTab = new EventEmitter<StudioTab>();
  @Output() openTour = new EventEmitter<void>();

  readonly personas = PERSONAS;
  readonly starterPrompts = STARTER_PROMPTS;
  readonly heroBannerSrc = resolveAssetUrl("/src/assets/images/sakthai_hero_banner_1798460948395.jpg");
  readonly formatBytes = formatBytes;

  readonly atelierMode = signal<"chat" | "arena" | "journal">("chat");
  readonly journalStageHandoff = signal<HouseOfSakAgentId>("dream");
  readonly selectedPersona = signal<string>("dream");
  readonly temperature = signal<number>(0.35);
  readonly maxTokens = signal<number>(360);
  readonly draftInput = signal<string>("");
  readonly messages = signal<SakthaiChatMessage[]>([]);
  readonly streaming = signal<boolean>(false);
  readonly streamingDraft = signal<string>("");
  readonly chatError = signal<string | null>(null);
  readonly quickBusy = signal<boolean>(false);
  readonly lastStats = signal<{ latencyMs: number; tokensPerSec: number } | null>(null);

  private streamController: AbortController | null = null;

  readonly activeModel = this.api.activeSakthaiModel;
  readonly recommendedModel = computed(
    () => this.api.runtimeStatus()?.models.find((m) => m.recommended) ?? null
  );
  readonly firstDownloadedModel = computed(
    () => this.api.runtimeStatus()?.models.find((m) => m.downloaded) ?? null
  );

  ngOnInit(): void {
    void this.api.refreshRuntimeStatus(true);
  }

  ngOnDestroy(): void {
    this.streamController?.abort();
  }

  setAtelierMode(mode: "chat" | "arena" | "journal") {
    if (this.atelierMode() === mode) return;
    runViewTransition(() => {
      this.atelierMode.set(mode);
    });
  }

  handleJournalReflection(event: { stage: HouseOfSakAgentId; prompt: string }) {
    this.selectedPersona.set(event.stage);
    this.draftInput.set(event.prompt);
    this.setAtelierMode("chat");
  }

  handleFlowStageSelected(stage: SakCycleStageDetail) {
    this.selectedPersona.set(stage.id);
  }

  handleFlowTryPrompt(stage: SakCycleStageDetail) {
    this.selectedPersona.set(stage.id);
    this.draftInput.set(stage.prompt);
  }

  handleFlowCustomPrompt(event: { stage: SakCycleStageDetail; prompt: string }) {
    this.selectedPersona.set(event.stage.id);
    this.draftInput.set(event.prompt);
  }

  handleVisualizerJournal(stage: SakCycleStageDetail) {
    this.selectedPersona.set(stage.id);
    this.journalStageHandoff.set(stage.id);
    this.setAtelierMode("journal");
  }

  async quickDownloadRecommended() {
    const rec = this.recommendedModel();
    if (!rec) return;
    this.quickBusy.set(true);
    this.chatError.set(null);
    try {
      await this.api.downloadSakthaiModel(rec.id);
    } catch (err) {
      this.chatError.set(err instanceof Error ? err.message : "Failed to start SakThai download.");
    } finally {
      this.quickBusy.set(false);
    }
  }

  async quickLoad(modelId: string) {
    this.quickBusy.set(true);
    this.chatError.set(null);
    try {
      await this.api.loadSakthaiModel(modelId);
    } catch (err) {
      this.chatError.set(err instanceof Error ? err.message : "Failed to load SakThai model.");
    } finally {
      this.quickBusy.set(false);
    }
  }

  applyStarter(item: { persona: string; prompt: string }) {
    this.selectedPersona.set(item.persona);
    this.draftInput.set(item.prompt);
  }

  clearChat() {
    this.messages.set([]);
    this.lastStats.set(null);
    this.chatError.set(null);
  }

  stopStreaming() {
    this.streamController?.abort();
    this.streaming.set(false);
  }

  extractToolCall(content: string): string | null {
    const match = content.match(/<tool_call>([\s\S]*?)<\/tool_call>/i);
    if (!match) return null;
    try {
      return JSON.stringify(JSON.parse(match[1].trim()), null, 2);
    } catch {
      return match[1].trim();
    }
  }

  async sendMessage() {
    const text = this.draftInput().trim();
    if (!text || this.streaming()) return;

    this.chatError.set(null);
    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const historyForApi = this.messages().map((m) => ({ role: m.role, content: m.content }));

    this.messages.update((list) => [
      ...list,
      {
        id: `u-${Date.now()}`,
        role: "user",
        content: text,
        persona: this.selectedPersona(),
        timestamp: nowLabel,
      },
    ]);
    this.draftInput.set("");
    this.streaming.set(true);
    this.streamingDraft.set("");

    this.streamController = new AbortController();

    try {
      const result = await this.api.streamSakthaiChat(
        {
          message: text,
          persona: this.selectedPersona(),
          history: historyForApi,
          temperature: this.temperature(),
          maxTokens: this.maxTokens(),
        },
        {
          signal: this.streamController.signal,
          onToken: (chunk) => {
            this.streamingDraft.update((prev) => prev + chunk);
          },
        }
      );

      this.lastStats.set({
        latencyMs: result.latencyMs,
        tokensPerSec: result.tokensPerSec,
      });

      this.messages.update((list) => [
        ...list,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: result.text || this.streamingDraft(),
          persona: this.selectedPersona(),
          modelName: result.modelName,
          latencyMs: result.latencyMs,
          tokensPerSec: result.tokensPerSec,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      void this.api.refreshRuntimeStatus(true);
    } catch (err) {
      if (!this.streamController?.signal.aborted) {
        this.chatError.set(
          err instanceof Error ? err.message : "Local SakThai inference failed."
        );
      } else if (this.streamingDraft().trim()) {
        this.messages.update((list) => [
          ...list,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: `${this.streamingDraft().trim()}\n\n*(stopped)*`,
            modelName: this.activeModel()?.name || "SakThai",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } finally {
      this.streaming.set(false);
      this.streamingDraft.set("");
      this.streamController = null;
    }
  }
}
