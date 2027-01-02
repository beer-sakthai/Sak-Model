import { Component, HostListener, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject, signal, computed } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MarkdownPipe } from "../utils/markdown.pipe";
import { formatDate, formatNumber } from "../utils/formatters";
import { resolveAssetUrl } from "../utils/asset-url";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";
import { runViewTransition } from "../utils/view-transition";
import { ModelBenchmarkComponent } from "./model-benchmark.component";
import type { HfProfileData, HfRepo, RepoKind, SemanticMatchResult, StudioTab } from "../../types/studio";

@Component({
  selector: "app-repositories",
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe, ModelBenchmarkComponent, SlidingTabIndicatorDirective],
  template: `
    <div class="space-y-8">
      <!-- SakThai Editorial Hero Banner -->
      <section class="relative atelier-panel rounded-2xl overflow-hidden">
        <div class="grid grid-cols-1 lg:grid-cols-12">
          <div class="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div class="space-y-4">
              <p class="text-[11px] font-mono tracking-[0.18em] uppercase text-[var(--accent-secondary)]">
                1 Human · 7 AI Tools · Live Hugging Face Workbench
              </p>
              <h1 class="font-display text-3xl sm:text-4xl font-semibold text-[var(--accent-bright)] tracking-tight leading-tight">
                {{ hubData?.profile?.fullname || 'Nanthasit Burankum' }}
              </h1>
              <p class="text-sm sm:text-base text-[#B5B7C0] leading-relaxed max-w-2xl">
                {{
                  hubData?.profile?.bio ||
                    'AI fine-tuning specialist building SakThai Context tool-calling LLMs and the House of Sak open agent ecosystem.'
                }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <button
                type="button"
                (click)="openTab.emit('agentbench')"
                class="gold-btn inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer"
              >
                <span>House of Sak Agent Bench</span>
              </button>
              <button
                type="button"
                (click)="setViewMode('benchmarks')"
                class="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <span>Hub Model Benchmarks</span>
              </button>
              <button
                type="button"
                (click)="openTab.emit('layers')"
                class="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <span>Layer Studio</span>
              </button>
            </div>
          </div>

          <div class="lg:col-span-5 relative min-h-[220px] sm:min-h-[260px] border-t lg:border-t-0 lg:border-l border-[#26262C]">
            <img
              [src]="royalCrestSrc"
              alt="SakThai gilded obsidian emblem"
              class="w-full h-full object-cover"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-[#070708]/85 via-transparent to-transparent"></div>
            <div class="absolute bottom-4 left-5 right-5 flex items-end justify-between text-xs">
              <div>
                <p class="font-medium text-[var(--accent-bright)]">SakThai Context · House of Sak</p>
                <p class="text-[#B5B7C0] font-mono">huggingface.co/{{ authorHandle }}</p>
              </div>
              @if (hubData?.syncedAt) {
                <span class="font-mono text-[11px] text-[#9EA0AA]">
                  Synced {{ fmtDate(hubData?.syncedAt ?? null) }}
                </span>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- Hub Control Bar & Mode Switcher -->
      <section class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          sakTabRail
          [sakTabKey]="viewMode()"
          class="sak-tab-rail inline-flex items-center gap-1 p-1 bg-[#0F0F12] border border-[#26262C] rounded-lg w-fit"
        >
          <span class="sak-tab-pill" aria-hidden="true"></span>
          <button
            type="button"
            (click)="setViewMode('catalog')"
            [attr.data-tab-active]="viewMode() === 'catalog' ? 'true' : null"
            [class]="
              viewMode() === 'catalog'
                ? 'relative z-10 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer text-[var(--accent-bright)]'
                : 'relative z-10 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
            "
          >
            Repository Catalog ({{ hubData?.stats?.totalRepos ?? 0 }})
          </button>
          <button
            type="button"
            (click)="setViewMode('benchmarks')"
            [attr.data-tab-active]="viewMode() === 'benchmarks' ? 'true' : null"
            [class]="
              viewMode() === 'benchmarks'
                ? 'relative z-10 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer text-[var(--accent-bright)]'
                : 'relative z-10 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
            "
          >
            Model Benchmarks
          </button>
        </div>

        <form (ngSubmit)="handleAuthorSubmit()" class="flex items-center gap-2">
          <input
            type="text"
            [(ngModel)]="handleInput"
            name="handleInput"
            placeholder="Hugging Face username"
            class="w-48 sm:w-56 px-3 py-2 text-xs bg-[#0F0F12] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            Load Hub
          </button>
          <button
            type="button"
            (click)="refresh.emit()"
            [disabled]="loading"
            class="px-3 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {{ loading ? 'Syncing...' : 'Refresh' }}
          </button>
        </form>
      </section>

      @if (error) {
        <div class="p-4 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-xl">
          Notice: {{ error }}
        </div>
      }

      <!-- KPI Strip -->
      <section class="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div class="atelier-panel atelier-card-gold sak-stagger-item rounded-xl p-5" style="--stagger-index: 0">
          <p class="text-xs text-[#8E919B]">Models</p>
          <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
            {{ hubData?.stats?.models ?? 0 }}
          </p>
        </div>
        <div class="atelier-panel atelier-card-silver sak-stagger-item rounded-xl p-5" style="--stagger-index: 1">
          <p class="text-xs text-[#8E919B]">Datasets</p>
          <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
            {{ hubData?.stats?.datasets ?? 0 }}
          </p>
        </div>
        <div class="atelier-panel atelier-card-silver sak-stagger-item rounded-xl p-5" style="--stagger-index: 2">
          <p class="text-xs text-[#8E919B]">Spaces</p>
          <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
            {{ hubData?.stats?.spaces ?? 0 }}
          </p>
        </div>
        <div class="atelier-panel atelier-card-gold sak-stagger-item rounded-xl p-5" style="--stagger-index: 3">
          <p class="text-xs text-[#8E919B]">Total Downloads</p>
          <p class="font-mono text-2xl font-semibold text-[var(--accent-bright)] tabular-nums mt-1">
            {{ fmtNum(hubData?.stats?.totalDownloads ?? 0) }}
          </p>
        </div>
        <div class="atelier-panel atelier-card-copper sak-stagger-item rounded-xl p-5 col-span-2 md:col-span-1" style="--stagger-index: 4">
          <p class="text-xs text-[#8E919B]">Total Likes</p>
          <p class="font-mono text-2xl font-semibold text-[#ECECEF] tabular-nums mt-1">
            {{ fmtNum(hubData?.stats?.totalLikes ?? 0) }}
          </p>
        </div>
      </section>

      <!-- Mode: Benchmarks -->
      @if (viewMode() === 'benchmarks') {
        <app-model-benchmark
          class="block sak-view-enter"
          [hubModels]="modelRepos()"
          [initialPinnedModelId]="pinnedBenchmarkModelId()"
          (clearPinnedModel)="pinnedBenchmarkModelId.set(null)"
        ></app-model-benchmark>
      } @else {
        <!-- Mode: Repository Catalog -->
        <div class="space-y-8 sak-view-enter">
        <!-- Bilingual Local Semantic Search (SakThai Vectorizer) -->
        <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-[#ECECEF]">
                Bilingual Semantic Search
              </h2>
              <p class="text-xs text-[#8E919B] mt-0.5">
                Rank repositories by cosine similarity using the local SakThai Bilingual Vectorizer (zero external API keys).
              </p>
            </div>
            @if (semanticMeta(); as meta) {
              <p class="text-xs font-mono text-[var(--accent-bright)] tabular-nums">
                {{ meta.dimensions }}d · {{ meta.cachedCount }} cached · {{ meta.embeddedCount }} fresh
              </p>
            }
          </div>

          <form (ngSubmit)="handleSemanticSearch()" class="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              [(ngModel)]="semanticQuery"
              name="semanticQuery"
              placeholder="e.g. compact 3B Thai tool-calling Qwen model for edge GGUF inference"
              class="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              [disabled]="semanticLoading() || !semanticQuery.trim()"
              class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {{ semanticLoading() ? 'Ranking...' : 'Rank Matches' }}
            </button>
            @if (semanticScores()) {
              <button
                type="button"
                (click)="clearSemanticSearch()"
                class="px-3.5 py-2.5 text-xs font-medium text-[#B5B7C0] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:text-[#ECECEF] cursor-pointer shrink-0"
              >
                Clear
              </button>
            }
          </form>

          <div class="flex flex-wrap items-center gap-3 text-xs text-[#7D808A]">
            <span>Quick queries:</span>
            @for (q of semanticPresets; track q) {
              <button
                type="button"
                (click)="applySemanticPreset(q)"
                class="text-[#B5B7C0] hover:text-[var(--accent-bright)] underline underline-offset-2 decoration-[#3A3A44] cursor-pointer"
              >
                {{ q }}
              </button>
            }
          </div>

          @if (semanticError()) {
            <div class="p-3 text-xs text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
              Notice: {{ semanticError() }}
            </div>
          }
        </section>

        <!-- Filters & Repository Table -->
        <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
          <div class="p-4 sm:px-6 border-b border-[#26262C] flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              @for (k of ['all', 'model', 'dataset', 'space']; track k) {
                <button
                  type="button"
                  (click)="kindFilter.set($any(k))"
                  [class]="
                    kindFilter() === k
                      ? 'px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer bg-[#232329] text-[var(--accent-bright)]'
                      : 'px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
                  "
                >
                  {{ k === 'all' ? 'All Kinds' : k + 's' }}
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <select
                [ngModel]="familyFilter()"
                (ngModelChange)="familyFilter.set($event)"
                name="familyFilter"
                class="px-3 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
              >
                <option value="all">All Collections</option>
                @for (fam of families(); track fam) {
                  <option [value]="fam">{{ fam }}</option>
                }
              </select>

              <input
                type="text"
                [ngModel]="keyword()"
                (ngModelChange)="keyword.set($event)"
                name="keywordFilter"
                placeholder="Filter by name or tag..."
                class="w-44 sm:w-52 px-3 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          @if (loading && repos().length === 0) {
            <div class="p-10 text-sm text-[#9EA0AA]">
              Syncing live repositories from Hugging Face Hub...
            </div>
          } @else if (filteredRepos().length === 0) {
            <div class="p-12 text-center space-y-3">
              <p class="text-sm font-medium text-[#ECECEF]">No matching repositories found</p>
              <p class="text-xs text-[#7D808A]">
                Clear active filters or sync directly with Hugging Face Hub.
              </p>
              <button
                type="button"
                (click)="resetFilters()"
                class="px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-[#26262C] bg-[#141418] text-xs font-medium text-[#8E919B]">
                    <th class="py-3 px-6">Repository</th>
                    <th class="py-3 px-4">Collection &amp; Pipeline</th>
                    @if (semanticScores()) {
                      <th class="py-3 px-4 text-right">Match</th>
                    }
                    <th class="py-3 px-4 text-right">Downloads</th>
                    <th class="py-3 px-4 text-right">Likes</th>
                    <th class="py-3 px-4 text-right">Updated</th>
                    <th class="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#1D1D22] text-sm">
                  @for (repo of filteredRepos(); track repo.kind + '-' + repo.id) {
                    <tr
                      (click)="handleInspectRepo(repo)"
                      class="hover:bg-[#16161A] transition-colors cursor-pointer"
                    >
                      <td class="py-3.5 px-6">
                        <div class="font-medium text-[#ECECEF]">{{ repo.shortName }}</div>
                        <div class="text-xs text-[#7D808A] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span class="capitalize text-[#C87D4B]">{{ repo.kind }}</span>
                          <span>·</span>
                          <span>{{ repo.libraryName }}</span>
                          @for (t of repo.tags.slice(0, 2); track t) {
                            <span>·</span>
                            <span>{{ t }}</span>
                          }
                        </div>
                      </td>
                      <td class="py-3.5 px-4 text-xs text-[#B5B7C0]">
                        <div>{{ repo.family }}</div>
                        <div class="text-[#7D808A] mt-0.5">{{ repo.pipelineTag }}</div>
                      </td>
                      @if (semanticScores(); as scoreMap) {
                        <td class="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                          @if (scoreMap[repo.id] !== undefined) {
                            <span
                              [class]="
                                scoreMap[repo.id] >= 0.65
                                  ? 'font-semibold text-[var(--accent-bright)]'
                                  : 'text-[#B5B7C0]'
                              "
                            >
                              {{ (scoreMap[repo.id] * 100).toFixed(1) }}%
                            </span>
                          } @else {
                            <span>—</span>
                          }
                        </td>
                      }
                      <td class="py-3.5 px-4 text-right font-mono text-xs text-[#ECECEF] tabular-nums">
                        {{ fmtNum(repo.downloads) }}
                      </td>
                      <td class="py-3.5 px-4 text-right font-mono text-xs text-[#B5B7C0] tabular-nums">
                        {{ fmtNum(repo.likes) }}
                      </td>
                      <td class="py-3.5 px-4 text-right font-mono text-xs text-[#7D808A] tabular-nums whitespace-nowrap">
                        {{ fmtDate(repo.lastModified) }}
                      </td>
                      <td
                        class="py-3.5 px-6 text-right"
                        (click)="$event.stopPropagation()"
                      >
                        <div class="inline-flex items-center justify-end gap-3">
                          @if (repo.kind === 'model') {
                            <button
                              type="button"
                              (click)="compareModel(repo.id)"
                              class="text-xs font-medium text-[var(--accent-secondary)] hover:text-[var(--accent-bright)] whitespace-nowrap cursor-pointer"
                            >
                              Compare
                            </button>
                          }
                          <button
                            type="button"
                            (click)="handleInspectRepo(repo)"
                            class="text-xs font-medium text-[var(--accent-bright)] hover:text-[var(--accent-hover)] whitespace-nowrap cursor-pointer"
                          >
                            Inspect
                          </button>
                          <a
                            [href]="repo.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-xs text-[#7D808A] hover:text-[#ECECEF] transition-colors"
                          >
                            ↗
                          </a>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
        </div>
      }

      <!-- Slide-over Live Model Card Inspector Modal -->
      @if (selectedRepo(); as repo) {
        <div
          role="dialog"
          aria-modal="true"
          class="sak-modal-backdrop fixed inset-0 z-50 bg-[#070708]/80 backdrop-blur-[2px] flex justify-end"
          (click)="selectedRepo.set(null)"
        >
          <div
            class="sak-modal-surface w-full max-w-2xl bg-[#0F0F12] h-full border-l border-[#26262C] flex flex-col shadow-2xl"
            (click)="$event.stopPropagation()"
          >
            <div class="px-6 py-5 border-b border-[#26262C] flex items-start justify-between gap-4">
              <div>
                <p class="text-xs text-[#C87D4B]">
                  {{ repo.kind.toUpperCase() }} · {{ repo.family }} · {{ repo.libraryName }}
                </p>
                <h3 class="text-xl font-semibold text-[var(--accent-bright)] mt-1 break-all">
                  {{ repo.id }}
                </h3>
              </div>
              <button
                type="button"
                (click)="selectedRepo.set(null)"
                aria-label="Close repository card"
                class="px-2.5 py-1 text-sm text-[#9EA0AA] hover:text-[#ECECEF] rounded-lg hover:bg-[#16161A] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div class="px-6 py-3 bg-[#141418] border-b border-[#26262C] flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="handoffCard('documents', repo)"
                  class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  Analyze Card
                </button>
                <button
                  type="button"
                  (click)="handoffCard('decisions', repo)"
                  class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  Score Readiness
                </button>
                <button
                  type="button"
                  (click)="handoffCard('reasoning', repo)"
                  class="px-3 py-1.5 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  Deep Reasoner
                </button>
              </div>
              <a
                [href]="repo.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-bright)] hover:text-[var(--accent-hover)]"
              >
                <span>Open on Hub ↗</span>
              </a>
            </div>

            <div class="flex-1 overflow-y-auto px-6 py-6">
              @if (readmeLoading()) {
                <div class="text-sm text-[#9EA0AA] py-8">
                  Fetching live README.md from Hugging Face...
                </div>
              } @else if (readmeError()) {
                <div class="p-4 bg-[#16161A] border border-[#2C2C33] rounded-lg text-sm text-[#B5B7C0] space-y-2">
                  <p class="font-medium text-[#D68E5C]">README Card Unavailable</p>
                  <p>{{ readmeError() }}</p>
                </div>
              } @else if (readmeMarkdown()) {
                <div class="prose-atelier" [innerHTML]="readmeMarkdown() | markdown"></div>
              } @else {
                <p class="text-sm text-[#7D808A]">This repository has an empty README.md.</p>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class RepositoriesComponent implements OnChanges {
  private readonly api = inject(StudioApiService);
  readonly royalCrestSrc = resolveAssetUrl("/src/assets/images/sakthai_royal_crest_1798335596796.jpg");

  @Input() hubData: HfProfileData | null = null;
  @Input() loading = false;
  @Input() error: string | null = null;
  @Input() authorHandle = "Nanthasit";

  @Output() changeAuthor = new EventEmitter<string>();
  @Output() refresh = new EventEmitter<void>();
  @Output() sendToTool = new EventEmitter<{ tab: StudioTab; payload: { title: string; content: string } }>();
  @Output() openTab = new EventEmitter<StudioTab>();

  private readonly hubDataSignal = signal<HfProfileData | null>(null);

  handleInput = "Nanthasit";
  readonly viewMode = signal<"catalog" | "benchmarks">("catalog");
  readonly pinnedBenchmarkModelId = signal<string | null>(null);

  readonly kindFilter = signal<"all" | RepoKind>("all");
  readonly familyFilter = signal<string>("all");
  readonly keyword = signal<string>("");

  semanticQuery = "";
  readonly semanticPresets = [
    "SakThai 0.5B GGUF",
    "Qwen2.5 3B tool-calling",
    "House of Sak",
    "sakthai-combined dataset",
  ];
  readonly semanticScores = signal<Record<string, number> | null>(null);
  readonly semanticMeta = signal<{ dimensions: number; cachedCount: number; embeddedCount: number } | null>(null);
  readonly semanticLoading = signal(false);
  readonly semanticError = signal<string | null>(null);

  readonly selectedRepo = signal<HfRepo | null>(null);
  readonly readmeMarkdown = signal<string | null>(null);
  readonly readmeLoading = signal(false);
  readonly readmeError = signal<string | null>(null);

  readonly repos = computed(() => this.hubDataSignal()?.repos ?? []);
  readonly modelRepos = computed(() => this.repos().filter((r) => r.kind === "model"));
  readonly families = computed(() => {
    const set = new Set<string>();
    for (const r of this.repos()) set.add(r.family);
    return Array.from(set).sort();
  });

  readonly filteredRepos = computed(() => {
    const kind = this.kindFilter();
    const fam = this.familyFilter();
    const kw = this.keyword().trim().toLowerCase();
    const scores = this.semanticScores();

    const list = this.repos().filter((r) => {
      if (kind !== "all" && r.kind !== kind) return false;
      if (fam !== "all" && r.family !== fam) return false;
      if (kw) {
        const hay = `${r.id} ${r.shortName} ${r.family} ${r.pipelineTag} ${r.libraryName} ${r.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    if (scores) {
      return [...list].sort((a, b) => (scores[b.id] ?? -1) - (scores[a.id] ?? -1));
    }
    return list;
  });

  fmtNum = formatNumber;
  fmtDate = formatDate;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["hubData"]) {
      this.hubDataSignal.set(this.hubData);
    }
    if (changes["authorHandle"]) {
      this.handleInput = this.authorHandle;
    }
  }

  async handleInspectRepo(repo: HfRepo) {
    this.selectedRepo.set(repo);
    this.readmeMarkdown.set(null);
    this.readmeError.set(null);
    this.readmeLoading.set(true);
    try {
      const data = await this.api.getHubReadme(repo.kind, repo.id);
      this.readmeMarkdown.set(data.markdown || "");
    } catch (err) {
      this.readmeError.set(
        err instanceof Error ? err.message : "Network error while loading README.md from Hugging Face."
      );
    } finally {
      this.readmeLoading.set(false);
    }
  }

  applySemanticPreset(preset: string) {
    this.semanticQuery = preset;
    void this.handleSemanticSearch();
  }

  async handleSemanticSearch() {
    if (!this.semanticQuery.trim()) return;
    const list = this.repos();
    if (list.length === 0) {
      this.semanticError.set("No repositories loaded yet to rank.");
      return;
    }

    this.semanticLoading.set(true);
    this.semanticError.set(null);
    try {
      const items = list.slice(0, 80).map((r) => ({
        id: r.id,
        title: r.shortName,
        text: `${r.kind} in ${r.family}. Pipeline: ${r.pipelineTag}. Library: ${r.libraryName}. Tags: ${r.tags.join(", ")}.`,
      }));
      const data = await this.api.semanticSearch({
        query: this.semanticQuery.trim(),
        items,
      });

      const map: Record<string, number> = {};
      for (const row of (data.results ?? []) as SemanticMatchResult[]) {
        map[row.id] = row.similarity;
      }
      this.semanticScores.set(map);
      this.semanticMeta.set({
        dimensions: data.dimensions,
        cachedCount: data.cachedCount,
        embeddedCount: data.embeddedCount,
      });
    } catch (err) {
      this.semanticError.set(
        err instanceof Error ? err.message : "Network error contacting semantic search service."
      );
    } finally {
      this.semanticLoading.set(false);
    }
  }

  clearSemanticSearch() {
    this.semanticQuery = "";
    this.semanticScores.set(null);
    this.semanticMeta.set(null);
    this.semanticError.set(null);
  }

  resetFilters() {
    this.kindFilter.set("all");
    this.familyFilter.set("all");
    this.keyword.set("");
    this.clearSemanticSearch();
  }

  handleAuthorSubmit() {
    const cleaned = this.handleInput
      .trim()
      .replace(/^https?:\/\/huggingface\.co\//i, "")
      .replace(/\/.*$/, "");
    if (cleaned) {
      this.resetFilters();
      this.changeAuthor.emit(cleaned);
    }
  }

  @HostListener("document:keydown.escape")
  onEscapeKey() {
    if (this.selectedRepo()) {
      this.selectedRepo.set(null);
    }
  }

  setViewMode(mode: "catalog" | "benchmarks") {
    if (this.viewMode() === mode) return;
    runViewTransition(() => {
      this.viewMode.set(mode);
    });
  }

  compareModel(id: string) {
    this.pinnedBenchmarkModelId.set(id);
    this.setViewMode("benchmarks");
  }

  handoffCard(tab: StudioTab, repo: HfRepo) {
    const md = this.readmeMarkdown();
    const content =
      tab === "reasoning"
        ? `Active Hugging Face repo: ${repo.id} (${repo.kind}, ${repo.libraryName}, pipeline: ${repo.pipelineTag}, tags: ${repo.tags.join(", ")}).\n\n${(md || "").slice(0, 6000)}`
        : md || `Repository: ${repo.id}\nType: ${repo.kind}\nFamily: ${repo.family}\nLibrary: ${repo.libraryName}\nTags: ${repo.tags.join(", ")}`;
    this.selectedRepo.set(null);
    this.sendToTool.emit({ tab, payload: { title: repo.id, content } });
  }
}
