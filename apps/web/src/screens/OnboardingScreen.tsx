import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { Input } from '../components/Input'
import { useAuthStore } from '../store/authStore'
import { createIdentity, unlockIdentity, getAllIdentities } from '../lib/services/identityService'
import styles from './OnboardingScreen.module.css'

type Step = 'welcome' | 'choice' | 'create' | 'login' | 'success'

export const OnboardingScreen = () => {
  const navigate = useNavigate()
  const { setOnboarded, setCurrentIdentity, setUnlocked, setPrivateKey } = useAuthStore()
  const [step, setStep] = useState<Step>('welcome')
  const [passphrase, setPassphrase] = useState('')
  const [confirmPassphrase, setConfirmPassphrase] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [messagingId, setMessagingId] = useState('')
  const [error, setError] = useState('')
  const [hasExistingIdentity, setHasExistingIdentity] = useState(false)
  const [createdPrivateKey, setCreatedPrivateKey] = useState<Uint8Array | null>(null)

  useEffect(() => {
    checkForExistingIdentity()
  }, [])

  const checkForExistingIdentity = async () => {
    const identities = await getAllIdentities()
    setHasExistingIdentity(identities.length > 0)
  }

  const handleCreateIdentity = async () => {
    setError('')

    if (passphrase.length < 12) {
      setError('Passphrase must be at least 12 characters')
      return
    }

    if (passphrase !== confirmPassphrase) {
      setError('Passphrases do not match')
      return
    }

    setIsLoading(true)

    try {
      // Check if an identity already exists
      const existingIdentities = await getAllIdentities()
      if (existingIdentities.length > 0) {
        setError('An identity already exists on this device. Please login instead or clear your data.')
        setIsLoading(false)
        return
      }

      console.log('Creating identity...')
      console.log('window.sodium available?', typeof window.sodium !== 'undefined')
      const identity = await createIdentity(passphrase)
      console.log('Identity created:', identity.messagingId)

      // Unlock the identity immediately to get the private key
      const { privateKey } = await unlockIdentity(identity.id, passphrase)

      setMessagingId(identity.messagingId)
      setCurrentIdentity(identity.id)
      setCreatedPrivateKey(privateKey) // Store temporarily
      setStep('success')
    } catch (err) {
      console.error('Failed to create identity:', err)
      console.error('window.sodium status:', typeof window.sodium !== 'undefined' ? 'available' : 'not available')
      setError(`Failed to create identity: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setIsLoading(false)
    }
  }

  const handleLogin = async () => {
    setError('')

    if (!passphrase) {
      setError('Please enter your passphrase')
      return
    }

    setIsLoading(true)

    try {
      const identities = await getAllIdentities()
      if (identities.length === 0) {
        setError('No identity found. Please create one first.')
        setIsLoading(false)
        return
      }

      const identityId = identities[0].id
      const { identity, privateKey } = await unlockIdentity(identityId, passphrase)

      setCurrentIdentity(identity.id)
      setPrivateKey(privateKey)
      setOnboarded(true)
      setUnlocked(true)
      navigate('/')
    } catch (err) {
      setError('Incorrect passphrase. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleComplete = () => {
    if (createdPrivateKey) {
      setPrivateKey(createdPrivateKey)
    }
    setOnboarded(true)
    setUnlocked(true)
    navigate('/')
  }

  if (step === 'welcome') {
    return (
      <div className={styles.container}>
        <div className={styles.content}>
          <div className={styles.icon}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>

          <h1 className={styles.title}>Welcome to CipherChat</h1>
          <p className={styles.subtitle}>
            Your privacy-first, decentralized messaging platform
          </p>

          <div className={styles.features}>
            <div className={styles.feature}>
              <svg className={styles.featureIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <div className={styles.featureText}>
                <div className={styles.featureTitle}>End-to-End Encrypted</div>
                <div className={styles.featureDescription}>
                  Only you and your contacts can read your messages
                </div>
              </div>
            </div>

            <div className={styles.feature}>
              <svg className={styles.featureIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6l4 2" />
              </svg>
              <div className={styles.featureText}>
                <div className={styles.featureTitle}>No Phone Number Required</div>
                <div className={styles.featureDescription}>
                  Your identity is cryptographic, not tied to your phone
                </div>
              </div>
            </div>

            <div className={styles.feature}>
              <svg className={styles.featureIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
              <div className={styles.featureText}>
                <div className={styles.featureTitle}>Decentralized Network</div>
                <div className={styles.featureDescription}>
                  No central server owns your data or identity
                </div>
              </div>
            </div>
          </div>

          <div className={styles.actions}>
            <Button size="lg" fullWidth onClick={() => setStep('choice')}>
              Get Started
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'choice') {
    return (
      <div className={styles.container}>
        <div className={styles.content}>
          <h1 className={styles.title}>Welcome to CipherChat</h1>
          <p className={styles.subtitle}>
            {hasExistingIdentity
              ? 'Choose an option to continue'
              : 'Create your identity to get started'}
          </p>

          <div className={styles.actions}>
            <Button size="lg" fullWidth onClick={() => setStep('create')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: '8px' }}>
                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="8.5" cy="7" r="4" />
                <line x1="20" y1="8" x2="20" y2="14" />
                <line x1="23" y1="11" x2="17" y2="11" />
              </svg>
              Create New Identity
            </Button>

            {hasExistingIdentity && (
              <Button size="lg" fullWidth variant="secondary" onClick={() => setStep('login')}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: '8px' }}>
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <polyline points="10 17 15 12 10 7" />
                  <line x1="15" y1="12" x2="3" y2="12" />
                </svg>
                Login to Existing Identity
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="lg"
              fullWidth
              onClick={() => setStep('welcome')}
            >
              Back
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'login') {
    return (
      <div className={styles.container}>
        <div className={styles.content}>
          <h1 className={styles.title}>Welcome Back</h1>
          <p className={styles.subtitle}>
            Enter your passphrase to unlock your identity
          </p>

          <form className={styles.form} onSubmit={(e) => { e.preventDefault(); handleLogin(); }}>
            <Input
              type="password"
              label="Passphrase"
              placeholder="Enter your passphrase"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              fullWidth
              required
              autoFocus
              error={error}
            />

            <div className={styles.actions}>
              <Button
                type="submit"
                size="lg"
                fullWidth
                isLoading={isLoading}
              >
                Unlock Identity
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                fullWidth
                onClick={() => {
                  setStep('choice')
                  setPassphrase('')
                  setError('')
                }}
                disabled={isLoading}
              >
                Back
              </Button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  if (step === 'create') {
    return (
      <div className={styles.container}>
        <div className={styles.content}>
          <h1 className={styles.title}>Create Your Identity</h1>
          <p className={styles.subtitle}>
            Choose a strong passphrase to protect your identity
          </p>

          <div className={styles.disclaimer}>
            <strong>Important:</strong> Your passphrase encrypts your private keys. 
            If you lose it, you will lose access to your identity and messages. 
            There is no recovery option.
          </div>

          <form className={styles.form} onSubmit={(e) => { e.preventDefault(); handleCreateIdentity(); }}>
            <Input
              type="password"
              label="Passphrase"
              placeholder="Enter a strong passphrase (min 12 characters)"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              fullWidth
              required
              minLength={12}
              autoFocus
            />

            <Input
              type="password"
              label="Confirm Passphrase"
              placeholder="Re-enter your passphrase"
              value={confirmPassphrase}
              onChange={(e) => setConfirmPassphrase(e.target.value)}
              fullWidth
              required
              minLength={12}
              error={error}
            />

            <div className={styles.actions}>
              <Button 
                type="submit" 
                size="lg" 
                fullWidth 
                isLoading={isLoading}
              >
                Generate Identity
              </Button>
              <Button 
                type="button" 
                variant="ghost" 
                size="lg" 
                fullWidth 
                onClick={() => {
                  setStep('choice')
                  setPassphrase('')
                  setConfirmPassphrase('')
                  setError('')
                }}
                disabled={isLoading}
              >
                Back
              </Button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  if (step === 'success') {
    return (
      <div className={styles.container}>
        <div className={styles.content}>
          <div className={styles.success}>
            <svg className={styles.successIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <h1 className={styles.title}>Identity Created!</h1>
          </div>

          <p className={styles.subtitle}>
            Your Messaging ID is ready. Share it with others to start chatting.
          </p>

          <div className={styles.messagingId}>
            {messagingId}
          </div>

          <div className={styles.disclaimer}>
            Your Messaging ID is like your phone number, but cryptographic. 
            Share it with contacts to let them message you. You can find it 
            anytime in Settings.
          </div>

          <div className={styles.actions}>
            <Button size="lg" fullWidth onClick={handleComplete}>
              Start Messaging
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return null
}
