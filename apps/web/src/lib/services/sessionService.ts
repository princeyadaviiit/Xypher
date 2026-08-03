import { db } from '../db/schema'
import type { Session } from '../../types'
import { sodium } from '../crypto/sodium'
import {
  initializeRatchetSession,
  ratchetEncrypt,
  ratchetDecrypt,
  serializeRatchetState,
  deserializeRatchetState,
  type RatchetState,
} from '../crypto/doubleRatchet'

export async function getOrCreateSession(
  myPrivateKey: Uint8Array,
  myPublicKey: string,
  contactPublicKey: string,
  contactId: string
): Promise<{ sessionId: string; ratchetState: RatchetState }> {
  // Check if session exists
  const existing = await db.sessions.where('contactId').equals(contactId).first()

  if (existing) {
    console.log('[Session] Reusing existing session for contact:', contactId)
    const ratchetState = deserializeRatchetState(existing.ratchetState)
    console.log('[Session] Existing session - sendMessageNumber:', ratchetState.sendMessageNumber)
    console.log('[Session] Existing session - receiveMessageNumber:', ratchetState.receiveMessageNumber)
    return { sessionId: existing.id, ratchetState }
  }

  console.log('[Session] No existing session found - creating new session')

  // Create new session with shared secret
  const contactPubKey = sodium.from_base64(contactPublicKey)
  const sharedSecret = sodium.crypto_scalarmult(myPrivateKey, contactPubKey)

  console.log('[Session] Creating new session')
  console.log('[Session] My public key:', myPublicKey.substring(0, 20) + '...')
  console.log('[Session] Contact public key:', contactPublicKey.substring(0, 20) + '...')
  console.log('[Session] Shared secret (first 8 bytes):', Array.from(sharedSecret.slice(0, 8)))

  // Initialize ratchet (now async)
  const ratchetState = await initializeRatchetSession(sharedSecret)

  console.log('[Session] Initial sending chain (first 8 bytes):', Array.from(ratchetState.sendingChainKey.slice(0, 8)))
  console.log('[Session] Initial receiving chain (first 8 bytes):', Array.from(ratchetState.receivingChainKey.slice(0, 8)))

  // Determine role: compare public keys lexicographically
  // The party with the lower public key uses normal chain assignment
  // The party with the higher public key swaps sending/receiving chains
  const myPubKeyBytes = sodium.from_base64(myPublicKey)
  const contactPubKeyBytes = sodium.from_base64(contactPublicKey)

  // Lexicographic comparison
  let shouldSwapChains = false
  for (let i = 0; i < myPubKeyBytes.length; i++) {
    if (myPubKeyBytes[i] < contactPubKeyBytes[i]) {
      shouldSwapChains = false
      break
    } else if (myPubKeyBytes[i] > contactPubKeyBytes[i]) {
      shouldSwapChains = true
      break
    }
  }

  console.log('[Session] Should swap chains?', shouldSwapChains)

  // Swap chains if I have the higher public key
  if (shouldSwapChains) {
    const temp = ratchetState.sendingChainKey
    ratchetState.sendingChainKey = ratchetState.receivingChainKey
    ratchetState.receivingChainKey = temp
    console.log('[Session] Chains swapped')
    console.log('[Session] After swap - sending chain (first 8 bytes):', Array.from(ratchetState.sendingChainKey.slice(0, 8)))
    console.log('[Session] After swap - receiving chain (first 8 bytes):', Array.from(ratchetState.receivingChainKey.slice(0, 8)))
  }

  // Store session
  const session: Session = {
    id: crypto.randomUUID(),
    contactId,
    deviceId: 'default', // TODO: Multi-device support
    ratchetState: serializeRatchetState(ratchetState),
    createdAt: Date.now(),
    lastUsedAt: Date.now(),
  }

  await db.sessions.add(session)

  // Zero shared secret (if available)
  if (sodium.memzero) {
    sodium.memzero(sharedSecret)
  }

  return { sessionId: session.id, ratchetState }
}

export async function updateSession(
  sessionId: string,
  ratchetState: RatchetState
): Promise<void> {
  await db.sessions.update(sessionId, {
    ratchetState: serializeRatchetState(ratchetState),
    lastUsedAt: Date.now(),
  })
}

export async function encryptMessageContent(
  ratchetState: RatchetState,
  content: string
): Promise<{ encrypted: string; nonce: string; messageNumber: number }> {
  const result = await ratchetEncrypt(ratchetState, content)
  return {
    encrypted: result.ciphertext,
    nonce: result.nonce,
    messageNumber: result.messageNumber,
  }
}

export async function decryptMessageContent(
  ratchetState: RatchetState,
  encrypted: string,
  nonce: string,
  messageNumber: number
): Promise<string> {
  return await ratchetDecrypt(ratchetState, encrypted, nonce, messageNumber)
}
