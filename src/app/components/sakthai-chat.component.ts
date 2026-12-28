import { CommonModule } from "@angular/common";
import { Component, EventEmitter, OnDestroy, OnInit, Output, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MarkdownPipe } from "../utils/markdown.pipe";
import { formatBytes } from "../utils/formatters";
import type { SakthaiChatMessage, StudioTab } from "../../types/studio";

interface PersonaOption {
  id: string;
  label: string;
  role: string;
}

const PERSONAS: PersonaOption[] = [
  { id: "core", label: "SakThai Core", role: "Bilingual Thai/EN assistant" },
  { id: "tools", label: "Tool Caller", role: "Structured <tool_call> JSON" },
  { id: "dream", label: "Dream", role: "Vision & long-term goals" },
  { id: "hope", label: "Hope", role: "Resilience & reframing" },
  { id: "care", label: "Care", role: "Burnout recovery & calm" },
  { id: "joy", label: "Joy", role: "Gratitude & celebration" },
  { id: "trust", label: "Trust", role: "Boundaries & clarity" },
  { id: "growth", label: "Growth", role: "Skills & study plans" },
];

const STARTER_PROMPTS = [
  {
    label: "Thai/EN Tool Call",
    persona: "tools",
    prompt: "ช่วยวางตารางพักผ่อน 15 นาทีตอนบ่ายวันนี้และสร้าง tool call สำหรับ log_care_checkin",
  },
  {
    label: "House of Sak · Care",
    persona: "care",
    prompt: "วันนี้ทำงานเขียนโค้ดติดกัน 10 ชั่วโมง รู้สึกหมดไฟมาก ช่วยแนะนำวิธีพักใจสั้นๆ หน่อย",
  },
  {
    label: "Qwen2.5 LoRA Advice",
    persona: "growth",
    prompt: "Give a concise 3-step QLoRA fine-tuning checklist for improving Thai JSON tool-calling on a 1.5B model.",
  },
  {
    label: "House of Sak · Dream",
    persona: "dream",
    prompt: "I want to build an offline Thai/English edge AI workstation that needs zero cloud keys. Outline 3 milestones.",
  },
];

