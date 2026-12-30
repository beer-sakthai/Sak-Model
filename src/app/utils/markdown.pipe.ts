import { Pipe, type PipeTransform, inject } from "@angular/core";
import { DomSanitizer, type SafeHtml } from "@angular/platform-browser";
import DOMPurify from "dompurify";
import { marked } from "marked";

marked.setOptions({
  gfm: true,
  breaks: true,
});

export function stripYamlFrontmatter(value: string): string {
  return value.replace(/^---[\s\S]*?---\r?\n/, "");
}

export function renderSanitizedMarkdown(
  value: string | null | undefined,
  sanitizeFn: (dirtyHtml: string) => string = (html) => DOMPurify.sanitize(html)
): string {
  if (!value) return "";
  const stripped = stripYamlFrontmatter(value);
  const rawHtml = marked.parse(stripped, { async: false });
  return sanitizeFn(typeof rawHtml === "string" ? rawHtml : "");
}

@Pipe({
  name: "markdown",
  standalone: true,
})
export class MarkdownPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string | null | undefined): SafeHtml {
    if (!value) return "";
    const cleanHtml = renderSanitizedMarkdown(value);
    return this.sanitizer.bypassSecurityTrustHtml(cleanHtml);
  }
}
