import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { Input } from '../components/Input'
import { getAllContacts, addContact as addContactService, deleteContact } from '../lib/services/contactService'
import { getConversationByContactId } from '../lib/services/contactService'
import { db } from '../lib/db/schema'
import type { Contact } from '../types'
import styles from './ContactsScreen.module.css'

export const ContactsScreen = () => {
  const navigate = useNavigate()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [showAddModal, setShowAddModal] = useState(false)
  const [messagingId, setMessagingId] = useState('')
  const [publicKey, setPublicKey] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadContacts()
  }, [])

  const loadContacts = async () => {
    const loadedContacts = await getAllContacts()
    setContacts(loadedContacts)
  }

  const filteredContacts = contacts.filter(contact => {
    const name = contact.displayName || contact.username || contact.messagingId
    return name.toLowerCase().includes(searchQuery.toLowerCase())
  })

  const handleAddContact = async () => {
    setError('')

    if (!messagingId.trim()) {
      setError('Please enter a Messaging ID')
      return
    }

    if (!messagingId.startsWith('cx_')) {
      setError('Invalid Messaging ID format. Must start with cx_')
      return
    }

    if (!publicKey.trim()) {
      setError('Please enter the Public Key')
      return
    }

    setIsLoading(true)

    try {
      await addContactService(messagingId, publicKey, displayName)
      await loadContacts()
      setShowAddModal(false)
      setMessagingId('')
      setPublicKey('')
      setDisplayName('')
    } catch (err: any) {
      setError(err.message || 'Failed to add contact')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteContact = async (contactId: string) => {
    if (window.confirm('Are you sure you want to delete this contact?')) {
      await deleteContact(contactId)
      await loadContacts()
    }
  }

  const handleMessageContact = async (contact: Contact) => {
    try {
      let conversation = await getConversationByContactId(contact.id)

      // If conversation doesn't exist, create it
      if (!conversation) {
        console.log('Creating conversation for contact:', contact.id)
        const newConversation = {
          id: crypto.randomUUID(),
          type: 'direct' as const,
          contactId: contact.id,
          participants: [contact.id],
          unreadCount: 0,
          createdAt: Date.now(),
        }
        await db.conversations.add(newConversation)
        conversation = newConversation
      }

      navigate(`/chat/${conversation.id}`)
    } catch (error) {
      console.error('Failed to open conversation:', error)
      setError('Failed to open conversation')
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Contacts</h1>
        <Button onClick={() => setShowAddModal(true)}>
          Add Contact
        </Button>
      </div>

      <div className={styles.searchContainer}>
        <svg 
          className={styles.searchIcon}
          width="20" 
          height="20" 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search contacts..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {filteredContacts.length === 0 ? (
        <div className={styles.emptyState}>
          <svg 
            className={styles.emptyIcon}
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
          >
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <h2 className={styles.emptyTitle}>No contacts yet</h2>
          <p className={styles.emptyDescription}>
            Add contacts by their Messaging ID or scan their QR code
          </p>
          <Button onClick={() => setShowAddModal(true)}>
            Add Your First Contact
          </Button>
        </div>
      ) : (
        <div className={styles.contactList}>
          {filteredContacts.map((contact) => (
            <div key={contact.id} className={styles.contactItem}>
              <div className={styles.avatar}>
                {(contact.displayName || contact.username || 'U').substring(0, 2).toUpperCase()}
              </div>
              <div className={styles.contactInfo}>
                <div className={styles.contactName}>
                  {contact.displayName || contact.username || 'Unknown'}
                </div>
                <div className={styles.contactId}>{contact.messagingId}</div>
              </div>
              <button
                className={styles.messageButton}
                onClick={() => handleMessageContact(contact)}
                aria-label="Message contact"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </button>
              <button
                className={styles.deleteButton}
                onClick={() => handleDeleteContact(contact.id)}
                aria-label="Delete contact"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add Contact Modal */}
      {showAddModal && (
        <div className={styles.modalOverlay} onClick={() => setShowAddModal(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Add Contact</h2>
              <button 
                className={styles.closeButton}
                onClick={() => setShowAddModal(false)}
                aria-label="Close"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={styles.modalContent}>
              <Input
                label="Messaging ID"
                placeholder="cx_XXXXXXXXXXXX"
                value={messagingId}
                onChange={(e) => setMessagingId(e.target.value)}
                fullWidth
                required
              />
              <Input
                label="Public Key (Base64)"
                placeholder="Paste their public key here"
                value={publicKey}
                onChange={(e) => setPublicKey(e.target.value)}
                fullWidth
                required
                error={error}
              />
              <Input
                label="Display Name (Optional)"
                placeholder="Enter a name for this contact"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                fullWidth
              />

              <div className={styles.modalActions}>
                <Button variant="ghost" onClick={() => {
                  setShowAddModal(false)
                  setMessagingId('')
                  setPublicKey('')
                  setDisplayName('')
                  setError('')
                }} fullWidth disabled={isLoading}>
                  Cancel
                </Button>
                <Button onClick={handleAddContact} fullWidth disabled={!messagingId.trim() || !publicKey.trim() || isLoading} isLoading={isLoading}>
                  Add Contact
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
