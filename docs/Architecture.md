# Architecture Document

## Project
CipherChat — Decentralized E2E Messaging Platform (Web)

## Document Status
Updated for web platform pivot (2026-08-01). Replaced React Native with React web app, added onion-routing layer for metadata protection, enforced blockchain isolation by construction.

## Companion docs
`PRD.md` · `TRD.md` · `Phases.md` · `rules.md` · `docs/adr/` (architecture decision records)

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Browser["User Browser (Web App)"]
        UI["Presentation Layer<br/>(React Components)"]
        STATE["App State Layer<br/>(Zustand + TanStack Query)"]
        CRYPTO["Crypto Module<br/>(libsodium.js WASM, Double Ratchet)"]
        STORE["Encrypted Local Storage<br/>(IndexedDB via Dexie.js)"]
        ONION["Onion Routing Client<br/>(3-hop circuit builder)"]
        RTC["WebRTC Module<br/>(browser RTCPeerConnection API)"]
    end

    subgraph Network["Onion-Routed Relay Network (untrusted)"]
        GUARD["Guard Relays<br/>(entry point, sees sender IP)"]
        MIDDLE["Middle Relays<br/>(sees Guard IP only)"]
        EXIT["Exit Relays<br/>(sees destination, not sender IP)"]
    end

    subgraph Chain["Blockchain Layer (optional, isolated)"]
        SC["Identity/Username Registry<br/>Smart Contract (Polygon/Base)"]
    end

    UI <--> STATE
    STATE <--> CRYPTO
    STATE <--> STORE
    STATE <--> ONION
    STATE <--> RTC
    CRYPTO <--> STORE
    ONION -->|WSS connection| GUARD
    GUARD -->|encrypted onion| MIDDLE
    MIDDLE -->|encrypted onion| EXIT
    EXIT -->|deliver to recipient's Guard| GUARD
    RTC -.direct P2P or TURN.-> RTC
    STATE -.opt-in only.-> SC
```

**Key architectural rules**:
1. **Onion routing protects metadata**: No single relay sees both sender IP and destination. Guard sees sender IP but not destination; Exit sees destination but not sender IP; Middle sees neither.
2. **Blockchain layer is optional and isolated**: Zero default involvement in messaging flow. Only accessible through separate "Wallet & Identity" UI area.
3. **No single point of failure**: Decentralized relay network, client-held keys, no central authentication server.
4. **E2E encryption independent of routing**: Message content is E2E encrypted *before* onion routing wraps it. Even if all 3 relays collude, they only see routing metadata, not message content.

---

## 2. Client-Side Component Breakdown

### 2.1 Presentation Layer
- React components (chat list, conversation, contacts, settings, calls)
- React Router for navigation and deep-link handling (invite links, QR-derived links)
- Responsive design for desktop and mobile browsers
- **No business logic or crypto calls directly from components** — everything routes through state layer
- **Separate "Wallet & Identity" section** for blockchain features (isolated by construction, not feature flag)

### 2.2 App State Layer
- Zustand for synchronous UI state (current conversation, UI toggles)
- TanStack Query for async operations (IndexedDB reads, relay polling, crypto operations)
- **Security boundary**: Only this layer calls Crypto, Storage, Onion Routing, and RTC modules — keeps auditable in one place
- Mediates all network operations through onion routing client (no direct relay connections from other layers)

### 2.3 Crypto Module (libsodium.js WASM)
**Location**: Runs in browser main thread or Web Worker for non-blocking operations

**Responsibilities**:
- Key generation: Ed25519 (signing), X25519 (key exchange)
- Encryption: AES-256-GCM authenticated encryption
- Key derivation: HKDF for ratchet keys, Argon2id for passphrase-to-key
- **Double Ratchet session manager**: One ratchet state per (contact, device) pair, persisted encrypted in IndexedDB
- Memory management: Zero sensitive buffers via `sodium_memzero` after use

**API surface to state layer**:
- `generateIdentity()` → {publicKey, encryptedPrivateKey, messagingId}
- `unlockIdentity(passphrase)` → decrypts private key into memory
- `encryptMessage(sessionId, plaintext)` → {ciphertext, nonce, ratchetHeader}
- `decryptMessage(sessionId, envelope)` → plaintext
- `deriveSharedSecret(myPrivateKey, theirPublicKey)` → sharedSecret (for onion hop keys)

### 2.4 Encrypted Local Storage (IndexedDB)
**Wrapper**: Dexie.js for schema management and reactive queries

**Encryption model**:
- User enters passphrase on session start
- Passphrase → Argon2id (3 iterations, 64MB memory) → 256-bit database encryption key
- Key held in memory only (never stored)
- Each IndexedDB record encrypted individually with AES-256-GCM before write
- Separate salt per record type for domain separation

**Schema entities**:
- `identities`: {id, encryptedPrivateKey, publicKey, messagingId, displayName, createdAt}
- `contacts`: {messagingId, publicKey, displayName, username, isBlocked, addedAt}
- `conversations`: {id, type, participants[], lastMessageAt, unreadCount}
- `messages`: {id, conversationId, senderMessagingId, encryptedContent, timestamp, status}
- `sessions`: {id, contactMessagingId, encryptedRatchetState, updatedAt}
- `devices`: {id, deviceName, publicKey, addedAt} (future multi-device)
- `media_blobs`: {id, messageId, encryptedData, mimeType, size} (future)

**Security properties**:
- Message content only decrypted in memory for display
- Ratchet state encrypted even though it's in IndexedDB (defense in depth)
- No plaintext ever written to disk

### 2.5 Onion Routing Client
**Purpose**: Prevent single relay from correlating sender IP with message destination

**Circuit structure**:
```
[Client] --WSS--> [Guard Relay] --encrypted--> [Middle Relay] --encrypted--> [Exit Relay]
         (knows sender IP)       (knows Guard IP)              (knows destination)
