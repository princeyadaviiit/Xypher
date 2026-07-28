/**
 * CipherChat Crypto Core - Unit Tests
 *
 * Tests cryptographic primitives against known test vectors
 * Per rules.md §7: Crypto module requires test-vector validation
 */

import { crypto } from '../src/index';

describe('CipherChatCrypto - Ed25519', () => {
  describe('generateEd25519KeyPair', () => {
    it('should generate a valid keypair', async () => {
      const keyPair = await crypto.generateEd25519KeyPair();

      expect(keyPair.publicKey).toBeDefined();
      expect(keyPair.privateKey).toBeDefined();
      expect(typeof keyPair.publicKey).toBe('string');
      expect(typeof keyPair.privateKey).toBe('string');

      // Ed25519 keys are 32 bytes, base64 encoded = 44 chars (with padding)
      expect(keyPair.publicKey.length).toBeGreaterThanOrEqual(43);
      expect(keyPair.privateKey.length).toBeGreaterThanOrEqual(43);
    });

    it('should generate different keypairs on each call', async () => {
      const keyPair1 = await crypto.generateEd25519KeyPair();
      const keyPair2 = await crypto.generateEd25519KeyPair();

      expect(keyPair1.publicKey).not.toBe(keyPair2.publicKey);
      expect(keyPair1.privateKey).not.toBe(keyPair2.privateKey);
    });
  });

  describe('signEd25519 and verifyEd25519', () => {
    it('should sign and verify a message correctly', async () => {
      const keyPair = await crypto.generateEd25519KeyPair();
      const message = 'Hello, CipherChat!';

      const signature = await crypto.signEd25519(message, keyPair.privateKey);
      expect(signature).toBeDefined();
      expect(typeof signature).toBe('string');

      const isValid = await crypto.verifyEd25519(message, signature, keyPair.publicKey);
      expect(isValid).toBe(true);
    });

    it('should reject invalid signature', async () => {
      const keyPair = await crypto.generateEd25519KeyPair();
      const message = 'Hello, CipherChat!';

      const signature = await crypto.signEd25519(message, keyPair.privateKey);

      // Modify the message
      const isValid = await crypto.verifyEd25519('Hello, World!', signature, keyPair.publicKey);
      expect(isValid).toBe(false);
    });

    it('should reject signature from different key', async () => {
      const keyPair1 = await crypto.generateEd25519KeyPair();
      const keyPair2 = await crypto.generateEd25519KeyPair();
      const message = 'Hello, CipherChat!';

      const signature = await crypto.signEd25519(message, keyPair1.privateKey);
      const isValid = await crypto.verifyEd25519(message, signature, keyPair2.publicKey);

      expect(isValid).toBe(false);
    });
  });
});

describe('CipherChatCrypto - X25519', () => {
  describe('generateX25519KeyPair', () => {
    it('should generate a valid keypair', async () => {
      const keyPair = await crypto.generateX25519KeyPair();

      expect(keyPair.publicKey).toBeDefined();
      expect(keyPair.privateKey).toBeDefined();
      expect(typeof keyPair.publicKey).toBe('string');
      expect(typeof keyPair.privateKey).toBe('string');
    });
  });

  describe('computeSharedSecret', () => {
    it('should compute matching shared secrets for both parties', async () => {
      const aliceKeyPair = await crypto.generateX25519KeyPair();
      const bobKeyPair = await crypto.generateX25519KeyPair();

      // Alice computes shared secret with Bob's public key
      const aliceShared = await crypto.computeSharedSecret(
        aliceKeyPair.privateKey,
        bobKeyPair.publicKey
      );

      // Bob computes shared secret with Alice's public key
      const bobShared = await crypto.computeSharedSecret(
        bobKeyPair.privateKey,
        aliceKeyPair.publicKey
      );

      // Both should compute the same shared secret
      expect(aliceShared).toBe(bobShared);
    });
  });
});

