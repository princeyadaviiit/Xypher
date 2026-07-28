/**
 * CipherChat Crypto Module - TypeScript Interface
 *
 * CRITICAL: This module handles all cryptographic operations.
 * Per rules.md §4:
 * - Never log key material or plaintext
 * - All changes require two reviewer approvals
 *
 * Security notes:
 * - All key material is base64-encoded for safe transport across JS bridge
 * - Native implementation zeros sensitive buffers after use
 * - Keys should be stored via react-native-keychain, not in plain JS memory
 */

import { NativeModules } from 'react-native';

const { CipherChatCrypto } = NativeModules;

export interface KeyPair {
  publicKey: string;  // Base64-encoded
  privateKey: string; // Base64-encoded
}

export interface EncryptionResult {
  ciphertext: string; // Base64-encoded
  nonce: string;      // Base64-encoded
}

export interface CryptoModule {
  // Ed25519 Operations (Identity & Signing)
  generateEd25519KeyPair(): Promise<KeyPair>;
  signEd25519(message: string, privateKey: string): Promise<string>;
  verifyEd25519(message: string, signature: string, publicKey: string): Promise<boolean>;

  // X25519 Operations (Key Exchange)
  generateX25519KeyPair(): Promise<KeyPair>;
  computeSharedSecret(privateKey: string, publicKey: string): Promise<string>;

  // Encryption/Decryption (AES-256-GCM)
  encrypt(plaintext: string, key: string): Promise<EncryptionResult>;
  decrypt(ciphertext: string, key: string, nonce: string): Promise<string>;

  // Key Derivation (HKDF)
  deriveKey(inputKeyMaterial: string, salt: string, info: string): Promise<string>;

  // Messaging ID
  deriveMessagingId(publicKey: string): Promise<string>;
}

if (!CipherChatCrypto) {
  throw new Error(
    'CipherChatCrypto native module is not available. ' +
    'Make sure the native module is properly linked.'
  );
}

/**
 * Native crypto module instance
 *
 * All operations return Promises and may reject with error codes:
 * - KEYGEN_FAILED: Key generation failed
 * - SIGN_FAILED: Signing operation failed
 * - VERIFY_FAILED: Verification failed
 * - ENCRYPT_FAILED: Encryption failed
 * - DECRYPT_FAILED: Decryption failed or authentication tag invalid
 * - ECDH_FAILED: Key exchange failed
 * - KDF_FAILED: Key derivation failed
 * - INVALID_KEY: Key format or length invalid
 * - INVALID_NONCE: Nonce format or length invalid
 * - INVALID_SIG: Signature format invalid
 */
export const crypto: CryptoModule = CipherChatCrypto;

// Helper functions for common operations

/**
 * Generate a random encryption key (32 bytes for AES-256)
 * Uses cryptographically secure random number generator
 */
export async function generateEncryptionKey(): Promise<string> {
  // This would use the native module's random number generator
  // For now, placeholder - should be implemented in native module
  throw new Error('Not implemented - should use native crypto RNG');
}

/**
 * Encrypt a message using a derived session key
 */
export async function encryptMessage(
  plaintext: string,
  sessionKey: string
): Promise<EncryptionResult> {
  return crypto.encrypt(plaintext, sessionKey);
}

/**
 * Decrypt a message using a derived session key
 */
export async function decryptMessage(
  ciphertext: string,
  sessionKey: string,
  nonce: string
): Promise<string> {
  return crypto.decrypt(ciphertext, sessionKey, nonce);
}
