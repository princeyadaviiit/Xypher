# Product Requirements Document (PRD)

## Project Name
**CipherChat** (Working Title)

## Document Status
Draft v2.0 — Updated for web platform pivot (2026-08-01). Replaced React Native with React web app, added onion-routing for metadata protection, enforced blockchain isolation as architectural principle. See `TRD.md` and `Architecture.md` for technical detail.

---

## 1. Vision

Build a fully decentralized, privacy-preserving messaging platform that gives users complete ownership of their identity and messages. The platform requires no phone number, no email address, and no centralized account database. Every user owns a cryptographic identity, and all communication is end-to-end encrypted with metadata protection via onion routing.

**Platform**: Web-first for maximum accessibility across all devices and operating systems, with future consideration for desktop apps if needed.

---

## 2. Problem Statement

Current messaging platforms require users to trust centralized companies with their data, metadata, contacts, and messages. Even when message *content* is encrypted, providers still control accounts, phone numbers, servers, and — critically — metadata (who talks to whom, when, how often, from which IP addresses).

CipherChat removes this dependency by using a decentralized protocol where identity, keys, and messages are owned and controlled by the user, not a company. **Onion routing** protects against IP-to-activity correlation that single relay operators could otherwise perform.

---

## 2.5 Design Principles

These are architectural commitments, not feature flags:

1. **Privacy by default, not by configuration**: E2E encryption and metadata protection are always on, not opt-in settings that can be accidentally disabled.

2. **Blockchain features are opt-in and isolated by construction**: 
   - Zero wallet connection prompts in default messaging flow
   - Zero chain read/write calls during onboarding, sending, or receiving messages
   - Zero blockchain-derived identifiers exposed anywhere in core messaging UI
   - Username registration and wallet features live in a separate "Wallet & Identity" area requiring deliberate navigation and confirmation
   - A user who never opens that area has **zero on-chain footprint, ever**
   - Messaging ID cannot be derived from wallet address or vice versa unless explicitly linked by user
   - On-chain activity is public/permanent; messaging is private/ephemeral — these must not leak into each other

3. **No custom crypto primitives**: Audited libraries (libsodium) only; custom composition (Double Ratchet, onion routing) tested against specs.

4. **Local-first data ownership**: All messages stored locally, encrypted with user's passphrase-derived key. No cloud sync unless user explicitly enables encrypted backup.

5. **Open protocol**: Third parties can build compatible clients/bots against published protocol specification.

---

## 3. Goals

| Goal | Description |
|---|---|
| No phone number | Identity is not tied to a SIM or telecom provider |
| No email | No account recovery flow depends on email |
| No centralized database | No single company can be subpoenaed, hacked, or shut down to expose the whole user base |
| End-to-end encryption | Only sender and recipient(s) can read message content |
| **Metadata protection** | Onion routing prevents single relay from seeing both sender IP and destination |
| User-owned identity | Keys are generated on-device, encrypted with user's passphrase |
| Decentralized architecture | No single point of failure or control |
| Fast messaging | Comparable latency to centralized apps (allowing for onion-routing overhead) |
| Open protocol | Third parties can build clients/bots against the same protocol |
| Privacy-first design | Metadata minimization AND protection, not just content encryption |
| **Blockchain isolation** | Messaging works with zero blockchain involvement; wallet features completely optional and isolated |
| **Web accessibility** | Works on any device with modern browser; no app store gatekeepers |

---

## 4. Target Audience

- Privacy-conscious users
- Developers building on top of the protocol
- Crypto-native users (wallet-first identity)
- Journalists and activists in high-risk regions
- Businesses needing verifiable, private comms
- Open-source communities
- Students
- Global users, including those without reliable phone/SIM access

---

## 5. Core Features

### 5.1 Identity System
Each user generates, entirely on-device:
- Public key
- Private key (never leaves device)
- Messaging ID (derived from public key, e.g. `cx_7DA83AF91C...`)
- Optional display name
- Optional profile picture
- Optional bio

### 5.2 Registration
No phone number, email, OTP, or password. Instead, the app generates locally:
- Ed25519 key pair (via libsodium.js WASM)
- Optional wallet identity (only if user enters "Wallet & Identity" area)
- Messaging ID

**Web-specific security model**: User creates a passphrase (minimum 12 characters, mixed case/numbers/symbols) to encrypt their private keys in IndexedDB. Passphrase is entered on each session start and held in memory only. **This is a security trade-off vs native mobile apps** with hardware keystores — documented clearly in onboarding.

