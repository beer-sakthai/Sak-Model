# Support & Community Resources

Need help running **SakThai · Nanthasit Hub Studio** locally, pulling `Nanthasit/sakthai-*` GGUF weights, or interpreting House of Sak Agent Bench runs? Here is where to get fast, helpful answers.

## Before Asking

1. Check the [README.md](./README.md) for architecture diagrams, runtime requirements, and local GGUF quickstart commands.
2. Verify your runtime environment:
   - **Node.js 22+** (`node -v`)
   - **Clean lockfile install**: `npm ci`
   - **Health check**: Start the server with `npm run dev` and visit `http://localhost:3000/api/v2/health`.
3. Confirm available RAM in **Model Engine -> Host RAM Fit & Token Speed Advisor** before loading 3B or 7B checkpoints (0.5B `Q4_K_M` requires ~0.9 GB total RAM).

## Where to Get Help

| Topic | Channel |
| --- | --- |
| Bug reports & regressions | [Open a Bug Report](./.github/ISSUE_TEMPLATE/bug_report.yml) |
| Feature ideas & UX proposals | [Open a Feature Request](./.github/ISSUE_TEMPLATE/feature_request.yml) |
| GGUF speed / accuracy benchmarks | [Submit a Model Benchmark Report](./.github/ISSUE_TEMPLATE/model_benchmark_report.yml) |
| Official `Nanthasit/sakthai-*` model weights | [huggingface.co/Nanthasit](https://huggingface.co/Nanthasit) |
| Security vulnerabilities (Private) | Follow [SECURITY.md](./SECURITY.md) — **never open a public issue** |

## Maintainer Contact

For private security reports or Code of Conduct inquiries, email `Beernanthasit@gmail.com`.
