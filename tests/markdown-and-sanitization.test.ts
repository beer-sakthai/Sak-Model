import "@angular/compiler";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMetallicArchitectureSvg,
  escapeXml,
} from "../server/pipelines/sakthaiTasks.ts";
import {
  renderSanitizedMarkdown,
  stripYamlFrontmatter,
} from "../src/app/utils/markdown.pipe";

describe("Markdown sanitization & SVG XML escaping security", () => {
  it("strips YAML frontmatter cleanly while preserving horizontal rules inside the body", () => {
    const md = [
      "---",
      "language:",
      "  - th",
      "  - en",
      "license: apache-2.0",
      "---",
      "# SakThai Model Card",
      "",
      "Section 1",
      "",
      "---",
      "",
      "Section 2",
    ].join("\n");

    const stripped = stripYamlFrontmatter(md);
    assert.ok(!stripped.includes("license: apache-2.0"));
    assert.ok(stripped.startsWith("# SakThai Model Card"));
    assert.ok(stripped.includes("\n---\n"));
  });

  it("renders GFM markdown and routes HTML through the sanitizer callback to strip XSS vectors", () => {
    assert.equal(renderSanitizedMarkdown(null), "");
    assert.equal(renderSanitizedMarkdown(undefined), "");
    assert.equal(renderSanitizedMarkdown(""), "");

    const dirtyInput = [
      "---",
      "tags: [sakthai]",
      "---",
      "# House of Sak",
      "",
      "| Stage | Agent |",
      "| --- | --- |",
      "| Dream | SakThai |",
      "",
      '<script>alert("xss")</script>',
      '<img src="x" onerror="alert(1)">',
    ].join("\n");

    const receivedRawChunks: string[] = [];
    const strictSanitizer = (html: string) => {
      receivedRawChunks.push(html);
      return html
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/\son\w+="[^"]*"/gi, "");
    };

    const output = renderSanitizedMarkdown(dirtyInput, strictSanitizer);
    assert.equal(receivedRawChunks.length, 1);
    assert.ok(output.includes("<h1>House of Sak</h1>"));
    assert.ok(output.includes("<table>"));
    assert.ok(!output.includes("<script>"));
    assert.ok(!output.includes("onerror="));
  });

  it("escapes all XML special characters in escapeXml and generated architecture SVGs", () => {
    assert.equal(
      escapeXml(`<script>alert("x" & 'y')</script>`),
      "&lt;script&gt;alert(&quot;x&quot; &amp; &apos;y&apos;)&lt;/script&gt;"
    );

    const maliciousTitle = `SakThai <script>alert("xss")</script> & 'Hub'`;
    const svg = buildMetallicArchitectureSvg(maliciousTitle, [
      { label: `Input <img onerror="x">`, subtitle: `Thai & "EN"`, tier: 0 },
      { label: "GGUF Runtime", subtitle: "Zero-key <local>", tier: 1 },
      { label: "Tool JSON", subtitle: "<tool_call> output", tier: 2 },
    ]);

    assert.ok(svg.startsWith("<svg "));
    assert.ok(svg.endsWith("</svg>"));
    assert.ok(!svg.includes("<script>"));
    assert.ok(!svg.includes("<img "));
    assert.ok(svg.includes("&lt;script&gt;"));
    assert.ok(svg.includes("&lt;tool_call&gt;"));
    assert.ok(svg.includes("SakThai"));
  });
});
