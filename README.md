# Xypher

A decentralized, end-to-end encrypted messaging application. No phone numbers, no email, no centralized account database.

## Features

- 🔒 **End-to-End Encryption** - Messages encrypted with Double Ratchet protocol (Signal-style)
- 🔑 **Cryptographic Identity** - X25519 key pairs, no phone number or email required
- 🌐 **Decentralized** - P2P messaging through relay servers (no message storage on server)
- 🚀 **Web-First** - Built with React, runs in any modern browser
- 💾 **Local Storage** - All data encrypted and stored locally with IndexedDB
- 🔐 **Forward Secrecy** - Each message encrypted with unique key via ratcheting

## Architecture

### Overview

```
┌─────────────┐         ┌─────────────┐
│   Alice     │         │     Bob     │
│  (Browser)  │         │  (Browser)  │
│             │         │             │
│  ┌───────┐  │         │  ┌───────┐  │
│  │ Crypto│  │         │  │ Crypto│  │
│  │ Core  │  │         │  │ Core  │  │
│  └───┬───┘  │         │  └───┬───┘  │
│      │      │         │      │      │
│  ┌───▼───┐  │         │  ┌───▼───┐  │
│  │Network│  │         │  │Network│  │
│  │Service│  │         │  │Service│  │
│  └───┬───┘  │         │  └───┬───┘  │
└──────┼──────┘         └──────┼──────┘
       │                       │
       │    ┌─────────────┐    │
       └───►│   Relay     │◄───┘
            │   Server    │
            │ (WebSocket) │
            └─────────────┘
```

### Components

1. **Web App** (`apps/web/`)
   - React + TypeScript + Vite
   - Handles UI, crypto operations, local storage
   - Runs entirely in browser (no backend API)

2. **Relay Server** (`relay-server/`)
   - WebSocket server for routing encrypted messages
   - Does NOT decrypt or store messages
   - Routes messages by Messaging ID

3. **Crypto Core** (`apps/web/src/lib/crypto/`)
   - TweetNaCl for primitives (X25519, XSalsa20-Poly1305)
   - Web Crypto API for key derivation (PBKDF2, SHA-256)
   - Double Ratchet implementation for forward secrecy

## Tech Stack

### Frontend
- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Fast build tool
- **React Router** - Navigation
- **Zustand** - State management
- **Dexie.js** - IndexedDB wrapper
- **TweetNaCl** - Cryptography library

### Backend (Relay)
- **Node.js** - Runtime
- **ws** - WebSocket library

### Cryptography
- **X25519** - Elliptic curve Diffie-Hellman key exchange
- **XSalsa20-Poly1305** - Authenticated encryption
- **SHA-256** - Hashing and key derivation
- **PBKDF2** - Password-based key derivation

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/princeyadaviiit/Xypher.git
   cd Xypher
   ```

2. **Install dependencies**
   ```bash
   # Install root dependencies
   npm install

   # Install web app dependencies
   cd apps/web
   npm install

   # Install relay server dependencies
   cd ../../relay-server
   npm install
   ```

### Running the App

You need to run **both** the web app and relay server:

#### Terminal 1: Start Relay Server
```bash
cd relay-server/src
node server.js
```
The relay server will start on `ws://localhost:8080`

#### Terminal 2: Start Web App
```bash
cd apps/web
npm run dev
```
The web app will start on `http://localhost:3002`

## How to Use

### 1. Create Identity

1. Open http://localhost:3002 in your browser
2. Click "Create New Identity"
3. Enter a strong passphrase (min 12 characters)
4. Your cryptographic identity is generated:
   - **Messaging ID** - Your public identifier (like `cx_ABC...`)
   - **Public Key** - Share this with contacts for E2E encryption
   - **Private Key** - Encrypted with your passphrase, never leaves your device

### 2. Add Contacts

1. Go to Settings → Copy your Messaging ID and Public Key
2. Share both with your contact (via any channel)
3. Get their Messaging ID and Public Key
4. Go to Contacts → Add Contact
5. Paste their Messaging ID and Public Key
6. Optionally add a display name

### 3. Send Messages

1. Click on a contact in your Contacts list
2. Type your message and press Enter
3. Message is:
   - Encrypted with Double Ratchet
   - Sent through relay server
   - Delivered to recipient's browser
   - Decrypted locally by recipient

### 4. Security Notes

- **Passphrase** - Never stored anywhere, encrypts your private key
- **Private Key** - Only in memory while unlocked, never transmitted
- **Messages** - Encrypted before leaving your device
- **Relay Server** - Cannot read message content (E2E encrypted)

## Project Structure

```
Xypher/
├── apps/
│   └── web/                    # React web application
│       ├── src/
│       │   ├── components/     # Reusable UI components
│       │   ├── screens/        # Main app screens
│       │   ├── lib/
│       │   │   ├── crypto/     # Cryptography (Double Ratchet, TweetNaCl)
│       │   │   ├── network/    # WebSocket client, message routing
│       │   │   ├── services/   # Identity, contacts, messages
│       │   │   └── db/         # IndexedDB schema
│       │   ├── store/          # Zustand state management
│       │   ├── types/          # TypeScript types
│       │   └── styles/         # Global CSS
│       └── package.json
│
├── relay-server/               # WebSocket relay server
│   ├── src/
│   │   └── server.js          # Main relay logic
│   └── package.json
│
├── docs/                       # Documentation
│   ├── PRD.md                 # Product Requirements
│   ├── TRD.md                 # Technical Requirements
│   ├── Architecture.md        # Architecture overview
│   └── Phases.md              # Development phases
│
└── README.md                  # This file
```

