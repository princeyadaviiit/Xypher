export interface Identity {
  id: string
  publicKey: string
  encryptedPrivateKey: string
  messagingId: string
  createdAt: number
}

export interface Contact {
  id: string
  messagingId: string
  publicKey: string
  displayName?: string
  username?: string
  isBlocked: boolean
  createdAt: number
  lastSeenAt?: number
}

export interface Conversation {
  id: string
  type: 'direct' | 'group'
  contactId?: string
  participants: string[]
  lastMessage?: Message
  lastMessageAt?: number
  unreadCount: number
  createdAt: number
}

export interface Message {
  id: string
  conversationId: string
  senderId: string
  content: string // Encrypted content (base64)
  nonce: string // Encryption nonce (base64)
  messageNumber: number // Ratchet message number for this message
  type: 'text' | 'image' | 'file' | 'audio'
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed'
  replyToId?: string
  reactions: Reaction[]
  createdAt: number
  deliveredAt?: number
  readAt?: number
}

export interface Reaction {
  userId: string
  emoji: string
  createdAt: number
}

export interface Session {
  id: string
  contactId: string
  deviceId: string
  ratchetState: string
  createdAt: number
  lastUsedAt: number
}

export interface RatchetState {
  rootKey: string
  chainKey: string
  sendingChainKey: string
  receivingChainKey: string
  sendingRatchetKey: string
  receivingRatchetKey: string
  sendMessageNumber: number
  receiveMessageNumber: number
}
