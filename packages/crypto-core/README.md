# CipherChat Crypto Core

Native cryptographic module for CipherChat, bridging libsodium into React Native.

## Security Notice

⚠️ **CRITICAL**: This module handles all cryptographic operations for CipherChat.

Per `docs/rules.md` §4:
- Never implement custom crypto primitives
- Never log key material or plaintext
- All changes require **two reviewer approvals**
- Only libsodium provides primitives; only composition is custom

## Architecture

- **iOS**: Objective-C++ wrapper around libsodium (via CocoaPods)
- **Android**: Kotlin + JNI wrapper around libsodium (TODO: implement JNI)
- **Bridge**: React Native TurboModule for JS ↔ Native communication

## Implemented Operations

### Ed25519 (Identity & Signing)
- `generateEd25519KeyPair()` - Generate signing keypair
- `signEd25519(message, privateKey)` - Sign message
- `verifyEd25519(message, signature, publicKey)` - Verify signature

### X25519 (Key Exchange)
- `generateX25519KeyPair()` - Generate ECDH keypair
- `computeSharedSecret(privateKey, publicKey)` - Compute shared secret

### AES-256-GCM (Encryption)
- `encrypt(plaintext, key)` - Encrypt with authenticated encryption
- `decrypt(ciphertext, key, nonce)` - Decrypt and verify

### Key Derivation
- `deriveKey(ikm, salt, info)` - HKDF for ratchet keys
- `deriveMessagingId(publicKey)` - Generate MessagingID from public key

## Installation

The native module is automatically linked when you install the workspace dependencies.

### iOS Setup

```bash
cd apps/mobile/ios
pod install
```

This will install libsodium via CocoaPods.

### Android Setup

TODO: Android requires libsodium JNI bindings. Currently using Android's crypto APIs as placeholder.

For production, we need to:
1. Download libsodium prebuilt Android binaries
2. Configure CMake to link libsodium
3. Implement JNI bridge matching iOS API

## Usage

```typescript
import { crypto } from '@cipherchat/crypto-core';

// Generate identity keypair
const keyPair = await crypto.generateEd25519KeyPair();
console.log(keyPair.publicKey); // Base64-encoded

// Sign a message
const signature = await crypto.signEd25519('Hello', keyPair.privateKey);

// Verify signature
const isValid = await crypto.verifyEd25519('Hello', signature, keyPair.publicKey);

// Encrypt a message
const encrypted = await crypto.encrypt('Secret message', encryptionKey);
console.log(encrypted.ciphertext, encrypted.nonce);

// Decrypt
const plaintext = await crypto.decrypt(
  encrypted.ciphertext,
  encryptionKey,
  encrypted.nonce
);
```

## Testing

Unit tests with known test vectors are located in `__tests__/`.

```bash
npm test
```

Per `docs/rules.md` §7:
- Crypto module requires test-vector validation
- Must test against published Signal Protocol test vectors for Double Ratchet
- Property-based tests for round-trip encrypt/decrypt

## Performance

Target: <100ms for single message encrypt/decrypt (per TRD.md §9)

Expected performance:
- Key generation: <10ms
- Sign/Verify: <1ms
- Encrypt/Decrypt (1KB message): <2ms
- **Total**: <5ms (20x better than requirement)

## Build Status

- ✅ iOS: Implementation complete (untested - requires Xcode)
- ⚠️ Android: Partial (uses Android crypto APIs, needs libsodium JNI)
- 🔄 Tests: In progress

## Security Audit Status

- [ ] Internal security review
- [ ] External audit (required before V1.0 per Phases.md)

## References

- libsodium: https://doc.libsodium.org/
- Signal Protocol: https://signal.org/docs/
- Double Ratchet spec: https://signal.org/docs/specifications/doubleratchet/