```

**Message wrapping**:
1. Client builds onion: `E_exit(E_middle(E_guard(E2E_encrypted_message)))`
2. Each layer encrypted to that relay's public key (X25519 ECDH → HKDF → AES-256-GCM)
3. Client sends entire onion to Guard over persistent WebSocket
4. Guard peels outer layer, forwards `E_middle(E_guard(...))` to Middle
5. Middle peels its layer, forwards `E_guard(...)` to Exit  
6. Exit peels final layer, delivers E2E-encrypted message to recipient's Guard

**Relay key exchange**:
- Each relay publishes long-term Ed25519 identity key (signed, verified against relay registry)
- Each relay rotates ephemeral X25519 key exchange key every 24 hours
- Client performs X25519 ECDH with each hop's ephemeral key
- Per-hop shared secret → HKDF → encryption/MAC keys

**Guard selection**:
- Client randomly selects Guard from bootstrap list on first launch
- Maintains persistent WSS connection to Guard (reconnects on failure)
- Guard rotates every 24 hours or on 3+ consecutive connection failures
- **Trust implication**: Compromised Guard sees sender IP and timing; can't see destination or content

**Middle/Exit selection**:
- Randomly selected per message (or per conversation session for performance)
- Middle/Exit nodes don't maintain client state (stateless forwarding)

**Detailed spec**: See `docs/adr/001-onion-routing.md` for full protocol, threat analysis, and rationale

### 2.6 WebRTC Module (Browser APIs)
**Components**:
- `RTCPeerConnection` for direct peer-to-peer media streams
- `getUserMedia` for camera/microphone access
- `RTCDataChannel` for P2P data (optional, not in V1.0)

**Call flow**:
1. Caller creates offer (SDP) → signs with identity key → wraps in E2E envelope
2. Offer sent through onion-routed message channel (same as text messages)
3. Callee receives offer → creates answer → sends back through onion routing
4. ICE candidates exchanged through onion-routed messages
5. Once ICE completes, media flows directly P2P (encrypted via DTLS-SRTP)
6. If direct P2P fails, fallback to TURN relay (encrypted media only)

**Security properties**:
- Signaling E2E encrypted and onion-routed (relay can't MITM call setup)
- Media encrypted via WebRTC's built-in DTLS-SRTP (not onion-routed — too high latency)
- TURN relay sees encrypted media packets but can't decrypt

**Tor Browser limitation**:
- WebRTC disabled in Tor Browser by design (fingerprinting + IP leak risk)
- App detects via feature detection: `!navigator.mediaDevices`
- Call features hidden/disabled gracefully (no crash, clear explanation to user)

### 2.7 Blockchain Client (Optional, Isolated)
**Framework**: viem or ethers.js against Polygon/Base RPC endpoints

**Isolation by construction**:
- **No imports** from blockchain client in core messaging code (enforced by code review + lint rule)
- Only accessible through separate `src/features/wallet/` module
- Routed to UI only in separate "Wallet & Identity" section
- No blockchain calls during onboarding, contact adding, or message sending

**Functionality** (when user explicitly navigates to Wallet & Identity):
- Register username on-chain (signed transaction)
- Anchor profile hash (signed transaction)
- Query username registry (read-only RPC call)
- Link wallet address to Messaging ID (locally stored mapping, never on-chain unless user publishes)

**Security boundary**:
- Messaging ID derived from crypto (Ed25519 public key), never from blockchain
- Wallet address and Messaging ID cryptographically independent (can't derive one from other)
- On-chain activity public/permanent; messaging private/ephemeral — must never link unless user explicitly chooses

---

## 3. Message Send/Receive Flow with Onion Routing

```mermaid
sequenceDiagram
    participant A as Sender Browser
    participant AC as Crypto Module
    participant O as Onion Client
    participant G as Guard Relay
    participant M as Middle Relay
    participant E as Exit Relay
    participant G2 as Recipient's Guard
    participant B as Recipient Browser

    A->>AC: plaintext message
    AC->>AC: Double Ratchet step (derive message key)
    AC->>AC: AES-256-GCM encrypt
    AC-->>A: E2E_envelope (ciphertext + ratchet header)
    
    A->>O: wrap(E2E_envelope, circuit)
    O->>O: onion = E_exit(E_middle(E_guard(E2E_envelope)))
    O->>G: send onion via WSS
    
    G->>G: decrypt outer layer
    G->>M: forward E_middle(E_guard(E2E_envelope))
    
    M->>M: decrypt middle layer
    M->>E: forward E_guard(E2E_envelope)
    
    E->>E: decrypt exit layer
    E->>G2: deliver E2E_envelope to recipient's messagingId
    
    G2->>B: push E2E_envelope (if online) or store
    B->>AC: E2E_envelope
    AC->>AC: Double Ratchet step (derive matching key)
    AC->>AC: AES-256-GCM decrypt + verify
    AC-->>B: plaintext message
