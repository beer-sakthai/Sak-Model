<div align="center">

<img src="src/assets/images/sakthai_hero_banner_1798460948395.jpg" alt="SakThai · House of Sak 6-Stage Orbital Rings in Gold, Silver, and Copper" width="100%" />

# ✨ SakThai · Nanthasit Hub Studio

### 🏛️ Local Zero-Key AI Workbench & House of Sak 6-Agent Benchmark Suite

*Powered exclusively by official `Nanthasit/sakthai-*` GGUF models on local `node-llama-cpp` — **Zero API Keys Required***

<p align="center">
  <img src="https://img.shields.io/badge/Runtime-SakThai%20GGUF%20Only-D4AF37?style=for-the-badge&labelColor=0B0B0D" alt="SakThai Only" />
  <img src="https://img.shields.io/badge/API%20Keys-Zero%20Required-C0C2C9?style=for-the-badge&labelColor=0B0B0D" alt="Zero API Keys" />
  <img src="https://img.shields.io/badge/Frontend-Angular%2022%20%2B%20Tailwind%20v4-CE824B?style=for-the-badge&labelColor=0B0B0D" alt="Angular 22" />
  <img src="https://img.shields.io/badge/Backend-Express%20%2B%20node--llama--cpp-D4AF37?style=for-the-badge&labelColor=0B0B0D" alt="Express and node-llama-cpp" />
  <img src="https://img.shields.io/badge/Tests-25%20Passing%20%2B%20Fuzzing-C0C2C9?style=for-the-badge&labelColor=0B0B0D" alt="25 Tests Passing" />
  <img src="https://img.shields.io/badge/License-MIT-CE824B?style=for-the-badge&labelColor=0B0B0D" alt="MIT License" />
</p>

</div>

---

## 📊 Repository Status Bar

| Module | Status | Progress | Details |
| :--- | :---: | :--- | :--- |
| 🧠 **SakThai Local GGUF Engine** | 🟢 Live | `██████████ 100%` | Official `Nanthasit/sakthai-*` downloader, loader & streaming CPU inference |
| 🌀 **House of Sak 6-Stage Cycle** | 🟢 Live | `██████████ 100%` | Dream · Hope · Care · Joy · Trust · Growth personas & interactive flow |
| 🖥️ **Live SSE Terminal Debugger** | 🟢 Live | `██████████ 100%` | Real-time agent execution stream, filters, payload inspector & `.log` export |
| 📈 **Latency Sparklines & Frontier** | 🟢 Live | `██████████ 100%` | Run-over-run P50/P95 SVG sparklines & Accuracy-vs-Latency scatter plot |
| 🌐 **Hugging Face Hub Explorer** | 🟢 Live | `██████████ 100%` | Live repo sync, model cards, bilingual semantic search & cohort comparison |
| 🛡️ **Security, Rate Limit & Fuzzing** | 🟢 Verified | `██████████ 100%` | `express-rate-limit`, `fast-check` fuzzing, SHA-pinned CI, CodeQL & Scorecard |

---

## 🌀 The Sak Cycle · House of Sak Architecture

Every interaction, agent benchmark, and workflow in this studio is guided by the **6-Stage Sak Cycle** — balancing human vision, resilience, care, gratitude, clear boundaries, and measurable craft:

| Stage | Emoji | Agent Lane | Thai | Core Focus | Expected Tool Call |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **01** | 🌙 | **Dream** | ความฝัน | Vision clarity & multi-year milestones | `create_vision_milestone` |
| **02** | 🌅 | **Hope** | ความหวัง | Calm reframing after eval regressions & setbacks | `log_resilience_reflection` |
| **03** | 🤍 | **Care** | การดูแล | Burnout recovery, decompression & gentle check-ins | `schedule_checkin` |
| **04** | ✨ | **Joy** | ความสุข | Gratitude capture & celebrating shipped progress | `record_gratitude_moment` |
| **05** | 🤝 | **Trust** | ความเชื่อใจ | Respectful scope boundaries & transparent decisions | `draft_boundary_agreement` |
| **06** | 🌱 | **Growth** | การเติบโต | Focused QLoRA/GGUF study sprints & skill habits | `create_study_sprint` |

```text
  🌙 Dream  ──▶  🌅 Hope  ──▶  🤍 Care  ──▶  ✨ Joy  ──▶  🤝 Trust  ──▶  🌱 Growth
     ▲                                                                        │
     └────────────────────────── Continuous Sak Cycle ────────────────────────┘
```

---

## 🏗️ System Architecture

