/**
 * Mock relay for Phase 0 demonstration
 * Simulates message transmission without actual network
 * 
 * In production, this would be replaced with:
 * - WebSocket client connecting to relay network
 * - Onion routing with 3-hop circuit building
 * - Message envelope protocol with routing headers
 */

interface MessageEnvelope {
  to: string // recipient messaging ID
  from: string // sender messaging ID
  payload: string // encrypted message content
  timestamp: number
}

class MockRelayNetwork {
  private messageQueue: Map<string, MessageEnvelope[]> = new Map()

  async sendMessage(envelope: MessageEnvelope): Promise<void> {
    console.log(`[MockRelay] Routing message from ${envelope.from} to ${envelope.to}`)
    
    // Simulate network latency (100ms)
    await new Promise(resolve => setTimeout(resolve, 100))
    
    // Queue message for recipient
    if (!this.messageQueue.has(envelope.to)) {
      this.messageQueue.set(envelope.to, [])
    }
    this.messageQueue.get(envelope.to)!.push(envelope)
    
    console.log(`[MockRelay] Message delivered to ${envelope.to}'s queue`)
  }

  async pollMessages(recipientId: string): Promise<MessageEnvelope[]> {
    const messages = this.messageQueue.get(recipientId) || []
    this.messageQueue.set(recipientId, []) // Clear queue
    return messages
  }

  getQueueStatus(): Record<string, number> {
    const status: Record<string, number> = {}
    for (const [id, msgs] of this.messageQueue.entries()) {
      status[id] = msgs.length
    }
    return status
  }
}

export const mockRelay = new MockRelayNetwork()
