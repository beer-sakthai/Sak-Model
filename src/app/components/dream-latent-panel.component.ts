import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Output, computed, signal } from "@angular/core";
import {
  DREAM_DRIFT_OPTIONS,
  DREAM_SEED_ARCHETYPES,
  computeDreamLatentReport,
  latentToSvg,
  type DreamDriftRadius,
  type DreamInterpolationMode,
  type DreamSeedArchetypeId,
} from "../utils/dream-latent-space";

@Component({
  selector: "app-dream-latent-panel",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sak-modal-surface rounded-xl bg-[#100E0A] border border-[#3E3219] overflow-hidden">
      <!-- Expansion Header Bar -->
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#16120B]">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#C0C2C9]">
            <span class="text-[var(--accent-bright)] font-semibold">
              Dream Lab · Conceptual Seed Discovery &amp; Latent Space
            </span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="text-[#ECECEF] font-semibold">
              {{ activeReport().posture }}
            </span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[#9EA0AA]">
              Seed #{{ activeReport().seedNumber }}
            </span>
          </div>
          <p class="text-xs text-[#9EA0AA]">
            Interpolate conceptual archetypes across SLERP/LERP geodesics, tune latent drift, and surface bilingual product seeds.
          </p>
        </div>

        <button
          type="button"
          [attr.aria-expanded]="expanded()"
          aria-controls="dreamLatentExpansionBody"
          (click)="expanded.set(!expanded())"
          class="px-4 py-2 text-xs font-semibold text-[var(--accent-bright)] bg-[#1F1A0F] border border-[#52401E] hover:border-[var(--accent)] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {{ expanded() ? 'Collapse Panel' : 'Expand Latent Panel' }}
        </button>
      </div>

      <!-- Expandable Latent Manifold & Conceptual Seed Discovery Body -->
      <div
        id="dreamLatentExpansionBody"
        class="sak-collapse"
        [class.sak-collapse-open]="expanded()"
        [attr.aria-hidden]="!expanded()"
        [attr.inert]="!expanded() ? '' : null"
      >
        <div class="sak-collapse-inner">
          <div class="p-4 sm:p-5 border-t border-[#2E2514] bg-[#0B0A08] space-y-5">
          <!-- Dual-Seed Archetype Selectors -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div class="md:col-span-6 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Origin Seed (A)</span>
                <span class="font-mono text-[11px] text-[var(--accent-bright)]">
                  {{ activeReport().seedA.thaiLabel }}
                </span>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                @for (arch of archetypes; track arch.id) {
                  <button
                    type="button"
                    (click)="selectedSeedA.set(arch.id)"
                    [class]="
                      selectedSeedA() === arch.id
                        ? 'px-3 py-2 text-left rounded-lg bg-[#1F1A0F] border border-[var(--accent)] cursor-pointer transition-colors'
                        : 'px-3 py-2 text-left rounded-lg bg-[#12100C] border border-[#2B2314] hover:border-[#4D3D1E] cursor-pointer transition-colors'
                    "
                  >
                    <p class="text-xs font-semibold text-[#ECECEF] whitespace-nowrap">{{ arch.shortLabel }}</p>
                    <p class="text-[11px] font-mono text-[#8E919B] mt-0.5 truncate">{{ arch.cluster }}</p>
                  </button>
                }
              </div>
            </div>

            <div class="md:col-span-6 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Target Blend Seed (B)</span>
                <span class="font-mono text-[11px] text-[var(--accent-secondary)]">
                  {{ activeReport().seedB.thaiLabel }}
                </span>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                @for (arch of archetypes; track arch.id) {
                  <button
                    type="button"
                    (click)="selectedSeedB.set(arch.id)"
                    [class]="
                      selectedSeedB() === arch.id
                        ? 'px-3 py-2 text-left rounded-lg bg-[#1E1610] border border-[var(--accent-secondary)] cursor-pointer transition-colors'
                        : 'px-3 py-2 text-left rounded-lg bg-[#12100C] border border-[#2B2314] hover:border-[#4D3D1E] cursor-pointer transition-colors'
                    "
                  >
                    <p class="text-xs font-semibold text-[#ECECEF] whitespace-nowrap">{{ arch.shortLabel }}</p>
                    <p class="text-[11px] font-mono text-[#8E919B] mt-0.5 truncate">{{ arch.cluster }}</p>
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Interpolation Mode, Alpha Blend & Drift Radius Controls -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-[#241E12]">
            <div class="lg:col-span-4 space-y-2">
              <span class="block text-xs font-medium text-[#ECECEF]">Manifold Interpolation</span>
              <div class="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  (click)="selectedInterpolation.set('slerp')"
                  [class]="
                    selectedInterpolation() === 'slerp'
                      ? 'px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1F1A0F] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                      : 'px-3 py-2 text-xs font-mono rounded-lg bg-[#12100C] border border-[#2B2314] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                  "
                >
                  SLERP Arc
                </button>
                <button
                  type="button"
                  (click)="selectedInterpolation.set('lerp')"
                  [class]="
                    selectedInterpolation() === 'lerp'
                      ? 'px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#1F1A0F] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                      : 'px-3 py-2 text-xs font-mono rounded-lg bg-[#12100C] border border-[#2B2314] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                  "
                >
                  Linear LERP
                </button>
              </div>
              <p class="text-[11px] text-[#7D808A]">
                SLERP travels along the unit hypersphere to preserve conceptual density.
              </p>
            </div>

            <div class="lg:col-span-4 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <label for="dreamAlphaSlider" class="font-medium text-[#ECECEF]">
                  Blend Ratio (α)
                </label>
                <span class="font-mono text-[11px] text-[var(--accent-bright)] tabular-nums">
                  α = {{ activeReport().alpha.toFixed(2) }}
                </span>
              </div>
              <input
                id="dreamAlphaSlider"
                type="range"
                min="0"
                max="1"
                step="0.05"
                [value]="selectedAlpha()"
                (input)="onAlphaInput($event)"
                aria-label="Latent interpolation blend ratio alpha"
                class="w-full accent-[var(--accent)] cursor-pointer"
              />
              <div class="flex items-center justify-between text-[11px] font-mono text-[#8E919B]">
                <span>0.00 ({{ activeReport().seedA.shortLabel }})</span>
                <span>1.00 ({{ activeReport().seedB.shortLabel }})</span>
              </div>
            </div>

            <div class="lg:col-span-4 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Semantic Drift Radius</span>
                <button
                  type="button"
                  (click)="discoverNextSeed()"
                  class="px-2.5 py-0.5 text-[11px] font-mono text-[var(--accent-bright)] bg-[#1A160B] border border-[#4D3D1E] hover:border-[var(--accent)] rounded-md cursor-pointer whitespace-nowrap"
                >
                  Next Seed #{{ seedNumber() + 1 }}
                </button>
              </div>
              <div class="grid grid-cols-3 gap-1.5">
                @for (opt of driftOptions; track opt.value) {
                  <button
                    type="button"
                    (click)="selectedDrift.set(opt.value)"
                    [class]="
                      selectedDrift() === opt.value
                        ? 'px-2 py-2 text-[11px] font-mono font-semibold rounded-lg bg-[#1F1A0F] border border-[var(--accent)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                        : 'px-2 py-2 text-[11px] font-mono rounded-lg bg-[#12100C] border border-[#2B2314] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                    "
                  >
                    {{ opt.value }}
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Live Latent Space Telemetry Strip -->
          @if (activeReport(); as rep) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#2F2616] border border-[#2F2616] rounded-xl overflow-hidden font-mono tabular-nums">
              <div class="p-3.5 bg-[#110F0B]">
                <p class="text-[11px] font-sans text-[#8E919B]">Top Seed Affinity</p>
                <p class="text-lg font-semibold text-[var(--accent-bright)] mt-0.5">
                  {{ rep.topSeed.cosineAffinityPct }}%
                </p>
                <p class="text-[11px] text-[#9EA0AA] truncate">{{ rep.topSeed.cluster }}</p>
              </div>
              <div class="p-3.5 bg-[#110F0B]">
                <p class="text-[11px] font-sans text-[#8E919B]">Latent Novelty</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.noveltyScorePct }}%
                </p>
                <p class="text-[11px] text-[#8E919B]">{{ rep.posture }}</p>
              </div>
              <div class="p-3.5 bg-[#110F0B]">
                <p class="text-[11px] font-sans text-[#8E919B]">Conceptual Coherence</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.coherenceScorePct }}%
                </p>
                <p class="text-[11px] text-[#8E919B]">Ω = {{ rep.geodesicAngleDeg }}°</p>
              </div>
              <div class="p-3.5 bg-[#110F0B]">
                <p class="text-[11px] font-sans text-[#8E919B]">Probe Coordinates</p>
                <p class="text-sm font-semibold text-[#ECECEF] mt-1">
                  ({{ rep.probeX }}, {{ rep.probeY }})
                </p>
                <p class="text-[11px] text-[#8E919B]">
                  A {{ rep.cosineSimAPct }}% · B {{ rep.cosineSimBPct }}%
                </p>
              </div>
            </div>

            <!-- Interactive 2D Latent Manifold Map & Discovered Conceptual Seeds -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div class="lg:col-span-5 p-4 rounded-xl bg-[#0E0D0A] border border-[#2C2415] flex flex-col justify-between gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[#ECECEF]">2D Latent Manifold Projection</span>
                  <span class="text-[11px] font-mono text-[#8E919B]">
                    {{ rep.interpolationMode === 'slerp' ? 'Spherical Geodesic' : 'Euclidean Chord' }}
                  </span>
                </div>

                <svg
                  viewBox="0 0 360 220"
                  class="w-full h-auto rounded-lg bg-[#080706] border border-[#221C11] select-none"
                  role="img"
                  [attr.aria-label]="'2D latent manifold projection from ' + rep.seedA.name + ' to ' + rep.seedB.name"
                >
                  <!-- Subtle Coordinate Grid -->
                  <line x1="180" y1="12" x2="180" y2="208" stroke="#1E1910" stroke-dasharray="3 3" />
                  <line x1="16" y1="110" x2="344" y2="110" stroke="#1E1910" stroke-dasharray="3 3" />

                  <!-- Interpolation Path (SLERP Arc or LERP Line) -->
                  <path
                    [attr.d]="rep.interpolationPathD"
                    fill="none"
                    stroke="#E5C158"
                    stroke-width="2"
                    stroke-dasharray="5 3"
                  />

                  <!-- Affinity Hairlines from Probe to Discovered Neighbors -->
                  @for (nb of rep.discoveredSeeds; track nb.id) {
                    <line
                      [attr.x1]="probeSvg().sx"
                      [attr.y1]="probeSvg().sy"
                      [attr.x2]="mapPoint(nb.x, nb.y).sx"
                      [attr.y2]="mapPoint(nb.x, nb.y).sy"
                      stroke="#D68E5C"
                      stroke-opacity="0.35"
                      stroke-width="1"
                    />
                    <circle
                      [attr.cx]="mapPoint(nb.x, nb.y).sx"
                      [attr.cy]="mapPoint(nb.x, nb.y).sy"
                      r="3.2"
                      fill="#D68E5C"
                    />
                  }

                  <!-- Semantic Drift Halo around Probe -->
                  <circle
                    [attr.cx]="probeSvg().sx"
                    [attr.cy]="probeSvg().sy"
                    [attr.r]="12 + rep.driftRadius * 34"
                    fill="#D4AF37"
                    fill-opacity="0.09"
                    stroke="#D4AF37"
                    stroke-opacity="0.38"
                    stroke-width="1"
                  />

                  <!-- 4 Archetype Anchor Nodes -->
                  @for (arch of archetypes; track arch.id) {
                    <g
                      (click)="selectArchetypeFromMap(arch.id)"
                      class="cursor-pointer"
                    >
                      <circle
                        [attr.cx]="mapPoint(arch.x, arch.y).sx"
                        [attr.cy]="mapPoint(arch.x, arch.y).sy"
                        [attr.r]="arch.id === rep.seedA.id || arch.id === rep.seedB.id ? 6 : 4.2"
                        [attr.fill]="
                          arch.id === rep.seedA.id
                            ? '#E5C158'
                            : arch.id === rep.seedB.id
                              ? '#D68E5C'
                              : '#4E505B'
                        "
                        stroke="#080706"
                        stroke-width="1.5"
                      />
                      <text
                        [attr.x]="mapPoint(arch.x, arch.y).sx"
                        [attr.y]="mapPoint(arch.x, arch.y).sy + (arch.y > 0 ? -10 : 16)"
                        text-anchor="middle"
                        fill="#C0C2C9"
                        font-family="JetBrains Mono, monospace"
                        font-size="9"
                      >
                        {{ arch.shortLabel }}
                      </text>
                    </g>
                  }

                  <!-- Active Latent Probe Crosshair -->
                  <circle
                    [attr.cx]="probeSvg().sx"
                    [attr.cy]="probeSvg().sy"
                    r="5.5"
                    fill="#F0D37A"
                    stroke="#080706"
                    stroke-width="1.8"
                  />
                </svg>

                <p class="text-[11px] font-mono text-[#8E919B]">
                  Click any archetype anchor on the map to retarget Blend Seed B.
                </p>
              </div>

              <div class="lg:col-span-7 border border-[#2C2415] rounded-xl overflow-hidden bg-[#0E0D0A]">
                <div class="px-4 py-2.5 bg-[#16120B] border-b border-[#2C2415] flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[#ECECEF]">
                    Discovered Conceptual Seeds (Seed #{{ rep.seedNumber }})
                  </span>
                  <span class="text-[11px] font-mono text-[#8E919B]">
                    Cosine Ranked
                  </span>
                </div>
                <div class="divide-y divide-[#211B10]">
                  @for (seed of rep.discoveredSeeds; track seed.id; let isFirst = $first) {
                    <div
                      [class]="
                        isFirst
                          ? 'px-4 py-3 bg-[#17130B] flex items-center justify-between gap-3'
                          : 'px-4 py-2.5 flex items-center justify-between gap-3'
                      "
                    >
                      <div class="min-w-0">
                        <p class="text-xs font-semibold text-[#ECECEF] truncate">{{ seed.title }}</p>
                        <p class="text-[11px] text-[#9EA0AA] truncate mt-0.5">
                          {{ seed.thaiHint }} · <span class="font-mono text-[#8E919B]">{{ seed.cluster }}</span>
                        </p>
                      </div>
                      <div class="text-right font-mono tabular-nums shrink-0">
                        <p class="text-xs font-semibold text-[var(--accent-bright)]">
                          {{ seed.cosineAffinityPct }}%
                        </p>
                        <p class="text-[11px] text-[#8E919B]">{{ seed.role }}</p>
                      </div>
                    </div>
                  }
                </div>
              </div>
            </div>

            <!-- Reproducible Conceptual Seed Brief JSON -->
            <div class="p-4 rounded-xl bg-[#0E0D0A] border border-[#2C2415] space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[#ECECEF]">
                  Conceptual Seed Manifest (Reproducible Latent Spec)
                </span>
                <button
                  type="button"
                  (click)="copySeedBrief()"
                  class="px-3 py-1 text-[11px] font-mono text-[#ECECEF] bg-[#1A160D] border border-[#45371B] hover:border-[var(--accent)] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  {{ copiedBrief() ? 'Brief Copied' : 'Copy Seed Brief' }}
                </button>
              </div>
              <pre class="p-3 rounded-lg bg-[#080705] border border-[#221C11] text-[11px] font-mono text-[#D2D4DC] overflow-x-auto leading-relaxed m-0">{{ rep.seedBriefJson }}</pre>
            </div>
          }

          <!-- Footer Controls -->
          <div class="pt-3 border-t border-[#241E12] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              (click)="resetLatentSpace()"
              class="px-3.5 py-2 text-xs font-medium text-[#9EA0AA] bg-[#15120C] border border-[#382D18] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset Latent Space
            </button>
            <button
              type="button"
              (click)="sendToChat()"
              class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Send Seed to Chat
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DreamLatentPanelComponent {
  @Output() sendLatentPrompt = new EventEmitter<string>();

  readonly archetypes = DREAM_SEED_ARCHETYPES;
  readonly driftOptions = DREAM_DRIFT_OPTIONS;

  readonly expanded = signal<boolean>(false);
  readonly selectedSeedA = signal<DreamSeedArchetypeId>("sovereign-edge");
  readonly selectedSeedB = signal<DreamSeedArchetypeId>("bilingual-empathy");
  readonly selectedInterpolation = signal<DreamInterpolationMode>("slerp");
  readonly selectedAlpha = signal<number>(0.5);
  readonly selectedDrift = signal<DreamDriftRadius>(0.45);
  readonly seedNumber = signal<number>(42);
  readonly copiedBrief = signal<boolean>(false);

  readonly activeReport = computed(() =>
    computeDreamLatentReport(
      this.selectedSeedA(),
      this.selectedSeedB(),
      this.selectedInterpolation(),
      this.selectedAlpha(),
      this.selectedDrift(),
      this.seedNumber()
    )
  );

  readonly probeSvg = computed(() =>
    latentToSvg(this.activeReport().probeX, this.activeReport().probeY)
  );

  mapPoint(x: number, y: number): { sx: number; sy: number } {
    return latentToSvg(x, y);
  }

  onAlphaInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;
    const val = Number(target.value);
    if (Number.isFinite(val)) {
      this.selectedAlpha.set(val);
    }
  }

  discoverNextSeed(): void {
    this.seedNumber.update((n) => n + 1);
  }

  selectArchetypeFromMap(id: DreamSeedArchetypeId): void {
    this.selectedSeedB.set(id);
  }

  resetLatentSpace(): void {
    this.selectedSeedA.set("sovereign-edge");
    this.selectedSeedB.set("bilingual-empathy");
    this.selectedInterpolation.set("slerp");
    this.selectedAlpha.set(0.5);
    this.selectedDrift.set(0.45);
    this.seedNumber.set(42);
  }

  async copySeedBrief(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.activeReport().seedBriefJson);
    } catch {
      // Clipboard API may be unavailable in headless contexts
    }
    this.copiedBrief.set(true);
    setTimeout(() => this.copiedBrief.set(false), 1800);
  }

  sendToChat(): void {
    this.sendLatentPrompt.emit(this.activeReport().chatPrompt);
  }
}
