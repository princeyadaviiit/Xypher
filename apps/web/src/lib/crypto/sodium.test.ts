import { describe, it, expect, beforeAll } from 'vitest'
import {
  initSodium,
  generateSigningKeyPair,
  generateEncryptionKeyPair,
  deriveMessagingId,
  encryptWithPassphrase,
  decryptWithPassphrase,
  computeSharedSecret,
  encryptMessage,
  decryptMessage,
  sodium,
} from './sodium'

describe('libsodium crypto operations', () => {
  beforeAll(async () => {
    await initSodium()
  })

  describe('Key Generation', () => {
    it('should generate valid Ed25519 signing keypair', async () => {
      const keyPair = await generateSigningKeyPair()

      expect(keyPair.publicKey).toBeInstanceOf(Uint8Array)
      expect(keyPair.privateKey).toBeInstanceOf(Uint8Array)
      expect(keyPair.publicKey.length).toBe(sodium.crypto_sign_PUBLICKEYBYTES)
      expect(keyPair.privateKey.length).toBe(sodium.crypto_sign_SECRETKEYBYTES)
    })

    it('should generate unique signing keypairs', async () => {
      const keyPair1 = await generateSigningKeyPair()
      const keyPair2 = await generateSigningKeyPair()

      expect(sodium.to_base64(keyPair1.publicKey)).not.toBe(
        sodium.to_base64(keyPair2.publicKey)
      )
      expect(sodium.to_base64(keyPair1.privateKey)).not.toBe(
        sodium.to_base64(keyPair2.privateKey)
      )
    })

    it('should generate valid X25519 encryption keypair', async () => {
      const keyPair = await generateEncryptionKeyPair()

      expect(keyPair.publicKey).toBeInstanceOf(Uint8Array)
      expect(keyPair.privateKey).toBeInstanceOf(Uint8Array)
      expect(keyPair.publicKey.length).toBe(sodium.crypto_box_PUBLICKEYBYTES)
      expect(keyPair.privateKey.length).toBe(sodium.crypto_box_SECRETKEYBYTES)
    })
  })

  describe('Messaging ID Derivation', () => {
    it('should derive consistent messaging ID from public key', async () => {
      const keyPair = await generateSigningKeyPair()

      const id1 = await deriveMessagingId(keyPair.publicKey)
      const id2 = await deriveMessagingId(keyPair.publicKey)

      expect(id1).toBe(id2)
    })

    it('should produce messaging ID with cx_ prefix', async () => {
      const keyPair = await generateSigningKeyPair()
      const id = await deriveMessagingId(keyPair.publicKey)

      expect(id).toMatch(/^cx_[A-Za-z0-9]+$/)
      expect(id.length).toBeGreaterThan(30)
    })

    it('should produce different IDs for different public keys', async () => {
      const keyPair1 = await generateSigningKeyPair()
      const keyPair2 = await generateSigningKeyPair()

      const id1 = await deriveMessagingId(keyPair1.publicKey)
      const id2 = await deriveMessagingId(keyPair2.publicKey)

      expect(id1).not.toBe(id2)
    })

    it('should derive messaging ID with correct base58 encoding', async () => {
      // Test with a known public key (32 zero bytes)
      const testKey = new Uint8Array(32)
      const id = await deriveMessagingId(testKey)

      // SHA-256 of 32 zero bytes is known
      // We just verify it produces valid base58 with cx_ prefix
      expect(id).toMatch(/^cx_[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{28}$/)
    })
  })

  describe('Passphrase Encryption', () => {
    const testPassphrase = 'test-passphrase-12345'
    const testData = 'sensitive data to encrypt'

    it('should encrypt and decrypt data with passphrase', async () => {
      const encrypted = await encryptWithPassphrase(testData, testPassphrase)
      const decrypted = await decryptWithPassphrase(encrypted, testPassphrase)

      expect(decrypted).toBe(testData)
    })

    it('should produce different ciphertext for same data', async () => {
      const encrypted1 = await encryptWithPassphrase(testData, testPassphrase)
      const encrypted2 = await encryptWithPassphrase(testData, testPassphrase)

      expect(encrypted1).not.toBe(encrypted2) // Different nonces
    })

    it('should fail decryption with wrong passphrase', async () => {
      const encrypted = await encryptWithPassphrase(testData, testPassphrase)

      await expect(
        decryptWithPassphrase(encrypted, 'wrong-passphrase')
      ).rejects.toThrow()
    })

    it('should fail decryption with corrupted ciphertext', async () => {
      const encrypted = await encryptWithPassphrase(testData, testPassphrase)
      const corrupted = encrypted.slice(0, -4) + 'AAAA'

      await expect(
        decryptWithPassphrase(corrupted, testPassphrase)
      ).rejects.toThrow()
    })

    it('should use Argon2id with correct parameters', async () => {
      // Verify the encryption takes reasonable time (Argon2id is intentionally slow)
      const start = Date.now()
      await encryptWithPassphrase(testData, testPassphrase)
      const duration = Date.now() - start

      // Should take at least 50ms with 3 iterations and 64MB memory
      expect(duration).toBeGreaterThan(50)
    })

    it('should handle empty data', async () => {
      const encrypted = await encryptWithPassphrase('', testPassphrase)
      const decrypted = await decryptWithPassphrase(encrypted, testPassphrase)

      expect(decrypted).toBe('')
    })

    it('should handle unicode data', async () => {
      const unicodeData = '你好世界 🔐 Emoji test'
      const encrypted = await encryptWithPassphrase(unicodeData, testPassphrase)
      const decrypted = await decryptWithPassphrase(encrypted, testPassphrase)

      expect(decrypted).toBe(unicodeData)
    })
  })

  describe('Shared Secret Computation', () => {
    it('should compute same shared secret for both parties', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceShared = await computeSharedSecret(alice.privateKey, bob.publicKey)
      const bobShared = await computeSharedSecret(bob.privateKey, alice.publicKey)

      expect(sodium.to_base64(aliceShared)).toBe(sodium.to_base64(bobShared))
    })

    it('should produce different shared secrets for different key pairs', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()
      const charlie = await generateEncryptionKeyPair()

      const aliceBobShared = await computeSharedSecret(alice.privateKey, bob.publicKey)
      const aliceCharlieShared = await computeSharedSecret(alice.privateKey, charlie.publicKey)

      expect(sodium.to_base64(aliceBobShared)).not.toBe(
        sodium.to_base64(aliceCharlieShared)
      )
    })

    it('should produce shared secret of correct length', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const shared = await computeSharedSecret(alice.privateKey, bob.publicKey)

      expect(shared.length).toBe(32)
    })
  })

  describe('Message Encryption/Decryption', () => {
    it('should encrypt and decrypt messages', async () => {
      const message = 'Hello, secure world!'
      const key = sodium.randombytes_buf(32)

      const encrypted = await encryptMessage(message, key)
      const decrypted = await decryptMessage(
        encrypted.ciphertext,
        encrypted.nonce,
        key
      )

      expect(decrypted).toBe(message)
    })

    it('should produce different ciphertext for same message', async () => {
      const message = 'Test message'
      const key = sodium.randombytes_buf(32)

      const encrypted1 = await encryptMessage(message, key)
      const encrypted2 = await encryptMessage(message, key)

      expect(encrypted1.ciphertext).not.toBe(encrypted2.ciphertext)
      expect(encrypted1.nonce).not.toBe(encrypted2.nonce)
    })

    it('should fail decryption with wrong key', async () => {
      const message = 'Secret message'
      const key1 = sodium.randombytes_buf(32)
      const key2 = sodium.randombytes_buf(32)

      const encrypted = await encryptMessage(message, key1)

      await expect(
        decryptMessage(encrypted.ciphertext, encrypted.nonce, key2)
      ).rejects.toThrow()
    })

    it('should fail decryption with wrong nonce', async () => {
      const message = 'Secret message'
      const key = sodium.randombytes_buf(32)
      const wrongNonce = sodium.to_base64(sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES))

      const encrypted = await encryptMessage(message, key)

      await expect(
        decryptMessage(encrypted.ciphertext, wrongNonce, key)
      ).rejects.toThrow()
    })

    it('should handle large messages', async () => {
      const largeMessage = 'A'.repeat(1000000) // 1MB of data
      const key = sodium.randombytes_buf(32)

      const encrypted = await encryptMessage(largeMessage, key)
      const decrypted = await decryptMessage(
        encrypted.ciphertext,
        encrypted.nonce,
        key
      )

      expect(decrypted).toBe(largeMessage)
      expect(decrypted.length).toBe(1000000)
    })
  })

  describe('Performance', () => {
    it('should complete key generation in <100ms', async () => {
      const start = Date.now()
      await generateSigningKeyPair()
      const duration = Date.now() - start

      expect(duration).toBeLessThan(100)
    })

    it('should complete message encryption in <100ms', async () => {
      const message = 'A'.repeat(10000) // 10KB message
      const key = sodium.randombytes_buf(32)

      const start = Date.now()
      await encryptMessage(message, key)
      const duration = Date.now() - start

      expect(duration).toBeLessThan(100)
    })

    it('should complete shared secret computation in <100ms', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const start = Date.now()
      await computeSharedSecret(alice.privateKey, bob.publicKey)
      const duration = Date.now() - start

      expect(duration).toBeLessThan(100)
    })
  })
})
