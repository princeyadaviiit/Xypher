# Development Phases

## Project
CipherChat — Decentralized E2E Messaging Platform (React Native)

Companion docs: `PRD.md` · `TRD.md` · `Architecture.md` · `rules.md`

This roadmap breaks the PRD's V1.0/V2.0/V3.0 buckets into build-order phases with explicit exit criteria and risks. Sizes are relative (S/M/L/XL), not calendar estimates — convert to sprints once team size and velocity are known.

---

## Phase 0 — Foundations & Technical Spikes (Size: M)

**Goal:** de-risk the two hardest technical assumptions before committing product timelines to them.

**Deliverables**
- RN project scaffold (TypeScript strict, ESLint/Prettier, CI skeleton).
- Spike: compile and bridge a native crypto module (libsodium) into RN via JSI/TurboModule; benchmark encrypt/decrypt latency against the <100ms requirement.
- Spike: evaluate go-waku/nwaku native compilation for iOS + Android and a minimal RN bridge (send/receive on a test topic). This is the highest-risk item in the whole project — confirm feasibility or make the "simplified WebSocket relay for MVP" fallback (TRD §2, §6) an explicit, tracked decision.
- Repository structure established per `Architecture.md §8`.

**Exit criteria:** both spikes produce a working (even if rough) proof of concept, with a written go/no-go decision on the native P2P approach.

**Key risks:** go-waku native compilation/toolchain issues per platform; JSI bridging complexity for crypto if the team is new to native modules.

---

## Phase 1 — Identity & Crypto Core (Size: L)

**Goal:** everything in `TRD.md §3` and the crypto parts of §5, fully tested.

**Deliverables**
- On-device Ed25519/X25519 key generation.
- Messaging ID derivation (finalized encoding).
- Secure key storage via OS Keystore/Keychain.
- Double Ratchet implementation, tested against published test vectors.
- Unit + property-based test suite for all crypto operations (per `rules.md §7`).

**Exit criteria:** two simulated in-process clients can establish a session and exchange encrypted messages with correct forward secrecy, verified by automated tests — before any UI exists.

**Key risks:** subtle Double Ratchet bugs are easy to introduce and hard to detect without rigorous test vectors; do not let UI work start in parallel until this phase's tests are green.

---

## Phase 2 — Local Data Layer & UI Shell (Size: M)

**Goal:** persistence and the app's visual/navigational skeleton.

**Deliverables**
- Encrypted local DB schema (`identities`, `contacts`, `conversations`, `messages`, `sessions`, `devices`, `media_blobs`).
- Navigation structure (chat list, conversation screen, contacts, settings).
- Dark mode.
- Onboarding flow: local identity generation, no phone/email prompts anywhere.

**Exit criteria:** app boots to a working (empty-state) chat list backed by the real encrypted DB, with an identity already generated in Phase 1's flow.

---

## Phase 3 — Networking MVP (Size: L)

**Goal:** get encrypted envelopes moving between two real devices.

**Deliverables**
- Native P2P module integrated per the Phase 0 decision (go-waku bridge, or interim WebSocket relay behind the same JS interface).
- Message envelope protocol finalized and documented in `packages/protocol`.
- Basic relay node deployed for internal testing (see `relay-node/` in the repo structure).
- Offline delivery: messages sent while recipient is offline are retrievable on reconnect.

**Exit criteria:** two physical test devices exchange encrypted messages end-to-end over the real network path, including one offline/reconnect scenario.

**Key risks:** if the interim WebSocket relay is used, plan the swap-in of the real P2P module as a tracked follow-up, not a silent permanent substitution — flag this to stakeholders explicitly.

---

## Phase 4 — 1:1 E2E Messaging (V1.0 Milestone) (Size: M)

**Goal:** ship the PRD's Version 1.0 scope.

**Deliverables**
- Full 1:1 chat: send, receive, delivered status, typing indicator.
- Add contact via Messaging ID and QR code.
- Reactions, replies, forward, copy, local delete.
- End-to-end tested against Phase 1–3 foundations.

**Exit criteria:** PRD §8 "Version 1.0" checklist fully satisfied; internal dogfood release across both platforms.

**Gate before proceeding:** an initial internal security review of the crypto + networking modules (not a full external audit yet — that gate comes later) since this is the first release with real user data at stake.

---

## Phase 5 — Groups, Media & Multi-Device (V2.0 Milestone) (Size: XL)

**Goal:** ship the PRD's Version 2.0 scope.

**Deliverables**
- Group chat with Sender Keys encryption (decision recorded per `Architecture.md §5` — write the ADR before coding starts).
- Encrypted media/file sharing (images, video, docs, audio, PDFs, ZIP, APK).
- Voice notes (record/encrypt/send/playback).
- Multi-device linking and per-device ratchet sessions.
- Push notifications with opaque payloads only.
- On-chain username registration (optional path, per `TRD.md §7`).

**Exit criteria:** PRD §8 "Version 2.0" checklist satisfied; group re-keying on membership change verified under test; multi-device revocation verified to not retroactively expose past messages incorrectly (and not to silently claim it does, either — documentation must match reality).

**Key risks:** group re-keying performance at scale; multi-device fan-out correctness; push infra must be audited to confirm zero content leakage.

---

## Phase 6 — Calls, Wallet, Backup, AI, SDK (V3.0 Milestone) (Size: XL)

**Goal:** ship the PRD's Version 3.0 scope.

**Deliverables**
- Voice calls (WebRTC, P2P + decentralized TURN-equivalent fallback).
- Video calls (HD, adaptive quality).
- Wallet integration (send/receive crypto, NFT profile picture, wallet ownership verification).
- Decentralized encrypted cloud backup (user-held passphrase, app never sees the derived key in plaintext).
- AI features (translation, summarization, smart replies, voice transcription) — opt-in per feature, on-device where feasible.
- Public developer SDK against the finalized protocol.

**Exit criteria:** PRD §8 "Version 3.0" checklist satisfied; SDK has at least one independent third-party client or bot built against it as a validation exercise.

---

## Cross-Cutting Gate — External Security Audit

**When:** required before any public mainnet launch, and strongly recommended again before V2.0 and before V3.0 wallet features specifically (financial functionality raises the stakes further).

**Scope:** independent third-party review of the Double Ratchet implementation, the native crypto bridge, key storage, the P2P relay protocol, and (for V3.0) wallet transaction signing paths.

**Exit criteria:** no critical/high findings unresolved; medium findings have a documented remediation plan.

This gate is not optional and should not be compressed under schedule pressure — it protects the entire premise of the product (user-owned, private-by-default identity and messaging).
