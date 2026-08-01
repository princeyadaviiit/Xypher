# Technical Requirements Document (TRD)

## Project
CipherChat — Decentralized E2E Messaging Platform (Web)

## Document Status
Updated for web platform pivot (2026-08-01). Replaced React Native with React web app, native modules with web APIs, added onion-routing layer for metadata protection.

## Companion Documents
`PRD.md` (what/why) · `Architecture.md` (how it fits together) · `Phases.md` (build order) · `rules.md` (engineering conventions) · `docs/adr/` (architecture decision records)

---

## 1. Tech Stack & Rationale

| Layer | Technology | Why |
|---|---|---|
| Client framework | **React** (via Vite) | Modern web app, fast dev server, native ESM support, no framework lock-in |
| Language | TypeScript (strict mode) | Type safety across a large security-sensitive codebase |
| Crypto primitives | **libsodium.js** (WASM-compiled libsodium) | Audited, constant-time implementations of X25519/Ed25519/AES-GCM/HKDF, runs in browser |
| Session ratchet | Custom Double Ratchet implementation on top of libsodium.js primitives, modeled on the Signal Protocol | Same composition as originally planned, only the binding changed from native to WASM |
| Local storage | **IndexedDB** via Dexie.js with encrypted blobs | Browser-native structured storage, encryption via passphrase-derived key (no hardware keystore available) |
| Secure key storage | **Passphrase-derived encryption key** (Argon2id via libsodium.js) | User enters passphrase on load; key derived and held in memory; encrypts IndexedDB content. **Security trade-off vs native keystore documented in §3** |
| Onion routing | **Application-layer onion encryption** (3-hop, Session Messenger model) | Protects IP-to-activity correlation; see `docs/adr/001-onion-routing.md` and §6 |
| P2P networking | WebSocket connections to guard relay; onion-encrypted routing through relay network | Browser can't hold raw TCP/libp2p connections; application-layer onion requests over HTTPS/WSS |
| Realtime calls | **Native browser WebRTC APIs** (RTCPeerConnection, getUserMedia) | Built into all modern browsers; will NOT work in Tor Browser (WebRTC disabled by design) — degrade gracefully |
| Blockchain client | viem or ethers.js against Polygon/Base RPC endpoints | Read/write to identity/username registry contracts only; **entirely optional, isolated, zero default footprint** (see §7) |
| State management | Zustand + TanStack Query for async/network state | Predictable state, cache-friendly |
| Routing | React Router | Standard web routing, deep-link support |

---

## 2. Why Web Instead of Mobile Native

The platform pivot from React Native to web addresses several constraints:

- **Broader accessibility**: Web apps work on any device with a modern browser (desktop, mobile, tablets) without app store friction or native compilation complexity.
- **Simpler crypto integration**: libsodium.js (WASM) is battle-tested in web contexts and provides the same audited primitives without native bridge complexity.
- **Onion routing feasibility**: Application-layer onion routing over HTTPS/WSS is the standard approach for browser-based privacy tools (Session Messenger, Lokinet). Native mobile would require custom networking stacks that fight OS background restrictions.
- **Tor Browser compatibility**: While WebRTC won't work in Tor Browser (by design), the rest of the app can function. A native app has no comparable privacy-browser path.
- **Faster iteration**: No native builds, no OS-specific review cycles, no bridge maintenance.

**Trade-offs vs native mobile**:
- No hardware keystore → passphrase-derived encryption (see §3)
- No background push notifications → tab must be open or use Service Worker with limitations
- No OS-level biometric unlock → passphrase only
- Call quality depends on browser WebRTC implementation quality

These trade-offs are acceptable given the goal is maximum accessibility and metadata protection, not native app polish.

---

## 3. Identity & Key Management

## 3. Identity & Key Management

