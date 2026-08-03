import nacl from 'tweetnacl'
import { encodeBase64, decodeBase64, encodeUTF8, decodeUTF8 } from 'tweetnacl-util'

// TweetNaCl-based implementation (no WASM issues)
let isReady = true // TweetNaCl is synchronous, no initialization needed

export async function initSodium(): Promise<void> {
  // No-op for TweetNaCl (synchronous library)
  return Promise.resolve()
}

// Proxy for compatibility (TweetNaCl doesn't need this but keeping for API compatibility)
export const sodium = {
  crypto_box_keypair: () => nacl.box.keyPair(),
  crypto_sign_keypair: () => nacl.sign.keyPair(),
  crypto_scalarmult: (privateKey: Uint8Array, publicKey: Uint8Array) => {
    return nacl.scalarMult(privateKey, publicKey)
  },
  crypto_hash_sha256: async (data: Uint8Array) => {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    return new Uint8Array(hashBuffer)
  },
  to_base58: (data: Uint8Array) => {
    // Simple base58 encoding (Bitcoin alphabet)
    const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
    let result = ''
    let num = BigInt('0x' + Array.from(data).map(b => b.toString(16).padStart(2, '0')).join(''))

    while (num > 0n) {
      result = alphabet[Number(num % 58n)] + result
      num = num / 58n
    }

    // Add leading zeros
    for (let i = 0; i < data.length && data[i] === 0; i++) {
      result = '1' + result
    }

    return result
  },
  to_base64: encodeBase64,
  from_base64: decodeBase64,
  to_string: encodeUTF8,
  from_string: decodeUTF8,
  randombytes_buf: (length: number) => nacl.randomBytes(length),
  crypto_secretbox_easy: (message: string | Uint8Array, nonce: Uint8Array, key: Uint8Array) => {
    const messageBytes = typeof message === 'string' ? decodeUTF8(message) : message
    return nacl.secretbox(messageBytes, nonce, key)
  },
  crypto_secretbox_open_easy: (ciphertext: Uint8Array, nonce: Uint8Array, key: Uint8Array) => {
    return nacl.secretbox.open(ciphertext, nonce, key)
  },
  crypto_secretbox_KEYBYTES: nacl.secretbox.keyLength,
  crypto_secretbox_NONCEBYTES: nacl.secretbox.nonceLength,
  crypto_pwhash_SALTBYTES: 16,
  crypto_pwhash_OPSLIMIT_MODERATE: 2,
  crypto_pwhash_MEMLIMIT_MODERATE: 65536, // 64MB in KB
  crypto_pwhash_ALG_ARGON2ID13: 2,
  memzero: (buffer: Uint8Array) => {
    // No-op in JavaScript - we can't force memory zeroing
    // Garbage collector will handle it
  },
  crypto_pwhash: async (
    keyLength: number,
    password: string,
    salt: Uint8Array,
    opsLimit: number,
    memLimit: number,
    algorithm: number
  ) => {
    // Use PBKDF2 (Web Crypto API) instead of Argon2 to avoid WASM
    const passwordKey = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    )

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: opsLimit * 50000, // Scale iterations appropriately
        hash: 'SHA-256',
      },
      passwordKey,
      keyLength * 8
    )

    return new Uint8Array(derivedBits)
  },
}

export async function generateKeyPair(): Promise<{
  publicKey: Uint8Array
  privateKey: Uint8Array
}> {
  await initSodium()
  const keyPair = nacl.box.keyPair()
  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.secretKey,
  }
}

export async function generateEncryptionKeyPair(): Promise<{
  publicKey: Uint8Array
  privateKey: Uint8Array
}> {
  await initSodium()
  const keyPair = nacl.box.keyPair()
  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.secretKey,
  }
}

export async function generateSigningKeyPair(): Promise<{
  publicKey: Uint8Array
  privateKey: Uint8Array
}> {
  await initSodium()
  const keyPair = nacl.sign.keyPair()
  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.secretKey,
  }
}

export async function computeSharedSecret(
  myPrivateKey: Uint8Array,
  theirPublicKey: Uint8Array
): Promise<Uint8Array> {
  await initSodium()
  return nacl.scalarMult(myPrivateKey, theirPublicKey)
}

export async function deriveMessagingId(publicKey: Uint8Array): Promise<string> {
  await initSodium()
  const hashBuffer = await crypto.subtle.digest('SHA-256', publicKey)
  const hash = new Uint8Array(hashBuffer)
  const encoded = sodium.to_base58(hash)
  return 'cx_' + encoded.substring(0, 28)
}

export async function encryptWithPassphrase(
  data: string,
  passphrase: string
): Promise<string> {
  await initSodium()

  const salt = nacl.randomBytes(16)
  const key = await sodium.crypto_pwhash(
    32,
    passphrase,
    salt,
    2,
    65536,
    2
  )

  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength)
  const ciphertext = nacl.secretbox(decodeUTF8(data), nonce, key)

  const combined = new Uint8Array(salt.length + nonce.length + ciphertext.length)
  combined.set(salt)
  combined.set(nonce, salt.length)
  combined.set(ciphertext, salt.length + nonce.length)

  return encodeBase64(combined)
}

export async function decryptWithPassphrase(
  encrypted: string,
  passphrase: string
): Promise<string> {
  await initSodium()

  const combined = decodeBase64(encrypted)
  const salt = combined.slice(0, 16)
  const nonce = combined.slice(16, 16 + nacl.secretbox.nonceLength)
  const ciphertext = combined.slice(16 + nacl.secretbox.nonceLength)

  const key = await sodium.crypto_pwhash(
    32,
    passphrase,
    salt,
    2,
    65536,
    2
  )

  const decrypted = nacl.secretbox.open(ciphertext, nonce, key)
  if (!decrypted) {
    throw new Error('Failed to decrypt - incorrect passphrase')
  }

  return encodeUTF8(decrypted)
}

export async function encryptMessage(
  message: string,
  sharedSecret: Uint8Array
): Promise<{ ciphertext: string; nonce: string }> {
  await initSodium()

  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength)
  const ciphertext = nacl.secretbox(decodeUTF8(message), nonce, sharedSecret)

  return {
    ciphertext: encodeBase64(ciphertext),
    nonce: encodeBase64(nonce),
  }
}

export async function decryptMessage(
  ciphertext: string,
  nonce: string,
  sharedSecret: Uint8Array
): Promise<string> {
  await initSodium()

  const decrypted = nacl.secretbox.open(
    decodeBase64(ciphertext),
    decodeBase64(nonce),
    sharedSecret
  )

  if (!decrypted) {
    throw new Error('Failed to decrypt message')
  }

  return encodeUTF8(decrypted)
}
