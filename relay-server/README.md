# CipherChat Relay Server

Simple WebSocket relay server for routing encrypted messages between CipherChat clients.

## Features

- **Message Routing**: Routes encrypted message envelopes between clients based on messaging ID
- **Offline Queue**: Stores messages for offline recipients and delivers when they reconnect
- **No Content Access**: Server only sees encrypted envelopes, not message content (E2E encrypted)
- **Connection Management**: Handles authentication, reconnection, and graceful shutdown
- **In-Memory Storage**: Simple in-memory queuing (production would use Redis/database)

## Installation

```bash
npm install
```

## Running

**Development (with auto-reload):**
```bash
npm run dev
```

**Production:**
```bash
npm start
```

Server listens on `ws://localhost:8080` by default. Change with `PORT` environment variable.

## Protocol

### Client Authentication
```json
{
  "type": "authenticate",
  "messagingId": "cx_XXXXX...",
  "timestamp": 1234567890
}
```

### Server Response
```json
{
  "type": "authenticated",
  "messagingId": "cx_XXXXX...",
  "timestamp": 1234567890
}
```

### Message Envelope
```json
{
  "version": 1,
  "from": "cx_XXXXX...",
  "to": "cx_YYYYY...",
  "type": "message",
  "payload": {
    "content": "base64_encrypted_content",
    "nonce": "base64_nonce",
    "messageNumber": 0,
    "contentType": "text"
  },
  "timestamp": 1234567890,
  "messageId": "uuid"
}
```

Server routes messages to recipient if online, otherwise queues for delivery when they reconnect.

## Security Notes

- Server **cannot read** message content (E2E encrypted by clients)
- Server **can see** metadata: sender ID, recipient ID, timestamps
- In-memory queues are **not persisted** across server restarts
- For production: Use Redis for queues, add rate limiting, implement authentication tokens

## Testing

Start two browser windows with different identities to test cross-device messaging:
1. Window 1: Create identity A, add contact B
2. Window 2: Create identity B, add contact A
3. Send messages between them through the relay

## Future Improvements

- Persistent message queue (Redis/PostgreSQL)
- Message expiry (TTL for queued messages)
- Rate limiting per client
- Authentication tokens (not just messaging ID)
- TLS/WSS support
- Horizontal scaling with shared message queue
- Delivery receipts confirmation
