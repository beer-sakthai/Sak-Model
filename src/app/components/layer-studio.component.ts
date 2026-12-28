import { Component, inject, signal, computed } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { DomSanitizer, type SafeHtml } from "@angular/platform-browser";
import DOMPurify from "dompurify";
import { StudioApiService } from "../services/studio-api.service";

interface ParsedLayer {
  index: number;
  id: string;
  label: string;
  visible: boolean;
  elementCount: number;
}

interface ParsedTextNode {
  index: number;
  text: string;
  layerLabel: string;
}

const STARTER_ARCHITECTURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <g id="canvas-backdrop">
    <rect x="0" y="0" width="960" height="540" fill="#070708" />
    <rect x="28" y="28" width="904" height="484" rx="14" fill="#0F0F12" stroke="#D4AF37" stroke-width="1.5" />
  </g>
  <g id="flow-connectors">
    <path d="M294 216 L356 216" stroke="#B87333" stroke-width="2.5" fill="none" />
    <path d="M294 316 L356 316" stroke="#B87333" stroke-width="2.5" fill="none" />
    <path d="M584 264 L664 176" stroke="#D4AF37" stroke-width="2.5" fill="none" />
    <path d="M584 264 L664 252" stroke="#C0C2C9" stroke-width="2.5" fill="none" />
    <path d="M584 264 L664 328" stroke="#D4AF37" stroke-width="2.5" fill="none" />
    <path d="M584 264 L664 404" stroke="#B87333" stroke-width="2.5" fill="none" />
  </g>
  <g id="training-corpus">
    <rect x="68" y="168" width="226" height="96" rx="10" fill="#16161A" stroke="#C0C2C9" stroke-width="1.5" />
    <text x="88" y="206" fill="#ECECEF" font-family="sans-serif" font-size="16" font-weight="600">sakthai-combined</text>
    <text x="88" y="232" fill="#9EA0AA" font-family="sans-serif" font-size="13">Thai &amp; English Tool Data</text>
    <rect x="68" y="282" width="226" height="84" rx="10" fill="#16161A" stroke="#B87333" stroke-width="1.5" />
    <text x="88" y="318" fill="#ECECEF" font-family="sans-serif" font-size="15" font-weight="600">Qwen2.5 1.5B / 3B</text>
    <text x="88" y="342" fill="#D68E5C" font-family="sans-serif" font-size="13">LoRA &amp; Merged Weights</text>
  </g>
  <g id="core-model">
    <rect x="356" y="176" width="228" height="176" rx="12" fill="#14120B" stroke="#D4AF37" stroke-width="2" />
    <text x="378" y="214" fill="#E5C158" font-family="sans-serif" font-size="12" font-weight="600">1 HUMAN · 7 AI TOOLS</text>
    <text x="378" y="246" fill="#ECECEF" font-family="serif" font-size="22" font-weight="700">SakThai Context</text>
    <text x="378" y="276" fill="#C0C2C9" font-family="sans-serif" font-size="14">Tool-Calling Orchestrator</text>
    <text x="378" y="316" fill="#D68E5C" font-family="monospace" font-size="12">BF16 · PEFT · GGUF Edge</text>
  </g>
  <g id="house-of-sak-agents">
    <rect x="664" y="148" width="224" height="54" rx="10" fill="#16161A" stroke="#D4AF37" stroke-width="1.4" />
    <text x="684" y="180" fill="#E5C158" font-family="sans-serif" font-size="15" font-weight="600">Dream &amp; Hope Agents</text>
    <rect x="664" y="224" width="224" height="54" rx="10" fill="#16161A" stroke="#C0C2C9" stroke-width="1.4" />
    <text x="684" y="256" fill="#ECECEF" font-family="sans-serif" font-size="15" font-weight="600">Care &amp; Joy Agents</text>
    <rect x="664" y="300" width="224" height="54" rx="10" fill="#16161A" stroke="#D4AF37" stroke-width="1.4" />
    <text x="684" y="332" fill="#E5C158" font-family="sans-serif" font-size="15" font-weight="600">Trust &amp; Growth Agents</text>
    <rect x="664" y="376" width="224" height="54" rx="10" fill="#16161A" stroke="#B87333" stroke-width="1.4" />
    <text x="684" y="408" fill="#D68E5C" font-family="sans-serif" font-size="15" font-weight="600">Voice &amp; Edge Runtime</text>
  </g>
  <g id="title-header">
    <text x="68" y="96" fill="#E5C158" font-family="serif" font-size="28" font-weight="700">SakThai · 1 Human. 7 AI Tools.</text>
    <text x="68" y="124" fill="#9EA0AA" font-family="sans-serif" font-size="14">Nanthasit Burankum · Gold, Silver &amp; Copper Architecture Blueprint</text>
  </g>