```

**Key properties**:
- Guard relay sees: sender IP, encrypted onion (doesn't know destination or content)
- Middle relay sees: Guard IP, encrypted onion (doesn't know sender, destination, or content)
- Exit relay sees: Middle IP, recipient's messagingId (doesn't know sender IP or content)
- **No single relay sees both sender IP and destination**
- All relays see timing metadata (message sent at time T)
- Message content remains E2E encrypted throughout (Guard/Middle/Exit can't decrypt)

---

## 4. Threat Model & Anonymity Boundaries

### 4.1 What Onion Routing Protects

✅ **IP-to-activity correlation by single relay operator**
- Without onion routing: relay sees (IP 1.2.3.4 → talking to user X at time T)
- With onion routing: no single relay has both pieces

✅ **Traffic analysis by individual relay**
- Guard can't see which conversations you're active in
- Exit can't see which IPs are talking to which recipients

### 4.2 What Onion Routing Does NOT Protect

❌ **Global passive adversary**
- Attacker observing all internet traffic can correlate timing/volume across hops
- Mitigation: Add random delays, dummy traffic (future V2.0+), but fundamentally limited

❌ **Operator running many colluding relays**
- If adversary runs both Guard and Exit, can correlate IP → destination via timing
- Mitigation: Relay selection algorithm avoids same operator for multiple hops (requires relay operator registry)

❌ **Compromised Guard relay**
- Sees sender IP and timing of all messages
- Can't see content (E2E encrypted) or destination (onion-wrapped)
- Mitigation: Regular Guard rotation (24h), user can manually switch

❌ **Endpoint compromise**
- Malware on user device bypasses all network-layer protection
- Mitigation: None at protocol level; depends on browser/OS security

❌ **Browser compromise**
- Malicious browser extension or XSS attack can read plaintext messages
- Mitigation: Strict CSP, no third-party scripts, regular security audits

❌ **Weak passphrase**
- User chooses "password123" → attacker with IndexedDB access can decrypt locally stored keys
- Mitigation: Enforce minimum passphrase requirements; educate users; consider optional 2FA for future

### 4.3 Comparison with Tor Browser

| Feature | Tor Browser | CipherChat |
|---|---|---|
| Hop count | 3 (Guard → Middle → Exit) | 3 (same structure) |
| Transport | Raw TCP circuits | Application-layer over WSS |
| Use case | Anonymous web browsing | Messaging metadata protection |
| Browser integration | Tor Browser only | Any modern browser |
| WebRTC | Disabled (fingerprinting risk) | Enabled but calls not onion-routed |
| Relay network | 7000+ volunteer relays | Smaller network (bootstrapping challenge) |

**Key difference**: CipherChat's onion routing is application-layer (like Session Messenger), not network-layer (like Tor). This allows it to work in standard browsers but provides weaker anonymity guarantees than Tor.

### 4.4 Threat Model Transparency Commitment

We commit to:
1. **No overpromising**: Documentation clearly states what's protected and what's not
2. **Honest threat model**: PRD and app onboarding explain limitations (compromised Guard, weak passphrase, etc.)
3. **Regular audits**: Security reviews of onion routing implementation before V1.0 and annually after
4. **User education**: In-app explanations when user enters high-risk scenarios (e.g., "Your Guard relay can see your IP address but not who you're messaging")

---

## 5. Blockchain Isolation Architecture

**Design principle**: Blockchain features opt-in and isolated by construction, not by configuration.

### 5.1 Code-Level Isolation

```
src/
├── features/
│   ├── messaging/           # Core messaging (NO blockchain imports)
│   │   ├── chat/
│   │   ├── contacts/
│   │   └── crypto/
│   ├── identity/            # Identity generation (NO blockchain imports)
│   │   └── onboarding/
│   └── wallet/              # Blockchain features (ISOLATED)
│       ├── username-registry/
│       ├── profile-anchoring/
│       └── wallet-connect/
├── state/
│   ├── messagingStore.ts    # No blockchain state
│   └── walletStore.ts       # Separate store, lazy-loaded
└── router/
    ├── messaging-routes.tsx  # No wallet routes
    └── wallet-routes.tsx     # Separate route tree
