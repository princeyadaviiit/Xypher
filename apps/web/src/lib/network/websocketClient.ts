/**
 * WebSocket Client for CipherChat Relay Network
 *
 * Manages connection to relay server, handles message sending/receiving,
 * and provides offline queue functionality.
 */

import { createMessageEnvelope, type MessageEnvelope, type WireMessage } from './messageEnvelope'

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface WebSocketClientConfig {
  relayUrl: string
  messagingId: string
  reconnectDelay?: number // ms between reconnection attempts
  maxReconnectAttempts?: number
}

export type MessageHandler = (envelope: MessageEnvelope) => void | Promise<void>

export class WebSocketClient {
  private ws: WebSocket | null = null
  private config: Required<WebSocketClientConfig>
  private state: ConnectionState = 'disconnected'
  private messageHandlers: Set<MessageHandler> = new Set()
  private offlineQueue: MessageEnvelope[] = []
  private reconnectAttempts = 0
  private reconnectTimer: number | null = null

  constructor(config: WebSocketClientConfig) {
    this.config = {
      ...config,
      reconnectDelay: config.reconnectDelay ?? 3000,
      maxReconnectAttempts: config.maxReconnectAttempts ?? 10,
    }
  }

  /**
   * Connect to the relay server
   */
  async connect(): Promise<void> {
    if (this.state === 'connected' || this.state === 'connecting') {
      return
    }

    this.setState('connecting')

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.config.relayUrl)

        this.ws.onopen = () => {
          this.setState('connected')
          this.reconnectAttempts = 0
          this.authenticate()
          this.flushOfflineQueue()
          resolve()
        }

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data)
        }

        this.ws.onerror = (error) => {
          console.error('WebSocket error:', error)
          this.setState('error')
          reject(new Error('WebSocket connection failed'))
        }

        this.ws.onclose = () => {
          this.setState('disconnected')
          this.scheduleReconnect()
        }
      } catch (error) {
        this.setState('error')
        reject(error)
      }
    })
  }

  /**
   * Disconnect from relay server
   */
  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }

    if (this.ws) {
      this.ws.close()
      this.ws = null
    }

    this.setState('disconnected')
  }

  /**
   * Send a message envelope through the relay
   */
  async sendMessage(envelope: MessageEnvelope): Promise<void> {
    if (this.state !== 'connected' || !this.ws) {
      // Queue message for later delivery
      this.offlineQueue.push(envelope)
      console.log('Message queued (offline):', envelope.messageId)
      return
    }

    try {
      this.ws.send(JSON.stringify(envelope))
    } catch (error) {
      console.error('Failed to send message:', error)
      // Add to offline queue for retry
      this.offlineQueue.push(envelope)
      throw error
    }
  }

  /**
   * Register a handler for incoming messages
   */
  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.add(handler)

    // Return unsubscribe function
    return () => {
      this.messageHandlers.delete(handler)
    }
  }

  /**
   * Get current connection state
   */
  getState(): ConnectionState {
    return this.state
  }

  /**
   * Get number of queued messages
   */
  getQueuedMessageCount(): number {
    return this.offlineQueue.length
  }

  // Private methods

  private setState(newState: ConnectionState): void {
    if (this.state !== newState) {
      this.state = newState
      console.log('WebSocket state changed:', newState)
    }
  }

  private authenticate(): void {
    if (!this.ws || this.state !== 'connected') return

    const authMessage = {
      type: 'authenticate',
      messagingId: this.config.messagingId,
      timestamp: Date.now(),
    }

    this.ws.send(JSON.stringify(authMessage))
  }

  private handleMessage(data: string): void {
    try {
      const message: WireMessage = JSON.parse(data)

      // Handle server control messages
      if ('type' in message) {
        switch (message.type) {
          case 'authenticated':
            console.log('Authenticated with relay server')
            break
          case 'error':
            console.error('Server error:', message.error)
            break
          case 'queued_messages':
            console.log('Server has queued messages:', message.queuedCount)
            break
          case 'message':
            // Incoming message envelope - pass to handlers
            this.notifyHandlers(message as MessageEnvelope)
            break
        }
      }
    } catch (error) {
      console.error('Failed to parse message:', error)
    }
  }

  private notifyHandlers(envelope: MessageEnvelope): void {
    this.messageHandlers.forEach((handler) => {
      try {
        handler(envelope)
      } catch (error) {
        console.error('Message handler error:', error)
      }
    })
  }

  private flushOfflineQueue(): void {
    if (this.offlineQueue.length === 0) return

    console.log(`Flushing ${this.offlineQueue.length} queued messages`)

    const queue = [...this.offlineQueue]
    this.offlineQueue = []

    queue.forEach((envelope) => {
      this.sendMessage(envelope).catch((error) => {
        console.error('Failed to send queued message:', error)
      })
    })
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached')
      return
    }

    this.reconnectAttempts++
    const delay = this.config.reconnectDelay * this.reconnectAttempts

    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`)

    this.reconnectTimer = window.setTimeout(() => {
      this.connect().catch((error) => {
        console.error('Reconnection failed:', error)
      })
    }, delay)
  }
}

// Singleton instance
let clientInstance: WebSocketClient | null = null

/**
 * Get or create the WebSocket client singleton
 */
export function getWebSocketClient(config?: WebSocketClientConfig): WebSocketClient {
  if (!clientInstance && config) {
    clientInstance = new WebSocketClient(config)
  }

  if (!clientInstance) {
    throw new Error('WebSocket client not initialized. Call with config first.')
  }

  return clientInstance
}

/**
 * Reset the WebSocket client (for testing or logout)
 */
export function resetWebSocketClient(): void {
  if (clientInstance) {
    clientInstance.disconnect()
    clientInstance = null
  }
}
