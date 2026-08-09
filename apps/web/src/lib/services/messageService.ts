import { db } from '../db/schema'
import type { Message, Conversation } from '../../types'
import { getOrCreateSession, updateSession, encryptMessageContent } from './sessionService'
import { useAuthStore } from '../../store/authStore'
import { getContactById } from './contactService'
import { getNetworkService } from '../network/networkService'
import type { EncryptedPayload } from '../network/messageEnvelope'

export async function sendMessage(
  conversationId: string,
  plaintextContent: string,
  senderId: string
): Promise<Message> {
  // Get conversation to find contact
  const conversation = await db.conversations.get(conversationId)
  if (!conversation || !conversation.contactId) {
    throw new Error('Invalid conversation')
  }

  // Get contact to access their public key
  const contact = await getContactById(conversation.contactId)
  if (!contact) {
    throw new Error('Contact not found')
  }

  // Get current user's private key and public key from memory
  const { privateKey, currentIdentityId } = useAuthStore.getState()
  if (!privateKey || !currentIdentityId) {
    throw new Error('User not unlocked - private key not available')
  }

  // Get current identity to access public key
  const currentIdentity = await db.identities.get(currentIdentityId)
  if (!currentIdentity) {
    throw new Error('Current identity not found')
  }

  // Get or create encryption session with this contact
  const { sessionId, ratchetState } = await getOrCreateSession(
    privateKey,
    currentIdentity.publicKey,
    contact.publicKey,
    contact.id
  )

  // Encrypt the message content using Double Ratchet
  const { encrypted, nonce, messageNumber } = await encryptMessageContent(
    ratchetState,
    plaintextContent
  )

  // Update session with new ratchet state
  await updateSession(sessionId, ratchetState)

  const messageId = crypto.randomUUID()

  const message: Message = {
    id: messageId,
    conversationId,
    senderId,
    content: plaintextContent, // Store plaintext for sent messages (no need to decrypt later)
    nonce, // Nonce for decryption (unused for sent messages)
    messageNumber, // Ratchet message number
    type: 'text',
    status: 'sending',
    reactions: [],
    createdAt: Date.now(),
  }

  await db.messages.add(message)

  // Update conversation last message
  await db.conversations.update(conversationId, {
    lastMessage: message,
    lastMessageAt: message.createdAt,
  })

  // Send over network
  try {
    const networkService = getNetworkService()

    const encryptedPayload: EncryptedPayload = {
      content: encrypted,
      nonce,
      messageNumber,
      contentType: 'text',
    }

    await networkService.sendMessage(
      contact.messagingId,
      encryptedPayload,
      messageId
    )

    // Update status to sent
    await db.messages.update(messageId, { status: 'sent' })
  } catch (error) {
    console.error('Failed to send message over network:', error)
    // Update status to failed
    await db.messages.update(messageId, { status: 'failed' })
    throw error
  }

  return message
}

export async function getMessagesByConversation(
  conversationId: string
): Promise<Message[]> {
  const encryptedMessages = await db.messages
    .where('conversationId')
    .equals(conversationId)
    .sortBy('createdAt')

  // Decrypt messages before returning
  const decryptedMessages = await Promise.all(
    encryptedMessages.map(async (msg) => await decryptMessage(msg))
  )

  return decryptedMessages
}

async function decryptMessage(encryptedMessage: Message): Promise<Message> {
  // Get current user's identity
  const { currentIdentityId } = useAuthStore.getState()

  // Skip decryption for our own sent messages (already stored as plaintext)
  if (encryptedMessage.senderId === currentIdentityId) {
    return encryptedMessage
  }

  // CRITICAL FIX: Skip if already decrypted (content doesn't look like base64)
  // Base64 is alphanumeric + / + = and typically long with no spaces
  if (encryptedMessage.content && !encryptedMessage.content.includes('[Decryption failed]')) {
    // Check if content looks like base64 (encrypted) or plaintext (already decrypted)
    const looksLikeBase64 = /^[A-Za-z0-9+/]+=*$/.test(encryptedMessage.content) &&
                            encryptedMessage.content.length > 20

    if (!looksLikeBase64) {
      // Already plaintext - don't decrypt again!
      console.log('[Decrypt] Message already decrypted, skipping')
      return encryptedMessage
    }
  }

  // Get conversation to find contact
  const conversation = await db.conversations.get(encryptedMessage.conversationId)
  if (!conversation || !conversation.contactId) {
    // If no contact (shouldn't happen), return message as-is (will show encrypted content)
    return encryptedMessage
  }

  // Get contact
  const contact = await getContactById(conversation.contactId)
  if (!contact) {
    return encryptedMessage
  }

  // Get current user's private key and identity
  const { privateKey } = useAuthStore.getState()
  if (!privateKey || !currentIdentityId) {
    // User locked - can't decrypt
    return encryptedMessage
  }

  // Get current identity for public key
  const currentIdentity = await db.identities.get(currentIdentityId)
  if (!currentIdentity) {
    return encryptedMessage
  }

  console.log('[Decrypt] Attempting to decrypt message:', encryptedMessage.id)

  try {
    // Get session with proper role determination
    const { sessionId, ratchetState } = await getOrCreateSession(
      privateKey,
      currentIdentity.publicKey,
      contact.publicKey,
      contact.id
    )

    // Decrypt content
    const { decryptMessageContent } = await import('./sessionService')
    const plaintextContent = await decryptMessageContent(
      ratchetState,
      encryptedMessage.content,
      encryptedMessage.nonce,
      encryptedMessage.messageNumber
    )

    // Update session with new ratchet state
    await updateSession(sessionId, ratchetState)

    // CRITICAL: Update the message in DB with plaintext so we don't decrypt again
    await db.messages.update(encryptedMessage.id, {
      content: plaintextContent
    })

    console.log('[Decrypt] Message decrypted successfully')

    // Return message with decrypted content
    return {
      ...encryptedMessage,
      content: plaintextContent,
    }
  } catch (error) {
    console.error('Failed to decrypt message:', error)
    // Return encrypted message with error indicator
    return {
      ...encryptedMessage,
      content: '[Decryption failed]',
    }
  }
}

export async function getAllConversations(): Promise<Conversation[]> {
  return await db.conversations.orderBy('lastMessageAt').reverse().toArray()
}

export async function getConversationById(
  id: string
): Promise<Conversation | undefined> {
  return await db.conversations.get(id)
}

export async function markMessagesAsRead(conversationId: string): Promise<void> {
  const messages = await db.messages
    .where('conversationId')
    .equals(conversationId)
    .toArray()
  
  for (const message of messages) {
    if (message.status !== 'read') {
      await db.messages.update(message.id, {
        status: 'read',
        readAt: Date.now(),
      })
    }
  }
  
  await db.conversations.update(conversationId, { unreadCount: 0 })
}
