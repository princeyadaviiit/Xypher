# Engineering Rules & Conventions

## Project
CipherChat — Decentralized E2E Messaging Platform (React Native)

Companion docs: `PRD.md` · `TRD.md` · `Architecture.md` · `Phases.md`

These rules apply to every contributor — human or AI-assisted — working in this repository. Where a rule conflicts with speed of delivery, the rule wins. This is a security- and privacy-critical product; shortcuts here are not neutral, they are user-facing risk.

---

## 1. General Principles

- **Security-first, privacy-first.** If a feature request and a security/privacy requirement conflict, escalate and resolve explicitly — never quietly favor the feature.
- **No plaintext, ever, at rest or in logs.** This applies to messages, keys, and any derived secret.
- **Minimal trust in infrastructure.** Assume every relay node, RPC endpoint, and push notification service is hostile or compromised, and design so that assumption doesn't matter.
- **Boring cryptography.** Novelty in this codebase should live in the product/UX, never in home-grown cryptographic primitives.

---

## 2. Code Style

- TypeScript in strict mode across the RN app and shared packages.
- ESLint + Prettier enforced via CI; no merging with lint errors.
- Naming: `camelCase` for variables/functions, `PascalCase` for components/types, `SCREAMING_SNAKE_CASE` for protocol-level constants (e.g. Messaging ID prefix).
- No `any` in TypeScript without an inline comment justifying it — prefer `unknown` + narrowing.
- Native module code (Swift/Kotlin) follows the idiomatic style guide for its language/platform; document the JS-facing contract in `packages/crypto-core` and `packages/protocol`.

---

## 3. Project Structure Rules

- Follow the structure in `Architecture.md §8`. New top-level directories require a short written rationale in a PR description.
- Business logic does not live in screen components — it lives in the state layer (`apps/mobile/src/state`) or in `packages/*`.
- Anything touching keys, ratchet state, or raw ciphertext lives behind the native crypto module's narrow API — no other layer imports libsodium or handles key bytes directly.

---

## 4. Cryptography Rules (non-negotiable)

- **Never write custom cryptographic primitives.** Use libsodium (or another audited library) for all primitives; only the composition (Double Ratchet, session management, envelope format) is custom, and that composition must be validated against known test vectors.
- **Never log key material or plaintext message content**, including in debug builds, crash reporters, or analytics — add lint rules / code review checklist items to catch this.
- Any change to `packages/crypto-core` or `packages/protocol` requires **two reviewer approvals**, at least one from someone with security/crypto familiarity, before merge.
- No test fixtures containing real private keys or real user data — synthetic fixtures only, clearly marked as such.
- New cryptographic dependencies require a written note on: audit history, maintenance activity, and license, before being added to `package.json` or native dependency manifests.

---

## 5. Dependency Management Rules

- Lockfiles (`package-lock.json`/`yarn.lock`, and native equivalents like `Podfile.lock`/Gradle lockfiles) are committed and CI-verified.
- Any new dependency touching crypto, networking, or key storage is flagged in the PR description and requires review per §4.
- Avoid dependencies with no meaningful maintenance activity in the last 12 months for anything security-relevant; prefer directly maintaining a small native module over depending on an abandoned wrapper.
- Run dependency audits (e.g. `npm audit` / equivalent) as part of CI; do not merge with unresolved high/critical advisories in security-relevant packages without an explicit, documented exception.

---

## 6. Git Workflow

- Branch naming: `feat/<short-desc>`, `fix/<short-desc>`, `security/<short-desc>`, `chore/<short-desc>`.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `security:`, `docs:`, `test:`, `refactor:`).
- All work lands via PR, no direct pushes to `main`.
- PRs touching `packages/crypto-core`, `packages/protocol`, native crypto/networking modules, or wallet/transaction-signing code require the two-reviewer rule from §4, regardless of PR size.
- CI must pass (lint, typecheck, unit tests, crypto test-vector suite) before merge.

---

## 7. Testing Rules

- Crypto module: unit tests against known test vectors are mandatory; target as close to full coverage as practical for this module specifically (higher bar than the rest of the codebase).
- Protocol/session logic: property-based tests (e.g., round-trip encrypt/decrypt across randomized inputs, out-of-order delivery scenarios) required before merge.
- Integration tests: at least one automated test simulating two clients exchanging a full conversation over the real (or test) networking layer, per `Phases.md` Phase 3 exit criteria.
- Do not skip or comment-out failing tests to unblock a merge — fix the code or fix the test, and say which in the PR.

---

## 8. Documentation Rules

- Any change to the message envelope format, ratchet design, or identity/Messaging ID derivation must be reflected in `TRD.md` and `packages/protocol` docs in the same PR — protocol drift between docs and code is treated as a bug.
- Significant architectural decisions (e.g., Sender Keys vs. per-pair fan-out for groups, native P2P vs. interim relay) are recorded as short ADRs (Architecture Decision Records) in `docs/adr/`, referenced from `Architecture.md`.

---

## 9. AI-Assisted Development Rules

Given the likely use of AI coding tools (Claude Code or similar) on this project:

- AI tools may scaffold UI, state-management boilerplate, tests, and documentation freely.
- AI-generated code touching cryptography, key handling, or the networking/protocol layer must be treated as a first draft only — it requires the same human review and test-vector validation as any other contributor's crypto code (§4), with no exception for "the AI wrote it."
- Do not accept an AI-generated cryptographic primitive or "optimization" of an existing primitive without it being backed by, or verified against, an established audited library — an AI producing plausible-looking crypto code is not the same as that code being correct or safe.
- AI tools/agents should not be given access to real private keys, `.env` secrets, or production credentials in the course of development; use synthetic/test credentials in any sandbox they operate in.
- When an AI tool proposes a new third-party dependency, it still goes through the §5 review process before being added.

---

## 10. Release Rules

- No release build may have verbose/plaintext logging enabled for message content or key material — verify build configuration, don't just trust a flag default.
- A release that introduces or changes wallet transaction-signing logic requires the relevant portion of the `Phases.md` security-audit gate to have been addressed, not deferred.
- Semantic versioning for the app and for `packages/protocol` specifically (protocol version bumps must be backward-compatible or explicitly gated with a client-version check, since this is a federated/open protocol with potential third-party clients per the SDK goal).

---

## 11. Privacy Rules

- No analytics SDKs collecting message content, contact graphs, or identifiers by default; anything beyond crash/perf telemetry is opt-in, clearly disclosed, and reviewed for what it actually transmits (not just what its settings page claims).
- No third-party trackers or ad SDKs, per the PRD's privacy goals — this is a product requirement, not just a legal one.
- Push notification payloads are audited whenever the notification feature changes, to confirm no content/metadata leakage has crept in (§ TRD.md §8).
