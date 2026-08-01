/**
 * Message Envelope Protocol
 *
 * Defines the wire format for encrypted messages between clients
 * Per Architecture.md §3 and TRD.md §6
 */

import type { MessagingID, MessageEnvelope, RatchetHeader } from './types';

/**
 * Serialize a message envelope for transmission
 * Output: JSON string ready to send over WebSocket
 */
export function serializeEnvelope(envelope: MessageEnvelope): string {
  return JSON.stringify(envelope);
}

/**
 * Deserialize a received message envelope
 * Input: JSON string from WebSocket
 * Output: Parsed MessageEnvelope
 */
export function deserializeEnvelope(data: string): MessageEnvelope {
  const parsed = JSON.parse(data);

  // Validate envelope structure
  if (!isValidEnvelope(parsed)) {
    throw new Error('Invalid message envelope format');
  }

  return parsed as MessageEnvelope;
}

/**
 * Validate envelope structure
 */
function isValidEnvelope(obj: any): boolean {
  return (
    obj &&
    typeof obj.version === 'number' &&
    typeof obj.recipientId === 'string' &&
    typeof obj.senderId === 'string' &&
    typeof obj.ciphertext === 'string' &&
    typeof obj.nonce === 'string' &&
    typeof obj.timestamp === 'number' &&
    obj.ratchetHeader &&
    typeof obj.ratchetHeader.publicKey === 'string' &&
    typeof obj.ratchetHeader.messageNumber === 'number'
  );
}

/**
 * Create a message envelope
 * Used by clients to wrap encrypted content before sending
 */
export function createEnvelope(
  senderId: MessagingID,
  recipientId: MessagingID,
  ciphertext: string,
  nonce: string,
  ratchetHeader: RatchetHeader
): MessageEnvelope {
  return {
    version: 1,
    senderId,
    recipientId,
    ciphertext,
    nonce,
    ratchetHeader,
    timestamp: Date.now(),
  };
}

/**
 * Relay Protocol Messages
 * Messages sent between client and relay server
 */

export type RelayMessage =
  | SubscribeMessage
  | PublishMessage
  | DeliveryConfirmation
  | ErrorMessage;

export interface SubscribeMessage {
  type: 'subscribe';
  messagingId: MessagingID;
}

export interface PublishMessage {
  type: 'publish';
  envelope: MessageEnvelope;
}

export interface DeliveryConfirmation {
  type: 'delivered';
  envelopeId: string; // Hash of envelope for deduplication
}

export interface ErrorMessage {
  type: 'error';
  code: string;
  message: string;
}

/**
 * Serialize relay message
 */
export function serializeRelayMessage(message: RelayMessage): string {
  return JSON.stringify(message);
}

/**
 * Deserialize relay message
 */
export function deserializeRelayMessage(data: string): RelayMessage {
  return JSON.parse(data) as RelayMessage;
}