</svg>`;

const STARTER_SAK_CYCLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <g id="obsidian-frame">
    <rect x="0" y="0" width="960" height="540" fill="#070708" />
    <rect x="28" y="28" width="904" height="484" rx="14" fill="#0F0F12" stroke="#D4AF37" stroke-width="1.5" />
  </g>
  <g id="orbital-rings">
    <circle cx="480" cy="286" r="176" fill="none" stroke="#2C2C33" stroke-width="1.5" stroke-dasharray="6 5" />
    <circle cx="480" cy="286" r="118" fill="none" stroke="#D4AF37" stroke-width="1.5" />
    <circle cx="480" cy="286" r="64" fill="#14120B" stroke="#E5C158" stroke-width="2" />
  </g>
  <g id="sak-core">
    <text x="480" y="280" text-anchor="middle" fill="#E5C158" font-family="serif" font-size="20" font-weight="700">SakThai</text>
    <text x="480" y="302" text-anchor="middle" fill="#C0C2C9" font-family="monospace" font-size="11">HOUSE OF SAK</text>
  </g>
  <g id="stage-dream-hope">
    <rect x="408" y="84" width="144" height="44" rx="8" fill="#16161A" stroke="#D4AF37" stroke-width="1.5" />
    <text x="480" y="111" text-anchor="middle" fill="#E5C158" font-family="sans-serif" font-size="14" font-weight="600">01 · Dream</text>
    <rect x="614" y="176" width="144" height="44" rx="8" fill="#16161A" stroke="#C0C2C9" stroke-width="1.5" />
    <text x="686" y="203" text-anchor="middle" fill="#ECECEF" font-family="sans-serif" font-size="14" font-weight="600">02 · Hope</text>
  </g>
  <g id="stage-care-joy">
    <rect x="614" y="344" width="144" height="44" rx="8" fill="#16161A" stroke="#B87333" stroke-width="1.5" />
    <text x="686" y="371" text-anchor="middle" fill="#D68E5C" font-family="sans-serif" font-size="14" font-weight="600">03 · Care</text>
    <rect x="408" y="442" width="144" height="44" rx="8" fill="#16161A" stroke="#D4AF37" stroke-width="1.5" />
    <text x="480" y="469" text-anchor="middle" fill="#E5C158" font-family="sans-serif" font-size="14" font-weight="600">04 · Joy</text>
  </g>
  <g id="stage-trust-growth">
    <rect x="202" y="344" width="144" height="44" rx="8" fill="#16161A" stroke="#C0C2C9" stroke-width="1.5" />
    <text x="274" y="371" text-anchor="middle" fill="#ECECEF" font-family="sans-serif" font-size="14" font-weight="600">05 · Trust</text>
    <rect x="202" y="176" width="144" height="44" rx="8" fill="#16161A" stroke="#B87333" stroke-width="1.5" />
    <text x="274" y="203" text-anchor="middle" fill="#D68E5C" font-family="sans-serif" font-size="14" font-weight="600">06 · Growth</text>
  </g>
  <g id="crest-title">
    <text x="58" y="72" fill="#E5C158" font-family="serif" font-size="22" font-weight="700">The 6-Stage Sak Cycle</text>
    <text x="58" y="96" fill="#9EA0AA" font-family="monospace" font-size="12">Dream · Hope · Care · Joy · Trust · Growth</text>
  </g>
</svg>`;

