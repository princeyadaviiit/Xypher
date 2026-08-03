import { describe, it, expect, beforeAll } from 'vitest'
import { initSodium, sodium } from './sodium'
import {
  initializeRatchetSession,
  ratchetEncrypt,
  ratchetDecrypt,
  serializeRatchetState,
  deserializeRatchetState,
  type RatchetState,
} from './doubleRatchet'

describe('Double Ratchet Protocol', () => {
  beforeAll(async () => {
    await initSodium()
  })

  describe('Session Initialization', () => {
    it('should initialize ratchet session from shared secret', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)

      expect(state.rootKey).toBeInstanceOf(Uint8Array)
      expect(state.sendingChainKey).toBeInstanceOf(Uint8Array)
      expect(state.receivingChainKey).toBeInstanceOf(Uint8Array)
      expect(state.rootKey.length).toBe(32)
      expect(state.sendingChainKey.length).toBe(32)
      expect(state.receivingChainKey.length).toBe(32)
      expect(state.sendMessageNumber).toBe(0)
      expect(state.receiveMessageNumber).toBe(0)
    })

    it('should produce same root key for same shared secret', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state1 = initializeRatchetSession(sharedSecret)
      const state2 = initializeRatchetSession(sharedSecret)

      expect(sodium.to_base64(state1.rootKey)).toBe(
        sodium.to_base64(state2.rootKey)
      )
      expect(sodium.to_base64(state1.sendingChainKey)).toBe(
        sodium.to_base64(state2.sendingChainKey)
      )
      expect(sodium.to_base64(state1.receivingChainKey)).toBe(
        sodium.to_base64(state2.receivingChainKey)
      )
    })

    it('should produce different chain keys for sender and receiver', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)

      expect(sodium.to_base64(state.sendingChainKey)).not.toBe(
        sodium.to_base64(state.receivingChainKey)
      )
    })

    it('should produce different states for different shared secrets', () => {
      const secret1 = sodium.randombytes_buf(32)
      const secret2 = sodium.randombytes_buf(32)

      const state1 = initializeRatchetSession(secret1)
      const state2 = initializeRatchetSession(secret2)

      expect(sodium.to_base64(state1.rootKey)).not.toBe(
        sodium.to_base64(state2.rootKey)
      )
    })
  })

  describe('Message Encryption', () => {
    it('should encrypt message and increment message number', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)
      const message = 'Hello, ratchet!'

      const result = ratchetEncrypt(state, message)

      expect(result.ciphertext).toBeTruthy()
      expect(result.nonce).toBeTruthy()
      expect(result.messageNumber).toBe(0)
      expect(state.sendMessageNumber).toBe(1)
    })

    it('should produce different ciphertext for same message', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)
      const message = 'Test message'

      const result1 = ratchetEncrypt(state, message)
      const result2 = ratchetEncrypt(state, message)

      expect(result1.ciphertext).not.toBe(result2.ciphertext)
      expect(result1.nonce).not.toBe(result2.nonce)
      expect(result1.messageNumber).toBe(0)
      expect(result2.messageNumber).toBe(1)
    })

    it('should advance chain key after each encryption', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)

      const chainKey1 = sodium.to_base64(state.sendingChainKey)
      ratchetEncrypt(state, 'Message 1')
      const chainKey2 = sodium.to_base64(state.sendingChainKey)
      ratchetEncrypt(state, 'Message 2')
      const chainKey3 = sodium.to_base64(state.sendingChainKey)

      expect(chainKey1).not.toBe(chainKey2)
      expect(chainKey2).not.toBe(chainKey3)
      expect(chainKey1).not.toBe(chainKey3)
    })

    it('should handle empty messages', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)

      const result = ratchetEncrypt(state, '')

      expect(result.ciphertext).toBeTruthy()
      expect(result.messageNumber).toBe(0)
    })

    it('should handle unicode messages', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)
      const message = '你好世界 🔐 Test'

      const result = ratchetEncrypt(state, message)

      expect(result.ciphertext).toBeTruthy()
      expect(result.messageNumber).toBe(0)
    })

    it('should handle large messages', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)
      const largeMessage = 'A'.repeat(100000) // 100KB

      const result = ratchetEncrypt(state, largeMessage)

      expect(result.ciphertext).toBeTruthy()
      expect(result.messageNumber).toBe(0)
    })
  })

  describe('Message Decryption', () => {
    it('should decrypt encrypted message', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap sender and receiver chain keys for symmetric session
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const originalMessage = 'Secret message'
      const encrypted = ratchetEncrypt(senderState, originalMessage)
      const decrypted = ratchetDecrypt(
        receiverState,
        encrypted.ciphertext,
        encrypted.nonce,
        encrypted.messageNumber
      )

      expect(decrypted).toBe(originalMessage)
    })

    it('should increment receive message number after decryption', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap chains
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const encrypted = ratchetEncrypt(senderState, 'Message')

      expect(receiverState.receiveMessageNumber).toBe(0)
      ratchetDecrypt(
        receiverState,
        encrypted.ciphertext,
        encrypted.nonce,
        encrypted.messageNumber
      )
      expect(receiverState.receiveMessageNumber).toBe(1)
    })

    it('should fail decryption with wrong chain key', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const wrongReceiverState = initializeRatchetSession(sodium.randombytes_buf(32))

      const encrypted = ratchetEncrypt(senderState, 'Message')

      expect(() =>
        ratchetDecrypt(
          wrongReceiverState,
          encrypted.ciphertext,
          encrypted.nonce,
          encrypted.messageNumber
        )
      ).toThrow()
    })

    it('should fail decryption with corrupted ciphertext', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap chains
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const encrypted = ratchetEncrypt(senderState, 'Message')
      const corrupted = encrypted.ciphertext.slice(0, -4) + 'AAAA'

      expect(() =>
        ratchetDecrypt(
          receiverState,
          corrupted,
          encrypted.nonce,
          encrypted.messageNumber
        )
      ).toThrow()
    })

    it('should handle multiple sequential messages', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap chains
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const messages = ['First', 'Second', 'Third', 'Fourth']
      const encrypted = messages.map((msg) => ratchetEncrypt(senderState, msg))

      const decrypted = encrypted.map((enc) =>
        ratchetDecrypt(
          receiverState,
          enc.ciphertext,
          enc.nonce,
          enc.messageNumber
        )
      )

      expect(decrypted).toEqual(messages)
    })
  })

  describe('State Serialization', () => {
    it('should serialize and deserialize ratchet state', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)

      const serialized = serializeRatchetState(state)
      const deserialized = deserializeRatchetState(serialized)

      expect(sodium.to_base64(deserialized.rootKey)).toBe(
        sodium.to_base64(state.rootKey)
      )
      expect(sodium.to_base64(deserialized.sendingChainKey)).toBe(
        sodium.to_base64(state.sendingChainKey)
      )
      expect(sodium.to_base64(deserialized.receivingChainKey)).toBe(
        sodium.to_base64(state.receivingChainKey)
      )
      expect(deserialized.sendMessageNumber).toBe(state.sendMessageNumber)
      expect(deserialized.receiveMessageNumber).toBe(state.receiveMessageNumber)
    })

    it('should preserve state after encryption and serialization', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)

      ratchetEncrypt(state, 'Message 1')
      ratchetEncrypt(state, 'Message 2')

      const serialized = serializeRatchetState(state)
      const deserialized = deserializeRatchetState(serialized)

      expect(deserialized.sendMessageNumber).toBe(2)

      // Should be able to continue encrypting with deserialized state
      const result = ratchetEncrypt(deserialized, 'Message 3')
      expect(result.messageNumber).toBe(2)
      expect(deserialized.sendMessageNumber).toBe(3)
    })

    it('should handle round-trip serialization', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state1 = initializeRatchetSession(sharedSecret)

      const serialized1 = serializeRatchetState(state1)
      const deserialized = deserializeRatchetState(serialized1)
      const serialized2 = serializeRatchetState(deserialized)

      expect(serialized1).toBe(serialized2)
    })
  })

  describe('Forward Secrecy', () => {
    it('should provide forward secrecy - old messages undecryptable after chain advances', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap chains
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const message1 = 'First message'
      const encrypted1 = ratchetEncrypt(senderState, message1)

      // Decrypt first message
      const decrypted1 = ratchetDecrypt(
        receiverState,
        encrypted1.ciphertext,
        encrypted1.nonce,
        encrypted1.messageNumber
      )
      expect(decrypted1).toBe(message1)

      // Send and decrypt several more messages
      const message2 = 'Second message'
      const encrypted2 = ratchetEncrypt(senderState, message2)
      ratchetDecrypt(
        receiverState,
        encrypted2.ciphertext,
        encrypted2.nonce,
        encrypted2.messageNumber
      )

      const message3 = 'Third message'
      const encrypted3 = ratchetEncrypt(senderState, message3)
      ratchetDecrypt(
        receiverState,
        encrypted3.ciphertext,
        encrypted3.nonce,
        encrypted3.messageNumber
      )

      // Save current receiver state
      const savedReceiverState = deserializeRatchetState(
        serializeRatchetState(receiverState)
      )

      // Now try to decrypt the first message again with the advanced state
      // This should fail because the chain key has moved forward
      expect(() =>
        ratchetDecrypt(
          savedReceiverState,
          encrypted1.ciphertext,
          encrypted1.nonce,
          encrypted1.messageNumber
        )
      ).toThrow()
    })

    it('should use unique message keys for each message', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)
      const message = 'Same message'

      // Encrypt same message multiple times
      const results = [
        ratchetEncrypt(state, message),
        ratchetEncrypt(state, message),
        ratchetEncrypt(state, message),
      ]

      // All ciphertexts should be different (different message keys)
      expect(results[0].ciphertext).not.toBe(results[1].ciphertext)
      expect(results[1].ciphertext).not.toBe(results[2].ciphertext)
      expect(results[0].ciphertext).not.toBe(results[2].ciphertext)
    })
  })

  describe('Test Vectors', () => {
    it('should produce deterministic output for known input', () => {
      // Use a known shared secret (32 zero bytes)
      const sharedSecret = new Uint8Array(32)
      const state = initializeRatchetSession(sharedSecret)

      // Root key should be SHA-256 of 32 zero bytes
      const expectedRootKeyHash = sodium.crypto_hash_sha256(sharedSecret)
      expect(sodium.to_base64(state.rootKey)).toBe(
        sodium.to_base64(expectedRootKeyHash)
      )

      // Message numbers should start at 0
      expect(state.sendMessageNumber).toBe(0)
      expect(state.receiveMessageNumber).toBe(0)
    })

    it('should maintain consistency across session restarts', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state1 = initializeRatchetSession(sharedSecret)

      // Encrypt some messages
      const messages = ['First', 'Second', 'Third']
      const encrypted = messages.map((msg) => ratchetEncrypt(state1, msg))

      // Serialize and restore state
      const serialized = serializeRatchetState(state1)
      const state2 = deserializeRatchetState(serialized)

      // Continue encrypting with restored state
      const message4 = 'Fourth'
      const encrypted4 = ratchetEncrypt(state2, message4)

      // Message number should continue from where we left off
      expect(encrypted4.messageNumber).toBe(3)
      expect(state2.sendMessageNumber).toBe(4)
    })
  })

  describe('Performance', () => {
    it('should complete encryption in <10ms', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const state = initializeRatchetSession(sharedSecret)
      const message = 'Performance test message'

      const start = Date.now()
      ratchetEncrypt(state, message)
      const duration = Date.now() - start

      expect(duration).toBeLessThan(10)
    })

    it('should complete decryption in <10ms', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap chains
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const encrypted = ratchetEncrypt(senderState, 'Performance test')

      const start = Date.now()
      ratchetDecrypt(
        receiverState,
        encrypted.ciphertext,
        encrypted.nonce,
        encrypted.messageNumber
      )
      const duration = Date.now() - start

      expect(duration).toBeLessThan(10)
    })

    it('should handle 100 sequential messages efficiently', () => {
      const sharedSecret = sodium.randombytes_buf(32)
      const senderState = initializeRatchetSession(sharedSecret)
      const receiverState = initializeRatchetSession(sharedSecret)

      // Swap chains
      const temp = receiverState.sendingChainKey
      receiverState.sendingChainKey = receiverState.receivingChainKey
      receiverState.receivingChainKey = temp

      const start = Date.now()

      for (let i = 0; i < 100; i++) {
        const encrypted = ratchetEncrypt(senderState, `Message ${i}`)
        ratchetDecrypt(
          receiverState,
          encrypted.ciphertext,
          encrypted.nonce,
          encrypted.messageNumber
        )
      }

      const duration = Date.now() - start

      // Should complete 100 round-trips in under 1 second
      expect(duration).toBeLessThan(1000)
    })
  })
})
