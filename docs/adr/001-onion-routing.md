# ADR 001: Application-Layer Onion Routing for Metadata Protection

## Status
**Proposed** — 2026-08-01

This is a Phase 0 spike decision requiring written go/no-go before implementation begins.

## Context

CipherChat uses end-to-end encryption to protect message content, but without additional protection, relay nodes see routing metadata that enables IP-to-activity correlation:

**Problem**: A single relay operator observes:
- Sender IP address (from WebSocket connection)
- Destination (recipient's Messaging ID or conversation topic)
- Timing and message volume

This allows correlation: "IP address 1.2.3.4 is talking to user X at time T with pattern Y."

**Why this matters**:
- Governments can subpoena relay operators for connection logs
- Malicious relay operators can build social graphs from metadata
- ISPs or network observers can see who's connecting to relays (even if they can't read content)

**Existing solutions**:
- **Tor**: Network-layer onion routing over raw TCP. Requires Tor Browser or custom client. 7000+ relays, mature network.
- **Session Messenger**: Application-layer onion routing over HTTPS (our model). Smaller network (~200-300 relays), works in any environment.
- **I2P**: Garlic routing, focuses on hidden services. Complex setup, smaller network.

**Why not just use Tor?**
- Tor requires Tor Browser or native client (not available in standard web browsers)
- WebSocket connections can't route through Tor's SOCKS proxy from browser JavaScript
- Tor is designed for general web browsing; we can optimize for messaging specifically

**Why application-layer onion routing?**
- Works in any modern browser (no custom client installation)
- Can be deployed over standard HTTPS/WSS infrastructure
- Smaller attack surface than full Tor integration
- Acceptable latency increase for messaging use case (~200-500ms per hop)

## Decision

We will implement **3-hop application-layer onion routing** modeled on Session Messenger's approach:

1. **Circuit structure**: Client → Guard → Middle → Exit → Recipient's Guard
2. **Encryption layers**: Message wrapped in 3 layers, each encrypted to that hop's public key
3. **Transport**: WebSocket (WSS) connections carrying encrypted onions
4. **Relay selection**: Random selection from registry, with constraints (described below)

## Detailed Design

### 1. Hop Count: 3 Relays

**Rationale for 3 hops**:
- **2 hops insufficient**: If attacker runs both relays, full route revealed
- **3 hops sufficient**: Requires attacker to run 2 out of 3 relays on a specific circuit to correlate (much harder)
- **>3 hops diminishing returns**: Each hop adds ~150-200ms latency; 4+ hops = noticeable UX degradation for messaging

**Comparison**:
- Tor: 3 hops (Guard → Middle → Exit) — proven sufficient for 20+ years
- Session: 3 hops (same structure) — our model
- I2P: Variable, typically 3+ hops

