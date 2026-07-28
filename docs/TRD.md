# Technical Requirements Document (TRD)

## Project
CipherChat — Decentralized E2E Messaging Platform

## Companion Documents
`PRD.md` (what/why) · `Architecture.md` (how it fits together) · `Phases.md` (build order) · `rules.md` (engineering conventions)

---

## 1. Tech Stack & Rationale

| Layer | Technology | Why |
|---|---|---|
| Client framework | **React Native** (New Architecture / TurboModules + JSI) | Single codebase for iOS/Android, large ecosystem, JSI needed for fast crypto bridging |
| Language | TypeScript (strict mode) | Type safety across a large security-sensitive codebase |
| Crypto primitives | libsodium (via native binding, not JS-only port) | Audited, constant-time implementations of X25519/Ed25519/AES-GCM/HKDF |
| Session ratchet | Custom Double Ratchet implementation on top of libsodium primitives, modeled on the Signal Protocol | No off-the-shelf RN library implements this correctly; must be built and tested against known test vectors |
| Local storage | SQLite via a native binding (e.g. op-sqlite) with SQLCipher-style encryption at rest | Encrypted local persistence, no plaintext on disk |
| Secure key storage | iOS Keychain / Android Keystore, via a native module (e.g. react-native-keychain) | Hardware-backed key protection where available |
| P2P networking | **Native** Waku/libp2p bindings (e.g. go-waku or nwaku compiled for iOS/Android), bridged into RN — **not** js-waku running in the JS thread | See §6 — this is a deliberate deviation from the original "libp2p/Waku in RN" assumption |
| Realtime calls | WebRTC via react-native-webrtc | Native RTC engine, not reimplementable in pure JS |
| Blockchain client | viem or ethers.js against Polygon/Base RPC endpoints | Read/write to identity/username registry contracts only |
| Push notifications | FCM (Android) / APNs (iOS), opaque payloads only | Content never touches push infra |
| State management | Zustand or Redux Toolkit + a query/cache layer (e.g. TanStack Query) for async/network state | Predictable state, background sync friendly |
| Navigation | React Navigation | De facto standard, deep-link support for invite links |

---

## 2. Why Not Pure-JS libp2p/Waku in React Native

The original PRD lists Waku/libp2p/WebRTC as "possible technologies" without specifying a runtime. This matters technically:

- js-waku and js-libp2p are built for Node.js and browser environments. They assume APIs (full `fetch`, `WebCrypto`, certain stream/socket primitives) that are partially or inconsistently available in React Native's JS runtime (Hermes).
- Running a libp2p node's networking and crypto loop in the JS thread also competes with UI rendering, causing jank and battery drain on mobile.
- Status.im — one of Waku's own primary sponsors — does **not** run js-waku on Status Mobile. It embeds **go-waku** as a native library and bridges it into the RN app.

**Recommendation:** treat P2P networking as a native module problem, not a JS package problem. Concretely:
- Compile go-waku (or nwaform-equivalent) for iOS (as an `.xcframework`) and Android (as an `.aar`), and write a thin RN native module (Swift/Kotlin) that exposes send/subscribe/connect functions to JS via JSI/TurboModules.
- For the MVP (V1.0), it is acceptable to substitute a simplified WebSocket-based relay-and-forward network (still end-to-end encrypted, still no message content visible server-side) to unblock 1:1 messaging while the native P2P module matures in parallel. This must be flagged in `Phases.md` as a deliberate interim step, not a silent scope cut.

---

## 3. Identity & Key Management

- On first launch, generate an Ed25519 key pair locally using libsodium's `crypto_sign_keypair`.
- Derive an X25519 key pair for key exchange (either via a second generation or via a documented, tested Ed25519→X25519 conversion — conversion approach must be reviewed, not assumed safe by default).
- Messaging ID = a fixed-prefix, encoded hash of the public key (e.g. `cx_` + base32/base58 of a truncated SHA-256 of the public key). Exact encoding to be finalized and documented as a protocol constant.
- Private keys are generated and stored **only** via the OS secure enclave/keystore path. They are never written to plaintext files, never logged, and never transmitted — including to any backup service, unless the user explicitly opts into an encrypted-backup flow with a passphrase-derived key the app never has access to in plaintext.
- Session (ratchet) keys are ephemeral, generated per-conversation and per-message, and must be zeroed from memory as soon as they are no longer needed (subject to JS garbage collection limitations — sensitive buffers should live in native memory, not JS heap, where practical).

---

## 4. Local Data Storage