const PROMPT_PRESETS = [
  {
    label: "SakThai Architecture",
    prompt:
      "Clean obsidian dark-black technical vector diagram showing Qwen2.5-3B fine-tuned with sakthai-combined datasets into SakThai Context Tool-Calling LLM powering six House of Sak agents. Use ONLY gold (#D4AF37), sterling silver (#C0C2C9), copper (#B87333), and dark obsidian black (#0F0F12) with grouped SVG layers.",
  },
  {
    label: "House of Sak Crest",
    prompt:
      "Luxury minimalist dark obsidian emblem featuring six orbital rings labeled Dream, Hope, Care, Joy, Trust, and Growth in burnished gold, sterling silver, and copper linework on a matte black canvas.",
  },
  {
    label: "GGUF Edge Pipeline",
    prompt:
      "Crisp horizontal technical pipeline diagram showing LoRA Training -> Merge BF16 -> GGUF Q4_K_M Quantization -> Local Laptop Runtime, rendered strictly in dark black, burnished gold, silver, and copper vector layers.",
  },
];

function sanitizeSvg(raw: string): string {
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "defs", "linearGradient", "stop"],
  });
}

function normalizeHex(color: string | null): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [r, g, b] = trimmed.slice(1).split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

@Component({
  selector: "app-layer-studio",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-8">
      <!-- Generator Form -->
      <section class="bg-[#0F0F12] border border-[#26262C] rounded-xl p-6 space-y-5">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p class="text-xs text-[#C87D4B]">
              SakThai Local Vector Studio · Editable Layered SVG &amp; Model Architecture Diagrams
            </p>
            <h1 class="text-2xl font-semibold text-[var(--accent-bright)] mt-1">
              Editable Layer Studio
            </h1>
            <p class="text-sm text-[#B5B7C0] mt-1 max-w-3xl">
              Generate grouped vector graphics or inspect existing SVG blueprints live — toggle layers, reorder groups, edit typography, and swap metallic swatches in real time.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <label class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer transition-colors">
              <input type="file" accept=".svg,image/svg+xml" (change)="handleUploadSvg($event)" class="hidden" />
              <span>Upload SVG</span>
            </label>
            <button
              type="button"
              (click)="loadSakCycleCrest()"
              class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer transition-colors"
            >
              Sak Cycle Crest
            </button>
            <button
              type="button"
              (click)="resetStarter()"
              class="px-3.5 py-2 text-xs font-medium text-[#ECECEF] bg-[#16161A] border border-[#2C2C33] rounded-lg hover:border-[var(--accent)] cursor-pointer transition-colors"
            >
              Architecture Starter
            </button>
            <button
              type="button"
              (click)="downloadAsset()"
              class="px-4 py-2 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] cursor-pointer transition-colors"
            >
              Export SVG
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-xs text-[#7D808A]">
          <span>Presets:</span>
          @for (p of presets; track p.label) {
            <button
              type="button"
              (click)="prompt = p.prompt"
              class="text-[#B5B7C0] hover:text-[var(--accent-bright)] underline underline-offset-2 decoration-[#3A3A44] cursor-pointer"
            >
              {{ p.label }}
            </button>
          }
        </div>

        <form (ngSubmit)="handleGenerate()" class="space-y-4">
          <textarea
            rows="3"
            [(ngModel)]="prompt"
            name="layerPrompt"
            placeholder="Describe a 3-tier system diagram, model pipeline, or House of Sak blueprint..."
            class="w-full px-3.5 py-2.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] placeholder:text-[#7D808A] focus:outline-none focus:border-[var(--accent)]"
          ></textarea>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-xs font-mono text-[#8E919B]">
              Output: Editable 3-tier Layered SVG (&lt;g&gt; groups · Gold, Silver &amp; Copper)
            </p>

            <button
              type="submit"
              [disabled]="generating() || !prompt.trim()"
              class="px-5 py-2.5 text-xs font-semibold text-[#070708] bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-bright)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {{ generating() ? 'Synthesizing locally with SakThai...' : 'Generate Layered SVG' }}
            </button>
          </div>
        </form>

        @if (error()) {
          <div class="p-3.5 text-sm text-[#E09B6B] bg-[#1B120C] border border-[#6E3F21] rounded-lg">
            Notice: {{ error() }}
          </div>
        }
      </section>

      <!-- Workspace Canvas + Live Inspector -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Canvas -->
        <div class="lg:col-span-8 bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden flex flex-col">
          <div class="px-5 py-3 bg-[#141418] border-b border-[#26262C] flex items-center justify-between gap-2 text-xs">
            <span class="font-medium text-[#ECECEF]">{{ sourceOrigin() }}</span>
            <span class="font-mono text-[#7D808A]">{{ parsed().layers.length }} layers · {{ parsed().textNodes.length }} text nodes</span>
          </div>

          <div class="p-6 flex-1 flex items-center justify-center bg-[#09090B] min-h-[420px]">
            <div
              class="w-full [&_svg]:w-full [&_svg]:h-auto [&_svg]:max-h-[500px] [&_svg]:rounded-lg"
              [innerHTML]="safeSvg()"
            ></div>
          </div>
        </div>

        <!-- Inspector Sidebar -->
        <div class="lg:col-span-4 bg-[#0F0F12] border border-[#26262C] rounded-xl overflow-hidden flex flex-col">
          <div class="grid grid-cols-3 gap-1 p-1.5 bg-[#141418] border-b border-[#26262C]">
            @for (tab of inspectorTabs; track tab.id) {
              <button
                type="button"
                (click)="inspectorTab.set(tab.id)"
                [class]="
                  inspectorTab() === tab.id
                    ? 'py-2 text-xs font-medium rounded-md transition-colors cursor-pointer bg-[#26262C] text-[var(--accent-bright)]'
                    : 'py-2 text-xs font-medium rounded-md transition-colors cursor-pointer text-[#9EA0AA] hover:text-[#ECECEF]'
                "
              >
                {{ tab.label }}
              </button>
            }
          </div>

          <div class="p-4 max-h-[500px] overflow-y-auto">
            @if (inspectorTab() === 'layers') {
              @if (parsed().layers.length === 0) {
                <p class="text-sm text-[#7D808A] py-6 text-center">
                  No top-level &lt;g&gt; groups found in this SVG.
                </p>
              } @else {
                <ul class="divide-y divide-[#1D1D22]">
                  @for (layer of parsed().layers; track layer.id + '-' + layer.index) {
                    <li class="py-2.5 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p
                          [class]="
                            layer.visible
                              ? 'text-sm font-medium truncate text-[#ECECEF]'
                              : 'text-sm font-medium truncate text-[#63656E] line-through'
                          "
                        >
                          {{ layer.label }}
                        </p>
                        <p class="text-xs font-mono text-[#7D808A] tabular-nums">
                          #{{ layer.id }} · {{ layer.elementCount }} nodes
                        </p>
                      </div>
                      <div class="flex items-center gap-1 shrink-0 text-xs">
                        <button
                          type="button"
                          (click)="moveLayer(layer.index, -1)"
                          [disabled]="layer.index === 0"
                          class="px-2 py-1 text-[#9EA0AA] hover:text-[#ECECEF] hover:bg-[#1D1D22] rounded disabled:opacity-30 cursor-pointer"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          (click)="moveLayer(layer.index, 1)"
                          [disabled]="layer.index === parsed().layers.length - 1"
                          class="px-2 py-1 text-[#9EA0AA] hover:text-[#ECECEF] hover:bg-[#1D1D22] rounded disabled:opacity-30 cursor-pointer"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          (click)="toggleLayerVisibility(layer.index)"
                          class="px-2 py-1 text-[var(--accent)] hover:text-[var(--accent-bright)] hover:bg-[#1D1D22] rounded cursor-pointer"
                        >
                          {{ layer.visible ? 'Hide' : 'Show' }}
                        </button>
                      </div>
                    </li>
                  }
                </ul>
              }
            } @else if (inspectorTab() === 'text') {
              @if (parsed().textNodes.length === 0) {
                <p class="text-sm text-[#7D808A] py-6 text-center">
                  No editable &lt;text&gt; elements detected in this SVG.
                </p>
              } @else {
                <div class="space-y-3">
                  @for (node of parsed().textNodes; track node.index) {
                    <div class="space-y-1">
                      <label class="block text-xs text-[#C87D4B]">{{ node.layerLabel }}</label>
                      <input
                        type="text"
                        [value]="node.text"
                        (input)="updateTextNode(node.index, $any($event.target).value)"
                        class="w-full px-3 py-1.5 text-sm bg-[#16161A] border border-[#2C2C33] rounded-lg text-[#ECECEF] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  }
                </div>
              }
            } @else {
              @if (parsed().paletteColors.length === 0) {
                <p class="text-sm text-[#7D808A] py-6 text-center">
                  No explicit hex fill or stroke colors found.
                </p>
              } @else {
                <div class="space-y-3">
                  <p class="text-xs text-[#9EA0AA]">
                    Pick any swatch to recolor matching fills and strokes across the vector canvas.
                  </p>
                  <div class="grid grid-cols-2 gap-2.5">
                    @for (hex of parsed().paletteColors; track hex) {
                      <label class="flex items-center gap-2.5 p-2 bg-[#16161A] border border-[#26262C] rounded-lg hover:border-[var(--accent)] cursor-pointer">
                        <input
                          type="color"
                          [value]="hex"
                          (input)="replaceHexColor(hex, $any($event.target).value)"
                          class="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                        />
                        <span class="font-mono text-xs text-[#ECECEF] tabular-nums">{{ hex }}</span>
                      </label>
                    }
                  </div>
                </div>
              }
            }
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LayerStudioComponent {
  private readonly api = inject(StudioApiService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly presets = PROMPT_PRESETS;
  readonly inspectorTabs = [
    { id: "layers" as const, label: "Layers" },
    { id: "text" as const, label: "Copy" },
    { id: "colors" as const, label: "Colors" },
  ];

  prompt = PROMPT_PRESETS[0].prompt;

  readonly svgMarkup = signal<string>(sanitizeSvg(STARTER_ARCHITECTURE_SVG));
  readonly sourceOrigin = signal("SakThai Starter Blueprint (Live Editable SVG)");
  readonly inspectorTab = signal<"layers" | "text" | "colors">("layers");
  readonly generating = signal(false);
  readonly error = signal<string | null>(null);

  readonly safeSvg = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.svgMarkup())
  );

  readonly parsed = computed(() => {
    const markup = this.svgMarkup();
    const layers: ParsedLayer[] = [];
    const textNodes: ParsedTextNode[] = [];
    const colors = new Set<string>();

    if (!markup || typeof DOMParser === "undefined") {
      return { layers, textNodes, paletteColors: [] as string[] };
    }

    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    const svgEl = doc.querySelector("svg");
    if (!svgEl) return { layers, textNodes, paletteColors: [] as string[] };

    const topGroups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === "g");
    topGroups.forEach((g, idx) => {
      const id = g.getAttribute("id") || `layer-${idx + 1}`;
      const display = g.getAttribute("display");
      const style = g.getAttribute("style") || "";
      const visible = display !== "none" && !style.includes("display:none");
      layers.push({
        index: idx,
        id,
        label: id.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        visible,
        elementCount: g.querySelectorAll("*").length,
      });
    });

    const texts = Array.from(svgEl.querySelectorAll("text"));
    texts.forEach((t, idx) => {
      const parentGroup = t.closest("g");
      const layerLabel = (parentGroup?.getAttribute("id") || "Canvas")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      textNodes.push({
        index: idx,
        text: t.textContent || "",
        layerLabel,
      });
    });

    for (const el of Array.from(svgEl.querySelectorAll("*"))) {
      const fill = normalizeHex(el.getAttribute("fill"));
      const stroke = normalizeHex(el.getAttribute("stroke"));
      if (fill) colors.add(fill);
      if (stroke) colors.add(stroke);
    }

    return { layers, textNodes, paletteColors: Array.from(colors).slice(0, 16) };
  });

  private mutateSvg(mutator: (svgEl: SVGSVGElement) => void) {
    const doc = new DOMParser().parseFromString(this.svgMarkup(), "image/svg+xml");
    const svgEl = doc.querySelector("svg");
    if (!svgEl) return;
    mutator(svgEl);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    this.svgMarkup.set(sanitizeSvg(serialized));
  }

  toggleLayerVisibility(index: number) {
    this.mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === "g");
      const target = groups[index];
      if (!target) return;
      if (target.getAttribute("display") === "none") {
        target.removeAttribute("display");
      } else {
        target.setAttribute("display", "none");
      }
    });
  }

  moveLayer(index: number, delta: -1 | 1) {
    this.mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === "g");
      const target = groups[index];
      const swapWith = groups[index + delta];
      if (!target || !swapWith) return;
      if (delta === -1) {
        svgEl.insertBefore(target, swapWith);
      } else {
        svgEl.insertBefore(swapWith, target);
      }
    });
  }

  updateTextNode(index: number, nextText: string) {
    this.mutateSvg((svgEl) => {
      const texts = Array.from(svgEl.querySelectorAll("text"));
      if (texts[index]) {
        texts[index].textContent = nextText;
      }
    });
  }

  replaceHexColor(oldHex: string, newHex: string) {
    const targetOld = oldHex.toUpperCase();
    const targetNew = newHex.toUpperCase();
    this.mutateSvg((svgEl) => {
      for (const el of Array.from(svgEl.querySelectorAll("*"))) {
        if (normalizeHex(el.getAttribute("fill")) === targetOld) {
          el.setAttribute("fill", targetNew);
        }
        if (normalizeHex(el.getAttribute("stroke")) === targetOld) {
          el.setAttribute("stroke", targetNew);
        }
      }
    });
  }

  async handleGenerate() {
    if (!this.prompt.trim()) return;
    this.generating.set(true);
    this.error.set(null);

    try {
      const data = await this.api.generateLayers({
        prompt: this.prompt.trim(),
        mode: "svg_layering",
        aspectRatio: "16:9",
      });

      if (data.svg) {
        this.svgMarkup.set(sanitizeSvg(data.svg));
        this.sourceOrigin.set(data.notes || "Synthesized locally with SakThai (Layered SVG)");
      }
    } catch (err) {
      this.error.set(
        err instanceof Error ? err.message : "Network error while calling SakThai local layer generator."
      );
    } finally {
      this.generating.set(false);
    }
  }

  handleUploadSvg(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const clean = sanitizeSvg(String(reader.result || ""));
      if (!clean.includes("<svg")) {
        this.error.set("Selected file does not contain valid SVG markup.");
        return;
      }
      this.svgMarkup.set(clean);
      this.sourceOrigin.set(`Uploaded: ${file.name}`);
      this.error.set(null);
    };
    reader.readAsText(file);
    input.value = "";
  }

  loadSakCycleCrest() {
    this.svgMarkup.set(sanitizeSvg(STARTER_SAK_CYCLE_SVG));
    this.sourceOrigin.set("House of Sak · 6-Stage Cycle Crest (Live Editable SVG)");
    this.error.set(null);
  }

  resetStarter() {
    this.svgMarkup.set(sanitizeSvg(STARTER_ARCHITECTURE_SVG));
    this.sourceOrigin.set("SakThai Starter Blueprint (Live Editable SVG)");
    this.error.set(null);
  }

  downloadAsset() {
    const blob = new Blob([this.svgMarkup()], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sakthai-layered-diagram.svg";
    a.click();
    URL.revokeObjectURL(url);
  }
}
