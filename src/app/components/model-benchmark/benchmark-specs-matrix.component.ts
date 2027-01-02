import { Component, Input } from "@angular/core";
import { CommonModule } from "@angular/common";
import { formatBytes, formatContext, formatNumber, formatParams } from "../../utils/formatters";
import type { CalibratedModelScore, ModelComparisonSpec } from "../../../types/studio";

@Component({
  selector: "app-benchmark-specs-matrix",
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden">
      <div class="px-6 py-4 border-b border-[#26262C] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-base font-semibold text-[#ECECEF]">
            Live Specification &amp; Footprint Comparison Matrix
          </h3>
          <p class="text-xs text-[#7D808A] mt-0.5">
            Measured directly from live Hugging Face safetensors, config.json, tokenizer chat templates, and GGUF trees.
          </p>
        </div>
        <div class="flex items-center gap-3 text-xs">
          <span class="font-medium text-[var(--accent-bright)]">Primary · SakThai Cohort</span>
          <span class="text-[#7D808A]">/</span>
          <span class="font-medium text-[var(--accent-secondary)]">Secondary · Open-Weight Baselines</span>
        </div>
      </div>

      @if (specsLoading && specs.length === 0) {
        <div class="p-8 text-sm text-[#9EA0AA]">
          Querying live Hugging Face configs and weight trees...
        </div>
      } @else if (specs.length === 0) {
        <div class="p-10 text-center text-sm text-[#7D808A]">
          Select at least one SakThai model and one open-weight baseline above to compare specifications.
        </div>
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-[#26262C] bg-[#141418] text-xs font-medium text-[#8E919B]">
                <th class="py-3 px-6">Model &amp; Lineage</th>
                <th class="py-3 px-4">Type</th>
                <th class="py-3 px-4 text-right">Params</th>
                <th class="py-3 px-4 text-right">Est. Q4 RAM</th>
                <th class="py-3 px-4 text-right">Context</th>
                <th class="py-3 px-4">Tool Template</th>
                <th class="py-3 px-4 text-right">Hub Downloads</th>
                <th class="py-3 px-6 text-right">Composite Score</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#1D1D22] text-sm">
              @for (m of specs; track m.id) {
                <tr class="hover:bg-[#16161A] transition-colors">
                  <td class="py-3.5 px-6">
                    <div class="flex items-center gap-2">
                      <a
                        [href]="m.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="font-medium text-[#ECECEF] hover:text-[var(--accent-bright)] transition-colors"
                      >
                        {{ m.shortName }} ↗
                      </a>
                    </div>
                    <div class="text-xs text-[#7D808A] mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span
                        [class]="
                          m.group === 'sakthai'
                            ? 'font-medium text-[var(--accent-bright)]'
                            : 'font-medium text-[var(--accent-secondary)]'
                        "
                      >
                        {{ m.group === 'sakthai' ? 'SakThai' : 'Open Weight' }}
                      </span>
                      <span>·</span>
                      <span>{{ m.architecture }}</span>
                      @if (m.baseModel) {
                        <span>·</span>
                        <span class="truncate max-w-[200px]">base: {{ m.baseModel }}</span>
                      }
                    </div>
                    @if (m.error) {
                      <p class="text-xs text-[#D68E5C] mt-1">{{ m.error }}</p>
                    }
                  </td>
                  <td class="py-3.5 px-4 text-xs text-[#B5B7C0] whitespace-nowrap">
                    <div>{{ m.artifactType }}</div>
                    <div class="text-[#7D808A] mt-0.5">
                      {{ m.ggufFiles.length > 0 ? m.ggufFiles.length + ' GGUF' : fmtBytes(m.totalWeightBytes) }}
                    </div>
                  </td>
                  <td class="py-3.5 px-4 text-right font-mono text-xs text-[#ECECEF] tabular-nums">
                    {{ fmtParams(m.parameterCount) }}
                  </td>
                  <td class="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                    @if (m.estimatedQ4Gb !== null) {
                      <div class="inline-flex flex-col items-end gap-1">
                        <span class="text-[#ECECEF]">{{ m.estimatedQ4Gb }} GB</span>
                        <div class="w-16 h-1 bg-[#222228] rounded-full overflow-hidden">
                          <div
                            [class]="m.group === 'sakthai' ? 'h-full bg-[var(--accent)] sak-meter-fill' : 'h-full bg-[var(--accent-secondary-bar)] sak-meter-fill'"
                            [style.width.%]="ramBarPct(m.estimatedQ4Gb)"
                          ></div>
                        </div>
                      </div>
                    } @else {
                      <span class="text-[#7D808A]">—</span>
                    }
                  </td>
                  <td class="py-3.5 px-4 text-right font-mono text-xs text-[#B5B7C0] tabular-nums">
                    {{ fmtContext(m.contextWindow) }}
                  </td>
                  <td class="py-3.5 px-4 text-xs whitespace-nowrap">
                    <span
                      [class]="
                        m.hasToolCallTemplate
                          ? 'text-[var(--accent-bright)] font-medium'
                          : 'text-[#7D808A]'
                      "
                    >
                      {{ m.hasToolCallTemplate ? 'Verified' : 'Standard Chat' }}
                    </span>
                  </td>
                  <td class="py-3.5 px-4 text-right font-mono text-xs text-[#B5B7C0] tabular-nums">
                    {{ fmtNum(m.downloads) }}
                  </td>
                  <td class="py-3.5 px-6 text-right font-mono text-xs tabular-nums">
                    @if (scores[m.id]; as sc) {
                      <span class="font-semibold text-[var(--accent-bright)] text-sm">
                        {{ sc.compositeScore.toFixed(1) }}
                      </span>
                    } @else {
                      <span class="text-[#7D808A]">—</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class BenchmarkSpecsMatrixComponent {
  @Input() specs: ModelComparisonSpec[] = [];
  @Input() specsLoading = false;
  @Input() scores: Record<string, CalibratedModelScore> = {};

  readonly fmtParams = formatParams;
  readonly fmtBytes = formatBytes;
  readonly fmtContext = formatContext;
  readonly fmtNum = formatNumber;

  ramBarPct(gb: number): number {
    return Math.min(100, Math.round((gb / 6) * 100));
  }
}
