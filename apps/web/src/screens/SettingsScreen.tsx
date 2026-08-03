import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { useThemeStore } from '../store/themeStore'
import { getIdentityById } from '../lib/services/identityService'
import { Button } from '../components/Button'
import styles from './SettingsScreen.module.css'

export const SettingsScreen = () => {
  const navigate = useNavigate()
  const { logout, currentIdentityId } = useAuthStore()
  const { theme, setTheme } = useThemeStore()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [messagingId, setMessagingId] = useState('Loading...')
  const [publicKey, setPublicKey] = useState('Loading...')

  useEffect(() => {
    loadIdentity()
  }, [currentIdentityId])

  const loadIdentity = async () => {
    if (!currentIdentityId) return

    try {
      const identity = await getIdentityById(currentIdentityId)
      if (identity) {
        setMessagingId(identity.messagingId)
        setPublicKey(identity.publicKey)
      }
    } catch (error) {
      console.error('Failed to load identity:', error)
      setMessagingId('Error loading ID')
      setPublicKey('Error loading key')
    }
  }

  const handleLogout = () => {
    logout()
    navigate('/onboarding')
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    // TODO: Show toast notification
    alert('Copied to clipboard!')
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Settings</h1>
      </div>

      <div className={styles.content}>
        {/* Profile Section */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Profile</h2>
          
          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>Messaging ID</div>
              <div className={styles.settingValue}>{messagingId}</div>
            </div>
            <button
              className={styles.iconButton}
              onClick={() => copyToClipboard(messagingId)}
              aria-label="Copy Messaging ID"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>

          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>Public Key</div>
              <div className={styles.settingValue} style={{ fontSize: '12px', wordBreak: 'break-all' }}>
                {publicKey}
              </div>
              <div className={styles.settingDescription}>Share this with contacts to enable encrypted messaging</div>
            </div>
            <button
              className={styles.iconButton}
              onClick={() => copyToClipboard(publicKey)}
              aria-label="Copy Public Key"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>
        </section>

        {/* Appearance Section */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Appearance</h2>
          
          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>Theme</div>
              <div className={styles.settingDescription}>Choose your preferred color scheme</div>
            </div>
            <select 
              className={styles.select}
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </div>
        </section>

        {/* Privacy Section */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Privacy & Security</h2>
          
          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>Encrypted Storage</div>
              <div className={styles.settingDescription}>All data is encrypted with your passphrase</div>
            </div>
            <div className={styles.badge}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Active
            </div>
          </div>

          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>End-to-End Encryption</div>
              <div className={styles.settingDescription}>Messages are encrypted before sending</div>
            </div>
            <div className={styles.badge}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              Enabled
            </div>
          </div>
        </section>

        {/* About Section */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>About</h2>
          
          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>Version</div>
              <div className={styles.settingValue}>0.1.0 (Phase 0)</div>
            </div>
          </div>

          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <div className={styles.settingLabel}>Platform</div>
              <div className={styles.settingValue}>Web (React + Vite)</div>
            </div>
          </div>
        </section>

        {/* Danger Zone */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Account</h2>
          
          <Button 
            variant="danger" 
            fullWidth 
            onClick={() => setShowLogoutConfirm(true)}
          >
            Logout
          </Button>
        </section>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className={styles.modalOverlay} onClick={() => setShowLogoutConfirm(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Confirm Logout</h2>
            </div>

            <div className={styles.modalContent}>
              <p className={styles.modalText}>
                Are you sure you want to logout? You'll need your passphrase to log back in.
              </p>

              <div className={styles.modalActions}>
                <Button variant="ghost" onClick={() => setShowLogoutConfirm(false)} fullWidth>
                  Cancel
                </Button>
                <Button variant="danger" onClick={handleLogout} fullWidth>
                  Logout
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
