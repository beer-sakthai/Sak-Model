import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  prefersReducedMotion,
  runViewTransition,
  type ViewTransitionDocument,
  type ViewTransitionWindow,
} from "../src/app/utils/view-transition.ts";

describe("view-transition utility", () => {
  it("invokes document.startViewTransition when supported and reduced motion is off", () => {
    let startCalls = 0;
    let updated = false;

    const fakeDoc: ViewTransitionDocument = {
      startViewTransition: (cb) => {
        startCalls += 1;
        cb();
        return {
          finished: Promise.resolve(),
          ready: Promise.resolve(),
        };
      },
    };
    const fakeWin: ViewTransitionWindow = {
      matchMedia: (q) => ({ matches: q === "(prefers-reduced-motion: reduce)" ? false : false }),
    };

    const usedNative = runViewTransition(
      () => {
        updated = true;
      },
      { doc: fakeDoc, win: fakeWin }
    );

    assert.equal(usedNative, true);
    assert.equal(startCalls, 1);
    assert.equal(updated, true);
  });

  it("swallows rejected view transition promises cleanly without throwing", async () => {
    let updated = false;
    const fakeDoc: ViewTransitionDocument = {
      startViewTransition: (cb) => {
        cb();
        return {
          finished: Promise.reject(new Error("Skipped transition")),
          ready: Promise.reject(new Error("Aborted transition")),
        };
      },
    };
    const fakeWin: ViewTransitionWindow = {
      matchMedia: () => ({ matches: false }),
    };

    const usedNative = runViewTransition(
      () => {
        updated = true;
      },
      { doc: fakeDoc, win: fakeWin }
    );

    assert.equal(usedNative, true);
    assert.equal(updated, true);
    // Allow microtask queue to flush to confirm no unhandled rejections occur
    await new Promise((r) => setTimeout(r, 10));
  });

  it("falls back synchronously when startViewTransition is unsupported or document is missing", () => {
    let calls = 0;
    const noSupportDoc: ViewTransitionDocument = {};
    const fakeWin: ViewTransitionWindow = {
      matchMedia: () => ({ matches: false }),
    };

    assert.equal(
      runViewTransition(
        () => {
          calls += 1;
        },
        { doc: noSupportDoc, win: fakeWin }
      ),
      false
    );
    assert.equal(calls, 1);

    assert.equal(
      runViewTransition(
        () => {
          calls += 1;
        },
        { doc: null, win: fakeWin }
      ),
      false
    );
    assert.equal(calls, 2);
  });

  it("bypasses startViewTransition when prefers-reduced-motion: reduce is active", () => {
    let startCalls = 0;
    let updated = false;

    const fakeDoc: ViewTransitionDocument = {
      startViewTransition: (cb) => {
        startCalls += 1;
        cb();
        return {};
      },
    };
    const reducedWin: ViewTransitionWindow = {
      matchMedia: (query) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
      }),
    };

    assert.equal(prefersReducedMotion(reducedWin), true);
    const usedNative = runViewTransition(
      () => {
        updated = true;
      },
      { doc: fakeDoc, win: reducedWin }
    );

    assert.equal(usedNative, false);
    assert.equal(startCalls, 0);
    assert.equal(updated, true);
  });

  it("falls back synchronously if startViewTransition throws or matchMedia throws", () => {
    let updated = false;
    const throwingDoc: ViewTransitionDocument = {
      startViewTransition: () => {
        throw new Error("Transition unsupported in background tab");
      },
    };
    const throwingWin: ViewTransitionWindow = {
      matchMedia: () => {
        throw new Error("matchMedia error");
      },
    };

    assert.equal(prefersReducedMotion(throwingWin), false);
    assert.equal(prefersReducedMotion(null), false);

    const usedNative = runViewTransition(
      () => {
        updated = true;
      },
      { doc: throwingDoc, win: throwingWin }
    );

    assert.equal(usedNative, false);
    assert.equal(updated, true);
  });
});