### 5.3 Authentication
Users authenticate by entering their passphrase to decrypt their stored keys. No passwords sent to servers. No login servers. **No biometric unlock** (web constraint).

Passphrase is used to derive encryption key (Argon2id) for local storage. Lost passphrase = lost identity (no recovery unless user has exported encrypted backup).

---

## 5.3a Metadata Protection (New)

**Onion routing** protects user privacy at the network layer:
- Messages wrapped in 3 layers of encryption (Guard → Middle → Exit relays)
- No single relay sees both sender IP and destination
- Guard relay: sees sender IP, encrypted onion
- Middle relay: sees Guard IP, encrypted onion  
- Exit relay: sees Middle IP, destination (but not sender IP)
- All message content remains E2E encrypted inside onion routing

See `TRD.md §6` and `docs/adr/001-onion-routing.md` for full technical specification.

**Threat model boundaries**: Onion routing does NOT protect against global passive adversaries, operator running many colluding relays, or compromised Guard relay. See `Architecture.md` for full threat model.

---

### 5.4 Contacts
- Add by Messaging ID
- Search by username (optional, on-chain registry)
- Share via QR code
- Share via invite link

### 5.5 One-to-One Messaging
- Instant messaging
- Typing indicators
- Delivered status
- Read receipts (optional, user-toggleable)
- Reactions
- Replies
- Forward
- Copy
- Local delete

### 5.6 Group Chats
- Unlimited members (subject to practical protocol limits — see TRD)
- Invite links
- Multiple admins, granular permissions
- Group-level encryption
- Media sharing

### 5.7 Media Sharing
Images, videos, documents, audio, PDFs, ZIP files, APKs — all encrypted client-side before leaving the device.

### 5.8 Voice Notes
Record → encrypt → send → playback, fully on-device until transmission.

### 5.9 Voice & Video Calls
- End-to-end encrypted via browser WebRTC APIs
- Peer-to-peer whenever NAT traversal allows
- Fallback via TURN relay (encrypted media only)
- HD, adaptive quality for video
- **Tor Browser limitation**: WebRTC is disabled in Tor Browser by design; calls unavailable there (app degrades gracefully, no crash)

### 5.10 File Storage
- Messages stored locally in browser IndexedDB, encrypted
- Media encrypted before any upload
- Optional decentralized storage via IPFS (future V2.0)

### 5.11 Notifications
**Web platform constraints**: No native push notifications (FCM/APNs unavailable). V1.0 requires tab open to receive messages. V2.0: Service Worker polls for messages, shows browser notification with opaque payload only.

### 5.12 Encryption Stack
- X25519 (key exchange)
- Ed25519 (identity/signing)
- AES-256-GCM (symmetric message encryption)
- Argon2id (passphrase key derivation)
- HKDF (key derivation)
- Double Ratchet (per-message forward secrecy)
- **Onion routing** (3-hop layered encryption for metadata protection)

### 5.13 Blockchain Usage — Isolated & Optional

**Core principle**: Blockchain involvement is zero unless user explicitly navigates to "Wallet & Identity" area.

Blockchain stores ONLY (when user opts in):
- Username ownership (on-chain registry)
- Profile hash (integrity check, not content)
- Verification badges
- Optional payment references

Blockchain is **never** used to:
- Store messages
- Derive Messaging IDs (IDs are crypto-derived, not chain-derived)
- Gate core messaging functionality
- Track user activity

**Default user journey**: Generate identity → start messaging → zero blockchain interaction. Username registration is discovered feature, not required step.

### 5.14 Messaging Network
Onion-routed relay network. Messages wrapped in 3 layers of encryption, forwarded through Guard → Middle → Exit relays. See `TRD.md §6` for implementation details.

### 5.15 Profile
Display name, optional username (requires blockchain), bio, avatar, public key, Messaging ID — editable anytime, all client-signed.

### 5.16 QR Code
Scan or display QR → add contact → start chat. QR contains Messaging ID only, no blockchain data.

### 5.17 Security Features
E2E encryption, passphrase-protected local storage, optional password manager integration, device verification (future multi-device), session management, security audit log.

**Web security boundary**: User is responsible for passphrase strength. Browser compromise = app compromise. Document this clearly vs native mobile apps with hardware keystores.

### 5.18 Privacy Features
No ads, no phone numbers, no email, no tracking, no analytics, anonymous accounts, onion routing for metadata protection, Tor Browser compatible (messaging only, no calls).

