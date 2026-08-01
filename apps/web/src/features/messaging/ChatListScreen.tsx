/**
 * Chat List Screen - Main messaging interface
 *
 * Shows list of conversations with:
 * - Last message preview
 * - Unread count
 * - Timestamp
 *
 * All data comes from encrypted IndexedDB
 */

export function ChatListScreen() {
  return (
    <div style={{ padding: '2rem' }}>
      <h1>CipherChat</h1>
      <p style={{ color: '#888', marginBottom: '2rem' }}>
        Decentralized messaging with onion-routed metadata protection
      </p>

      <div style={{
        background: '#333',
        padding: '2rem',
        borderRadius: '8px',
        maxWidth: '600px'
      }}>
        <h2>🚀 Phase 0 - Documentation Complete</h2>
        <p style={{ marginTop: '1rem', lineHeight: '1.6' }}>
          All architectural documentation has been updated for the web platform pivot:
        </p>
        <ul style={{ marginTop: '1rem', lineHeight: '1.8' }}>
          <li>✅ TRD.md - Technical requirements for web</li>
          <li>✅ PRD.md - Product spec with blockchain isolation</li>
          <li>✅ Architecture.md - Complete system design</li>
          <li>✅ ADR 001 - Onion routing specification</li>
        </ul>

        <div style={{
          background: '#4a4a4a',
          padding: '1rem',
          borderRadius: '4px',
          marginTop: '1.5rem'
        }}>
          <strong>Next Steps:</strong>
          <ol style={{ marginTop: '0.5rem', marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li>Implement libsodium.js crypto module</li>
            <li>Create IndexedDB storage layer</li>
            <li>Build onion routing client prototype</li>
            <li>Deploy test relay network</li>
            <li>Measure performance → Go/No-Go decision</li>
          </ol>
        </div>
      </div>
    </div>
  )
}
