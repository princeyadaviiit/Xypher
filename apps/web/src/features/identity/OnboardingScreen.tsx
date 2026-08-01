/**
 * Onboarding Screen - Identity Generation
 *
 * User flow:
 * 1. Create passphrase (minimum 12 chars, mixed case/numbers/symbols)
 * 2. Generate Ed25519 key pair (via libsodium.js)
 * 3. Encrypt private key with passphrase-derived key (Argon2id)
 * 4. Derive Messaging ID from public key
 * 5. Store encrypted identity in IndexedDB
 *
 * Security notes:
 * - Passphrase never stored, only held in memory during session
 * - Clear explanation that passphrase loss = identity loss (no recovery)
 * - This is a security downgrade vs native hardware keystore - documented to user
 */

export function OnboardingScreen() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      padding: '2rem',
      textAlign: 'center'
    }}>
      <h1>Welcome to CipherChat</h1>
      <p style={{ maxWidth: '600px', margin: '1rem 0' }}>
        Decentralized, end-to-end encrypted messaging with metadata protection.
      </p>

      <div style={{
        background: '#333',
        padding: '1.5rem',
        borderRadius: '8px',
        maxWidth: '500px',
        margin: '2rem 0'
      }}>
        <h2>🔐 Your Security Model</h2>
        <ul style={{ textAlign: 'left', margin: '1rem 0', lineHeight: '1.8' }}>
          <li>✓ No phone number required</li>
          <li>✓ No email required</li>
          <li>✓ Your keys, your data</li>
          <li>✓ Onion routing protects metadata</li>
        </ul>

        <div style={{
          background: '#4a4a4a',
          padding: '1rem',
          borderRadius: '4px',
          marginTop: '1rem',
          fontSize: '0.9rem'
        }}>
          <strong>⚠️ Important:</strong> You'll create a passphrase to encrypt your keys.
          <strong> If you lose it, your identity cannot be recovered.</strong> Choose a strong, unique passphrase.
        </div>
      </div>

      <button
        style={{
          padding: '1rem 2rem',
          fontSize: '1.1rem',
          background: '#007AFF',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer'
        }}
        onClick={() => alert('Onboarding flow will be implemented in Phase 1')}
      >
        Create Identity
      </button>

      <p style={{ fontSize: '0.8rem', color: '#888', marginTop: '2rem' }}>
        Phase 0 - Web Platform Spike
      </p>
    </div>
  )
}
