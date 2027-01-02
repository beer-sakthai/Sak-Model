import {
  AfterViewInit,
  Directive,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  inject,
} from "@angular/core";

/**
 * Lightweight GPU-composited sliding indicator controller.
 * Place on a relative-positioned tab rail container containing buttons with
 * `[attr.data-tab-active]="isActive"` and a child `.sak-tab-pill` or `.sak-nav-indicator`.
 * Updates `--pill-x`, `--pill-y`, `--pill-w`, `--pill-h`, and `--pill-opacity` cleanly.
 */
@Directive({
  selector: "[sakTabRail]",
  standalone: true,
})
export class SlidingTabIndicatorDirective implements AfterViewInit, OnChanges, OnDestroy {
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private initialized = false;

  @Input("sakTabKey") tabKey: unknown;

  ngAfterViewInit(): void {
    this.initialized = true;
    this.scheduleMeasure();

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.scheduleMeasure());
      this.resizeObserver.observe(this.host.nativeElement);
    }
  }

  ngOnChanges(): void {
    if (this.initialized) {
      this.scheduleMeasure();
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private scheduleMeasure(): void {
    if (typeof requestAnimationFrame === "undefined") {
      this.measure();
      return;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.measure();
    });
  }

  private measure(): void {
    const container = this.host.nativeElement;
    const active = container.querySelector<HTMLElement>('[data-tab-active="true"]');
    if (!active) {
      container.style.setProperty("--pill-opacity", "0");
      return;
    }

    container.style.setProperty("--pill-x", `${active.offsetLeft}px`);
    container.style.setProperty("--pill-y", `${active.offsetTop}px`);
    container.style.setProperty("--pill-w", `${active.offsetWidth}px`);
    container.style.setProperty("--pill-h", `${active.offsetHeight}px`);
    container.style.setProperty("--pill-opacity", "1");
  }
}
