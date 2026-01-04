// Auth Store - Manages authentication state
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { User, LoginCredentials } from '@/types'
import { api } from '@/api/client'
import { db } from '@/db/indexeddb'
import { syncService } from '@/api/sync'

export const useAuthStore = defineStore('auth', () => {
  // State - User type is partial as API may return partial data
  const user = ref<Partial<User> | null>(null)
  const initialized = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  // Getters
  const isAuthenticated = computed(() => !!user.value)
  const userName = computed(() => user.value?.name || '')

  // Actions
  async function initialize(): Promise<void> {
    if (initialized.value) return

    loading.value = true
    error.value = null

    try {
      // Check if we have a stored token
      const token = await db.getMeta<string>('token')
      if (token) {
        api.setToken(token)
        // Try to get user info from server
        if (navigator.onLine) {
          try {
            const userData = await api.getMe()
            user.value = userData
          } catch {
            // Token might be expired
            api.setToken(null)
          }
        } else {
          // Offline - load user from local storage
          const storedUser = await db.getMeta<User>('user')
          if (storedUser) {
            user.value = storedUser
          }
        }
      }
    } catch (err) {
      console.error('Auth initialization error:', err)
    } finally {
      initialized.value = true
      loading.value = false
    }
  }

  async function login(credentials: LoginCredentials): Promise<boolean> {
    loading.value = true
    error.value = null

    try {
      await api.login(credentials)
      const userData = await api.getMe()
      user.value = userData

      // Store user locally for offline access
      await db.setMeta('user', userData)

      // Clear old synced data before fresh sync
      await db.clearSyncedData()

      // Start auto sync
      syncService.startAutoSync()

      // Initial sync
      await syncService.sync()

      return true
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      error.value = axiosError.response?.data?.error || 'Anmeldung fehlgeschlagen'
      return false
    } finally {
      loading.value = false
    }
  }

  async function logout(): Promise<void> {
    loading.value = true

    try {
      await api.logout()
    } catch {
      // Ignore logout errors
    } finally {
      user.value = null
      await db.deleteMeta('user')
      syncService.stopAutoSync()
      loading.value = false
    }
  }

  async function refreshToken(): Promise<boolean> {
    try {
      await api.refresh()
      return true
    } catch {
      // Token refresh failed - logout
      await logout()
      return false
    }
  }

  // Listen for auth expiration events
  if (typeof window !== 'undefined') {
    window.addEventListener('auth:expired', () => {
      user.value = null
      error.value = 'Sitzung abgelaufen. Bitte erneut anmelden.'
    })
  }

  return {
    // State
    user,
    initialized,
    loading,
    error,
    // Getters
    isAuthenticated,
    userName,
    // Actions
    initialize,
    login,
    logout,
    refreshToken,
  }
})
