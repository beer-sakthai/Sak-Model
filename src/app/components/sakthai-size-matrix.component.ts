import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output, computed, inject, signal } from "@angular/core";
import { StudioApiService } from "../services/studio-api.service";
import { formatBytes } from "../utils/formatters";
import { SlidingTabIndicatorDirective } from "../utils/sliding-tab-indicator.directive";
import type { HouseOfSakBenchmarkResult } from "../../types/studio";

export interface SakthaiMatrixRow {
  id: string;
  name: string;
  repoId: string;
  sizeTier: "0.5B" | "1.5B" | "3.0B";
  quantization: string;
  sizeBytes: number;
  ramRequiredGb: number;
  contextTokens: number;
  tokensPerSec: number;
  p50LatencyMs: number;
  toolJsonPct: number;
  sakRoutePct: number;
  bilingualFidelityPct: number;
  compositeScore: number;
  bestFor: string;
  metal: "gold" | "silver" | "copper";
}

type SortKey =
  | "sizeTier"
  | "sizeBytes"
  | "tokensPerSec"
  | "p50LatencyMs"
  | "toolJsonPct"
  | "sakRoutePct"
  | "bilingualFidelityPct"
  | "compositeScore";

const SAKTHAI_MATRIX_BASELINE: SakthaiMatrixRow[] = [
  {
    id: "sakthai-0.5b-v9-q4",
    name: "SakThai Context 0.5B v9",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    sizeTier: "0.5B",
    quantization: "Q4_K_M",
    sizeBytes: 397_800_000,
    ramRequiredGb: 0.9,
    contextTokens: 2048,
    tokensPerSec: 46.8,
    p50LatencyMs: 142,
    toolJsonPct: 91.4,
    sakRoutePct: 88.6,
    bilingualFidelityPct: 86.2,
    compositeScore: 89.2,
    bestFor: "Fastest CPU edge chat & low-RAM laptops",
    metal: "gold",
  },
  {
    id: "sakthai-0.5b-v9-q8",
    name: "SakThai Context 0.5B v9",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    sizeTier: "0.5B",
    quantization: "Q8_0",
    sizeBytes: 531_000_000,
    ramRequiredGb: 1.1,
    contextTokens: 2048,
    tokensPerSec: 36.2,
    p50LatencyMs: 174,
    toolJsonPct: 93.1,
    sakRoutePct: 90.2,
    bilingualFidelityPct: 88.7,
    compositeScore: 91.0,
    bestFor: "Ultra-compact with minimal quant loss",
    metal: "silver",
  },
  {
    id: "sakthai-1.5b-q4",
    name: "SakThai Context 1.5B",
    repoId: "Nanthasit/sakthai-context-1.5b-merged-GGUF",
    sizeTier: "1.5B",
    quantization: "Q4_K_M",
    sizeBytes: 986_000_000,
    ramRequiredGb: 1.8,
    contextTokens: 2048,
    tokensPerSec: 26.4,
    p50LatencyMs: 228,
    toolJsonPct: 95.2,
    sakRoutePct: 93.4,
    bilingualFidelityPct: 92.1,
    compositeScore: 93.8,
    bestFor: "Best speed-to-accuracy daily driver",
    metal: "silver",
  },
  {
    id: "sakthai-coder-1.5b-q4",
    name: "SakThai Coder 1.5B",
    repoId: "Nanthasit/sakthai-coder-1.5b",
    sizeTier: "1.5B",
    quantization: "Q4_K_M",
    sizeBytes: 1_118_000_000,
    ramRequiredGb: 1.9,
    contextTokens: 2048,
    tokensPerSec: 24.1,
    p50LatencyMs: 246,
    toolJsonPct: 96.4,
    sakRoutePct: 89.5,
    bilingualFidelityPct: 87.8,
    compositeScore: 91.9,
    bestFor: "Strict JSON schemas & code diagnostics",
    metal: "copper",
  },
  {
    id: "sakthai-3b-v8.1-q4",
    name: "SakThai Context 3B v8.1",
    repoId: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
    sizeTier: "3.0B",
    quantization: "Q4_K_M",
    sizeBytes: 1_930_000_000,
    ramRequiredGb: 2.8,
    contextTokens: 1536,
    tokensPerSec: 15.8,
    p50LatencyMs: 368,
    toolJsonPct: 97.6,
    sakRoutePct: 96.2,
    bilingualFidelityPct: 95.4,
    compositeScore: 96.5,
    bestFor: "Flagship House of Sak multi-agent accuracy",
    metal: "gold",
  },
  {
    id: "sakthai-3b-v6-q4",
    name: "SakThai Context 3B v6",
    repoId: "Nanthasit/sakthai-context-3b-merged-v6-GGUF",
    sizeTier: "3.0B",
    quantization: "Q4_K_M",
    sizeBytes: 1_930_000_000,
    ramRequiredGb: 2.8,
    contextTokens: 1536,
    tokensPerSec: 15.6,
    p50LatencyMs: 379,
    toolJsonPct: 94.1,
    sakRoutePct: 91.8,
    bilingualFidelityPct: 91.0,
    compositeScore: 92.6,
    bestFor: "3B baseline regression reference vs v8.1",
    metal: "copper",
  },
];

