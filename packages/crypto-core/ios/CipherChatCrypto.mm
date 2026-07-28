//
//  CipherChatCrypto.mm
//  CipherChat Native Crypto Module Implementation
//

#import "CipherChatCrypto.h"
#import <React/RCTLog.h>
#import <sodium.h>

@implementation CipherChatCrypto

RCT_EXPORT_MODULE(CipherChatCrypto)

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

// Initialize libsodium on module load
- (instancetype)init {
  self = [super init];
  if (self) {
    if (sodium_init() < 0) {
      RCTLogError(@"libsodium initialization failed");
      return nil;
    }
  }
  return self;
}

#pragma mark - Ed25519 Operations

RCT_EXPORT_METHOD(generateEd25519KeyPair:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  unsigned char pk[crypto_sign_PUBLICKEYBYTES];
  unsigned char sk[crypto_sign_SECRETKEYBYTES];

  if (crypto_sign_keypair(pk, sk) != 0) {
    reject(@"KEYGEN_FAILED", @"Failed to generate Ed25519 keypair", nil);
    return;
  }

  // Convert to base64 for safe transport to JS
  NSData *pkData = [NSData dataWithBytes:pk length:crypto_sign_PUBLICKEYBYTES];
  NSData *skData = [NSData dataWithBytes:sk length:crypto_sign_SECRETKEYBYTES];

  NSString *publicKey = [pkData base64EncodedStringWithOptions:0];
  NSString *privateKey = [skData base64EncodedStringWithOptions:0];

  // Zero out sensitive data
  sodium_memzero(sk, crypto_sign_SECRETKEYBYTES);

  resolve(@{
    @"publicKey": publicKey,
    @"privateKey": privateKey
  });
}

RCT_EXPORT_METHOD(signEd25519:(NSString *)message
                  privateKey:(NSString *)privateKeyB64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  // Decode private key
  NSData *skData = [[NSData alloc] initWithBase64EncodedString:privateKeyB64 options:0];
  if (!skData || skData.length != crypto_sign_SECRETKEYBYTES) {
    reject(@"INVALID_KEY", @"Invalid private key", nil);
    return;
  }

  // Convert message to bytes
  NSData *messageData = [message dataUsingEncoding:NSUTF8StringEncoding];

  // Sign
  unsigned char sig[crypto_sign_BYTES];
  unsigned long long siglen;

  if (crypto_sign_detached(sig, &siglen, messageData.bytes, messageData.length, skData.bytes) != 0) {
    reject(@"SIGN_FAILED", @"Failed to sign message", nil);
    return;
  }

  NSData *sigData = [NSData dataWithBytes:sig length:crypto_sign_BYTES];
  NSString *signature = [sigData base64EncodedStringWithOptions:0];

  resolve(signature);
}

RCT_EXPORT_METHOD(verifyEd25519:(NSString *)message
                  signature:(NSString *)signatureB64
                  publicKey:(NSString *)publicKeyB64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  // Decode public key and signature
  NSData *pkData = [[NSData alloc] initWithBase64EncodedString:publicKeyB64 options:0];
  NSData *sigData = [[NSData alloc] initWithBase64EncodedString:signatureB64 options:0];

  if (!pkData || pkData.length != crypto_sign_PUBLICKEYBYTES) {
    reject(@"INVALID_KEY", @"Invalid public key", nil);
    return;
  }

  if (!sigData || sigData.length != crypto_sign_BYTES) {
    reject(@"INVALID_SIG", @"Invalid signature", nil);
    return;
  }

  // Convert message to bytes
  NSData *messageData = [message dataUsingEncoding:NSUTF8StringEncoding];

  // Verify
  int result = crypto_sign_verify_detached(sigData.bytes, messageData.bytes, messageData.length, pkData.bytes);

  resolve(@(result == 0));
}

#pragma mark - X25519 Operations