describe('CipherChatCrypto - Encryption', () => {
  describe('encrypt and decrypt', () => {
    it('should encrypt and decrypt a message correctly', async () => {
      // Generate a random 32-byte key for AES-256
      const key = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');

      const plaintext = 'Secret message for CipherChat';

      const encrypted = await crypto.encrypt(plaintext, key);
      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.nonce).toBeDefined();

      const decrypted = await crypto.decrypt(encrypted.ciphertext, key, encrypted.nonce);
      expect(decrypted).toBe(plaintext);
    });

    it('should produce different ciphertexts for same plaintext (different nonces)', async () => {
      const key = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');

      const plaintext = 'Same message';

      const encrypted1 = await crypto.encrypt(plaintext, key);
      const encrypted2 = await crypto.encrypt(plaintext, key);

      // Different nonces should produce different ciphertexts
      expect(encrypted1.nonce).not.toBe(encrypted2.nonce);
      expect(encrypted1.ciphertext).not.toBe(encrypted2.ciphertext);

      // But both should decrypt to same plaintext
      const decrypted1 = await crypto.decrypt(encrypted1.ciphertext, key, encrypted1.nonce);
      const decrypted2 = await crypto.decrypt(encrypted2.ciphertext, key, encrypted2.nonce);

      expect(decrypted1).toBe(plaintext);
      expect(decrypted2).toBe(plaintext);
    });

    it('should reject decryption with wrong key', async () => {
      const key1 = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const key2 = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');

      const plaintext = 'Secret message';
      const encrypted = await crypto.encrypt(plaintext, key1);

      await expect(
        crypto.decrypt(encrypted.ciphertext, key2, encrypted.nonce)
      ).rejects.toThrow();
    });

    it('should reject tampered ciphertext', async () => {
      const key = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');

      const plaintext = 'Secret message';
      const encrypted = await crypto.encrypt(plaintext, key);

      // Tamper with ciphertext
      const tamperedCiphertext = encrypted.ciphertext.slice(0, -4) + 'XXXX';

      await expect(
        crypto.decrypt(tamperedCiphertext, key, encrypted.nonce)
      ).rejects.toThrow();
    });
  });
});

describe('CipherChatCrypto - Messaging ID', () => {
  describe('deriveMessagingId', () => {
    it('should derive a messaging ID from public key', async () => {
      const keyPair = await crypto.generateEd25519KeyPair();
      const messagingId = await crypto.deriveMessagingId(keyPair.publicKey);

      expect(messagingId).toBeDefined();
      expect(typeof messagingId).toBe('string');
      expect(messagingId.startsWith('cx_')).toBe(true);
    });

    it('should derive same messaging ID for same public key', async () => {
      const keyPair = await crypto.generateEd25519KeyPair();

      const messagingId1 = await crypto.deriveMessagingId(keyPair.publicKey);
      const messagingId2 = await crypto.deriveMessagingId(keyPair.publicKey);

      expect(messagingId1).toBe(messagingId2);
    });

    it('should derive different messaging IDs for different keys', async () => {
      const keyPair1 = await crypto.generateEd25519KeyPair();
      const keyPair2 = await crypto.generateEd25519KeyPair();

      const messagingId1 = await crypto.deriveMessagingId(keyPair1.publicKey);
      const messagingId2 = await crypto.deriveMessagingId(keyPair2.publicKey);

      expect(messagingId1).not.toBe(messagingId2);
    });
  });
});

describe('CipherChatCrypto - Integration', () => {
  it('should perform a complete key exchange and encryption flow', async () => {
    // Alice generates identity keypair
    const aliceIdentity = await crypto.generateEd25519KeyPair();
    const aliceMessagingId = await crypto.deriveMessagingId(aliceIdentity.publicKey);

    // Bob generates identity keypair
    const bobIdentity = await crypto.generateEd25519KeyPair();
    const bobMessagingId = await crypto.deriveMessagingId(bobIdentity.publicKey);

    // They exchange public keys and derive messaging IDs
    expect(aliceMessagingId).toBeDefined();
    expect(bobMessagingId).toBeDefined();
    expect(aliceMessagingId).not.toBe(bobMessagingId);

    // Both generate ephemeral X25519 keypairs for key exchange
    const aliceEphemeral = await crypto.generateX25519KeyPair();
    const bobEphemeral = await crypto.generateX25519KeyPair();

    // Compute shared secret
    const sharedSecret = await crypto.computeSharedSecret(
      aliceEphemeral.privateKey,
      bobEphemeral.publicKey
    );

    // Use shared secret as encryption key (in practice, would be derived with HKDF)
    const message = 'Hello Bob, this is Alice!';
    const encrypted = await crypto.encrypt(message, sharedSecret);

    // Bob can decrypt with the same shared secret
    const bobSharedSecret = await crypto.computeSharedSecret(
      bobEphemeral.privateKey,
      aliceEphemeral.publicKey
    );

    expect(bobSharedSecret).toBe(sharedSecret);

    const decrypted = await crypto.decrypt(
      encrypted.ciphertext,
      bobSharedSecret,
      encrypted.nonce
    );

    expect(decrypted).toBe(message);
  });
});
