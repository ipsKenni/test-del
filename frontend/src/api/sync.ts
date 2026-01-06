// Sync Service - Handles synchronization between IndexedDB and API
import { db } from '@/db/indexeddb'
import { api } from '@/api/client'
import type { TodoList, Todo, SyncResult } from '@/types'

class SyncService {
  private isSyncing = false
  private syncInterval: number | null = null
  private online = navigator.onLine

  constructor() {
    window.addEventListener('online', () => {
      this.online = true
      this.sync()
    })
    window.addEventListener('offline', () => {
      this.online = false
    })
  }

  isOnline(): boolean {
    return this.online && api.isAuthenticated()
  }

  // ==========================================================================
  // Local Operations
  // ==========================================================================

  async createListLocally(name: string): Promise<TodoList> {
    const now = new Date().toISOString()
    const localId = db.generateUUID()

    const todoList: TodoList = {
      id: localId,
      name,
      todos_count: 0,
      created_at: now,
      updated_at: now,
      _localId: localId,
      _synced: false,
    }

    await db.saveTodoList(todoList)
    return todoList
  }

  async updateListLocally(localId: string, name: string): Promise<TodoList | undefined> {
    const todoList = await db.getTodoList(localId)
    if (!todoList) return undefined

    // If synced and online, update on server first
    if (this.isOnline() && todoList._synced && typeof todoList.id === 'number') {
      try {
        await api.updateList(todoList.id, name)
      } catch (error) {
        console.error('Failed to update list on server:', error)
        // Continue with local update anyway
      }
    }

    todoList.name = name
    todoList.updated_at = new Date().toISOString()
    // Keep synced status if it was synced
    if (typeof todoList.id !== 'number') {
      todoList._synced = false
    }

    await db.saveTodoList(todoList)
    return todoList
  }

  async deleteListLocally(localId: string): Promise<void> {
    const todoList = await db.getTodoList(localId)
    if (!todoList) return

    // If synced and online, delete on server first
    if (this.isOnline() && todoList._synced && typeof todoList.id === 'number') {
      try {
        await api.deleteList(todoList.id)
      } catch (error) {
        console.error('Failed to delete list on server:', error)
        // Continue with local delete anyway
      }
    }

    await db.deleteTodoList(localId)
  }

  async createTodoLocally(listLocalId: string, title: string): Promise<Todo> {
    const now = new Date().toISOString()
    const localId = db.generateUUID()
    const todoList = await db.getTodoList(listLocalId)

    const todo: Todo = {
      id: localId,
      title,
      completed_at: null,
      is_completed: false,
      todo_list_id: todoList?.id || listLocalId,
      created_at: now,
      updated_at: now,
      _localId: localId,
      _synced: false,
    }

    await db.saveTodo(todo)

    if (todoList) {
      todoList.todos_count = (todoList.todos_count || 0) + 1
      await db.saveTodoList(todoList)
    }

    return todo
  }

  async completeTodoLocally(localId: string): Promise<Todo | undefined> {
    const todo = await db.getTodo(localId)
    if (!todo) return undefined

    // If synced and online, complete on server first
    if (this.isOnline() && todo._synced && typeof todo.id === 'number') {
      try {
        await api.completeTodo(todo.id)
      } catch (error) {
        console.error('Failed to complete todo on server:', error)
        // Continue with local update anyway
      }
    }

    todo.completed_at = new Date().toISOString()
    todo.is_completed = true
    todo._synced = typeof todo.id === 'number' // Keep synced if it was synced

    await db.saveTodo(todo)

    const lists = await db.getAllTodoLists()
    const list = lists.find(l => l.id === todo.todo_list_id || l._localId === todo.todo_list_id)
    if (list) {
      list.todos_count = Math.max(0, (list.todos_count || 1) - 1)
      await db.saveTodoList(list)
    }

    return todo
  }

  async deleteTodoLocally(localId: string): Promise<void> {
    const todo = await db.getTodo(localId)
    if (!todo) return

    // If synced and online, delete on server first
    if (this.isOnline() && todo._synced && typeof todo.id === 'number') {
      try {
        await api.deleteTodo(todo.id)
      } catch (error) {
        console.error('Failed to delete todo on server:', error)
        // Continue with local delete anyway
      }
    }

    await db.deleteTodo(localId)
  }

