import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  assertValidHubAuthor,
  assertValidHubRepoId,
  buildTrustedHuggingFaceUrl,
  clearHubCaches,
  fetchHubProfileV2,
  fetchHubReadmeV2,
  fetchModelComparisonsV2,
} from "../server/pipelines/hubSource.ts";
import {
  assertOfficialSakthaiModel,
  getSakthaiModelById,
  SAKTHAI_MODEL_CATALOG,
} from "../server/pipelines/sakthaiCatalog.ts";
import {
  cancelSakthaiModelDownload,
  deleteSakthaiModel,
  getModelFilePath,
  getSakthaiRuntimeStatus,
  loadSakthaiModel,
  unloadSakthaiModel,
} from "../server/pipelines/sakthaiRuntime.ts";
import {
  evaluateBenchmarkCohortPipeline,
  evaluateDecisionRubricPipeline,
  evaluateHeadToHeadPipeline,
  formatApiError,
  runHouseOfSakAgentBenchmarkPipeline,
  runSemanticSearchPipeline,
} from "../server/pipelines/sakthaiTasks.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearHubCaches();
});

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Hugging Face Hub source pipeline (deterministic mocked fetch)", () => {
  it("normalizes models, datasets, spaces, sorts safely with malformed dates, and caches profile", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      fetchCalls += 1;
      const url = String(input);
      if (url.includes("/api/models?")) {
        return mockJsonResponse([
          {
            id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
            likes: 18,
            downloads: 420,
            tags: ["gguf", "thai", "sakthai"],
            lastModified: "2026-12-20T10:00:00.000Z",
          },
          {
            id: "Nanthasit/dream-agent-lora",
            likes: 5,
            downloads: 90,
            tags: ["peft"],
            lastModified: "not-a-valid-date",
          },
          {
            id: "Nanthasit/open-eval-tool",
            likes: 2,
            downloads: 12,
            tags: [],
            lastModified: "2026-11-01T00:00:00.000Z",
          },
        ]);
      }
      if (url.includes("/api/datasets?")) {
        return mockJsonResponse([
          {
            id: "Nanthasit/thai-tool-dataset",
            likes: 4,
            downloads: 110,
            lastModified: "2026-12-10T00:00:00.000Z",
          },
        ]);
      }
      if (url.includes("/api/spaces?")) {
        return mockJsonResponse([
          {
            id: "Nanthasit/sakthai-space",
            likes: 3,
            sdk: "docker",
            lastModified: "2026-12-15T00:00:00.000Z",
          },
        ]);
      }
      if (url.includes("/api/users/")) {
        return mockJsonResponse({
          user: "Nanthasit",
          fullname: "Nanthasit Burankum",
          numFollowers: 42,
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const first = await fetchHubProfileV2("Nanthasit", false);
    assert.equal(first.schemaVersion, "2.0");
    assert.equal(first.fromCache, false);
    assert.equal(first.data.stats.models, 3);
    assert.equal(first.data.stats.datasets, 1);
    assert.equal(first.data.stats.spaces, 1);
    assert.equal(first.data.stats.totalRepos, 5);
    assert.equal(first.data.stats.totalDownloads, 632);
    assert.equal(first.data.repos[0].family, "SakThai Family");
    assert.ok(first.data.repos.some((r) => r.family === "House of Sak"));
    assert.ok(first.data.repos.some((r) => r.family === "Training Datasets"));
    assert.ok(first.data.repos.some((r) => r.family === "Open Releases"));

    const callsAfterFirst = fetchCalls;
    const second = await fetchHubProfileV2("Nanthasit", false);
    assert.equal(second.fromCache, true);
    assert.equal(fetchCalls, callsAfterFirst);

    // Force refresh while upstream is down -> graceful stale cache fallback
    globalThis.fetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    const stale = await fetchHubProfileV2("Nanthasit", true);
    assert.equal(stale.source, "huggingface-hub-v2-stale-cache");
    assert.equal(stale.fromCache, true);
  });

  it("throws descriptive error when upstream profile fetch fails with empty cache", async () => {
    globalThis.fetch = (async () => new Response("Unavailable", { status: 503 })) as typeof fetch;
    await assert.rejects(
      () => fetchHubProfileV2("UnknownAuthor", true),
      /Could not reach Hugging Face Hub API/
    );
  });

  it("fetches README with URL fallback, caches result, and propagates HTTP status on failure", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/raw/main/README.md")) {
        return new Response("Not found", { status: 404 });
      }
      if (url.includes("/resolve/main/README.md")) {
        return new Response("# SakThai Model Card\nLocal GGUF weights.", { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const first = await fetchHubReadmeV2("model", "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF");
    assert.equal(first.fromCache, false);
    assert.match(first.data.markdown, /SakThai Model Card/);

    const cached = await fetchHubReadmeV2("model", "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF");
    assert.equal(cached.fromCache, true);

    globalThis.fetch = (async () => new Response("Missing", { status: 404 })) as typeof fetch;
    await assert.rejects(
      () => fetchHubReadmeV2("dataset", "Nanthasit/missing-dataset"),
      (err: Error & { status?: number }) => err.status === 404
    );
  });

  it("fetches model comparison specs including GGUF, PEFT LoRA, and unavailable fallback", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/api/models/Nanthasit/sakthai-context-0.5b-merged-v9-GGUF")) {
        return mockJsonResponse({
          id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          author: "Nanthasit",
          downloads: 300,
          likes: 12,
          library_name: "gguf",
          tags: ["gguf", "base_model:quantized:Qwen/Qwen2.5-0.5B-Instruct"],
          config: { model_type: "qwen2", architectures: ["Qwen2ForCausalLM"] },
        });
      }
      if (url.endsWith("/tree/main") && url.includes("sakthai-context-0.5b")) {
        return mockJsonResponse([
          { path: "sakthai-0.5b-v9-Q4_K_M.gguf", lfs: { size: 397_800_000 } },
        ]);
      }
      if (url.includes("config.json") && url.includes("sakthai-context-0.5b")) {
        return mockJsonResponse({
          architectures: ["Qwen2ForCausalLM"],
          model_type: "qwen2",
          max_position_embeddings: 32768,
          hidden_size: 896,
          num_hidden_layers: 24,
          vocab_size: 151936,
        });
      }
      if (url.includes("README.md") && url.includes("sakthai-context-0.5b")) {
        return new Response("Supports <tool_call> bilingual Thai/EN.", { status: 200 });
      }
      if (url.endsWith("/api/models/Nanthasit/sakthai-lora-adapter")) {
        return mockJsonResponse({
          id: "Nanthasit/sakthai-lora-adapter",
          library_name: "peft",
          cardData: { base_model: ["Qwen/Qwen2.5-3B-Instruct"] },
          safetensors: { total: 3_000_000_000, parameters: { BF16: 3_000_000_000 } },
          tags: ["peft", "thai"],
        });
      }
      if (url.endsWith("/tree/main") && url.includes("sakthai-lora-adapter")) {
        return mockJsonResponse([{ path: "adapter_config.json", size: 512 }]);
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const res = await fetchModelComparisonsV2([
      { id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF", group: "sakthai" },
      { id: "Nanthasit/sakthai-lora-adapter", group: "sakthai" },
      { id: "UnknownOrg/private-model", group: "baseline" },
    ]);

    assert.equal(res.data.models.length, 3);
    const ggufSpec = res.data.models[0];
    assert.equal(ggufSpec.artifactType, "GGUF Edge");
    assert.equal(ggufSpec.hasToolCallTemplate, true);
    assert.equal(ggufSpec.contextWindow, 32768);
    assert.equal(ggufSpec.baseModel, "Qwen/Qwen2.5-0.5B-Instruct");

    const loraSpec = res.data.models[1];
    assert.equal(loraSpec.artifactType, "PEFT LoRA");
    assert.equal(loraSpec.baseModel, "Qwen/Qwen2.5-3B-Instruct");
    assert.deepEqual(loraSpec.precisionDtypes, ["BF16"]);

    const missingSpec = res.data.models[2];
    assert.equal(missingSpec.architecture, "Unavailable");
    assert.ok(missingSpec.error);
  });

  it("returns 502 when fetchTextWithFallback encounters network throws and tolerates malformed config.json in comparisons", async () => {
    // 1) Network exception across all README fallback URLs -> status 502
    globalThis.fetch = (async () => {
      throw new DOMException("Network timeout", "AbortError");
    }) as typeof fetch;

    await assert.rejects(
      () => fetchHubReadmeV2("space", "Nanthasit/timeout-space"),
      (err: Error & { status?: number }) => err.status === 502
    );

    // 2) Model comparison handles corrupt config.json + empty tree gracefully
    let compareFetchCount = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      compareFetchCount += 1;
      const url = String(input);
      if (url.endsWith("/api/models/Nanthasit/partial-card-model")) {
        return mockJsonResponse({
          id: "Nanthasit/partial-card-model",
          downloads: 15,
          likes: 1,
          tags: ["thai"],
        });
      }
      if (url.includes("config.json")) {
        return new Response("{corrupt-json", { status: 200 });
      }
      if (url.endsWith("/tree/main")) {
        return mockJsonResponse([]);
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const partial = await fetchModelComparisonsV2([
      { id: "Nanthasit/partial-card-model", group: "sakthai" },
    ]);
    assert.equal(partial.data.models.length, 1);
    assert.equal(partial.data.models[0].id, "Nanthasit/partial-card-model");
    assert.equal(partial.data.models[0].contextWindow, null);
    const callsAfterFirst = compareFetchCount;
    assert.ok(callsAfterFirst > 0);

    // Second comparison call for the exact same model hits compareCache (zero new upstream fetches)
    const cachedPartial = await fetchModelComparisonsV2([
      { id: "Nanthasit/partial-card-model", group: "sakthai" },
    ]);
    assert.equal(cachedPartial.data.models[0].id, "Nanthasit/partial-card-model");
    assert.equal(compareFetchCount, callsAfterFirst);
  });

  it("rejects SSRF and path-traversal authors, repo IDs, and URLs with HTTP 400 before calling fetch", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response("Should never be reached", { status: 200 });
    }) as typeof fetch;

    const maliciousAuthors = [
      "../evil",
      "evil.com/x",
      "@attacker",
      "user?foo=bar",
      "user#fragment",
      "a..b",
      "",
      "   ",
    ];
    for (const badAuthor of maliciousAuthors) {
      assert.throws(
        () => assertValidHubAuthor(badAuthor),
        (err: Error & { status?: number }) => err.status === 400
      );
      await assert.rejects(
        () => fetchHubProfileV2(badAuthor, true),
        (err: Error & { status?: number }) => err.status === 400
      );
    }

    const maliciousRepoIds = [
      "../evil",
      "https://evil.com/x",
      "evil.com/x/y",
      "owner/repo?foo=bar",
      "@attacker/repo",
      "owner/..",
      "./repo",
      "owner/a..b",
      "only-one-segment",
    ];
    for (const badId of maliciousRepoIds) {
      assert.throws(
        () => assertValidHubRepoId(badId),
        (err: Error & { status?: number }) => err.status === 400
      );
      await assert.rejects(
        () => fetchHubReadmeV2("model", badId),
        (err: Error & { status?: number }) => err.status === 400
      );
      await assert.rejects(
        () => fetchModelComparisonsV2([{ id: badId, group: "sakthai" }]),
        (err: Error & { status?: number }) => err.status === 400
      );
    }

    for (const badPath of [
      "https://evil.com/api",
      "//evil.com/api",
      "/owner/%2e%2e/secret",
      "/owner/..%5csecret",
      "/owner/../other",
    ]) {
      assert.throws(
        () => buildTrustedHuggingFaceUrl(badPath),
        (err: Error & { status?: number }) => err.status === 400
      );
    }

    assert.equal(fetchCalls, 0);
  });
});

