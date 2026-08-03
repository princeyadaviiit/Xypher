/**
 * Message Envelope Protocol
 *
 * Defines the wire format for messages sent through the relay network.
 * All content is already E2E encrypted before being placed in the envelope.
 */

export interface MessageEnvelope {
  // Protocol version for future compatibility
  version: 1

  // Sender's messaging ID (public, needed for routing replies)
  from: string

  // Recipient's messaging ID (used by relay for routing)
  to: string

  // Message type for relay handling
  type: 'message' | 'receipt' | 'typing'

  // Encrypted payload (already encrypted by Double Ratchet)
  payload: EncryptedPayload

  // Envelope metadata (NOT encrypted - used by relay)
  timestamp: number
  messageId: string
}

export interface EncryptedPayload {
  // Encrypted message content (base64)
  content: string

  // Encryption nonce (base64)
  nonce: string

  // Ratchet message number for recipient to decrypt
  messageNumber: number

  // Message type (text, image, file, audio)
  contentType: 'text' | 'image' | 'file' | 'audio'

  // Reply metadata (if this is a reply)
  replyToId?: string
}

export interface DeliveryReceipt {
  messageId: string
  status: 'delivered' | 'read'
  timestamp: number
}

export interface TypingIndicator {
  isTyping: boolean
  timestamp: number
}

// Client -> Server control messages
export interface ClientMessage {
  type: 'authenticate' | 'subscribe' | 'unsubscribe'
  messagingId: string
  timestamp: number
}

// Server -> Client control messages
export interface ServerMessage {
  type: 'authenticated' | 'subscribed' | 'error' | 'queued_messages'
  messagingId?: string
  error?: string
  queuedCount?: number
  timestamp: number
}

// Union type for all messages on the wire
export type WireMessage = MessageEnvelope | ClientMessage | ServerMessage

/**
 * Validates a message envelope structure
 */
export function isValidEnvelope(data: unknown): data is MessageEnvelope {
  const envelope = data as MessageEnvelope
  return (
    envelope.version === 1 &&
    typeof envelope.from === 'string' &&
    typeof envelope.to === 'string' &&
    ['message', 'receipt', 'typing'].includes(envelope.type) &&
    typeof envelope.payload === 'object' &&
    typeof envelope.timestamp === 'number' &&
    typeof envelope.messageId === 'string'
  )
}

/**
 * Creates a message envelope for network transmission
 */
export function createMessageEnvelope(
  from: string,
  to: string,
  payload: EncryptedPayload,
  messageId: string
): MessageEnvelope {
  return {
    version: 1,
    from,
    to,
    type: 'message',
    payload,
    timestamp: Date.now(),
    messageId,
  }
}
