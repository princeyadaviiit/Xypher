import { useEffect } from 'react'
import { useAuthStore } from '../store/authStore'
import { getNetworkService, resetNetworkService } from '../lib/network/networkService'
import { db } from '../lib/db/schema'

/**
 * Hook to manage network service lifecycle
 * Initializes connection when user is unlocked, disconnects on logout
 */
export function useNetworkService() {
  const { isUnlocked, currentIdentityId } = useAuthStore()

  useEffect(() => {
    let isActive = true

    async function initNetwork() {
      if (!isUnlocked || !currentIdentityId) {
        // User logged out or locked - disconnect
        resetNetworkService()
        return
      }

      try {
        // Get current identity for messaging ID
        const identity = await db.identities.get(currentIdentityId)
        if (!identity) {
          console.error('Current identity not found')
          return
        }

        // Initialize network service with user's messaging ID
        const networkService = getNetworkService()

        // Use env var for relay URL in production, localhost for dev
        const relayUrl = import.meta.env.VITE_RELAY_URL || 'ws://localhost:8080'

        if (isActive) {
          await networkService.initialize(identity.messagingId, relayUrl)
          console.log('✓ Network service connected')
        }
      } catch (error) {
        console.error('Failed to initialize network service:', error)
        // Network failure is non-fatal - app still works locally
      }
    }

    initNetwork()

    return () => {
      isActive = false
    }
  }, [isUnlocked, currentIdentityId])
}
