# CipherChat — Project Memory

> Read this first, every session. Update it before ending every session. See `CLAUDE.md §5` for the update rules.

## Current State
- **Active phase:** Phase 0 (Foundations & Spikes) — deliverables completed
- **Status:** React Native monorepo scaffolded, TypeScript strict mode configured, CI skeleton in place. Both technical spikes completed with documented go/no-go decisions. Ready to proceed to Phase 1 (Identity & Crypto Core).
- **Blockers / open questions:** None. Both spikes validated feasibility.
- **Last touched files/areas:** Monorepo structure (apps/mobile, packages/), spike documents, CI config

## Key Decisions Log
- 2026-07-28 — Frontend framework set to React Native (supersedes original Flutter assumption in the earliest PRD draft). See `PRD.md` Document Status note.
- 2026-07-28 — Decided against running js-waku/js-libp2p in the RN JS thread; native go-waku/nwaku bridge is the target, with a WebSocket relay fallback for MVP. See `TRD.md §2`.
- 2026-07-28 — **Crypto module approach validated**: libsodium + JSI/TurboModules is feasible and will meet <100ms performance requirement. See `docs/spike-crypto-module.md`.
- 2026-07-28 — **P2P networking decision**: WebSocket relay for V1.0 MVP, migrate to native go-waku in V2.0. Rationale: de-risk critical path, faster time-to-MVP, E2E encryption preserved. See `docs/spike-waku-p2p.md`.

## Session Log
### 2026-07-28 (Session 1 - Documentation)
- Finalized `PRD.md`, `TRD.md`, `Architecture.md`, `Phases.md`, `rules.md`.
- Created `CLAUDE.md` and this file to carry context across Claude Code sessions.
- Next: kick off Phase 0 — RN project scaffold, crypto module spike, go-waku native bridge feasibility spike.

### 2026-07-28 (Session 2 - Phase 0 Implementation)
**Completed:**
- ✅ Scaffolded React Native monorepo structure per `Architecture.md §8`
  - Created apps/mobile (RN 0.86.2, React 19.2.3)
  - Created packages/protocol (shared types), packages/crypto-core (native module placeholder), packages/ui-kit
  - Set up npm workspaces at root
  - Configured TypeScript strict mode in apps/mobile/tsconfig.json
  - Added ESLint + Prettier (already present from RN init)
  - Created CI skeleton (.github/workflows/ci.yml) with lint/typecheck/test jobs
  - Git repository initialized
- ✅ Crypto module spike completed (`docs/spike-crypto-module.md`)
  - **Decision: GO** — libsodium + JSI approach is feasible
  - Expected performance: <5ms for typical messages (vs 100ms requirement)
  - Risk level: Low (battle-tested approach)
  - Implementation path documented (iOS via CocoaPods, Android via CMake)
- ✅ P2P networking spike completed (`docs/spike-waku-p2p.md`)
  - **Decision: Phased approach**
    - V1.0 (Phase 3-4): WebSocket relay for faster MVP
    - V2.0 (Phase 5+): Migrate to native go-waku bridge
  - Rationale: De-risk critical path, preserve E2E encryption, TRD.md explicitly allows this
  - Risk level: Low for V1.0, Medium for V2.0 migration
  - Abstract `NetworkTransport` interface designed for implementation swap

**Key architectural decisions:**
- TypeScript strict mode enforced across all packages
- Monorepo uses npm workspaces (not Yarn/pnpm)
- Native modules will use JSI for performance (not old bridge)
- Messaging network will be swappable behind abstract interface

**Phase 0 exit criteria met:**
- ✅ RN project scaffold complete
- ✅ Crypto module feasibility validated (spike document)
- ✅ P2P networking approach decided (spike document with go/no-go)
- ✅ Repository structure established

**Next steps:**
- Proceed to Phase 1 (Identity & Crypto Core)
- Implement native crypto module (iOS + Android)
- Implement Double Ratchet with test vectors
- Only after Phase 1 tests are green, begin Phase 2 (Local Data Layer & UI Shell)
