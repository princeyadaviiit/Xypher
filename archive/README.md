# Archived: React Native Implementation

This directory contains the archived React Native implementation of CipherChat, prior to the web platform pivot on 2026-08-01.

## What's Archived

- `mobile-rn/`: Complete React Native app including:
  - iOS and Android native code
  - React Native UI components
  - Native crypto module bindings (JSI/TurboModules)
  - Database integration (SQLite + react-native-keychain)
  - Build configurations

## Why Archived

The project pivoted from React Native to web (React + Vite) to:
- Enable broader accessibility (any browser, no app store)
- Simplify crypto integration (libsodium.js WASM vs native bindings)
- Enable onion routing for metadata protection
- Remove dependency on native build toolchains

## What Was Preserved

The following architectural elements were preserved and adapted for web:
- Protocol logic (Double Ratchet, message envelope format)
- Crypto algorithms (Ed25519, X25519, AES-256-GCM, HKDF)
- Security model (E2E encryption, forward secrecy)
- Database schema (adapted from SQLite to IndexedDB)

See `docs/Architecture.md` §11 for migration details.

## What Was Added

The web implementation added:
- Application-layer onion routing (3-hop metadata protection)
- Explicit blockchain isolation architecture
- Passphrase-based key storage (vs native keystore)
- Browser WebRTC integration (vs react-native-webrtc)

## Reference Only

This code is archived for reference and is not maintained. Do not use in production.

For current implementation, see `apps/web/`.
