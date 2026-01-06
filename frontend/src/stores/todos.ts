// Pinia Store: Todos
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { TodoList, Todo, ListMergeCandidate, MergeDecision } from '@/domain'
import { todoListService, syncService } from '@/application'
import { apiRepository, localStorageRepository } from '@/infrastructure'

export const useTodosStore = defineStore('todos', () => {
  // ==========================================================================
  // State
  // ==========================================================================
  
  const lists = ref<TodoList[]>([])
  const currentList = ref<TodoList | null>(null)
  const todos = ref<Todo[]>([])
  const deletedTodos = ref<Todo[]>([])
  
  const loading = ref(false)
  const error = ref<string | null>(null)
  const isOnline = ref(navigator.onLine)
  const lastSynced = ref<Date | null>(null)
  
  // Merge dialog state
  const showMergeDialog = ref(false)
  const mergeCandidates = ref<ListMergeCandidate[]>([])

  // ==========================================================================
  // Getters
  // ==========================================================================

  const activeLists = computed(() => 
    lists.value.filter(l => !l.deleted)
  )

  const activeTodos = computed(() =>
    todos.value
      .filter(t => !t.isCompleted && !t.deleted)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  )

  const completedTodos = computed(() =>
    todos.value
      .filter(t => t.isCompleted && !t.deleted)
      .sort((a, b) => new Date(b.completedAt || b.updatedAt).getTime() - new Date(a.completedAt || a.updatedAt).getTime())
  )

  const locallyDeletedTodos = computed(() =>
    deletedTodos.value.filter(t => t.deleted)
  )

  const pendingSyncCount = computed(() => {
    const unsyncedLists = lists.value.filter(l => !l.synced || l.pendingAction)
    const unsyncedTodos = todos.value.filter(t => !t.synced || t.pendingAction)
    return unsyncedLists.length + unsyncedTodos.length
  })

  const hasUnsyncedData = computed(() => pendingSyncCount.value > 0)

  // ==========================================================================
  // Actions: Lists
  // ==========================================================================

  async function loadLists(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const loadedLists = await todoListService.getAllLists()
      console.log('loadLists: Loaded lists from local storage:', loadedLists)
      lists.value = loadedLists
    } catch (err) {
      error.value = 'Fehler beim Laden der Listen'
      console.error('Error loading lists:', err)
    } finally {
      loading.value = false
    }
  }

  async function loadList(localId: string): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const list = await todoListService.getList(localId)
      if (list) {
        currentList.value = list
        todos.value = await todoListService.getTodosByList(localId)
        deletedTodos.value = await todoListService.getDeletedTodosByList(localId)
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
      const newList = await todoListService.createList(name)
      lists.value.unshift(newList)
      
      // If online and authenticated, sync immediately
      if (isOnline.value && apiRepository.isAuthenticated()) {
        await sync()
        // Refresh to get server ID
        await loadLists()
      }
      
      return newList
    } catch (err) {
      error.value = 'Fehler beim Erstellen der Liste'
      console.error('Error creating list:', err)
      return null
    }
  }

  async function updateList(localId: string, name: string): Promise<TodoList | null> {
    error.value = null

    try {
      const updatedList = await todoListService.updateList(localId, name)
      if (updatedList) {
        const index = lists.value.findIndex(l => l.localId === localId)
        if (index !== -1) {
          lists.value[index] = updatedList
        }
        if (currentList.value?.localId === localId) {
          currentList.value = updatedList
        }
      }
      return updatedList || null
    } catch (err) {
      error.value = 'Fehler beim Aktualisieren der Liste'
      console.error('Error updating list:', err)
      return null
    }
  }

  async function deleteList(localId: string): Promise<void> {
    error.value = null

    try {
      await todoListService.deleteList(localId)
      lists.value = lists.value.filter(l => l.localId !== localId)
      
      if (currentList.value?.localId === localId) {
        currentList.value = null
        todos.value = []
        deletedTodos.value = []
      }
    } catch (err) {
      error.value = 'Fehler beim Löschen der Liste'
      console.error('Error deleting list:', err)
    }
  }

  // ==========================================================================
  // Actions: Todos
  // ==========================================================================

  async function createTodo(title: string): Promise<Todo | null> {
    if (!currentList.value) {
      error.value = 'Keine Liste ausgewählt'
      return null
    }

    error.value = null

    try {
      const newTodo = await todoListService.createTodo(currentList.value.localId, title)
      todos.value.push(newTodo)
      
      // Update list count
      if (currentList.value) {
        currentList.value.todosCount = (currentList.value.todosCount || 0) + 1
      }

      // If online and authenticated, sync immediately
      if (isOnline.value && apiRepository.isAuthenticated()) {
        await sync()
        // Refresh todos to get server IDs
        if (currentList.value) {
          todos.value = await todoListService.getTodosByList(currentList.value.localId)
        }
      }

      return newTodo
    } catch (err) {
      error.value = 'Fehler beim Erstellen des Todos'
      console.error('Error creating todo:', err)
      return null
    }
  }

  async function toggleTodo(localId: string): Promise<void> {
    error.value = null

    try {
      const updatedTodo = await todoListService.toggleTodo(localId)
      if (updatedTodo) {
        const index = todos.value.findIndex(t => t.localId === localId)
        if (index !== -1) {
          todos.value[index] = updatedTodo
        }

        // Update list count
        if (currentList.value) {
          if (updatedTodo.isCompleted) {
            currentList.value.todosCount = Math.max(0, (currentList.value.todosCount || 1) - 1)
          } else {
            currentList.value.todosCount = (currentList.value.todosCount || 0) + 1
          }
        }
      }
    } catch (err) {
      error.value = 'Fehler beim Ändern des Todo-Status'
      console.error('Error toggling todo:', err)
    }
  }

  async function completeTodo(localId: string): Promise<void> {
    error.value = null

    try {
      const completedTodo = await todoListService.completeTodo(localId)
      if (completedTodo) {
        const index = todos.value.findIndex(t => t.localId === localId)
        if (index !== -1) {
          todos.value[index] = completedTodo
        }

        // Update list count
        if (currentList.value) {
          currentList.value.todosCount = Math.max(0, (currentList.value.todosCount || 1) - 1)
        }
      }
    } catch (err) {
      error.value = 'Fehler beim Abschließen des Todos'
      console.error('Error completing todo:', err)
    }
  }

  async function deleteTodo(localId: string): Promise<void> {
    error.value = null

    try {
      const deletedTodo = await todoListService.deleteTodo(localId)
      todos.value = todos.value.filter(t => t.localId !== localId)
      
      if (deletedTodo) {
        deletedTodos.value.push(deletedTodo)
      }
    } catch (err) {
      error.value = 'Fehler beim Löschen des Todos'
      console.error('Error deleting todo:', err)
    }
  }

  async function permanentlyDeleteTodo(localId: string): Promise<void> {
    error.value = null

    try {
      await todoListService.permanentlyDeleteTodo(localId)
      deletedTodos.value = deletedTodos.value.filter(t => t.localId !== localId)
    } catch (err) {
      error.value = 'Fehler beim endgültigen Löschen des Todos'
      console.error('Error permanently deleting todo:', err)
    }
  }

  async function restoreTodo(localId: string): Promise<void> {
    error.value = null

    try {
      const restoredTodo = await todoListService.restoreTodo(localId)
      if (restoredTodo) {
        deletedTodos.value = deletedTodos.value.filter(t => t.localId !== localId)
        todos.value.push(restoredTodo)
      }
    } catch (err) {
      error.value = 'Fehler beim Wiederherstellen des Todos'
      console.error('Error restoring todo:', err)
    }
  }

  // ==========================================================================
  // Actions: Sync
  // ==========================================================================

  async function sync(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      // If online and authenticated, do a full sync
      if (isOnline.value && apiRepository.isAuthenticated()) {
        const result = await syncService.sync()
        if (result.success) {
          lastSynced.value = new Date()
        } else if (result.errors.length > 0) {
          error.value = `Sync fehlgeschlagen: ${result.errors.join(', ')}`
        }
      }
      
      // Always refresh data from local storage
      await loadLists()
      if (currentList.value) {
        await loadList(currentList.value.localId)
      }
    } catch (err) {
      error.value = 'Sync fehlgeschlagen'
      console.error('Sync error:', err)
    } finally {
      loading.value = false
    }
  }

  async function initialSync(): Promise<void> {
    console.log('initialSync: Starting...', { isAuthenticated: apiRepository.isAuthenticated() })
    
    if (!apiRepository.isAuthenticated()) {
      console.log('initialSync: Not authenticated, skipping')
      return
    }

    loading.value = true
    error.value = null

    try {
      console.log('initialSync: Calling syncService.initialSync()')
      const { needsMerge, candidates } = await syncService.initialSync()
      console.log('initialSync: Result:', { needsMerge, candidatesCount: candidates.length })
      
      if (needsMerge && candidates.length > 0) {
        mergeCandidates.value = candidates
        showMergeDialog.value = true
      } else {
        lastSynced.value = new Date()
        console.log('initialSync: Calling loadLists()')
        await loadLists()
      }
    } catch (err) {
      error.value = 'Initial sync fehlgeschlagen'
      console.error('Initial sync error:', err)
    } finally {
      loading.value = false
    }
  }

  async function executeMerge(decisions: MergeDecision[]): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const result = await syncService.executeMergeDecisions(decisions)
      
      if (result.success) {
        showMergeDialog.value = false
        mergeCandidates.value = []
        lastSynced.value = new Date()
        
        // Pull latest server data
        await sync()
        await loadLists()
      } else if (result.errors.length > 0) {
        error.value = `Merge fehlgeschlagen: ${result.errors.join(', ')}`
      }
    } catch (err) {
      error.value = 'Merge fehlgeschlagen'
      console.error('Merge error:', err)
    } finally {
      loading.value = false
    }
  }

  function cancelMerge(): void {
    showMergeDialog.value = false
    mergeCandidates.value = []
  }

  async function uploadSelectedLists(selectedListIds: string[]): Promise<void> {
    loading.value = true
    error.value = null

    try {
      // Upload selected lists, delete non-selected
      await syncService.uploadSelectedLists(selectedListIds, mergeCandidates.value)
      
      showMergeDialog.value = false
      mergeCandidates.value = []
      lastSynced.value = new Date()
      
      await loadLists()
    } catch (err) {
      error.value = 'Upload fehlgeschlagen'
      console.error('Upload error:', err)
    } finally {
      loading.value = false
    }
  }

  async function clearAllData(): Promise<void> {
    // Clear all local storage data
    await localStorageRepository.clearAllData()
    
    // Reset store state
    lists.value = []
    currentList.value = null
    todos.value = []
    deletedTodos.value = []
    lastSynced.value = null
    showMergeDialog.value = false
    mergeCandidates.value = []
    error.value = null
  }

  async function clearSyncedData(): Promise<void> {
    try {
      // Clear only synced data, keep unsynced local data
      await localStorageRepository.clearSyncedData()
      // Reload to show only remaining unsynced data
      await loadLists()
      currentList.value = null
      todos.value = []
      deletedTodos.value = []
      lastSynced.value = null
      showMergeDialog.value = false
      mergeCandidates.value = []
      error.value = null
    } catch (err) {
      error.value = 'Fehler beim Löschen der synchronisierten Daten'
      console.error('Error clearing synced data:', err)
    }
  }

  // ==========================================================================
  // Event Listeners
  // ==========================================================================

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      isOnline.value = true
      // Auto-sync when coming online
      if (apiRepository.isAuthenticated()) {
        sync()
      }
    })
    window.addEventListener('offline', () => {
      isOnline.value = false
    })
  }

  // ==========================================================================
  // Return
  // ==========================================================================

  return {
    // State
    lists,
    currentList,
    todos,
    deletedTodos,
    loading,
    error,
    isOnline,
    lastSynced,
    showMergeDialog,
    mergeCandidates,
    
    // Getters
    activeLists,
    activeTodos,
    completedTodos,
    locallyDeletedTodos,
    pendingSyncCount,
    hasUnsyncedData,
    
    // Actions
    loadLists,
    loadList,
    createList,
    updateList,
    deleteList,
    createTodo,
    toggleTodo,
    completeTodo,
    deleteTodo,
    permanentlyDeleteTodo,
    restoreTodo,
    sync,
    initialSync,
    executeMerge,
    cancelMerge,
    uploadSelectedLists,
    clearAllData,
    clearSyncedData,
  }
})
