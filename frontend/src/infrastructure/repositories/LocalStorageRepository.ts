// Infrastructure: Local Storage Repository using IndexedDB
import type { Todo, TodoList, SyncOperation } from '@/domain'
import { todoToLegacy, todoFromLegacy, todoListToLegacy, todoListFromLegacy } from '@/domain'

const DB_NAME = 'offtodo-db'
const DB_VERSION = 2

interface DBSchema {
  todoLists: any
  todos: any
  syncQueue: SyncOperation
}

class LocalStorageRepository {
  private db: IDBDatabase | null = null
  private initPromise: Promise<IDBDatabase> | null = null

  generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0
      const v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
  }

  private async getDB(): Promise<IDBDatabase> {
    if (this.db) return this.db
    if (this.initPromise) return this.initPromise

    this.initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        this.db = request.result
        resolve(this.db)
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result

        if (!db.objectStoreNames.contains('todoLists')) {
          db.createObjectStore('todoLists', { keyPath: '_localId' })
        }
        if (!db.objectStoreNames.contains('todos')) {
          db.createObjectStore('todos', { keyPath: '_localId' })
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          db.createObjectStore('syncQueue', { keyPath: 'id' })
        }
      }
    })

    return this.initPromise
  }

  private async transaction<T>(
    storeName: keyof DBSchema,
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest
  ): Promise<T> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode)
      const store = transaction.objectStore(storeName)
      const request = operation(store)

      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  // ==========================================================================
  // TodoList Operations
  // ==========================================================================

  async getAllLists(): Promise<TodoList[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todoLists', 'readonly')
      const store = transaction.objectStore('todoLists')
      const request = store.getAll()

      request.onsuccess = () => {
        const lists = (request.result || [])
          .filter((l: any) => !l._deleted)
          .map(todoListFromLegacy)
          .sort((a: TodoList, b: TodoList) => 
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
        resolve(lists)
      }
      request.onerror = () => reject(request.error)
    })
  }

  async getList(localId: string): Promise<TodoList | undefined> {
    const result = await this.transaction<any>('todoLists', 'readonly', (store) => store.get(localId))
    return result ? todoListFromLegacy(result) : undefined
  }

  async getListByServerId(serverId: number): Promise<TodoList | undefined> {
    const lists = await this.getAllLists()
    return lists.find(l => l.id === serverId)
  }

  async getListByLocalId(localId: string): Promise<TodoList | undefined> {
    return this.getList(localId)
  }

  async saveList(list: TodoList): Promise<TodoList> {
    const legacy = todoListToLegacy(list)
    await this.transaction('todoLists', 'readwrite', (store) => store.put(legacy))
    return list
  }

  async deleteList(localId: string): Promise<void> {
    const list = await this.getList(localId)
    if (list) {
      list.deleted = true
      await this.saveList(list)
    }
  }

  async hardDeleteList(localId: string): Promise<void> {
    await this.transaction('todoLists', 'readwrite', (store) => store.delete(localId))
  }

  async getUnsyncedLists(): Promise<TodoList[]> {
    const lists = await this.getAllLists()
    return lists.filter(l => !l.synced || l.pendingAction)
  }

  async getDeletedLists(): Promise<TodoList[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todoLists', 'readonly')
      const store = transaction.objectStore('todoLists')
      const request = store.getAll()

      request.onsuccess = () => {
        const lists = (request.result || [])
          .filter((l: any) => l._deleted)
          .map(todoListFromLegacy)
        resolve(lists)
      }
      request.onerror = () => reject(request.error)
    })
  }

  // ==========================================================================
  // Todo Operations
  // ==========================================================================

  async getAllTodos(): Promise<Todo[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todos', 'readonly')
      const store = transaction.objectStore('todos')
      const request = store.getAll()

      request.onsuccess = () => {
        const todos = (request.result || [])
          .filter((t: any) => !t._deleted)
          .map(todoFromLegacy)
          .sort((a: Todo, b: Todo) => 
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          )
        resolve(todos)
      }
      request.onerror = () => reject(request.error)
    })
  }

  async getTodo(localId: string): Promise<Todo | undefined> {
    const result = await this.transaction<any>('todos', 'readonly', (store) => store.get(localId))
    return result ? todoFromLegacy(result) : undefined
  }

  async getTodoByServerId(serverId: number): Promise<Todo | undefined> {
    const todos = await this.getAllTodos()
    return todos.find(t => t.id === serverId)
  }

  async getTodosByListLocalId(listLocalId: string): Promise<Todo[]> {
    const todos = await this.getAllTodos()
    const list = await this.getList(listLocalId)
    
    return todos.filter(t => {
      // Check listLocalId first (for offline-created todos)
      if (t.listLocalId === listLocalId) return true
      // Then check todoListId (might be the localId for offline lists)
      if (t.todoListId === listLocalId) return true
      // Finally check if todo belongs to list by server ID
      if (list?.id && t.todoListId === list.id) return true
      return false
    })
  }

  async getTodosByListServerId(serverId: number): Promise<Todo[]> {
    const todos = await this.getAllTodos()
    return todos.filter(t => t.todoListId === serverId)
  }

  async saveTodo(todo: Todo): Promise<Todo> {
    const legacy = todoToLegacy(todo)
    await this.transaction('todos', 'readwrite', (store) => store.put(legacy))
    return todo
  }

  async deleteTodo(localId: string): Promise<void> {
    const todo = await this.getTodo(localId)
    if (todo) {
      todo.deleted = true
      await this.saveTodo(todo)
    }
  }

  async hardDeleteTodo(localId: string): Promise<void> {
    await this.transaction('todos', 'readwrite', (store) => store.delete(localId))
  }

  async getUnsyncedTodos(): Promise<Todo[]> {
    const todos = await this.getAllTodos()
    return todos.filter(t => !t.synced || t.pendingAction)
  }

  async getDeletedTodos(): Promise<Todo[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todos', 'readonly')
      const store = transaction.objectStore('todos')
      const request = store.getAll()

      request.onsuccess = () => {
        const todos = (request.result || [])
          .filter((t: any) => t._deleted)
          .map(todoFromLegacy)
        resolve(todos)
      }
      request.onerror = () => reject(request.error)
    })
  }

  async getDeletedTodosByListLocalId(listLocalId: string): Promise<Todo[]> {
    const todos = await this.getDeletedTodos()
    const list = await this.getList(listLocalId)
    
    return todos.filter(t => {
      // Check listLocalId first (for offline-created todos)
      if (t.listLocalId === listLocalId) return true
      // Then check todoListId (might be the localId for offline lists)
      if (t.todoListId === listLocalId) return true
      // Finally check if todo belongs to list by server ID
      if (list?.id && t.todoListId === list.id) return true
      return false
    })
  }

  // ==========================================================================
  // Sync Queue Operations
  // ==========================================================================

  async addToSyncQueue(operation: SyncOperation): Promise<void> {
    await this.transaction('syncQueue', 'readwrite', (store) => store.put(operation))
  }

  async getSyncQueue(): Promise<SyncOperation[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('syncQueue', 'readonly')
      const store = transaction.objectStore('syncQueue')
      const request = store.getAll()

      request.onsuccess = () => {
        const operations = (request.result || []).sort(
          (a: SyncOperation, b: SyncOperation) => 
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        )
        resolve(operations)
      }
      request.onerror = () => reject(request.error)
    })
  }

  async removeSyncOperation(id: string): Promise<void> {
    await this.transaction('syncQueue', 'readwrite', (store) => store.delete(id))
  }

  async clearSyncQueue(): Promise<void> {
    await this.transaction('syncQueue', 'readwrite', (store) => store.clear())
  }

  async updateSyncOperation(operation: SyncOperation): Promise<void> {
    await this.transaction('syncQueue', 'readwrite', (store) => store.put(operation))
  }

  // ==========================================================================
  // Utility Operations
  // ==========================================================================

  async clearAllSyncedData(): Promise<void> {
    const lists = await this.getAllLists()
    const todos = await this.getAllTodos()

    for (const list of lists.filter(l => l.synced)) {
      await this.hardDeleteList(list.localId)
    }

    for (const todo of todos.filter(t => t.synced)) {
      await this.hardDeleteTodo(todo.localId)
    }
  }

  async clearAllData(): Promise<void> {
    await this.transaction('todoLists', 'readwrite', (store) => store.clear())
    await this.transaction('todos', 'readwrite', (store) => store.clear())
    await this.transaction('syncQueue', 'readwrite', (store) => store.clear())
  }

  /**
   * Clear only synced data, keep unsynced local data
   * Used when logging out to preserve offline work
   */
  async clearSyncedData(): Promise<void> {
    // Get all lists and todos
    const lists = await this.getAllLists()
    const todos = await this.getAllTodos()

    // Delete synced lists (keep unsynced)
    for (const list of lists) {
      if (list.synced && typeof list.id === 'number') {
        await this.hardDeleteList(list.localId)
      } else {
        // Reset server ID for unsynced lists so they can be uploaded again
        list.id = undefined
        list.synced = false
        await this.saveList(list)
      }
    }

    // Delete synced todos (keep unsynced)
    for (const todo of todos) {
      if (todo.synced && typeof todo.id === 'number') {
        await this.hardDeleteTodo(todo.localId)
      } else {
        // Reset server ID for unsynced todos
        todo.id = undefined
        todo.synced = false
        await this.saveTodo(todo)
      }
    }

    // Clear sync queue (it's user-specific)
    await this.transaction('syncQueue', 'readwrite', (store) => store.clear())
  }
}

export const localStorageRepository = new LocalStorageRepository()
