# Contributing to SakThai · Nanthasit Hub Studio

Thank you for contributing to **SakThai · Nanthasit Hub Studio** — the 100% local, zero-API-key AI workbench powered exclusively by official `Nanthasit/sakthai-*` GGUF weights via `node-llama-cpp`.

All contributors are expected to uphold our [Code of Conduct](./CODE_OF_CONDUCT.md) and our [Security Policy](./SECURITY.md).

---

## Core Architectural Invariants

Before opening a pull request, please make sure your changes preserve these non-negotiable project standards:

1. **Zero External API Keys & Official SakThai Weights Only**
   - Never add external AI API keys, `.env` secrets, or third-party cloud LLM SDKs.
   - Local inference must remain restricted to verified `Nanthasit/sakthai-*` `.gguf` checkpoints via `node-llama-cpp`.
2. **Unified Metallic Visual System**
   - All UI components strictly use the studio's four-material palette: **Gold**, **Copper**, **Silver**, and **Obsidian Dark Black**.
   - Avoid off-palette accents, static pill badges, or decorative pulsing indicators (live indicators animate only while an SSE stream is actively running).
3. **Security-by-Default Engineering**
   - Validate all API inputs and query parameters on the server.
   - Confine all local filesystem operations using `path.resolve` + base-directory prefix verification.
   - Sanitize any rendered Markdown/HTML/SVG with `DOMPurify`.
   - Apply Express rate limiters (`apiRateLimiter` / `heavyOperationRateLimiter`) to every new route.

---

## Local Development Setup

### Prerequisites
- **Node.js 22+** and **npm 10+**
- Optional: 4 GB+ available RAM to download and run `Nanthasit/sakthai-context-0.5b-merged-v9-GGUF` locally

### Getting Started

```bash
# 1. Fork and clone the repository
git clone https://github.com/Nanthasit/sakthai-hub-studio.git
cd sakthai-hub-studio

# 2. Install locked dependencies
npm ci

# 3. Copy environment template (optional — zero keys required!)
cp .env.example .env

# 4. Start the Express + Vite Angular 22 dev server on http://localhost:3000
npm run dev
```

---

## Verification & Quality Gates

Every pull request must pass the full local verification suite before review:

```bash
# TypeScript strict typecheck & lint
npm run lint

# Automated unit, API security & property-based fuzz tests (fast-check)
npm test

# Production Vite + Angular build
npm run build

# Run all three checks in sequence
npm run check

# High-severity production dependency audit
npm run audit:security
```

---

## Workflow & Pull Request Guidelines

1. **Open or reference an issue first** using one of our structured [Issue Templates](./.github/ISSUE_TEMPLATE) so maintainers can align on design and scope.
2. **Create a focused feature branch** from `main`:
   - `feat/<short-topic>` for new capabilities
   - `fix/<short-topic>` for bug fixes
   - `sec/<short-topic>` for security hardening
   - `docs/<short-topic>` for documentation or Mermaid diagrams
3. **Use Conventional Commits** for clear changelogs:
   - `feat(arena): add KV cache breakdown bar`
   - `fix(terminal): preserve scroll position in regression diff`
   - `sec(server): add prototype pollution guard on JSON payloads`
   - `ci(workflows): pin actions to full commit SHAs`
4. **Keep PRs small and testable**:
   - Add or update unit/security tests in `tests/` for any new backend endpoint, parser, or benchmark logic.
   - Complete every checkbox in the [Pull Request Template](./.github/PULL_REQUEST_TEMPLATE.md).
5. **Automated GitHub Actions Checks**:
   - `CI Quality & High-Security Pipeline` (typecheck, tests, build, bundle secret check, Express smoke test, dependency review, TruffleHog, Trivy)
   - `CodeQL SAST Analysis` (`security-extended` + `security-and-quality`)
   - `OpenSSF Scorecard Supply-Chain Security`
   - `High-Security SBOM & Workflow Policy Gate`

---

## Reporting Security Issues

**Do not** report security vulnerabilities through public issues or pull requests. Please follow the private disclosure instructions in [SECURITY.md](./SECURITY.md).