@Component({
  selector: "app-sakthai-chat",
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
  template: `
    <section class="space-y-6">
      <!-- Top Hero Header -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#26262C]">
        <div class="space-y-1.5">
          <p class="text-xs font-medium tracking-wide text-[var(--accent)]">
            100% Local SakThai Inference · Streaming GGUF · Zero API Keys
          </p>
          <h1 class="font-display text-3xl sm:text-4xl font-semibold text-[#ECECEF] text-balance">
            SakThai Live Workbench
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-3 shrink-0">
          @if (activeModel()) {
            <span class="text-xs font-mono text-[#B5B7C0]">
              Loaded: <strong class="text-[var(--accent-bright)]">{{ activeModel()!.name }}</strong>
            </span>
          } @else {
            <span class="text-xs font-mono text-[var(--accent-secondary)]">
              No SakThai weights loaded yet
            </span>
          }
          <button
            type="button"
            (click)="openTab.emit('engine')"
            class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Manage SakThai Models
          </button>
        </div>
      </div>

      <!-- Quick Onboarding Banner when no SakThai model is active -->
      @if (!activeModel()) {
        <div class="p-6 rounded-xl bg-[#111115] border border-[var(--accent-deep)] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div class="space-y-2 max-w-2xl">
            <h2 class="font-display text-xl font-semibold text-[var(--accent-bright)]">
              Download & Activate SakThai Locally
            </h2>
            <p class="text-sm text-[#B5B7C0] leading-relaxed">
              Only official <code class="font-mono text-xs text-[var(--accent-bright)]">Nanthasit/sakthai-*</code> GGUF models run this application.
              Download the lightweight <strong>SakThai Context 0.5B v9 (379 MB)</strong> right now or load any downloaded model to start streaming offline inference.
            </p>
            @if (recommendedModel()?.download?.status === 'downloading') {
              <div class="pt-2 space-y-1.5 max-w-md">
                <div class="flex justify-between text-xs font-mono tabular-nums">
                  <span class="text-[var(--accent-bright)]">
                    Downloading {{ recommendedModel()!.download!.percent }}%
                  </span>
                  <span class="text-[#8E919B]">
                    {{ formatBytes(recommendedModel()!.download!.downloadedBytes) }} / {{ formatBytes(recommendedModel()!.download!.totalBytes) }}
                  </span>
                </div>
                <div class="h-2 rounded-full bg-[#1D1D24] overflow-hidden">
                  <div
                    class="h-full bg-[var(--accent)] transition-all duration-300"
                    [style.width.%]="recommendedModel()!.download!.percent"
                  ></div>
                </div>
              </div>
            }
          </div>

          <div class="flex flex-wrap items-center gap-3 shrink-0">
            @if (firstDownloadedModel()) {
              <button
                type="button"
                (click)="quickLoad(firstDownloadedModel()!.id)"
                [disabled]="quickBusy()"
                class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] hover:bg-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {{ quickBusy() ? 'Loading into RAM...' : 'Load ' + firstDownloadedModel()!.name }}
              </button>
            } @else if (recommendedModel()?.download?.status !== 'downloading') {
              <button
                type="button"
                (click)="quickDownloadRecommended()"
                [disabled]="quickBusy()"
                class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] hover:bg-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Download SakThai 0.5B v9 (379 MB)
              </button>
            }
            <button
              type="button"
              (click)="openTab.emit('engine')"
              class="px-4 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#16161B] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Browse All 6 SakThai GGUFs
            </button>
          </div>
        </div>
      }

      <!-- Main Split Workspace: Controls Rail + Streaming Chat -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left Controls Rail -->
        <aside class="lg:col-span-4 space-y-5 p-5 rounded-xl bg-[#0F0F12] border border-[#26262C]">
          <!-- Persona Selector -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between">
              <label class="text-xs font-semibold text-[#ECECEF]">House of Sak Persona</label>
              <span class="text-xs font-mono text-[var(--accent)]">{{ selectedPersona() }}</span>
            </div>
            <div class="grid grid-cols-2 gap-2">
              @for (p of personas; track p.id) {
                <button
                  type="button"
                  (click)="selectedPersona.set(p.id)"
                  [class]="
                    selectedPersona() === p.id
                      ? 'p-2.5 text-left rounded-lg bg-[#1A1A20] border border-[var(--accent)] transition-colors cursor-pointer'
                      : 'p-2.5 text-left rounded-lg bg-[#0B0B0E] border border-[#222228] hover:border-[#363640] transition-colors cursor-pointer'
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
            <p class="text-xs font-semibold text-[#ECECEF]">Quick Test Prompts</p>
            <div class="space-y-2">
              @for (item of starterPrompts; track item.label) {
                <button
                  type="button"
                  (click)="applyStarter(item)"
                  class="w-full p-2.5 text-left rounded-lg bg-[#0B0B0E] border border-[#222228] hover:border-[var(--accent-deep)] transition-colors cursor-pointer"
                >
                  <div class="text-xs font-medium text-[var(--accent-bright)]">{{ item.label }}</div>
                  <div class="text-[11px] text-[#8E919B] line-clamp-2 mt-0.5">{{ item.prompt }}</div>
                </button>
              }
            </div>
          </div>
        </aside>

        <!-- Right Streaming Conversation Viewport -->
        <div class="lg:col-span-8 flex flex-col rounded-xl bg-[#0F0F12] border border-[#26262C] min-h-[580px]">
          <!-- Chat Toolbar -->
          <div class="px-5 py-3.5 border-b border-[#222228] flex items-center justify-between gap-3">
            <div class="flex items-center gap-2 text-xs text-[#A0A3AE] font-mono truncate">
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
              class="text-xs text-[#8E919B] hover:text-[#ECECEF] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Clear Thread
            </button>
          </div>

          <!-- Messages Feed -->
          <div class="flex-1 p-5 space-y-5 overflow-y-auto max-h-[520px]">
            @if (messages().length === 0) {
              <div class="h-full min-h-[340px] flex flex-col items-center justify-center text-center px-6 space-y-3">
                <p class="font-display text-2xl text-[var(--accent-bright)]">
                  Ready for SakThai Local Inference
                </p>
                <p class="text-sm text-[#8E919B] max-w-md leading-relaxed">
                  Type a Thai or English prompt below, or click any quick prompt on the left. Every
                  token is generated directly by your downloaded SakThai GGUF weights.
                </p>
              </div>
            }

            @for (msg of messages(); track msg.id) {
              <div
                [class]="
                  msg.role === 'user'
                    ? 'ml-auto max-w-[86%] p-4 rounded-xl bg-[#18181E] border border-[#2E2E38]'
                    : 'mr-auto max-w-[92%] p-4 rounded-xl bg-[#0B0B0E] border border-[#26262C]'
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
                    <div class="mt-3 p-3 rounded-lg bg-[#141418] border border-[var(--accent-deep)]">
                      <p class="text-[11px] font-mono text-[var(--accent-bright)] mb-1">
                        Parsed &lt;tool_call&gt; JSON
                      </p>
                      <pre class="text-xs font-mono text-[#D2D4DC] overflow-x-auto m-0">{{ toolJson }}</pre>
                    </div>
                  }
                }
              </div>
            }

            @if (streaming() && streamingDraft()) {
              <div class="mr-auto max-w-[92%] p-4 rounded-xl bg-[#0B0B0E] border border-[var(--accent-deep)]">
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
          <form (ngSubmit)="sendMessage()" class="p-4 border-t border-[#222228] flex flex-col sm:flex-row gap-3">
            <textarea
              name="prompt"
              rows="2"
              [ngModel]="draftInput()"
              (ngModelChange)="draftInput.set($event)"
              (keydown.control.enter)="sendMessage()"
              (keydown.meta.enter)="sendMessage()"
              placeholder="Ask SakThai in Thai or English (Ctrl/Cmd + Enter to send)..."
              class="flex-1 px-4 py-3 text-sm bg-[#09090B] border border-[#2A2A32] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78] resize-none"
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
                  class="px-5 py-3 text-xs font-semibold text-[#070708] bg-[var(--accent)] hover:bg-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40"
                >
                  Send to SakThai
                </button>
              }
            </div>
          </form>
        </div>
      </div>
    </section>
  `,
})
export class SakthaiChatComponent implements OnInit, OnDestroy {
  readonly api = inject(StudioApiService);
  @Output() openTab = new EventEmitter<StudioTab>();

  readonly personas = PERSONAS;
  readonly starterPrompts = STARTER_PROMPTS;
  readonly formatBytes = formatBytes;

  readonly selectedPersona = signal<string>("core");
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
