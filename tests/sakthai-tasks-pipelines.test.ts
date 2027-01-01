import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SakthaiInferenceResult } from "../server/pipelines/sakthaiRuntime.ts";
import {
  type BenchmarkLogEvent,
  analyzeDocumentPipeline,
  evaluateDecisionRubricPipeline,
  generateVisualLayersPipeline,
  runDeepReasoningPipeline,
  runHouseOfSakAgentBenchmarkPipeline,
} from "../server/pipelines/sakthaiTasks.ts";

function makeMockInference(text: string): SakthaiInferenceResult {
  return {
    text,
    modelId: "sakthai-0.5b-v9-q4",
    modelName: "SakThai Context 0.5B v9 (Q4_K_M)",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    latencyMs: 92,
    tokensGenerated: Math.max(12, Math.ceil(text.length / 4)),
    tokensPerSec: 36.5,
  };
}

describe("SakThai local-inference task pipelines (mocked GGUF generator)", () => {
  it("synthesizes metallic SVG architecture diagrams from JSON and falls back cleanly on invalid output", async () => {
    const validRes = await generateVisualLayersPipeline({
      prompt: "House of Sak Bilingual Pipeline",
      mode: "svg_layering",
      generateFn: async () =>
        makeMockInference(
          JSON.stringify({
            title: "SakThai <Edge> Mesh",
            nodes: [
              { label: "Thai Input", subtitle: "Prompt", tier: 0 },
              { label: "SakThai 0.5B", subtitle: "Q4_K_M", tier: 1 },
              { label: "Tool JSON", subtitle: "<tool_call>", tier: 2 },
            ],
          })
        ),
    });

    assert.equal(validRes.mode, "svg_layering");
    assert.ok(validRes.svg.includes("SakThai &lt;Edge&gt; Mesh"));
    assert.ok(validRes.svg.includes("Thai Input"));
    assert.ok(validRes.notes.includes("SakThai Context 0.5B"));

    // Malformed non-JSON triggers deterministic 6-node fallback
    const fallbackRes = await generateVisualLayersPipeline({
      prompt: "Offline GGUF Gateway",
      generateFn: async () => makeMockInference("Not valid JSON at all"),
    });

    assert.ok(fallbackRes.svg.includes("Offline GGUF Gateway"));
    assert.ok(fallbackRes.svg.includes("House of Sak Router"));
    assert.ok(fallbackRes.svg.includes("Local llama.cpp Engine"));
  });

  it("analyzes documents in structured, summary, and QA modes including binary UTF-8 sanitization", async () => {
    // 1. Structured mode with valid JSON
    const structured = await analyzeDocumentPipeline({
      rawText: "SakThai 0.5B achieves 94% bilingual tool validity on Q4_K_M.",
      sourceLabel: "model-card.md",
      mode: "structured",
      question: "Extract metrics",
      generateFn: async () =>
        makeMockInference(
          JSON.stringify({
            title: "SakThai 0.5B Benchmark",
            documentType: "Model Card",
            executiveSummary: "Compact bilingual tool-calling model.",
            keyPoints: ["94% tool validity", "Zero external keys"],
            extractedMetrics: [{ label: "Tool Validity", value: "94%", context: "Q4_K_M" }],
            entities: ["SakThai", "Nanthasit"],
            openQuestions: ["Latency on ARM64?"],
          })
        ),
    });

    assert.equal(structured.mode, "structured");
    assert.equal(structured.structured?.title, "SakThai 0.5B Benchmark");
    assert.equal(structured.structured?.keyPoints.length, 2);
    assert.equal(structured.markdown, null);

    // 2. Structured mode fallback when LLM returns prose instead of JSON
    const fallbackStructured = await analyzeDocumentPipeline({
      file: {
        originalname: "notes.md",
        mimetype: "text/markdown",
        buffer: Buffer.from(
          "SakThai supports Dream, Hope, Care, Joy, Trust, Growth stages locally.\nZero API keys required for local GGUF inference.",
          "utf-8"
        ),
      },
      rawText: "",
      sourceLabel: "",
      mode: "structured",
      question: "",
      generateFn: async () => makeMockInference("Plain text summary without JSON braces."),
    });

    assert.equal(fallbackStructured.fileName, "notes.md");
    assert.equal(fallbackStructured.structured?.documentType, "Technical Document");
    assert.ok((fallbackStructured.structured?.keyPoints.length ?? 0) >= 1);
    assert.ok((fallbackStructured.structured?.extractedMetrics.length ?? 0) >= 2);

    // 3. Binary file upload strips control bytes while keeping Thai & ASCII text (QA mode)
    let capturedPrompt = "";
    const binaryPayload = Buffer.concat([
      Buffer.from([0x00, 0x01, 0x02, 0xff]),
      Buffer.from("SakThai สวัสดี local weights", "utf-8"),
      Buffer.from([0x00, 0x07]),
    ]);
    const qaRes = await analyzeDocumentPipeline({
      file: {
        originalname: "report.bin",
        mimetype: "application/octet-stream",
        buffer: binaryPayload,
      },
      rawText: "",
      sourceLabel: "",
      mode: "qa",
      question: "What language is present?",
      generateFn: async (p) => {
        capturedPrompt = p.prompt;
        return makeMockInference("Contains Thai and English text.");
      },
    });

    assert.equal(qaRes.mode, "qa");
    assert.ok(capturedPrompt.includes("สวัสดี"));
    assert.ok(capturedPrompt.includes("What language is present?"));
    assert.equal(qaRes.markdown, "Contains Thai and English text.");

    // 4. Unreadable empty buffer rejects cleanly
    await assert.rejects(
      () =>
        analyzeDocumentPipeline({
          file: {
            originalname: "empty.bin",
            mimetype: "application/octet-stream",
            buffer: Buffer.from([0x00, 0x01, 0x02]),
          },
          rawText: "",
          sourceLabel: "",
          mode: "summary",
          question: "",
          generateFn: async () => makeMockInference("unused"),
        }),
      /Could not extract readable text/i
    );
  });

  it("evaluates noul, choice, and score decision rubrics across structured, primitive, and fallback responses", async () => {
    const res = await evaluateDecisionRubricPipeline({
      inputText: 'SakThai emitted <tool_call>{"name":"offer_care"}</tool_call>',
      questions: {
        has_tool_call: { type: "noul", instructions: "Contains tool_call?" },
        bool_primitive: { type: "noul", instructions: "Primitive bool" },
        heuristic_noul: { type: "noul", instructions: "Missing key fallback" },
        target_stage: {
          type: "choice",
          instructions: "Pick stage",
          criteria: { dream: "Dream", care: "Care", growth: "Growth" },
        },
        primitive_choice: {
          type: "choice",
          instructions: "Primitive choice",
          criteria: { fast: "Fast", deep: "Deep" },
        },
        quality_score: {
          type: "score",
          instructions: "Rate 0..4",
          criteria: ["0", "1", "2", "3", "4"],
        },
        clamped_score: { type: "score", instructions: "Out of range score" },
      },
      generateFn: async () =>
        makeMockInference(
          JSON.stringify({
            has_tool_call: { value: true, confidence: 0.92 },
            bool_primitive: false,
            target_stage: { choice: "care", confidence: 0.88 },
            primitive_choice: "deep",
            quality_score: { score: 4, confidence: 0.9 },
            clamped_score: 99,
          })
        ),
    });

    const ans = res.answers as Record<string, Record<string, unknown>>;
    assert.equal(ans.has_tool_call.type, "noul");
    assert.equal(ans.has_tool_call.noul, 0.92);
    assert.ok(Number(ans.bool_primitive.noul) <= 0.35);
    assert.ok(Number(ans.heuristic_noul.noul) >= 0.65);

    assert.equal(ans.target_stage.choice, "care");
    assert.equal((ans.target_stage.probabilities as Record<string, number>).care, 0.88);
    assert.equal(ans.primitive_choice.choice, "deep");

    assert.equal(ans.quality_score.score, 4);
    assert.equal(ans.clamped_score.score, 4);
    assert.equal(res.usage.tokensPerSec, 36.5);
  });

  it("extracts <thought> blocks in runDeepReasoningPipeline and provides fallback summaries when absent", async () => {
    const withThoughts = await runDeepReasoningPipeline({
      prompt: "How should we quantize SakThai 3B?",
      context: "Target edge laptop with 4GB RAM",
      generateFn: async () =>
        makeMockInference(
          "<thought>Compare Q4_K_M vs Q8_0 memory footprint.</thought>\nUse Q4_K_M for 2.8GB RAM footprint.\n<thought>Verify Thai tool-call accuracy after quant.</thought>"
        ),
    });

    assert.equal(withThoughts.thoughtSummaries.length, 2);
    assert.equal(withThoughts.answer, "Use Q4_K_M for 2.8GB RAM footprint.");

    const withoutThoughts = await runDeepReasoningPipeline({
      prompt: "Explain House of Sak routing",
      generateFn: async () => makeMockInference("Six stages cycle from Dream to Growth."),
    });

    assert.equal(withoutThoughts.answer, "Six stages cycle from Dream to Growth.");
    assert.equal(withoutThoughts.thoughtSummaries.length, 1);
    assert.match(withoutThoughts.thoughtSummaries[0], /Evaluated locally/);
  });

  it("streams batched gguf_stream token chunks and supports mid-suite AbortSignal in live benchmark mode", async () => {
    const logs: BenchmarkLogEvent[] = [];
    const tokens = [
      "ฉัน",
      "เข้าใจ",
      "ความ",
      "เหนื่อย",
      "ล้า",
      "ครับ ",
      "<tool_call>",
      '{"name":"offer_care",',
      '"arguments":{"tone":"warm"}}',
      "</tool_call>",
    ];

    const result = await runHouseOfSakAgentBenchmarkPipeline({
      sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
      baselineModel: "Qwen/Qwen2.5-3B-Instruct",
      executeLiveSakthai: true,
      onLog: (ev) => logs.push(ev),
      generateFn: async (opts) => {
        for (const tok of tokens) {
          opts.onToken?.(tok);
        }
        return makeMockInference(tokens.join(""));
      },
      testCases: [
        {
          id: "live-care-1",
          agent: "care",
          title: "Care empathy live token stream",
          language: "Thai",
          prompt: "วันนี้เหนื่อยและเครียดมากเลย",
          expectedTool: "offer_care",
          sakthaiResponse: "",
          baselineResponse: "Take a break.",
        },
      ],
    });

    const streamLogs = logs.filter((l) => l.stage === "gguf_stream");
    assert.ok(streamLogs.length >= 2, "Expected multiple flushed gguf_stream token batches");
    assert.equal(
      streamLogs.map((l) => l.tokenChunk ?? "").join(""),
      tokens.join("")
    );
    assert.ok(streamLogs.every((l) => typeof l.tokenCount === "number" && l.tokenCount > 0));
    assert.ok(streamLogs.every((l) => typeof l.tokensPerSec === "number" && l.tokensPerSec > 0));
    assert.ok(logs.some((l) => l.stage === "gguf_infer_done"));
    assert.equal(result.cases[0].generatedSakthaiResponse, tokens.join(""));

    // Verify AbortSignal halts cleanly and emits aborted warn event
    const ac = new AbortController();
    ac.abort();
    const abortedLogs: BenchmarkLogEvent[] = [];
    await assert.rejects(
      () =>
        runHouseOfSakAgentBenchmarkPipeline({
          sakthaiModel: "sakthai",
          baselineModel: "baseline",
          signal: ac.signal,
          onLog: (ev) => abortedLogs.push(ev),
          testCases: [
            {
              id: "abort-1",
              agent: "dream",
              title: "Aborted case",
              language: "English",
              prompt: "Plan dream",
              expectedTool: "plan_dream",
              sakthaiResponse: "ok",
              baselineResponse: "ok",
            },
          ],
        }),
      /Benchmark stream cancelled/
    );
    assert.ok(abortedLogs.some((l) => l.stage === "aborted" && l.level === "warn"));
  });

  it("handles prose-wrapped & malformed JSON braces, numeric noul scores, null parameterCount cohorts, and zero-keyword agent routing", async () => {
    const { evaluateBenchmarkCohortPipeline } = await import("../server/pipelines/sakthaiTasks.ts");

    // 1) Prose-wrapped valid JSON (exercises extractJsonObject brace-slice recovery)
    const proseLayers = await generateVisualLayersPipeline({
      prompt: "Prose-wrapped diagram",
      generateFn: async () =>
        makeMockInference(
          'Sure! Here is your JSON specification:\n{"title":"Prose Recovered","nodes":[{"label":"Ingress","subtitle":"API","tier":0},{"label":"Engine","subtitle":"GGUF","tier":1},{"label":"Output","subtitle":"JSON","tier":2}]}\nHope this helps!'
        ),
    });
    assert.ok(proseLayers.svg.includes("Prose Recovered"));

    // 2) Broken braces inside prose (exercises extractJsonObject inner catch -> deterministic fallback)
    const brokenBracesLayers = await generateVisualLayersPipeline({
      prompt: "Broken braces fallback",
      generateFn: async () => makeMockInference("Output: { invalid: json, missing quotes } end."),
    });
    assert.ok(brokenBracesLayers.svg.includes("Broken braces fallback"));

    // 3) Numeric noul answer + array/missing choice criteria fallback
    const rubric = await evaluateDecisionRubricPipeline({
      inputText: "Plain text without special keywords.",
      questions: {
        numeric_high: { type: "noul", instructions: "Numeric high" },
        numeric_low: { type: "noul", instructions: "Numeric low" },
        fallback_choice: { type: "choice", instructions: "Default options" },
      },
      generateFn: async () =>
        makeMockInference(
          'Prefix note {"numeric_high": 0.85, "numeric_low": 0.2, "fallback_choice": "not_an_option"} suffix.'
        ),
    });
    const ans = rubric.answers as Record<string, Record<string, unknown>>;
    assert.ok(Number(ans.numeric_high.noul) >= 0.65);
    assert.ok(Number(ans.numeric_low.noul) <= 0.35);
    assert.equal(ans.fallback_choice.choice, "option_a");

    // 4) Cohort evaluation with parameterCount: null (exercises estimatedQ4Gb <= 2.5 and > 2.5 branches)
    const cohort = await evaluateBenchmarkCohortPipeline([
      {
        id: "Nanthasit/sakthai-unknown-params-small",
        architecture: "Qwen2ForCausalLM",
        artifactType: "GGUF Edge",
        parameterCount: null,
        contextWindow: 4096,
        estimatedQ4Gb: 1.9,
        hasToolCallTemplate: true,
        baseModel: null,
        tags: ["gguf"],
        readmeExcerpt: "Compact local model.",
      },
      {
        id: "GenericOrg/unknown-params-large",
        architecture: "LlamaForCausalLM",
        artifactType: "Base Instruct",
        parameterCount: null,
        contextWindow: null,
        estimatedQ4Gb: 5.5,
        hasToolCallTemplate: false,
        baseModel: null,
        tags: [],
        readmeExcerpt: "Large weights.",
      },
    ]);
    assert.equal(cohort.evaluations.length, 2);
    assert.ok(cohort.evaluations[0].edgeEfficiencyScore > cohort.evaluations[1].edgeEfficiencyScore);

    // 5) Zero-keyword routing fallback (totalHits === 0 -> 74.0 accuracy)
    const zeroKwRes = await runHouseOfSakAgentBenchmarkPipeline({
      sakthaiModel: "sakthai",
      baselineModel: "baseline",
      executeLiveSakthai: false,
      testCases: [
        {
          id: "zero-kw-1",
          agent: "dream",
          title: "Neutral utterance",
          language: "English",
          prompt: "Alpha beta gamma delta",
          expectedTool: "neutral_tool",
          sakthaiResponse: "Epsilon zeta eta theta",
          baselineResponse: "Iota kappa lambda",
        },
      ],
    });
    assert.equal(zeroKwRes.cases[0].sakthai.routingAccuracy, 74);
  });
});
