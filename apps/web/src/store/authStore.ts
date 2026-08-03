import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AuthState {
  isOnboarded: boolean
  currentIdentityId: string | null
  isUnlocked: boolean
  privateKey: Uint8Array | null // Held in memory only, not persisted
  setOnboarded: (value: boolean) => void
  setCurrentIdentity: (id: string) => void
  setUnlocked: (value: boolean) => void
  setPrivateKey: (key: Uint8Array | null) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      isOnboarded: false,
      currentIdentityId: null,
      isUnlocked: false,
      privateKey: null,

      setOnboarded: (value) => set({ isOnboarded: value }),

      setCurrentIdentity: (id) => set({ currentIdentityId: id }),

      setUnlocked: (value) => set({ isUnlocked: value }),

      setPrivateKey: (key) => set({ privateKey: key }),

      logout: () => set({
        isOnboarded: false,
        currentIdentityId: null,
        isUnlocked: false,
        privateKey: null
      }),
    }),
    {
      name: 'cipherchat-auth',
      partialize: (state) => ({
        isOnboarded: state.isOnboarded,
        currentIdentityId: state.currentIdentityId,
        // privateKey is NOT persisted - only in memory
      }),
    }
  )
)
