import { useState, useRef, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import {
  getMessagesByConversation,
  sendMessage as sendMessageService,
  getConversationById,
  markMessagesAsRead,
} from '../lib/services/messageService'
import { getContactById } from '../lib/services/contactService'
import type { Message as MessageType } from '../types'
import styles from './ConversationScreen.module.css'

export const ConversationScreen = () => {
  const { conversationId } = useParams()
  const navigate = useNavigate()
  const { currentIdentityId } = useAuthStore()
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<MessageType[]>([])
  const [contactName, setContactName] = useState('Contact')
  const [isTyping, setIsTyping] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (conversationId) {
      loadConversation()
      loadMessages(true) // Show loader on initial load

      // Poll for new messages every 1.5 seconds without showing loader
      const pollInterval = setInterval(() => {
        loadMessages(false) // Silent refresh
      }, 1500)

      // Cleanup interval on unmount
      return () => clearInterval(pollInterval)
    }
  }, [conversationId])

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const loadConversation = async () => {
    if (!conversationId) return

    try {
      const conversation = await getConversationById(conversationId)
      if (conversation?.contactId) {
        const contact = await getContactById(conversation.contactId)
        setContactName(
          contact?.displayName || contact?.username || contact?.messagingId || 'Contact'
        )
      }
    } catch (error) {
      console.error('Failed to load conversation:', error)
    }
  }

  const loadMessages = async (showLoader: boolean = true) => {
    if (!conversationId) return

    if (showLoader) {
      setIsLoading(true)
    }

    try {
      const msgs = await getMessagesByConversation(conversationId)
      setMessages(msgs)

      // Mark messages as read
      await markMessagesAsRead(conversationId)
    } catch (error) {
      console.error('Failed to load messages:', error)
    } finally {
      if (showLoader) {
        setIsLoading(false)
      }
    }
  }

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleSendMessage = async () => {
    if (!message.trim() || !conversationId || !currentIdentityId) return

    const content = message.trim()
    setMessage('')

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    try {
      await sendMessageService(conversationId, content, currentIdentityId)
      await loadMessages()
    } catch (error) {
      console.error('Failed to send message:', error)
      // TODO: Show error to user
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value)
    
    // Auto-resize textarea
    e.target.style.height = 'auto'
    e.target.style.height = `${e.target.scrollHeight}px`
  }

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp)
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    })
  }

  const renderMessageStatus = (status: MessageType['status']) => {
    switch (status) {
      case 'sending':
        return (
          <span className={styles.messageStatus}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
            </svg>
          </span>
        )
      case 'sent':
        return (
          <span className={styles.messageStatus}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
        )
      case 'delivered':
        return (
          <span className={styles.messageStatus}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12" />
              <polyline points="23 6 12 17 7 12" />
            </svg>
          </span>
        )
      case 'read':
        return (
          <span className={styles.messageStatus}>
            <svg viewBox="0 0 24 24" fill="currentColor">
              <polyline points="20 6 9 17 4 12" />
              <polyline points="23 6 12 17 7 12" />
            </svg>
          </span>
        )
      default:
        return null
    }
  }

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <button 
          className={styles.backButton}
          onClick={() => navigate('/')}
          aria-label="Back to chats"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </button>

        <div className={styles.avatar}>
          {contactName.substring(0, 2).toUpperCase()}
        </div>

        <div className={styles.contactInfo}>
          <div className={styles.contactName}>{contactName}</div>
          <div className={`${styles.contactStatus} ${isTyping ? styles.typing : ''}`}>
            {isTyping ? 'typing...' : 'online'}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className={styles.messages}>
        {isLoading ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyDescription}>Loading messages...</p>
          </div>
        ) : messages.length === 0 ? (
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
            <h2 className={styles.emptyTitle}>No messages yet</h2>
            <p className={styles.emptyDescription}>
              Send a message to start the conversation
            </p>
          </div>
        ) : (
          <>
            {messages.map((msg) => {
              const isSent = msg.senderId === currentIdentityId
              return (
                <div
                  key={msg.id}
                  className={`${styles.messageGroup} ${isSent ? styles.sent : styles.received}`}
                >
                  <div className={styles.messageBubble}>
                    <div className={styles.messageText}>{msg.content}</div>
                    <div className={styles.messageTime}>
                      {formatTime(msg.createdAt)}
                      {isSent && renderMessageStatus(msg.status)}
                    </div>
                  </div>
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input */}
      <div className={styles.inputContainer}>
        <div className={styles.inputWrapper}>
          <textarea
            ref={textareaRef}
            className={styles.messageInput}
            placeholder="Type a message..."
            value={message}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            rows={1}
          />
          <button
            className={styles.sendButton}
            onClick={handleSendMessage}
            disabled={!message.trim()}
            aria-label="Send message"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
