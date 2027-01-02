import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveAssetUrl } from "../src/app/utils/asset-url.ts";

describe("resolveAssetUrl utility", () => {
  it("passes through absolute http, https, data, and blob URLs unchanged", () => {
    assert.equal(
      resolveAssetUrl("https://huggingface.co/Nanthasit/sakthai.png", "/sakthai/"),
      "https://huggingface.co/Nanthasit/sakthai.png"
    );
    assert.equal(
      resolveAssetUrl("http://localhost:3000/img.png", "/sakthai/"),
      "http://localhost:3000/img.png"
    );
    assert.equal(
      resolveAssetUrl("data:image/svg+xml;base64,PHN2Zz4=", "/sakthai/"),
      "data:image/svg+xml;base64,PHN2Zz4="
    );
    assert.equal(
      resolveAssetUrl("blob:http://localhost:3000/abc-123", "/sakthai/"),
      "blob:http://localhost:3000/abc-123"
    );
  });

  it("normalizes root-relative and subpath GitHub Pages bases cleanly without duplicate slashes", () => {
    assert.equal(
      resolveAssetUrl("/assets/aistudio/STORY_885f1e8d.md"),
      "/assets/aistudio/STORY_885f1e8d.md"
    );
    assert.equal(
      resolveAssetUrl("///assets/aistudio/track.mp3", "/"),
      "/assets/aistudio/track.mp3"
    );
    assert.equal(
      resolveAssetUrl("/assets/aistudio/track.mp3", ""),
      "/assets/aistudio/track.mp3"
    );
    assert.equal(
      resolveAssetUrl("/assets/aistudio/track.mp3", "/sakthai-hub-studio"),
      "/sakthai-hub-studio/assets/aistudio/track.mp3"
    );
    assert.equal(
      resolveAssetUrl("assets/aistudio/track.mp3", "/sakthai-hub-studio///"),
      "/sakthai-hub-studio/assets/aistudio/track.mp3"
    );
    assert.equal(
      resolveAssetUrl("/assets/aistudio/track.mp3", "   "),
      "/assets/aistudio/track.mp3"
    );
  });
});
