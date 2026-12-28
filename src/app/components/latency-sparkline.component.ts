import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, Output, computed, signal } from "@angular/core";

export interface LatencySparklinePoint {
  id: string;
  label: string;
  timestamp?: string;
  primaryMs: number;
  secondaryMs?: number | null;
  p95Ms?: number | null;
  accuracy?: number | null;
  modelLabel?: string;
}

@Component({
  selector: "app-latency-sparkline",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="w-full select-none">
      @if (!compact) {
        <!-- Live Telemetry Readout Bar -->
        <div class="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs font-mono tabular-nums">
          @if (focusedPoint(); as pt) {
            <div class="flex flex-wrap items-center gap-3 text-[#B5B7C0]">
              <span class="text-[var(--accent-bright)] font-semibold">{{ pt.label }}</span>
              <span aria-hidden="true">·</span>
              <span>SakThai <strong class="text-[#ECECEF]">{{ pt.primaryMs }} ms</strong></span>
              @if (showSecondary && pt.secondaryMs != null) {
                <span aria-hidden="true">·</span>
                <span>Baseline <strong class="text-[var(--accent-secondary)]">{{ pt.secondaryMs }} ms</strong></span>
              }
              @if (pt.accuracy != null) {
                <span aria-hidden="true">·</span>
                <span>Acc <strong class="text-[#ECECEF]">{{ pt.accuracy }}%</strong></span>
              }
            </div>
          } @else {
            <span class="text-[#7D808A]">Hover or click points to inspect run snapshots</span>
          }

          <div class="flex items-center gap-3 text-[#8E919B]">
            <span>Min {{ stats().min }} ms</span>
            <span aria-hidden="true">·</span>
            <span>Max {{ stats().max }} ms</span>
            <span aria-hidden="true">·</span>
            <span class="text-[var(--accent)]">Spread {{ stats().spread }} ms</span>
          </div>
        </div>
      } @else if (focusedPoint(); as pt) {
        <div class="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1 text-[#8E919B]">
          <span class="truncate">{{ pt.label }}</span>
          <span class="text-[var(--accent-bright)] shrink-0">{{ pt.primaryMs }} ms</span>
        </div>
      }

      @if (points().length > 0) {
        <svg
          [attr.viewBox]="'0 0 ' + svgWidth + ' ' + height"
          class="w-full overflow-visible block"
          [style.height.px]="height"
          role="img"
          aria-label="Historical latency fluctuation sparkline"
          (mouseleave)="hoveredIndex.set(null)"
        >
          <defs>
            <linearGradient [attr.id]="gradId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style="stop-color: var(--accent); stop-opacity: 0.28" />
              <stop offset="100%" style="stop-color: var(--accent); stop-opacity: 0.0" />
            </linearGradient>
          </defs>

          <!-- Subtle baseline guide rails -->
          <line
            [attr.x1]="padX"
            [attr.y1]="padY"
            [attr.x2]="svgWidth - padX"
            [attr.y2]="padY"
            stroke="#222228"
            stroke-width="1"
            stroke-dasharray="3 3"
          />
          <line
            [attr.x1]="padX"
            [attr.y1]="height - padY"
            [attr.x2]="svgWidth - padX"
            [attr.y2]="height - padY"
            stroke="#222228"
            stroke-width="1"
          />

          <!-- Area fill under SakThai curve -->
          @if (primaryAreaPath()) {
            <path [attr.d]="primaryAreaPath()" [attr.fill]="'url(#' + gradId + ')'" />
          }

          <!-- Baseline comparison dashed curve -->
          @if (showSecondary && secondaryLinePath()) {
            <path
              [attr.d]="secondaryLinePath()"
              fill="none"
              style="stroke: var(--accent-secondary-bar)"
              stroke-width="1.5"
              stroke-dasharray="4 3"
            />
          }

          <!-- Primary SakThai curve -->
          @if (primaryLinePath()) {
            <path
              [attr.d]="primaryLinePath()"
              fill="none"
              style="stroke: var(--accent)"
              [attr.stroke-width]="compact ? 1.8 : 2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          }

          <!-- Vertical hover hairline -->
          @if (focusedCoords(); as fc) {
            <line
              [attr.x1]="fc.x"
              [attr.y1]="padY"
              [attr.x2]="fc.x"
              [attr.y2]="height - padY"
              stroke="#4A4B54"
              stroke-width="1"
              stroke-dasharray="2 2"
            />
          }

          <!-- Interactive Data Points & Hit Zones -->
          @for (coord of coords(); track coord.point.id; let i = $index) {
            <g class="cursor-pointer" (mouseenter)="hoveredIndex.set(i)" (click)="selectPoint.emit(coord.point.id)">
              <rect
                [attr.x]="coord.hitX"
                y="0"
                [attr.width]="coord.hitW"
                [attr.height]="height"
                fill="transparent"
              />
              @if (coord.secondaryY !== null && showSecondary) {
                <circle
                  [attr.cx]="coord.x"
                  [attr.cy]="coord.secondaryY"
                  [attr.r]="hoveredIndex() === i ? 3.5 : 2"
                  style="fill: var(--accent-secondary-bar)"
                />
              }
              <circle
                [attr.cx]="coord.x"
                [attr.cy]="coord.y"
                [attr.r]="
                  hoveredIndex() === i || activeId === coord.point.id
                    ? compact
                      ? 3.8
                      : 5
                    : compact
                      ? 2.2
                      : 3
                "
                [attr.style]="
                  hoveredIndex() === i || activeId === coord.point.id
                    ? 'fill: var(--accent-bright); stroke: #070708; stroke-width: 1.5'
                    : 'fill: var(--accent)'
                "
              />
            </g>
          }
        </svg>
      } @else {
        <div
          class="flex items-center justify-center rounded-lg border border-[#222228] bg-[#0B0B0E] text-xs text-[#7D808A]"
          [style.height.px]="height"
        >
          Run a benchmark to plot historical latency fluctuations
        </div>
      }
    </div>
  `,
})
export class LatencySparklineComponent {
  private static nextId = 0;
  readonly gradId = `sakthai-spark-grad-${++LatencySparklineComponent.nextId}`;

  readonly svgWidth = 560;
  readonly padX = 12;
  readonly padY = 10;

  private readonly _series = signal<LatencySparklinePoint[]>([]);

  @Input() set series(val: LatencySparklinePoint[]) {
    this._series.set(Array.isArray(val) ? val : []);
  }
  @Input() height = 112;
  @Input() compact = false;
  @Input() activeId: string | null = null;
  @Input() showSecondary = true;

  @Output() selectPoint = new EventEmitter<string>();

  readonly hoveredIndex = signal<number | null>(null);
  readonly points = computed(() => this._series());

  readonly stats = computed(() => {
    const vals = this.points().map((p) => p.primaryMs);
    if (vals.length === 0) return { min: 0, max: 0, spread: 0 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return { min, max, spread: max - min };
  });

  readonly coords = computed(() => {
    const pts = this.points();
    if (pts.length === 0) return [];

    const allVals: number[] = [];
    for (const p of pts) {
      allVals.push(p.primaryMs);
      if (this.showSecondary && typeof p.secondaryMs === "number") {
        allVals.push(p.secondaryMs);
      }
    }
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = Math.max(1, maxV - minV);
    const plotW = this.svgWidth - this.padX * 2;
    const plotH = Math.max(20, this.height - this.padY * 2);

    const mapY = (val: number) =>
      Number((this.padY + plotH - ((val - minV) / span) * plotH).toFixed(1));

    const step = pts.length > 1 ? plotW / (pts.length - 1) : plotW;

    return pts.map((point, idx) => {
      const x =
        pts.length === 1
          ? this.svgWidth / 2
          : Number((this.padX + idx * step).toFixed(1));
      const y = mapY(point.primaryMs);
      const secondaryY =
        typeof point.secondaryMs === "number" ? mapY(point.secondaryMs) : null;
      const hitW = pts.length === 1 ? this.svgWidth : Math.max(20, step);
      const hitX = Math.max(0, x - hitW / 2);
      return { point, x, y, secondaryY, hitX, hitW };
    });
  });

  readonly primaryLinePath = computed(() => {
    const c = this.coords();
    if (c.length === 0) return "";
    if (c.length === 1) return `M ${this.padX} ${c[0].y} L ${this.svgWidth - this.padX} ${c[0].y}`;
    return c.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");
  });

  readonly primaryAreaPath = computed(() => {
    const c = this.coords();
    if (c.length < 2) return "";
    const bottom = this.height - this.padY;
    const line = c.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");
    return `${line} L ${c[c.length - 1].x} ${bottom} L ${c[0].x} ${bottom} Z`;
  });

  readonly secondaryLinePath = computed(() => {
    const c = this.coords().filter((pt) => pt.secondaryY !== null);
    if (c.length < 2) return "";
    return c.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.secondaryY}`).join(" ");
  });

  readonly focusedPoint = computed(() => {
    const pts = this.points();
    if (pts.length === 0) return null;
    const idx = this.hoveredIndex();
    if (idx !== null && pts[idx]) return pts[idx];
    if (this.activeId) {
      const active = pts.find((p) => p.id === this.activeId);
      if (active) return active;
    }
    return pts[pts.length - 1];
  });

  readonly focusedCoords = computed(() => {
    const c = this.coords();
    const idx = this.hoveredIndex();
    if (idx !== null && c[idx]) return c[idx];
    return null;
  });
}
