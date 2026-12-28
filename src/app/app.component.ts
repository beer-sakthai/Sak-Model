import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { StudioApiService } from "./services/studio-api.service";
import { SakthaiChatComponent } from "./components/sakthai-chat.component";
import { SakthaiEngineComponent } from "./components/sakthai-engine.component";
import { RepositoriesComponent } from "./components/repositories.component";
import { HouseOfSakWorkbenchComponent } from "./components/house-of-sak-workbench.component";
import { LayerStudioComponent } from "./components/layer-studio.component";
import { DocAnalyzerComponent } from "./components/doc-analyzer.component";
import { RubricJudgeComponent } from "./components/rubric-judge.component";
import { DeepReasonerComponent } from "./components/deep-reasoner.component";
import type { HfProfileData, StudioTab } from "../types/studio";

type PaletteEmphasis = "gold" | "silver" | "copper";
type ToolSubTab = "documents" | "decisions" | "reasoning" | "layers";

const PALETTE_STORAGE_KEY = "sakthai_palette_emphasis";

const PALETTE_OPTIONS: Array<{
  id: PaletteEmphasis;
  label: string;
  fullLabel: string;
  swatch: string;
}> = [
  { id: "gold", label: "Gold", fullLabel: "Burnished Gold", swatch: "#D4AF37" },
  { id: "silver", label: "Silver", fullLabel: "Sterling Silver", swatch: "#D2D4DC" },
  { id: "copper", label: "Copper", fullLabel: "Copper", swatch: "#CE824B" },
];

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: "chat", label: "SakThai Chat" },
  { id: "engine", label: "Model Engine" },
  { id: "agentbench", label: "Agent Bench" },
  { id: "repositories", label: "Repositories" },
  { id: "tools", label: "Studio Tools" },
];

const TOOL_SUB_ITEMS: Array<{ id: ToolSubTab; label: string; desc: string }> = [
  { id: "documents", label: "Doc Analyzer", desc: "Local SakThai summaries & JSON extraction" },
  { id: "decisions", label: "Rubric Judge", desc: "Local SakThai scoring & verification" },
  { id: "reasoning", label: "Deep Reasoner", desc: "Local SakThai Qwen2.5/LoRA analysis" },
  { id: "layers", label: "Diagram Studio", desc: "Local SakThai layered SVG architecture" },
];

