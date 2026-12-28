import { CommonModule } from "@angular/common";
import { Component, EventEmitter, OnInit, Output, computed, inject, signal } from "@angular/core";
import { StudioApiService } from "../services/studio-api.service";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { formatBytes } from "../utils/formatters";
import { SakthaiSizeMatrixComponent } from "./sakthai-size-matrix.component";
import type { SakthaiModelRuntimeEntry, StudioTab } from "../../types/studio";

@Component({
  selector: "app-sakthai-engine",
  standalone: true,
  imports: [CommonModule, SakthaiSizeMatrixComponent],
  template: `
    <section class="space-y-8">
      <!-- Architectural Model Engine Banner -->
      <div class="atelier-panel rounded-2xl overflow-hidden">
        <div class="grid grid-cols-1 lg:grid-cols-12">
          <div class="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div class="space-y-2.5">
              <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
                Local GGUF Runtime · Official Nanthasit/sakthai-* Allowlist · Zero Keys
              </p>
              <h1 class="font-display text-3xl sm:text-4xl font-semibold text-[#ECECEF] text-balance">
                SakThai <span class="text-[var(--accent-bright)]">Model Engine</span>
              </h1>
              <p class="text-sm sm:text-[15px] text-[#B5B7C0] leading-relaxed max-w-2xl">
                Download verified SakThai GGUF weights directly from Hugging Face and execute every chat,
                benchmark, and analysis tool locally on this server with zero external API keys.
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3 shrink-0">
              @if (status()?.activeModelId) {
                <button
                  type="button"
                  (click)="openTab.emit('chat')"
                  class="gold-btn px-4 py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap"
                >
                  Open SakThai Chat
                </button>
                <button
                  type="button"
                  (click)="handleUnload()"
                  [disabled]="busyAction() !== null"
                  class="px-4 py-2.5 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent-secondary)] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  Unload Active Model
                </button>
              }
              <button
                type="button"
                (click)="api.refreshRuntimeStatus()"
                [disabled]="api.runtimeLoading()"
                class="px-4 py-2.5 text-xs font-medium text-[#C0C2C9] bg-[#0D0D10] border border-[#26262C] hover:text-[#ECECEF] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {{ api.runtimeLoading() ? 'Syncing...' : 'Refresh Engine' }}
              </button>
            </div>
          </div>

          <div class="lg:col-span-5 relative min-h-[190px] sm:min-h-[220px] border-t lg:border-t-0 lg:border-l border-[#26262C] bg-[#070708]">
            <img
              src="/src/assets/images/sakthai_architecture_visual_1798460946397.jpg"
              alt="SakThai local llama.cpp engine architecture visual in gold, silver, and copper"
              class="w-full h-full object-cover opacity-85"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-[#070708]/90 via-[#070708]/25 to-transparent"></div>
            <div class="absolute bottom-4 left-5 right-5 flex items-end justify-between text-xs font-mono">
              <span class="text-[var(--accent-bright)]">node-llama-cpp · Local CPU</span>
              <span class="text-[#C0C2C9]">Atomic .part → .gguf</span>
            </div>
          </div>
        </div>
      </div>

      @if (actionError() || api.runtimeError()) {
        <div class="p-4 rounded-xl bg-[#1A130D] border border-[var(--accent-secondary)] text-sm text-[#ECECEF] flex items-center justify-between gap-4">
          <span>{{ actionError() || api.runtimeError() }}</span>
          <button
            type="button"
            (click)="actionError.set(null)"
            class="text-xs text-[var(--accent)] hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      }

      <!-- 4-Column Tri-Metal Runtime Telemetry Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="atelier-panel atelier-card-gold p-5 rounded-xl space-y-1.5">
          <p class="text-xs text-[#8E919B]">Active SakThai Runtime</p>
          <p class="text-base font-semibold text-[var(--accent-bright)] truncate">
            {{ status()?.activeModelName || 'None loaded' }}
          </p>
          <p class="text-xs font-mono text-[#7D808A] truncate">
            {{ status()?.activeRepoId || 'Download a SakThai GGUF below' }}
          </p>
        </div>

        <div class="atelier-panel atelier-card-silver p-5 rounded-xl space-y-1.5">
          <p class="text-xs text-[#8E919B]">Downloaded Weights</p>
          <p class="text-2xl font-mono font-semibold text-[#ECECEF] tabular-nums">
            {{ downloadedCount() }} / {{ models().length }}
          </p>
          <p class="text-xs font-mono text-[#7D808A] tabular-nums">
            {{ formatBytes(totalLocalBytes()) }} on disk
          </p>
        </div>

        <div class="atelier-panel atelier-card-silver p-5 rounded-xl space-y-1.5">
          <p class="text-xs text-[#8E919B]">Server Memory</p>
          <p class="text-2xl font-mono font-semibold text-[#ECECEF] tabular-nums">
            {{ status()?.system?.freeMemGb ?? '—' }} GB
          </p>
          <p class="text-xs font-mono text-[#7D808A] tabular-nums">
            Free of {{ status()?.system?.totalMemGb ?? '—' }} GB · {{ status()?.system?.cpuCores ?? '—' }} CPU cores
          </p>
        </div>

        <div class="atelier-panel atelier-card-copper p-5 rounded-xl space-y-1.5">
          <p class="text-xs text-[#8E919B]">Execution Policy</p>
          <p class="text-base font-semibold text-[#ECECEF]">SakThai-Only Local</p>
          <p class="text-xs font-mono text-[var(--accent-secondary)]">
            llama.cpp · Zero API keys
          </p>
        </div>
      </div>

      <!-- Comparative SakThai GGUF Size Matrix -->
      <app-sakthai-size-matrix
        actionLabel="Download / Load"
        (selectModel)="handleMatrixSelect($event)"
      ></app-sakthai-size-matrix>

      <!-- Filter Bar -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="inline-flex items-center gap-1 p-1 bg-[#101014] border border-[#26262C] rounded-lg">
          @for (f of filters; track f.id) {
            <button
              type="button"
              (click)="activeFilter.set(f.id)"
              [class]="
                activeFilter() === f.id
                  ? 'px-3.5 py-1.5 text-xs font-medium rounded-md bg-[#23232A] text-[#ECECEF] transition-colors cursor-pointer whitespace-nowrap'
                  : 'px-3.5 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] transition-colors cursor-pointer whitespace-nowrap'
              "
            >
              {{ f.label }}
            </button>
          }
        </div>
        <p class="text-xs font-mono text-[#7D808A]">
          Storage: {{ status()?.modelsDir || 'models/sakthai' }}
        </p>
      </div>

      <!-- Official SakThai GGUF Catalog Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        @for (model of filteredModels(); track model.id) {
          <article
            [class]="
              model.active
                ? 'atelier-panel atelier-card-gold p-6 rounded-2xl border-[var(--accent)] flex flex-col justify-between gap-5 transition-colors'
                : model.recommended
                  ? 'atelier-panel atelier-card-copper p-6 rounded-2xl hover:border-[#3D3D48] flex flex-col justify-between gap-5 transition-colors'
                  : 'atelier-panel atelier-card-silver p-6 rounded-2xl hover:border-[#3D3D48] flex flex-col justify-between gap-5 transition-colors'
            "
          >
            <div class="space-y-3">
              <!-- Quiet Unboxed Metadata Line -->
              <div class="flex items-center justify-between gap-3 text-xs">
                <div class="flex items-center gap-2 text-[#8E919B] font-mono tabular-nums min-w-0">
                  <span class="text-[var(--accent-bright)] font-semibold">{{ model.parameters }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ model.quantization }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatBytes(model.sizeBytes) }}</span>
                  <span aria-hidden="true">·</span>
                  <span>~{{ model.ramRequiredGb }} GB RAM</span>
                </div>
                @if (model.active) {
                  <span class="text-xs font-semibold text-[var(--accent-bright)] shrink-0">
                    Active in RAM
                  </span>
                } @else if (model.recommended) {
                  <span class="text-xs font-medium text-[var(--accent-secondary)] shrink-0">
                    Recommended
                  </span>
                }
              </div>

              <div class="space-y-1">
                <h2 class="font-display text-xl font-semibold text-[#ECECEF]">
                  {{ model.name }}
                </h2>
                <p class="text-xs font-mono text-[#8E919B] truncate">
                  {{ model.repoId }} / {{ model.fileName }}
                </p>
              </div>

              <p class="text-sm text-[#A5A8B3] leading-relaxed">
                {{ model.description }}
              </p>

              <p class="text-xs text-[var(--accent-secondary)]">
                {{ model.specialty }} · Context {{ model.recommendedContext }} tokens
              </p>
            </div>

            <!-- Live Download Progress Bar -->
            @if (model.download && model.download.status === 'downloading') {
              <div class="space-y-2 pt-3 border-t border-[#222228]">
                <div class="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span class="text-[var(--accent-bright)]">
                    Downloading {{ model.download.percent }}%
                  </span>
                  <span class="text-[#A0A3AE]">
                    {{ formatBytes(model.download.downloadedBytes) }} / {{ formatBytes(model.download.totalBytes) }}
                    @if (model.download.speedMbps > 0) {
                      · {{ model.download.speedMbps }} MB/s
                    }
                  </span>
                </div>
                <div class="h-1.5 w-full rounded-full bg-[#1C1C22] overflow-hidden">
                  <div
                    class="h-full bg-[var(--accent)] transition-all duration-300"
                    [style.width.%]="model.download.percent"
                  ></div>
                </div>
              </div>
            } @else if (model.download && model.download.status === 'error') {
              <p class="text-xs text-[var(--accent-secondary)] pt-2 border-t border-[#222228]">
                Download error: {{ model.download.error }}
              </p>
            }

            <!-- Card Action Footer -->
            <div class="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1F1F26]">
              <div class="flex flex-wrap items-center gap-2.5">
                @if (model.download?.status === 'downloading') {
                  <button
                    type="button"
                    (click)="handleCancel(model)"
                    class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#1A1A20] border border-[#32323C] hover:border-[var(--accent-secondary)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Cancel Download
                  </button>
                } @else if (!model.downloaded) {
                  <button
                    type="button"
                    (click)="handleDownload(model)"
                    [disabled]="busyAction() !== null"
                    class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Download SakThai ({{ formatBytes(model.sizeBytes) }})
                  </button>
                } @else if (!model.active) {
                  <button
                    type="button"
                    (click)="handleLoad(model)"
                    [disabled]="busyAction() !== null || status()?.loadingModelId === model.id"
                    class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    {{
                      status()?.loadingModelId === model.id || busyAction() === 'load:' + model.id
                        ? 'Loading into RAM...'
                        : 'Load into RAM'
                    }}
                  </button>
                  <button
                    type="button"
                    (click)="handleDelete(model)"
                    [disabled]="busyAction() !== null"
                    class="px-3.5 py-2 text-xs font-medium text-[#A0A3AE] bg-[#141418] border border-[#26262C] hover:text-[#ECECEF] hover:border-[#3A3A44] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Delete File
                  </button>
                } @else {
                  <button
                    type="button"
                    (click)="openTab.emit('chat')"
                    class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    Chat with Model
                  </button>
                  <button
                    type="button"
                    (click)="handleUnload()"
                    [disabled]="busyAction() !== null"
                    class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#26262C] hover:border-[#3A3A44] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Unload
                  </button>
                }
              </div>

              <a
                [href]="model.repoUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="text-xs font-mono text-[#8E919B] hover:text-[var(--accent-bright)] transition-colors whitespace-nowrap"
              >
                HF Repo ↗
              </a>
            </div>
          </article>
        }
      </div>
    </section>
  `,
})
export class SakthaiEngineComponent implements OnInit {
  readonly api = inject(StudioApiService);
  private readonly audio = inject(MetallicAudioService);
  @Output() openTab = new EventEmitter<StudioTab>();

