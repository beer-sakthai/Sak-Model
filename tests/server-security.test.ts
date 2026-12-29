import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../server.ts";
import { formatApiError } from "../server/pipelines/sakthaiTasks.ts";
import { resolveAssetUrl } from "../src/app/utils/asset-url.ts";

let baseUrl = "";
let closeServer: (() => Promise<void>) | null = null;

describe("SakThai-only local full-stack API security, validation, and zero-key hygiene", () => {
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

  it("exposes /api/v2/health with hardened security headers and SakThai-only policy", async () => {
    const res = await fetch(`${baseUrl}/api/v2/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.ok(res.headers.get("permissions-policy")?.includes("geolocation=()"));
    assert.equal(res.headers.get("x-dns-prefetch-control"), "off");
    assert.equal(res.headers.get("x-permitted-cross-domain-policies"), "none");
    assert.equal(res.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(
      res.headers.get("content-security-policy"),
      "default-src 'none'; frame-ancestors 'none'"
    );
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.ok(res.headers.get("ratelimit"), "Expected standard RateLimit header on API routes");
    assert.ok(res.headers.get("ratelimit-policy"), "Expected RateLimit-Policy header on API routes");

    const body = (await res.json()) as {
      status: string;
      schemaVersion: string;
      service: string;
      policy: string;
    };
    assert.equal(body.status, "ok");
    assert.equal(body.schemaVersion, "2.0");
    assert.equal(body.service, "sakthai-hub-studio");
    assert.equal(body.policy, "sakthai-only-local-zero-key");
  });

  it("lists only official Nanthasit/sakthai-* GGUF models in /api/v2/sakthai/status", async () => {
    const res = await fetch(`${baseUrl}/api/v2/sakthai/status`);
    assert.equal(res.status, 200);
    const envelope = (await res.json()) as {
      data: {
        engine: string;
        policy: string;
        models: Array<{ id: string; repoId: string; fileName: string }>;
      };
    };
    assert.equal(envelope.data.engine, "node-llama-cpp");
    assert.equal(envelope.data.policy, "sakthai-only-local-zero-key");
    assert.ok(envelope.data.models.length >= 4);
    for (const model of envelope.data.models) {
      assert.ok(model.repoId.startsWith("Nanthasit/sakthai-"), `Unexpected repo ${model.repoId}`);
      assert.ok(model.fileName.toLowerCase().endsWith(".gguf"));
    }
  });

  it("rejects non-SakThai models on /api/v2/sakthai/download and /api/v2/sakthai/load", async () => {
    const badDownload = await fetch(`${baseUrl}/api/v2/sakthai/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelId: "meta-llama/Llama-3.2-3B-Instruct" }),
    });
    assert.equal(badDownload.status, 400);
    const dlBody = (await badDownload.json()) as { error: string };
    assert.match(dlBody.error, /Only official SakThai models/);

    const badLoad = await fetch(`${baseUrl}/api/v2/sakthai/load`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelId: "../../etc/passwd" }),
    });
    assert.equal(badLoad.status, 400);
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

  it("runs local zero-key House of Sak benchmark evaluation cleanly", async () => {
    const res = await fetch(`${baseUrl}/api/v2/benchmarks/house-of-sak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        baselineModel: "Qwen/Qwen2.5-3B-Instruct",
        executeLiveSakthai: false,
        testCases: [
          {
            id: "case-care-1",
            agent: "care",
            title: "Care Check-in",
            language: "Thai/EN",
            prompt: "ทำงานหนักจนล้า ช่วยตั้งเตือนพักคืนนี้ 21:00",
            expectedTool: "schedule_checkin",
            sakthaiResponse:
              '<tool_call>{"name":"schedule_checkin","arguments":{"agent_lane":"care","time":"21:00"}}</tool_call>',
            baselineResponse: "You should take a rest at 9 PM.",
            sakthaiLocalLatencyMs: 140,
            baselineLocalLatencyMs: 280,
          },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: { summary: { sakthaiAvgAccuracy: number; sakthaiP50Ms: number } };
    };
    assert.ok(body.data.summary.sakthaiAvgAccuracy > 70);
    assert.equal(body.data.summary.sakthaiP50Ms, 140);
  });

  it("streams real-time House of Sak benchmark log events via SSE", async () => {
    const res = await fetch(`${baseUrl}/api/v2/benchmarks/house-of-sak/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sakthaiModel: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
        baselineModel: "Qwen/Qwen2.5-3B-Instruct",
        executeLiveSakthai: false,
        testCases: [
          {
            id: "case-stream-1",
            agent: "care",
            title: "Care Check-in Stream",
            language: "Thai/EN",
            prompt: "ทำงานหนักจนล้า ช่วยตั้งเตือนพักคืนนี้ 21:00",
            expectedTool: "schedule_checkin",
            sakthaiResponse:
              '<tool_call>{"name":"schedule_checkin","arguments":{"agent_lane":"care","time":"21:00"}}</tool_call>',
            baselineResponse: "Take a rest at 9 PM.",
            sakthaiLocalLatencyMs: 120,
            baselineLocalLatencyMs: 260,
          },
        ],
      }),
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
    const raw = await res.text();
    assert.match(raw, /event: log/);
    assert.match(raw, /suite_init/);
    assert.match(raw, /case_scored/);
    assert.match(raw, /suite_complete/);
    assert.match(raw, /event: result/);
  });

  it("enforces HTTP 429 rate limiting when a client exceeds heavy endpoint burst limits", async () => {
    const isolatedApp = await createApp({ serveFrontend: false });
    const isolatedServer = await new Promise<ReturnType<typeof isolatedApp.listen>>((resolve) => {
      const s = isolatedApp.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = isolatedServer.address() as AddressInfo;
    const isolatedUrl = `http://127.0.0.1:${addr.port}`;

    try {
      let lastStatus = 200;
      for (let i = 0; i < 42; i++) {
        const r = await fetch(`${isolatedUrl}/api/v2/sakthai/download/cancel`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modelId: "sakthai-0.5b-v9-q4" }),
        });
        lastStatus = r.status;
        if (lastStatus === 429) break;
      }
      assert.equal(lastStatus, 429, "Expected heavy endpoint burst to trigger HTTP 429 rate limit");
    } finally {
      await new Promise<void>((resolve, reject) => {
        isolatedServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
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
    const syntheticKey = ["AIza", "SyntheticTestPattern0001"].join("");
    const syntheticToken = ["hf_", "synthetictoken0001"].join("");
    const leaked = formatApiError(
      new Error(`502 upstream error for key ${syntheticKey} and token ${syntheticToken}`)
    );
    assert.equal(leaked.status, 502);
    assert.equal(leaked.message.includes(syntheticKey), false);
    assert.equal(leaked.message.includes(syntheticToken), false);
    assert.match(leaked.message, /\[REDACTED_KEY\]/);
    assert.match(leaked.message, /\[REDACTED_TOKEN\]/);
  });

  it("contains zero hardcoded secrets, zero Gemini imports, zero stale cloud branding, and zero API key references", () => {
    const secretRegex =
      /\b(AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z_-]{20,}|hf_[0-9A-Za-z]{20,})\b/;
    const forbiddenApiKeyRegex = /\b(GEMINI_API_KEY|VITE_.*API_KEY|@google\/genai)\b/i;
    const staleCloudBrandingRegex = /\b(Nano Banana|Gemini 4|Gemini Decision|Decision 2|Gemini Helium|Gemini Embedding)\b/i;

    function scanFile(full: string) {
      const content = fs.readFileSync(full, "utf-8");
      assert.equal(secretRegex.test(content), false, `Potential secret detected in ${full}`);
      assert.equal(
        forbiddenApiKeyRegex.test(content),
        false,
        `Forbidden external API key or cloud AI dependency detected in ${full}`
      );
      assert.equal(
        staleCloudBrandingRegex.test(content),
        false,
        `Stale cloud AI label detected in ${full}`
      );
    }

    function scanDir(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(full);
        } else if (/\.(ts|js|html|css|json)$/.test(entry.name)) {
          scanFile(full);
        }
      }
    }

    scanDir(path.resolve(process.cwd(), "src"));
    scanDir(path.resolve(process.cwd(), "server"));
    scanFile(path.resolve(process.cwd(), "server.ts"));
    scanFile(path.resolve(process.cwd(), "package.json"));
  });

  it("strips prototype pollution keys cleanly from JSON API payloads", async () => {
    const res = await fetch(`${baseUrl}/api/v2/benchmarks/house-of-sak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        __proto__: { polluted: true },
        constructor: { prototype: { polluted: true } },
        testCases: [],
      }),
    });
    assert.equal(res.status, 400);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });

  it("enforces GitHub community health files and high-security SHA-pinned Actions workflows", () => {
    const root = process.cwd();
    const requiredDocs = [
      "CODE_OF_CONDUCT.md",
      "CONTRIBUTING.md",
      "SECURITY.md",
      "SUPPORT.md",
      ".github/CODEOWNERS",
      ".github/PULL_REQUEST_TEMPLATE.md",
      ".github/dependabot.yml",
      ".github/ISSUE_TEMPLATE/config.yml",
      ".github/ISSUE_TEMPLATE/bug_report.yml",
      ".github/ISSUE_TEMPLATE/feature_request.yml",
      ".github/ISSUE_TEMPLATE/model_benchmark_report.yml",
      ".github/ISSUE_TEMPLATE/documentation.yml",
    ];
    for (const rel of requiredDocs) {
      assert.ok(fs.existsSync(path.join(root, rel)), `Missing required GitHub file: ${rel}`);
    }

    const wfDir = path.join(root, ".github/workflows");
    const wfFiles = fs.readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f));
    assert.ok(wfFiles.length >= 4, "Expected at least 4 hardened GitHub Actions workflows");

    for (const wf of wfFiles) {
      const content = fs.readFileSync(path.join(wfDir, wf), "utf-8");
      assert.match(
        content,
        /^permissions:\s*\{\s*\}\s*$/m,
        `${wf} must declare top-level least-privilege "permissions: {}"`
      );
      const usesMatches = [...content.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)];
      for (const m of usesMatches) {
        const ref = m[1].trim();
        if (ref.startsWith("./")) continue;
        assert.match(
          ref,
          /@[0-9a-f]{40}$/,
          `${wf}: action "${ref}" must be pinned to a full 40-char commit SHA`
        );
      }
      const checkoutCount = (content.match(/uses:\s*actions\/checkout@/g) || []).length;
      const persistFalseCount = (content.match(/persist-credentials:\s*false/g) || []).length;
      assert.ok(
        persistFalseCount >= checkoutCount,
        `${wf}: every actions/checkout step must disable persist-credentials`
      );
    }

    // Verify lockfile hygiene: patched tar >= 8.0.2 in package-lock.json and secondary bun.lock ignored
    const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf-8");
    assert.match(gitignore, /^bun\.lock$/m, ".gitignore must exclude stale secondary bun.lock");
    const pkgLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf-8")) as {
      packages?: Record<string, { version?: string }>;
    };
    for (const [pkgPath, entry] of Object.entries(pkgLock.packages ?? {})) {
      if ((pkgPath === "node_modules/tar" || pkgPath.endsWith("/tar")) && entry.version) {
        const [major] = entry.version.split(".").map(Number);
        assert.ok(
          major >= 8,
          `Vulnerable tar@${entry.version} found in package-lock.json (${pkgPath}); expected >= 8.0.2`
        );
      }
    }
  });

  it("boots cleanly in Express 5 production mode and handles empty-body POST requests without crashing", async () => {
    const prodApp = await createApp({ serveFrontend: true, isProduction: true });
    const prodServer = await new Promise<ReturnType<typeof prodApp.listen>>((resolve) => {
      const s = prodApp.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = prodServer.address() as AddressInfo;
    const prodUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const healthRes = await fetch(`${prodUrl}/api/v2/health`);
      assert.equal(healthRes.status, 200);

      // Express 5 sets req.body to undefined when no JSON body is sent — must return clean 400, not 500
      const emptyPost = await fetch(`${prodUrl}/api/v2/hub/compare`, { method: "POST" });
      assert.equal(emptyPost.status, 400);

      const unknownApi = await fetch(`${prodUrl}/api/v2/nonexistent`);
      assert.equal(unknownApi.status, 404);
    } finally {
      await new Promise<void>((resolve, reject) => {
        prodServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("includes hardened GitHub Pages deploy workflow and resolves subpath asset URLs cleanly", () => {
    const pagesWf = path.join(process.cwd(), ".github/workflows/deploy-github-pages.yml");
    assert.ok(fs.existsSync(pagesWf), "Missing .github/workflows/deploy-github-pages.yml");
    const content = fs.readFileSync(pagesWf, "utf-8");
    assert.match(content, /actions\/configure-pages@[0-9a-f]{40}/);
    assert.match(content, /actions\/upload-pages-artifact@[0-9a-f]{40}/);
    assert.match(content, /actions\/deploy-pages@[0-9a-f]{40}/);

    assert.equal(
      resolveAssetUrl("/assets/aistudio/claiming-the-crown_bfe22c05.mp3", "/"),
      "/assets/aistudio/claiming-the-crown_bfe22c05.mp3"
    );
    assert.equal(
      resolveAssetUrl("/assets/aistudio/claiming-the-crown_bfe22c05.mp3", "/Sak-Model"),
      "/Sak-Model/assets/aistudio/claiming-the-crown_bfe22c05.mp3"
    );
    assert.equal(
      resolveAssetUrl("/src/assets/images/sakthai_hero_banner_1798460948395.jpg", "/Sak-Model/"),
      "/Sak-Model/src/assets/images/sakthai_hero_banner_1798460948395.jpg"
    );
    assert.equal(resolveAssetUrl("https://huggingface.co/Nanthasit", "/Sak-Model"), "https://huggingface.co/Nanthasit");
  });
});
