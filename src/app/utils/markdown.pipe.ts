import { Pipe, type PipeTransform, inject } from "@angular/core";
import { DomSanitizer, type SafeHtml } from "@angular/platform-browser";
import DOMPurify from "dompurify";
import { marked } from "marked";

marked.setOptions({
  gfm: true,
  breaks: true,
});

@Pipe({
  name: "markdown",
  standalone: true,
})
export class MarkdownPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string | null | undefined): SafeHtml {
    if (!value) return "";
    const stripped = value.replace(/^---[\s\S]*?---\n/, "");
    const rawHtml = marked.parse(stripped, { async: false });
    const cleanHtml = DOMPurify.sanitize(typeof rawHtml === "string" ? rawHtml : "");
    return this.sanitizer.bypassSecurityTrustHtml(cleanHtml);
  }
}
