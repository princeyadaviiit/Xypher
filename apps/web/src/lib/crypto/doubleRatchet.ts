import { sodium } from './sodium'

/**
 * Simplified Double Ratchet implementation for Phase 1
 * Provides forward secrecy with per-message keys
 * Full DH ratchet step deferred to Phase 2 per TRD.md
 */

export interface RatchetState {
  rootKey: Uint8Array
  sendingChainKey: Uint8Array
  receivingChainKey: Uint8Array
  sendMessageNumber: number
  receiveMessageNumber: number
}

// KDF for chain key derivation
async function kdfChain(chainKey: Uint8Array): Promise<{
  messageKey: Uint8Array
  nextChainKey: Uint8Array
}> {
  const input = new Uint8Array(chainKey.length + 1)
  input.set(chainKey)

  // Derive message key (input || 0x01)
  input[chainKey.length] = 0x01
  const messageKey = (await sodium.crypto_hash_sha256(input)).slice(0, 32)

  // Derive next chain key (input || 0x02)
  input[chainKey.length] = 0x02
  const nextChainKey = (await sodium.crypto_hash_sha256(input)).slice(0, 32)

  return { messageKey, nextChainKey }
}

export async function initializeRatchetSession(
  sharedSecret: Uint8Array
): Promise<RatchetState> {
  // Derive root key and initial chain keys from shared secret
  const rootKey = await sodium.crypto_hash_sha256(sharedSecret)

  // Derive sending chain key
  const sendInput = new Uint8Array(rootKey.length + 4)
  sendInput.set(rootKey)
  sendInput.set(new Uint8Array([0x53, 0x45, 0x4e, 0x44]), rootKey.length) // "SEND"
  const sendingChainKey = (await sodium.crypto_hash_sha256(sendInput)).slice(0, 32)

  // Derive receiving chain key
  const recvInput = new Uint8Array(rootKey.length + 4)
  recvInput.set(rootKey)
  recvInput.set(new Uint8Array([0x52, 0x45, 0x43, 0x56]), rootKey.length) // "RECV"
  const receivingChainKey = (await sodium.crypto_hash_sha256(recvInput)).slice(0, 32)
  
  return {
    rootKey,
    sendingChainKey,
    receivingChainKey,
    sendMessageNumber: 0,
    receiveMessageNumber: 0,
  }
}

export async function ratchetEncrypt(
  state: RatchetState,
  plaintext: string
): Promise<{ ciphertext: string; nonce: string; messageNumber: number }> {
  console.log('[Ratchet] ENCRYPT - sendMessageNumber:', state.sendMessageNumber)
  console.log('[Ratchet] ENCRYPT - sendingChainKey (first 8):', Array.from(state.sendingChainKey.slice(0, 8)))

  // Derive message key from chain key
  const { messageKey, nextChainKey } = await kdfChain(state.sendingChainKey)

  console.log('[Ratchet] ENCRYPT - messageKey (first 8):', Array.from(messageKey.slice(0, 8)))

  // Encrypt with message key
  const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES)
  const ciphertext = sodium.crypto_secretbox_easy(plaintext, nonce, messageKey)

  // Update state
  state.sendingChainKey = nextChainKey
  const messageNumber = state.sendMessageNumber
  state.sendMessageNumber++

  console.log('[Ratchet] ENCRYPT - next sendingChainKey (first 8):', Array.from(state.sendingChainKey.slice(0, 8)))

  // Zero message key (if available)
  if (sodium.memzero) {
    sodium.memzero(messageKey)
  }

  return {
    ciphertext: sodium.to_base64(ciphertext),
    nonce: sodium.to_base64(nonce),
    messageNumber,
  }
}

export async function ratchetDecrypt(
  state: RatchetState,
  ciphertext: string,
  nonce: string,
  messageNumber: number
): Promise<string> {
  console.log('[Ratchet] DECRYPT - receiveMessageNumber:', state.receiveMessageNumber)
  console.log('[Ratchet] DECRYPT - receivingChainKey (first 8):', Array.from(state.receivingChainKey.slice(0, 8)))
  console.log('[Ratchet] DECRYPT - incoming messageNumber:', messageNumber)

  // Validate message number sequence
  if (messageNumber < state.receiveMessageNumber) {
    console.error('[Ratchet] Message number too old - already processed')
    throw new Error(`Message ${messageNumber} already processed (expected ${state.receiveMessageNumber})`)
  }

  // Handle skipped messages (advance chain without storing keys for simplicity in Phase 1)
  let currentChainKey = state.receivingChainKey
  let skippedCount = 0

  while (state.receiveMessageNumber < messageNumber) {
    console.warn(`[Ratchet] Skipping message ${state.receiveMessageNumber} to catch up to ${messageNumber}`)
    const { nextChainKey } = await kdfChain(currentChainKey)
    currentChainKey = nextChainKey
    state.receiveMessageNumber++
    skippedCount++
  }

  if (skippedCount > 0) {
    console.warn(`[Ratchet] Skipped ${skippedCount} messages - chain advanced`)
    state.receivingChainKey = currentChainKey
  }

  // Derive message key from chain key
  const { messageKey, nextChainKey } = await kdfChain(state.receivingChainKey)

  console.log('[Ratchet] DECRYPT - derived messageKey (first 8):', Array.from(messageKey.slice(0, 8)))

  // Decrypt with message key
  let decrypted: Uint8Array | null
  try {
    decrypted = sodium.crypto_secretbox_open_easy(
      sodium.from_base64(ciphertext),
      sodium.from_base64(nonce),
      messageKey
    )
  } catch (error) {
    console.error('[Ratchet] DECRYPT FAILED - crypto_secretbox_open_easy threw error:', error)
    throw new Error('Decryption failed - key mismatch or corrupted data')
  }

  if (!decrypted) {
    console.error('[Ratchet] DECRYPT FAILED - keys did not match')
    console.error('[Ratchet] Expected receiveMessageNumber:', state.receiveMessageNumber)
    console.error('[Ratchet] This usually means sessions are out of sync')
    console.error('[Ratchet] Try: window.debugService.clearSessions() on BOTH devices')
    throw new Error('Failed to decrypt message - session out of sync')
  }

  console.log('[Ratchet] DECRYPT SUCCESS')

  // Update state
  state.receivingChainKey = nextChainKey
  state.receiveMessageNumber++

  console.log('[Ratchet] DECRYPT - next receivingChainKey (first 8):', Array.from(state.receivingChainKey.slice(0, 8)))

  // Zero message key (if available)
  if (sodium.memzero) {
    sodium.memzero(messageKey)
  }

  return sodium.to_string(decrypted)
}

export function serializeRatchetState(state: RatchetState): string {
  return JSON.stringify({
    rootKey: sodium.to_base64(state.rootKey),
    sendingChainKey: sodium.to_base64(state.sendingChainKey),
    receivingChainKey: sodium.to_base64(state.receivingChainKey),
    sendMessageNumber: state.sendMessageNumber,
    receiveMessageNumber: state.receiveMessageNumber,
  })
}

export function deserializeRatchetState(serialized: string): RatchetState {
  const obj = JSON.parse(serialized)
  return {
    rootKey: sodium.from_base64(obj.rootKey),
    sendingChainKey: sodium.from_base64(obj.sendingChainKey),
    receivingChainKey: sodium.from_base64(obj.receivingChainKey),
    sendMessageNumber: obj.sendMessageNumber,
    receiveMessageNumber: obj.receiveMessageNumber,
  }
}