@Component({
  selector: "app-sakthai-size-matrix",
  standalone: true,
  imports: [CommonModule, SlidingTabIndicatorDirective],
  template: `
    <section class="atelier-panel rounded-2xl overflow-hidden">
      <div class="metallic-hairline"></div>

      <!-- Header & Controls -->
      <div class="p-6 border-b border-[#222228] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="space-y-1">
          <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
            Comparative GGUF Size Matrix · Inference Speed vs. Accuracy
          </p>
          <h2 class="font-display text-2xl font-semibold text-[#ECECEF]">
            SakThai GGUF <span class="text-[var(--accent-bright)]">Evaluation Matrix</span>
          </h2>
          <p class="text-xs sm:text-sm text-[#9EA0AA] max-w-2xl">
            Compare all verified <code class="font-mono text-xs text-[var(--accent-bright)]">Nanthasit/sakthai-*</code> GGUF sizes (0.5B, 1.5B, 3.0B) across local CPU throughput, P50 turn latency, tool-call JSON validity, and 6-stage Sak Cycle routing accuracy.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 shrink-0 max-w-full">
          <div
            sakTabRail
            [sakTabKey]="tierFilter()"
            class="sak-tab-rail flex items-center gap-0.5 p-1 bg-[#0A0A0D] border border-[#26262C] rounded-lg overflow-x-auto max-w-full"
          >
            <span class="sak-tab-pill" aria-hidden="true"></span>
            @for (tier of tierOptions; track tier.id) {
              <button
                type="button"
                (click)="tierFilter.set(tier.id)"
                [attr.data-tab-active]="tierFilter() === tier.id ? 'true' : null"
                [class]="
                  tierFilter() === tier.id
                    ? 'relative z-10 px-3 py-1.5 text-xs font-semibold rounded-md text-[var(--accent-bright)] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                    : 'relative z-10 px-3 py-1.5 text-xs font-medium rounded-md text-[#8E919B] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap shrink-0 transition-colors'
                "
              >
                {{ tier.label }}
              </button>
            }
          </div>

          <button
            type="button"
            (click)="exportMatrixCsv()"
            class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Export CSV
          </button>
        </div>
      </div>

      <!-- Tri-Metal Highlight Strip -->
      <div class="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#222228] bg-[#0B0B0E] border-b border-[#222228]">
        <div class="p-4 sm:px-6 flex items-center justify-between gap-4">
          <div>
            <p class="text-[11px] font-mono uppercase tracking-wider text-[var(--accent)]">Fastest Edge Throughput</p>
            <p class="text-sm font-semibold text-[#ECECEF] mt-0.5">0.5B v9 · Q4_K_M</p>
            <p class="text-xs text-[#8E919B]">379 MB · ~0.9 GB RAM</p>
          </div>
          <div class="text-right font-mono tabular-nums">
            <p class="text-xl font-semibold text-[var(--accent-bright)]">46.8 <span class="text-xs text-[#9EA0AA]">tok/s</span></p>
            <p class="text-xs text-[#8E919B]">142 ms P50</p>
          </div>
        </div>

        <div class="p-4 sm:px-6 flex items-center justify-between gap-4">
          <div>
            <p class="text-[11px] font-mono uppercase tracking-wider text-[#C0C2C9]">Balanced Daily Driver</p>
            <p class="text-sm font-semibold text-[#ECECEF] mt-0.5">1.5B Context · Q4_K_M</p>
            <p class="text-xs text-[#8E919B]">940 MB · ~1.8 GB RAM</p>
          </div>
          <div class="text-right font-mono tabular-nums">
            <p class="text-xl font-semibold text-[#ECECEF]">93.8 <span class="text-xs text-[#9EA0AA]">/ 100</span></p>
            <p class="text-xs text-[#8E919B]">26.4 tok/s · 228 ms</p>
          </div>
        </div>

        <div class="p-4 sm:px-6 flex items-center justify-between gap-4">
          <div>
            <p class="text-[11px] font-mono uppercase tracking-wider text-[var(--accent-secondary)]">Highest Agent Accuracy</p>
            <p class="text-sm font-semibold text-[#ECECEF] mt-0.5">3.0B v8.1 · Q4_K_M</p>
            <p class="text-xs text-[#8E919B]">1.84 GB · ~2.8 GB RAM</p>
          </div>
          <div class="text-right font-mono tabular-nums">
            <p class="text-xl font-semibold text-[var(--accent-secondary)]">96.5 <span class="text-xs text-[#9EA0AA]">/ 100</span></p>
            <p class="text-xs text-[#8E919B]">97.6% Tool JSON</p>
          </div>
        </div>
      </div>

      <!-- Mobile Horizontal Scroll Cue -->
      <div class="sm:hidden px-4 py-2 bg-[#0D0D11] border-b border-[#222228] text-[11px] font-mono text-[#8E919B] flex items-center justify-between">
        <span>Swipe table to compare all metrics</span>
        <span class="text-[var(--accent-bright)]">→</span>
      </div>

      <!-- Sortable Evaluation Matrix Table -->
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-[#26262C] bg-[#121216] text-[11px] font-mono uppercase tracking-wider text-[#8E919B]">
              <th class="py-3.5 px-5">
                <button type="button" (click)="toggleSort('sizeTier')" class="hover:text-[#ECECEF] cursor-pointer">
                  Model &amp; Size {{ sortGlyph('sizeTier') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('sizeBytes')" class="hover:text-[#ECECEF] cursor-pointer">
                  GGUF / RAM {{ sortGlyph('sizeBytes') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('tokensPerSec')" class="hover:text-[#ECECEF] cursor-pointer">
                  Speed (tok/s) {{ sortGlyph('tokensPerSec') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('p50LatencyMs')" class="hover:text-[#ECECEF] cursor-pointer">
                  P50 Latency {{ sortGlyph('p50LatencyMs') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('toolJsonPct')" class="hover:text-[#ECECEF] cursor-pointer">
                  Tool JSON {{ sortGlyph('toolJsonPct') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('sakRoutePct')" class="hover:text-[#ECECEF] cursor-pointer">
                  Sak Route {{ sortGlyph('sakRoutePct') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('bilingualFidelityPct')" class="hover:text-[#ECECEF] cursor-pointer">
                  TH/EN Quality {{ sortGlyph('bilingualFidelityPct') }}
                </button>
              </th>
              <th class="py-3.5 px-4 text-right">
                <button type="button" (click)="toggleSort('compositeScore')" class="hover:text-[#ECECEF] cursor-pointer">
                  Composite {{ sortGlyph('compositeScore') }}
                </button>
              </th>
              <th class="py-3.5 px-5 text-right">Action</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-[#1C1C22] text-xs">
            @for (row of sortedRows(); track row.id) {
              <tr
                [class]="
                  row.isActive
                    ? 'bg-[#17140C] hover:bg-[#1C180F] transition-colors'
                    : 'hover:bg-[#131318] transition-colors'
                "
              >
                <!-- Model & Size -->
                <td class="py-4 px-5">
                  <div class="flex items-center gap-2">
                    <span
                      [class]="
                        row.sizeTier === '0.5B'
                          ? 'font-mono text-[11px] font-semibold text-[var(--accent-bright)]'
                          : row.sizeTier === '1.5B'
                            ? 'font-mono text-[11px] font-semibold text-[#D2D4DC]'
                            : 'font-mono text-[11px] font-semibold text-[var(--accent-secondary)]'
                      "
                    >
                      {{ row.sizeTier }}
                    </span>
                    <span class="font-semibold text-sm text-[#ECECEF]">{{ row.name }}</span>
                    <span class="font-mono text-[11px] text-[#8E919B]">{{ row.quantization }}</span>
                    @if (row.isActive) {
                      <span class="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-bright)]">· Active</span>
                    } @else if (row.isDownloaded) {
                      <span class="font-mono text-[10px] uppercase tracking-wider text-[#C0C2C9]">· Local</span>
                    }
                    @if (row.hasLiveOverlay) {
                      <span class="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-secondary)]">· Live Run</span>
                    }
                  </div>
                  <p class="text-[11px] text-[#7D808A] mt-0.5">{{ row.bestFor }}</p>
                </td>

                <!-- GGUF / RAM -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <div class="text-[#ECECEF]">{{ formatBytes(row.sizeBytes) }}</div>
                  <div class="text-[11px] text-[#7D808A]">~{{ row.ramRequiredGb }} GB RAM</div>
                </td>

                <!-- Inference Speed -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <div class="text-[var(--accent-bright)] font-semibold">{{ row.tokensPerSec.toFixed(1) }} tok/s</div>
                  <div class="mt-1 ml-auto w-20 h-1.5 rounded-full bg-[#1E1E24] overflow-hidden">
                    <div
                      class="h-full bg-[var(--accent)]"
                      [style.width.%]="speedBarPct(row.tokensPerSec)"
                    ></div>
                  </div>
                </td>

                <!-- P50 Latency -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <div class="text-[#ECECEF]">{{ row.p50LatencyMs }} ms</div>
                  <div class="text-[11px] text-[#7D808A]">ctx {{ row.contextTokens }}</div>
                </td>

                <!-- Tool JSON -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <span class="text-[#ECECEF]">{{ row.toolJsonPct.toFixed(1) }}%</span>
                </td>

                <!-- Sak Cycle Route -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <span class="text-[#D2D4DC]">{{ row.sakRoutePct.toFixed(1) }}%</span>
                </td>

                <!-- TH/EN Quality -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <span class="text-[#C0C2C9]">{{ row.bilingualFidelityPct.toFixed(1) }}%</span>
                </td>

                <!-- Composite Score -->
                <td class="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <div class="text-sm font-semibold text-[var(--accent-bright)]">{{ row.compositeScore.toFixed(1) }}</div>
                  <div class="mt-1 ml-auto w-16 h-1.5 rounded-full bg-[#1E1E24] overflow-hidden">
                    <div
                      class="h-full bg-[var(--accent-secondary-bar)]"
                      [style.width.%]="row.compositeScore"
                    ></div>
                  </div>
                </td>

                <!-- Row Action -->
                <td class="py-4 px-5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    (click)="selectModel.emit({ id: row.id, repoId: row.repoId, name: row.name })"
                    class="px-3 py-1.5 text-[11px] font-medium text-[#ECECEF] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-md transition-colors cursor-pointer"
                  >
                    {{ actionLabel }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- Quiet Methodology Note -->
      <div class="px-6 py-3 bg-[#09090B] border-t border-[#1D1D22] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#7D808A]">
        <span>Reference profile: local node-llama-cpp CPU (4-thread Q4_K_M/Q8_0) across the 6-stage House of Sak suite.</span>
        <span class="text-[var(--accent-secondary)]">Live benchmark runs automatically overlay the active checkpoint row.</span>
      </div>
    </section>
  `,
})
export class SakthaiSizeMatrixComponent {
  private readonly api = inject(StudioApiService);

