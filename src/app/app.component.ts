import { Component, OnDestroy, OnInit, computed, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { StudioApiService } from "./services/studio-api.service";
import { MetallicAudioService } from "./services/metallic-audio.service";
import { SakthaiChatComponent } from "./components/sakthai-chat.component";
import { SakthaiEngineComponent } from "./components/sakthai-engine.component";
import { RepositoriesComponent } from "./components/repositories.component";
import { HouseOfSakWorkbenchComponent } from "./components/house-of-sak-workbench.component";
import { LayerStudioComponent } from "./components/layer-studio.component";
import { DocAnalyzerComponent } from "./components/doc-analyzer.component";
import { RubricJudgeComponent } from "./components/rubric-judge.component";
import { DeepReasonerComponent } from "./components/deep-reasoner.component";
import { WelcomeTourModalComponent } from "./components/welcome-tour-modal.component";
import { SlidingTabIndicatorDirective } from "./utils/sliding-tab-indicator.directive";
import { runViewTransition } from "./utils/view-transition";
import type { HfProfileData, StudioTab } from "../types/studio";

const WELCOME_TOUR_KEY = "sakthai_welcome_tour_modal_v1";

type ToolSubTab = "documents" | "decisions" | "reasoning" | "layers";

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
    WelcomeTourModalComponent,
    SlidingTabIndicatorDirective,
  ],
  template: `
    <div class="min-h-screen flex flex-col text-[#ECECEF]">
      <!-- Top Bar — Clean 3-Zone Architectural Header -->
      <header class="sticky top-0 z-40 bg-[#070708]/92 backdrop-blur-md">
        <div class="max-w-[1320px] mx-auto px-3.5 sm:px-6 lg:px-8 h-15 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
          <!-- Zone 1: SakThai Metallic Crest + Wordmark -->
          <button
            type="button"
            data-sound="tab"
            (click)="navigateTo('chat')"
            class="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              class="shrink-0 transition-transform duration-300 group-hover:rotate-12"
            >
              <circle cx="16" cy="16" r="13.5" stroke="#D4AF37" stroke-width="1.4" />
              <circle cx="16" cy="16" r="8.5" stroke="#C0C2C9" stroke-width="1" stroke-dasharray="3 2.5" />
              <circle cx="16" cy="16" r="3.2" fill="#E5C158" stroke="#B87333" stroke-width="1" />
            </svg>
            <span class="font-display text-xl font-bold tracking-wide text-[var(--accent-bright)] group-hover:text-[var(--accent-hover)] transition-colors">
              SakThai
            </span>
          </button>

          <!-- Zone 2: 5 Clean Single-Line Navigation Links -->
          <nav
            sakTabRail
            [sakTabKey]="activeTab()"
            aria-label="Primary studio navigation"
            class="sak-tab-rail hidden lg:flex items-center gap-7 text-sm font-medium h-full"
          >
            <span class="sak-nav-indicator" aria-hidden="true"></span>
            @for (item of navItems; track item.id) {
              <button
                type="button"
                data-sound="tab"
                [attr.data-tab-active]="activeTab() === item.id"
                (click)="navigateTo(item.id)"
                [class]="
                  activeTab() === item.id
                    ? 'py-2 whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer text-[var(--accent-bright)]'
                    : 'py-2 whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
                "
              >
                {{ item.label }}
              </button>
            }
          </nav>

          <!-- Zone 3: Guided Tour, Metallic Audio Toggle & Primary SakThai Engine Action -->
          <div class="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              data-sound="tab"
              (click)="openWelcomeTour()"
              title="Open Guided Welcome Tour & Instant Benchmark"
              class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-lg bg-[#101014] border border-[#2C2C34] text-[11px] font-mono text-[#C0C2C9] hover:text-[var(--accent-bright)] hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span class="hidden sm:inline">Tour</span>
              <span class="sm:hidden" aria-hidden="true">?</span>
            </button>

            <button
              type="button"
              data-sound="silent"
              data-audio-toggle="true"
              (click)="audio.toggle()"
              [attr.aria-pressed]="audio.enabled() && !audio.awaitingInteraction()"
              [attr.aria-label]="audio.enabled() && !audio.awaitingInteraction() ? 'Mute background music loop' : 'Play background music loop'"
              [title]="audio.enabled() && !audio.awaitingInteraction() ? 'Background Loop: ' + audio.trackTitle + ' (Click to mute)' : 'Background Loop: ' + audio.trackTitle + ' (Click to play)'"
              [class]="
                audio.enabled() && !audio.awaitingInteraction()
                  ? 'inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#12110E] border border-[#3B321C] text-[var(--accent-bright)] hover:border-[var(--accent)] transition-colors cursor-pointer shrink-0'
                  : 'inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#101014] border border-[#26262C] text-[#6E717C] hover:text-[#C0C2C9] hover:border-[#3A3A44] transition-colors cursor-pointer shrink-0'
              "
            >
              @if (audio.enabled() && !audio.awaitingInteraction()) {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                </svg>
              } @else {
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <line x1="22" y1="9" x2="16" y2="15"></line>
                  <line x1="16" y1="9" x2="22" y2="15"></line>
                </svg>
              }
            </button>

            <button
              type="button"
              data-sound="tab"
              (click)="navigateTo('engine')"
              class="gold-btn inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer max-w-[144px] sm:max-w-[200px]"
            >
              <span class="truncate">{{ engineActionLabel() }}</span>
            </button>
          </div>
        </div>

        <!-- Mobile & Tablet scrollable nav strip -->
        <div class="lg:hidden border-t border-[#1D1D22] px-3.5 overflow-x-auto">
          <div
            sakTabRail
            [sakTabKey]="activeTab()"
            class="sak-tab-rail flex items-center gap-5 min-h-[44px]"
          >
            <span class="sak-nav-indicator" aria-hidden="true"></span>
            @for (item of navItems; track item.id) {
              <button
                type="button"
                data-sound="tab"
                [attr.data-tab-active]="activeTab() === item.id"
                (click)="navigateTo(item.id)"
                [class]="
                  activeTab() === item.id
                    ? 'text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] py-2.5 transition-colors duration-200 cursor-pointer text-[var(--accent-bright)]'
                    : 'text-xs font-medium whitespace-nowrap shrink-0 min-h-[44px] py-2.5 transition-colors duration-200 cursor-pointer text-[#8E919B] hover:text-[#ECECEF]'
                "
              >
                {{ item.label }}
              </button>
            }
          </div>
        </div>
        <div class="metallic-hairline"></div>
      </header>

      <!-- Main Workspace -->
      <main class="flex-1 max-w-[1320px] w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10">
        @if (activeTab() === 'chat') {
          <app-sakthai-chat
            class="block sak-view-enter"
            (openTab)="navigateTo($event)"
            (openTour)="openWelcomeTour()"
          ></app-sakthai-chat>
        }

        @if (activeTab() === 'engine') {
          <app-sakthai-engine
            class="block sak-view-enter"
            (openTab)="navigateTo($event)"
          ></app-sakthai-engine>
        }

        @if (activeTab() === 'agentbench') {
          <app-house-of-sak-workbench
            class="block sak-view-enter"
            [hubModels]="hubModels()"
          ></app-house-of-sak-workbench>
        }

        @if (activeTab() === 'repositories') {
          <app-repositories
            class="block sak-view-enter"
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
          <section class="space-y-6 sak-view-enter">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#26262C]">
              <div>
                <p class="text-xs font-medium text-[var(--accent)]">
                  Powered Exclusively by Local SakThai GGUF Weights · Zero API Keys
                </p>
                <h1 class="font-display text-2xl sm:text-3xl font-semibold text-[#ECECEF] mt-1">
                  SakThai Studio Tools
                </h1>
              </div>

              <div
                sakTabRail
                [sakTabKey]="activeToolSub()"
                class="sak-tab-rail inline-flex flex-wrap items-center gap-1 p-1 bg-[#101014] border border-[#26262C] rounded-lg"
              >
                <span class="sak-tab-pill" aria-hidden="true"></span>
                @for (sub of toolSubItems; track sub.id) {
                  <button
                    type="button"
                    data-sound="tab"
                    [attr.data-tab-active]="activeToolSub() === sub.id"
                    (click)="selectToolSub(sub.id)"
                    [class]="
                      activeToolSub() === sub.id
                        ? 'px-3.5 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] transition-colors duration-200 cursor-pointer whitespace-nowrap'
                        : 'px-3.5 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] transition-colors duration-200 cursor-pointer whitespace-nowrap'
                    "
                  >
                    {{ sub.label }}
                  </button>
                }
              </div>
            </div>

            @if (activeToolSub() === 'documents') {
              <app-doc-analyzer
                class="block sak-view-enter"
                [incomingDoc]="docHandoff()"
                (clearIncoming)="docHandoff.set(null)"
              ></app-doc-analyzer>
            }

            @if (activeToolSub() === 'decisions') {
              <app-rubric-judge
                class="block sak-view-enter"
                [incomingSample]="decisionHandoff()"
                (clearIncoming)="decisionHandoff.set(null)"
              ></app-rubric-judge>
            }

            @if (activeToolSub() === 'reasoning') {
              <app-deep-reasoner
                class="block sak-view-enter"
                [incomingContext]="reasonHandoff()"
                (clearIncoming)="reasonHandoff.set(null)"
              ></app-deep-reasoner>
            }

            @if (activeToolSub() === 'layers') {
              <app-layer-studio class="block sak-view-enter"></app-layer-studio>
            }
          </section>
        }
      </main>

      <!-- Quiet Editorial Metallic Footer -->
      <footer class="bg-[#09090B] mt-16">
        <div class="metallic-hairline"></div>
        <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8E919B]">
          <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span class="font-display font-semibold text-[var(--accent-bright)]">SakThai</span>
            <span class="text-[#4A4B54]" aria-hidden="true">·</span>
            <button
              type="button"
              (click)="navigateTo('agentbench')"
              class="text-[#B5B7C0] hover:text-[var(--accent-bright)] transition-colors cursor-pointer"
            >
              Dream · Hope · Care · Joy · Trust · Growth
            </button>
            <span class="text-[#4A4B54]" aria-hidden="true">·</span>
            <a
              [href]="'https://huggingface.co/' + encodedAuthor()"
              target="_blank"
              rel="noopener noreferrer"
              class="text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] underline underline-offset-2"
            >
              huggingface.co/{{ authorHandle() }}
            </a>
          </div>
          <div class="flex items-center gap-4 shrink-0">
            <span class="font-mono text-[11px] text-[#9EA0AA]">Zero API Keys · Local llama.cpp</span>
            <button
              type="button"
              (click)="copyVisitLink()"
              class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#121216] border border-[#2C2C34] hover:border-[var(--accent)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {{ visitLinkCopied() ? 'Link Copied' : 'Share Visit Link' }}
            </button>
          </div>
        </div>
      </footer>

      <!-- Guided First-Visit Welcome Tour Modal -->
      <app-welcome-tour-modal
        [open]="tourOpen()"
        (closed)="closeWelcomeTour()"
        (navigate)="navigateTo($event)"
      ></app-welcome-tour-modal>
    </div>
  `,
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly api = inject(StudioApiService);
  readonly audio = inject(MetallicAudioService);
  private profileController: AbortController | null = null;
  private detachAudioFeedback: (() => void) | null = null;

  readonly navItems = NAV_ITEMS;
  readonly toolSubItems = TOOL_SUB_ITEMS;

  readonly activeTab = signal<StudioTab>("chat");
  readonly activeToolSub = signal<ToolSubTab>("documents");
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
  readonly tourOpen = signal<boolean>(this.readInitialTourOpen());

  readonly engineActionLabel = computed(() => {
    const active = this.api.activeSakthaiModel();
    if (active) return `${active.parameters} ${active.quantization} Active`;
    if (this.api.hasDownloadingModel()) return "Downloading SakThai...";
    return "Download SakThai";
  });

  ngOnInit(): void {
    this.detachAudioFeedback = this.audio.installGlobalButtonFeedback();
    void this.api.refreshRuntimeStatus();
    void this.loadHubProfile(this.authorHandle(), false);
  }

  ngOnDestroy(): void {
    this.profileController?.abort();
    this.detachAudioFeedback?.();
  }

  encodedAuthor(): string {
    return encodeURIComponent(this.authorHandle());
  }

  private readInitialTourOpen(): boolean {
    try {
      return localStorage.getItem(WELCOME_TOUR_KEY) !== "seen";
    } catch {
      return false;
    }
  }

  openWelcomeTour(): void {
    this.tourOpen.set(true);
  }

  closeWelcomeTour(): void {
    this.tourOpen.set(false);
    try {
      localStorage.setItem(WELCOME_TOUR_KEY, "seen");
    } catch {
      // Ignore storage restrictions
    }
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

  selectToolSub(sub: ToolSubTab) {
    if (this.activeToolSub() === sub) return;
    this.audio.playTabSwitch();
    runViewTransition(() => {
      this.activeToolSub.set(sub);
    });
  }

  navigateTo(tab: StudioTab) {
    this.audio.playTabSwitch();
    runViewTransition(() => {
      if (tab === "documents" || tab === "decisions" || tab === "reasoning" || tab === "layers") {
        this.activeToolSub.set(tab);
        this.activeTab.set("tools");
      } else {
        this.activeTab.set(tab);
      }
    });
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
      runViewTransition(() => {
        this.docHandoff.set(event.payload);
        this.activeToolSub.set("documents");
        this.activeTab.set("tools");
      });
    } else if (event.tab === "decisions") {
      runViewTransition(() => {
        this.decisionHandoff.set(event.payload);
        this.activeToolSub.set("decisions");
        this.activeTab.set("tools");
      });
    } else if (event.tab === "reasoning") {
      runViewTransition(() => {
        this.reasonHandoff.set(event.payload);
        this.activeToolSub.set("reasoning");
        this.activeTab.set("tools");
      });
    } else {
      this.navigateTo(event.tab);
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}
