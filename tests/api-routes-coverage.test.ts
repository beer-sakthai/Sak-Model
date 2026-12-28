import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "../server.ts";

let baseUrl = "";
let closeServer: (() => Promise<void>) | null = null;

describe("Express v2 & legacy v1 API route coverage and input-type safety", () => {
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

  it("handles /api/v2/search/semantic and legacy /api/embeddings/search with validation", async () => {
    const badType = await fetch(`${baseUrl}/api/v2/search/semantic`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: 12345, items: [{ id: "1", title: "a", text: "b" }] }),
    });
    assert.equal(badType.status, 400);

    const emptyItems = await fetch(`${baseUrl}/api/v2/search/semantic`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "sakthai", items: [] }),
    });
    assert.equal(emptyItems.status, 400);

    const okV2 = await fetch(`${baseUrl}/api/v2/search/semantic`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "sakthai gguf",
        items: [
          { id: "r1", title: "SakThai 0.5B GGUF", text: "Local Thai tool calling" },
          { id: "r2", title: "Other Repo", text: "Unrelated notes" },
        ],
      }),
    });
    assert.equal(okV2.status, 200);
    const v2Body = (await okV2.json()) as {
      schemaVersion: string;
      data: { results: Array<{ id: string }> };
    };
    assert.equal(v2Body.schemaVersion, "2.0");
    assert.equal(v2Body.data.results[0].id, "r1");

    const okV1 = await fetch(`${baseUrl}/api/embeddings/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "sakthai",
        items: [{ id: "r1", title: "SakThai", text: "Thai AI" }],
      }),
    });
    assert.equal(okV1.status, 200);
    assert.equal(okV1.headers.get("deprecation"), "true");
  });

  it("handles /api/v2/benchmarks/evaluate and /api/v2/benchmarks/head-to-head + legacy aliases", async () => {
    const emptyEval = await fetch(`${baseUrl}/api/v2/benchmarks/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ models: [] }),
    });
    assert.equal(emptyEval.status, 400);

    const okEval = await fetch(`${baseUrl}/api/v2/benchmarks/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        models: [
          {
            id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
            architecture: "Qwen2ForCausalLM",
            artifactType: "GGUF Edge",
            parameterCount: 500_000_000,
            contextWindow: 32768,
            estimatedQ4Gb: 0.9,
            hasToolCallTemplate: true,
            baseModel: "Qwen/Qwen2.5-0.5B-Instruct",
            tags: ["gguf", "thai"],
            readmeExcerpt: "SakThai tool calling model.",
          },
        ],
      }),
    });
    assert.equal(okEval.status, 200);

    const legacyEval = await fetch(`${baseUrl}/api/benchmark/evaluate-models`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        models: [
          {
            id: "Nanthasit/sakthai-context-1.5b-merged-GGUF",
            architecture: "Qwen2ForCausalLM",
            artifactType: "GGUF Edge",
            parameterCount: 1_500_000_000,
            contextWindow: 32768,
            estimatedQ4Gb: 1.8,
            hasToolCallTemplate: true,
            baseModel: "Qwen/Qwen2.5-1.5B-Instruct",
            tags: ["gguf"],
            readmeExcerpt: "SakThai 1.5B.",
          },
        ],
      }),
    });
    assert.equal(legacyEval.status, 200);
    assert.equal(legacyEval.headers.get("deprecation"), "true");

    const badH2H = await fetch(`${baseUrl}/api/v2/benchmarks/head-to-head`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: 99, sakthaiOutput: "ok", baselineOutput: "ok" }),
    });
    assert.equal(badH2H.status, 400);

    const okH2H = await fetch(`${baseUrl}/api/v2/benchmarks/head-to-head`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Create milestone",
        sakthaiOutput: '<tool_call>{"name":"create_vision_milestone","arguments":{"years":3}}</tool_call>',
        baselineOutput: "Here is a milestone.",
      }),
    });
    assert.equal(okH2H.status, 200);

    const legacyH2H = await fetch(`${baseUrl}/api/benchmark/head-to-head`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Create milestone",
        sakthaiOutput: '<tool_call>{"name":"create_vision_milestone"}</tool_call>',
        baselineOutput: "Plain reply.",
      }),
    });
    assert.equal(legacyH2H.status, 200);
    assert.equal(legacyH2H.headers.get("deprecation"), "true");
  });

  it("rejects malformed or non-string payloads safely (HTTP 400, never 500) across studio & runtime routes", async () => {
    const checks = [
      { path: "/api/v2/hub/compare", body: { models: [{ id: 123, group: "sakthai" }] } },
      { path: "/api/v2/studio/layers", body: { prompt: { nested: true } } },
      { path: "/api/v2/studio/documents", body: {} },
      { path: "/api/v2/studio/decisions", body: { inputText: 42, questions: { q1: { type: "noul" } } } },
      { path: "/api/v2/studio/decisions", body: { inputText: "hello", questions: [] } },
      { path: "/api/v2/studio/reasoning", body: { prompt: ["not-a-string"] } },
      { path: "/api/v2/sakthai/chat", body: { message: 777 } },
      { path: "/api/v2/sakthai/chat/stream", body: { message: "" } },
      { path: "/api/v2/sakthai/download", body: {} },
      { path: "/api/v2/sakthai/load", body: {} },
      { path: "/api/v2/benchmarks/house-of-sak/stream", body: { testCases: [] } },
    ];

    for (const check of checks) {
      const res = await fetch(`${baseUrl}${check.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(check.body),
      });
      assert.equal(res.status, 400, `Expected HTTP 400 on ${check.path}`);
    }
  });

  it("handles sakthai unload and rejects deleting unverified model IDs", async () => {
    const unloadRes = await fetch(`${baseUrl}/api/v2/sakthai/unload`, { method: "POST" });
    assert.equal(unloadRes.status, 200);

    const badDelete = await fetch(`${baseUrl}/api/v2/sakthai/models/evil-model`, {
      method: "DELETE",
    });
    assert.equal(badDelete.status, 400);
  });
});
