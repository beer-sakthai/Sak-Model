import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Output, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { StudioApiService } from "../services/studio-api.service";
import { MetallicAudioService } from "../services/metallic-audio.service";
import { SAK_CYCLE_FLOW_STAGES } from "./sak-cycle-flow.component";
import { MarkdownPipe } from "../utils/markdown.pipe";
import type { HouseOfSakAgentId, StudioTab } from "../../types/studio";

interface ArenaCheckpointProfile {
  id: string;
  label: string;
  repoId: string;
  sizeTier: "0.5B" | "1.5B" | "3.0B";
  quant: string;
  weightsGb: number;
  kvCacheGb: number;
  vramOverheadGb: number;
  baseTokPerSec: number;
  baseLatencyMs: number;
  toolAccuracy: number;
  bilingualScore: number;
  styleNote: string;
}

interface ArenaSideOutput {
  checkpointId: string;
  label: string;
  mode: "live_local" | "calibrated_preview";
  response: string;
  latencyMs: number;
  tokensPerSec: number;
  vramOverheadGb: number;
  weightsGb: number;
  kvCacheGb: number;
  toolValid: boolean;
  estimatedScore: number;
}

interface ArenaRoundRecord {
  id: string;
  timestamp: string;
  stage: HouseOfSakAgentId;
  prompt: string;
  leftId: string;
  rightId: string;
  winner: "left" | "right" | "tie" | null;
}

const ARENA_HISTORY_KEY = "sakthai_arena_votes_v1";

const CHECKPOINTS: ArenaCheckpointProfile[] = [
  {
    id: "sakthai-0.5b-v9-q4",
    label: "SakThai 0.5B v9 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    sizeTier: "0.5B",
    quant: "Q4_K_M",
    weightsGb: 0.39,
    kvCacheGb: 0.18,
    vramOverheadGb: 0.85,
    baseTokPerSec: 46.8,
    baseLatencyMs: 142,
    toolAccuracy: 91.4,
    bilingualScore: 86.2,
    styleNote: "Ultra-fast CPU/GPU edge responses with minimal VRAM footprint",
  },
  {
    id: "sakthai-0.5b-v9-q8",
    label: "SakThai 0.5B v9 (Q8_0)",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    sizeTier: "0.5B",
    quant: "Q8_0",
    weightsGb: 0.53,
    kvCacheGb: 0.21,
    vramOverheadGb: 1.08,
    baseTokPerSec: 36.2,
    baseLatencyMs: 174,
    toolAccuracy: 93.1,
    bilingualScore: 88.7,
    styleNote: "Higher-precision 0.5B retaining cleaner Thai phrasing and JSON keys",
  },
  {
    id: "sakthai-1.5b-q4",
    label: "SakThai Context 1.5B (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-1.5b-merged-GGUF",
    sizeTier: "1.5B",
    quant: "Q4_K_M",
    weightsGb: 0.96,
    kvCacheGb: 0.34,
    vramOverheadGb: 1.78,
    baseTokPerSec: 26.4,
    baseLatencyMs: 228,
    toolAccuracy: 95.2,
    bilingualScore: 92.1,
    styleNote: "Balanced bilingual depth and multi-argument schema discipline",
  },
  {
    id: "sakthai-coder-1.5b-q4",
    label: "SakThai Coder 1.5B (Q4_K_M)",
    repoId: "Nanthasit/sakthai-coder-1.5b",
    sizeTier: "1.5B",
    quant: "Q4_K_M",
    weightsGb: 1.09,
    kvCacheGb: 0.36,
    vramOverheadGb: 1.92,
    baseTokPerSec: 24.1,
    baseLatencyMs: 246,
    toolAccuracy: 96.4,
    bilingualScore: 87.8,
    styleNote: "Deterministic JSON and engineering-focused technical reasoning",
  },
  {
    id: "sakthai-3b-v8.1-q4",
    label: "SakThai Context 3B v8.1 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
    sizeTier: "3.0B",
    quant: "Q4_K_M",
    weightsGb: 1.88,
    kvCacheGb: 0.52,
    vramOverheadGb: 2.82,
    baseTokPerSec: 15.8,
    baseLatencyMs: 368,
    toolAccuracy: 97.6,
    bilingualScore: 95.4,
    styleNote: "Flagship House of Sak nuance, empathy fidelity, and complex planning",
  },
  {
    id: "sakthai-3b-v6-q4",
    label: "SakThai Context 3B v6 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-3b-merged-v6-GGUF",
    sizeTier: "3.0B",
    quant: "Q4_K_M",
    weightsGb: 1.88,
    kvCacheGb: 0.52,
    vramOverheadGb: 2.84,
    baseTokPerSec: 15.6,
    baseLatencyMs: 379,
    toolAccuracy: 94.1,
    bilingualScore: 91.0,
    styleNote: "Previous 3B generation useful for regression comparison vs v8.1",
  },
];

