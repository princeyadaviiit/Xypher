# CipherChat

A decentralized, end-to-end encrypted messaging platform with no phone numbers, no email, and no centralized account database.

## Project Status

**Phase 0 — Foundations & Technical Spikes** (In Progress)

This project is in early development. See `docs/Phases.md` for the complete roadmap.

## Architecture

See `docs/Architecture.md` for the complete system architecture.

```
cipherchat/
├── apps/
│   └── mobile/           # React Native app (iOS/Android)
├── packages/
│   ├── protocol/         # Message envelope schema, shared types
│   ├── crypto-core/      # Native libsodium bridge
│   └── ui-kit/          # Shared design system
├── contracts/           # Smart contracts (identity registry)
├── relay-node/          # P2P relay node configs
└── docs/               # All project documentation
```

## Tech Stack

- **Client**: React Native (TypeScript strict mode)
- **Crypto**: libsodium (native bridge)
- **P2P**: go-waku/nwaku (native bridge) or WebSocket relay for MVP
- **Storage**: SQLite with encryption at rest
- **Blockchain**: Polygon/Base (identity registry only)

## Documentation

- `docs/PRD.md` — Product requirements
- `docs/TRD.md` — Technical requirements
- `docs/Architecture.md` — System architecture
- `docs/Phases.md` — Development phases
- `docs/rules.md` — Engineering conventions
- `docs/memory.md` — Project state tracking
- `CLAUDE.md` — AI assistant instructions

## Development

### Prerequisites

- Node.js ≥ 22.11.0
- npm ≥ 10.0.0
- For mobile development: Xcode (iOS) or Android Studio (Android)

### Setup

```bash
# Install dependencies
npm install

# Run mobile app
npm run mobile

# Run on specific platform
npm run mobile:ios
npm run mobile:android

# Lint all packages
npm run lint

# Type check all packages
npm run typecheck

# Run tests
npm test
```

### Monorepo Structure

This is a npm workspaces monorepo. Each package in `apps/` and `packages/` is independently versioned.

## Security

This is a security- and privacy-critical application. See `docs/rules.md` §4 for cryptography rules:

- ⚠️ **Never implement custom crypto primitives**
- ⚠️ **Never log key material or plaintext**
- ⚠️ **All crypto changes require two reviewer approvals**

## License

TBD
