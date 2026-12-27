import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { StudioApiService } from "./services/studio-api.service";
import { RepositoriesComponent } from "./components/repositories.component";
import { HouseOfSakWorkbenchComponent } from "./components/house-of-sak-workbench.component";
import { LayerStudioComponent } from "./components/layer-studio.component";
import { DocAnalyzerComponent } from "./components/doc-analyzer.component";
import { RubricJudgeComponent } from "./components/rubric-judge.component";
import { DeepReasonerComponent } from "./components/deep-reasoner.component";
import type { HfProfileData, StudioTab } from "../types/studio";

type PaletteEmphasis = "gold" | "silver" | "copper";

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
  { id: "repositories", label: "Repositories" },
  { id: "agentbench", label: "Agent Bench" },
  { id: "layers", label: "Layer Studio" },
  { id: "documents", label: "Doc Analyzer" },
  { id: "decisions", label: "Rubric Judge" },
  { id: "reasoning", label: "Deep Reasoner" },
];

@Component({
  selector: "app-root",
  standalone: true,
  imports: [
    CommonModule,
    RepositoriesComponent,
    HouseOfSakWorkbenchComponent,
    LayerStudioComponent,
    DocAnalyzerComponent,
    RubricJudgeComponent,
    DeepReasonerComponent,
  ],
  template: `
    <div class="min-h-screen flex flex-col bg-[#070708] text-[#ECECEF]">
      <!-- Top Bar — Brand, Single-Line Nav, Palette Emphasis Switcher & Hugging Face CTA -->
      <header class="sticky top-0 z-40 bg-[#070708]/95 backdrop-blur-xs border-b border-[#26262C]">
        <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <!-- Brand Wordmark -->
          <button
            type="button"
            (click)="activeTab.set('repositories')"
            class="font-display text-xl font-bold tracking-wide text-[var(--accent-bright)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            SakThai
          </button>

          <!-- Primary Studio Navigation -->
          <nav
            aria-label="Primary studio navigation"
            class="hidden lg:flex items-center gap-6 text-sm font-medium"
          >
            @for (item of navItems; track item.id) {
              <button
                type="button"
                (click)="activeTab.set(item.id)"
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

          <!-- Palette Emphasis Switcher + Hugging Face Action -->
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

            <a
              [href]="'https://huggingface.co/' + encodedAuthor()"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Hugging Face ↗</span>
            </a>
          </div>
        </div>

        <!-- Mobile & Tablet scrollable nav strip -->
        <div class="lg:hidden border-t border-[#1D1D22] px-4 overflow-x-auto">
          <div class="flex items-center gap-5 h-11">
            @for (item of navItems; track item.id) {
              <button
                type="button"
                (click)="activeTab.set(item.id)"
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
        @if (activeTab() === 'repositories') {
          <app-repositories
            [hubData]="hubData()"
            [loading]="loadingHub()"
            [error]="hubError()"
            [authorHandle]="authorHandle()"
            (changeAuthor)="handleAuthorChange($event)"
            (refresh)="loadHubProfile(authorHandle(), true)"
            (sendToTool)="handleSendToTool($event)"
            (openTab)="activeTab.set($event)"
          ></app-repositories>
        }

        @if (activeTab() === 'agentbench') {
          <app-house-of-sak-workbench [hubModels]="hubModels()"></app-house-of-sak-workbench>
        }

        @if (activeTab() === 'layers') {
          <app-layer-studio></app-layer-studio>
        }

        @if (activeTab() === 'documents') {
          <app-doc-analyzer
            [incomingDoc]="docHandoff()"
            (clearIncoming)="docHandoff.set(null)"
          ></app-doc-analyzer>
        }

        @if (activeTab() === 'decisions') {
          <app-rubric-judge
            [incomingSample]="decisionHandoff()"
            (clearIncoming)="decisionHandoff.set(null)"
          ></app-rubric-judge>
        }

        @if (activeTab() === 'reasoning') {
          <app-deep-reasoner
            [incomingContext]="reasonHandoff()"
            (clearIncoming)="reasonHandoff.set(null)"
          ></app-deep-reasoner>
        }
      </main>

      <!-- Quiet Editorial Footer -->
      <footer class="border-t border-[#26262C] bg-[#0B0B0D] mt-16">
        <div class="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7D808A]">
          <p>
            SakThai · 1 Human. 7 AI Tools. · Live open-source repository workbench for
            <a
              [href]="'https://huggingface.co/' + encodedAuthor()"
              target="_blank"
              rel="noopener noreferrer"
              class="text-[var(--accent)] hover:text-[var(--accent-bright)] underline underline-offset-2"
            >
              huggingface.co/{{ authorHandle() }}
            </a>
          </p>
          <p class="text-[var(--accent-secondary)]">SakThai Context · House of Sak</p>
        </div>
      </footer>
    </div>
  `,
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly api = inject(StudioApiService);
  private profileController: AbortController | null = null;

  readonly navItems = NAV_ITEMS;
  readonly paletteOptions = PALETTE_OPTIONS;

  readonly activeTab = signal<StudioTab>("repositories");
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
    this.loadHubProfile(this.authorHandle(), false);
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

  handleAuthorChange(next: string) {
    this.authorHandle.set(next);
    this.loadHubProfile(next, false);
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
    if (event.tab === "documents") this.docHandoff.set(event.payload);
    if (event.tab === "decisions") this.decisionHandoff.set(event.payload);
    if (event.tab === "reasoning") this.reasonHandoff.set(event.payload);
    this.activeTab.set(event.tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}