### 5.19 Multi-Device Support (Future V2.0)
Link devices via QR code, encrypted session sync, remove lost devices without compromising past sessions.

### 5.20 Offline Messaging
Encrypted messages remain on relay nodes until retrieved; recipient polls Guard relay. Relays prune after delivery confirmation or TTL (30 days).

### 5.21 Spam Protection
Contact requests, block users, report abuse to relay operators, rate limits on relay side, optional proof-of-work per message to deter spam floods.

### 5.22 Wallet Features (Isolated Section, Explicitly Opt-In)
Located in separate "Wallet & Identity" UI area requiring deliberate navigation:
- Link wallet address to Messaging ID (explicitly, not automatically)
- Register username on-chain (requires gas)
- NFT profile picture
- Verify wallet ownership
- Send/receive crypto (future)

**Critical**: These features have zero presence in default onboarding, chat UI, contacts, or settings. A user can use CipherChat forever without seeing wallet-related UI.

### 5.23 AI Features (Optional, opt-in only)
Message translation, summarization, smart replies, voice transcription — all require explicit, per-feature user consent. Future V2.0 consideration; not in V1.0 scope.

### 5.24 Admin Panel (Relay Operators Only)
Relay node monitoring, system health, network analytics. **No access to user message content, ever** — architectural impossibility due to E2E encryption + onion routing.

---

## 6. Technology Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | **React + Vite** | Modern web framework, fast dev experience, native ESM |
| Platform | **Web (browser)** | Desktop and mobile browsers; PWA future consideration |
| Language | **TypeScript (strict mode)** | Type safety for security-sensitive code |
| Crypto | **libsodium.js (WASM)** | Audited primitives, same algorithms as native |
| Networking | **Onion-routed WebSocket relays** | 3-hop circuit for metadata protection |
| Blockchain | Polygon, Base, Ethereum (optional, isolated) | Username registry only; zero default involvement |
| Storage | **IndexedDB via Dexie.js** | Encrypted local storage with passphrase protection |
| Calls | **Browser WebRTC APIs** | Native RTCPeerConnection, getUserMedia |

**Migration from React Native**: Native mobile implementation archived as of 2026-08-01. Protocol logic preserved, native bindings replaced with web equivalents. See TRD.md §15.

---

## 7. Non-Functional Requirements

**Performance**
- App load under 2-3 seconds (desktop/mobile browser)
- Message delivery under 3 seconds on good network (including onion routing overhead)
- Encryption operation under 50ms
- Onion circuit establishment under 2 seconds

**Security**
- Zero plaintext messages stored, ever
- Private keys encrypted with passphrase-derived key (Argon2id)
- Passphrase never stored, only held in memory during session
- Strong encryption at every layer
- **Passphrase responsibility**: User chooses passphrase strength; app enforces minimums but cannot guarantee perfect choices

**Scalability**
- Millions of users
- Horizontal relay scaling
- Decentralized architecture with no single bottleneck
- Onion routing adds ~3x relay capacity requirements (3 hops per message)

**Availability**
- No single point of failure (decentralized relay network)
- Relay nodes independently operated
- User messages persist on relays during offline periods (up to 30 day TTL)
- **Browser requirement**: App must be open in tab to receive messages in V1.0 (Service Worker polling in V2.0)

**Usability**
- Clean, modern web UI
- Intuitive onboarding with clear security model explanation
- Responsive design (desktop and mobile browsers)
- Accessible (WCAG 2.1 AA compliance target)
- Works on slow connections (progressive message loading)
- Clear error messages with actionable guidance

**Privacy**
- No tracking, no analytics by default
- No third-party scripts without user consent
- No ads, ever
- Onion routing for metadata protection
- Clear documentation of what's protected and what's not (threat model transparency)

---

## 8. Version Roadmap

### Version 1.0 (MVP - Secure Messaging)
**Core features**:
- Web app (React + Vite)
- Identity generation (passphrase-protected)
- 1:1 encrypted messaging with Double Ratchet
- Onion routing (3-hop metadata protection)
- Contact management via Messaging ID
- QR code sharing
- Typing indicators, read receipts, reactions
- IndexedDB encrypted storage
- Browser WebRTC calls (direct P2P + TURN fallback)

**Explicitly deferred to V2.0**:
- Group chats
- Multi-device support
- Service Worker background sync
- Media/file sharing beyond basic images
- Blockchain features (username registry)
- AI features

