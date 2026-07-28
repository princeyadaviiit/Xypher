# Architecture Document

## Project
CipherChat — Decentralized E2E Messaging Platform (React Native)

Companion docs: `PRD.md` · `TRD.md` · `Phases.md` · `rules.md`

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Device["User Device (React Native App)"]
        UI["Presentation Layer<br/>(Screens, Navigation)"]
        STATE["App State Layer<br/>(Zustand/Redux + Query Cache)"]
        CRYPTO["Native Crypto Module<br/>(libsodium bridge, Double Ratchet)"]
        STORE["Encrypted Local Storage<br/>(SQLite, keys in OS Keystore)"]
        NET["Native P2P Module<br/>(go-waku/nwaku bridge)"]
        RTC["WebRTC Module<br/>(calls)"]
    end

    subgraph Network["Decentralized Network (untrusted)"]
        RELAY["Relay Nodes<br/>(store-and-forward, ciphertext only)"]
        TURN["Fallback Relay<br/>(TURN-equivalent for calls)"]
    end

    subgraph Chain["Blockchain Layer"]
        SC["Identity/Username Registry<br/>Smart Contract (Polygon/Base)"]
    end

    UI <--> STATE
    STATE <--> CRYPTO
    STATE <--> STORE
    STATE <--> NET
    STATE <--> RTC
    CRYPTO <--> STORE
    NET <--> RELAY
    RTC -.direct P2P.-> RTC
    RTC <--> TURN
    STATE <--> SC
```

Key architectural rule: **the relay layer and the blockchain layer are both untrusted from the client's perspective.** Nothing in either layer can decrypt content, and losing/compromising a relay node or an RPC endpoint must not compromise message confidentiality — only availability.

---

## 2. Client-Side Component Breakdown

### 2.1 Presentation Layer
- React Native screens (chat list, conversation, contacts, settings, calls).
- React Navigation for stack/tab navigation and deep-link handling (invite links, QR-derived links).
- No business logic or crypto calls directly from components — everything routes through the state layer.

### 2.2 App State Layer
- Zustand (or Redux Toolkit) for synchronous UI state.
- TanStack Query (or equivalent) for anything that looks like "fetch and cache," including reading from the local encrypted store and polling the P2P layer for new envelopes.
- This layer is the only place allowed to call into the native Crypto, Storage, Networking, and RTC modules — keeps the security-relevant boundary auditable in one place.

### 2.3 Native Crypto Module
- Wraps libsodium bindings via JSI/TurboModules for low-latency calls (no bridge serialization overhead for key material where avoidable).
- Owns: key generation, Ed25519 signing/verification, X25519 exchange, AES-256-GCM encrypt/decrypt, HKDF derivation.
- Owns the **Double Ratchet session manager**: one ratchet state per (contact, device) pair, persisted (encrypted) via the Storage module.
- Exposes a narrow API to the state layer — e.g. `encryptMessage(sessionId, plaintext)`, `decryptMessage(sessionId, envelope)` — so that no other layer ever handles raw key material.

### 2.4 Encrypted Local Storage
- SQLite (native binding) with encryption at rest; the encryption key itself lives in the OS Keystore/Keychain, not in the SQLite file or app preferences.
- Schema entities: `identities`, `contacts`, `conversations`, `messages` (ciphertext historically, plaintext only in memory post-decrypt), `sessions` (ratchet state), `devices`, `media_blobs`.
- Media files are encrypted before ever touching disk or any upload queue.

### 2.5 Native P2P Networking Module
- Bridges a compiled go-waku/nwaku binary (xcframework on iOS, aar on Android) rather than running libp2p in the JS thread (see `TRD.md §2` for rationale).
- Responsibilities: maintain relay connections, publish encrypted envelopes, subscribe to topics relevant to the user's conversations, surface incoming envelopes to the JS state layer via events.
- For the MVP interim step, this module may be backed by a simplified WebSocket relay-and-forward service instead of full go-waku — swappable behind the same JS-facing interface so the rest of the app doesn't need to change when the native P2P module lands.

### 2.6 WebRTC Module
- react-native-webrtc for direct peer connections (voice/video).
- Signaling (offer/answer/ICE candidate exchange) travels over the same encrypted P2P envelope channel as messages — no separate centralized signaling server.
- Falls back to a decentralized TURN-equivalent relay only when direct P2P fails; relay only ever sees encrypted media.

### 2.7 Blockchain Client
- Thin read/write client (viem/ethers.js) against the identity/username registry contract.
- Used only for: claiming/verifying usernames, anchoring a profile hash, checking verification status, optional payment references.
- Entirely optional for core 1:1 messaging to function (see `TRD.md §7`).

---

## 3. Message Send/Receive Flow

```mermaid
sequenceDiagram
    participant A as Sender App
    participant AC as Sender Crypto Module
    participant N as P2P Network (untrusted)
    participant BC as Receiver Crypto Module
    participant B as Receiver App

    A->>AC: plaintext message
    AC->>AC: Double Ratchet step (derive message key via HKDF)
    AC->>AC: AES-256-GCM encrypt
    AC-->>A: envelope (ciphertext + ratchet header)
    A->>N: publish envelope (encrypted, addressed by topic/ID)
    N-->>B: deliver envelope (store-and-forward if offline)
    B->>BC: envelope
    BC->>BC: Double Ratchet step (derive matching message key)
    BC->>BC: AES-256-GCM decrypt + verify
    BC-->>B: plaintext message
