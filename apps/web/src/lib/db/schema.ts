import Dexie, { Table } from 'dexie'
import type { Identity, Contact, Conversation, Message, Session } from '../../types'

export class CipherChatDB extends Dexie {
  identities!: Table<Identity>
  contacts!: Table<Contact>
  conversations!: Table<Conversation>
  messages!: Table<Message>
  sessions!: Table<Session>

  constructor() {
    super('CipherChatDB')

    // Version 1: Initial schema
    this.version(1).stores({
      identities: 'id, messagingId, createdAt',
      contacts: 'id, messagingId, displayName, createdAt',
      conversations: 'id, type, lastMessageAt, createdAt, *participants',
      messages: 'id, conversationId, senderId, createdAt, status',
      sessions: 'id, contactId, deviceId, lastUsedAt',
    })

    // Version 2: Add encryption fields to messages
    this.version(2).stores({
      identities: 'id, messagingId, createdAt',
      contacts: 'id, messagingId, displayName, createdAt',
      conversations: 'id, type, lastMessageAt, createdAt, *participants',
      messages: 'id, conversationId, senderId, createdAt, status, messageNumber',
      sessions: 'id, contactId, deviceId, lastUsedAt',
    }).upgrade(async (tx) => {
      // Clear all existing messages on upgrade since we're adding encryption
      // In production, you'd migrate data, but for development we can start fresh
      await tx.table('messages').clear()
      await tx.table('sessions').clear()
      console.log('Database upgraded to v2: Messages now encrypted')
    })

    // Version 3: Add contactId index to conversations
    this.version(3).stores({
      identities: 'id, messagingId, createdAt',
      contacts: 'id, messagingId, displayName, createdAt',
      conversations: 'id, contactId, type, lastMessageAt, createdAt, *participants',
      messages: 'id, conversationId, senderId, createdAt, status, messageNumber',
      sessions: 'id, contactId, deviceId, lastUsedAt',
    }).upgrade(async (tx) => {
      console.log('Database upgraded to v3: Added contactId index to conversations')
    })
  }
}

export const db = new CipherChatDB()
