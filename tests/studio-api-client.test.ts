import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { studioApi } from "../src/services/studioApi";
import type { BenchmarkLogEvent, HouseOfSakTestCase } from "../src/types/studio";

const originalFetch = globalThis.fetch;

function makeByteStream(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let idx = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (idx < chunks.length) {
        controller.enqueue(chunks[idx++]);
      } else {
        controller.close();
      }
    },
  });
}

function makeTextSseResponse(parts: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const stream = makeByteStream(parts.map((p) => encoder.encode(p)));
  return new Response(stream, {
    status,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

const SAMPLE_TEST_CASE: HouseOfSakTestCase = {
  id: "case-dream-1",
  agent: "dream",
  title: "Dream vision test",
  language: "Thai/EN",
  prompt: "ช่วยวางแผนเป้าหมายปีนี้",
  expectedTool: "record_dream_vision",
  sakthaiResponse: 'มาวางแผนกันครับ <tool_call>{"name":"record_dream_vision","arguments":{"goal":"launch"}}</tool_call>',
  baselineResponse: "Sure, let us plan your year.",
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Client API wrapper & SSE stream parsers (studioApi)", () => {
  it("unwraps v2 envelopes, passes through legacy payloads, and surfaces server error messages", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });

      if (url.includes("/api/v2/sakthai/status")) {
        return new Response(
          JSON.stringify({
            schemaVersion: "2.0",
            source: "sakthai-local-runtime",
            fetchedAt: "2026-12-30T00:00:00.000Z",
            data: { engine: "node-llama-cpp", policy: "sakthai-only-local-zero-key", models: [] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/api/v2/hub/profile")) {
        // Legacy raw payload (no schemaVersion envelope)
        return new Response(JSON.stringify({ author: "Nanthasit", models: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.includes("/api/v2/sakthai/load")) {
        return new Response(JSON.stringify({ error: "Model weights not downloaded." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response("upstream crash", { status: 502 });
    }) as typeof fetch;

    const status = await studioApi.getSakthaiStatus();
    assert.equal(status.engine, "node-llama-cpp");

    const profile = await studioApi.getHubProfile("Nanthasit", { refresh: true });
    assert.equal((profile as unknown as { author: string }).author, "Nanthasit");
    assert.ok(calls[1].url.includes("author=Nanthasit") && calls[1].url.includes("refresh=true"));

    await assert.rejects(
      () => studioApi.loadSakthaiModel("sakthai-context-0.5b-v9"),
      /Model weights not downloaded/
    );

    await assert.rejects(
      () => studioApi.unloadSakthaiModel(),
      /Request failed \(HTTP 502\)/
    );
  });

  it("streams chat SSE tokens across split frames and split multi-byte Thai UTF-8 boundaries", async () => {
    const encoder = new TextEncoder();
    const frame1 = encoder.encode('event: token\ndata: {"chunk":"สวัสดีครับ "}\n\n');
    const frame2 = encoder.encode('event: token\ndata: {"chunk":"SakThai พร้อมช่วย"}\n\n');
    const frame3 = encoder.encode(
      'event: done\ndata: {"text":"สวัสดีครับ SakThai พร้อมช่วย","modelId":"sakthai-0.5b","modelName":"SakThai 0.5B","repoId":"Nanthasit/sakthai-context-0.5b-merged-v9-GGUF","latencyMs":145,"tokensGenerated":18,"tokensPerSec":34.2}\n\n'
    );

    // Combine and slice right through the middle of multi-byte Thai bytes & "\n\n" delimiters
    const combined = new Uint8Array(frame1.length + frame2.length + frame3.length);
    combined.set(frame1, 0);
    combined.set(frame2, frame1.length);
    combined.set(frame3, frame1.length + frame2.length);

    const weirdChunks: Uint8Array[] = [];
    for (let i = 0; i < combined.length; i += 7) {
      weirdChunks.push(combined.slice(i, i + 7));
    }

    globalThis.fetch = (async () =>
      new Response(makeByteStream(weirdChunks), {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      })) as typeof fetch;

    const receivedTokens: string[] = [];
    const result = await studioApi.streamSakthaiChat(
      { message: "สวัสดี", persona: "dream", history: [] },
      { onToken: (chunk) => receivedTokens.push(chunk) }
    );

    assert.deepEqual(receivedTokens, ["สวัสดีครับ ", "SakThai พร้อมช่วย"]);
    assert.equal(result.tokensGenerated, 18);
    assert.equal(result.tokensPerSec, 34.2);
  });

  it("handles chat SSE error frames, non-OK responses, missing bodies, and premature EOF", async () => {
    // 1. Mid-stream event: error
    globalThis.fetch = (async () =>
      makeTextSseResponse([
        'event: token\ndata: {"chunk":"partial"}\n\n',
        'event: error\ndata: {"error":"Local GGUF model not loaded"}\n\n',
      ])) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamSakthaiChat(
          { message: "hi", persona: "core", history: [] },
          { onToken: () => undefined }
        ),
      /Local GGUF model not loaded/
    );

    // 2. Premature EOF without done event
    globalThis.fetch = (async () =>
      makeTextSseResponse(['event: token\ndata: {"chunk":"cut off"}\n\n'])) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamSakthaiChat(
          { message: "hi", persona: "core", history: [] },
          { onToken: () => undefined }
        ),
      /closed before completion/i
    );

    // 3. Non-OK HTTP status
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Rate limited" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamSakthaiChat(
          { message: "hi", persona: "core", history: [] },
          { onToken: () => undefined }
        ),
      /Rate limited/
    );

    // 4. Null response body
    globalThis.fetch = (async () => new Response(null, { status: 200 })) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamSakthaiChat(
          { message: "hi", persona: "core", history: [] },
          { onToken: () => undefined }
        ),
      /unavailable/i
    );
  });

  it("streams House of Sak benchmark SSE logs with token chunks and resolves final result", async () => {
    const log1: BenchmarkLogEvent = {
      id: "log-1",
      ts: "2026-12-30T00:00:00.000Z",
      elapsedMs: 12,
      level: "runtime",
      stage: "gguf_stream",
      agent: "dream",
      caseId: "case-dream-1",
      message: "Streaming tokens",
      tokenChunk: "วางแผนความฝัน",
      tokenCount: 6,
      tokensPerSec: 29.5,
    };
    const finalPayload = {
      sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      baselineModel: "Qwen/Qwen2.5-3B-Instruct",
      passThreshold: 75,
      evaluatedAt: "2026-12-30T00:00:01.000Z",
      totalDurationMs: 320,
      summary: {
        sakthaiAvgAccuracy: 94.2,
        baselineAvgAccuracy: 76.1,
        accuracyDelta: 18.1,
        sakthaiP50Ms: 140,
        sakthaiP95Ms: 190,
        baselineP50Ms: 320,
        baselineP95Ms: 410,
        latencyDeltaP50Ms: -180,
        sakthaiPassRate: 100,
        baselinePassRate: 66.7,
        topAgent: "dream",
        casesEvaluated: 1,
      },
      byAgent: [],
      cases: [],
    };

    // Split deliberately across chunks
    const sseA = `event: log\ndata: ${JSON.stringify(log1).slice(0, 40)}`;
    const sseB = `${JSON.stringify(log1).slice(40)}\n\nevent: result\ndata: ${JSON.stringify(finalPayload)}\n\n`;

    globalThis.fetch = (async () => makeTextSseResponse([sseA, sseB])) as typeof fetch;

    const logs: BenchmarkLogEvent[] = [];
    const res = await studioApi.streamHouseOfSakBenchmark(
      {
        sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        baselineModel: "Qwen/Qwen2.5-3B-Instruct",
        testCases: [SAMPLE_TEST_CASE],
      },
      { onLog: (ev) => logs.push(ev) }
    );

    assert.equal(logs.length, 1);
    assert.equal(logs[0].tokenChunk, "วางแผนความฝัน");
    assert.equal(logs[0].tokensPerSec, 29.5);
    assert.equal(res.summary.sakthaiAvgAccuracy, 94.2);
  });

  it("rejects benchmark SSE stream on error events, HTTP failures, or premature close", async () => {
    globalThis.fetch = (async () =>
      makeTextSseResponse(['event: error\ndata: {"error":"Suite aborted"}\n\n'])) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamHouseOfSakBenchmark(
          {
            sakthaiModel: "sakthai",
            baselineModel: "baseline",
            testCases: [SAMPLE_TEST_CASE],
          },
          { onLog: () => undefined }
        ),
      /Suite aborted/
    );

    globalThis.fetch = (async () =>
      makeTextSseResponse(['event: log\ndata: {"id":"1","ts":"","elapsedMs":1,"level":"info","stage":"suite_init","message":"init"}\n\n'])) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamHouseOfSakBenchmark(
          {
            sakthaiModel: "sakthai",
            baselineModel: "baseline",
            testCases: [SAMPLE_TEST_CASE],
          },
          { onLog: () => undefined }
        ),
      /closed before returning final metrics/i
    );

    globalThis.fetch = (async () =>
      new Response("bad request", { status: 400 })) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamHouseOfSakBenchmark(
          {
            sakthaiModel: "sakthai",
            baselineModel: "baseline",
            testCases: [SAMPLE_TEST_CASE],
          },
          { onLog: () => undefined }
        ),
      /Benchmark stream failed \(HTTP 400\)/
    );

    globalThis.fetch = (async () =>
      ({
        ok: true,
        status: 200,
        body: null,
      }) as unknown as Response) as typeof fetch;

    await assert.rejects(
      () =>
        studioApi.streamHouseOfSakBenchmark(
          {
            sakthaiModel: "sakthai",
            baselineModel: "baseline",
            testCases: [SAMPLE_TEST_CASE],
          },
          { onLog: () => undefined }
        ),
      /Benchmark stream response body is unavailable/i
    );
  });

  it("sends well-formed requests across all REST helper endpoints", async () => {
    const seen: Array<{ url: string; method: string }> = [];
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(input), method: init?.method ?? "GET" });
      return new Response(
        JSON.stringify({ schemaVersion: "2.0", source: "test", fetchedAt: "", data: { ok: true } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    await studioApi.downloadSakthaiModel("sakthai-context-0.5b-v9");
    await studioApi.cancelSakthaiDownload("sakthai-context-0.5b-v9");
    await studioApi.deleteSakthaiModel("sakthai-context-0.5b-v9");
    await studioApi.chatWithSakthai({ message: "hi", persona: "core", history: [] });
    await studioApi.getHubReadme("model", "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF");
    await studioApi.compareModels([{ id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF", group: "sakthai" }]);
    await studioApi.semanticSearch({ query: "sakthai", items: [{ id: "1", title: "a", text: "b" }] });
    await studioApi.generateLayers({ prompt: "arch", mode: "svg_layering", aspectRatio: "16:9" });
    await studioApi.analyzeDocument(new FormData());
    await studioApi.evaluateDecisions({ inputText: "x", questions: { q1: { type: "noul" } } });
    await studioApi.runDeepReasoning({ prompt: "explain" });
    await studioApi.evaluateBenchmarkModels([]);
    await studioApi.evaluateHeadToHead({
      prompt: "p",
      sakthaiModel: "s",
      sakthaiOutput: "so",
      baselineModel: "b",
      baselineOutput: "bo",
    });
    await studioApi.runHouseOfSakBenchmark({
      sakthaiModel: "s",
      baselineModel: "b",
      testCases: [SAMPLE_TEST_CASE],
    });

    assert.equal(seen.length, 14);
    assert.deepEqual(seen[2], {
      url: "/api/v2/sakthai/models/sakthai-context-0.5b-v9",
      method: "DELETE",
    });
    assert.ok(seen[4].url.startsWith("/api/v2/hub/readme?kind=model&id="));
    assert.equal(seen[13].url, "/api/v2/benchmarks/house-of-sak");
  });
});
