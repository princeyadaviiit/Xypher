import { Routes, Route, Navigate } from 'react-router-dom'
import { OnboardingScreen } from '@/features/identity/OnboardingScreen'
import { ChatListScreen } from '@/features/messaging/ChatListScreen'

/**
 * Main application router
 *
 * Messaging routes are separate from wallet routes to enforce blockchain isolation
 */
export function AppRouter() {
  // TODO: Check if user has completed onboarding
  const isOnboarded = false

  if (!isOnboarded) {
    return (
      <Routes>
        <Route path="/onboarding" element={<OnboardingScreen />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      {/* Messaging routes - no blockchain imports */}
      <Route path="/" element={<ChatListScreen />} />
      <Route path="/chat/:conversationId" element={<div>Conversation (TODO)</div>} />
      <Route path="/contacts" element={<div>Contacts (TODO)</div>} />
      <Route path="/settings" element={<div>Settings (TODO)</div>} />

      {/* Wallet routes - isolated section */}
      <Route path="/wallet/*" element={<div>Wallet & Identity (TODO)</div>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
