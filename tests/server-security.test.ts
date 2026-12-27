import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../server.ts";
import { formatApiError } from "../server/pipelines/aiServices.ts";

let baseUrl = "";
let closeServer: (() => Promise<void>) | null = null;

describe("Express API security, validation, and hygiene", () => {
  before(async () => {
    const app = await createApp({ serveFrontend: false });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
  });

  after(async () => {
    if (closeServer) {
      await closeServer();
    }
  });

  it("exposes /api/v2/health with hardened security headers and zero server banner", async () => {
    const res = await fetch(`${baseUrl}/api/v2/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.ok(res.headers.get("permissions-policy")?.includes("geolocation=()"));

    const body = (await res.json()) as { status: string; schemaVersion: string; service: string };
    assert.equal(body.status, "ok");
    assert.equal(body.schemaVersion, "2.0");
    assert.equal(body.service, "sakthai-hub-studio");
  });

  it("emits Deprecation header on legacy /api/health alias", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("deprecation"), "true");
    assert.match(res.headers.get("link") ?? "", /\/api\/v2\/health/);
  });

  it("returns structured JSON 404 for unknown API endpoints", async () => {
    const res = await fetch(`${baseUrl}/api/v2/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, "API route not found.");
  });

  it("rejects path traversal and invalid usernames on /api/v2/hub/profile", async () => {
    const res = await fetch(`${baseUrl}/api/v2/hub/profile?author=../etc/passwd`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Invalid Hugging Face username/);
  });

  it("rejects invalid repository kinds and malformed repo IDs on /api/v2/hub/readme", async () => {
    const badKind = await fetch(`${baseUrl}/api/v2/hub/readme?kind=secret&id=Nanthasit/repo`);
    assert.equal(badKind.status, 400);

    const badId = await fetch(`${baseUrl}/api/v2/hub/readme?kind=model&id=../../etc/passwd`);
    assert.equal(badId.status, 400);
  });

  it("rejects empty or invalid model IDs on /api/v2/hub/compare", async () => {
    const emptyRes = await fetch(`${baseUrl}/api/v2/hub/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ models: [] }),
    });
    assert.equal(emptyRes.status, 400);

    const invalidRes = await fetch(`${baseUrl}/api/v2/hub/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ models: [{ id: "invalid/repo/extra", group: "sakthai" }] }),
    });
    assert.equal(invalidRes.status, 400);
  });

  it("rejects unsafe question keys on /api/v2/studio/decisions", async () => {
    const res = await fetch(`${baseUrl}/api/v2/studio/decisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inputText: "Sample evaluation input",
        questions: { "__proto__;DROP TABLE": { type: "noul" } },
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Invalid question key/);
  });

  it("rejects invalid House of Sak agent payloads cleanly", async () => {
    const res = await fetch(`${baseUrl}/api/v2/benchmarks/house-of-sak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        testCases: [
          {
            id: "case-1",
            agent: "invalid-agent",
            title: "Bad",
            language: "en",
            prompt: "hello",
            expectedTool: "none",
            sakthaiResponse: "a",
            baselineResponse: "b",
          },
        ],
      }),
    });
    assert.equal(res.status, 400);
  });

  it("returns 400 JSON without stack trace on malformed JSON body", async () => {
    const res = await fetch(`${baseUrl}/api/v2/studio/reasoning`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-valid-json",
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, "Malformed JSON request payload.");
  });

  it("redacts sensitive key patterns in formatApiError", () => {
    const leaked = formatApiError(
      new Error("403 PERMISSION_DENIED for key AIzaSyD1234567890abcdef and token hf_abcdefghijklm")
    );
    assert.equal(leaked.status, 403);
    assert.doesNotMatch(leaked.message, /AIzaSyD/);
    assert.doesNotMatch(leaked.message, /hf_abcdef/);
    assert.match(leaked.message, /\[REDACTED_KEY\]/);
    assert.match(leaked.message, /\[REDACTED_TOKEN\]/);
  });

  it("contains zero hardcoded API secrets in src/ or server/ source files", () => {
    const secretRegex =
      /\b(AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z_-]{20,}|hf_[0-9A-Za-z]{20,})\b/;

    function scanDir(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(full);
        } else if (/\.(ts|js|html|css|json)$/.test(entry.name)) {
          const content = fs.readFileSync(full, "utf-8");
          assert.equal(
            secretRegex.test(content),
            false,
            `Potential hardcoded secret detected in ${full}`
          );
        }
      }
    }

    scanDir(path.resolve(process.cwd(), "src"));
    scanDir(path.resolve(process.cwd(), "server"));
  });
});
