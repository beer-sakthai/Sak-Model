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

  it("handles multipart uploads, rejects oversized (>25MB) or wrong-field uploads via MulterError middleware, and serves legacy v1 aliases + chat stream with Deprecation headers", async () => {
    const fs = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");
    const { SAKTHAI_MODEL_CATALOG } = await import("../server/pipelines/sakthaiCatalog.ts");
    const {
      loadSakthaiModel,
      setSakthaiLlamaEngineHooksForTest,
      unloadSakthaiModel,
    } = await import("../server/pipelines/sakthaiRuntime.ts");

    const prevDir = process.env.SAKTHAI_MODELS_DIR;
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sakthai-api-cov-"));
    process.env.SAKTHAI_MODELS_DIR = tempDir;

    const targetModel = SAKTHAI_MODEL_CATALOG[0];
    const fakeModelPath = path.join(tempDir, targetModel.fileName);
    const fh = await fs.open(fakeModelPath, "w");
    await fh.truncate(11 * 1024 * 1024);
    await fh.close();

    setSakthaiLlamaEngineHooksForTest({
      getLlama: (async () => ({
        loadModel: async () => ({
          createContext: async () => ({
            getSequence: () => ({ dispose: () => {} }),
            dispose: async () => {},
          }),
          dispose: async () => {},
        }),
      })) as unknown as () => Promise<Awaited<ReturnType<typeof import("node-llama-cpp").getLlama>>>,
      createChatSession: () => ({
        prompt: async (_text, options) => {
          const reply = JSON.stringify({
            title: "SakThai Spec",
            documentType: "Architecture",
            executiveSummary: "Local GGUF inference with zero API keys.",
            keyPoints: ["Zero external keys"],
            extractedMetrics: [{ label: "Mode", value: "Local" }],
            entities: ["SakThai"],
            nodes: [
              { label: "Prompt", subtitle: "Thai/EN", tier: 0 },
              { label: "GGUF", subtitle: "node-llama-cpp", tier: 1 },
              { label: "JSON", subtitle: "Structured", tier: 2 },
            ],
          });
          options?.onTextChunk?.(reply);
          return reply;
        },
        setChatHistory: () => {},
      }),
    });

    try {
      await loadSakthaiModel(targetModel.id);

      // 1) Valid multipart upload on v2 and legacy v1
      const okForm = new FormData();
      okForm.append(
        "file",
        new Blob(["# SakThai Spec\nLocal GGUF inference with zero API keys."], {
          type: "text/markdown",
        }),
        "spec.md"
      );
      okForm.append("mode", "summary");
      const v2Doc = await fetch(`${baseUrl}/api/v2/studio/documents`, {
        method: "POST",
        body: okForm,
      });
      assert.equal(v2Doc.status, 200);

      const v1Form = new FormData();
      v1Form.append(
        "file",
        new Blob(["SakThai local notes for v1 alias"], { type: "text/plain" }),
        "notes.txt"
      );
      const v1Doc = await fetch(`${baseUrl}/api/docs/analyze`, {
        method: "POST",
        body: v1Form,
      });
      assert.equal(v1Doc.status, 200);
      assert.equal(v1Doc.headers.get("deprecation"), "true");

      // 2) Wrong multipart field name -> MulterError 400
      const wrongFieldForm = new FormData();
      wrongFieldForm.append("wrongField", new Blob(["hello"], { type: "text/plain" }), "a.txt");
      const wrongFieldRes = await fetch(`${baseUrl}/api/v2/studio/documents`, {
        method: "POST",
        body: wrongFieldForm,
      });
      assert.equal(wrongFieldRes.status, 400);
      const wrongFieldBody = (await wrongFieldRes.json()) as { error: string };
      assert.match(wrongFieldBody.error, /Upload rejected/i);

      // 3) Oversized upload (>25MB) -> MulterError 413
      const hugeForm = new FormData();
      hugeForm.append(
        "file",
        new Blob([new Uint8Array(25 * 1024 * 1024 + 512)], { type: "text/plain" }),
        "huge.txt"
      );
      const hugeRes = await fetch(`${baseUrl}/api/v2/studio/documents`, {
        method: "POST",
        body: hugeForm,
      });
      assert.equal(hugeRes.status, 413);

      // 4) Legacy v1 layers, decisions, and reasoning aliases emit Deprecation headers
      const v1Layers = await fetch(`${baseUrl}/api/layers/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "SakThai local architecture diagram", mode: "svg_layering" }),
      });
      assert.equal(v1Layers.status, 200);
      assert.equal(v1Layers.headers.get("deprecation"), "true");

      const v1Decisions = await fetch(`${baseUrl}/api/decisions/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inputText: "SakThai 0.5B GGUF runs offline with zero API keys.",
          questions: { localReady: { type: "noul", description: "Can run offline?" } },
        }),
      });
      assert.equal(v1Decisions.status, 200);
      assert.equal(v1Decisions.headers.get("deprecation"), "true");

      const v1Reasoning = await fetch(`${baseUrl}/api/reasoning/deep`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Compare Q4_K_M vs Q8_0 for 0.5B Thai models." }),
      });
      assert.equal(v1Reasoning.status, 200);
      assert.equal(v1Reasoning.headers.get("deprecation"), "true");

      // 5) Active SakThai chat + SSE token streaming happy path
      const chatRes = await fetch(`${baseUrl}/api/v2/sakthai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "สวัสดี", persona: "dream", history: [] }),
      });
      assert.equal(chatRes.status, 200);

      const okSse = await fetch(`${baseUrl}/api/v2/sakthai/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "สวัสดี", persona: "dream", history: [] }),
      });
      assert.equal(okSse.status, 200);
      const okSseText = await okSse.text();
      assert.match(okSseText, /event: token/);
      assert.match(okSseText, /event: done/);
    } finally {
      await unloadSakthaiModel();
      setSakthaiLlamaEngineHooksForTest(null);
      if (prevDir === undefined) {
        delete process.env.SAKTHAI_MODELS_DIR;
      } else {
        process.env.SAKTHAI_MODELS_DIR = prevDir;
      }
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("propagates upstream Hugging Face Hub failures (502/503) and emits SSE error frame when chat stream has no loaded model", async () => {
    const originalFetch = globalThis.fetch;
    try {
      // Intercept only external Hugging Face requests; pass local loopback through cleanly
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.startsWith("https://huggingface.co")) {
          return new Response("Upstream Hub unavailable", { status: 503 });
        }
        return originalFetch(input, init);
      }) as typeof fetch;

      const failProfile = await fetch(
        `${baseUrl}/api/v2/hub/profile?author=UpstreamFailUser&refresh=true`
      );
      assert.equal(failProfile.status, 502);

      const failLegacyProfile = await fetch(
        `${baseUrl}/api/hf/profile?author=UpstreamFailUser2&refresh=true`
      );
      assert.equal(failLegacyProfile.status, 502);

      const failReadme = await fetch(
        `${baseUrl}/api/v2/hub/readme?kind=model&id=Nanthasit/nonexistent-upstream-card`
      );
      assert.equal(failReadme.status, 503);

      const failCompare = await fetch(`${baseUrl}/api/v2/hub/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          models: [{ id: "Nanthasit/nonexistent-compare-model", group: "sakthai" }],
        }),
      });
      assert.ok(failCompare.status === 200 || failCompare.status === 502);

      // Chat stream without loaded weights should emit an SSE `event: error` frame
      const sseRes = await fetch(`${baseUrl}/api/v2/sakthai/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "สวัสดี SakThai", persona: "dream" }),
      });
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get("content-type") ?? "", /text\/event-stream/);
      const sseBody = await sseRes.text();
      assert.match(sseBody, /event: error/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

