# Product Requirements Document (PRD)

## Project Name
**CipherChat** (Working Title)

## Document Status
Draft v1.1 — Updated to reflect React Native as the client framework (superseding the original Flutter assumption). See `TRD.md` and `Architecture.md` for technical detail behind every requirement stated here.

---

## 1. Vision

Build a fully decentralized, blockchain-anchored messaging platform that gives users complete ownership of their identity and messages. The platform requires no phone number, no email address, and no centralized account database. Every user owns a cryptographic identity, and all communication is end-to-end encrypted.

---

## 2. Problem Statement

Current messaging platforms require users to trust centralized companies with their data, metadata, contacts, and messages. Even when message *content* is encrypted, providers still control accounts, phone numbers, servers, and — critically — metadata (who talks to whom, when, how often).

CipherChat removes this dependency by using a decentralized protocol where identity, keys, and messages are owned and controlled by the user, not a company.

---

## 3. Goals

| Goal | Description |
|---|---|
| No phone number | Identity is not tied to a SIM or telecom provider |
| No email | No account recovery flow depends on email |
| No centralized database | No single company can be subpoenaed, hacked, or shut down to expose the whole user base |
| End-to-end encryption | Only sender and recipient(s) can read message content |
| User-owned identity | Keys are generated and held on-device |
| Decentralized architecture | No single point of failure or control |
| Fast messaging | Comparable latency to centralized apps under good network conditions |
| Open protocol | Third parties can build clients/bots against the same protocol |
| Privacy-first design | Metadata minimization, not just content encryption |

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
- Ed25519 key pair
- Wallet identity
- Messaging ID

### 5.3 Authentication
Users authenticate using their private key (unlocked via biometrics/PIN on-device). No passwords. No login servers.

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
- End-to-end encrypted
- Peer-to-peer whenever NAT traversal allows
- Fallback via decentralized relay (TURN-equivalent)
- HD, adaptive quality for video

### 5.10 File Storage
- Messages stored locally only
- Media encrypted before any upload
- Optional decentralized storage via IPFS

### 5.11 Notifications
Push notifications carry only encrypted, opaque identifiers — never message content, sender name, or preview text.

### 5.12 Encryption Stack
- X25519 (key exchange)
- Ed25519 (identity/signing)
- AES-256-GCM (symmetric message encryption)
- HKDF (key derivation)
- Double Ratchet (per-message forward secrecy)
- Perfect Forward Secrecy end-to-end

### 5.13 Blockchain Usage
Blockchain is **never** used to store messages. It stores only:
- Public key anchoring
- Username ownership
- Profile hash (integrity check, not content)
- Verification status
- Optional payment references

### 5.14 Messaging Network
Decentralized transport. See `TRD.md §6` for the recommended implementation path (native Waku bindings rather than in-JS libp2p).

### 5.15 Profile
Display name, username, bio, avatar, public key, Messaging ID — editable anytime, all client-signed.

### 5.16 QR Code
Scan → add contact → start chat.

### 5.17 Security Features
E2E encryption, local key storage (OS keystore), biometrics, PIN lock, optional screenshot warning, device verification, multi-device encryption, session management.

### 5.18 Privacy Features
No ads, no phone numbers, no email, no tracking, no analytics by default, anonymous accounts, metadata minimization.

### 5.19 Multi-Device Support
Link devices, encrypted sync, remove lost devices without compromising past sessions.

### 5.20 Offline Messaging
Encrypted messages remain on decentralized relay nodes until retrieved; relays may prune after confirmed delivery.

### 5.21 Spam Protection
Contact requests, block users, report abuse, rate limits, optional proof-of-work or micro-fee per message to deter spam floods.

### 5.22 Future Wallet Features
Send/receive crypto, NFT profile picture, verify wallet ownership.

### 5.23 AI Features (Optional, opt-in only)
Message translation, summarization, smart replies, voice transcription — all require explicit, per-feature user consent and, where possible, on-device processing.

### 5.24 Admin Panel
Relay node monitoring, system health, network analytics only. **No access to user message content, ever** — this is a hard architectural boundary, not a policy promise.

---

## 6. Technology Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | **React Native** | Cross-platform iOS/Android; see TRD for native module strategy |
| Backend | None (no traditional backend) | By design |
| Networking | Waku / libp2p concepts, via **native bindings** (not pure JS) | See TRD §6 for why |
| Blockchain | Polygon, Base, Ethereum (optional) | Identity/username registry only |
| Storage | Local encrypted storage; optional IPFS | SQLCipher-backed local DB |
| Encryption | libsodium, Signal Protocol components | Via native crypto module |

---

## 7. Non-Functional Requirements

**Performance**
- App launch under 2 seconds
- Message delivery under 2 seconds on good network
- Encryption operation under 100 ms
- Battery-optimized background behavior

**Security**
- Zero plaintext messages stored, ever
- Private keys never leave device
- Strong encryption at every layer

**Scalability**
- Millions of users
- Horizontal relay scaling
- Decentralized architecture with no single bottleneck

**Availability**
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
