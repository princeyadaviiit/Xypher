# Database Schema Design

## Overview

CipherChat uses SQLite with encryption at rest for local data persistence. This document defines the schema for Phase 2+.

**Security Requirements (per rules.md §4):**
- All sensitive data encrypted at rest
- Encryption key stored in OS Keystore/Keychain (via react-native-keychain)
- No plaintext message content or key material in database

**Implementation Note:** Actual database implementation deferred until Phase 1 crypto module is complete and tested. This is schema design only.

---

## Tables

### `identities`
Stores the user's own identity (single row).

```sql
CREATE TABLE identities (
  id INTEGER PRIMARY KEY,
  messaging_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  display_name TEXT,
  bio TEXT,
  profile_picture TEXT, -- base64 or file path
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

**Notes:**
- Private key is NEVER stored in database (only in OS Keychain)
- Only one identity per device (single row)

---

### `contacts`
Stores known contacts and their public keys.

```sql
CREATE TABLE contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  messaging_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  display_name TEXT,
  username TEXT, -- On-chain username if registered
  bio TEXT,
  profile_picture TEXT,
  is_verified INTEGER DEFAULT 0, -- Boolean: verified identity
  is_blocked INTEGER DEFAULT 0,  -- Boolean: blocked status
  added_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  FOREIGN KEY (messaging_id) REFERENCES conversations(participant_id)
);

CREATE INDEX idx_contacts_messaging_id ON contacts(messaging_id);
CREATE INDEX idx_contacts_username ON contacts(username);
```

---

### `conversations`
Represents a conversation (1:1 or group).

```sql
CREATE TABLE conversations (
  id TEXT PRIMARY KEY, -- UUID
  type TEXT NOT NULL CHECK(type IN ('direct', 'group')),
  name TEXT, -- Group name (null for direct)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_message_at INTEGER,
  unread_count INTEGER DEFAULT 0,
  is_archived INTEGER DEFAULT 0,
  is_muted INTEGER DEFAULT 0
);

CREATE INDEX idx_conversations_last_message ON conversations(last_message_at DESC);
```

---

### `conversation_participants`
Maps participants to conversations (for groups).

```sql
CREATE TABLE conversation_participants (
  conversation_id TEXT NOT NULL,
  participant_messaging_id TEXT NOT NULL,
  role TEXT DEFAULT 'member' CHECK(role IN ('admin', 'member')),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, participant_messaging_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (participant_messaging_id) REFERENCES contacts(messaging_id)
);

CREATE INDEX idx_participants_conversation ON conversation_participants(conversation_id);
```

---

### `messages`
Stores message content (encrypted at rest in database).

```sql
CREATE TABLE messages (
  id TEXT PRIMARY KEY, -- UUID
  conversation_id TEXT NOT NULL,
  sender_messaging_id TEXT NOT NULL,
  content TEXT NOT NULL, -- Encrypted message content
  envelope TEXT NOT NULL, -- Full MessageEnvelope as JSON (contains ciphertext, ratchet header, nonce)
  timestamp INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('sending', 'sent', 'delivered', 'read', 'failed')),
  reply_to_id TEXT, -- Reference to another message (threading)
  created_at INTEGER NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_messaging_id) REFERENCES contacts(messaging_id)
);

CREATE INDEX idx_messages_conversation ON messages(conversation_id, timestamp DESC);
CREATE INDEX idx_messages_status ON messages(status);
```

**Security Note:**
- `content` column stores ENCRYPTED message text
- Decryption happens in-memory only, never written back to DB as plaintext
- `envelope` stores the full MessageEnvelope for protocol integrity

---

### `sessions`
Double Ratchet session state per contact.

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, -- Session ID
  contact_messaging_id TEXT NOT NULL UNIQUE,
  root_key TEXT NOT NULL,      -- Encrypted
  chain_key TEXT NOT NULL,      -- Encrypted
  sending_chain_key TEXT,       -- Encrypted
  receiving_chain_key TEXT,     -- Encrypted
  send_message_number INTEGER DEFAULT 0,
  receive_message_number INTEGER DEFAULT 0,
  previous_chain_length INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (contact_messaging_id) REFERENCES contacts(messaging_id) ON DELETE CASCADE
);

CREATE INDEX idx_sessions_contact ON sessions(contact_messaging_id);
```

**Security Note:**
- All key fields are encrypted at rest
- Session state critical for Double Ratchet forward secrecy

---

### `devices`
Multi-device support: tracks linked devices for this identity.

