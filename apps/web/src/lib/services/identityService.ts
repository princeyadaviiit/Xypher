import { db } from '../db/schema'
import type { Identity } from '../../types'
import {
  generateSigningKeyPair,
  generateEncryptionKeyPair,
  deriveMessagingId,
  encryptWithPassphrase,
  decryptWithPassphrase,
  sodium,
} from '../crypto/sodium'

export async function createIdentity(passphrase: string): Promise<Identity> {
  // Generate X25519 encryption key pair for ECDH (Diffie-Hellman key exchange)
  // Ed25519 signing keys are NOT compatible with crypto_scalarmult
  const keyPair = await generateEncryptionKeyPair()

  // Derive Messaging ID from public key
  const messagingId = await deriveMessagingId(keyPair.publicKey)
  
  // Encrypt private key with passphrase
  const privateKeyBase64 = sodium.to_base64(keyPair.privateKey)
  const encryptedPrivateKey = await encryptWithPassphrase(privateKeyBase64, passphrase)
  
  // Create identity object
  const identity: Identity = {
    id: crypto.randomUUID(),
    publicKey: sodium.to_base64(keyPair.publicKey),
    encryptedPrivateKey,
    messagingId,
    createdAt: Date.now(),
  }
  
  // Store in database
  await db.identities.add(identity)
  
  return identity
}

export async function unlockIdentity(
  identityId: string,
  passphrase: string
): Promise<{ identity: Identity; privateKey: Uint8Array }> {
  const identity = await db.identities.get(identityId)
  
  if (!identity) {
    throw new Error('Identity not found')
  }
  
  try {
    const privateKeyBase64 = await decryptWithPassphrase(
      identity.encryptedPrivateKey,
      passphrase
    )
    const privateKey = sodium.from_base64(privateKeyBase64)
    
    return { identity, privateKey }
  } catch (error) {
    throw new Error('Incorrect passphrase')
  }
}

export async function getAllIdentities(): Promise<Identity[]> {
  return await db.identities.toArray()
}

export async function getIdentityById(id: string): Promise<Identity | undefined> {
  return await db.identities.get(id)
}
