# Security Policy

## Supported Versions

Security fixes and dependency updates are maintained on the default branch (`main`).

| Branch / Version | Supported |
| ---------------- | --------- |
| `main` (latest)  | Yes       |
| Older commits    | No        |

## Reporting a Vulnerability

Please **do not** open public GitHub issues for suspected security vulnerabilities or leaked credentials.

1. Use GitHub **Private Vulnerability Reporting** under the repository's **Security -> Advisories** tab, or contact the maintainer directly.
2. Include reproduction steps, affected endpoint or component, and estimated impact.
3. Initial acknowledgement is targeted within 72 hours.

## Security Engineering Standards

- Never commit `.env` files, API keys, or tokens into git history.
- Keep all external AI/service credentials strictly server-side via runtime environment secrets.
- All GitHub Actions workflows enforce least-privilege `permissions`, immutable full-length commit SHA pinning, automated SAST (CodeQL), dependency scanning, and secret detection.
