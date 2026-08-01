# CipherChat

Decentralized, end-to-end encrypted messaging platform with onion-routed metadata protection.

## Platform: Web

Rebuilt as a web application (React + Vite) for maximum accessibility and metadata protection.

**Previous React Native implementation archived in `archive/mobile-rn/`.**

## Quick Start

```bash
# Install dependencies
npm install

# Start web dev server
npm run web

# Build for production
npm run web:build
```

## Project Structure

```
cipherchat/
├── apps/
│   └── web/                   # React + Vite web app
├── packages/
│   ├── protocol/              # Message envelope schema, shared types
│   └── crypto-core/           # Double Ratchet logic
├── docs/
│   ├── PRD.md                 # Product requirements
│   ├── TRD.md                 # Technical requirements
│   ├── Architecture.md        # System architecture
│   └── adr/001-onion-routing.md
└── archive/
    └── mobile-rn/             # Archived React Native implementation
```

## Key Features

- **End-to-end encryption** with Double Ratchet
- **Onion routing** for metadata protection (3-hop circuit)
- **No phone number or email** required
- **Blockchain features isolated** and optional
- **Works in any modern browser**

## Tech Stack

React + Vite + TypeScript + libsodium.js (WASM) + IndexedDB + Onion-routed WebSocket relays

## Documentation

See `docs/` for complete specifications:
- `PRD.md` - Product requirements
- `TRD.md` - Technical requirements  
- `Architecture.md` - System architecture with threat model
- `adr/001-onion-routing.md` - Onion routing specification

## Status

**Phase 0** - Documentation complete, web client foundation created, ready for implementation.
