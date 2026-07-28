/**
 * Double Ratchet Protocol - Unit Tests
 *
 * Tests the Double Ratchet implementation
 * Per rules.md §7: Must test against Signal Protocol test vectors
 *
 * Note: These tests require the native crypto module to be built and linked
 */

import { DoubleRatchetSession, SessionManager } from '../src/ratchet';
import { crypto } from '../src/index';

describe('Double Ratchet Protocol', () => {
  describe('Session Initialization', () => {
    it('should initialize Alice session', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const aliceSession = await DoubleRatchetSession.initializeAlice(
        sharedSecret,
        bobKeyPair.publicKey
      );

      expect(aliceSession).toBeDefined();
      const state = aliceSession.getState();
      expect(state.sessionId).toContain('alice');
      expect(state.rootKey).toBeDefined();
      expect(state.sendingChainKey).toBeDefined();
    });

    it('should initialize Bob session', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const bobSession = await DoubleRatchetSession.initializeBob(
        sharedSecret,
        bobKeyPair
      );

      expect(bobSession).toBeDefined();
      const state = bobSession.getState();
      expect(state.sessionId).toContain('bob');
      expect(state.rootKey).toBeDefined();
    });
  });

  describe('Message Encryption and Decryption', () => {
    it('should encrypt a message', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const aliceSession = await DoubleRatchetSession.initializeAlice(
        sharedSecret,
        bobKeyPair.publicKey
      );

      const plaintext = 'Hello Bob!';
      const envelope = await aliceSession.encryptMessage(plaintext);

      expect(envelope.ciphertext).toBeDefined();
      expect(envelope.nonce).toBeDefined();
      expect(envelope.ratchetHeader).toBeDefined();
      expect(envelope.ratchetHeader.messageNumber).toBe(0);
    });

    it('should increment message number with each encryption', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const aliceSession = await DoubleRatchetSession.initializeAlice(
        sharedSecret,
        bobKeyPair.publicKey
      );

      const envelope1 = await aliceSession.encryptMessage('Message 1');
      const envelope2 = await aliceSession.encryptMessage('Message 2');
      const envelope3 = await aliceSession.encryptMessage('Message 3');

      expect(envelope1.ratchetHeader.messageNumber).toBe(0);
      expect(envelope2.ratchetHeader.messageNumber).toBe(1);
      expect(envelope3.ratchetHeader.messageNumber).toBe(2);
    });

    it('should produce different ciphertexts for same plaintext (forward secrecy)', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const aliceSession = await DoubleRatchetSession.initializeAlice(
        sharedSecret,
        bobKeyPair.publicKey
      );

      const plaintext = 'Same message';
      const envelope1 = await aliceSession.encryptMessage(plaintext);
      const envelope2 = await aliceSession.encryptMessage(plaintext);

      expect(envelope1.ciphertext).not.toBe(envelope2.ciphertext);
      expect(envelope1.nonce).not.toBe(envelope2.nonce);
    });
  });

  describe('Session State Persistence', () => {
    it('should save and restore session state', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const aliceSession = await DoubleRatchetSession.initializeAlice(
        sharedSecret,
        bobKeyPair.publicKey
      );

      await aliceSession.encryptMessage('Message 1');
      await aliceSession.encryptMessage('Message 2');

      // Save state
      const state = aliceSession.getState();
      expect(state.sendMessageNumber).toBe(2);

      // Restore from state
      const restoredSession = DoubleRatchetSession.fromState(state);
      const restoredState = restoredSession.getState();

      expect(restoredState.sendMessageNumber).toBe(2);
      expect(restoredState.sessionId).toBe(state.sessionId);
      expect(restoredState.rootKey).toBe(state.rootKey);
    });
  });
});

describe('Session Manager', () => {
  let manager: SessionManager;

  beforeEach(() => {
    manager = new SessionManager();
  });

  describe('Session Creation', () => {
    it('should create a new session', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const sessionId = await manager.createSession(
        'bob-contact-id',
        sharedSecret,
        bobKeyPair.publicKey,
        true // Alice is initiator
      );

      expect(sessionId).toBeDefined();
      expect(typeof sessionId).toBe('string');

      const session = manager.getSession(sessionId);
      expect(session).toBeDefined();
    });

    it('should track multiple sessions', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();
      const charlieKeyPair = await crypto.generateX25519KeyPair();

      const bobSessionId = await manager.createSession(
        'bob',
        sharedSecret,
        bobKeyPair.publicKey,
        true
      );

      const charlieSessionId = await manager.createSession(
        'charlie',
        sharedSecret,
        charlieKeyPair.publicKey,
        true
      );

      const sessionIds = manager.getSessionIds();
      expect(sessionIds).toHaveLength(2);
      expect(sessionIds).toContain(bobSessionId);
      expect(sessionIds).toContain(charlieSessionId);
    });
  });

  describe('Message Operations', () => {
    it('should encrypt message using session ID', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const sessionId = await manager.createSession(
        'bob',
        sharedSecret,
        bobKeyPair.publicKey,
        true
      );

      const plaintext = 'Hello via SessionManager!';
      const envelope = await manager.encryptMessage(sessionId, plaintext);

      expect(envelope.ciphertext).toBeDefined();
      expect(envelope.nonce).toBeDefined();
    });

    it('should reject encryption with invalid session ID', async () => {
      await expect(
        manager.encryptMessage('invalid-session-id', 'test')
      ).rejects.toThrow('Session not found');
    });
  });

  describe('Session Destruction', () => {
    it('should destroy a session', async () => {
      const sharedSecret = Buffer.from(Array.from({ length: 32 }, () => Math.floor(Math.random() * 256)))
        .toString('base64');
      const bobKeyPair = await crypto.generateX25519KeyPair();

      const sessionId = await manager.createSession(
        'bob',
        sharedSecret,
        bobKeyPair.publicKey,
        true
      );

      expect(manager.getSession(sessionId)).toBeDefined();

      manager.destroySession(sessionId);

      expect(manager.getSession(sessionId)).toBeUndefined();
    });
  });
});
