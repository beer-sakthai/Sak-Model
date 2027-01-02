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
        .split('<script>alert("xss")</script>')
        .join("")
        .split(' onerror="alert(1)"')
        .join("");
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

  it("executes MarkdownPipe.transform() via Angular DI and handles empty inputs cleanly", async () => {
    const { Injector, runInInjectionContext } = await import("@angular/core");
    const { DomSanitizer } = await import("@angular/platform-browser");
    const { default: DOMPurify } = await import("dompurify");
    const { MarkdownPipe } = await import("../src/app/utils/markdown.pipe");

    const purifyAny = DOMPurify as unknown as { sanitize?: (html: string) => string };
    const prevSanitize = purifyAny.sanitize;
    purifyAny.sanitize = (html: string) =>
      html.split("<script>alert(1)</script>").join("");

    try {
      const bypassed: string[] = [];
      const injector = Injector.create({
        providers: [
          {
            provide: DomSanitizer,
            useValue: {
              bypassSecurityTrustHtml: (html: string) => {
                bypassed.push(html);
                return `SAFE:${html}`;
              },
            },
          },
        ],
      });

      const pipe = runInInjectionContext(injector, () => new MarkdownPipe());
      assert.equal(pipe.transform(null), "");
      assert.equal(pipe.transform(""), "");

      const result = pipe.transform("**SakThai**<script>alert(1)</script>");
      assert.equal(typeof result, "string");
      assert.equal(bypassed.length, 1);
      assert.match(bypassed[0], /<strong>SakThai<\/strong>/);
      assert.ok(!bypassed[0].includes("<script>"));
    } finally {
      purifyAny.sanitize = prevSanitize;
    }
  });
});