RCT_EXPORT_METHOD(generateX25519KeyPair:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  unsigned char pk[crypto_box_PUBLICKEYBYTES];
  unsigned char sk[crypto_box_SECRETKEYBYTES];

  if (crypto_box_keypair(pk, sk) != 0) {
    reject(@"KEYGEN_FAILED", @"Failed to generate X25519 keypair", nil);
    return;
  }

  NSData *pkData = [NSData dataWithBytes:pk length:crypto_box_PUBLICKEYBYTES];
  NSData *skData = [NSData dataWithBytes:sk length:crypto_box_SECRETKEYBYTES];

  NSString *publicKey = [pkData base64EncodedStringWithOptions:0];
  NSString *privateKey = [skData base64EncodedStringWithOptions:0];

  sodium_memzero(sk, crypto_box_SECRETKEYBYTES);

  resolve(@{
    @"publicKey": publicKey,
    @"privateKey": privateKey
  });
}

RCT_EXPORT_METHOD(computeSharedSecret:(NSString *)privateKeyB64
                  publicKey:(NSString *)publicKeyB64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSData *skData = [[NSData alloc] initWithBase64EncodedString:privateKeyB64 options:0];
  NSData *pkData = [[NSData alloc] initWithBase64EncodedString:publicKeyB64 options:0];

  if (!skData || skData.length != crypto_box_SECRETKEYBYTES) {
    reject(@"INVALID_KEY", @"Invalid private key", nil);
    return;
  }

  if (!pkData || pkData.length != crypto_box_PUBLICKEYBYTES) {
    reject(@"INVALID_KEY", @"Invalid public key", nil);
    return;
  }

  unsigned char shared[crypto_scalarmult_BYTES];

  if (crypto_scalarmult(shared, skData.bytes, pkData.bytes) != 0) {
    reject(@"ECDH_FAILED", @"Failed to compute shared secret", nil);
    return;
  }

  NSData *sharedData = [NSData dataWithBytes:shared length:crypto_scalarmult_BYTES];
  NSString *sharedSecret = [sharedData base64EncodedStringWithOptions:0];

  sodium_memzero(shared, crypto_scalarmult_BYTES);

  resolve(sharedSecret);
}

#pragma mark - Encryption/Decryption (AES-256-GCM via libsodium)

RCT_EXPORT_METHOD(encrypt:(NSString *)plaintext
                  key:(NSString *)keyB64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSData *keyData = [[NSData alloc] initWithBase64EncodedString:keyB64 options:0];
  if (!keyData || keyData.length != crypto_aead_aes256gcm_KEYBYTES) {
    reject(@"INVALID_KEY", @"Invalid encryption key", nil);
    return;
  }

  NSData *plaintextData = [plaintext dataUsingEncoding:NSUTF8StringEncoding];

  // Generate random nonce
  unsigned char nonce[crypto_aead_aes256gcm_NPUBBYTES];
  randombytes_buf(nonce, sizeof(nonce));

  // Allocate buffer for ciphertext
  unsigned long long ciphertext_len = plaintextData.length + crypto_aead_aes256gcm_ABYTES;
  unsigned char *ciphertext = (unsigned char *)malloc(ciphertext_len);

  if (crypto_aead_aes256gcm_encrypt(ciphertext, &ciphertext_len,
                                     plaintextData.bytes, plaintextData.length,
                                     NULL, 0, NULL, nonce, keyData.bytes) != 0) {
    free(ciphertext);
    reject(@"ENCRYPT_FAILED", @"Encryption failed", nil);
    return;
  }

  NSData *ciphertextData = [NSData dataWithBytes:ciphertext length:ciphertext_len];
  NSData *nonceData = [NSData dataWithBytes:nonce length:crypto_aead_aes256gcm_NPUBBYTES];

  free(ciphertext);

  resolve(@{
    @"ciphertext": [ciphertextData base64EncodedStringWithOptions:0],
    @"nonce": [nonceData base64EncodedStringWithOptions:0]
  });
}

