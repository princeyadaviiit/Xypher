import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { getAllConversations } from '../lib/services/messageService'
import { getContactById } from '../lib/services/contactService'
import type { Conversation } from '../types'
import styles from './ChatListScreen.module.css'

interface ChatItem extends Conversation {
  contactName?: string
}

export const ChatListScreen = () => {
  const navigate = useNavigate()
  const [chats, setChats] = useState<ChatItem[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadChats()
  }, [])

  const loadChats = async () => {
    setIsLoading(true)
    try {
      const conversations = await getAllConversations()

      // Enrich conversations with contact names
      const enriched = await Promise.all(
        conversations.map(async (conv) => {
          if (conv.contactId) {
            const contact = await getContactById(conv.contactId)
            return {
              ...conv,
              contactName: contact?.displayName || contact?.username || contact?.messagingId,
            }
          }
          return { ...conv, contactName: 'Unknown' }
        })
      )

      setChats(enriched)
    } catch (error) {
      console.error('Failed to load chats:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const filteredChats = chats.filter(chat =>
    (chat.contactName || '').toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleNewChat = () => {
    navigate('/contacts')
  }

  const formatTime = (timestamp?: number) => {
    if (!timestamp) return ''
    const date = new Date(timestamp)
    const now = new Date()
    const diff = now.getTime() - date.getTime()

    if (diff < 60000) return 'Just now'
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    if (diff < 604800000) return date.toLocaleDateString('en-US', { weekday: 'short' })
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <h1 className={styles.title}>Chats</h1>
          <button 
            className={styles.newChatButton}
            onClick={handleNewChat}
            aria-label="New chat"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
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
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyDescription}>Loading conversations...</p>
        </div>
      ) : filteredChats.length === 0 ? (
        <div className={styles.emptyState}>
          <svg 
            className={styles.emptyIcon}
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <h2 className={styles.emptyTitle}>No conversations yet</h2>
          <p className={styles.emptyDescription}>
            Start a new conversation by adding contacts and sending your first message
          </p>
          <Button onClick={handleNewChat}>
            Add Contacts
          </Button>
        </div>
      ) : (
        <div className={styles.chatList}>
          {filteredChats.map((chat) => (
            <Link
              key={chat.id}
              to={`/chat/${chat.id}`}
              className={styles.chatItem}
            >
              <div className={styles.avatar}>
                {(chat.contactName || 'U').substring(0, 2).toUpperCase()}
              </div>
              <div className={styles.chatContent}>
                <div className={styles.chatHeader}>
                  <span className={styles.chatName}>{chat.contactName}</span>
                  <span className={styles.chatTime}>{formatTime(chat.lastMessageAt)}</span>
                </div>
                <div className={styles.chatPreview}>
                  <span className={styles.lastMessage}>
                    {chat.lastMessage?.content || 'No messages yet'}
                  </span>
                  {chat.unreadCount > 0 && (
                    <span className={styles.unreadBadge}>{chat.unreadCount}</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
