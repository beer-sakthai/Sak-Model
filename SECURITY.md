# Security Policy

## Supported Versions

Security fixes and dependency updates are maintained on the default branch (`main`).

| Branch / Version | Supported |
| ---------------- | --------- |
| `main` (latest)  | Yes       |
| Older commits    | No        |

## Reporting a Vulnerability

Please **do not** open public GitHub issues for suspected security vulnerabilities or leaked credentials.

1. Report vulnerabilities privately using GitHub **Private Vulnerability Reporting** ([GitHub Private Vulnerability Reporting Guide](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)) under the repository's **Security -> Advisories** tab, or email the maintainer directly at `Beernanthasit@gmail.com`.
2. Include reproduction steps, affected endpoint or component, and estimated security impact.
3. **Coordinated Vulnerability Disclosure Timeline**:
   - Initial acknowledgement within **72 hours**.
   - Triage and remediation plan within **7 days**.
   - Coordinated public disclosure within **90 days** after a fix is released (or earlier by mutual agreement).

## Security Engineering Standards

- **Zero API Keys / Local SakThai Runtime**: This application runs exclusively with verified `Nanthasit/sakthai-*` local GGUF models via `node-llama-cpp` and requires zero external AI API keys.
- **No Tracked Secrets**: Never commit `.env` files, API keys, or tokens into git history.
- **Input Validation, Rate Limiting & Path Confinement**: All Express API and static routes enforce `express-rate-limit`, strict input validation, path confinement checks, and DOMPurify HTML/SVG sanitization.
- **Supply-Chain Hardening**: All GitHub Actions workflows enforce least-privilege `permissions`, immutable full-length commit SHA pinning, lockfile-pinned `npm ci`, automated SAST (CodeQL), property-based fuzz testing (`fast-check`), dependency review, and secret scanning.
