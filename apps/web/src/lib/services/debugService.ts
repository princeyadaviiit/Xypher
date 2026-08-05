import { db } from '../db/schema'

/**
 * Debug utilities for troubleshooting
 * Use these in browser console: window.debugService.clearSessions()
 */

export const debugService = {
  /**
   * Clear all sessions - forces new session creation
   * Use when decryption fails
   */
  async clearSessions() {
    const count = await db.sessions.count()
    await db.sessions.clear()
    console.log(`✅ Cleared ${count} sessions`)
    return count
  },

  /**
   * Clear all messages - fresh start
   */
  async clearMessages() {
    const count = await db.messages.count()
    await db.messages.clear()
    console.log(`✅ Cleared ${count} messages`)
    return count
  },

  /**
   * Clear everything except identity
   */
  async clearAllData() {
    await db.sessions.clear()
    await db.messages.clear()
    await db.conversations.clear()
    await db.contacts.clear()
    console.log('✅ Cleared all data (identity preserved)')
  },

  /**
   * Nuclear option - clear everything including identity
   */
  async resetEverything() {
    await db.delete()
    console.log('✅ Database deleted - refresh page')
  }
}

// Expose to window for console access
if (typeof window !== 'undefined') {
  ;(window as any).debugService = debugService
}