@Component({
  selector: "app-root",
  standalone: true,
  imports: [
    CommonModule,
    SakthaiChatComponent,
    SakthaiEngineComponent,
    RepositoriesComponent,
    HouseOfSakWorkbenchComponent,
    LayerStudioComponent,
    DocAnalyzerComponent,
    RubricJudgeComponent,
    DeepReasonerComponent,
  ],
  template: `
    <div class="min-h-screen flex flex-col bg-[#070708] text-[#ECECEF]">
      <!-- Top Bar — Clean 3-Zone Contract -->
      <header class="sticky top-0 z-40 bg-[#070708]/95 backdrop-blur-xs border-b border-[#26262C]">
        <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <!-- Zone 1: Single-line Brand Wordmark -->
          <button
            type="button"
            (click)="navigateTo('chat')"
            class="font-display text-xl font-bold tracking-wide text-[var(--accent-bright)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            SakThai
          </button>

          <!-- Zone 2: 5 Clean Single-Line Navigation Links -->
          <nav
            aria-label="Primary studio navigation"
            class="hidden lg:flex items-center gap-7 text-sm font-medium"
          >
            @for (item of navItems; track item.id) {
              <button
                type="button"
                (click)="navigateTo(item.id)"
                [class]="
                  activeTab() === item.id
                    ? 'py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 text-[#ECECEF] border-[var(--accent)]'
                    : 'py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 text-[#8E919B] border-transparent hover:text-[#ECECEF]'
                "
              >
                {{ item.label }}
              </button>
            }
          </nav>

          <!-- Zone 3: Palette Emphasis & Primary SakThai Engine Action -->
          <div class="flex items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="Palette emphasis"
              class="inline-flex items-center gap-0.5 p-1 bg-[#121215] border border-[#26262C] rounded-lg shrink-0"
            >
              @for (opt of paletteOptions; track opt.id) {
                <button
                  type="button"
                  [attr.aria-pressed]="palette() === opt.id"
                  [title]="'Switch accent to ' + opt.fullLabel"
                  (click)="palette.set(opt.id)"
                  [class]="
                    palette() === opt.id
                      ? 'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-[#232329] text-[#ECECEF]'
                      : 'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#7D808A] hover:text-[#ECECEF]'
                  "
                >
                  <span
                    aria-hidden="true"
                    class="w-2.5 h-2.5 rounded-full shrink-0 border border-black/40"
                    [style.backgroundColor]="opt.swatch"
                  ></span>
                  <span class="hidden sm:inline">{{ opt.label }}</span>
                </button>
              }
            </div>

            <button
              type="button"
              (click)="navigateTo('engine')"
              class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[190px]"
            >
              <span class="truncate">{{ engineActionLabel() }}</span>
            </button>
          </div>
        </div>

        <!-- Mobile & Tablet scrollable nav strip -->
        <div class="lg:hidden border-t border-[#1D1D22] px-4 overflow-x-auto">
          <div class="flex items-center gap-5 h-11">
            @for (item of navItems; track item.id) {
              <button
                type="button"
                (click)="navigateTo(item.id)"
                [class]="
                  activeTab() === item.id
                    ? 'text-xs font-medium whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer text-[#ECECEF] border-[var(--accent)]'
                    : 'text-xs font-medium whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer text-[#8E919B] border-transparent'
                "
              >
                {{ item.label }}
              </button>
            }
          </div>
        </div>
      </header>

      <!-- Main Workspace -->
      <main class="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        @if (activeTab() === 'chat') {
          <app-sakthai-chat (openTab)="navigateTo($event)"></app-sakthai-chat>
        }

        @if (activeTab() === 'engine') {
          <app-sakthai-engine (openTab)="navigateTo($event)"></app-sakthai-engine>
        }

        @if (activeTab() === 'agentbench') {
          <app-house-of-sak-workbench [hubModels]="hubModels()"></app-house-of-sak-workbench>
        }

        @if (activeTab() === 'repositories') {
          <app-repositories
            [hubData]="hubData()"
            [loading]="loadingHub()"
            [error]="hubError()"
            [authorHandle]="authorHandle()"
            (changeAuthor)="handleAuthorChange($event)"
            (refresh)="loadHubProfile(authorHandle(), true)"
            (sendToTool)="handleSendToTool($event)"
            (openTab)="navigateTo($event)"
          ></app-repositories>
        }

        @if (activeTab() === 'tools') {
          <section class="space-y-6">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#26262C]">
              <div>
                <p class="text-xs font-medium text-[var(--accent)]">
                  Powered Exclusively by Local SakThai GGUF Weights · Zero API Keys
                </p>
                <h1 class="font-display text-2xl sm:text-3xl font-semibold text-[#ECECEF] mt-1">
                  SakThai Studio Tools
                </h1>
              </div>

              <div class="inline-flex flex-wrap items-center gap-1 p-1 bg-[#101014] border border-[#26262C] rounded-lg">
                @for (sub of toolSubItems; track sub.id) {
                  <button
                    type="button"
                    (click)="activeToolSub.set(sub.id)"
                    [class]="
                      activeToolSub() === sub.id
                        ? 'px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#23232A] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                        : 'px-3.5 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                    "
                  >
                    {{ sub.label }}
                  </button>
                }
              </div>
            </div>

            @if (activeToolSub() === 'documents') {
              <app-doc-analyzer
                [incomingDoc]="docHandoff()"
                (clearIncoming)="docHandoff.set(null)"
              ></app-doc-analyzer>
            }

            @if (activeToolSub() === 'decisions') {
              <app-rubric-judge
                [incomingSample]="decisionHandoff()"
                (clearIncoming)="decisionHandoff.set(null)"
              ></app-rubric-judge>
            }

            @if (activeToolSub() === 'reasoning') {
              <app-deep-reasoner
                [incomingContext]="reasonHandoff()"
                (clearIncoming)="reasonHandoff.set(null)"
              ></app-deep-reasoner>
            }

            @if (activeToolSub() === 'layers') {
              <app-layer-studio></app-layer-studio>
            }
          </section>
        }
      </main>

      <!-- Quiet Editorial Footer -->
      <footer class="border-t border-[#26262C] bg-[#0B0B0D] mt-16">
        <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7D808A]">
          <p>
            SakThai · House of Sak (Dream · Hope · Care · Joy · Trust · Growth) ·
            <a
              [href]="'https://huggingface.co/' + encodedAuthor()"
              target="_blank"
              rel="noopener noreferrer"
              class="text-[var(--accent)] hover:text-[var(--accent-bright)] underline underline-offset-2"
            >
              huggingface.co/{{ authorHandle() }}
            </a>
          </p>
          <div class="flex items-center gap-4 shrink-0">
            <span class="text-[var(--accent-secondary)]">Zero API Keys · Local llama.cpp Runtime</span>
            <button
              type="button"
              (click)="copyVisitLink()"
              class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#26262C] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {{ visitLinkCopied() ? 'Link Copied' : 'Share Visit Link' }}
            </button>
          </div>
        </div>
      </footer>
    </div>
  `,
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly api = inject(StudioApiService);
  private profileController: AbortController | null = null;

  readonly navItems = NAV_ITEMS;
  readonly toolSubItems = TOOL_SUB_ITEMS;
  readonly paletteOptions = PALETTE_OPTIONS;

  readonly activeTab = signal<StudioTab>("chat");
  readonly activeToolSub = signal<ToolSubTab>("documents");
  readonly palette = signal<PaletteEmphasis>(this.loadInitialPalette());
  readonly authorHandle = signal("Nanthasit");
  readonly hubData = signal<HfProfileData | null>(null);
  readonly hubModels = computed(() =>
    (this.hubData()?.repos ?? []).filter((r) => r.kind === "model")
  );
  readonly loadingHub = signal(true);
  readonly hubError = signal<string | null>(null);

  readonly docHandoff = signal<{ title: string; content: string } | null>(null);
  readonly decisionHandoff = signal<{ title: string; content: string } | null>(null);
  readonly reasonHandoff = signal<{ title: string; content: string } | null>(null);
  readonly visitLinkCopied = signal(false);

  readonly engineActionLabel = computed(() => {
    const active = this.api.activeSakthaiModel();
    if (active) return `${active.parameters} ${active.quantization} Active`;
    if (this.api.hasDownloadingModel()) return "Downloading SakThai...";
    return "Download SakThai";
  });

  constructor() {
    effect(() => {
      const accent = this.palette();
      document.documentElement.dataset.accent = accent;
      try {
        localStorage.setItem(PALETTE_STORAGE_KEY, accent);
      } catch {
        // Ignore storage write errors
      }
    });
  }

  ngOnInit(): void {
    void this.api.refreshRuntimeStatus();
    void this.loadHubProfile(this.authorHandle(), false);
  }

  ngOnDestroy(): void {
    this.profileController?.abort();
  }

  private loadInitialPalette(): PaletteEmphasis {
    try {
      const saved = localStorage.getItem(PALETTE_STORAGE_KEY);
      if (saved === "gold" || saved === "silver" || saved === "copper") {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return "gold";
  }

  encodedAuthor(): string {
    return encodeURIComponent(this.authorHandle());
  }

  async copyVisitLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(window.location.href);
      this.visitLinkCopied.set(true);
      setTimeout(() => this.visitLinkCopied.set(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }

  navigateTo(tab: StudioTab) {
    if (tab === "documents" || tab === "decisions" || tab === "reasoning" || tab === "layers") {
      this.activeToolSub.set(tab);
      this.activeTab.set("tools");
    } else {
      this.activeTab.set(tab);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  handleAuthorChange(next: string) {
    this.authorHandle.set(next);
    void this.loadHubProfile(next, false);
  }

  async loadHubProfile(handle: string, refresh = false) {
    this.profileController?.abort();
    const controller = new AbortController();
    this.profileController = controller;

    this.loadingHub.set(true);
    this.hubError.set(null);

    try {
      const data = await this.api.getHubProfile(handle, {
        refresh,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        this.hubData.set(data);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      this.hubError.set(
        err instanceof Error ? err.message : `Could not load Hugging Face profile "${handle}".`
      );
    } finally {
      if (!controller.signal.aborted) {
        this.loadingHub.set(false);
      }
    }
  }

  handleSendToTool(event: { tab: StudioTab; payload: { title: string; content: string } }) {
    if (event.tab === "documents") {
      this.docHandoff.set(event.payload);
      this.activeToolSub.set("documents");
      this.activeTab.set("tools");
    } else if (event.tab === "decisions") {
      this.decisionHandoff.set(event.payload);
      this.activeToolSub.set("decisions");
      this.activeTab.set("tools");
    } else if (event.tab === "reasoning") {
      this.reasonHandoff.set(event.payload);
      this.activeToolSub.set("reasoning");
      this.activeTab.set("tools");
    } else {
      this.navigateTo(event.tab);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}
