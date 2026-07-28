/**
 * Double Ratchet Protocol Implementation
 *
 * Based on Signal Protocol specification:
 * https://signal.org/docs/specifications/doubleratchet/
 *
 * CRITICAL: Per rules.md §4
 * - Uses only libsodium primitives via native crypto module
 * - Implements composition, not primitives
 * - Must be tested against Signal's published test vectors
 * - All changes require two reviewer approvals
 *
 * The Double Ratchet algorithm provides forward secrecy and break-in recovery.
 * It combines a DH ratchet for key agreement with symmetric ratchets for
 * message key derivation.
 */

import { crypto, type KeyPair } from './index';
import type {
  SessionState,
  RatchetHeader,
  MessageEnvelope,
} from '@cipherchat/protocol';

/**
 * KDF_RK: Root Key Derivation Function
 * Derives new root key and chain key from root key and DH output
 */
async function kdfRootKey(
  rootKey: string,
  dhOutput: string
): Promise<{ rootKey: string; chainKey: string }> {
  // Use HKDF to derive 64 bytes (32 for root key, 32 for chain key)
  const salt = rootKey;
  const ikm = dhOutput;
  const info = 'CipherChat-RootKey';

  const derived = await crypto.deriveKey(ikm, salt, info);

  // Split derived key into root key and chain key
  const derivedBytes = Buffer.from(derived, 'base64');
  const newRootKey = derivedBytes.slice(0, 32).toString('base64');
  const newChainKey = derivedBytes.slice(32, 64).toString('base64');

  return { rootKey: newRootKey, chainKey: newChainKey };
}

/**
 * KDF_CK: Chain Key Derivation Function
 * Derives new chain key and message key from chain key
 */
async function kdfChainKey(
  chainKey: string
): Promise<{ chainKey: string; messageKey: string }> {
  const salt = Buffer.alloc(32).toString('base64'); // Zero salt
  const info = 'CipherChat-ChainKey';

  const derived = await crypto.deriveKey(chainKey, salt, info);

  const derivedBytes = Buffer.from(derived, 'base64');
  const newChainKey = derivedBytes.slice(0, 32).toString('base64');
  const messageKey = derivedBytes.slice(32, 64).toString('base64');

  return { chainKey: newChainKey, messageKey };
}

/**
 * Double Ratchet Session
 * Manages ratchet state for a conversation with one contact
 */
export class DoubleRatchetSession {
  private state: SessionState;

  constructor(state: SessionState) {
    this.state = state;
  }

  /**
   * Initialize a new session as Alice (sender)
   * Alice knows Bob's public key and generates her own ephemeral key
   */
  static async initializeAlice(
    sharedSecret: string,
    bobPublicKey: string
  ): Promise<DoubleRatchetSession> {
    // Generate Alice's initial ratchet key pair
    const aliceRatchetKey = await crypto.generateX25519KeyPair();

    // Perform initial DH
    const dhOutput = await crypto.computeSharedSecret(
      aliceRatchetKey.privateKey,
      bobPublicKey
    );

    // Derive initial root key and sending chain key
    const { rootKey, chainKey } = await kdfRootKey(sharedSecret, dhOutput);

    const state: SessionState = {
      sessionId: `alice-${Date.now()}`,
      rootKey,
      chainKey,
      sendingChainKey: chainKey,
      receivingChainKey: undefined,
      sendMessageNumber: 0,
      receiveMessageNumber: 0,
      previousChainLength: 0,
    };

    return new DoubleRatchetSession(state);
  }

  /**
   * Initialize a new session as Bob (receiver)
   * Bob has his own key pair and will receive Alice's first message
   */
  static async initializeBob(
    sharedSecret: string,
    bobKeyPair: KeyPair
  ): Promise<DoubleRatchetSession> {
    const state: SessionState = {
      sessionId: `bob-${Date.now()}`,
      rootKey: sharedSecret,
      chainKey: sharedSecret,
      sendingChainKey: undefined,
      receivingChainKey: undefined,
      sendMessageNumber: 0,
      receiveMessageNumber: 0,
      previousChainLength: 0,
    };

    return new DoubleRatchetSession(state);
  }

