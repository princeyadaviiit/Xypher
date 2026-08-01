/**
 * Message Envelope - Protocol Layer
 * Defines the encrypted message envelope structure for CipherChat
 */

import type { MessagingID, MessageEnvelope, RatchetHeader } from './types';

/**
 * Create a message envelope for transmission
 */
export function createMessageEnvelope(
  recipientId: MessagingID,
  senderId: MessagingID,
  ciphertext: string,
  ratchetHeader: RatchetHeader,
  nonce: string
): MessageEnvelope {
  return {
    version: 1,
    recipientId,
    senderId,
    ciphertext,
    ratchetHeader,
    timestamp: Date.now(),
    nonce,
  };
}

/**
 * Validate message envelope structure
 */
export function validateEnvelope(envelope: any): envelope is MessageEnvelope {
  return (
    typeof envelope === 'object' &&
    envelope !== null &&
    typeof envelope.version === 'number' &&
    typeof envelope.recipientId === 'string' &&
    typeof envelope.senderId === 'string' &&
    typeof envelope.ciphertext === 'string' &&
    typeof envelope.timestamp === 'number' &&
    typeof envelope.nonce === 'string' &&
    typeof envelope.ratchetHeader === 'object' &&
    envelope.ratchetHeader !== null &&
    typeof envelope.ratchetHeader.publicKey === 'string' &&
    typeof envelope.ratchetHeader.previousChainLength === 'number' &&
    typeof envelope.ratchetHeader.messageNumber === 'number'
  );
}

/**
 * Serialize envelope to JSON string for transmission
 */
export function serializeEnvelope(envelope: MessageEnvelope): string {
  return JSON.stringify(envelope);
}

/**
 * Deserialize envelope from JSON string
 */
export function deserializeEnvelope(data: string): MessageEnvelope | null {
  try {
    const envelope = JSON.parse(data);
    if (validateEnvelope(envelope)) {
      return envelope;
    }
    return null;
  } catch {
    return null;
  }
}
