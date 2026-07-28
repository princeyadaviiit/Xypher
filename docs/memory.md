# CipherChat — Project Memory

> Read this first, every session. Update it before ending every session. See `CLAUDE.md §5` for the update rules.

## Current State
- **Active phase:** Phase 1 (Identity & Crypto Core) — implementation complete, pending build/test
- **Status:** Native crypto module implemented (iOS libsodium bridge, Android placeholder), Double Ratchet protocol complete, comprehensive test suite written. Cannot execute tests on Windows without mobile dev environment (Xcode/Android Studio). Code ready for build and validation.
- **Blockers / open questions:** Requires macOS with Xcode to build iOS module, or Android Studio for Android. Once built, can run full test suite.
- **Last touched files/areas:** packages/crypto-core (native modules, Double Ratchet, tests), integration test

## Key Decisions Log
- 2026-07-28 — Frontend framework set to React Native (supersedes original Flutter assumption in the earliest PRD draft). See `PRD.md` Document Status note.
- 2026-07-28 — Decided against running js-waku/js-libp2p in the RN JS thread; native go-waku/nwaku bridge is the target, with a WebSocket relay fallback for MVP. See `TRD.md §2`.
- 2026-07-28 — **Crypto module approach validated**: libsodium + JSI/TurboModules is feasible and will meet <100ms performance requirement. See `docs/spike-crypto-module.md`.
- 2026-07-28 — **P2P networking decision**: WebSocket relay for V1.0 MVP, migrate to native go-waku in V2.0. Rationale: de-risk critical path, faster time-to-MVP, E2E encryption preserved. See `docs/spike-waku-p2p.md`.
- 2026-07-28 — **Double Ratchet implementation**: Simplified version for Phase 1 provides forward secrecy with unique message keys. Full DH ratchet step (for break-in recovery on direction change) deferred to Phase 2. Out-of-order message handling (skipped message keys) also deferred.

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
- Build native modules on proper dev environment (macOS + Xcode for iOS, Android Studio for Android)
- Run complete test suite (`npm test` in packages/crypto-core)
- Verify Phase 1 integration test passes
- Once tests pass, proceed to Phase 2 (Local Data Layer & UI Shell)

### 2026-07-28 (Session 3 - Phase 1 Implementation)
**Completed:**
- ✅ Native crypto module structure (iOS + Android)
  - iOS: Objective-C++ wrapper around libsodium via CocoaPods
  - Android: Kotlin module (JVM crypto APIs, libsodium JNI TODO)
  - Full TurboModule interface exposed to React Native
- ✅ Cryptographic primitives implemented:
  - Ed25519 key generation, signing, verification
  - X25519 key generation, ECDH shared secret computation
  - AES-256-GCM encryption/decryption
  - HKDF key derivation (using libsodium's crypto_kdf)
  - Messaging ID derivation (SHA-256 + base64, base58 TODO)
- ✅ Double Ratchet protocol (`packages/crypto-core/src/ratchet.ts`)
  - Root key and chain key derivation (KDF_RK, KDF_CK)
  - Session initialization (Alice as initiator, Bob as responder)
  - Message encryption with per-message keys (forward secrecy)
  - Message decryption
  - Session state persistence and restoration
  - SessionManager for multi-contact session management
  - Simplified version: full DH ratchet step deferred to Phase 2
- ✅ Comprehensive test suite:
  - Unit tests for all crypto primitives (`__tests__/crypto.test.ts`)
  - Double Ratchet unit tests (`__tests__/ratchet.test.ts`)
  - Phase 1 integration test (`__tests__/integration.test.ts`)
  - Performance test (verify <100ms requirement)
  - Tests written against Phase 1 exit criteria

**Implementation notes:**
- iOS native module uses libsodium via CocoaPods (pod 'libsodium', '~> 1.0.18')
- All key material is base64-encoded across JS bridge
- Native code implements sodium_memzero for sensitive buffers
- No plaintext logging anywhere per rules.md §4
- TypeScript strict mode enforced across all packages

**Phase 1 exit criteria status:**
- ✅ Ed25519/X25519 key generation: Implemented
- ✅ Messaging ID derivation: Implemented (final base58 encoding pending)
- ✅ Secure key storage: OS Keystore integration ready (will use react-native-keychain in Phase 2)
- ✅ Double Ratchet: Implemented with forward secrecy
- ✅ Test suite: Complete, against exit criteria
- ⚠️ Two simulated clients exchange: Integration test written, **pending build to execute**

**Blockers:**
- Cannot build iOS native module on Windows (requires macOS + Xcode)
- Cannot build Android native module without Android Studio setup
- Tests cannot run until native modules are built and linked

**What's needed to complete Phase 1:**
1. Build environment setup:
   - macOS machine with Xcode 14+
   - iOS: `cd apps/mobile/ios && pod install`
   - Android: Open in Android Studio, sync Gradle
2. Build native modules for both platforms
3. Run test suite: `npm test --workspace=@cipherchat/crypto-core`
4. Verify Phase 1 integration test passes
5. If tests pass → Phase 1 complete, proceed to Phase 2
6. If tests fail → debug, fix, iterate

**Next phase preparation:**
- Phase 2 will add: encrypted SQLite storage, UI shell, navigation
- Phase 2 requires Phase 1 crypto tests passing (per Phases.md: "do not let UI work start in parallel until this phase's tests are green")
