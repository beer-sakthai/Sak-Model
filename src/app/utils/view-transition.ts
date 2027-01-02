export interface ViewTransitionLike {
  finished?: Promise<unknown>;
  ready?: Promise<unknown>;
  updateCallbackDone?: Promise<unknown>;
}

export interface ViewTransitionDocument {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => ViewTransitionLike;
}

export interface ViewTransitionWindow {
  matchMedia?: (query: string) => { matches: boolean };
}

export interface ViewTransitionOptions {
  doc?: ViewTransitionDocument | null;
  win?: ViewTransitionWindow | null;
}

export function prefersReducedMotion(win?: ViewTransitionWindow | null): boolean {
  const targetWin =
    win !== undefined ? win : typeof window !== "undefined" ? window : null;
  if (!targetWin || typeof targetWin.matchMedia !== "function") {
    return false;
  }
  try {
    return Boolean(targetWin.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch {
    return false;
  }
}

/**
 * Progressive-enhancement View Transition helper.
 * Uses document.startViewTransition(...) only when supported AND reduced-motion
 * is not requested; otherwise runs the state update synchronously.
 * Returns true when native startViewTransition was invoked, false on fallback.
 */
export function runViewTransition(
  update: () => void,
  options?: ViewTransitionOptions
): boolean {
  const doc =
    options && options.doc !== undefined
      ? options.doc
      : typeof document !== "undefined"
        ? (document as unknown as ViewTransitionDocument)
        : null;

  if (
    !doc ||
    typeof doc.startViewTransition !== "function" ||
    prefersReducedMotion(options?.win)
  ) {
    update();
    return false;
  }

  try {
    const transition = doc.startViewTransition(() => {
      update();
    });
    if (transition?.finished && typeof transition.finished.catch === "function") {
      transition.finished.catch(() => {});
    }
    if (transition?.ready && typeof transition.ready.catch === "function") {
      transition.ready.catch(() => {});
    }
    return true;
  } catch {
    update();
    return false;
  }
}
