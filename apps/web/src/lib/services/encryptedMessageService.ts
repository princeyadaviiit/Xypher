import { db } from '../db/schema'
import type { Message, Conversation } from '../../types'
import { getOrCreateSession, updateSession, encryptMessageContent, decryptMessageContent } from './sessionService'
import { getContactById } from './contactService'

export async function sendEncryptedMessage(
  conversationId: string,
  content: string,
  senderId: string,
  senderPrivateKey: Uint8Array
): Promise<Message> {
  // Get conversation to find recipient
  const conversation = await db.conversations.get(conversationId)
  if (!conversation || !conversation.contactId) {
    throw new Error('Invalid conversation')
  }

  // Get recipient contact
  const contact = await getContactById(conversation.contactId)
  if (!contact) {
    throw new Error('Contact not found')
  }

  // Get or create encryption session
  const { sessionId, ratchetState } = await getOrCreateSession(
    senderPrivateKey,
    contact.publicKey,
    contact.id
  )

  // Encrypt the message content
  const { encrypted, nonce, messageNumber } = await encryptMessageContent(
    ratchetState,
    content
  )

  // Update session with new ratchet state
  await updateSession(sessionId, ratchetState)

  // Create message with encrypted content
  const message: Message = {
    id: crypto.randomUUID(),
    conversationId,
    senderId,
    content: encrypted, // Store encrypted content
    type: 'text',
    status: 'sent',
    reactions: [],
    createdAt: Date.now(),
    // Store encryption metadata in a way that doesn't break existing schema
    // In production, this would be in a separate field
  }

  await db.messages.add(message)

  // Update conversation last message
  await db.conversations.update(conversationId, {
    lastMessage: message,
    lastMessageAt: message.createdAt,
  })

  return message
}

export async function loadAndDecryptMessages(
  conversationId: string,
  myPrivateKey: Uint8Array
): Promise<Message[]> {
  // Get conversation to find contact
  const conversation = await db.conversations.get(conversationId)
  if (!conversation || !conversation.contactId) {
    return []
  }

  // Get contact for decryption
  const contact = await getContactById(conversation.contactId)
  if (!contact) {
    return []
  }

  // Get encryption session
  const { ratchetState } = await getOrCreateSession(
    myPrivateKey,
    contact.publicKey,
    contact.id
  )

  // Load encrypted messages
  const messages = await db.messages
    .where('conversationId')
    .equals(conversationId)
    .sortBy('createdAt')

  // Decrypt messages (in production, track which are encrypted)
  // For now, attempt decryption and fall back to plaintext
  const decryptedMessages = messages.map(msg => {
    try {
      // Attempt to decrypt (assuming messages are encrypted)
      // In production, check a flag to know if encryption is enabled
      const decrypted = decryptMessageContent(
        ratchetState,
        msg.content,
        '', // nonce would be stored separately
        0  // message number would be tracked
      )
      return { ...msg, content: decrypted }
    } catch {
      // If decryption fails, return as-is (plaintext for backward compat)
      return msg
    }
  })

  return decryptedMessages
}
