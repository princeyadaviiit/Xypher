# CipherChat Web

Decentralized, end-to-end encrypted messaging platform with onion-routed metadata protection.

## Platform: Web (React + Vite)

This is a complete rewrite from the React Native implementation, pivoted to web for broader accessibility and onion routing feasibility.

## Tech Stack

- **Framework**: React 18 + Vite
- **Language**: TypeScript (strict mode)
- **Crypto**: libsodium.js (WASM)
- **Storage**: IndexedDB via Dexie.js (encrypted with passphrase-derived key)
- **State**: Zustand + TanStack Query
- **Routing**: React Router
- **Onion Routing**: Custom 3-hop implementation (Session Messenger model)

## Project Structure

```
src/
├── features/
│   ├── messaging/     # Core messaging (NO blockchain imports)
│   ├── identity/      # Onboarding, key generation
│   ├── onion/         # Onion routing client
│   └── wallet/        # Blockchain features (ISOLATED)
├── components/        # Shared UI components
├── state/             # Zustand stores
├── lib/               # Utilities
└── router/            # Route definitions
```

## Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Type check
npm run typecheck

# Lint
npm run lint
```

## Security Model

### Key Storage
- Private keys encrypted with passphrase-derived key (Argon2id)
- Passphrase entered on session start, held in memory only
- **No hardware keystore** (browser limitation) - user must choose strong passphrase

### Onion Routing
- 3-hop circuit (Guard → Middle → Exit)
- No single relay sees both sender IP and destination
- See `docs/adr/001-onion-routing.md` for full specification

### Blockchain Isolation
- Zero blockchain involvement in default messaging flow
- Wallet features isolated in separate UI section (`/wallet/*`)
- Code-level enforcement via lint rules

## Current Status

**Phase 0 - Documentation Complete, Implementation Starting**

✅ All core documentation updated (TRD, PRD, Architecture, ADR 001)  
✅ Web client structure created  
⏳ Crypto module (libsodium.js wrapper) - next  
⏳ IndexedDB storage layer - next  
⏳ Onion routing client prototype - next  

## Threat Model

See `docs/Architecture.md` §4 for full threat model.

**What onion routing protects**:
- IP-to-activity correlation by single relay operator
- Traffic analysis by individual relay

**What it does NOT protect**:
- Global passive adversary (timing correlation)
- Compromised Guard relay (sees sender IP)
- Endpoint compromise (malware on device)
- Weak passphrase (user responsibility)

## Migration from React Native

The React Native implementation is archived in `archive/mobile-rn/`. Key changes:

- Platform: Mobile → Web browser
- Crypto: Native libsodium → libsodium.js (WASM)
- Storage: SQLite + OS Keystore → IndexedDB + passphrase
- Networking: Native P2P → Onion-routed WebSocket relays

Protocol logic (Double Ratchet, message envelope) preserved.

## References

- `docs/TRD.md` - Technical requirements
- `docs/PRD.md` - Product specification
- `docs/Architecture.md` - System architecture
- `docs/adr/001-onion-routing.md` - Onion routing specification
- `docs/rules.md` - Engineering rules
