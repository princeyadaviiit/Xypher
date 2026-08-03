import { db } from '../db/schema'
import type { Contact, Conversation } from '../../types'

export async function addContact(
  messagingId: string,
  publicKey: string,
  displayName?: string
): Promise<Contact> {
  // Check if contact already exists
  const existing = await db.contacts.where('messagingId').equals(messagingId).first()
  if (existing) {
    throw new Error('Contact already exists')
  }

  const contact: Contact = {
    id: crypto.randomUUID(),
    messagingId,
    publicKey,
    displayName,
    isBlocked: false,
    createdAt: Date.now(),
  }

  await db.contacts.add(contact)

  // Create a direct conversation with this contact
  await createConversation(contact.id)

  return contact
}

export async function getAllContacts(): Promise<Contact[]> {
  return await db.contacts.orderBy('createdAt').reverse().toArray()
}

export async function getContactById(id: string): Promise<Contact | undefined> {
  return await db.contacts.get(id)
}

export async function deleteContact(id: string): Promise<void> {
  await db.contacts.delete(id)
}

async function createConversation(contactId: string): Promise<Conversation> {
  const conversation: Conversation = {
    id: crypto.randomUUID(),
    type: 'direct',
    contactId,
    participants: [contactId],
    unreadCount: 0,
    createdAt: Date.now(),
  }
  
  await db.conversations.add(conversation)
  return conversation
}

export async function getConversationByContactId(
  contactId: string
): Promise<Conversation | undefined> {
  return await db.conversations.where('contactId').equals(contactId).first()
}
