import { create } from 'zustand'

interface UIState {
  isSidebarOpen: boolean
  isTyping: Record<string, boolean>
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  setTyping: (conversationId: string, isTyping: boolean) => void
}

export const useUIStore = create<UIState>((set) => ({
  isSidebarOpen: true,
  isTyping: {},
  
  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  
  setSidebarOpen: (open) => set({ isSidebarOpen: open }),
  
  setTyping: (conversationId, isTyping) =>
    set((state) => ({
      isTyping: {
        ...state.isTyping,
        [conversationId]: isTyping,
      },
    })),
}))
