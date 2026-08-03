import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { db } from '../db/schema'
import {
  getOrCreateSession,
  updateSession,
  encryptMessageContent,
  decryptMessageContent,
} from './sessionService'
import { generateEncryptionKeyPair, initSodium, sodium } from '../crypto/sodium'
import { deserializeRatchetState } from '../crypto/doubleRatchet'

describe('Session Service Integration', () => {
  beforeEach(async () => {
    await initSodium()
    // Clear database before each test
    await db.sessions.clear()
    await db.contacts.clear()
  })

  afterEach(async () => {
    // Clean up after tests
    await db.sessions.clear()
    await db.contacts.clear()
  })

  describe('Session Creation', () => {
    it('should create new session for contact', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()
      const contactId = 'contact-123'

      const result = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        contactId
      )

      expect(result.sessionId).toBeTruthy()
      expect(result.ratchetState).toBeTruthy()
      expect(result.ratchetState.sendMessageNumber).toBe(0)
      expect(result.ratchetState.receiveMessageNumber).toBe(0)

      // Verify session stored in database
      const stored = await db.sessions.get(result.sessionId)
      expect(stored).toBeTruthy()
      expect(stored?.contactId).toBe(contactId)
    })

    it('should retrieve existing session for contact', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()
      const contactId = 'contact-456'

      // Create session
      const result1 = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        contactId
      )

      // Retrieve same session
      const result2 = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        contactId
      )

      expect(result1.sessionId).toBe(result2.sessionId)
    })

    it('should compute matching shared secrets for both parties', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      const bobSession = await getOrCreateSession(
        bob.privateKey,
        sodium.to_base64(alice.publicKey),
        'bob-to-alice'
      )

      // Root keys should match (derived from same shared secret)
      expect(sodium.to_base64(aliceSession.ratchetState.rootKey)).toBe(
        sodium.to_base64(bobSession.ratchetState.rootKey)
      )
    })
  })

  describe('Session Updates', () => {
    it('should update session ratchet state', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()
      const contactId = 'contact-789'

      const { sessionId, ratchetState } = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        contactId
      )

      // Modify ratchet state
      ratchetState.sendMessageNumber = 5

      await updateSession(sessionId, ratchetState)

      // Retrieve and verify
      const stored = await db.sessions.get(sessionId)
      expect(stored).toBeTruthy()

      const restoredState = deserializeRatchetState(stored!.ratchetState)
      expect(restoredState.sendMessageNumber).toBe(5)
    })

    it('should update lastUsedAt timestamp', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()
      const contactId = 'contact-abc'

      const { sessionId, ratchetState } = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        contactId
      )

      const stored1 = await db.sessions.get(sessionId)
      const timestamp1 = stored1!.lastUsedAt

      // Wait a bit
      await new Promise((resolve) => setTimeout(resolve, 10))

      await updateSession(sessionId, ratchetState)

      const stored2 = await db.sessions.get(sessionId)
      const timestamp2 = stored2!.lastUsedAt

      expect(timestamp2).toBeGreaterThan(timestamp1)
    })
  })

  describe('End-to-End Message Encryption', () => {
    it('should encrypt and decrypt message between two parties', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      // Alice creates session with Bob
      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      // Bob creates session with Alice
      const bobSession = await getOrCreateSession(
        bob.privateKey,
        sodium.to_base64(alice.publicKey),
        'bob-to-alice'
      )

      // Swap Bob's chains to match Alice's perspective
      const temp = bobSession.ratchetState.sendingChainKey
      bobSession.ratchetState.sendingChainKey = bobSession.ratchetState.receivingChainKey
      bobSession.ratchetState.receivingChainKey = temp

      const message = 'Hello from Alice to Bob!'

      // Alice encrypts
      const encrypted = await encryptMessageContent(
        aliceSession.ratchetState,
        message
      )

      // Bob decrypts
      const decrypted = await decryptMessageContent(
        bobSession.ratchetState,
        encrypted.encrypted,
        encrypted.nonce,
        encrypted.messageNumber
      )

      expect(decrypted).toBe(message)
    })

    it('should handle bidirectional messaging', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      const bobSession = await getOrCreateSession(
        bob.privateKey,
        sodium.to_base64(alice.publicKey),
        'bob-to-alice'
      )

      // Swap chains for symmetric session
      const temp = bobSession.ratchetState.sendingChainKey
      bobSession.ratchetState.sendingChainKey = bobSession.ratchetState.receivingChainKey
      bobSession.ratchetState.receivingChainKey = temp

      // Alice → Bob
      const aliceMsg = 'Hello Bob'
      const aliceEncrypted = await encryptMessageContent(
        aliceSession.ratchetState,
        aliceMsg
      )
      const aliceDecrypted = await decryptMessageContent(
        bobSession.ratchetState,
        aliceEncrypted.encrypted,
        aliceEncrypted.nonce,
        aliceEncrypted.messageNumber
      )
      expect(aliceDecrypted).toBe(aliceMsg)

      // Bob → Alice (using opposite chains)
      const bobMsg = 'Hi Alice'
      const bobEncrypted = await encryptMessageContent(
        bobSession.ratchetState,
        bobMsg
      )
      const bobDecrypted = await decryptMessageContent(
        aliceSession.ratchetState,
        bobEncrypted.encrypted,
        bobEncrypted.nonce,
        bobEncrypted.messageNumber
      )
      expect(bobDecrypted).toBe(bobMsg)
    })

    it('should handle multiple sequential messages', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      const bobSession = await getOrCreateSession(
        bob.privateKey,
        sodium.to_base64(alice.publicKey),
        'bob-to-alice'
      )

      // Swap chains
      const temp = bobSession.ratchetState.sendingChainKey
      bobSession.ratchetState.sendingChainKey = bobSession.ratchetState.receivingChainKey
      bobSession.ratchetState.receivingChainKey = temp

      const messages = [
        'First message',
        'Second message',
        'Third message',
        'Fourth message',
      ]

      for (const message of messages) {
        const encrypted = await encryptMessageContent(
          aliceSession.ratchetState,
          message
        )

        const decrypted = await decryptMessageContent(
          bobSession.ratchetState,
          encrypted.encrypted,
          encrypted.nonce,
          encrypted.messageNumber
        )

        expect(decrypted).toBe(message)
      }

      // Verify message numbers advanced
      expect(aliceSession.ratchetState.sendMessageNumber).toBe(4)
      expect(bobSession.ratchetState.receiveMessageNumber).toBe(4)
    })

    it('should persist session state across updates', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const { sessionId, ratchetState } = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      // Encrypt several messages
      const messages = ['One', 'Two', 'Three']
      for (const msg of messages) {
        await encryptMessageContent(ratchetState, msg)
      }

      // Update session
      await updateSession(sessionId, ratchetState)

      // Retrieve session from database
      const retrieved = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      // Should have same session ID and advanced message number
      expect(retrieved.sessionId).toBe(sessionId)
      expect(retrieved.ratchetState.sendMessageNumber).toBe(3)
    })
  })

  describe('Security Properties', () => {
    it('should provide forward secrecy', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      const bobSession = await getOrCreateSession(
        bob.privateKey,
        sodium.to_base64(alice.publicKey),
        'bob-to-alice'
      )

      // Swap chains
      const temp = bobSession.ratchetState.sendingChainKey
      bobSession.ratchetState.sendingChainKey = bobSession.ratchetState.receivingChainKey
      bobSession.ratchetState.receivingChainKey = temp

      // Encrypt first message
      const msg1 = 'First message'
      const enc1 = await encryptMessageContent(aliceSession.ratchetState, msg1)
      await decryptMessageContent(
        bobSession.ratchetState,
        enc1.encrypted,
        enc1.nonce,
        enc1.messageNumber
      )

      // Encrypt and decrypt more messages to advance chain
      for (let i = 0; i < 5; i++) {
        const msg = `Message ${i + 2}`
        const enc = await encryptMessageContent(aliceSession.ratchetState, msg)
        await decryptMessageContent(
          bobSession.ratchetState,
          enc.encrypted,
          enc.nonce,
          enc.messageNumber
        )
      }

      // Try to decrypt first message again with advanced state
      // This should fail due to forward secrecy
      await expect(
        decryptMessageContent(
          bobSession.ratchetState,
          enc1.encrypted,
          enc1.nonce,
          enc1.messageNumber
        )
      ).rejects.toThrow()
    })

    it('should use unique keys for each message', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      const message = 'Same message content'

      // Encrypt same message multiple times
      const enc1 = await encryptMessageContent(aliceSession.ratchetState, message)
      const enc2 = await encryptMessageContent(aliceSession.ratchetState, message)
      const enc3 = await encryptMessageContent(aliceSession.ratchetState, message)

      // All ciphertexts should be different
      expect(enc1.encrypted).not.toBe(enc2.encrypted)
      expect(enc2.encrypted).not.toBe(enc3.encrypted)
      expect(enc1.encrypted).not.toBe(enc3.encrypted)

      // Message numbers should increment
      expect(enc1.messageNumber).toBe(0)
      expect(enc2.messageNumber).toBe(1)
      expect(enc3.messageNumber).toBe(2)
    })

    it('should fail decryption with wrong contact key', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()
      const eve = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-to-bob'
      )

      // Eve creates session with Alice using her own key
      const eveSession = await getOrCreateSession(
        eve.privateKey,
        sodium.to_base64(alice.publicKey),
        'eve-to-alice'
      )

      const message = 'Secret message'
      const encrypted = await encryptMessageContent(
        aliceSession.ratchetState,
        message
      )

      // Eve tries to decrypt Alice's message to Bob
      await expect(
        decryptMessageContent(
          eveSession.ratchetState,
          encrypted.encrypted,
          encrypted.nonce,
          encrypted.messageNumber
        )
      ).rejects.toThrow()
    })
  })

  describe('Performance', () => {
    it('should complete session creation in <100ms', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const start = Date.now()
      await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'perf-test'
      )
      const duration = Date.now() - start

      expect(duration).toBeLessThan(100)
    })

    it('should handle 50 messages in <500ms', async () => {
      const alice = await generateEncryptionKeyPair()
      const bob = await generateEncryptionKeyPair()

      const aliceSession = await getOrCreateSession(
        alice.privateKey,
        sodium.to_base64(bob.publicKey),
        'alice-perf'
      )

      const bobSession = await getOrCreateSession(
        bob.privateKey,
        sodium.to_base64(alice.publicKey),
        'bob-perf'
      )

      // Swap chains
      const temp = bobSession.ratchetState.sendingChainKey
      bobSession.ratchetState.sendingChainKey = bobSession.ratchetState.receivingChainKey
      bobSession.ratchetState.receivingChainKey = temp

      const start = Date.now()

      for (let i = 0; i < 50; i++) {
        const encrypted = await encryptMessageContent(
          aliceSession.ratchetState,
          `Message ${i}`
        )
        await decryptMessageContent(
          bobSession.ratchetState,
          encrypted.encrypted,
          encrypted.nonce,
          encrypted.messageNumber
        )
      }

      const duration = Date.now() - start

      expect(duration).toBeLessThan(500)
    })
  })
})
