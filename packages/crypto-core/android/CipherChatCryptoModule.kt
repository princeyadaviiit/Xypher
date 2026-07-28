package com.cipherchat.crypto

import com.facebook.react.bridge.*
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * CipherChat Native Crypto Module - Android Implementation
 *
 * CRITICAL: This module handles all cryptographic operations.
 * Per rules.md §4:
 * - Never implement custom crypto primitives
 * - Never log key material or plaintext
 * - All changes require two reviewer approvals
 *
 * Note: This is a JVM-based implementation using Android's crypto APIs.
 * For production, we should use libsodium via JNI for consistency with iOS.
 */
class CipherChatCryptoModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "CipherChatCrypto"

    @ReactMethod
    fun generateEd25519KeyPair(promise: Promise) {
        try {
            // TODO: Implement using libsodium via JNI
            // For now, placeholder that matches the interface
            promise.reject("NOT_IMPLEMENTED", "Ed25519 keypair generation not yet implemented on Android")
        } catch (e: Exception) {
            promise.reject("KEYGEN_FAILED", "Failed to generate Ed25519 keypair", e)
        }
    }

    @ReactMethod
    fun signEd25519(message: String, privateKey: String, promise: Promise) {
        try {
            promise.reject("NOT_IMPLEMENTED", "Ed25519 signing not yet implemented on Android")
        } catch (e: Exception) {
            promise.reject("SIGN_FAILED", "Failed to sign message", e)
        }
    }

    @ReactMethod
    fun verifyEd25519(message: String, signature: String, publicKey: String, promise: Promise) {
        try {
            promise.reject("NOT_IMPLEMENTED", "Ed25519 verification not yet implemented on Android")
        } catch (e: Exception) {
            promise.reject("VERIFY_FAILED", "Failed to verify signature", e)
        }
    }

    @ReactMethod
    fun generateX25519KeyPair(promise: Promise) {
        try {
            promise.reject("NOT_IMPLEMENTED", "X25519 keypair generation not yet implemented on Android")
        } catch (e: Exception) {
            promise.reject("KEYGEN_FAILED", "Failed to generate X25519 keypair", e)
        }
    }

    @ReactMethod
    fun computeSharedSecret(privateKey: String, publicKey: String, promise: Promise) {
        try {
            promise.reject("NOT_IMPLEMENTED", "X25519 key exchange not yet implemented on Android")
        } catch (e: Exception) {
            promise.reject("ECDH_FAILED", "Failed to compute shared secret", e)
        }
    }

    @ReactMethod
    fun encrypt(plaintext: String, key: String, promise: Promise) {
        try {
            val keyBytes = Base64.getDecoder().decode(key)
            if (keyBytes.size != 32) {
                promise.reject("INVALID_KEY", "Invalid encryption key length")
                return
            }

            val plaintextBytes = plaintext.toByteArray(Charsets.UTF_8)

            // Generate random nonce (12 bytes for AES-GCM)
            val nonce = ByteArray(12)
            java.security.SecureRandom().nextBytes(nonce)

            // AES-256-GCM encryption
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            val secretKey = SecretKeySpec(keyBytes, "AES")
            val gcmSpec = GCMParameterSpec(128, nonce)
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, gcmSpec)

            val ciphertext = cipher.doFinal(plaintextBytes)

            val result = Arguments.createMap().apply {
                putString("ciphertext", Base64.getEncoder().encodeToString(ciphertext))
                putString("nonce", Base64.getEncoder().encodeToString(nonce))
            }

            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("ENCRYPT_FAILED", "Encryption failed", e)
        }
    }

    @ReactMethod
    fun decrypt(ciphertext: String, key: String, nonce: String, promise: Promise) {
        try {
            val keyBytes = Base64.getDecoder().decode(key)
            val ciphertextBytes = Base64.getDecoder().decode(ciphertext)
            val nonceBytes = Base64.getDecoder().decode(nonce)

            if (keyBytes.size != 32) {
                promise.reject("INVALID_KEY", "Invalid decryption key length")
                return
            }

            if (nonceBytes.size != 12) {
                promise.reject("INVALID_NONCE", "Invalid nonce length")
                return
            }

            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            val secretKey = SecretKeySpec(keyBytes, "AES")
            val gcmSpec = GCMParameterSpec(128, nonceBytes)
            cipher.init(Cipher.DECRYPT_MODE, secretKey, gcmSpec)

            val plaintextBytes = cipher.doFinal(ciphertextBytes)
            val plaintext = String(plaintextBytes, Charsets.UTF_8)

            promise.resolve(plaintext)
        } catch (e: Exception) {
            promise.reject("DECRYPT_FAILED", "Decryption failed or authentication tag invalid", e)
        }
    }

    @ReactMethod
    fun deriveKey(inputKeyMaterial: String, salt: String, info: String, promise: Promise) {
        try {
            promise.reject("NOT_IMPLEMENTED", "Key derivation not yet implemented on Android")
        } catch (e: Exception) {
            promise.reject("KDF_FAILED", "Key derivation failed", e)
        }
    }

    @ReactMethod
    fun deriveMessagingId(publicKey: String, promise: Promise) {
        try {
            val pkBytes = Base64.getDecoder().decode(publicKey)

            // SHA-256 hash
            val digest = java.security.MessageDigest.getInstance("SHA-256")
            val hash = digest.digest(pkBytes)

            // Take first 20 bytes
            val truncated = hash.copyOf(20)

            // Base64 encode (placeholder for base58)
            var encoded = Base64.getEncoder().encodeToString(truncated)
            encoded = encoded.replace("+", "-").replace("/", "_").replace("=", "")

            val messagingId = "cx_$encoded"

            promise.resolve(messagingId)
        } catch (e: Exception) {
            promise.reject("DERIVE_ID_FAILED", "Failed to derive messaging ID", e)
        }
    }
}