**Exit criteria**:
- Two-device end-to-end messaging test successful
- Onion routing verified through 3-hop circuit
- No plaintext leaks in browser storage
- Security review of crypto implementation
- Threat model documented and reviewed

### Version 2.0 (Enhanced Privacy & Groups)
- Group chats with Sender Keys
- Multi-device linking
- Service Worker for background message polling
- Rich media sharing (video, files, voice notes)
- **Optional blockchain features in isolated "Wallet & Identity" section**:
  - Username registration
  - Profile verification
  - NFT avatars
- Encrypted cloud backup (user-held passphrase)
- PWA installability

### Version 3.0 (Advanced Features)
- Voice/video calls in groups
- AI features (translation, summarization) - all opt-in
- Advanced relay selection (user-run relays)
- IPFS integration for media storage
- Desktop apps (Tauri) if demand exists

---

## 9. Success Metrics

**Adoption**:
- 10K active users in first 3 months post-V1.0 launch
- 50% user retention after 30 days
- Average 5+ messages sent per daily active user

**Privacy metrics** (self-reported, anonymous surveys only):
- User understanding of threat model (target: 70%+ can explain what onion routing protects)
- Passphrase strength (estimate via entropy calculation, never transmit actual passphrase)

**Technical health**:
- Message delivery success rate >95%
- Average delivery latency <3 seconds (p95)
- Zero critical security vulnerabilities in production
- Relay network uptime >99%

**User satisfaction**:
- NPS score >40
- <5% of users reporting confusion about blockchain isolation
- App load time satisfaction >80%

---

## 10. Open Questions & Future Exploration

1. **Relay incentivization**: How to encourage community-run relays without introducing payment requirements that create barriers? (Deferred to V2.0+)

2. **Spam at scale**: Proof-of-work per message vs. reputation system vs. micro-fees? (Design in V1.0, implement if spam becomes problem)

3. **Mobile app native clients**: If web proves successful, revisit native mobile apps with lessons learned? (Post-V1.0 decision)

4. **Relay discovery**: How do clients discover available relays without central registry? (V1.0: hardcoded bootstrap list; V2.0: explore decentralized discovery)

5. **Group size limits**: What's practical with Sender Keys fan-out? (Test in V2.0 beta)

---

## 11. Security & Threat Model Transparency

CipherChat commits to transparent threat modeling:

**What we protect**:
- Message content (E2E encrypted, only sender/recipient can read)
- Private keys (encrypted with user passphrase, never transmitted)
- Sender IP-to-activity correlation (onion routing prevents single relay from seeing both)

**What we do NOT protect** (documented clearly for users):
- Global passive adversary (timing correlation across all relays)
- Compromised Guard relay (sees sender IP and timing)
- Many colluding relays operated by same adversary
- Endpoint compromise (malware on user device)
- Browser compromise (malicious extension, XSS if CSP fails)
- Weak passphrases (user responsibility, we enforce minimums only)
- Social engineering (user tricks)

**Out of scope by design**:
- Protecting against user making blockchain transactions public (that's inherent to blockchain; why we isolate it)
- Hiding that user is using CipherChat (Guard relay sees connections)
- Anonymizing user against other message participants (they know each other's Messaging IDs)

This honest threat model prevents overpromising and helps users make informed decisions.

---
- 99.9% relay uptime target
- Full offline message support with reliable eventual delivery

---

## 8. MVP Scope

### Version 1.0
- Identity generation
- Messaging ID
- Add contacts
- One-to-one chat
- End-to-end encryption
- Local encrypted storage
- QR code sharing
- Display name
- Dark mode

### Version 2.0
- Groups
- Voice notes
- File sharing
- Multi-device
- Push notifications
- Username registration (on-chain)

### Version 3.0
- Voice calls
- Video calls
- Wallet integration
- Decentralized cloud backup
- AI features
- Public developer SDK

---

## 9. Success Metrics

- Daily Active Users (DAU) / Monthly Active Users (MAU)
- Average message delivery time
- Crash-free session rate
- User retention (D1/D7/D30)
- Encryption success rate (should be ~100%; failures are incidents, not metrics to optimize)
- Average battery usage
- Network latency
- User satisfaction (qualitative + NPS-style survey, opt-in)

---

## 10. Long-Term Vision

CipherChat becomes an open, decentralized communication protocol where every person owns their digital identity, controls their data, and communicates privately without relying on centralized servers or phone numbers — supporting messaging, media, encrypted calls, wallet integration, and an open developer ecosystem for third-party clients and bots.