**Trade-off accepted**: 3 hops provides good anonymity vs. latency balance for messaging. Users with higher threat models should use Tor Browser (though calls won't work).

### 2. Relay Roles

#### Guard Relay (Entry Point)
**Responsibilities**:
- Maintains persistent WebSocket connection with client
- Receives complete onions from client
- Decrypts outer layer
- Forwards inner onion to Middle relay
- Routes responses back to client

**What Guard knows**:
- ✅ Client IP address
- ✅ Timing of all client activity
- ❌ Message destinations (hidden in onion)
- ❌ Message content (E2E encrypted inside onion)

**Selection strategy**:
- Client randomly selects Guard on first launch from bootstrap list
- Maintains persistent connection to same Guard
- Guard rotates every 24 hours OR on 3+ consecutive connection failures
- **Rationale**: Persistent Guard reduces circuit setup overhead; rotation limits exposure if Guard is compromised

**Trust implications**:
- Compromised Guard can correlate client IP with timing patterns
- Cannot see destinations or content
- Rotating Guard every 24h limits long-term profiling

#### Middle Relay
**Responsibilities**:
- Receives onions from Guards
- Decrypts middle layer
- Forwards inner onion to Exit
- Stateless forwarding (no persistent state)

**What Middle knows**:
- ✅ Guard relay IP/ID
- ✅ Exit relay IP/ID (after decrypting its layer)
- ❌ Client IP (hidden behind Guard)
- ❌ Final destination (hidden in Exit's layer)
- ❌ Message content (E2E encrypted)

**Selection strategy**:
- Randomly selected per message (or per conversation session for performance)
- No persistent connection
- Must not be same operator as Guard or Exit (if operator registry available)

**Trust implications**:
- Compromised Middle alone learns nothing useful
- Middle + Guard collusion: Still doesn't reveal destination
- Middle + Exit collusion: Still doesn't reveal client IP

#### Exit Relay
**Responsibilities**:
- Receives onions from Middles
- Decrypts final onion layer (NOT the E2E message encryption!)
- Sees recipient's Messaging ID / conversation topic
- Delivers E2E-encrypted message to recipient's Guard OR stores for offline delivery
- Implements store-and-forward with TTL (30 days)

**What Exit knows**:
- ✅ Recipient Messaging ID
- ✅ Message timing
- ✅ Middle relay IP/ID
- ❌ Sender IP (hidden behind Guard + Middle)
- ❌ Message content (still E2E encrypted)

**Selection strategy**:
- Randomly selected per message/conversation
- No persistent connection
- Must not be same operator as Guard or Middle

**Trust implications**:
- Compromised Exit sees destination and timing
- Cannot see sender IP
- Cannot decrypt message content (E2E encrypted)

### 3. Key Exchange & Encryption Per Hop

#### Relay Key Material
Each relay publishes (in relay registry):
- **Long-term identity key**: Ed25519 public key, signed by relay operator's root key
- **Ephemeral key exchange key**: X25519 public key, rotated every 24 hours
- **Rotation timestamp**: When ephemeral key was generated
- **Signature**: Identity key signs (ephemeral key || timestamp)

**Client verification**:
1. Fetch relay info from registry
2. Verify signature on ephemeral key using relay's identity key
3. Check ephemeral key age (reject if >24h old)
4. Proceed with key exchange

#### Per-Hop Encryption

For each hop in circuit (Guard, Middle, Exit):

1. **ECDH**: Client's ephemeral X25519 key + Relay's X25519 key → shared secret
2. **HKDF**: shared secret → derive encryption key + MAC key
   - Context string: `"CipherChat-v1-onion-hop-" || relay_type || relay_id`
   - Output: 32 bytes encryption key, 32 bytes MAC key
3. **Encrypt layer**: AES-256-GCM(plaintext || next_relay_id) → ciphertext
4. **MAC**: HMAC-SHA256(MAC key, ciphertext) → authentication tag

**Onion structure** (outermost to innermost):
```
[Layer 1: Guard encryption]
  [Layer 2: Middle encryption]
    [Layer 3: Exit encryption]
      [E2E-encrypted message + recipient metadata]
```

**Build process**:
```
1. Start with E2E-encrypted message envelope
2. Wrap in Exit layer: {recipient_id, next_hop: recipient's_guard_id, payload: E2E_envelope}
3. Encrypt with Exit's key → exit_onion
4. Wrap in Middle layer: {next_hop: exit_relay_id, payload: exit_onion}
5. Encrypt with Middle's key → middle_onion
6. Wrap in Guard layer: {next_hop: middle_relay_id, payload: middle_onion}
7. Encrypt with Guard's key → complete_onion
8. Send complete_onion to Guard via persistent WSS
```

**Unwrap process** (at each relay):
```
1. Relay receives onion
2. Decrypt outer layer with its key
3. Extract next_hop and inner payload
4. Forward inner payload to next_hop
5. (Exit relay extracts recipient_id and E2E envelope, delivers to recipient's Guard)
```

### 4. Guard Selection Strategy

**Bootstrap list**: V1.0 ships with hardcoded list of ~10-20 trusted Guards operated by foundation/early community members.

**Selection algorithm**:
```
on_first_launch():
    available_guards = fetch_bootstrap_list()
    guard = random.choice(available_guards)
    connect_to_guard(guard)
    store_guard_id_locally(guard.id)
    schedule_rotation(24_hours)

on_guard_rotation():
    old_guard = get_current_guard()
    available_guards = fetch_bootstrap_list()
    available_guards.remove(old_guard)  # Don't reselect same
    new_guard = random.choice(available_guards)
    connect_to_guard(new_guard)
    disconnect_from_guard(old_guard)
    store_guard_id_locally(new_guard.id)
    schedule_rotation(24_hours)

on_connection_failure():
    failure_count++
    if failure_count >= 3:
        trigger_guard_rotation()
```

**User control** (future V2.0+):
- Manual Guard selection for advanced users
- Pin preferred Guard if user runs their own
- Option to increase rotation frequency (hourly for high-threat users)

### 5. Middle & Exit Selection Strategy

**Per-message random selection** (V1.0):
```
on_send_message():
    circuit = get_current_circuit()
    if circuit is None or circuit.age > 5_minutes:
        middle = random.choice(fetch_middle_relays())
        exit = random.choice(fetch_exit_relays())
        
        # Avoid same operator (if registry provides operator_id)
        if operator_registry_available():
            guard_operator = circuit.guard.operator_id
            middle_candidates = [r for r in middles if r.operator_id != guard_operator]
            middle = random.choice(middle_candidates)
            
            exit_candidates = [r for r in exits 
                             if r.operator_id not in [guard_operator, middle.operator_id]]
            exit = random.choice(exit_candidates)
        
        circuit = Circuit(guard=current_guard, middle=middle, exit=exit)
        cache_circuit(circuit, ttl=5_minutes)
    
    return circuit
```

**Circuit caching**: Reuse same Middle+Exit for 5 minutes to reduce circuit setup overhead. After 5 minutes, build new circuit with different Middle/Exit.

**Rationale**: Balance between performance (don't rebuild circuit per message) and security (don't use same circuit forever — limits long-term profiling).

### 6. Offline Delivery & Store-and-Forward

**Recipient offline scenario**:
1. Exit relay receives message destined for offline recipient
2. Exit attempts delivery to recipient's Guard → receives "recipient offline" response
3. Exit stores E2E-encrypted message in persistent queue
4. TTL: 30 days from receipt
5. Recipient reconnects → polls Guard → Guard polls Exits → retrieves messages

**Polling mechanism**:
```
on_client_connect():
    connect_to_guard()
    send_poll_request(my_messaging_id)

on_guard_receive_poll():
    for exit in known_exits:
        messages = exit.retrieve_messages_for(recipient_id)
        forward_to_client(messages)
```

**Privacy consideration**: Exit relays maintain temporary storage indexed by recipient Messaging ID. This is necessary for offline delivery but creates a correlation point:
- Exit knows which Messaging IDs received messages
- Exit cannot correlate Messaging ID → sender IP (separated by Guard + Middle)
- Exit cannot decrypt message content (E2E encrypted)

**Mitigation**: Recipient Messaging IDs are single-use per conversation in future V2.0+ (like Tor hidden service descriptors). V1.0 accepts this limitation for MVP simplicity.

### 7. Message Overhead & Performance

**Overhead per onion layer**:
- X25519 public key: 32 bytes
- AES-GCM ciphertext overhead: 16 bytes (tag)
- Metadata (next_hop, padding): ~32 bytes
- **Total per layer**: ~80 bytes

**Complete onion overhead**:
- 3 layers × 80 bytes = ~240 bytes
- Plus E2E envelope (already exists): ~150 bytes
- **Total message overhead**: ~390 bytes vs. ~150 bytes without onion routing

**Latency impact**:
- Circuit setup (first message): ~500-800ms (3 ECDH operations + 3 relay round-trips)
- Circuit reuse (subsequent messages): ~200-400ms (3 relay hops)
- Without onion routing: ~50-100ms (1 relay hop)

**Trade-off assessment**: 3-5× latency increase acceptable for metadata protection. Users can opt out (future setting) if latency is critical, but must be warned of metadata exposure.

## Threat Model & What This Does NOT Protect

### What Onion Routing Protects ✅

1. **Single relay operator correlation**: No single relay sees both sender IP and destination
2. **ISP/network observer linking sender to destination**: ISP sees connection to Guard, but not what messages are being sent to whom
3. **Traffic analysis by individual relay**: Guard can't see destinations; Exit can't see senders

### What Onion Routing Does NOT Protect ❌

1. **Global passive adversary**
   - Attacker observing all internet traffic can correlate timing/packet sizes across all 3 hops
   - Mitigation: Traffic padding, random delays (future), but fundamentally limited
   - **Accept limitation**: This is a Tor-level problem; application-layer routing doesn't solve it

2. **Operator running multiple relays**
   - If adversary runs 2 out of 3 relays on a circuit, can correlate sender → destination
   - Probability: With N relays, random selection gives ~1/N² chance of collision
   - Mitigation: Relay selection avoids same operator for multiple hops (requires operator registry)
   - **Accept limitation**: Small relay network (bootstrapping phase) increases risk

3. **Compromised Guard relay**
   - Sees client IP and timing of all activity
   - Can't see destinations or content, but timing patterns may be fingerprintable
   - Mitigation: 24-hour Guard rotation limits exposure
   - **Accept limitation**: Some trust in Guard is unavoidable with client-server model

4. **Compromised Exit relay**
   - Sees recipient Messaging IDs and timing
   - Can't see sender IP or content
   - Can build recipient-side social graph (who receives many messages)
   - **Accept limitation**: Necessary for store-and-forward offline delivery

5. **Endpoint compromise**
   - Malware on client device bypasses all network protections
   - **Accept limitation**: Protocol-layer protection; can't defend against compromised endpoints

6. **Browser/extension compromise**
   - Malicious browser extension or XSS reads plaintext before encryption
   - **Accept limitation**: Depends on browser security; enforce strict CSP

7. **Weak randomness in relay selection**
   - If relay selection is predictable, attacker can force client onto compromised circuit
   - Mitigation: Use `crypto.getRandomValues()` (cryptographically secure RNG)
   - **Verify in implementation**: Audit relay selection code

8. **Side channels**
   - Message sizes, timing patterns, typing indicators may leak information even with onion routing
   - Mitigation: Padding, batching (future), but some leakage unavoidable
   - **Accept limitation**: Application-level side channels are hard to eliminate

### Honest Threat Model Communication

**User-facing documentation must state**:
- "Onion routing prevents any single relay from seeing both who you are and who you're talking to"
- "It does NOT make you anonymous if you're targeted by a government with the ability to monitor all internet traffic"
- "Your Guard relay can see your IP address (but not who you're messaging); your messages' Exit relay can see who you're messaging (but not your IP address)"
- "If you need stronger anonymity guarantees, use Tor Browser (note: calls will not work)"

## Alternatives Considered

### Alternative 1: No Onion Routing (Single Relay)
**Pros**: Simpler, lower latency (50-100ms)
**Cons**: Relay operator sees sender IP + destination → unacceptable metadata leak
**Rejected**: Fails to meet privacy goals

### Alternative 2: Use Tor Directly
**Pros**: Mature network, strong anonymity, 7000+ relays
**Cons**: Requires Tor Browser or native client; doesn't work in standard web browsers; can't route WebSocket connections through Tor SOCKS proxy from browser JS
**Rejected**: Not feasible for web app

### Alternative 3: 2-Hop Onion Routing
**Pros**: Lower latency (~100-200ms), simpler
**Cons**: If attacker runs both relays, full route revealed; 1/N² collision probability too high with small relay network
**Rejected**: Insufficient security for metadata protection goal

### Alternative 4: 4+ Hop Onion Routing
**Pros**: Stronger anonymity (requires more compromised relays)
**Cons**: 600-800ms latency unacceptable for messaging UX; diminishing returns vs. 3 hops
**Rejected**: UX cost outweighs marginal security gain

### Alternative 5: mixnets / High-Latency Routing
**Pros**: Strongest protection against timing correlation
**Cons**: 10+ second latency unacceptable for real-time messaging
**Rejected**: Incompatible with messaging use case

## Implementation Plan

### Phase 0 (Current): Spike & Decision
- [x] Write this ADR
- [ ] Prototype onion routing client (no UI integration)
- [ ] Deploy 3 test relays
- [ ] Measure latency, overhead, failure modes
- [ ] **Go/No-Go decision**: If latency >1 second p95, reevaluate

### Phase 1 (V1.0): MVP Implementation
- [ ] Implement onion client in `src/features/onion/`
- [ ] Implement test relay network (3+ relays, foundation-operated)
- [ ] Integrate with message sending flow
- [ ] Add Guard selection and rotation
- [ ] Test two-client end-to-end messaging through onion circuit
- [ ] **Security review**: External audit of onion implementation before launch

### Phase 2 (V1.5): Hardening
- [ ] Add circuit health monitoring
- [ ] Implement automatic failover on relay failure
- [ ] Add relay performance metrics (latency, uptime)
- [ ] User setting: Manual Guard selection (advanced users)

### Phase 3 (V2.0+): Advanced Features
- [ ] Decentralized relay discovery (vs. hardcoded bootstrap)
- [ ] Relay operator registry (avoid same operator for multiple hops)
- [ ] Traffic padding to resist timing analysis
- [ ] Per-conversation Messaging IDs (vs. long-term ID visible to Exit)
- [ ] User option to increase hop count (4-5 hops for high-threat users)

## Consequences

### Positive
- ✅ Metadata protection: No single relay correlates sender IP → destination
- ✅ Works in standard browsers (no Tor Browser required)
- ✅ Acceptable latency for messaging use case (~300-500ms)
- ✅ Proven model (Session Messenger has >1M users)
- ✅ Honest threat model (we document limitations, don't overpromise)

### Negative
- ❌ Latency increase: 3-5× vs. single relay
- ❌ Complexity: More moving parts, more failure modes
- ❌ Relay network bootstrapping: Need community-operated relays
- ❌ Not Tor-level anonymity: Small relay network, application-layer limits
- ❌ Requires trust in Guard relay (sees client IP)

### Neutral
- ⚠️ New protocol composition: Onion routing is new code requiring security review (like Double Ratchet was)
- ⚠️ Relay operator privacy responsibility: Exit relays see recipient Messaging IDs (must secure logs)

## Compliance with Rules.md §4

This is **new protocol composition** (application-layer onion routing), not a raw primitive. Per rules.md:
- ✅ Uses audited primitives only: X25519 (libsodium), AES-256-GCM (libsodium), HKDF (libsodium)
- ✅ Composition (layering, key derivation, relay forwarding) is custom
- ✅ Must be tested against written spec before real traffic (this ADR is the spec)
- ✅ Two-reviewer rule applies to all onion routing code
- ✅ Security audit required before V1.0 launch

**No custom crypto primitives introduced.** Only libsodium operations used. Composition follows Session Messenger's published protocol.

## References

- Session Messenger: https://getsession.org/blog/onion-requests-session-new-message-routing-solution
- Tor Protocol Specification: https://spec.torproject.org/
- libsodium crypto_kx documentation: https://doc.libsodium.org/key_exchange
- Mixminion (mixnet design): https://www.mixminion.net/

## Decision Log

- **2026-08-01**: ADR created, status PROPOSED
- **Next**: Build prototype, measure latency, make go/no-go decision
- **Reviewers**: Requires two-reviewer approval per rules.md §4 before merging