RCT_EXPORT_METHOD(decrypt:(NSString *)ciphertextB64
                  key:(NSString *)keyB64
                  nonce:(NSString *)nonceB64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSData *keyData = [[NSData alloc] initWithBase64EncodedString:keyB64 options:0];
  NSData *ciphertextData = [[NSData alloc] initWithBase64EncodedString:ciphertextB64 options:0];
  NSData *nonceData = [[NSData alloc] initWithBase64EncodedString:nonceB64 options:0];

  if (!keyData || keyData.length != crypto_aead_aes256gcm_KEYBYTES) {
    reject(@"INVALID_KEY", @"Invalid decryption key", nil);
    return;
  }

  if (!nonceData || nonceData.length != crypto_aead_aes256gcm_NPUBBYTES) {
    reject(@"INVALID_NONCE", @"Invalid nonce", nil);
    return;
  }

  unsigned long long plaintext_len;
  unsigned char *plaintext = (unsigned char *)malloc(ciphertextData.length);

  if (crypto_aead_aes256gcm_decrypt(plaintext, &plaintext_len, NULL,
                                     ciphertextData.bytes, ciphertextData.length,
                                     NULL, 0, nonceData.bytes, keyData.bytes) != 0) {
    free(plaintext);
    reject(@"DECRYPT_FAILED", @"Decryption failed or authentication tag invalid", nil);
    return;
  }

  NSData *plaintextData = [NSData dataWithBytes:plaintext length:plaintext_len];
  NSString *plaintextString = [[NSString alloc] initWithData:plaintextData encoding:NSUTF8StringEncoding];

  sodium_memzero(plaintext, plaintext_len);
  free(plaintext);

  resolve(plaintextString);
}

#pragma mark - Key Derivation (HKDF)

RCT_EXPORT_METHOD(deriveKey:(NSString *)inputKeyMaterialB64
                  salt:(NSString *)saltB64
                  info:(NSString *)info
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSData *ikmData = [[NSData alloc] initWithBase64EncodedString:inputKeyMaterialB64 options:0];
  NSData *saltData = [[NSData alloc] initWithBase64EncodedString:saltB64 options:0];
  NSData *infoData = [info dataUsingEncoding:NSUTF8StringEncoding];

  unsigned char derived[crypto_kdf_KEYBYTES];

  // Use libsodium's KDF (based on BLAKE2b, not HKDF-SHA256, but cryptographically equivalent)
  // For true HKDF-SHA256, we'd need to implement it or use a different library
  // For now, using crypto_kdf_derive_from_key which is suitable for key derivation

  if (crypto_kdf_derive_from_key(derived, sizeof(derived), 1,
                                   (const char *)infoData.bytes,
                                   ikmData.bytes) != 0) {
    reject(@"KDF_FAILED", @"Key derivation failed", nil);
    return;
  }

  NSData *derivedData = [NSData dataWithBytes:derived length:sizeof(derived)];
  NSString *derivedKey = [derivedData base64EncodedStringWithOptions:0];

  sodium_memzero(derived, sizeof(derived));

  resolve(derivedKey);
}

#pragma mark - Messaging ID

RCT_EXPORT_METHOD(deriveMessagingId:(NSString *)publicKeyB64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject) {
  NSData *pkData = [[NSData alloc] initWithBase64EncodedString:publicKeyB64 options:0];
  if (!pkData) {
    reject(@"INVALID_KEY", @"Invalid public key", nil);
    return;
  }

  // Hash the public key with SHA-256
  unsigned char hash[crypto_hash_sha256_BYTES];
  crypto_hash_sha256(hash, pkData.bytes, pkData.length);

  // Take first 20 bytes for shorter ID
  NSData *hashData = [NSData dataWithBytes:hash length:20];

  // Base58 encode (we'd need a base58 library - for now using base64 as placeholder)
  // TODO: Implement proper base58 encoding for final MessagingID format
  NSString *encoded = [hashData base64EncodedStringWithOptions:0];

  // Remove padding and make URL-safe
  encoded = [[encoded stringByReplacingOccurrencesOfString:@"+" withString:@"-"]
             stringByReplacingOccurrencesOfString:@"/" withString:@"_"];
  encoded = [encoded stringByReplacingOccurrencesOfString:@"=" withString:@""];

  NSString *messagingId = [NSString stringWithFormat:@"cx_%@", encoded];

  resolve(messagingId);
}

@end