```sql
CREATE TABLE devices (
  id TEXT PRIMARY KEY, -- Device ID
  device_name TEXT NOT NULL,
  public_key TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  last_active_at INTEGER,
  is_current INTEGER DEFAULT 0 -- Boolean: this device
);
```

**Note:** Multi-device is Phase 5 (V2.0), table reserved for future.

---

### `media_blobs`
Stores encrypted media files.

```sql
CREATE TABLE media_blobs (
  id TEXT PRIMARY KEY, -- UUID
  message_id TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_path TEXT NOT NULL, -- Path to encrypted file on disk
  thumbnail_path TEXT,     -- Path to encrypted thumbnail
  file_size INTEGER NOT NULL,
  width INTEGER,  -- For images/video
  height INTEGER, -- For images/video
  duration INTEGER, -- For audio/video (seconds)
  encryption_key TEXT NOT NULL, -- Key to decrypt this media (encrypted)
  created_at INTEGER NOT NULL,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

CREATE INDEX idx_media_message ON media_blobs(message_id);
```

**Security Note:**
- Media files stored separately on disk, always encrypted
- Encryption key for media stored here (itself encrypted with DB encryption key)
- Double encryption: file-level + database-level

---

## Indexes Summary

```sql
-- Contacts
CREATE INDEX idx_contacts_messaging_id ON contacts(messaging_id);
CREATE INDEX idx_contacts_username ON contacts(username);

-- Conversations
CREATE INDEX idx_conversations_last_message ON conversations(last_message_at DESC);

-- Participants
CREATE INDEX idx_participants_conversation ON conversation_participants(conversation_id);

-- Messages
CREATE INDEX idx_messages_conversation ON messages(conversation_id, timestamp DESC);
CREATE INDEX idx_messages_status ON messages(status);

-- Sessions
CREATE INDEX idx_sessions_contact ON sessions(contact_messaging_id);

-- Media
CREATE INDEX idx_media_message ON media_blobs(message_id);
```

---

## Migration Strategy

**Phase 2:** Schema design (this document)

**Phase 3:** Implement with react-native-quick-sqlite or op-sqlite
- Initialize database with encryption key from OS Keychain
- Run migrations
- Create database access layer (DAO pattern)

**Phase 4:** Populate with actual data from messaging

---

## Example Queries

### Get all conversations with last message
```sql
SELECT 
  c.*,
  m.content AS last_message_content,
  m.timestamp AS last_message_timestamp,
  cnt.display_name AS contact_name
FROM conversations c
LEFT JOIN messages m ON m.id = (
  SELECT id FROM messages 
  WHERE conversation_id = c.id 
  ORDER BY timestamp DESC 
  LIMIT 1
)
LEFT JOIN contacts cnt ON cnt.messaging_id = (
  SELECT participant_messaging_id 
  FROM conversation_participants 
  WHERE conversation_id = c.id 
  AND participant_messaging_id != (SELECT messaging_id FROM identities LIMIT 1)
  LIMIT 1
)
ORDER BY c.last_message_at DESC;
```

### Get messages for a conversation
```sql
SELECT 
  m.*,
  c.display_name AS sender_name
FROM messages m
LEFT JOIN contacts c ON c.messaging_id = m.sender_messaging_id
WHERE m.conversation_id = ?
ORDER BY m.timestamp ASC;
```

### Get session for a contact
```sql
SELECT * FROM sessions 
WHERE contact_messaging_id = ?
LIMIT 1;
```

---

## Security Checklist

- ✅ No plaintext message content stored
- ✅ All session keys encrypted at rest
- ✅ Private keys never in database (OS Keychain only)
- ✅ Media files encrypted separately on disk
- ✅ Database itself encrypted at rest
- ✅ Encryption keys stored in OS secure storage

---

## Implementation Notes

**Libraries to evaluate:**
- `@op-engineering/op-sqlite` - Fast SQLite with encryption support
- `react-native-quick-sqlite` - Alternative with good performance
- `react-native-keychain` - For database encryption key storage

**Encryption approach:**
1. Generate database encryption key on first app launch
2. Store in OS Keychain via react-native-keychain
3. Open SQLite with encryption key
4. Additional field-level encryption for sensitive data (session keys)

**Performance considerations:**
- Index on conversation_id + timestamp for fast message loading
- Limit in-memory message cache (e.g., last 100 messages per conversation)
- Lazy-load older messages on scroll
- Periodic cleanup of old media files