- All local persistence (messages, contacts, session state) is encrypted at rest with a device-bound key held in the OS keystore.
- Recommended: SQLite with an encryption extension, accessed through a native binding rather than a pure-JS SQL layer, for both performance and to keep the encryption boundary out of the JS thread.
- Minimum schema entities: `identities`, `contacts`, `conversations`, `messages`, `sessions` (ratchet state), `devices` (multi-device), `media_blobs` (encrypted, may reference on-disk or IPFS location).
- No message content, decrypted or otherwise, may be cached in plaintext in app logs, crash reports, or analytics events.

---

## 5. Encryption Requirements

| Purpose | Algorithm | Notes |
|---|---|---|
| Identity/signing | Ed25519 | Also used to sign profile updates and username claims |
| Key exchange | X25519 | Diffie-Hellman for session establishment |
| Message encryption | AES-256-GCM | Authenticated encryption, unique nonce per message |
| Key derivation | HKDF (SHA-256) | Derives ratchet/session keys from shared secrets |
| Forward secrecy | Double Ratchet | New key material per message; compromise of one key must not expose past/future messages |
| Group encryption | Sender Keys (pairwise-distributed) or per-pair ratchets fanned out | Choice affects group size limits and re-key cost on membership change — decide in Architecture.md and document trade-off |

Hard rule: **no custom/from-scratch cryptographic primitives.** Only vetted, audited libraries (libsodium) provide primitives; only the composition (Double Ratchet, session management) is custom, and that composition must be tested against published test vectors before it touches real user data.

---

## 6. Networking Requirements

- Transport: native P2P module (see §2) for message relay; WebRTC for direct call media.
- Relay nodes must be able to store-and-forward encrypted envelopes without any ability to decrypt them — relay nodes see ciphertext and routing metadata only, and metadata should be minimized (e.g., no persistent sender/recipient mapping beyond what store-and-forward requires).
- Offline delivery: undelivered encrypted envelopes persist on relay nodes until fetched, then may be pruned.
- NAT traversal for calls: STUN required, TURN-equivalent decentralized relay fallback required for the subset of connections that can't go direct P2P.

---

## 7. Blockchain Integration Requirements

- Smart contract(s) on an EVM-compatible chain (Polygon/Base primary target) handle: public-key-to-username binding, profile hash anchoring, verification status.
- Client interacts read-mostly; writes (claiming a username, updating a profile hash) are signed transactions from the user's wallet identity.
- The client must work fully for messaging **without** any blockchain write — on-chain username registration is an optional enhancement (V2.0), not a dependency for V1.0 core messaging.
- Gas cost/UX: batch or make optional any operation that would otherwise force a user to hold gas tokens just to send a first message.

---

## 8. Push Notification Requirements

- Push payloads contain only an opaque token/identifier sufficient for the app to know "fetch new messages," never sender identity, group name, or content preview.
- Rich notification previews (if offered) must be generated **on-device** after a background fetch/decrypt, never server-side.

---

## 9. Performance Requirements

- Cold app launch: under 2 seconds on a mid-tier device.
- Message delivery: under 2 seconds end-to-end on a good network.
- Single-message encrypt/decrypt operation: under 100ms.
- Background battery usage must stay within OS-level background execution budgets (iOS Background Modes, Android Doze exceptions) — this constrains how "always-on" the P2P layer can realistically be on mobile, and should be designed around push-triggered wake rather than a persistent background socket.

---

## 10. Security Requirements Summary

- Zero plaintext message storage, anywhere, at any layer.
- Private keys never leave the device under any code path, including crash reporting and backups.
- All network traffic (message envelopes and call media) is encrypted end-to-end; relay/TURN-equivalent infrastructure is untrusted by design.
- Multi-device linking must not create a "master key" that, if leaked, retroactively compromises past sessions on other devices (respect forward secrecy across the device set, not just across time).

---

## 11. Platform Support (initial target — confirm before V1.0 freeze)

- iOS 15+
- Android 8.0 (API 26)+
- Tablet support: deferred, not a V1.0 requirement.

---

## 12. Testing Requirements

- Cryptographic code (key generation, ratchet, encrypt/decrypt) requires unit tests against known test vectors, plus property-based tests (e.g., "decrypt(encrypt(m)) == m" across random inputs) before any release.
- Protocol-level integration tests: two simulated clients exchanging a full conversation, including out-of-order delivery and simulated relay downtime.
- No plaintext test fixtures containing real user data; synthetic fixtures only.

---

## 13. Key Third-Party Dependencies (initial list — audit before adoption)

- libsodium (native binding) — crypto primitives
- go-waku or nwaku (compiled native) — P2P transport
- react-native-webrtc — calls
- op-sqlite or equivalent — encrypted local storage
- react-native-keychain — secure key storage
- viem/ethers.js — blockchain client
- React Navigation, Zustand/Redux Toolkit, TanStack Query — app-layer state/navigation

Every dependency touching keys, crypto, or networking requires a documented review (maintainer activity, audit history, license) before being added — see `rules.md §4`.