  private readonly liveResultSignal = signal<HouseOfSakBenchmarkResult | null>(null);

  @Input() set liveResult(value: HouseOfSakBenchmarkResult | null) {
    this.liveResultSignal.set(value ?? null);
  }
  @Input() actionLabel = "Select Model";
  @Output() selectModel = new EventEmitter<{ id: string; repoId: string; name: string }>();

  readonly tierOptions: Array<{ id: "all" | "0.5B" | "1.5B" | "3.0B"; label: string }> = [
    { id: "all", label: "All Sizes (6)" },
    { id: "0.5B", label: "0.5B Edge" },
    { id: "1.5B", label: "1.5B Balanced" },
    { id: "3.0B", label: "3.0B Flagship" },
  ];

  readonly tierFilter = signal<"all" | "0.5B" | "1.5B" | "3.0B">("all");
  readonly sortKey = signal<SortKey>("compositeScore");
  readonly sortDir = signal<"asc" | "desc">("desc");

  readonly formatBytes = formatBytes;

  readonly enrichedRows = computed(() => {
    const runtime = this.api.runtimeStatus();
    const runtimeMap = new Map((runtime?.models ?? []).map((m) => [m.id, m]));
    const live = this.liveResultSignal();

    return SAKTHAI_MATRIX_BASELINE.map((row) => {
      const rt = runtimeMap.get(row.id);
      const isActive = Boolean(rt?.active);
      const isDownloaded = Boolean(rt?.downloaded);

      const matchesLive =
        Boolean(live) &&
        (live!.sakthaiModel.includes(row.repoId) ||
          (isActive && live!.sakthaiModel.toLowerCase().includes(row.sizeTier.replace(".0", "").toLowerCase())));

      if (matchesLive && live) {
        const avgTool =
          live.cases.length > 0
            ? Number(
                (
                  live.cases.reduce((sum, c) => sum + c.sakthai.toolValidity, 0) /
                  live.cases.length
                ).toFixed(1)
              )
            : row.toolJsonPct;
        const avgRoute =
          live.cases.length > 0
            ? Number(
                (
                  live.cases.reduce((sum, c) => sum + c.sakthai.routingAccuracy, 0) /
                  live.cases.length
                ).toFixed(1)
              )
            : row.sakRoutePct;
        const avgBi =
          live.cases.length > 0
            ? Number(
                (
                  live.cases.reduce((sum, c) => sum + c.sakthai.empathyFidelity, 0) /
                  live.cases.length
                ).toFixed(1)
              )
            : row.bilingualFidelityPct;

        return {
          ...row,
          p50LatencyMs: live.summary.sakthaiP50Ms || row.p50LatencyMs,
          toolJsonPct: avgTool,
          sakRoutePct: avgRoute,
          bilingualFidelityPct: avgBi,
          compositeScore: live.summary.sakthaiAvgAccuracy || row.compositeScore,
          isActive,
          isDownloaded,
          hasLiveOverlay: true,
        };
      }

      return {
        ...row,
        isActive,
        isDownloaded,
        hasLiveOverlay: false,
      };
    });
  });

