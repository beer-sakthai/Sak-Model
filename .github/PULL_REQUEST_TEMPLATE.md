## Summary

Describe the changes in this pull request, why they are needed, and link any related issue (e.g., `Closes #123`).

## Type of Change

- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] Feature (non-breaking change adding functionality)
- [ ] Security hardening / CI workflow update
- [ ] Documentation / Mermaid architecture update
- [ ] Refactor / Performance improvement

## Verification Evidence

- `npm run lint`: <!-- pass -->
- `npm test`: <!-- pass (include test count) -->
- `npm run build`: <!-- pass -->
- `npm run audit:security`: <!-- pass / 0 high or critical -->

## High-Security & Project Invariants Checklist

- [ ] Zero external API keys, secrets, tokens, or tracked `.env` files introduced
- [ ] Local inference remains strictly allowlisted to official `Nanthasit/sakthai-*` GGUF weights
- [ ] Any new or modified Express routes enforce strict input validation, prototype-pollution safety, path confinement, and rate limiting
- [ ] Any rendered Markdown/HTML/SVG uses `DOMPurify` sanitization and safe Angular bindings
- [ ] Any GitHub Actions workflow changes use top-level `permissions: {}`, `persist-credentials: false`, `step-security/harden-runner`, and full 40-char commit SHA pinning
- [ ] UI changes strictly preserve the Obsidian, Gold, Copper, and Silver palette
- [ ] I have read and followed [CONTRIBUTING.md](../CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md)
