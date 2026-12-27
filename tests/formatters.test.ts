import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatBytes,
  formatContext,
  formatDate,
  formatNumber,
  formatParams,
} from "../src/app/utils/formatters.ts";

describe("formatters utility", () => {
  it("formats compact counts accurately", () => {
    assert.equal(formatNumber(0), "0");
    assert.equal(formatNumber(999), "999");
    assert.equal(formatNumber(1_500), "1.5k");
    assert.equal(formatNumber(2_450_000), "2.5M");
  });

  it("handles valid, null, and malformed ISO dates safely", () => {
    assert.equal(formatDate(null), "—");
    assert.equal(formatDate("not-a-date"), "—");
    const formatted = formatDate("2026-05-15T12:00:00Z");
    assert.match(formatted, /May 15, 2026/);
  });

  it("formats parameter counts cleanly", () => {
    assert.equal(formatParams(null), "—");
    assert.equal(formatParams(0), "—");
    assert.equal(formatParams(-10), "—");
    assert.equal(formatParams(3_090_000_000), "3.09B");
    assert.equal(formatParams(494_000_000), "494M");
  });

  it("formats weight byte sizes safely", () => {
    assert.equal(formatBytes(null), "—");
    assert.equal(formatBytes(0), "—");
    assert.equal(formatBytes(2_150_000_000), "2.15 GB");
    assert.equal(formatBytes(512_000_000), "512 MB");
  });

  it("formats context windows in K tokens", () => {
    assert.equal(formatContext(null), "—");
    assert.equal(formatContext(0), "—");
    assert.equal(formatContext(32_768), "32K");
    assert.equal(formatContext(512), "512");
  });
});
