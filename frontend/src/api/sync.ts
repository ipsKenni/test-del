// Sync Service - Handles synchronization between IndexedDB and API
import { db } from '@/db/indexeddb'
import { api } from '@/api/client'
import type { TodoList, Todo, SyncOperation, SyncResult } from '@/types'

class SyncService {
  private isSyncing = false
  private syncInterval: number | null = null
  private online = navigator.onLine

  constructor() {
    // Listen for online/offline events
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
  // Local Operations (with sync queue)
  // ==========================================================================

  async createListLocally(name: string): Promise<TodoList> {
    const now = new Date().toISOString()
    const localId = db.generateUUID()

    const todoList: TodoList = {
      id: localId, // Use local ID until synced
      name,
      todos_count: 0,
      created_at: now,
      updated_at: now,
      _localId: localId,
      _synced: false,
    }

    await db.saveTodoList(todoList)

    // Add to sync queue if authenticated
    if (api.isAuthenticated()) {
      await db.addToSyncQueue({
        type: 'create',
        entity: 'todoList',
        localId,
        data: { name },
        timestamp: Date.now(),
      })
    }

    return todoList
  }

  async updateListLocally(localId: string, name: string): Promise<TodoList | undefined> {
    const todoList = await db.getTodoList(localId)
    if (!todoList) return undefined

    todoList.name = name
    todoList.updated_at = new Date().toISOString()
    todoList._synced = false

    await db.saveTodoList(todoList)

    if (api.isAuthenticated() && typeof todoList.id === 'number') {
      await db.addToSyncQueue({
        type: 'update',
        entity: 'todoList',
        localId,
        data: { id: todoList.id, name },
        timestamp: Date.now(),
      })
    }

    return todoList
  }

  async deleteListLocally(localId: string): Promise<void> {
    const todoList = await db.getTodoList(localId)
    if (!todoList) return

    await db.deleteTodoList(localId)

    if (api.isAuthenticated() && typeof todoList.id === 'number') {
      await db.addToSyncQueue({
        type: 'delete',
        entity: 'todoList',
        localId,
        data: { id: todoList.id },
        timestamp: Date.now(),
      })
    }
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

    // Update list count
    if (todoList) {
      todoList.todos_count = (todoList.todos_count || 0) + 1
      await db.saveTodoList(todoList)
    }

    if (api.isAuthenticated() && typeof todoList?.id === 'number') {
      await db.addToSyncQueue({
        type: 'create',
        entity: 'todo',
        localId,
        data: { list_id: todoList.id, title },
        timestamp: Date.now(),
      })
    }

    return todo
  }

  async completeTodoLocally(localId: string): Promise<Todo | undefined> {
    const todo = await db.getTodo(localId)
    if (!todo) return undefined

    todo.completed_at = new Date().toISOString()
    todo.is_completed = true
    todo._synced = false

    await db.saveTodo(todo)

    // Update list count
    const lists = await db.getAllTodoLists()
    const list = lists.find(l => l.id === todo.todo_list_id || l._localId === todo.todo_list_id)
    if (list) {
      list.todos_count = Math.max(0, (list.todos_count || 1) - 1)
      await db.saveTodoList(list)
    }

    if (api.isAuthenticated() && typeof todo.id === 'number') {
      await db.addToSyncQueue({
        type: 'complete',
        entity: 'todo',
        localId,
        data: { id: todo.id },
        timestamp: Date.now(),
      })
    }

    return todo
  }

  async deleteTodoLocally(localId: string): Promise<void> {
    const todo = await db.getTodo(localId)
    if (!todo) return

    await db.deleteTodo(localId)

    if (api.isAuthenticated() && typeof todo.id === 'number') {
      await db.addToSyncQueue({
        type: 'delete',
        entity: 'todo',
        localId,
        data: { id: todo.id },
        timestamp: Date.now(),
      })
    }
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
      // 1. Push local changes to server
      await this.pushLocalChanges(result)

      // 2. Pull server data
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

  private async pushLocalChanges(result: SyncResult): Promise<void> {
    const queue = await db.getSyncQueue()

    for (const operation of queue) {
      try {
        await this.processOperation(operation)
        await db.removeFromSyncQueue(operation.localId)
        result.synced++
      } catch (error) {
        // Bei 404 Fehlern: Operation aus Queue entfernen (Item existiert nicht mehr)
        const axiosError = error as { response?: { status?: number } }
        if (axiosError.response?.status === 404) {
          console.warn(`Sync: Item not found (404), removing from queue: ${operation.entity} ${operation.type}`)
          await db.removeFromSyncQueue(operation.localId)
          result.synced++
        } else {
          result.failed++
          result.errors.push(
            `Failed to sync ${operation.entity} (${operation.type}): ${error instanceof Error ? error.message : 'Unknown error'}`
          )
        }
      }
    }
  }

  private async processOperation(operation: SyncOperation): Promise<void> {
    switch (operation.entity) {
      case 'todoList':
        await this.processTodoListOperation(operation)
        break
      case 'todo':
        await this.processTodoOperation(operation)
        break
    }
  }

  private async processTodoListOperation(operation: SyncOperation): Promise<void> {
    const data = operation.data as Partial<TodoList> & { name?: string; id?: number }

    switch (operation.type) {
      case 'create': {
        const serverList = await api.createList(data.name!)
        // Update local record with server ID
        const localList = await db.getTodoList(operation.localId)
        if (localList) {
          localList.id = serverList.id
          localList._synced = true
          await db.saveTodoList(localList)
        }
        break
      }
      case 'update':
        if (typeof data.id === 'number') {
          await api.updateList(data.id, data.name!)
        }
        break
      case 'delete':
        if (typeof data.id === 'number') {
          await api.deleteList(data.id)
        }
        break
    }
  }

  private async processTodoOperation(operation: SyncOperation): Promise<void> {
    const data = operation.data as Partial<Todo> & { list_id?: number; id?: number; title?: string }

    switch (operation.type) {
      case 'create': {
        if (typeof data.list_id === 'number') {
          const serverTodo = await api.createTodo(data.list_id, data.title!)
          // Update local record with server ID
          const localTodo = await db.getTodo(operation.localId)
          if (localTodo) {
            localTodo.id = serverTodo.id
            localTodo._synced = true
            await db.saveTodo(localTodo)
          }
        }
        break
      }
      case 'complete':
        if (typeof data.id === 'number') {
          await api.completeTodo(data.id)
        }
        break
      case 'delete':
        if (typeof data.id === 'number') {
          await api.deleteTodo(data.id)
        }
        break
    }
  }

  private async pullServerData(): Promise<void> {
    // Fetch all lists from server
    const serverLists = await api.getLists()

    // Merge: Server-Daten mit lokalen Daten synchronisieren
    for (const serverList of serverLists) {
      const listToSave: TodoList = {
        ...serverList,
        _synced: true,
        _deleted: false,
      }

      // Upsert: aktualisiert existierende oder erstellt neue
      await db.upsertTodoListByServerId(listToSave)

      // Fetch todos for each list
      const serverTodos = await api.getTodos(serverList.id as number)
      for (const serverTodo of serverTodos) {
        const todoToSave: Todo = {
          ...serverTodo,
          _synced: true,
          _deleted: false,
        }
        // Upsert: aktualisiert existierende oder erstellt neue
        await db.upsertTodoByServerId(todoToSave)
      }
    }
  }

  // ==========================================================================
  // Initial Data Load
  // ==========================================================================

  async loadInitialData(): Promise<{ lists: TodoList[]; isFromServer: boolean }> {
    // Try to load from server first
    if (this.isOnline()) {
      try {
        await this.sync()
        const lists = await db.getAllTodoLists()
        return { lists, isFromServer: true }
      } catch (error) {
        console.warn('Failed to sync with server, using local data:', error)
      }
    }

    // Fall back to local data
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

// Singleton instance
export const syncService = new SyncService()
export default syncService
