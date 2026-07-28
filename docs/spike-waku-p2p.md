# Phase 0 Spike: go-waku/nwaku Native Bridge for React Native

**Date:** 2026-07-28  
**Goal:** Evaluate feasibility of compiling go-waku or nwaku for iOS/Android and creating a minimal RN bridge for P2P messaging. This is the **highest-risk item in Phase 0** per Phases.md.

## Background

Per TRD.md §2, the original assumption of running js-waku in the React Native JS thread is **not recommended** because:
- js-waku/js-libp2p are built for Node.js/browser, not React Native's Hermes runtime
- Running P2P networking in the JS thread causes UI jank and battery drain
- Status.im (Waku's primary sponsor) embeds **go-waku natively** in Status Mobile, not js-waku

**Architecture decision required:** Native P2P module (go-waku/nwaku) vs. interim WebSocket relay for MVP

## Option 1: go-waku (Go implementation)

### What is go-waku?

- Reference implementation of Waku protocol in Go
- Maintained by Status/Waku team
- Production-ready (used by Status app)
- Supports relay, store, filter, light-push protocols

### iOS Integration Strategy

**Approach:** Compile go-waku as iOS framework using `gomobile`

```bash
# Install gomobile
go install golang.org/x/mobile/cmd/gomobile@latest
gomobile init

# Build iOS framework
gomobile bind -target=ios -o WakuBridge.xcframework github.com/waku-org/go-waku
```

**Challenges:**
1. **Binary size**: Go runtime + go-waku could add 20-50MB to app
2. **Build complexity**: Requires Go toolchain in CI/CD
3. **CGo dependencies**: go-waku uses CGo for some crypto - complicates cross-compilation
4. **Memory management**: Go GC + iOS ARC interaction needs careful handling
5. **Bitcode**: May need special flags for App Store submission

**Integration into RN:**
```swift
// Swift bridge
@objc(WakuModule)
class WakuModule: NSObject {
  @objc
  func startNode(_ resolve: @escaping RCTPromiseResolveBlock,
                 reject: @escaping RCTPromiseRejectBlock) {
    // Call into WakuBridge.xcframework
    WakuBridge.startNode()
    resolve(true)
  }
  
  @objc
  func publishMessage(_ topic: String, 
                     message: String,
                     resolve: @escaping RCTPromiseResolveBlock,
                     reject: @escaping RCTPromiseRejectBlock) {
    // Publish to Waku network
  }
}
```

### Android Integration Strategy

**Approach:** Compile go-waku as Android library (.aar) using `gomobile`

```bash
# Build Android AAR
gomobile bind -target=android -o waku.aar github.com/waku-org/go-waku
```

**Challenges:**
1. **APK size**: Similar 20-50MB overhead
2. **ABI support**: Need to build for multiple architectures (arm64-v8a, armeabi-v7a, x86_64)
3. **ProGuard/R8**: May need keep rules for Go-generated code
4. **JNI complexity**: Go ↔ JNI ↔ Kotlin bridge

**Integration into RN:**
```kotlin
// Kotlin bridge
class WakuModule(reactContext: ReactApplicationContext) : 
    ReactContextBaseJavaModule(reactContext) {
  
  override fun getName() = "WakuModule"
  
  @ReactMethod
  fun startNode(promise: Promise) {
    // Call into waku.aar
    Waku.startNode()
    promise.resolve(true)
  }
  
  @ReactMethod
  fun publishMessage(topic: String, message: String, promise: Promise) {
    // Publish to Waku network
  }
}
```

### go-waku API Surface

Key functions needed for MVP:
```go
// Node lifecycle
StartNode(config *Config) error
StopNode() error

// Relay protocol (pub/sub)
RelayPublish(topic string, message []byte) error
RelaySubscribe(topic string, handler func([]byte)) error

// Store protocol (message history)
StoreQuery(query *StoreQuery) ([]Message, error)

// Light push (for resource-constrained clients)
LightPush(topic string, message []byte) error
```

### Estimated Complexity: **HIGH**

**Pros:**
- Production-proven (Status Mobile uses this exact approach)
- Full Waku protocol support
- Good performance
- Active maintenance

**Cons:**
- Large binary size increase (20-50MB)
- Complex build toolchain (Go + native tooling)
- Longer build times
- Steeper learning curve for contributors without Go experience
- CI/CD complexity (need Go environment)

**Timeline estimate:**
- Initial PoC (one platform): 1-2 weeks
- Both platforms production-ready: 3-4 weeks
- With tests and docs: 5-6 weeks

## Option 2: nwaku (Nim implementation)

### What is nwaku?

- Alternative Waku implementation in Nim
- Also maintained by Waku team
- Used in Waku relay node infrastructure
- More lightweight than go-waku

### Compilation Approach

Nim compiles to C, which can be compiled for iOS/Android:

```bash
# Compile Nim to C library
nim c --app:lib --os:ios --cpu:arm64 --nimcache:./nimcache nwaku.nim
```

**Challenges:**
1. **Less mobile-mature**: nwaku is primarily for server-side nodes
2. **Documentation**: Less guidance on mobile compilation vs. go-waku
3. **Nim toolchain**: Even less common than Go in mobile ecosystem
4. **No gomobile equivalent**: Would need custom build scripts per platform

### Estimated Complexity: **VERY HIGH**

**Pros:**
- Potentially smaller binary size
- Native C output (easier FFI)

**Cons:**
- Less mature for mobile use case
- Sparse mobile-specific documentation
- Nim toolchain uncommon in mobile dev
- Higher risk of hitting unsolved mobile-specific issues

**Timeline estimate:**
- Initial PoC: 2-4 weeks (more unknowns)
- Production-ready: 6-8 weeks

**Recommendation:** If choosing native approach, **go-waku is strongly preferred over nwaku** for mobile.

## Option 3: WebSocket Relay (MVP Fallback)

### Architecture

Instead of native P2P, implement a simplified relay architecture:

```
Mobile Client A <--WebSocket--> Relay Server <--WebSocket--> Mobile Client B
                  (E2E encrypted)                 (E2E encrypted)
```

**Key properties:**
- Messages are **still E2E encrypted** (relay sees only ciphertext)
- Relay is a simple store-and-forward service
- No P2P discovery/DHT complexity
- Client only needs standard WebSocket connection

### Implementation Strategy

**Client-side (React Native):**
```typescript
// WebSocket client for relay communication
class RelayClient {
  private ws: WebSocket;
  
  connect(relayUrl: string): Promise<void> {
    this.ws = new WebSocket(relayUrl);
    // Handle connection, reconnection
  }
  
  publishMessage(recipientId: string, envelope: MessageEnvelope): Promise<void> {
    // Send E2E encrypted envelope to relay
    this.ws.send(JSON.stringify({
      type: 'publish',
      recipient: recipientId,
      envelope: envelope // Already encrypted by crypto module
    }));
  }
  
  subscribeMessages(messagingId: string, callback: (envelope: MessageEnvelope) => void): void {
    // Subscribe to messages for this user
    this.ws.send(JSON.stringify({
      type: 'subscribe',
      messagingId: messagingId
    }));
    
    this.ws.onmessage = (event) => {
      const envelope = JSON.parse(event.data);
      callback(envelope); // Client decrypts locally
    };
  }
}
```

**Server-side (Simple Node.js/Go/Rust service):**
```typescript
// Relay server (simplified)
class RelayServer {
  private connections = new Map<string, WebSocket>(); // messagingId -> socket
  private messageQueue = new Map<string, MessageEnvelope[]>(); // offline messages
  
  handleConnection(ws: WebSocket) {
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      
      if (msg.type === 'subscribe') {
        // Register this connection for a messagingId
        this.connections.set(msg.messagingId, ws);
        
        // Deliver queued offline messages
        const queued = this.messageQueue.get(msg.messagingId) || [];
        queued.forEach(env => ws.send(JSON.stringify(env)));
        this.messageQueue.delete(msg.messagingId);
      }
      
      if (msg.type === 'publish') {
        // Forward E2E encrypted envelope
        const recipientWs = this.connections.get(msg.recipient);
        if (recipientWs) {
          recipientWs.send(JSON.stringify(msg.envelope));
        } else {
          // Queue for offline delivery
          const queue = this.messageQueue.get(msg.recipient) || [];
          queue.push(msg.envelope);
          this.messageQueue.set(msg.recipient, queue);
        }
      }
    });
  }
}
```

### Security Properties (Still Maintained)

✅ **E2E encryption preserved**: Relay never sees plaintext  
✅ **No phone/email required**: Still using cryptographic MessagingIDs  
✅ **Private keys never leave device**: Unchanged  
✅ **Forward secrecy**: Double Ratchet still operates client-side  
⚠️ **Metadata exposure**: Relay knows who talks to whom (IP addresses, message timing)  
⚠️ **Centralization**: Relay is a single point of failure (but can be federated)

### Complexity: **LOW**

**Pros:**
- Simple WebSocket implementation (standard RN API)
- No complex native modules
- Fast to implement (days, not weeks)
- Easy to test and debug
- Low binary size impact
- Can prototype entire app faster

**Cons:**
- Not truly decentralized (but relay can be open-source/self-hostable)
- Metadata visibility at relay (vs. P2P where it's more distributed)
- Single point of failure (mitigation: multiple relay instances, client-side failover)
- Diverges from "decentralized" vision (but MVP acceptable per TRD.md §2)

**Timeline estimate:**
- MVP implementation: 3-5 days
- Production-ready with failover: 1-2 weeks

## Recommendation & Decision

### Assessment Matrix

| Criterion | go-waku | nwaku | WebSocket Relay |
|-----------|---------|-------|-----------------|
| Technical feasibility | ✅ Medium | ⚠️ High risk | ✅ Low risk |
| Time to MVP | 5-6 weeks | 6-8 weeks | 1-2 weeks |
| Binary size impact | +20-50MB | +10-30MB | <1MB |
| Build complexity | High | Very High | Low |
| Maintenance burden | Medium | High | Low |
| Truly decentralized | ✅ Yes | ✅ Yes | ⚠️ No (federated) |
| Security (E2E) | ✅ Yes | ✅ Yes | ✅ Yes |
| Metadata privacy | ✅ Better | ✅ Better | ⚠️ Worse |
| Production examples | Status Mobile | Waku nodes | Many chat apps |

### **Decision: Phased Approach**

Given this is a **greenfield project in Phase 0**, I recommend:

#### ✅ **For Phase 3-4 (MVP - V1.0):** WebSocket Relay

**Rationale:**
1. **De-risks the critical path**: Don't block entire app development on complex native P2P integration
2. **Validates product faster**: Get to working 1:1 messaging in weeks, not months
3. **E2E encryption still works**: Core security promise is preserved
4. **TRD.md explicitly allows this**: §2 and §6 document this as an acceptable MVP path
5. **Swappable**: Design clean abstraction so P2P can replace it later

#### 🔄 **For Phase 5+ (V2.0):** Migrate to go-waku

**Rationale:**
1. By V2.0, team has proven product-market fit
2. Native P2P becomes a differentiator, not a blocker
3. More time to handle complexity properly
4. Can be developed in parallel with V1.0 hardening

### Implementation Plan

**Phase 3 (Networking MVP):**
```typescript
// Abstract interface (same for both implementations)
interface NetworkTransport {
  connect(): Promise<void>;
  publishMessage(recipient: MessagingID, envelope: MessageEnvelope): Promise<void>;
  subscribeMessages(callback: (envelope: MessageEnvelope) => void): void;
  disconnect(): Promise<void>;
}

// V1.0 implementation
class WebSocketTransport implements NetworkTransport {
  // Uses simple WebSocket relay
}

// V2.0 implementation (future)
class WakuTransport implements NetworkTransport {
  // Uses native go-waku bridge
}
```

**Architecture.md should document:**
- V1.0 uses WebSocket relay for faster MVP delivery
- Relay is untrusted (sees ciphertext only)
- V2.0 migration to native P2P is planned
- Interface abstraction makes swap-in possible without changing upper layers

## Next Steps

1. ✅ Document this spike and decision
2. ⏭️ Proceed with WebSocket relay for Phase 3
3. ⏭️ Design `NetworkTransport` interface to be implementation-agnostic
4. ⏭️ Build simple relay server (separate repo/service)
5. 🔮 Revisit go-waku integration in Phase 5 planning

## References

- go-waku: https://github.com/waku-org/go-waku
- nwaku: https://github.com/waku-org/nwaku
- Status Mobile architecture: https://github.com/status-im/status-mobile
- gomobile: https://pkg.go.dev/golang.org/x/mobile/cmd/gomobile

---

**Conclusion:** Native go-waku is **feasible but high-risk for MVP**. Recommend **WebSocket relay for V1.0**, with native P2P as V2.0 enhancement. This phased approach balances speed-to-market with long-term architecture goals and is explicitly supported by TRD.md §2.