  // ==========================================================================
  // Sync Operations
  // ==========================================================================

  async sync(): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      synced: 0,
      failed: 0,
      errors: [],
    }

    if (this.isSyncing || !this.isOnline()) {
      return result
    }

    this.isSyncing = true

    try {
      // 1. Push unsynced local data to server
      await this.pushUnsyncedData(result)

      // 2. Pull server data (replaces all synced local data)
      await this.pullServerData()

      result.success = result.failed === 0
    } catch (error) {
      result.success = false
      result.errors.push(error instanceof Error ? error.message : 'Unknown error')
    } finally {
      this.isSyncing = false
    }

    return result
  }

  private async pushUnsyncedData(result: SyncResult): Promise<void> {
    // Get all unsynced lists
    const allLists = await db.getAllTodoLists()
    const unsyncedLists = allLists.filter(list => !list._synced && typeof list.id === 'string')

    for (const list of unsyncedLists) {
      try {
        // Create on server
        const serverList = await api.createList(list.name)
        
        // Update local with server ID
        list.id = serverList.id
        list._synced = true
        await db.saveTodoList(list)
        
        result.synced++

        // Now sync todos for this list
        const listTodos = await db.getTodosByListId(list._localId!)
        for (const todo of listTodos) {
          if (!todo._synced && typeof todo.id === 'string') {
            try {
              const serverTodo = await api.createTodo(serverList.id as number, todo.title)
              todo.id = serverTodo.id
              todo.todo_list_id = serverList.id as number
              todo._synced = true
              await db.saveTodo(todo)
              result.synced++
            } catch (todoError) {
              result.failed++
              result.errors.push(`Failed to sync todo: ${todo.title}`)
            }
          }
        }
      } catch (error) {
        result.failed++
        result.errors.push(`Failed to sync list: ${list.name}`)
      }
    }

    // Sync todos for already-synced lists
    const syncedLists = allLists.filter(list => list._synced && typeof list.id === 'number')
    for (const list of syncedLists) {
      const listTodos = await db.getTodosByListId(list._localId!)
      for (const todo of listTodos) {
        if (!todo._synced && typeof todo.id === 'string') {
          try {
            const serverTodo = await api.createTodo(list.id as number, todo.title)
            todo.id = serverTodo.id
            todo.todo_list_id = list.id as number
            todo._synced = true
            await db.saveTodo(todo)
            result.synced++
          } catch (todoError) {
            result.failed++
            result.errors.push(`Failed to sync todo: ${todo.title}`)
          }
        }
      }
    }
  }

  private async pullServerData(): Promise<void> {
    // Clear all synced data first
    await db.clearSyncedData()

    // Fetch and save server data
    const serverLists = await api.getLists()

    for (const serverList of serverLists) {
      const listToSave: TodoList = {
        ...serverList,
        _localId: db.generateUUID(),
        _synced: true,
        _deleted: false,
      }

      await db.saveTodoList(listToSave)

      // Fetch todos for this list
      const serverTodos = await api.getTodos(serverList.id as number)
      
      for (const serverTodo of serverTodos) {
        const todoToSave: Todo = {
          ...serverTodo,
          _localId: db.generateUUID(),
          _synced: true,
          _deleted: false,
        }
        await db.saveTodo(todoToSave)
      }
    }
  }

  // ==========================================================================
  // Initial Data Load
  // ==========================================================================

  async loadInitialData(): Promise<{ lists: TodoList[]; isFromServer: boolean }> {
    if (this.isOnline()) {
      try {
        await this.sync()
        const lists = await db.getAllTodoLists()
        return { lists, isFromServer: true }
      } catch (error) {
        console.warn('Failed to sync with server, using local data:', error)
      }
    }

    const lists = await db.getAllTodoLists()
    return { lists, isFromServer: false }
  }

  // ==========================================================================
  // Auto Sync
  // ==========================================================================

  startAutoSync(intervalMs = 30000): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval)
    }
    this.syncInterval = window.setInterval(() => {
      if (this.isOnline()) {
        this.sync()
      }
    }, intervalMs)
  }

  stopAutoSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval)
      this.syncInterval = null
    }
  }
}

export const syncService = new SyncService()
export default syncService