```

The network layer (`N`) at no point holds a key capable of decrypting the envelope — it routes and stores ciphertext only.

---

## 4. Multi-Device Architecture

- Each physical device has its own Ed25519/X25519 identity, registered under the user's Messaging ID as an additional "device" record (signed by an existing trusted device, or via a device-linking QR flow).
- Messages sent to a user fan out to all of that user's linked devices, each with its own independent ratchet session — there is no single "master session" whose compromise exposes every device's history.
- Removing a lost/stolen device revokes its device record (signed by a remaining trusted device) so future messages stop fanning out to it; it does not and cannot retroactively re-encrypt past messages already delivered to that device — this limitation should be surfaced to users plainly ("remove device" stops future access, it does not undo past access).

---

## 5. Group Messaging Architecture

Two candidate designs — a decision should be recorded as an ADR before Phase 5 (`Phases.md`):

1. **Sender Keys**: each group member generates a symmetric "sender key," distributed pairwise (encrypted) to all other members via their individual 1:1 ratchets. Efficient for large groups and frequent messages; re-keying on membership change is the main cost.
2. **Per-pair ratchets fanned out**: sender encrypts individually to every member's 1:1 session. Simpler to reason about security-wise, but O(n) encryption cost per message — degrades for large groups.

Recommendation for MVP group support (V2.0): Sender Keys, given the PRD's "unlimited members" goal — per-pair fan-out does not scale to large groups.

---

## 6. Relay Node Architecture (separate service, not part of the mobile client)

- Relay nodes are a separate deployable component (e.g., go-waku/nwaku nodes operated by the community/foundation, not by "CipherChat the company").
- Relay responsibilities: accept published encrypted envelopes, store them until fetched or expiry, forward to subscribed peers, prune post-delivery.
- Relay nodes must not be able to correlate long-term sender/recipient identity beyond what's structurally necessary for store-and-forward — this is a metadata-minimization requirement, not just a content one, and should be revisited specifically during the security audit gate in `Phases.md`.
- The Admin Panel (from the PRD) attaches only to this relay layer — node health, network analytics — and has no code path into decrypted user content, by construction, not policy.

---

## 7. Identity Registration & Blockchain Data Flow

```mermaid
sequenceDiagram
    participant U as User Device
    participant W as Wallet Identity (local)
    participant SC as Registry Smart Contract

    U->>U: generate Ed25519/X25519 keys locally
    U->>U: derive Messaging ID
    Note over U: Core messaging works here already — no chain interaction required
    U->>W: (optional) create/link wallet identity
    W->>SC: sign + submit username claim / profile hash anchor
    SC-->>U: confirmation (username bound to public key on-chain)
```

---

## 8. Proposed Repository / Folder Structure

```
cipherchat/
├── apps/
│   └── mobile/                # React Native app
│       ├── src/
│       │   ├── screens/
│       │   ├── navigation/
│       │   ├── state/         # Zustand/Redux stores, query hooks
│       │   ├── components/
│       │   └── native-bridges/  # JS-side wrappers over native modules
│       ├── ios/                # native crypto/p2p/webrtc modules, Podfile
│       └── android/            # native crypto/p2p/webrtc modules, Gradle
├── packages/
│   ├── protocol/               # message envelope schema, ratchet spec, shared TS types
│   ├── crypto-core/            # native module source (Swift/Kotlin wrapping libsodium + go-waku)
│   └── ui-kit/                 # shared design system components
├── contracts/                  # Solidity contracts for identity/username registry
├── relay-node/                 # relay node deployment configs (not shipped in the app)
└── docs/
    ├── PRD.md
    ├── TRD.md
    ├── Architecture.md
    ├── Phases.md
    └── rules.md
```

---

## 9. Security Boundaries (Summary)

| Boundary | Trusted? | What crosses it |
|---|---|---|
| App UI ↔ App State | Trusted (same process) | Plaintext (in memory only) |
| App State ↔ Crypto Module | Trusted (same device) | Plaintext in, ciphertext out (and vice versa) |
| App ↔ Local Storage | Trusted (device-bound key) | Ciphertext at rest |
| App ↔ Relay Network | **Untrusted** | Ciphertext only, minimal routing metadata |
| App ↔ Blockchain RPC | **Untrusted** (public infra) | Public keys, signed transactions, profile hashes — never message content |
| Device A ↔ Device B (multi-device) | Trusted only after explicit signed linking | Independent ratchet sessions per device |
