/**
 * Core protocol types for CipherChat
 * This file defines the shared types used across the application
 */

// Messaging ID format: cx_ prefix + encoded hash
export type MessagingID = `cx_${string}`;

// Identity types
export interface Identity {
  publicKey: string; // Ed25519 public key
  messagingId: MessagingID;
  displayName?: string;
  profilePicture?: string;
  bio?: string;
}

// Message envelope structure (encrypted)
export interface MessageEnvelope {
  version: number;
  recipientId: MessagingID;
  senderId: MessagingID;
  ciphertext: string; // Base64-encoded encrypted content
  ratchetHeader: RatchetHeader;
  timestamp: number;
  nonce: string;
}

// Double Ratchet header
export interface RatchetHeader {
  publicKey: string; // Current ratchet public key
  previousChainLength: number;
  messageNumber: number;
}

// Session state for Double Ratchet
export interface SessionState {
  sessionId: string;
  rootKey: string;
  chainKey: string;
  sendingChainKey?: string;
  receivingChainKey?: string;
  sendMessageNumber: number;
  receiveMessageNumber: number;
  previousChainLength: number;
}

// Contact
export interface Contact {
  messagingId: MessagingID;
  publicKey: string;
  displayName?: string;
  username?: string; // On-chain username if registered
  isVerified: boolean;
  addedAt: number;
}

// Conversation
export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  participants: MessagingID[];
  lastMessageAt: number;
  unreadCount: number;
}

// Message (decrypted, local only)
export interface Message {
  id: string;
  conversationId: string;
  senderId: MessagingID;
  content: string;
  timestamp: number;
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  isEncrypted: boolean;
}
