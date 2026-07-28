//
//  CipherChatCrypto.h
//  CipherChat Native Crypto Module
//
//  CRITICAL: This module handles all cryptographic operations.
//  Per rules.md §4:
//  - Never implement custom crypto primitives
//  - Never log key material or plaintext
//  - All changes require two reviewer approvals
//

#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>

NS_ASSUME_NONNULL_BEGIN

@interface CipherChatCrypto : NSObject <RCTBridgeModule>

@end

NS_ASSUME_NONNULL_END