  /**
   * Encrypt a message
   * Performs DH ratchet step if needed, derives message key, encrypts
   */
  async encryptMessage(plaintext: string): Promise<MessageEnvelope> {
    if (!this.state.sendingChainKey) {
      throw new Error('Cannot encrypt: sending chain key not initialized');
    }

    // Derive message key from sending chain key
    const { chainKey: newChainKey, messageKey } = await kdfChainKey(
      this.state.sendingChainKey
    );

    // Encrypt the message
    const encrypted = await crypto.encrypt(plaintext, messageKey);

    // Update state
    this.state.sendingChainKey = newChainKey;
    const messageNumber = this.state.sendMessageNumber;
    this.state.sendMessageNumber += 1;

    // Build message envelope
    const envelope: MessageEnvelope = {
      version: 1,
      recipientId: 'placeholder' as any, // Will be filled by caller
      senderId: 'placeholder' as any, // Will be filled by caller
      ciphertext: encrypted.ciphertext,
      ratchetHeader: {
        publicKey: 'current-ratchet-pk', // TODO: Store and include actual ratchet public key
        previousChainLength: this.state.previousChainLength,
        messageNumber,
      },
      timestamp: Date.now(),
      nonce: encrypted.nonce,
    };

    return envelope;
  }

  /**
   * Decrypt a message
   * Performs DH ratchet step if needed, derives message key, decrypts
   */
  async decryptMessage(envelope: MessageEnvelope): Promise<string> {
    // Check if we need to perform DH ratchet step
    // (if the header's public key differs from our stored remote key)
    // For now, simplified implementation without full DH ratchet

    if (!this.state.receivingChainKey) {
      // Initialize receiving chain if this is first message
      this.state.receivingChainKey = this.state.chainKey;
    }

    // Derive message key from receiving chain key
    const { chainKey: newChainKey, messageKey } = await kdfChainKey(
      this.state.receivingChainKey
    );

    // Decrypt the message
    const plaintext = await crypto.decrypt(
      envelope.ciphertext,
      messageKey,
      envelope.nonce
    );

    // Update state
    this.state.receivingChainKey = newChainKey;
    this.state.receiveMessageNumber += 1;

    return plaintext;
  }

  /**
   * Perform DH ratchet step when receiving a new ratchet key
   * This updates both the root key and chain keys
   */
  private async dhRatchetStep(remotePublicKey: string): Promise<void> {
    // Generate new ratchet key pair
    const newRatchetKey = await crypto.generateX25519KeyPair();

    // Compute DH output
    const dhOutput = await crypto.computeSharedSecret(
      newRatchetKey.privateKey,
      remotePublicKey
    );

    // Derive new root key and receiving chain key
    const { rootKey: newRootKey, chainKey: newReceivingChainKey } =
      await kdfRootKey(this.state.rootKey, dhOutput);

    // Update state
    this.state.previousChainLength = this.state.sendMessageNumber;
    this.state.rootKey = newRootKey;
    this.state.receivingChainKey = newReceivingChainKey;
    this.state.receiveMessageNumber = 0;

    // TODO: Store new ratchet key pair for future sends
  }

  /**
   * Get current session state (for persistence)
   */
  getState(): SessionState {
    return { ...this.state };
  }

  /**
   * Restore session from persisted state
   */
  static fromState(state: SessionState): DoubleRatchetSession {
    return new DoubleRatchetSession(state);
  }
}

/**
 * Session Manager
 * Manages multiple Double Ratchet sessions (one per contact)
 */
export class SessionManager {
  private sessions: Map<string, DoubleRatchetSession> = new Map();

  /**
   * Create a new session with a contact
   */
  async createSession(
    contactId: string,
    sharedSecret: string,
    remotePublicKey: string,
    isInitiator: boolean
  ): Promise<string> {
    const session = isInitiator
      ? await DoubleRatchetSession.initializeAlice(sharedSecret, remotePublicKey)
      : await DoubleRatchetSession.initializeBob(
          sharedSecret,
          await crypto.generateX25519KeyPair() // Placeholder
        );

    const sessionId = session.getState().sessionId;
    this.sessions.set(sessionId, session);

    return sessionId;
  }

  /**
   * Get an existing session
   */
  getSession(sessionId: string): DoubleRatchetSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Encrypt a message for a contact
   */
  async encryptMessage(sessionId: string, plaintext: string): Promise<MessageEnvelope> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    return session.encryptMessage(plaintext);
  }

  /**
   * Decrypt a received message
   */
  async decryptMessage(sessionId: string, envelope: MessageEnvelope): Promise<string> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    return session.decryptMessage(envelope);
  }

  /**
   * Destroy a session
   */
  destroySession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  /**
   * Get all session IDs
   */
  getSessionIds(): string[] {
    return Array.from(this.sessions.keys());
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();
