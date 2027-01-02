import { Component, EventEmitter, Input, Output } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import type { HouseOfSakTestCase } from "../../../types/studio";
import type { HouseOfSakAgentMeta } from "./house-of-sak.data";

@Component({
  selector: "app-workbench-case-editor",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#222228] pb-4">
        <div>
          <h2 class="text-base font-semibold text-[#ECECEF]">
            House of Sak Evaluation Cases &amp; Measured Latency Inputs
          </h2>
          <p class="text-xs text-[#7D808A] mt-0.5">
            Paste candidate responses and optional local hardware inference latency (ms) from llama.cpp/vLLM, or leave ms blank to use live server evaluation timing.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="addCase.emit()"
            class="px-3 py-1.5 text-xs font-medium text-[var(--accent-bright)] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer"
          >
            + Add Test Case
          </button>
          <button
            type="button"
            (click)="resetDefaults.emit()"
            class="px-3 py-1.5 text-xs font-medium text-[#9EA0AA] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:text-[#ECECEF] cursor-pointer"
          >
            Reset Defaults
          </button>
        </div>
      </div>

      <div class="space-y-4">
        @for (tc of testCases; track tc.id; let i = $index) {
          <div class="p-4 bg-[#141418] border border-[#26262C] rounded-xl space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <select
                [(ngModel)]="tc.agent"
                [name]="'tc_agent_' + tc.id"
                class="sm:col-span-2 px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[var(--accent-bright)] font-medium capitalize"
              >
                @for (ag of agentMeta; track ag.id) {
                  <option [value]="ag.id">{{ ag.name }}</option>
                }
              </select>
              <input
                type="text"
                [(ngModel)]="tc.title"
                [name]="'tc_title_' + tc.id"
                placeholder="Case title"
                class="sm:col-span-4 px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
              />
              <input
                type="text"
                [(ngModel)]="tc.expectedTool"
                [name]="'tc_tool_' + tc.id"
                placeholder="expected_tool_name"
                class="sm:col-span-3 px-2.5 py-1.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#B5B7C0]"
              />
              <select
                [(ngModel)]="tc.language"
                [name]="'tc_lang_' + tc.id"
                class="sm:col-span-2 px-2.5 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
              >
                <option value="Thai/EN">Thai/EN</option>
                <option value="Thai">Thai</option>
                <option value="English">English</option>
              </select>
              <button
                type="button"
                (click)="removeCase.emit(tc.id)"
                [disabled]="testCases.length <= 1"
                class="sm:col-span-1 text-xs text-[#7D808A] hover:text-[#D68E5C] disabled:opacity-30 cursor-pointer text-right"
              >
                Remove
              </button>
            </div>

            <input
              type="text"
              [(ngModel)]="tc.prompt"
              [name]="'tc_prompt_' + tc.id"
              placeholder="User prompt..."
              class="w-full px-3 py-1.5 text-xs bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF]"
            />

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold text-[var(--accent-bright)]">
                    SakThai Response
                  </span>
                  <label class="flex items-center gap-1.5 text-[11px] text-[#8E919B]">
                    <span>Latency (ms):</span>
                    <input
                      type="number"
                      min="1"
                      [(ngModel)]="tc.sakthaiLocalLatencyMs"
                      [name]="'tc_sak_ms_' + tc.id"
                      placeholder="auto"
                      class="w-20 px-2 py-0.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF] tabular-nums"
                    />
                  </label>
                </div>
                <textarea
                  rows="3"
                  [(ngModel)]="tc.sakthaiResponse"
                  [name]="'tc_sak_out_' + tc.id"
                  class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
                ></textarea>
              </div>

              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold text-[var(--accent-secondary)]">
                    Open-Weight Baseline Response
                  </span>
                  <label class="flex items-center gap-1.5 text-[11px] text-[#8E919B]">
                    <span>Latency (ms):</span>
                    <input
                      type="number"
                      min="1"
                      [(ngModel)]="tc.baselineLocalLatencyMs"
                      [name]="'tc_base_ms_' + tc.id"
                      placeholder="auto"
                      class="w-20 px-2 py-0.5 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded text-[#ECECEF] tabular-nums"
                    />
                  </label>
                </div>
                <textarea
                  rows="3"
                  [(ngModel)]="tc.baselineResponse"
                  [name]="'tc_base_out_' + tc.id"
                  class="w-full px-3 py-2 text-xs font-mono bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary-bar)]"
                ></textarea>
              </div>
            </div>
          </div>
        }
      </div>
    </section>
  `,
})
export class WorkbenchCaseEditorComponent {
  @Input({ required: true }) testCases: HouseOfSakTestCase[] = [];
  @Input({ required: true }) agentMeta: HouseOfSakAgentMeta[] = [];

  @Output() addCase = new EventEmitter<void>();
  @Output() removeCase = new EventEmitter<string>();
  @Output() resetDefaults = new EventEmitter<void>();
}
