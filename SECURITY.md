# Security Policy

## Supported Versions

Security fixes, dependency updates, and runtime hardening are actively maintained on the default branch (`main`).

| Branch / Version | Supported |
| ---------------- | --------- |
| `main` (latest)  | Yes       |
| Older commits    | No        |

## Reporting a Vulnerability

Please **do not** open public GitHub issues, pull requests, or discussions for suspected security vulnerabilities or leaked credentials.

1. Report vulnerabilities privately using GitHub **Private Vulnerability Reporting** ([GitHub Private Vulnerability Reporting Guide](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)) under the repository's **Security -> Advisories** tab, or email the maintainer directly at `Beernanthasit@gmail.com`.
2. Include clear reproduction steps, the affected route or component, proof-of-concept payload (if applicable), and estimated impact.
3. **Coordinated Vulnerability Disclosure Timeline**:
   - Initial acknowledgement within **72 hours**.
   - Triage, severity assessment, and remediation plan within **7 days**.
   - Coordinated public disclosure within **90 days** after a fix is released (or earlier by mutual agreement).

## Security Architecture & Hardening Controls

### 1. Zero-API-Key Local Runtime
- **Official Weights Allowlist**: Local inference and downloads are strictly allowlisted to verified `Nanthasit/sakthai-*` `.gguf` checkpoints via `node-llama-cpp`. Arbitrary Hugging Face repositories and path traversal payloads are rejected server-side with HTTP `400`.
- **No Cloud Keys**: Zero external AI API keys, zero `VITE_*` secrets, and zero tracked `.env` files are permitted in code or build artifacts.

### 2. Express Runtime & HTTP Hardening
- **Security Headers**: Disables `X-Powered-By`, and sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy: same-origin` (on API routes), `X-DNS-Prefetch-Control: off`, `X-Permitted-Cross-Domain-Policies: none`, `Strict-Transport-Security` (in production/HTTPS), and strict `Content-Security-Policy` + `Cache-Control: no-store` on JSON API responses.
- **Rate Limiting**: Tiered `express-rate-limit` protections across general API traffic, heavy local inference/download endpoints, and static frontend delivery.
- **Input Validation & Prototype Pollution Defense**: Recursive stripping of `__proto__`, `constructor`, and `prototype` keys on incoming JSON request payloads, strict regex validation for Hugging Face handles/repo IDs, bounded payload sizes, and safe error redaction (`formatApiError`).
- **XSS Prevention**: Client-side Markdown and SVG rendering passes through `DOMPurify` sanitization; Angular template bindings escape untrusted text by default.

### 3. CI/CD Supply-Chain & Automated Auditing
- **Least-Privilege Workflows**: Every GitHub Actions workflow declares top-level `permissions: {}`, job-scoped read-only defaults, `persist-credentials: false`, concurrency cancellation, and `step-security/harden-runner`.
- **Immutable Action Pinning**: All third-party GitHub Actions are pinned to full 40-character commit SHAs.
- **Continuous Scanning**: Automated CodeQL SAST (`security-extended`, `security-and-quality`), Trivy vulnerability/secret/misconfiguration scans, TruffleHog verified secret scans, GitHub Dependency Review, OpenSSF Scorecard, CycloneDX SBOM generation, and automated CI policy verification tests.
