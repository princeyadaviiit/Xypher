import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuthStore } from './store/authStore'
import { useThemeStore } from './store/themeStore'
import { useNetworkService } from './hooks/useNetworkService'
import { OnboardingScreen } from './screens/OnboardingScreen'
import { ChatListScreen } from './screens/ChatListScreen'
import { ConversationScreen } from './screens/ConversationScreen'
import { ContactsScreen } from './screens/ContactsScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { MainLayout } from './components/MainLayout'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

function App() {
  const { isOnboarded } = useAuthStore()
  const { initTheme } = useThemeStore()

  // Initialize theme on app mount
  useEffect(() => {
    initTheme()
  }, [initTheme])

  // Initialize network service when user is unlocked
  useNetworkService()

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {!isOnboarded ? (
            <>
              <Route path="/onboarding" element={<OnboardingScreen />} />
              <Route path="*" element={<Navigate to="/onboarding" replace />} />
            </>
          ) : (
            <Route path="/" element={<MainLayout />}>
              <Route index element={<ChatListScreen />} />
              <Route path="chat/:conversationId" element={<ConversationScreen />} />
              <Route path="contacts" element={<ContactsScreen />} />
              <Route path="settings" element={<SettingsScreen />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          )}
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
