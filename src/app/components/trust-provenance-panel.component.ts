import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Output, computed, signal } from "@angular/core";
import {
  TRUST_GGUF_ARTIFACTS,
  TRUST_TAMPER_SCENARIOS,
  computeTrustProvenanceReport,
  shortDigest,
  type TrustArtifactId,
  type TrustHashMode,
  type TrustTamperMode,
} from "../utils/trust-provenance";

@Component({
  selector: "app-trust-provenance-panel",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sak-modal-surface rounded-xl bg-[#0D0E12] border border-[#363946] overflow-hidden">
      <!-- Expansion Header Bar -->
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#12131A]">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono text-[#C0C2C9]">
            <span class="text-[#ECECEF] font-semibold">Trust Lab · Verifiable Provenance &amp; Tamper-Evident Weights</span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span
              [class]="
                activeReport().verdict === 'Verified Intact'
                  ? 'text-[var(--accent-bright)] font-semibold'
                  : 'text-[var(--accent-secondary)] font-semibold'
              "
            >
              {{ activeReport().verdict }}
            </span>
            <span aria-hidden="true" class="text-[#565863]">·</span>
            <span class="tabular-nums text-[#9EA0AA]">
              {{ activeReport().intactShardCount }} / {{ activeReport().totalShardCount }} shards
            </span>
          </div>
          <p class="text-xs text-[#9EA0AA]">
            Verify live SHA-256 &amp; Merkle tensor shard hashes, test tamper-evidence detection, and inspect SLSA provenance steps.
          </p>
        </div>

        <button
          type="button"
          [attr.aria-expanded]="expanded()"
          aria-controls="trustProvenanceExpansionBody"
          (click)="expanded.set(!expanded())"
          class="px-4 py-2 text-xs font-semibold text-[#ECECEF] bg-[#191B24] border border-[#404454] hover:border-[var(--accent)] hover:text-[var(--accent-bright)] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {{ expanded() ? 'Collapse Panel' : 'Expand Trust Panel' }}
        </button>
      </div>

      <!-- Expandable Provenance & Cryptographic Verification Body -->
      <div
        id="trustProvenanceExpansionBody"
        class="sak-collapse"
        [class.sak-collapse-open]="expanded()"
        [attr.aria-hidden]="!expanded()"
        [attr.inert]="!expanded() ? '' : null"
      >
        <div class="sak-collapse-inner">
          <div class="p-4 sm:p-5 border-t border-[#262834] bg-[#090A0D] space-y-5">
          <!-- Artifact Selector & Verification Mode -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div class="md:col-span-8 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#ECECEF]">Official SakThai GGUF Artifact</span>
                <span class="font-mono text-[11px] text-[#8E919B]">
                  {{ activeReport().artifact.repoId }}
                </span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                @for (art of artifacts; track art.id) {
                  <button
                    type="button"
                    (click)="selectedArtifactId.set(art.id)"
                    [class]="
                      selectedArtifactId() === art.id
                        ? 'px-3 py-2 text-left rounded-lg bg-[#181A24] border border-[#D2D4DC] cursor-pointer transition-colors'
                        : 'px-3 py-2 text-left rounded-lg bg-[#0F1016] border border-[#242632] hover:border-[#3D4052] cursor-pointer transition-colors'
                    "
                  >
                    <p class="text-xs font-semibold text-[#ECECEF] whitespace-nowrap">{{ art.name }}</p>
                    <p class="text-[11px] font-mono text-[#8E919B] tabular-nums mt-0.5">
                      {{ art.quantization }} · {{ art.sizeLabel }}
                    </p>
                  </button>
                }
              </div>
            </div>

            <div class="md:col-span-4 space-y-2">
              <span class="block text-xs font-medium text-[#ECECEF]">Hash Verification Mode</span>
              <div class="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  (click)="selectedHashMode.set('sha256')"
                  [class]="
                    selectedHashMode() === 'sha256'
                      ? 'px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#181A24] border border-[#D2D4DC] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                      : 'px-3 py-2 text-xs font-mono rounded-lg bg-[#0F1016] border border-[#242632] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                  "
                >
                  SHA-256 File
                </button>
                <button
                  type="button"
                  (click)="selectedHashMode.set('merkle')"
                  [class]="
                    selectedHashMode() === 'merkle'
                      ? 'px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#181A24] border border-[#D2D4DC] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap'
                      : 'px-3 py-2 text-xs font-mono rounded-lg bg-[#0F1016] border border-[#242632] text-[#9EA0AA] hover:text-[#ECECEF] cursor-pointer whitespace-nowrap'
                  "
                >
                  Merkle Tree
                </button>
              </div>
              <p class="text-[11px] text-[#7D808A]">
                Merkle hashing pinpoints exact altered tensor blocks without re-reading the entire file.
              </p>
            </div>
          </div>

          <!-- Tamper-Evidence Fault Simulation Controls -->
          <div class="space-y-2 pt-4 border-t border-[#1F212B]">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[#ECECEF]">Tamper-Evidence Verification Test</span>
              <span class="font-mono text-[11px] text-[#8E919B]">
                Simulate corruption or signature failure to verify detection
              </span>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              @for (sc of tamperScenarios; track sc.id) {
                <button
                  type="button"
                  (click)="selectedTamperMode.set(sc.id)"
                  [class]="
                    selectedTamperMode() === sc.id
                      ? 'p-2.5 text-left rounded-lg bg-[#181A24] border border-[#D2D4DC] cursor-pointer transition-colors'
                      : 'p-2.5 text-left rounded-lg bg-[#0F1016] border border-[#242632] hover:border-[#3D4052] cursor-pointer transition-colors'
                  "
                >
                  <p
                    [class]="
                      selectedTamperMode() === sc.id
                        ? 'text-xs font-semibold text-[var(--accent-bright)]'
                        : 'text-xs font-semibold text-[#ECECEF]'
                    "
                  >
                    {{ sc.label }}
                  </p>
                  <p class="text-[11px] text-[#9EA0AA] mt-0.5 leading-snug">{{ sc.description }}</p>
                </button>
              }
            </div>
          </div>

          <!-- Live Verification Telemetry Strip -->
          @if (activeReport(); as rep) {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#252734] border border-[#252734] rounded-xl overflow-hidden font-mono tabular-nums">
              <div class="p-3.5 bg-[#0E0F14]">
                <p class="text-[11px] font-sans text-[#8E919B]">Integrity Verdict</p>
                <p
                  [class]="
                    rep.verdict === 'Verified Intact'
                      ? 'text-sm font-semibold text-[var(--accent-bright)] mt-1'
                      : 'text-sm font-semibold text-[var(--accent-secondary)] mt-1'
                  "
                >
                  {{ rep.verdict }}
                </p>
                <p class="text-[11px] text-[#7D808A] mt-0.5">
                  {{ rep.signatureVerified ? 'Signature valid' : 'Action required' }}
                </p>
              </div>
              <div class="p-3.5 bg-[#0E0F14]">
                <p class="text-[11px] font-sans text-[#8E919B]">Verified Shards</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.intactShardCount }} / {{ rep.totalShardCount }} shards
                </p>
                <p class="text-[11px] text-[#7D808A]">{{ rep.artifact.tensorCount }} tensors</p>
              </div>
              <div class="p-3.5 bg-[#0E0F14]">
                <p class="text-[11px] font-sans text-[#8E919B]">Provenance Standard</p>
                <p class="text-sm font-semibold text-[#ECECEF] mt-1">
                  {{ rep.artifact.slsaLevel }}
                </p>
                <p class="text-[11px] text-[#7D808A] truncate">{{ rep.artifact.signerIdentity }}</p>
              </div>
              <div class="p-3.5 bg-[#0E0F14]">
                <p class="text-[11px] font-sans text-[#8E919B]">Artifact Footprint</p>
                <p class="text-lg font-semibold text-[#ECECEF] mt-0.5">
                  {{ rep.artifact.sizeLabel }}
                </p>
                <p class="text-[11px] text-[#7D808A]">{{ rep.artifact.quantization }} GGUF</p>
              </div>
            </div>

            <!-- Live Expected vs Observed Cryptographic Digest Comparison -->
            <div class="p-4 rounded-xl bg-[#0C0D12] border border-[#252734] space-y-2.5 font-mono text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[#ECECEF] font-semibold">
                  {{ selectedHashMode() === 'merkle' ? 'SHA-256 Merkle Root Digest' : 'Full GGUF File SHA-256 Digest' }}
                </span>
                <span
                  [class]="
                    expectedActiveDigest() === observedActiveDigest()
                      ? 'text-[var(--accent-bright)]'
                      : 'text-[var(--accent-secondary)] font-semibold'
                  "
                >
                  {{ expectedActiveDigest() === observedActiveDigest() ? 'Digest Match' : 'Digest Mismatch' }}
                </span>
              </div>

              <div class="space-y-1.5 text-[11px] break-all">
                <div class="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <span class="text-[#8E919B] shrink-0 sm:w-20">Expected:</span>
                  <code class="text-[#D2D4DC]">{{ expectedActiveDigest() }}</code>
                </div>
                <div class="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <span class="text-[#8E919B] shrink-0 sm:w-20">Observed:</span>
                  <code
                    [class]="
                      expectedActiveDigest() === observedActiveDigest()
                        ? 'text-[var(--accent-bright)]'
                        : 'text-[var(--accent-secondary)] font-semibold'
                    "
                  >
                    {{ observedActiveDigest() }}
                  </code>
                </div>
              </div>
            </div>

            <!-- 4-Shard Tamper-Evident Tensor Table -->
            <div class="border border-[#252734] rounded-xl overflow-hidden bg-[#0C0D12]">
              <div class="px-4 py-2.5 bg-[#12141C] border-b border-[#252734] flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[#ECECEF]">
                  Tamper-Evident Weight Shards ({{ rep.artifact.filename }})
                </span>
                <span class="text-[11px] font-mono text-[#8E919B]">
                  FIPS 180-4 SHA-256
                </span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-[#252734] text-[11px] font-mono text-[#8E919B] bg-[#101218]">
                      <th class="py-2 px-4">Shard Region</th>
                      <th class="py-2 px-3">Byte Range</th>
                      <th class="py-2 px-3">Observed SHA-256</th>
                      <th class="py-2 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#1B1D26] text-xs font-mono tabular-nums">
                    @for (shard of rep.shards; track shard.id) {
                      <tr [class]="shard.intact ? 'text-[#C0C2C9]' : 'bg-[#1F1510] text-[#ECECEF]'">
                        <td class="py-2.5 px-4 font-sans font-medium text-[#ECECEF] whitespace-nowrap">
                          {{ shard.label }}
                        </td>
                        <td class="py-2.5 px-3 text-[11px] text-[#8E919B] whitespace-nowrap">
                          {{ shard.byteRange }}
                        </td>
                        <td class="py-2.5 px-3 text-[11px] whitespace-nowrap">
                          {{ fmtShort(shard.observedHash) }}
                        </td>
                        <td class="py-2.5 px-4 text-right whitespace-nowrap font-semibold">
                          <span [class]="shard.intact ? 'text-[var(--accent-bright)]' : 'text-[var(--accent-secondary)]'">
                            {{ shard.intact ? 'Match' : 'Mismatch' }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Supply-Chain Provenance Ledger & Offline Verification CLI -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div class="lg:col-span-6 p-4 rounded-xl bg-[#0C0D12] border border-[#252734] space-y-2.5">
                <p class="text-xs font-semibold text-[#ECECEF]">Verifiable Provenance Chain</p>
                <div class="divide-y divide-[#1B1D26] text-xs">
                  @for (step of rep.provenanceSteps; track step.id) {
                    <div class="py-2 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="text-[#ECECEF] truncate">{{ step.label }}</p>
                        <p class="text-[11px] font-mono text-[#8E919B] truncate">
                          {{ step.actor }} · {{ step.digestShort }}
                        </p>
                      </div>
                      <span
                        [class]="
                          step.status === 'Verified'
                            ? 'text-[11px] font-mono text-[var(--accent-bright)] shrink-0'
                            : 'text-[11px] font-mono text-[var(--accent-secondary)] font-semibold shrink-0'
                        "
                      >
                        {{ step.status }}
                      </span>
                    </div>
                  }
                </div>
              </div>

              <div class="lg:col-span-6 p-4 rounded-xl bg-[#0C0D12] border border-[#252734] space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[#ECECEF]">Offline Verification CLI</span>
                  <button
                    type="button"
                    (click)="copyVerifyCli()"
                    class="px-3 py-1 text-[11px] font-mono text-[#ECECEF] bg-[#161822] border border-[#353848] hover:border-[var(--accent)] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {{ copiedCli() ? 'CLI Copied' : 'Copy Verify CLI' }}
                  </button>
                </div>
                <pre class="p-3 rounded-lg bg-[#070709] border border-[#1E202A] text-[11px] font-mono text-[#D2D4DC] overflow-x-auto leading-relaxed m-0">{{ rep.verifyCliCommand }}</pre>
              </div>
            </div>
          }

          <!-- Footer Controls -->
          <div class="pt-3 border-t border-[#1F212B] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              (click)="resetVerification()"
              class="px-3.5 py-2 text-xs font-medium text-[#9EA0AA] bg-[#13141C] border border-[#303342] hover:text-[#ECECEF] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset Verification
            </button>
            <button
              type="button"
              (click)="sendToChat()"
              class="gold-btn px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Send Provenance to Chat
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class TrustProvenancePanelComponent {
  @Output() sendProvenancePrompt = new EventEmitter<string>();

  readonly artifacts = TRUST_GGUF_ARTIFACTS;
  readonly tamperScenarios = TRUST_TAMPER_SCENARIOS;

  readonly expanded = signal<boolean>(false);
  readonly selectedArtifactId = signal<TrustArtifactId>("sakthai-0.5b-v9");
  readonly selectedTamperMode = signal<TrustTamperMode>("clean");
  readonly selectedHashMode = signal<TrustHashMode>("sha256");
  readonly copiedCli = signal<boolean>(false);

  readonly activeReport = computed(() =>
    computeTrustProvenanceReport(
      this.selectedArtifactId(),
      this.selectedTamperMode(),
      this.selectedHashMode()
    )
  );

  readonly expectedActiveDigest = computed(() =>
    this.selectedHashMode() === "merkle"
      ? this.activeReport().expectedRootHash
      : this.activeReport().expectedFileSha256
  );

  readonly observedActiveDigest = computed(() =>
    this.selectedHashMode() === "merkle"
      ? this.activeReport().observedRootHash
      : this.activeReport().observedFileSha256
  );

  fmtShort(hex: string): string {
    return shortDigest(hex, 16);
  }

  resetVerification(): void {
    this.selectedArtifactId.set("sakthai-0.5b-v9");
    this.selectedTamperMode.set("clean");
    this.selectedHashMode.set("sha256");
  }

  async copyVerifyCli(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.activeReport().verifyCliCommand);
    } catch {
      // Clipboard API may be unavailable in headless contexts
    }
    this.copiedCli.set(true);
    setTimeout(() => this.copiedCli.set(false), 1800);
  }

  sendToChat(): void {
    this.sendProvenancePrompt.emit(this.activeReport().chatPrompt);
  }
}