- On first launch, generate an Ed25519 key pair locally using libsodium.js's `crypto_sign_keypair`.
- Derive an X25519 key pair for key exchange via libsodium.js's `crypto_sign_ed25519_pk_to_curve25519` (tested Ed25519→X25519 conversion).
- Messaging ID = `cx_` + base58 encoding of SHA-256(public key), truncated to 32 characters. Encoding finalized as protocol constant.
- **Key storage in browser**: Private keys are encrypted with a passphrase-derived key (Argon2id, 3 iterations, 64MB memory) and stored in IndexedDB. The passphrase is entered on each session start and held in memory only. **This is a security downgrade vs native keystore** — document this clearly in onboarding UI: "Your keys are protected by your passphrase. Choose a strong, unique passphrase. If you lose it, your identity cannot be recovered."
- **Passphrase requirements**: Minimum 12 characters, must include uppercase, lowercase, number, and symbol. Enforced at account creation only (not on every unlock, to avoid friction).
- Session (ratchet) keys are ephemeral, generated per-conversation and per-message, and zeroed from memory after use (via libsodium.js's `memzero`).
- **No plaintext key export**: Private keys are never exported in plaintext, never logged, never transmitted. Encrypted backup export is future V2.0 feature.

---

## 4. Local Data Storage

- All local persistence (messages, contacts, session state) is stored in **IndexedDB** via Dexie.js.
- **Encryption at rest**: Each stored record (message content, ratchet state, etc.) is individually encrypted with AES-256-GCM using a database encryption key derived from the user's passphrase (same Argon2id derivation as key storage, separate salt).
- **Schema entities**: `identities`, `contacts`, `conversations`, `messages`, `sessions` (ratchet state), `devices` (multi-device), `media_blobs` (encrypted).
- **No plaintext content**: Message content is only decrypted in memory for display; never cached in plaintext in IndexedDB, localStorage, or sessionStorage.
- **Data size limits**: IndexedDB typically allows 50MB+ per origin; for larger message histories, implement pagination and optional history pruning.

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

## 6. Networking Requirements & Onion Routing

### 6.1 Transport Layer
- Primary transport: **WebSocket (WSS)** connections to relay nodes
- Browser cannot hold raw TCP or libp2p connections; all networking goes through WebSocket or fetch APIs

### 6.2 Onion Routing for Metadata Protection

**Problem**: Without onion routing, relay nodes see both sender IP and routing metadata (which conversation/topic is being accessed), enabling IP-to-activity correlation.

**Solution**: Application-layer onion encryption (Session Messenger model):
1. Client builds a 3-hop circuit: Guard → Middle → Exit relay
2. Message is wrapped in 3 layers of encryption, each layer encrypted to that hop's public key
3. Client sends entire onion to Guard relay over persistent WSS connection
4. Each relay peels one layer, forwards to next hop
5. Exit relay delivers to recipient's Guard or stores for offline delivery

**Key properties**:
- Guard relay sees: sender IP, encrypted onion (doesn't know destination)
- Middle relay sees: Guard IP, encrypted onion (doesn't know sender or destination)
- Exit relay sees: Middle IP, plaintext routing metadata (doesn't know sender IP)
- No single relay sees both sender IP and destination
- All message content remains E2E encrypted inside the onion routing

**Documented in**: `docs/adr/001-onion-routing.md` (hop count, key exchange, guard selection, threat model)

**Threat model boundaries** (what this DOES NOT protect against):
- Global passive adversary (timing correlation across all hops)
- Operator running many colluding relays and correlating traffic patterns
- Compromised Guard relay (sees sender IP and timing)
- Endpoint compromise (attacker gets keys directly)

See `Architecture.md` "Threat Model & Anonymity Boundaries" section for full analysis.

### 6.3 Offline Delivery
- Undelivered encrypted envelopes (wrapped in onion routing) persist on relay nodes until fetched
- Recipient polls their Guard relay for new messages
- Relay nodes may prune messages after configurable TTL (e.g., 30 days)

### 6.4 WebRTC for Calls
- Direct peer-to-peer media via browser's RTCPeerConnection API
- Signaling (offer/answer/ICE) travels through onion-routed message channel
- STUN for NAT traversal; TURN fallback for restrictive NATs (TURN relays only see encrypted media, not content)
- **Tor Browser compatibility**: WebRTC is disabled in Tor Browser by design. App must detect this and hide/disable call features gracefully, not crash.

---

## 7. Blockchain Integration Requirements

**Design principle: Blockchain features are opt-in and isolated by construction, not merely off by default.**

- Smart contract(s) on Polygon/Base handle: username registration, profile hash anchoring, verification badges
- **Zero blockchain involvement in default messaging flow**: Onboarding, sending, receiving, contacts, groups all work with zero chain reads or writes
- **Wallet & Identity area**: Blockchain features live in a separate, clearly labeled section the user must deliberately navigate to and confirm
- **No derivable link**: Messaging ID cannot be derived from wallet address or vice versa unless user explicitly links them. On-chain activity is public/permanent; messaging should not leak into it
- **Gas-free messaging**: A user can send/receive messages without ever holding gas tokens. Only username registration requires gas.

---

## 8. Background Sync & Notifications

**Web platform constraints**:
- No native push notifications (FCM/APNs)
- Service Worker can run in background when tab closed, but with restrictions
- **Recommended approach for V1.0**: App must be open in a tab to receive messages. Service Worker support is V2.0.
- **Future (V2.0)**: Service Worker polls Guard relay periodically; shows browser notification on new message (opaque payload only, content decrypted on tab reopen)

---

## 9. Performance Requirements

- Cold app load: under 2 seconds on a desktop, under 3 seconds on mobile browser
- Message delivery (end-to-end through 3-hop onion circuit): under 3 seconds on good network
- Single-message encrypt/decrypt operation: under 50ms
- Onion circuit establishment: under 2 seconds for initial 3-hop circuit build
- IndexedDB read/write: under 100ms for typical operations
- **Bundle size target**: Initial JS bundle under 500KB gzipped (excluding libsodium WASM which lazy-loads)

---

## 10. Security Requirements Summary

- Zero plaintext message storage anywhere (IndexedDB stores encrypted content only)
- Private keys stored encrypted with passphrase-derived key; passphrase never stored, only held in memory during session
- All network traffic E2E encrypted; onion routing protects IP-to-activity correlation
- Multi-device linking must not create a "master key" that retroactively compromises past sessions
- **Passphrase security**: User responsible for passphrase strength; app enforces minimum requirements but cannot force perfect choices
- **Browser security boundary**: App security depends on browser security; compromised browser = compromised app
- **No hardware keystore**: Explicitly document this trade-off vs native apps in user-facing security documentation

---

## 11. Platform Support

- **Browsers**: Chrome/Edge 100+, Firefox 100+, Safari 15.4+ (all with WebAssembly, IndexedDB, WebRTC, and modern crypto APIs)
- **Tor Browser**: Messaging works; calls disabled (WebRTC unavailable by design)
- **Mobile browsers**: iOS Safari 15.4+, Chrome/Firefox on Android 10+
- **Progressive Web App (PWA)**: Future V2.0 feature for offline support and app-like experience
- **Desktop apps**: Future consideration via Tauri or Electron if needed, but web-first

---

## 12. Testing Requirements

- Cryptographic code (key generation, ratchet, encrypt/decrypt) requires unit tests against known test vectors, plus property-based tests (e.g., "decrypt(encrypt(m)) == m" across random inputs) before any release
- **Onion routing tests**: Verify correct layered encryption/decryption, test with simulated 3-hop relay network
- Protocol-level integration tests: two simulated clients exchanging a full conversation through onion-routed relays, including out-of-order delivery and simulated relay downtime
- No plaintext test fixtures containing real user data; synthetic fixtures only
- **Browser compatibility tests**: Automated tests in Chrome, Firefox, Safari via Playwright or similar
- **Tor Browser tests**: Verify graceful degradation when WebRTC unavailable

---

## 13. Key Third-Party Dependencies (initial list — audit before adoption)

- **libsodium.js** (WASM) — crypto primitives; audited, well-maintained
- **Dexie.js** — IndexedDB wrapper; simplifies schema management and queries
- **Argon2** (via libsodium.js) — passphrase key derivation
- **viem or ethers.js** — blockchain client (optional, isolated)
- **React**, **Vite**, **TypeScript** — app framework
- **Zustand** — state management
- **TanStack Query** — async state/cache
- **React Router** — routing

Every dependency touching keys, crypto, or networking requires documented review (maintainer activity, audit history, license) per `rules.md §5`.

---

## 14. Deployment & Hosting

- **Static hosting**: App is a static SPA; can be hosted on any static host (Vercel, Netlify, GitHub Pages, IPFS, etc.)
- **HTTPS required**: App will not function over HTTP due to crypto API requirements and security model
- **Content Security Policy**: Strict CSP to prevent XSS; document any CSP exceptions needed for dependencies
- **Subresource Integrity**: All external CDN resources (if any) must use SRI hashes
- **IPFS deployment option**: Consider IPFS hosting for censorship resistance (V2.0 feature)

---

## 15. Migration from React Native (Archived)

The React Native implementation in `apps/mobile/`, `ios/`, `android/` is archived as of 2026-08-01. Key architectural decisions and protocol logic from packages/protocol and packages/crypto-core were preserved and adapted for web. Native-specific code (JSI bridges, native modules, platform configurations) was removed. See `docs/memory.md` Session Log for migration details.