```

**Enforcement**:
- ESLint rule: `no-restricted-imports` blocks wallet code from importing into messaging code
- Code review checklist: "Does this PR maintain blockchain isolation?"
- CI check: Dependency graph analysis ensures no import path from messaging → wallet

### 5.2 UI-Level Isolation

**Default navigation** (user never sees blockchain):
```
Home → Chats → [Conversation] → Contacts → Settings
```

**Wallet features** (requires deliberate navigation):
```
Settings → Advanced → Wallet & Identity → [Username Registration | Profile Verification | Wallet Connect]
```

**Onboarding flow** (zero blockchain):
1. Create passphrase
2. Generate identity (Ed25519 keys, derive Messaging ID from public key)
3. Display Messaging ID
4. Add first contact (via Messaging ID or QR code)
5. Send first message

No wallet connection prompt. No blockchain RPC call. No gas token check.

### 5.3 Data-Level Isolation

**Messaging ID derivation** (blockchain-independent):
```
Ed25519 public key → SHA-256 → base58(first 32 bytes) → "cx_" + base58 = Messaging ID
```

**Wallet address** (if user links it):
```
Stored as separate optional field in identity record
Never used for message encryption or routing
Never derivable from Messaging ID
```

**On-chain data** (if user registers username):
```
Smart contract: {username → Ed25519 public key, profileHash}
Does NOT store: messages, contacts, conversation history, IP addresses
```

**Critical guarantee**: A user can delete their wallet, never interact with blockchain, and messaging continues to work indefinitely.

---

## 6. Multi-Device Architecture (Future V2.0)

Planned design (not V1.0):
- Each device has own Ed25519/X25519 identity
- Devices linked via QR code exchange (scanned by existing device)
- Messages fan out to all linked devices (separate ratchet session per device)
- Removing device revokes future access (can't retroactively re-encrypt past messages)
- No "master device" concept (any device can link/unlink others)

**Security property**: Device compromise doesn't expose other devices' past message history (forward secrecy across device set).

---

## 7. Group Messaging Architecture (Future V2.0)

**Design decision** (to be formalized in ADR before Phase 5):

**Sender Keys approach** (recommended for V2.0):
- Each group member generates symmetric "sender key"
- Sender key distributed pairwise (encrypted with each member's 1:1 ratchet)
- Messages encrypted once with sender key, sent to group topic
- Efficient for large groups; re-keying on membership change is main cost
- Scales to 100s of members

**Alternative**: Per-pair ratchets fanned out (O(n) encryption per message — doesn't scale)

---

## 8. Relay Node Architecture

**Deployment**: Separate service (not part of web app), community/foundation-operated

**Technology**: Node.js or Go service with WSS endpoint

**Relay types**:
1. **Guard relay**: Persistent client connections, route onions to Middle
2. **Middle relay**: Stateless forwarding, sees only encrypted onions
3. **Exit relay**: Unwrap final layer, deliver to recipient's Guard or store

**Relay responsibilities**:
- Accept WebSocket connections (Guard only) or forwarded onions (all)
- Decrypt one layer of onion encryption
- Forward to next hop (or deliver to recipient)
- Store-and-forward for offline recipients (TTL: 30 days)
- Prune delivered messages

**Relay limitations** (by design):
- **Cannot decrypt message content** (E2E encrypted)
- **Cannot see full route** (onion routing)
- **Cannot link long-term identities** without compromising Guard+Exit (requires collusion)

**Admin panel**: Relay operators monitor node health, bandwidth, connection count. **Zero access to user message content** (architectural impossibility).

**Relay discovery**: V1.0 uses hardcoded bootstrap list. V2.0+ explores decentralized relay registry.

---

## 9. Proposed Repository Structure (Post-Migration)

```
cipherchat/
├── apps/
│   └── web/                   # React + Vite web app
│       ├── src/
│       │   ├── features/
│       │   │   ├── messaging/    # Core messaging (isolated from wallet)
│       │   │   ├── identity/     # Onboarding, key generation
│       │   │   ├── onion/        # Onion routing client
│       │   │   └── wallet/       # Blockchain features (isolated)
│       │   ├── components/       # Shared UI components
│       │   ├── state/            # Zustand stores
│       │   └── lib/              # Utilities
│       ├── public/
│       ├── index.html
│       ├── vite.config.ts
│       └── package.json
├── packages/
│   ├── protocol/              # Message envelope schema, shared types
│   ├── crypto-core/           # Double Ratchet logic (platform-independent)
│   └── libsodium-wrapper/     # Thin wrapper around libsodium.js
├── contracts/                 # Solidity contracts (username registry)
├── relay-node/                # Relay service (Node.js/Go)
├── docs/
│   ├── PRD.md
│   ├── TRD.md
│   ├── Architecture.md
│   ├── Phases.md
│   ├── rules.md
│   └── adr/
│       └── 001-onion-routing.md
└── archive/
    └── mobile-rn/             # Archived React Native implementation
