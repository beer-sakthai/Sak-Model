import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import type { LocalEvalEntry } from "../../../types/studio";

export interface LocalEvalFormDraft {
  logModelId: string;
  logGroup: "sakthai" | "baseline";
  logQuant: string;
  logSuite: string;
  logToolAcc: string;
  logJsonValid: string;
  logTokSec: string;
  logVram: string;
  logNotes: string;
}

@Component({
  selector: "app-benchmark-local-eval-log",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="p-6 space-y-6">
      <form
        (ngSubmit)="addLocalEval.emit()"
        class="p-5 bg-[#141418] border border-[#26262C] rounded-xl space-y-4"
      >
        <div class="flex items-baseline justify-between">
          <h4 class="text-sm font-semibold text-[#ECECEF]">
            Record Measured Local Run (BFCL, lm-eval, llama-bench)
          </h4>
          <span class="text-xs text-[#7D808A]">Saved locally in your browser</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            [(ngModel)]="draft.logModelId"
            name="logModelId"
            placeholder="Model ID (e.g. Nanthasit/sakthai-context-3b-merged-v8.1)"
            class="sm:col-span-2 px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <select
            [(ngModel)]="draft.logGroup"
            name="logGroup"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
          >
            <option value="sakthai">SakThai Model</option>
            <option value="baseline">Open-Weight Baseline</option>
          </select>
          <input
            type="text"
            [(ngModel)]="draft.logQuant"
            name="logQuant"
            placeholder="Quant (BF16 / Q4_K_M)"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <input
            type="text"
            [(ngModel)]="draft.logSuite"
            name="logSuite"
            placeholder="Suite (e.g. BFCL-v3)"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <input
            type="number"
            step="0.1"
            [(ngModel)]="draft.logToolAcc"
            name="logToolAcc"
            placeholder="Tool Acc %"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <input
            type="number"
            step="0.1"
            [(ngModel)]="draft.logJsonValid"
            name="logJsonValid"
            placeholder="JSON Valid %"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <input
            type="number"
            step="0.1"
            [(ngModel)]="draft.logTokSec"
            name="logTokSec"
            placeholder="Tokens / sec"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <input
            type="number"
            step="0.1"
            [(ngModel)]="draft.logVram"
            name="logVram"
            placeholder="Peak VRAM (GB)"
            class="px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg font-mono text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <input
            type="text"
            [(ngModel)]="draft.logNotes"
            name="logNotes"
            placeholder="Hardware / notes (e.g. M3 Max llama.cpp)"
            class="sm:col-span-2 px-3 py-2 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A]"
          />
          <button
            type="submit"
            class="px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer"
          >
            Save Benchmark Row
          </button>
        </div>
      </form>

      @if (localEvals.length === 0) {
        <p class="text-sm text-[#7D808A] text-center py-6">
          No local benchmark runs logged yet. Add your first BFCL, lm-eval, or llama-bench measurement above.
        </p>
      } @else {
        <div class="overflow-x-auto border border-[#26262C] rounded-lg">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-[#141418] border-b border-[#26262C] text-[#8E919B]">
                <th class="py-2.5 px-4 font-medium">Model</th>
                <th class="py-2.5 px-3 font-medium">Suite · Quant</th>
                <th class="py-2.5 px-3 text-right font-medium">Tool Acc</th>
                <th class="py-2.5 px-3 text-right font-medium">JSON Valid</th>
                <th class="py-2.5 px-3 text-right font-medium">Tok/s</th>
                <th class="py-2.5 px-3 text-right font-medium">VRAM</th>
                <th class="py-2.5 px-3 font-medium">Notes</th>
                <th class="py-2.5 px-3 text-right font-medium"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#1D1D22]">
              @for (row of localEvals; track row.id) {
                <tr>
                  <td class="py-3 px-4">
                    <div class="font-medium text-[#ECECEF]">{{ row.modelId }}</div>
                    <div
                      [class]="
                        row.group === 'sakthai'
                          ? 'text-[var(--accent-bright)]'
                          : 'text-[var(--accent-secondary)]'
                      "
                    >
                      {{ row.group === 'sakthai' ? 'SakThai' : 'Open Weight' }}
                    </div>
                  </td>
                  <td class="py-3 px-3 text-[#B5B7C0]">
                    {{ row.suiteName }} · {{ row.quantization }}
                  </td>
                  <td class="py-3 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                    {{ row.toolAccuracyPct !== null ? row.toolAccuracyPct + '%' : '—' }}
                  </td>
                  <td class="py-3 px-3 text-right font-mono tabular-nums text-[#ECECEF]">
                    {{ row.jsonValidPct !== null ? row.jsonValidPct + '%' : '—' }}
                  </td>
                  <td class="py-3 px-3 text-right font-mono tabular-nums text-[#B5B7C0]">
                    {{ row.tokensPerSec !== null ? row.tokensPerSec : '—' }}
                  </td>
                  <td class="py-3 px-3 text-right font-mono tabular-nums text-[#B5B7C0]">
                    {{ row.vramGb !== null ? row.vramGb + ' GB' : '—' }}
                  </td>
                  <td class="py-3 px-3 text-[#7D808A] max-w-[180px] truncate">
                    {{ row.notes || '—' }}
                  </td>
                  <td class="py-3 px-3 text-right">
                    <button
                      type="button"
                      (click)="deleteLocalEval.emit(row.id)"
                      class="px-2 py-1 text-xs text-[#7D808A] hover:text-[#D68E5C] cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class BenchmarkLocalEvalLogComponent {
  @Input() localEvals: LocalEvalEntry[] = [];
  @Input() draft: LocalEvalFormDraft = {
    logModelId: "",
    logGroup: "sakthai",
    logQuant: "Q4_K_M",
    logSuite: "BFCL-v3",
    logToolAcc: "",
    logJsonValid: "",
    logTokSec: "",
    logVram: "",
    logNotes: "",
  };

  @Output() addLocalEval = new EventEmitter<void>();
  @Output() deleteLocalEval = new EventEmitter<string>();
}