@Component({
  selector: "app-sakthai-arena",
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
  template: `
    <section class="space-y-6">
      <!-- Arena Control Header -->
      <div class="atelier-panel atelier-card-gold rounded-2xl p-5 sm:p-6 space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1">
            <p class="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
              Side-by-Side Checkpoint Comparison · Official Nanthasit/sakthai-* GGUFs
            </p>
            <h2 class="font-display text-2xl font-semibold text-[#ECECEF]">
              SakThai Dual <span class="text-[var(--accent-bright)]">GGUF Arena</span>
            </h2>
            <p class="text-xs sm:text-sm text-[#9EA0AA] max-w-2xl">
              Compare any two SakThai GGUF sizes head-to-head on the same Thai/English prompt. Active local weights execute live via <code class="font-mono text-xs text-[#ECECEF]">node-llama-cpp</code>; unloaded checkpoints display calibrated profile comparisons until pulled.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs font-mono shrink-0">
            <span class="px-3 py-1.5 rounded-lg bg-[#0B0B0E] border border-[#26262C] text-[#C0C2C9] tabular-nums">
              Votes: {{ votesHistory().length }}
            </span>
            @if (activeLocalModel()) {
              <span class="px-3 py-1.5 rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)]">
                Live RAM: {{ activeLocalModel()!.parameters }} {{ activeLocalModel()!.quantization }}
              </span>
            } @else {
              <button
                type="button"
                (click)="openTab.emit('engine')"
                class="px-3 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer"
              >
                Load Local GGUF →
              </button>
            }
          </div>
        </div>

        <!-- Model Pair & Stage Selectors -->
        <div class="grid grid-cols-1 md:grid-cols-12 gap-3.5 pt-4 border-t border-[#222228]">
          <div class="md:col-span-4 space-y-1.5">
            <label class="block text-xs font-semibold text-[var(--accent-bright)]">
              Checkpoint A (Gold Lane)
            </label>
            <select
              [ngModel]="leftId()"
              (ngModelChange)="leftId.set($event)"
              name="arenaLeftModel"
              class="w-full px-3 py-2 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
            >
              @for (cp of checkpoints; track cp.id) {
                <option [value]="cp.id">{{ cp.label }}</option>
              }
            </select>
          </div>

          <div class="md:col-span-4 space-y-1.5">
            <label class="block text-xs font-semibold text-[var(--accent-secondary)]">
              Checkpoint B (Copper Lane)
            </label>
            <select
              [ngModel]="rightId()"
              (ngModelChange)="rightId.set($event)"
              name="arenaRightModel"
              class="w-full px-3 py-2 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent-secondary)]"
            >
              @for (cp of checkpoints; track cp.id) {
                <option [value]="cp.id">{{ cp.label }}</option>
              }
            </select>
          </div>

          <div class="md:col-span-4 space-y-1.5">
            <label class="block text-xs font-semibold text-[#C0C2C9]">
              Sak Cycle Stage Persona
            </label>
            <select
              [ngModel]="selectedStage()"
              (ngModelChange)="onStageChange($event)"
              name="arenaStage"
              class="w-full px-3 py-2 text-xs font-mono bg-[#121216] border border-[#2C2C34] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
            >
              @for (st of stages; track st.id) {
                <option [value]="st.id">{{ st.step }} · {{ st.label }} ({{ st.thai }})</option>
              }
            </select>
          </div>
        </div>

        <!-- Prompt Input & Battle Action -->
        <div class="flex flex-col sm:flex-row gap-3">
          <textarea
            rows="2"
            [ngModel]="promptText()"
            (ngModelChange)="promptText.set($event)"
            placeholder="Enter a Thai or English prompt to compare Checkpoint A vs. Checkpoint B..."
            class="flex-1 px-4 py-3 text-sm bg-[#070708] border border-[#2C2C34] focus:border-[var(--accent)] focus:outline-none rounded-lg text-[#ECECEF] placeholder-[#6B6E78] resize-none"
          ></textarea>
          <div class="flex sm:flex-col gap-2 shrink-0">
            <button
              type="button"
              (click)="runComparison()"
              [disabled]="running() || !promptText().trim()"
              class="gold-btn flex-1 sm:flex-none px-5 py-3 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-45"
            >
              {{ running() ? 'Comparing...' : 'Compare Side-by-Side' }}
            </button>
            <button
              type="button"
              (click)="swapModels()"
              [disabled]="running()"
              class="px-4 py-2 text-xs font-medium text-[#C0C2C9] bg-[#141418] border border-[#2C2C34] hover:border-[var(--accent)] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Swap A ⇄ B
            </button>
          </div>
        </div>
      </div>

      <!-- Live Simultaneous Token Speed vs. VRAM Overhead Telemetry Strip -->
      <div class="atelier-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222228] pb-3">
          <div>
            <p class="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--accent-secondary)]">
              Simultaneous Telemetry · Token Generation Speed vs. VRAM Overhead
            </p>
            <h3 class="text-sm sm:text-base font-semibold text-[#ECECEF] mt-0.5">
              {{ leftProfile().label }} <span class="text-[#7D808A]">vs.</span> {{ rightProfile().label }}
            </h3>
          </div>
          <span class="text-xs font-mono text-[var(--accent-bright)] tabular-nums">
            {{ vramDeltaSummary() }}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <!-- Token Generation Speed Comparison -->
          <div class="p-4 rounded-xl bg-[#09090B] border border-[#222228] space-y-3">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-[#ECECEF]">Token Generation Speed (tok/s)</span>
              <span class="font-mono text-[11px] text-[var(--accent-bright)]">Higher is faster</span>
            </div>

            <div class="space-y-2 font-mono text-xs tabular-nums">
              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="text-[var(--accent-bright)]">A · {{ leftProfile().sizeTier }} {{ leftProfile().quant }}</span>
                  <span class="text-[#ECECEF] font-semibold">{{ activeLeftTokPerSec() }} tok/s</span>
                </div>
                <div class="h-2 rounded-full bg-[#1C1C22] overflow-hidden">
                  <div class="h-full bg-[var(--accent)] transition-all duration-300" [style.width.%]="tokBarPct(activeLeftTokPerSec())"></div>
                </div>
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="text-[var(--accent-secondary)]">B · {{ rightProfile().sizeTier }} {{ rightProfile().quant }}</span>
                  <span class="text-[#ECECEF] font-semibold">{{ activeRightTokPerSec() }} tok/s</span>
                </div>
                <div class="h-2 rounded-full bg-[#1C1C22] overflow-hidden">
                  <div class="h-full bg-[var(--accent-secondary-bar)] transition-all duration-300" [style.width.%]="tokBarPct(activeRightTokPerSec())"></div>
                </div>
              </div>
            </div>
          </div>

          <!-- VRAM / Unified Memory Overhead Comparison -->
          <div class="p-4 rounded-xl bg-[#09090B] border border-[#222228] space-y-3">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-[#ECECEF]">VRAM / Memory Overhead (GB)</span>
              <span class="font-mono text-[11px] text-[#C0C2C9]">Lower is lighter</span>
            </div>

            <div class="space-y-2 font-mono text-xs tabular-nums">
              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="text-[var(--accent-bright)]">A · {{ leftProfile().weightsGb }}G wt + {{ leftProfile().kvCacheGb }}G KV</span>
                  <span class="text-[#ECECEF] font-semibold">{{ leftProfile().vramOverheadGb.toFixed(2) }} GB VRAM</span>
                </div>
                <div class="h-2 rounded-full bg-[#1C1C22] overflow-hidden">
                  <div class="h-full bg-[var(--accent)] transition-all duration-300" [style.width.%]="vramBarPct(leftProfile().vramOverheadGb)"></div>
                </div>
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="text-[var(--accent-secondary)]">B · {{ rightProfile().weightsGb }}G wt + {{ rightProfile().kvCacheGb }}G KV</span>
                  <span class="text-[#ECECEF] font-semibold">{{ rightProfile().vramOverheadGb.toFixed(2) }} GB VRAM</span>
                </div>
                <div class="h-2 rounded-full bg-[#1C1C22] overflow-hidden">
                  <div class="h-full bg-[var(--accent-secondary-bar)] transition-all duration-300" [style.width.%]="vramBarPct(rightProfile().vramOverheadGb)"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Side-by-Side Comparison Panels -->
      @if (leftOutput() && rightOutput()) {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <!-- Left Model Output -->
          <article class="atelier-panel atelier-card-gold rounded-2xl overflow-hidden flex flex-col">
            <div class="px-5 py-3.5 bg-[#121216] border-b border-[#222228] flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="text-xs font-semibold text-[var(--accent-bright)]">A · {{ leftOutput()!.label }}</p>
                <p class="text-[11px] font-mono text-[#8E919B] mt-0.5">
                  {{ leftOutput()!.mode === 'live_local' ? 'Live Local llama.cpp' : 'Calibrated Profile Preview' }}
                </p>
              </div>
              <div class="text-right font-mono text-xs tabular-nums">
                <span class="text-[var(--accent-bright)] font-semibold">{{ leftOutput()!.tokensPerSec }} tok/s</span>
                <span class="text-[#C0C2C9] ml-2">{{ leftOutput()!.vramOverheadGb.toFixed(2) }} GB VRAM</span>
                <span class="text-[#7D808A] ml-2">{{ leftOutput()!.latencyMs }} ms</span>
              </div>
            </div>

            <div class="p-5 flex-1 bg-[#08080A] space-y-3">
              <div class="prose-atelier text-sm" [innerHTML]="leftOutput()!.response | markdown"></div>
            </div>

            <div class="px-5 py-3 bg-[#101014] border-t border-[#222228] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <span class="text-[#C0C2C9]">
                Tool JSON: <strong class="text-[var(--accent-bright)]">{{ leftOutput()!.toolValid ? 'VALID' : 'TEXT' }}</strong>
                · Weights {{ leftOutput()!.weightsGb }}G / KV {{ leftOutput()!.kvCacheGb }}G
              </span>
              <span class="text-[var(--accent-bright)]">Score {{ leftOutput()!.estimatedScore }}%</span>
            </div>
          </article>

          <!-- Right Model Output -->
          <article class="atelier-panel atelier-card-copper rounded-2xl overflow-hidden flex flex-col">
            <div class="px-5 py-3.5 bg-[#121216] border-b border-[#222228] flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="text-xs font-semibold text-[var(--accent-secondary)]">B · {{ rightOutput()!.label }}</p>
                <p class="text-[11px] font-mono text-[#8E919B] mt-0.5">
                  {{ rightOutput()!.mode === 'live_local' ? 'Live Local llama.cpp' : 'Calibrated Profile Preview' }}
                </p>
              </div>
              <div class="text-right font-mono text-xs tabular-nums">
                <span class="text-[var(--accent-secondary)] font-semibold">{{ rightOutput()!.tokensPerSec }} tok/s</span>
                <span class="text-[#C0C2C9] ml-2">{{ rightOutput()!.vramOverheadGb.toFixed(2) }} GB VRAM</span>
                <span class="text-[#7D808A] ml-2">{{ rightOutput()!.latencyMs }} ms</span>
              </div>
            </div>

            <div class="p-5 flex-1 bg-[#08080A] space-y-3">
              <div class="prose-atelier text-sm" [innerHTML]="rightOutput()!.response | markdown"></div>
            </div>

            <div class="px-5 py-3 bg-[#101014] border-t border-[#222228] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <span class="text-[#C0C2C9]">
                Tool JSON: <strong class="text-[var(--accent-secondary)]">{{ rightOutput()!.toolValid ? 'VALID' : 'TEXT' }}</strong>
                · Weights {{ rightOutput()!.weightsGb }}G / KV {{ rightOutput()!.kvCacheGb }}G
              </span>
              <span class="text-[var(--accent-secondary)]">Score {{ rightOutput()!.estimatedScore }}%</span>
            </div>
          </article>
        </div>

        <!-- Arena Preference Voting Strip -->
        <div class="atelier-panel rounded-xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p class="text-xs font-semibold text-[#ECECEF]">Record your head-to-head verdict</p>
            <p class="text-[11px] text-[#8E919B]">
              <span class="font-mono text-[#ECECEF]">{{ speedDeltaSummary() }}</span> · <span class="font-mono text-[var(--accent-bright)]">{{ vramDeltaSummary() }}</span>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="castVote('left')"
              [class]="
                currentVote() === 'left'
                  ? 'px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1A160B] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer'
                  : 'px-3.5 py-2 text-xs font-medium rounded-lg bg-[#141418] border border-[#2C2C34] text-[#ECECEF] hover:border-[var(--accent)] cursor-pointer'
              "
            >
              A Wins ({{ leftProfile().sizeTier }})
            </button>
            <button
              type="button"
              (click)="castVote('tie')"
              [class]="
                currentVote() === 'tie'
                  ? 'px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1C1D22] border border-[#C0C2C9] text-[#ECECEF] cursor-pointer'
                  : 'px-3.5 py-2 text-xs font-medium rounded-lg bg-[#141418] border border-[#2C2C34] text-[#C0C2C9] hover:border-[#C0C2C9] cursor-pointer'
              "
            >
              Tie
            </button>
            <button
              type="button"
              (click)="castVote('right')"
              [class]="
                currentVote() === 'right'
                  ? 'px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1B120C] border border-[var(--accent-secondary)] text-[var(--accent-secondary)] cursor-pointer'
                  : 'px-3.5 py-2 text-xs font-medium rounded-lg bg-[#141418] border border-[#2C2C34] text-[#ECECEF] hover:border-[var(--accent-secondary)] cursor-pointer'
              "
            >
              B Wins ({{ rightProfile().sizeTier }})
            </button>
          </div>
        </div>
      } @else {
        <!-- Clean Specification Preview Before First Battle -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="atelier-panel atelier-card-gold rounded-xl p-5 space-y-2">
            <p class="text-xs font-mono text-[var(--accent-bright)]">A · {{ leftProfile().label }}</p>
            <p class="text-sm text-[#B5B7C0]">{{ leftProfile().styleNote }}</p>
            <p class="text-xs font-mono text-[#8E919B] tabular-nums">
              ~{{ leftProfile().baseTokPerSec }} tok/s · {{ leftProfile().vramOverheadGb.toFixed(2) }} GB VRAM · {{ leftProfile().baseLatencyMs }} ms P50 · {{ leftProfile().toolAccuracy }}% Tool JSON
            </p>
          </div>
          <div class="atelier-panel atelier-card-copper rounded-xl p-5 space-y-2">
            <p class="text-xs font-mono text-[var(--accent-secondary)]">B · {{ rightProfile().label }}</p>
            <p class="text-sm text-[#B5B7C0]">{{ rightProfile().styleNote }}</p>
            <p class="text-xs font-mono text-[#8E919B] tabular-nums">
              ~{{ rightProfile().baseTokPerSec }} tok/s · {{ rightProfile().vramOverheadGb.toFixed(2) }} GB VRAM · {{ rightProfile().baseLatencyMs }} ms P50 · {{ rightProfile().toolAccuracy }}% Tool JSON
            </p>
          </div>
        </div>
      }

      <!-- Local Win Leaderboard -->
      @if (leaderboard().length > 0) {
        <div class="atelier-panel rounded-xl p-5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-mono uppercase tracking-wider text-[#C0C2C9]">
              Local Arena Tally ({{ votesHistory().length }} rounds)
            </h3>
            <button
              type="button"
              (click)="clearVotes()"
              class="text-xs text-[#7D808A] hover:text-[var(--accent-secondary)] cursor-pointer"
            >
              Reset Tally
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            @for (item of leaderboard(); track item.id) {
              <div class="p-3 rounded-lg bg-[#0B0B0E] border border-[#222228] flex items-center justify-between gap-2 text-xs">
                <span class="text-[#ECECEF] truncate">{{ item.label }}</span>
                <span class="font-mono text-[var(--accent-bright)] shrink-0 tabular-nums">{{ item.wins }} wins</span>
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class SakthaiArenaComponent {
  private readonly api = inject(StudioApiService);
  private readonly audio = inject(MetallicAudioService);

  @Output() openTab = new EventEmitter<StudioTab>();

  readonly checkpoints = CHECKPOINTS;
  readonly stages = SAK_CYCLE_FLOW_STAGES;
  readonly activeLocalModel = this.api.activeSakthaiModel;

  readonly leftId = signal<string>("sakthai-0.5b-v9-q4");
  readonly rightId = signal<string>("sakthai-3b-v8.1-q4");
  readonly selectedStage = signal<HouseOfSakAgentId>("dream");
  readonly promptText = signal<string>(SAK_CYCLE_FLOW_STAGES[0].prompt);
  readonly running = signal<boolean>(false);

  readonly leftOutput = signal<ArenaSideOutput | null>(null);
  readonly rightOutput = signal<ArenaSideOutput | null>(null);
  readonly currentVote = signal<"left" | "right" | "tie" | null>(null);
  readonly votesHistory = signal<ArenaRoundRecord[]>(this.loadVotes());

  readonly leftProfile = computed(
    () => CHECKPOINTS.find((c) => c.id === this.leftId()) ?? CHECKPOINTS[0]
  );
  readonly rightProfile = computed(
    () => CHECKPOINTS.find((c) => c.id === this.rightId()) ?? CHECKPOINTS[4]
  );

  readonly activeLeftTokPerSec = computed(
    () => this.leftOutput()?.tokensPerSec ?? this.leftProfile().baseTokPerSec
  );
  readonly activeRightTokPerSec = computed(
    () => this.rightOutput()?.tokensPerSec ?? this.rightProfile().baseTokPerSec
  );

  readonly vramDeltaSummary = computed(() => {
    const l = this.leftProfile().vramOverheadGb;
    const r = this.rightProfile().vramOverheadGb;
    const diff = Number(Math.abs(l - r).toFixed(2));
    if (diff < 0.05) return "Identical VRAM overhead (~" + l.toFixed(2) + " GB)";
    return l < r
      ? `A uses ${diff} GB less VRAM (${l.toFixed(2)} vs ${r.toFixed(2)} GB)`
      : `B uses ${diff} GB less VRAM (${r.toFixed(2)} vs ${l.toFixed(2)} GB)`;
  });

  tokBarPct(tokPerSec: number): number {
    return Math.max(10, Math.min(100, Math.round((tokPerSec / 50) * 100)));
  }

  vramBarPct(vramGb: number): number {
    return Math.max(12, Math.min(100, Math.round((vramGb / 3.2) * 100)));
  }

  readonly speedDeltaSummary = computed(() => {
    const l = this.leftOutput();
    const r = this.rightOutput();
    if (!l || !r) return "—";
    if (l.tokensPerSec >= r.tokensPerSec) {
      const ratio = (l.tokensPerSec / Math.max(0.1, r.tokensPerSec)).toFixed(1);
      return `A is ${ratio}x faster (${l.tokensPerSec} vs ${r.tokensPerSec} tok/s)`;
    }
    const ratio = (r.tokensPerSec / Math.max(0.1, l.tokensPerSec)).toFixed(1);
    return `B is ${ratio}x faster (${r.tokensPerSec} vs ${l.tokensPerSec} tok/s)`;
  });

  readonly leaderboard = computed(() => {
    const counts = new Map<string, number>();
    for (const v of this.votesHistory()) {
      if (v.winner === "left") counts.set(v.leftId, (counts.get(v.leftId) ?? 0) + 1);
      if (v.winner === "right") counts.set(v.rightId, (counts.get(v.rightId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, wins]) => ({
        id,
        label: CHECKPOINTS.find((c) => c.id === id)?.label ?? id,
        wins,
      }))
      .sort((a, b) => b.wins - a.wins)
      .slice(0, 3);
  });

  onStageChange(stageId: HouseOfSakAgentId) {
    this.selectedStage.set(stageId);
    const match = this.stages.find((s) => s.id === stageId);
    if (match) {
      this.promptText.set(match.prompt);
    }
  }

  swapModels() {
    const prevLeft = this.leftId();
    this.leftId.set(this.rightId());
    this.rightId.set(prevLeft);
  }

  async runComparison() {
    const prompt = this.promptText().trim();
    if (!prompt || this.running()) return;

    this.running.set(true);
    this.currentVote.set(null);

    try {
      const left = this.leftProfile();
      const right = this.rightProfile();
      const active = this.activeLocalModel();

      const [leftRes, rightRes] = await Promise.all([
        this.evaluateCheckpoint(left, prompt, active?.id === left.id),
        this.evaluateCheckpoint(right, prompt, active?.id === right.id),
      ]);

      this.leftOutput.set(leftRes);
      this.rightOutput.set(rightRes);
      this.audio.playBenchmarkComplete(true);
    } finally {
      this.running.set(false);
    }
  }

  private async evaluateCheckpoint(
    cp: ArenaCheckpointProfile,
    prompt: string,
    isLoadedLocally: boolean
  ): Promise<ArenaSideOutput> {
    if (isLoadedLocally) {
      try {
        const res = await this.api.streamSakthaiChat(
          {
            message: prompt,
            persona: this.selectedStage(),
            history: [],
            temperature: 0.3,
            maxTokens: 280,
          },
          { onToken: () => undefined }
        );
        const hasTool = /<tool_call>[\s\S]*?<\/tool_call>/i.test(res.text);
        return {
          checkpointId: cp.id,
          label: cp.label,
          mode: "live_local",
          response: res.text,
          latencyMs: res.latencyMs,
          tokensPerSec: res.tokensPerSec,
          vramOverheadGb: cp.vramOverheadGb,
          weightsGb: cp.weightsGb,
          kvCacheGb: cp.kvCacheGb,
          toolValid: hasTool,
          estimatedScore: Number(
            Math.min(99, (cp.toolAccuracy + cp.bilingualScore) / 2 + (hasTool ? 1.5 : 0)).toFixed(1)
          ),
        };
      } catch {
        // Fallback to calibrated preview if local runtime was unloaded mid-request
      }
    }

    const stage = this.stages.find((s) => s.id === this.selectedStage()) ?? this.stages[0];
    const isLarge = cp.sizeTier === "3.0B";
    const isMid = cp.sizeTier === "1.5B";

    const response = isLarge
      ? `**[${stage.label} · ${stage.thai}] — ${cp.label}**\n\n${stage.principle}\n\n1. **Clarify Scope:** Align your prompt ("${prompt.slice(0, 72)}${prompt.length > 72 ? "..." : ""}") with a measurable 3-step local execution plan.\n2. **Bilingual Structure:** Maintain natural Thai/English clarity while enforcing strict JSON tool boundaries.\n3. **Next Sak Stage:** ${stage.nextHint}\n\n\`\`\`json\n${stage.toolPreview}\n\`\`\``
      : isMid
        ? `**[${stage.label} · ${stage.thai}] — ${cp.label}**\n\n- **Focus:** ${stage.essence}\n- **Action Plan:** Break "${prompt.slice(0, 64)}${prompt.length > 64 ? "..." : ""}" into verifiable milestones with local GGUF checks.\n\n\`\`\`json\n${stage.toolPreview}\n\`\`\``
        : `**[${stage.label}] — Fast Edge Response (${cp.sizeTier})**\n\n${stage.essence} Ready for rapid local CPU execution.\n\n\`\`\`json\n${stage.toolPreview}\n\`\`\``;

    return {
      checkpointId: cp.id,
      label: cp.label,
      mode: "calibrated_preview",
      response,
      latencyMs: cp.baseLatencyMs,
      tokensPerSec: cp.baseTokPerSec,
      vramOverheadGb: cp.vramOverheadGb,
      weightsGb: cp.weightsGb,
      kvCacheGb: cp.kvCacheGb,
      toolValid: true,
      estimatedScore: Number(((cp.toolAccuracy + cp.bilingualScore) / 2).toFixed(1)),
    };
  }

  castVote(winner: "left" | "right" | "tie") {
    this.currentVote.set(winner);
    const rec: ArenaRoundRecord = {
      id: `vote-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: this.selectedStage(),
      prompt: this.promptText().slice(0, 120),
      leftId: this.leftId(),
      rightId: this.rightId(),
      winner,
    };
    const next = [rec, ...this.votesHistory()].slice(0, 50);
    this.votesHistory.set(next);
    this.saveVotes(next);
  }

  clearVotes() {
    this.votesHistory.set([]);
    this.saveVotes([]);
  }

  private loadVotes(): ArenaRoundRecord[] {
    try {
      const raw = localStorage.getItem(ARENA_HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveVotes(list: ArenaRoundRecord[]) {
    try {
      localStorage.setItem(ARENA_HISTORY_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }
}
