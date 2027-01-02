import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "../server.ts";

let baseUrl = "";
let closeServer: (() => Promise<void>) | null = null;

function isHuggingFaceUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && parsed.hostname === "huggingface.co";
  } catch {
    return false;
  }
}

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
        if (isHuggingFaceUrl(url)) {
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

  it("emits Deprecation headers on legacy /api/hf/readme & /api/hf/compare and rejects malformed JSON with 400", async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (isHuggingFaceUrl(url)) {
          if (url.includes("README.md")) {
            return new Response("# Legacy Card\nSakThai GGUF", { status: 200 });
          }
          if (url.includes("/api/models/")) {
            return new Response(
              JSON.stringify({
                id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
                library_name: "gguf",
                tags: ["gguf", "thai"],
                config: { model_type: "qwen2", architectures: ["Qwen2ForCausalLM"] },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (url.includes("/tree/main")) {
            return new Response(JSON.stringify([{ path: "model.gguf", lfs: { size: 390_000_000 } }]), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          return new Response("Not Found", { status: 404 });
        }
        return originalFetch(input, init);
      }) as typeof fetch;

      const legacyReadme = await fetch(
        `${baseUrl}/api/hf/readme?kind=model&id=Nanthasit/sakthai-legacy-readme-test`
      );
      assert.equal(legacyReadme.status, 200);
      assert.equal(legacyReadme.headers.get("deprecation"), "true");

      const legacyCompare = await fetch(`${baseUrl}/api/hf/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          models: [{ id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF", group: "sakthai" }],
        }),
      });
      assert.equal(legacyCompare.status, 200);
      assert.equal(legacyCompare.headers.get("deprecation"), "true");

      // Malformed JSON triggers centralized entity.parse.failed 400 error handler
      const badJson = await fetch(`${baseUrl}/api/v2/studio/reasoning`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      });
      assert.equal(badJson.status, 400);
      const badJsonBody = (await badJson.json()) as { error: string };
      assert.match(badJsonBody.error, /Malformed JSON/i);

      // Unknown API route returns explicit 404 JSON
      const unknownApi = await fetch(`${baseUrl}/api/v2/does-not-exist`);
      assert.equal(unknownApi.status, 404);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("aborts in-flight SSE chat & benchmark streams cleanly when the client disconnects", async () => {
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
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sakthai-sse-abort-"));
    process.env.SAKTHAI_MODELS_DIR = tempDir;

    const targetModel = SAKTHAI_MODEL_CATALOG[0];
    const fh = await fs.open(path.join(tempDir, targetModel.fileName), "w");
    await fh.truncate(11 * 1024 * 1024);
    await fh.close();

    let serverSignalAborted = false;
    let sequenceDisposed = false;

    setSakthaiLlamaEngineHooksForTest({
      getLlama: (async () => ({
        loadModel: async () => ({
          createContext: async () => ({
            getSequence: () => ({
              dispose: () => {
                sequenceDisposed = true;
              },
            }),
            dispose: async () => {},
          }),
          dispose: async () => {},
        }),
      })) as unknown as () => Promise<Awaited<ReturnType<typeof import("node-llama-cpp").getLlama>>>,
      createChatSession: () => ({
        setChatHistory: () => {},
        prompt: async (_text, options) => {
          options.onTextChunk?.("first-chunk ");
          return await new Promise<string>((_resolve, reject) => {
            const onAbort = () => {
              serverSignalAborted = true;
              reject(new DOMException("Client disconnected", "AbortError"));
            };
            if (options.signal?.aborted) {
              onAbort();
              return;
            }
            options.signal?.addEventListener("abort", onAbort, { once: true });
          });
        },
      }),
    });

    try {
      await loadSakthaiModel(targetModel.id);

      const clientCtrl = new AbortController();
      const res = await fetch(`${baseUrl}/api/v2/sakthai/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Long streaming answer", persona: "dream" }),
        signal: clientCtrl.signal,
      });
      assert.equal(res.status, 200);
      const reader = res.body!.getReader();
      // Read initial SSE bytes, then abruptly disconnect
      await reader.read();
      clientCtrl.abort();
      await reader.cancel().catch(() => undefined);

      // Give Express 'close' listener a brief tick to abort & dispose
      const deadline = Date.now() + 1500;
      while ((!serverSignalAborted || !sequenceDisposed) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 25));
      }
      assert.equal(serverSignalAborted, true);
      assert.equal(sequenceDisposed, true);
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

  it("serves SPA index.html on GET/HEAD and 404 on unknown POST or /api/* in production static mode", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const distIndex = path.resolve(process.cwd(), "dist", "index.html");
    if (!fs.existsSync(distIndex)) {
      return;
    }

    const prodApp = await createApp({ serveFrontend: true, isProduction: true });
    const prodServer = await new Promise<ReturnType<typeof prodApp.listen>>((resolve) => {
      const s = prodApp.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = prodServer.address() as AddressInfo;
    const prodUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const getSpa = await fetch(`${prodUrl}/sak-cycle/dream/deep-link`);
      assert.equal(getSpa.status, 200);
      const html = await getSpa.text();
      assert.match(html, /<!doctype html>/i);

      const headSpa = await fetch(`${prodUrl}/sak-cycle/trust`, { method: "HEAD" });
      assert.equal(headSpa.status, 200);

      const postNonApi = await fetch(`${prodUrl}/sak-cycle/unknown`, { method: "POST" });
      assert.equal(postNonApi.status, 404);

      const missingApi = await fetch(`${prodUrl}/api/v2/nonexistent-prod-route`);
      assert.equal(missingApi.status, 404);
    } finally {
      await new Promise<void>((resolve, reject) => {
        prodServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("covers v2 happy paths (hub profile/readme, studio layers/decisions/reasoning), legacy /api/hf/profile, HSTS header, inference error catch blocks, and benchmark SSE disconnect", async () => {
    const fs = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");
    const { SAKTHAI_MODEL_CATALOG } = await import("../server/pipelines/sakthaiCatalog.ts");
    const {
      loadSakthaiModel,
      setSakthaiLlamaEngineHooksForTest,
      unloadSakthaiModel,
    } = await import("../server/pipelines/sakthaiRuntime.ts");

    const originalFetch = globalThis.fetch;
    const prevDir = process.env.SAKTHAI_MODELS_DIR;
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sakthai-v2-parity-"));
    process.env.SAKTHAI_MODELS_DIR = tempDir;

    const targetModel = SAKTHAI_MODEL_CATALOG[0];
    const fh = await fs.open(path.join(tempDir, targetModel.fileName), "w");
    await fh.truncate(11 * 1024 * 1024);
    await fh.close();

    let shouldFailInference = false;
    let benchStreamSignalAborted = false;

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
        setChatHistory: () => {},
        prompt: async (_text, options) => {
          if (shouldFailInference) {
            throw new Error("503 simulated inference engine crash");
          }
          if (options.signal) {
            // If benchmark stream is in progress and asks to wait, honor abort
            if (_text.includes("HOLD_FOR_BENCH_ABORT")) {
              return await new Promise<string>((_resolve, reject) => {
                options.signal?.addEventListener(
                  "abort",
                  () => {
                    benchStreamSignalAborted = true;
                    reject(new DOMException("Benchmark client disconnected", "AbortError"));
                  },
                  { once: true }
                );
              });
            }
          }
          return JSON.stringify({
            title: "V2 Parity Diagram",
            localReady: { value: true, confidence: 0.9 },
            nodes: [
              { label: "Input", subtitle: "Thai", tier: 0 },
              { label: "GGUF", subtitle: "Local", tier: 1 },
              { label: "Output", subtitle: "JSON", tier: 2 },
            ],
          });
        },
      }),
    });

    try {
      // 1) Mock Hugging Face Hub responses for v2 & legacy v1 profile + v2 readme
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (isHuggingFaceUrl(url)) {
          if (url.includes("/api/models?")) {
            return new Response(
              JSON.stringify([
                {
                  id: "ParityAuthor/sakthai-test-0.5b",
                  likes: 9,
                  downloads: 120,
                  tags: ["gguf", "sakthai"],
                  lastModified: "2026-12-20T00:00:00.000Z",
                },
              ]),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (url.includes("/api/datasets?") || url.includes("/api/spaces?")) {
            return new Response(JSON.stringify([]), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          if (url.includes("/api/users/")) {
            return new Response(
              JSON.stringify({ user: "ParityAuthor", fullname: "Parity Author", numFollowers: 7 }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (url.includes("README.md")) {
            return new Response("# Parity Card\nZero-key SakThai model.", { status: 200 });
          }
          return new Response("Not Found", { status: 404 });
        }
        return originalFetch(input, init);
      }) as typeof fetch;

      // HSTS emitted when behind HTTPS reverse proxy (trust proxy = 1)
      const v2Profile = await fetch(
        `${baseUrl}/api/v2/hub/profile?author=ParityAuthor&refresh=true`,
        { headers: { "X-Forwarded-Proto": "https" } }
      );
      assert.equal(v2Profile.status, 200);
      assert.match(v2Profile.headers.get("strict-transport-security") ?? "", /max-age=31536000/);

      const v1Profile = await fetch(`${baseUrl}/api/hf/profile?author=ParityAuthor`);
      assert.equal(v1Profile.status, 200);
      assert.equal(v1Profile.headers.get("deprecation"), "true");

      const v2Readme = await fetch(
        `${baseUrl}/api/v2/hub/readme?kind=model&id=ParityAuthor/sakthai-test-0.5b`
      );
      assert.equal(v2Readme.status, 200);

      // 2) Load active model -> test v2 happy paths for layers, decisions, reasoning
      await loadSakthaiModel(targetModel.id);

      const v2Layers = await fetch(`${baseUrl}/api/v2/studio/layers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "V2 layers parity" }),
      });
      assert.equal(v2Layers.status, 200);

      const v2Decisions = await fetch(`${baseUrl}/api/v2/studio/decisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inputText: "SakThai runs locally.",
          questions: { localReady: { type: "noul", instructions: "Runs locally?" } },
        }),
      });
      assert.equal(v2Decisions.status, 200);

      const v2Reasoning = await fetch(`${baseUrl}/api/v2/studio/reasoning`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Explain Q4_K_M quantization." }),
      });
      assert.equal(v2Reasoning.status, 200);

      // 3) Mid-inference error propagation across documents, decisions, reasoning
      shouldFailInference = true;
      const errDoc = await fetch(`${baseUrl}/api/v2/studio/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: "Some document content to fail", mode: "summary" }),
      });
      assert.equal(errDoc.status, 503);

      const errDecisions = await fetch(`${baseUrl}/api/v2/studio/decisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inputText: "Trigger error",
          questions: { q1: { type: "noul", instructions: "Fail?" } },
        }),
      });
      assert.equal(errDecisions.status, 503);

      const errReasoning = await fetch(`${baseUrl}/api/v2/studio/reasoning`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Trigger reasoning error" }),
      });
      assert.equal(errReasoning.status, 503);

      const errNonStreamChat = await fetch(`${baseUrl}/api/v2/sakthai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Trigger non-stream chat error", persona: "hope" }),
      });
      assert.equal(errNonStreamChat.status, 503);

      const errNonStreamBench = await fetch(`${baseUrl}/api/v2/benchmarks/house-of-sak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          baselineModel: "Qwen/Qwen2.5-3B-Instruct",
          executeLiveSakthai: true,
          testCases: [
            {
              id: "err-bench-1",
              agent: "hope",
              title: "Trigger live bench error",
              language: "EN",
              prompt: "Trigger live bench error",
              expectedTool: "log_resilience_reflection",
              sakthaiResponse: "",
              baselineResponse: "Baseline fallback",
            },
          ],
        }),
      });
      assert.equal(errNonStreamBench.status, 503);
      shouldFailInference = false;

      // 3b) Non-stream /api/v2/sakthai/chat happy path with loaded model
      const okNonStreamChat = await fetch(`${baseUrl}/api/v2/sakthai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Hello SakThai",
          persona: "dream",
          temperature: 0.3,
          maxTokens: 128,
        }),
      });
      assert.equal(okNonStreamChat.status, 200);
      const chatPayload = (await okNonStreamChat.json()) as { data: { text: string } };
      assert.ok(chatPayload.data.text.length > 0);

      // 3c) /api/v2/hub/compare upstream throw returns structured 502 error
      const prevFetchForCompare = globalThis.fetch;
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (isHuggingFaceUrl(url)) {
          throw new Error("Simulated HF upstream outage");
        }
        return prevFetchForCompare(input, init);
      }) as typeof fetch;
      const compareRes = await fetch(`${baseUrl}/api/v2/hub/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          models: [{ id: "CompareErrOrg/outage-model-1", group: "baseline" }],
        }),
      });
      globalThis.fetch = prevFetchForCompare;
      assert.ok(compareRes.status === 200 || compareRes.status === 502);

      // 4) Client disconnect aborts /api/v2/benchmarks/house-of-sak/stream cleanly
      const benchCtrl = new AbortController();
      const benchRes = await fetch(`${baseUrl}/api/v2/benchmarks/house-of-sak/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: benchCtrl.signal,
        body: JSON.stringify({
          sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          baselineModel: "Qwen/Qwen2.5-3B-Instruct",
          executeLiveSakthai: true,
          testCases: [
            {
              id: "abort-bench-1",
              agent: "dream",
              title: "Hold until disconnect",
              language: "EN",
              prompt: "HOLD_FOR_BENCH_ABORT",
              expectedTool: "create_vision_milestone",
              sakthaiResponse: "",
              baselineResponse: "Baseline",
            },
          ],
        }),
      });
      assert.equal(benchRes.status, 200);
      const reader = benchRes.body!.getReader();
      await reader.read();
      benchCtrl.abort();
      await reader.cancel().catch(() => undefined);

      const deadline = Date.now() + 1500;
      while (!benchStreamSignalAborted && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 25));
      }
      assert.equal(benchStreamSignalAborted, true);
    } finally {
      globalThis.fetch = originalFetch;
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
});