describe("SakThai catalog, runtime guards, and deterministic evaluation pipelines", () => {
  it("validates all official catalog models and rejects unverified IDs", () => {
    assert.ok(SAKTHAI_MODEL_CATALOG.length >= 6);
    for (const model of SAKTHAI_MODEL_CATALOG) {
      const found = getSakthaiModelById(`  ${model.id}  `);
      assert.equal(found?.id, model.id);
      const asserted = assertOfficialSakthaiModel(model.id);
      assert.equal(asserted.repoId, model.repoId);
      const localPath = getModelFilePath(asserted);
      assert.ok(localPath.endsWith(asserted.fileName));
    }
    assert.equal(getSakthaiModelById("meta-llama/Llama-3"), null);
    assert.throws(() => assertOfficialSakthaiModel("../evil.gguf"), /Only official SakThai models/);
  });

  it("handles runtime lifecycle edge cases safely without downloading weights", async () => {
    const status = getSakthaiRuntimeStatus();
    assert.equal(status.engine, "node-llama-cpp");
    assert.equal(status.policy, "sakthai-only-local-zero-key");
    assert.equal(cancelSakthaiModelDownload("sakthai-0.5b-v9-q4"), false);

    await unloadSakthaiModel();
    await assert.rejects(
      () => loadSakthaiModel("sakthai-3b-v6-q4"),
      /is not downloaded yet/
    );
    await assert.rejects(
      () => deleteSakthaiModel("not-official"),
      /Only official SakThai models/
    );
    const afterDelete = await deleteSakthaiModel("sakthai-3b-v6-q4");
    assert.equal(afterDelete.engine, "node-llama-cpp");
  });

  it("ranks bilingual Thai and English documents via runSemanticSearchPipeline", async () => {
    const res = await runSemanticSearchPipeline({
      query: "ภาษาไทย tool_call gguf",
      items: [
        { id: "a", title: "Random English Doc", text: "weather forecast for london" },
        { id: "b", title: "SakThai GGUF", text: "โมเดลภาษาไทยสำหรับ tool_call และ gguf" },
      ],
    });
    assert.equal(res.results.length, 2);
    assert.equal(res.results[0].id, "b");
    assert.ok(res.results[0].similarity > res.results[1].similarity);
  });

  it("evaluates benchmark cohorts and head-to-head outputs accurately", async () => {
    const cohort = await evaluateBenchmarkCohortPipeline([
      {
        id: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        architecture: "Qwen2ForCausalLM",
        artifactType: "GGUF Edge",
        parameterCount: 500_000_000,
        contextWindow: 32768,
        estimatedQ4Gb: 0.9,
        hasToolCallTemplate: true,
        baseModel: "Qwen/Qwen2.5-0.5B-Instruct",
        tags: ["gguf", "thai", "tool-calling", "sakthai"],
        readmeExcerpt: "SakThai Context supports Thai <tool_call> BFCL evaluation. ".repeat(20),
      },
      {
        id: "GenericOrg/large-base-14b",
        architecture: "LlamaForCausalLM",
        artifactType: "Base Instruct",
        parameterCount: 14_000_000_000,
        contextWindow: null,
        estimatedQ4Gb: 9.2,
        hasToolCallTemplate: false,
        baseModel: null,
        tags: ["en"],
        readmeExcerpt: "Basic model.",
      },
    ]);

    assert.equal(cohort.evaluations.length, 2);
    assert.ok(cohort.evaluations[0].compositeScore > cohort.evaluations[1].compositeScore);
    assert.ok(cohort.evaluations[0].edgeEfficiencyScore > cohort.evaluations[1].edgeEfficiencyScore);

    const h2h = await evaluateHeadToHeadPipeline({
      prompt: "ช่วยตั้งเตือนพักสายตา 21:00",
      sakthaiOutput:
        '<tool_call>{"name":"schedule_checkin","arguments":{"time":"21:00","note":"พักสายตา"}}</tool_call>',
      baselineOutput: "You should take a break at 9 PM. ".repeat(35),
    });
    assert.ok(h2h.sakthai.composite > h2h.baseline.composite);
    assert.ok(h2h.sakthai.validJsonProb > 90);
    assert.ok(h2h.sakthai.conciseness > h2h.baseline.conciseness);
  });

  it("runs all 6 House of Sak stages and honors AbortSignal cancellation", async () => {
    const logs: string[] = [];
    const stages = [
      { id: "d1", agent: "dream" as const, tool: "create_vision_milestone", prompt: "วางแผนอนาคต 3 ปี" },
      { id: "h1", agent: "hope" as const, tool: "log_resilience_reflection", prompt: "ช่วยให้กำลังใจหลังล้ม" },
      { id: "c1", agent: "care" as const, tool: "schedule_checkin", prompt: "เหนื่อยล้าขอพักใจ" },
      { id: "j1", agent: "joy" as const, tool: "record_gratitude_moment", prompt: "ขอบคุณและฉลองความสำเร็จ" },
      { id: "t1", agent: "trust" as const, tool: "draft_boundary_agreement", prompt: "กำหนดขอบเขตอย่างซื่อสัตย์" },
      { id: "g1", agent: "growth" as const, tool: "create_study_sprint", prompt: "แผนฝึกเขียนโค้ดพัฒนาทักษะ" },
    ];

    const res = await runHouseOfSakAgentBenchmarkPipeline({
      sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      baselineModel: "Qwen/Qwen2.5-3B-Instruct",
      passThreshold: 75,
      executeLiveSakthai: false,
      onLog: (ev) => logs.push(ev.stage),
      testCases: stages.map((s, idx) => ({
        id: s.id,
        agent: s.agent,
        title: `Stage ${s.agent}`,
        language: "Thai/EN",
        prompt: s.prompt,
        expectedTool: s.tool,
        sakthaiResponse: `<tool_call>{"name":"${s.tool}","arguments":{"agent":"${s.agent}","note":"${s.prompt}"}}</tool_call>`,
        baselineResponse: "General response without structured tool call.",
        sakthaiLocalLatencyMs: 110 + idx * 10,
        baselineLocalLatencyMs: 280 + idx * 15,
      })),
    });

    assert.equal(res.byAgent.length, 6);
    assert.equal(res.summary.casesEvaluated, 6);
    assert.ok(res.summary.sakthaiAvgAccuracy > res.summary.baselineAvgAccuracy);
    assert.ok(res.summary.sakthaiP50Ms > 0);
    assert.ok(res.summary.sakthaiP95Ms >= res.summary.sakthaiP50Ms);
    assert.ok(logs.includes("suite_init"));
    assert.ok(logs.includes("suite_complete"));

    // Verify AbortSignal cancellation
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () =>
        runHouseOfSakAgentBenchmarkPipeline({
          sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
          baselineModel: "Qwen/Qwen2.5-3B-Instruct",
          signal: controller.signal,
          testCases: [
            {
              id: "abort-1",
              agent: "care",
              title: "Abort Test",
              language: "EN",
              prompt: "Rest check-in",
              expectedTool: "schedule_checkin",
              sakthaiResponse: '<tool_call>{"name":"schedule_checkin"}</tool_call>',
              baselineResponse: "Rest.",
            },
          ],
        }),
      /Benchmark stream cancelled/
    );
  });

  it("redacts all secret formats and maps status codes cleanly in formatApiError", () => {
    const syntheticSk = ["sk-", "syntheticsecretvalue123456"].join("");
    const err409 = formatApiError(new Error(`409 conflict with ${syntheticSk}`));
    assert.equal(err409.status, 409);
    assert.match(err409.message, /\[REDACTED_SECRET\]/);

    const errNotDl = formatApiError(new Error("SakThai 0.5B is not downloaded yet."));
    assert.equal(errNotDl.status, 400);

    const syntheticGh = ["ghp_", "1234567890abcdefghij"].join("");
    const errGh = formatApiError(`503 upstream ${syntheticGh} failed`);
    assert.equal(errGh.status, 503);
    assert.match(errGh.message, /\[REDACTED_TOKEN\]/);
  });

  it("ignores __proto__, constructor, and prototype keys cleanly in evaluateDecisionRubricPipeline", async () => {
    const rawQuestions = JSON.parse(
      JSON.stringify({
        safeCheck: { type: "noul", instructions: "Is it safe?" },
        safeChoice: {
          type: "choice",
          instructions: "Pick tier",
          criteria: {
            __proto__: "pollute",
            constructor: "pollute",
            prototype: "pollute",
            gold: "Primary tier",
            silver: "Secondary tier",
          },
        },
      })
    ) as Record<string, unknown>;
    Object.defineProperty(rawQuestions, "__proto__", {
      value: { type: "noul", instructions: "Injected proto" },
      enumerable: true,
      configurable: true,
    });
    Object.defineProperty(rawQuestions, "constructor", {
      value: { type: "score", instructions: "Injected constructor" },
      enumerable: true,
      configurable: true,
    });
    Object.defineProperty(rawQuestions, "prototype", {
      value: { type: "choice", instructions: "Injected prototype" },
      enumerable: true,
      configurable: true,
    });

    const result = await evaluateDecisionRubricPipeline({
      inputText: 'SakThai {"name":"schedule_checkin"}',
      questions: rawQuestions,
      generateFn: async () => ({
        modelId: "sakthai-0.5b-v9-q4",
        modelName: "SakThai 0.5B Mock",
        repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        text: '```json\n{"safeCheck":{"value":true,"confidence":0.91},"safeChoice":{"choice":"gold","confidence":0.88},"__proto__":{"value":true},"constructor":{"score":4}}\n```',
        latencyMs: 12,
        tokensGenerated: 24,
        tokensPerSec: 120,
      }),
    });

    assert.equal(Object.prototype.hasOwnProperty.call(result.answers, "__proto__"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(result.answers, "constructor"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(result.answers, "prototype"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(result.answers, "safeCheck"), true);
    const choiceAnswer = result.answers.safeChoice as {
      choice: string;
      probabilities: Record<string, number>;
    };
    assert.equal(choiceAnswer.choice, "gold");
    assert.deepEqual(Object.keys(choiceAnswer.probabilities).sort(), ["gold", "silver"]);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});
