import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  assertOfficialSakthaiModel,
  SAKTHAI_MODEL_CATALOG,
} from "../server/pipelines/sakthaiCatalog.ts";
import {
  evaluateHeadToHeadPipeline,
  formatApiError,
  runSemanticSearchPipeline,
} from "../server/pipelines/sakthaiTasks.ts";

const ALLOWED_IDS = new Set(SAKTHAI_MODEL_CATALOG.map((m) => m.id));

describe("Property-based security fuzzing (fast-check)", () => {
  it("fuzzes assertOfficialSakthaiModel to block every non-allowlisted or traversal model ID", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 160 }), (candidateId) => {
        if (ALLOWED_IDS.has(candidateId.trim())) {
          const spec = assertOfficialSakthaiModel(candidateId);
          assert.ok(spec.repoId.startsWith("Nanthasit/sakthai-"));
          assert.ok(spec.fileName.toLowerCase().endsWith(".gguf"));
          assert.equal(spec.fileName.includes(".."), false);
        } else {
          assert.throws(() => assertOfficialSakthaiModel(candidateId), /Only official SakThai models/);
        }
      }),
      { numRuns: 200 }
    );
  });

  it("fuzzes formatApiError to guarantee secret redaction, bounded message length, and valid HTTP status", () => {
    const tokenChars = fc.stringMatching(/^[0-9A-Za-z]{16,32}$/);
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), tokenChars, (prefix, randomSuffix) => {
        const syntheticGoogleKey = `AIza${randomSuffix}`;
        const syntheticHfToken = `hf_${randomSuffix}`;
        const raw = `${prefix} ${syntheticGoogleKey} ${syntheticHfToken}`;
        const formatted = formatApiError(new Error(raw));

        assert.ok(formatted.status >= 400 && formatted.status < 600);
        assert.ok(formatted.message.length <= 320);
        assert.equal(formatted.message.includes(syntheticGoogleKey), false);
        assert.equal(formatted.message.includes(syntheticHfToken), false);
      }),
      { numRuns: 150 }
    );
  });

  it("fuzzes runSemanticSearchPipeline across arbitrary bilingual strings with bounded finite similarities", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 120 }),
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 40 }),
            title: fc.string({ maxLength: 80 }),
            text: fc.string({ maxLength: 180 }),
          }),
          { minLength: 1, maxLength: 8 }
        ),
        async (query, items) => {
          const res = await runSemanticSearchPipeline({ query, items });
          assert.equal(res.results.length, items.length);
          for (const row of res.results) {
            assert.ok(Number.isFinite(row.similarity));
            assert.ok(row.similarity >= 0 && row.similarity <= 1.0001);
          }
        }
      ),
      { numRuns: 80 }
    );
  });

  it("fuzzes evaluateHeadToHeadPipeline across malformed JSON and tool_call fragments without crashing", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 120 }),
        fc.string({ minLength: 1, maxLength: 240 }),
        fc.string({ minLength: 1, maxLength: 240 }),
        async (prompt, sakthaiOutput, baselineOutput) => {
          const res = await evaluateHeadToHeadPipeline({
            prompt,
            sakthaiOutput,
            baselineOutput,
          });
          for (const metric of [res.sakthai, res.baseline]) {
            assert.ok(metric.composite >= 0 && metric.composite <= 100);
            assert.ok(metric.validJsonProb >= 0 && metric.validJsonProb <= 100);
            assert.ok(metric.argumentPrecision >= 0 && metric.argumentPrecision <= 100);
          }
        }
      ),
      { numRuns: 80 }
    );
  });
});