```

---

## 10. Security Boundaries (Summary)

| Boundary | Trusted? | What crosses it | Protection |
|---|---|---|---|
| App UI ↔ App State | Trusted (same origin) | Plaintext in memory | Browser same-origin policy |
| App State ↔ Crypto Module | Trusted (same origin) | Plaintext in, ciphertext out | WASM isolation |
| App ↔ IndexedDB | Trusted (same origin) | Encrypted data | Passphrase-derived key |
| App ↔ Guard Relay | **Untrusted** | Encrypted onion | Guard sees IP, not destination |
| Guard ↔ Middle ↔ Exit | **Untrusted** | Layered onions | No single relay sees full route |
| App ↔ Blockchain RPC | **Untrusted** (public) | Public keys, transactions | Never message content |
| Browser ↔ User | Trusted (but verify) | Passphrase entry | User chooses passphrase strength |

---

## 11. Migration from React Native

**What changed** (2026-08-01 pivot):
- **Platform**: React Native → React web (Vite)
- **Crypto**: Native libsodium binding → libsodium.js (WASM)
- **Storage**: SQLite + OS Keystore → IndexedDB + passphrase-derived key
- **Networking**: Native P2P module → Onion-routed WebSocket relays
- **Calls**: react-native-webrtc → Browser WebRTC APIs

**What was preserved**:
- Protocol logic (Double Ratchet, message envelope format)
- Crypto algorithms (Ed25519, X25519, AES-256-GCM, HKDF)
- Security model (E2E encryption, forward secrecy)
- Architectural principles (decentralization, no trusted servers)

**What was added**:
- Onion routing for metadata protection
- Explicit blockchain isolation architecture
- Threat model transparency documentation

**Archived**: React Native implementation in `archive/mobile-rn/` for reference. Native modules (iOS/Android), JSI bridges, and platform-specific configurations not needed for web.

---

## 12. Future Architectural Considerations

**V2.0 and beyond**:
1. **Service Worker**: Background message polling when tab closed
2. **Multi-device**: Device linking and session fan-out
3. **Groups**: Sender Keys implementation with re-keying
4. **PWA**: Installability, offline support
5. **Relay incentivization**: Economic model for community-run relays
6. **Decentralized relay discovery**: Move beyond hardcoded bootstrap list
7. **Advanced anonymity**: Traffic padding, dummy messages, longer circuits for high-threat users

**Out of scope** (won't implement):
- Network-layer anonymity (Tor-level protection) — application-layer onion routing is the ceiling
- Hiding that user is using CipherChat (Guard sees connections)
- Protection against global passive adversary (timing correlation across all hops)