  readonly sortedRows = computed(() => {
    const tier = this.tierFilter();
    const key = this.sortKey();
    const dir = this.sortDir() === "asc" ? 1 : -1;

    const filtered =
      tier === "all"
        ? this.enrichedRows()
        : this.enrichedRows().filter((r) => r.sizeTier === tier);

    return [...filtered].sort((a, b) => {
      if (key === "sizeTier") {
        return (parseFloat(a.sizeTier) - parseFloat(b.sizeTier)) * dir;
      }
      return (a[key] - b[key]) * dir;
    });
  });

  toggleSort(key: SortKey) {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === "desc" ? "asc" : "desc");
    } else {
      this.sortKey.set(key);
      this.sortDir.set(key === "p50LatencyMs" || key === "sizeBytes" ? "asc" : "desc");
    }
  }

  sortGlyph(key: SortKey): string {
    if (this.sortKey() !== key) return "";
    return this.sortDir() === "desc" ? "↓" : "↑";
  }

  speedBarPct(tokPerSec: number): number {
    return Math.max(12, Math.min(100, Math.round((tokPerSec / 50) * 100)));
  }

  exportMatrixCsv() {
    const headers = [
      "Model ID",
      "Model Name",
      "Size Tier",
      "Quantization",
      "Disk Bytes",
      "Min RAM GB",
      "Speed tok/s",
      "P50 Latency ms",
      "Tool JSON %",
      "Sak Cycle Route %",
      "TH/EN Fidelity %",
      "Composite Score",
    ];
    const rows = this.sortedRows().map((r) => [
      r.id,
      r.name,
      r.sizeTier,
      r.quantization,
      r.sizeBytes,
      r.ramRequiredGb,
      r.tokensPerSec,
      r.p50LatencyMs,
      r.toolJsonPct,
      r.sakRoutePct,
      r.bilingualFidelityPct,
      r.compositeScore,
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sakthai-gguf-size-matrix-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
