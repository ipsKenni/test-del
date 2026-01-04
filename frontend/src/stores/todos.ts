// Todos Store - Manages todo lists and todos with Local-First approach
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { TodoList, Todo } from '@/types'
import { db } from '@/db/indexeddb'
import { syncService } from '@/api/sync'

export const useTodosStore = defineStore('todos', () => {
  // State
  const lists = ref<TodoList[]>([])
  const currentList = ref<TodoList | null>(null)
  const todos = ref<Todo[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const isOnline = ref(navigator.onLine)
  const lastSynced = ref<Date | null>(null)

  // Getters
  const activeLists = computed(() =>
    lists.value.filter(l => !l._deleted)
  )

  const activeTodos = computed(() =>
    todos.value.filter(t => !t._deleted && !t.is_completed)
  )

  const completedTodos = computed(() =>
    todos.value.filter(t => !t._deleted && t.is_completed)
  )

  const pendingSyncCount = computed(async () => {
    const queue = await db.getSyncQueue()
    return queue.length
  })

  // Actions
  async function loadLists(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const { lists: loadedLists, isFromServer } = await syncService.loadInitialData()
      lists.value = loadedLists
      if (isFromServer) {
        lastSynced.value = new Date()
      }
    } catch (err) {
      error.value = 'Fehler beim Laden der Listen'
      console.error('Error loading lists:', err)
      // Try to load from local DB as fallback
      lists.value = await db.getAllTodoLists()
    } finally {
      loading.value = false
    }
  }

  async function loadList(localId: string): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const list = await db.getTodoList(localId)
      if (list) {
        currentList.value = list
        
        // Wenn online und authentifiziert, lade Todos vom Server
        if (syncService.isOnline() && typeof list.id === 'number') {
          try {
            await syncService.sync()
          } catch (e) {
            console.warn('Sync failed, using local data:', e)
          }
        }
        
        // Load todos for this list from IndexedDB
        const allTodos = await db.getTodosByListId(list._localId || String(list.id))
        todos.value = allTodos
      }
    } catch (err) {
      error.value = 'Fehler beim Laden der Liste'
      console.error('Error loading list:', err)
    } finally {
      loading.value = false
    }
  }

  async function createList(name: string): Promise<TodoList | null> {
    error.value = null

    try {
      const newList = await syncService.createListLocally(name)
      lists.value.push(newList)

      // Try to sync immediately if online
      if (syncService.isOnline()) {
        await syncService.sync()
        // Refresh lists to get server IDs
        const freshLists = await db.getAllTodoLists()
        lists.value = freshLists
      }

      return newList
    } catch (err) {
      error.value = 'Fehler beim Erstellen der Liste'
      console.error('Error creating list:', err)
      return null
    }
  }

  async function updateList(localId: string, name: string): Promise<void> {
    error.value = null

    try {
      const updatedList = await syncService.updateListLocally(localId, name)
      if (updatedList) {
        const index = lists.value.findIndex(l => l._localId === localId)
        if (index !== -1) {
          lists.value[index] = updatedList
        }
        if (currentList.value?._localId === localId) {
          currentList.value = updatedList
        }
      }

      if (syncService.isOnline()) {
        await syncService.sync()
      }
    } catch (err) {
      error.value = 'Fehler beim Aktualisieren der Liste'
      console.error('Error updating list:', err)
    }
  }

  async function deleteList(localId: string): Promise<void> {
    error.value = null

    try {
      await syncService.deleteListLocally(localId)
      lists.value = lists.value.filter(l => l._localId !== localId)

      if (currentList.value?._localId === localId) {
        currentList.value = null
        todos.value = []
      }

      if (syncService.isOnline()) {
        await syncService.sync()
      }
    } catch (err) {
      error.value = 'Fehler beim Löschen der Liste'
      console.error('Error deleting list:', err)
    }
  }

  async function createTodo(title: string): Promise<Todo | null> {
    if (!currentList.value?._localId) {
      error.value = 'Keine Liste ausgewählt'
      return null
    }

    error.value = null

    try {
      const newTodo = await syncService.createTodoLocally(currentList.value._localId, title)
      todos.value.push(newTodo)

      // Update list count
      if (currentList.value) {
        currentList.value.todos_count = (currentList.value.todos_count || 0) + 1
      }

      if (syncService.isOnline()) {
        await syncService.sync()
        // Refresh todos to get server IDs
        if (currentList.value) {
          const freshTodos = await db.getTodosByListId(currentList.value._localId!)
          todos.value = freshTodos
        }
      }

      return newTodo
    } catch (err) {
      error.value = 'Fehler beim Erstellen des Todos'
      console.error('Error creating todo:', err)
      return null
    }
  }

  async function completeTodo(localId: string): Promise<void> {
    error.value = null

    try {
      const completedTodo = await syncService.completeTodoLocally(localId)
      if (completedTodo) {
        const index = todos.value.findIndex(t => t._localId === localId)
        if (index !== -1) {
          todos.value[index] = completedTodo
        }

        // Update list count
        if (currentList.value) {
          currentList.value.todos_count = Math.max(0, (currentList.value.todos_count || 1) - 1)
        }
      }

      if (syncService.isOnline()) {
        await syncService.sync()
      }
    } catch (err) {
      error.value = 'Fehler beim Abschließen des Todos'
      console.error('Error completing todo:', err)
    }
  }

  async function deleteTodo(localId: string): Promise<void> {
    error.value = null

    try {
      await syncService.deleteTodoLocally(localId)
      todos.value = todos.value.filter(t => t._localId !== localId)

      if (syncService.isOnline()) {
        await syncService.sync()
      }
    } catch (err) {
      error.value = 'Fehler beim Löschen des Todos'
      console.error('Error deleting todo:', err)
    }
  }

  async function sync(): Promise<void> {
    if (!syncService.isOnline()) {
      error.value = 'Keine Verbindung zum Server'
      return
    }

    loading.value = true
    error.value = null

    try {
      const result = await syncService.sync()
      if (result.success) {
        lastSynced.value = new Date()
        // Refresh data from IndexedDB
        lists.value = await db.getAllTodoLists()
        if (currentList.value) {
          await loadList(currentList.value._localId!)
        }
      } else {
        error.value = `Sync fehlgeschlagen: ${result.errors.join(', ')}`
      }
    } catch (err) {
      error.value = 'Sync fehlgeschlagen'
      console.error('Sync error:', err)
    } finally {
      loading.value = false
    }
  }

  // Online/offline event listeners
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      isOnline.value = true
    })
    window.addEventListener('offline', () => {
      isOnline.value = false
    })
  }

  return {
    // State
    lists,
    currentList,
    todos,
    loading,
    error,
    isOnline,
    lastSynced,
    // Getters
    activeLists,
    activeTodos,
    completedTodos,
    pendingSyncCount,
    // Actions
    loadLists,
    loadList,
    createList,
    updateList,
    deleteList,
    createTodo,
    completeTodo,
    deleteTodo,
    sync,
  }
})