## How It Works

### Identity Creation

1. User enters passphrase
2. Generate X25519 encryption key pair (public + private)
3. Derive Messaging ID from public key (SHA-256 → Base64 → prefix `cx_`)
4. Encrypt private key with passphrase using PBKDF2 + XSalsa20-Poly1305
5. Store encrypted private key in IndexedDB

### Session Establishment

When Alice wants to message Bob:

1. **Key Exchange**
   - Alice has: her private key, Bob's public key
   - Bob has: his private key, Alice's public key
   - Both compute same shared secret: `crypto_scalarmult(myPrivate, theirPublic)`

2. **Role Determination**
   - Compare public keys lexicographically
   - Party with higher public key swaps sending/receiving chains
   - Ensures Alice's sending chain = Bob's receiving chain

3. **Chain Initialization**
   - Derive root key from shared secret
   - Derive sending chain key: `SHA-256(rootKey || "SEND")`
   - Derive receiving chain key: `SHA-256(rootKey || "RECV")`

### Message Encryption

1. **Derive Message Key**
   - `messageKey = SHA-256(sendingChainKey || 0x01)`
   - `nextChainKey = SHA-256(sendingChainKey || 0x02)`

2. **Encrypt**
   - Generate random 24-byte nonce
   - `ciphertext = XSalsa20-Poly1305(plaintext, nonce, messageKey)`

3. **Ratchet Forward**
   - Update: `sendingChainKey = nextChainKey`
   - Increment: `sendMessageNumber++`

4. **Send Envelope**
   ```json
   {
     "type": "message",
     "from": "cx_Alice",
     "to": "cx_Bob",
     "messageId": "uuid",
     "payload": {
       "content": "base64_ciphertext",
       "nonce": "base64_nonce",
       "messageNumber": 0
     }
   }
   ```

### Message Decryption

1. **Derive Message Key**
   - Use same algorithm but with `receivingChainKey`

2. **Decrypt**
   - `plaintext = XSalsa20-Poly1305-Open(ciphertext, nonce, messageKey)`

3. **Ratchet Forward**
   - Update: `receivingChainKey = nextChainKey`
   - Increment: `receiveMessageNumber++`

### Relay Routing

The relay server is stateless and simple:

```javascript
// Authenticate
if (message.type === 'authenticate') {
  clients.set(messagingId, websocket)
}

// Route message
if (message.type === 'message') {
  const recipientWs = clients.get(message.to)
  if (recipientWs && recipientWs.readyState === OPEN) {
    recipientWs.send(JSON.stringify(message))  // Deliver immediately
  } else {
    messageQueues.get(message.to).push(message) // Queue for offline recipient
  }
}
```

## Security Considerations

### What's Protected

✅ **Message Content** - Encrypted end-to-end, relay cannot read  
✅ **Private Keys** - Never transmitted, encrypted at rest with passphrase  
✅ **Forward Secrecy** - Each message uses unique key derived by ratcheting  
✅ **Replay Protection** - Message numbers prevent replay attacks  

### Current Limitations

⚠️ **Metadata Leakage** - Relay sees who messages whom and when  
⚠️ **No Multi-Device** - One identity per device (Phase 2 feature)  
⚠️ **No Group Encryption** - Only 1:1 messaging (Phase 3 feature)  
⚠️ **Trust on First Use** - No built-in public key verification (Phase 4 feature)  
⚠️ **No Message Persistence** - Relay doesn't store offline messages long-term  

### Cryptographic Primitives

| Primitive | Algorithm | Purpose |
|-----------|-----------|---------|
| Key Exchange | X25519 (Curve25519 ECDH) | Establish shared secret |
| Encryption | XSalsa20-Poly1305 | Authenticated encryption |
| Hashing | SHA-256 | Key derivation, message key generation |
| KDF | PBKDF2 (SHA-256, 50k iterations) | Passphrase → encryption key |

## Known Issues

- **Cross-browser decryption** - Session synchronization needs additional testing
- **Offline message delivery** - Currently in-memory queue (lost on relay restart)
- **No message read receipts** - Planned for Phase 2
- **No typing indicators** - Planned for Phase 2

## Development Roadmap

### Phase 1: MVP (✅ Complete)
- Identity creation with X25519 keys
- 1:1 encrypted messaging
- WebSocket relay server
- Web UI (React)
- Double Ratchet for forward secrecy

### Phase 2: Polish (Planned)
- Multi-device support
- Message read receipts
- Typing indicators
- Contact requests
- Avatar & profile
- Persistent offline message queue

### Phase 3: Groups (Planned)
- Group messaging with Sender Keys
- Group admin controls
- Member management

### Phase 4: Advanced (Planned)
- Public key verification (QR codes, fingerprints)
- Blockchain-based username registry
- Voice/video calls (WebRTC + SRTP)
- File sharing

## Contributing

Contributions welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details

## Acknowledgments

- Signal Protocol for Double Ratchet design
- TweetNaCl for cryptographic primitives
- libsodium for API inspiration

---

**Built with security and privacy first. Your messages, your keys, your control.**