  readonly activeFilter = signal<"all" | "downloaded" | "edge" | "flagship">("all");
  readonly busyAction = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);

  readonly filters: Array<{ id: "all" | "downloaded" | "edge" | "flagship"; label: string }> = [
    { id: "all", label: "All SakThai Models" },
    { id: "downloaded", label: "Downloaded Locally" },
    { id: "edge", label: "Edge (0.5B – 1.5B)" },
    { id: "flagship", label: "Flagship (3B)" },
  ];

  readonly status = this.api.runtimeStatus;
  readonly models = computed(() => this.status()?.models ?? []);
  readonly downloadedCount = computed(() => this.models().filter((m) => m.downloaded).length);
  readonly totalLocalBytes = computed(() =>
    this.models().reduce((sum, m) => sum + (m.downloaded ? m.localSizeBytes : 0), 0)
  );

  readonly filteredModels = computed(() => {
    const list = this.models();
    switch (this.activeFilter()) {
      case "downloaded":
        return list.filter((m) => m.downloaded || m.download?.status === "downloading");
      case "edge":
        return list.filter((m) => m.parameters === "0.5B" || m.parameters === "1.5B");
      case "flagship":
        return list.filter((m) => m.parameters === "3.0B");
      default:
        return list;
    }
  });

  readonly formatBytes = formatBytes;

  ngOnInit(): void {
    void this.api.refreshRuntimeStatus();
  }

  async handleMatrixSelect(selection: { id: string; repoId: string; name: string }) {
    const model = this.models().find((m) => m.id === selection.id);
    if (!model) return;
    if (model.active) {
      this.openTab.emit("chat");
      return;
    }
    if (model.downloaded) {
      await this.handleLoad(model);
      return;
    }
    if (model.download?.status !== "downloading") {
      await this.handleDownload(model);
    }
  }

  async handleDownload(model: SakthaiModelRuntimeEntry) {
    this.actionError.set(null);
    this.busyAction.set(`download:${model.id}`);
    try {
      await this.api.downloadSakthaiModel(model.id);
    } catch (err) {
      this.actionError.set(err instanceof Error ? err.message : "Failed to start download.");
    } finally {
      this.busyAction.set(null);
    }
  }

  async handleCancel(model: SakthaiModelRuntimeEntry) {
    this.actionError.set(null);
    try {
      await this.api.cancelSakthaiDownload(model.id);
    } catch (err) {
      this.actionError.set(err instanceof Error ? err.message : "Failed to cancel download.");
    }
  }

  async handleLoad(model: SakthaiModelRuntimeEntry) {
    this.actionError.set(null);
    this.busyAction.set(`load:${model.id}`);
    try {
      await this.api.loadSakthaiModel(model.id);
      this.audio.playBenchmarkComplete(true);
    } catch (err) {
      this.audio.playError();
      this.actionError.set(err instanceof Error ? err.message : "Failed to load SakThai model.");
    } finally {
      this.busyAction.set(null);
    }
  }

  async handleUnload() {
    this.actionError.set(null);
    this.busyAction.set("unload");
    try {
      await this.api.unloadSakthaiModel();
    } catch (err) {
      this.actionError.set(err instanceof Error ? err.message : "Failed to unload model.");
    } finally {
      this.busyAction.set(null);
    }
  }

  async handleDelete(model: SakthaiModelRuntimeEntry) {
    this.actionError.set(null);
    this.busyAction.set(`delete:${model.id}`);
    try {
      await this.api.deleteSakthaiModel(model.id);
    } catch (err) {
      this.actionError.set(err instanceof Error ? err.message : "Failed to delete file.");
    } finally {
      this.busyAction.set(null);
    }
  }
}
