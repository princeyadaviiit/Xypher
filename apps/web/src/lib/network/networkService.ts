/**
 * Network Service
 *
 * High-level API for sending/receiving encrypted messages over the relay network.
 * Integrates WebSocket client with message encryption and database storage.
 */

import { getWebSocketClient, type WebSocketClient } from './websocketClient'
import { createMessageEnvelope, type MessageEnvelope, type EncryptedPayload } from './messageEnvelope'
import { db } from '../db/schema'
import { getOrCreateSession, updateSession, decryptMessageContent } from '../services/sessionService'
import { getContactById } from '../services/contactService'
import { useAuthStore } from '../../store/authStore'
import type { Message } from '../../types'

export class NetworkService {
  private wsClient: WebSocketClient | null = null
  private isInitialized = false

  /**
   * Initialize network service with user's messaging ID
   */
  async initialize(messagingId: string, relayUrl: string = 'ws://localhost:8080'): Promise<void> {
    if (this.isInitialized) {
      return
    }

    this.wsClient = getWebSocketClient({
      relayUrl,
      messagingId,
      reconnectDelay: 3000,
      maxReconnectAttempts: 10,
    })

    // Register incoming message handler
    this.wsClient.onMessage(async (envelope) => {
      await this.handleIncomingMessage(envelope)
    })

    // Connect to relay
    await this.wsClient.connect()

    this.isInitialized = true
    console.log('Network service initialized')
  }

  /**
   * Send an encrypted message over the network
   */
  async sendMessage(
    recipientMessagingId: string,
    encryptedPayload: EncryptedPayload,
    messageId: string
  ): Promise<void> {
    if (!this.wsClient) {
      throw new Error('Network service not initialized')
    }

    const { currentIdentityId } = useAuthStore.getState()
    if (!currentIdentityId) {
      throw new Error('No current identity')
    }

    // Get sender's messaging ID
    const identity = await db.identities.get(currentIdentityId)
    if (!identity) {
      throw new Error('Current identity not found')
    }

    // Create message envelope
    const envelope = createMessageEnvelope(
      identity.messagingId,
      recipientMessagingId,
      encryptedPayload,
      messageId
    )

    // Send through relay
    await this.wsClient.sendMessage(envelope)
  }

  /**
   * Handle incoming message from relay
   */
  private async handleIncomingMessage(envelope: MessageEnvelope): Promise<void> {
    console.log('Received message:', envelope.messageId)

    try {
      const { payload, from, messageId } = envelope

      // Find contact by messaging ID
      const contact = await db.contacts.where('messagingId').equals(from).first()

      if (!contact) {
        console.warn('Received message from unknown contact:', from)
        console.warn('Both parties must add each other as contacts first')
        // Cannot decrypt without contact's public key
        return
      }

      if (!contact.publicKey) {
        console.error('Contact has no public key - cannot decrypt')
        return
      }

      // Find or create conversation with this contact
      let conversation = await db.conversations
        .where('contactId')
        .equals(contact.id)
        .first()

      if (!conversation) {
        console.log('Creating conversation for existing contact:', contact.id)
        conversation = {
          id: crypto.randomUUID(),
          type: 'direct',
          contactId: contact.id,
          participants: [contact.id],
          unreadCount: 0,
          createdAt: Date.now(),
        }
        await db.conversations.add(conversation)
      }

      // Get current user's private key and identity
      const { privateKey, currentIdentityId } = useAuthStore.getState()
      if (!privateKey || !currentIdentityId) {
        console.error('Cannot decrypt message - user not unlocked')
        return
      }

      const currentIdentity = await db.identities.get(currentIdentityId)
      if (!currentIdentity) {
        console.error('Current identity not found')
        return
      }

      // Get or create session with sender
      const { sessionId, ratchetState } = await getOrCreateSession(
        privateKey,
        currentIdentity.publicKey,
        contact.publicKey,
        contact.id
      )

      // Decrypt message content
      const plaintextContent = await decryptMessageContent(
        ratchetState,
        payload.content,
        payload.nonce,
        payload.messageNumber
      )

      // Update session
      await updateSession(sessionId, ratchetState)

      // Store decrypted message in database
      const message: Message = {
        id: messageId,
        conversationId: conversation.id,
        senderId: contact.messagingId, // Use messaging ID as sender identifier
        content: plaintextContent,
        nonce: payload.nonce,
        messageNumber: payload.messageNumber,
        type: payload.contentType,
        status: 'delivered',
        reactions: [],
        createdAt: envelope.timestamp,
        deliveredAt: Date.now(),
      }

      await db.messages.add(message)

      // Update conversation
      await db.conversations.update(conversation.id, {
        lastMessage: message,
        lastMessageAt: message.createdAt,
        unreadCount: (conversation.unreadCount || 0) + 1,
      })

      console.log('Message received and stored:', messageId)
    } catch (error) {
      console.error('Failed to handle incoming message:', error)
    }
  }

  /**
   * Get connection state
   */
  getConnectionState() {
    return this.wsClient?.getState() || 'disconnected'
  }

  /**
   * Get number of queued messages
   */
  getQueuedMessageCount(): number {
    return this.wsClient?.getQueuedMessageCount() || 0
  }

  /**
   * Disconnect from relay
   */
  disconnect(): void {
    if (this.wsClient) {
      this.wsClient.disconnect()
      this.isInitialized = false
    }
  }
}

// Singleton instance
let networkServiceInstance: NetworkService | null = null

/**
 * Get or create the network service singleton
 */
export function getNetworkService(): NetworkService {
  if (!networkServiceInstance) {
    networkServiceInstance = new NetworkService()
  }
  return networkServiceInstance
}

/**
 * Reset network service (for logout)
 */
export function resetNetworkService(): void {
  if (networkServiceInstance) {
    networkServiceInstance.disconnect()
    networkServiceInstance = null
  }
}
