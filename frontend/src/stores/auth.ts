// Auth Store - Manages authentication state
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { apiRepository } from '@/infrastructure'
import { useTodosStore } from './todos'

export interface User {
  id: number
  name: string
  email: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export const useAuthStore = defineStore('auth', () => {
  // State
  const user = ref<User | null>(null)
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
      const token = apiRepository.getToken()
      console.log('auth.initialize: Token found:', !!token)
      const todosStore = useTodosStore()
      if (token) {
        // Try to get user info from server
        if (navigator.onLine) {
          try {
            const userData = await apiRepository.getUser()
            console.log('auth.initialize: User data fetched:', userData)
            user.value = userData
            // Trigger initial sync after successful auth restore
            await todosStore.initialSync()
          } catch (err) {
            console.error('auth.initialize: Failed to get user, token might be expired:', err)
            // Token might be expired
            apiRepository.setToken(null)
            user.value = null
            // Token ungültig: gesyncte Daten entfernen
            await todosStore.clearSyncedData()
          }
        } else {
          // Offline - wir haben ein Token, können es aber nicht prüfen
          user.value = { id: 0, name: 'Offline User', email: '' } as User
        }
      } else {
        // Kein Token: gesyncte Daten entfernen
        await todosStore.clearSyncedData()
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
      console.log('auth.login: Attempting login...')
      const response = await apiRepository.login(credentials.email, credentials.password)
      console.log('auth.login: Login successful, user:', response.user)
      user.value = response.user

      // Trigger initial sync with merge dialog if needed
      console.log('auth.login: Triggering initialSync...')
      const todosStore = useTodosStore()
      await todosStore.initialSync()
      console.log('auth.login: initialSync completed')

      return true
    } catch (err: unknown) {
      const errorObj = err as { message?: string }
      error.value = errorObj.message || 'Anmeldung fehlgeschlagen'
      console.error('auth.login: Error:', err)
      return false
    } finally {
      loading.value = false
    }
  }

  async function register(name: string, email: string, password: string): Promise<boolean> {
    loading.value = true
    error.value = null

    try {
      const response = await apiRepository.register(name, email, password)
      user.value = response.user

      // Trigger initial sync with merge dialog if needed
      const todosStore = useTodosStore()
      await todosStore.initialSync()

      return true
    } catch (err: unknown) {
      const errorObj = err as { message?: string }
      error.value = errorObj.message || 'Registrierung fehlgeschlagen'
      return false
    } finally {
      loading.value = false
    }
  }

  async function logout(): Promise<void> {
    loading.value = true

    try {
      await apiRepository.logout()
    } catch {
      // Ignore logout errors
    } finally {
      user.value = null
      loading.value = false
      
      // Clear only synced data on logout, keep unsynced local data
      const todosStore = useTodosStore()
      await todosStore.clearSyncedData()
      
      // Clear last sync time
      localStorage.removeItem('last_sync_time')
    }
  }

  // Listen for auth expiration events
  if (typeof window !== 'undefined') {
    window.addEventListener('auth:expired', async () => {
      user.value = null
      error.value = 'Sitzung abgelaufen. Bitte erneut anmelden.'
      // Gesyncte Daten entfernen
      const todosStore = useTodosStore()
      await todosStore.clearSyncedData()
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
    register,
    logout,
  }
})