<div align="center">
  <img src="src/assets/images/sakthai_architecture_visual_1798460946397.jpg" alt="SakThai Local Full-Stack Architecture with Gold, Silver, and Copper Nodes" width="100%" />
</div>

### Full-Stack Design

- **Frontend (`src/`)**: Standalone **Angular 22** SPA with Signals, **Tailwind CSS v4**, custom obsidian metallic palette switcher (**Burnished Gold**, **Sterling Silver**, **Copper**), interactive SVG latency sparklines, live SSE execution terminal viewer, and DOMPurify-sanitized Markdown & layered SVG studio.
- **Backend (`server.ts` & `server/pipelines/`)**: **Express** API server with Vite middleware in development and rate-limited static SPA serving in production. Runs local GGUF inference serially through a queued **`node-llama-cpp`** engine (`gpu: false, build: "never"`) so it operates reliably on standard CPU environments with **zero cloud API keys**.
- **Public Visitor Ready**: Visitors can immediately explore live Hugging Face repositories, run the 6-stage Sak Cycle Agent Benchmark with real-time SSE terminal logging, switch metallic palettes, copy a direct share link, or download official SakThai GGUF weights locally.

---

## 📦 Verified Local SakThai GGUF Catalog

Only verified models published under [`huggingface.co/Nanthasit`](https://huggingface.co/Nanthasit) are allowed to download or execute:

| Model ID | Name | Quant | Size | Min RAM | Specialty |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `sakthai-0.5b-v9-q4` ⭐ | **SakThai Context 0.5B v9** | `Q4_K_M` | ~379 MB | 0.9 GB | Fastest edge Thai/EN chat & `<tool_call>` JSON |
| `sakthai-0.5b-v9-q8` | SakThai Context 0.5B v9 | `Q8_0` | ~506 MB | 1.1 GB | High-precision 0.5B with low quantization loss |
| `sakthai-1.5b-q4` | SakThai Context 1.5B | `Q4_K_M` | ~940 MB | 1.8 GB | Balanced reasoning & multi-argument tool calls |
| `sakthai-coder-1.5b-q4` | SakThai Coder 1.5B | `Q4_K_M` | ~1.07 GB | 1.9 GB | Structured code generation & technical debugging |
| `sakthai-3b-v8.1-q4` | SakThai Context 3B v8.1 | `Q4_K_M` | ~1.84 GB | 2.8 GB | Flagship 3B House of Sak orchestrator |
| `sakthai-3b-v6-q4` | SakThai Context 3B v6 | `Q4_K_M` | ~1.84 GB | 2.8 GB | 3B comparative regression reference |

---

## 🔌 Backend API Endpoints (`v2`)

| Method | Endpoint | Purpose | Protection |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/v2/health` | Service health & active SakThai model status | `apiRateLimiter` |
| `GET` | `/api/v2/sakthai/status` | Local runtime status, host resources & GGUF catalog | `apiRateLimiter` |
| `POST` | `/api/v2/sakthai/download` | Stream-download official SakThai GGUF (atomic `.part` -> `.gguf`) | `heavyOperationRateLimiter` + 1-at-a-time lock |
| `POST` | `/api/v2/sakthai/load` / `unload` | Load or unload verified local GGUF into RAM | `heavyOperationRateLimiter` + path confinement |
| `POST` | `/api/v2/sakthai/chat/stream` | Real-time SSE token streaming with Sak Cycle personas | `heavyOperationRateLimiter` |
| `POST` | `/api/v2/benchmarks/house-of-sak/stream` | **Real-time SSE benchmark log stream** + final metrics | `heavyOperationRateLimiter` |
| `GET` | `/api/v2/hub/profile` & `/readme` | Live cached Hugging Face profile & model card fetcher | `apiRateLimiter` + strict regex validation |
| `POST` | `/api/v2/studio/*` | Local SakThai Doc Analyzer, Rubric Judge, Deep Reasoner & SVG Studio | `apiRateLimiter` |

---

## 🚀 Quick Start (Zero API Keys)

### Prerequisites
- **Node.js 22+** and **npm**
- **No external API keys** or cloud credentials needed

### Install & Run Locally

```bash
# 1. Install pinned dependencies from lockfile
npm ci

# 2. Start the full-stack Express + Angular dev server on port 3000
npm run dev
```

Open **`http://localhost:3000`**:
1. Click **Open Agent Bench & Terminal** to run the 6-stage Sak Cycle benchmark and watch real-time SSE logs immediately (no model download required).
2. Click **Download SakThai 0.5B v9 (379 MB)** in **Model Engine** or **SakThai Chat** to pull verified weights from Hugging Face and unlock offline streaming chat + local GGUF studio tools.

### Quality, Security & Fuzz Verification

```bash
# TypeScript typecheck
npm run lint

# Run unit, API security, rate-limit, SSE stream & fast-check fuzz tests
npm test

# Production Vite build
npm run build

# Production dependency audit (zero high/critical vulnerabilities)
npm run audit:security
```

---

## 🛡️ Security & Supply-Chain Hardening

- **Zero Secrets / Zero Cloud Keys**: Enforced by automated repository tests scanning `src/`, `server/`, `server.ts`, and `package.json`.
- **Layered Express Rate Limiting**: `express-rate-limit` protects API endpoints, heavy download/inference streams, and production `sendFile` routes with `trust proxy` enabled.
- **Strict Path Confinement & Allowlist**: GGUF paths enforce trailing `path.sep` boundary verification and only accept models in the official `Nanthasit/sakthai-*` catalog.
- **Automated Fuzzing & CI**:
  - `tests/fuzz-security.test.ts` runs `fast-check` property-based fuzzing across allowlist guards, error redaction, bilingual search, and malformed `<tool_call>` payloads.
  - `.github/workflows/ci-quality-security.yml`, `codeql.yml`, and `scorecard.yml` enforce full commit-SHA pinning, `permissions: {}`, `harden-runner`, `npm ci`, TruffleHog, Trivy SARIF, CodeQL SAST, and OpenSSF Scorecard.
- See [`SECURITY.md`](./SECURITY.md) for responsible disclosure contact and timelines.

---

## 📁 Repository Structure

```text
├── .github/
│   ├── CODEOWNERS
│   ├── PULL_REQUEST_TEMPLATE.md
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci-quality-security.yml   # Pinned npm ci, lint, test, fuzz, build, TruffleHog, Trivy
│       ├── codeql.yml                # CodeQL JS/TS SAST (security-extended)
│       └── scorecard.yml             # OpenSSF Scorecard supply-chain analysis
├── server/
│   └── pipelines/
│       ├── hubSource.ts              # Cached Hugging Face Hub v2 client & normalizer
│       ├── sakthaiCatalog.ts         # Verified Nanthasit/sakthai-* GGUF allowlist
│       ├── sakthaiRuntime.ts         # node-llama-cpp engine, atomic downloader & queue
│       └── sakthaiTasks.ts           # Local SakThai inference, SSE logger & evaluators
├── src/
│   ├── assets/images/                # Generated obsidian metallic studio visuals
│   ├── services/studioApi.ts         # Typed v2 REST + SSE streaming API client
│   ├── types/studio.ts               # Shared TypeScript interfaces
│   └── app/
│       ├── app.component.ts          # 3-zone header, Gold/Silver/Copper switcher & share link
│       └── components/
│           ├── sakthai-chat.component.ts           # Living 6-stage Sak Cycle & streaming chat
│           ├── sakthai-engine.component.ts         # Local GGUF download & RAM manager
│           ├── house-of-sak-workbench.component.ts # 6-agent benchmark, Sak Cycle strip & frontier
│           ├── benchmark-terminal.component.ts     # Real-time SSE execution log viewer
│           ├── latency-sparkline.component.ts      # Interactive historical SVG sparklines
│           ├── repositories.component.ts           # Live Hugging Face Hub catalog & search
│           ├── model-benchmark.component.ts        # Model cohort & head-to-head specs
│           ├── doc-analyzer.component.ts           # Local SakThai document extractor
│           ├── rubric-judge.component.ts           # Local SakThai calibrated rubric judge
│           ├── deep-reasoner.component.ts          # Local SakThai Qwen2.5/LoRA reasoner
│           └── layer-studio.component.ts           # Local SakThai editable layered SVG studio
├── tests/
│   ├── formatters.test.ts            # Unit tests for UI/telemetry formatters
│   ├── fuzz-security.test.ts         # fast-check property-based security fuzz suite
│   └── server-security.test.ts       # API security, rate-limit, SSE & zero-key hygiene tests
├── server.ts                         # Express full-stack server with layered rate limiting
├── LICENSE                           # MIT License
└── SECURITY.md                       # Coordinated vulnerability disclosure policy
```

---

## 📄 License

Distributed under the **MIT License** — see [`LICENSE`](./LICENSE) for details.
Built with 🌙 Dream, 🌅 Hope, 🤍 Care, ✨ Joy, 🤝 Trust, and 🌱 Growth by **Nanthasit Burankum**.
