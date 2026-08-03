#!/usr/bin/env node
/**
 * CipherChat Relay Server
 *
 * Simple WebSocket server that routes encrypted messages between clients.
 * Does NOT have access to message content (E2E encrypted).
 *
 * Responsibilities:
 * - Accept WebSocket connections from clients
 * - Authenticate clients via messaging ID
 * - Route message envelopes to recipient based on 'to' field
 * - Store messages for offline recipients (in-memory queue)
 * - Send queued messages when recipient reconnects
 */

import { WebSocketServer } from 'ws'

const PORT = process.env.PORT || 8080

// Connected clients: messagingId -> WebSocket
const clients = new Map()

// Offline message queues: messagingId -> MessageEnvelope[]
const messageQueues = new Map()

// Create WebSocket server
const wss = new WebSocketServer({ port: PORT })

console.log(`🚀 CipherChat Relay Server listening on ws://localhost:${PORT}`)

wss.on('connection', (ws) => {
  console.log('📱 New connection')

  let clientMessagingId = null

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString())

      // Handle authentication
      if (message.type === 'authenticate') {
        clientMessagingId = message.messagingId
        clients.set(clientMessagingId, ws)

        console.log(`✓ Client authenticated: ${clientMessagingId}`)

        // Send authentication confirmation
        ws.send(JSON.stringify({
          type: 'authenticated',
          messagingId: clientMessagingId,
          timestamp: Date.now(),
        }))

        // Deliver queued messages
        await deliverQueuedMessages(clientMessagingId, ws)
        return
      }

      // Handle message routing
      if (message.type === 'message') {
        const envelope = message

        if (!envelope.to || !envelope.from) {
          console.error('Invalid message envelope: missing to/from')
          return
        }

        console.log(`📨 Routing message ${envelope.messageId}: ${envelope.from} -> ${envelope.to}`)

        // Find recipient
        const recipientWs = clients.get(envelope.to)

        if (recipientWs && recipientWs.readyState === 1) {
          // Recipient is online - deliver immediately
          recipientWs.send(JSON.stringify(envelope))
          console.log(`✓ Delivered to ${envelope.to}`)
        } else {
          // Recipient is offline - queue message
          if (!messageQueues.has(envelope.to)) {
            messageQueues.set(envelope.to, [])
          }
          messageQueues.get(envelope.to).push(envelope)
          console.log(`📬 Queued for ${envelope.to} (offline)`)

          // Notify sender that message is queued
          if (clientMessagingId && clients.get(clientMessagingId)) {
            clients.get(clientMessagingId).send(JSON.stringify({
              type: 'queued',
              messageId: envelope.messageId,
              timestamp: Date.now(),
            }))
          }
        }
        return
      }

      // Handle other message types (receipts, typing, etc.)
      if (message.type === 'receipt' || message.type === 'typing') {
        const recipientWs = clients.get(message.to)
        if (recipientWs && recipientWs.readyState === 1) {
          recipientWs.send(data.toString())
        }
        return
      }

    } catch (error) {
      console.error('Error handling message:', error)
      ws.send(JSON.stringify({
        type: 'error',
        error: 'Invalid message format',
        timestamp: Date.now(),
      }))
    }
  })

  ws.on('close', () => {
    if (clientMessagingId) {
      clients.delete(clientMessagingId)
      console.log(`❌ Client disconnected: ${clientMessagingId}`)
    } else {
      console.log('❌ Unauthenticated client disconnected')
    }
  })

  ws.on('error', (error) => {
    console.error('WebSocket error:', error)
  })
})

async function deliverQueuedMessages(messagingId, ws) {
  const queue = messageQueues.get(messagingId)

  if (!queue || queue.length === 0) {
    return
  }

  console.log(`📬 Delivering ${queue.length} queued messages to ${messagingId}`)

  // Notify client about queued messages
  ws.send(JSON.stringify({
    type: 'queued_messages',
    queuedCount: queue.length,
    timestamp: Date.now(),
  }))

  // Send each queued message
  for (const envelope of queue) {
    try {
      ws.send(JSON.stringify(envelope))
      console.log(`✓ Delivered queued message ${envelope.messageId}`)
    } catch (error) {
      console.error('Failed to deliver queued message:', error)
    }
  }

  // Clear queue
  messageQueues.delete(messagingId)
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down relay server...')
  wss.close(() => {
    console.log('✓ Server closed')
    process.exit(0)
  })
})

// Health check endpoint (optional - for monitoring)
setInterval(() => {
  const stats = {
    connectedClients: clients.size,
    queuedMessages: Array.from(messageQueues.values()).reduce((sum, q) => sum + q.length, 0),
    uptime: process.uptime(),
  }

  if (clients.size > 0 || stats.queuedMessages > 0) {
    console.log(`📊 Stats: ${stats.connectedClients} clients, ${stats.queuedMessages} queued messages`)
  }
}, 30000) // Every 30 seconds
