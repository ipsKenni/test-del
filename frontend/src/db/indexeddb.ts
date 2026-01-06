// Custom IndexedDB Wrapper for OffTodo
// Local-First Storage with Sync Support

import type { TodoList, Todo, SyncOperation } from '@/types'

const DB_NAME = 'offtodo'
const DB_VERSION = 1

// IndexedDB database schema:
// - todoLists: TodoList items
// - todos: Todo items
// - syncQueue: SyncOperation items
// - meta: { key: string; value: unknown }

class IndexedDBManager {
  private db: IDBDatabase | null = null
  private dbReady: Promise<IDBDatabase>

  constructor() {
    this.dbReady = this.initDB()
  }

  private initDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onerror = () => {
        console.error('IndexedDB error:', request.error)
        reject(request.error)
      }

      request.onsuccess = () => {
        this.db = request.result
        resolve(this.db)
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result

        // TodoLists store
        if (!db.objectStoreNames.contains('todoLists')) {
          const todoListsStore = db.createObjectStore('todoLists', { keyPath: '_localId' })
          todoListsStore.createIndex('id', 'id', { unique: false })
          todoListsStore.createIndex('synced', '_synced', { unique: false })
        }

        // Todos store
        if (!db.objectStoreNames.contains('todos')) {
          const todosStore = db.createObjectStore('todos', { keyPath: '_localId' })
          todosStore.createIndex('id', 'id', { unique: false })
          todosStore.createIndex('todoListId', 'todo_list_id', { unique: false })
          todosStore.createIndex('synced', '_synced', { unique: false })
        }

        // Sync queue store
        if (!db.objectStoreNames.contains('syncQueue')) {
          const syncStore = db.createObjectStore('syncQueue', { keyPath: 'localId' })
          syncStore.createIndex('timestamp', 'timestamp', { unique: false })
          syncStore.createIndex('entity', 'entity', { unique: false })
        }

        // Meta store (for auth tokens, settings, etc.)
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' })
        }
      }
    })
  }

  private async getDB(): Promise<IDBDatabase> {
    if (this.db) return this.db
    return this.dbReady
  }

  // Generic transaction helper
  private async transaction<T>(
    storeName: string,
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>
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
  // TodoLists Operations
  // ==========================================================================

  async getAllTodoLists(): Promise<TodoList[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todoLists', 'readonly')
      const store = transaction.objectStore('todoLists')
      const request = store.getAll()

      request.onsuccess = () => {
        const lists = request.result.filter((list: TodoList) => !list._deleted)
        resolve(lists)
      }
      request.onerror = () => reject(request.error)
    })
  }

  async getTodoList(localId: string): Promise<TodoList | undefined> {
    return this.transaction('todoLists', 'readonly', (store) => store.get(localId))
  }

  // Suche Liste nach Server-ID
  async getTodoListByServerId(serverId: number): Promise<TodoList | undefined> {
    const allLists = await this.getAllTodoLists()
    return allLists.find(l => l.id === serverId)
  }

  async saveTodoList(todoList: TodoList): Promise<TodoList> {
    if (!todoList._localId) {
      todoList._localId = this.generateUUID()
    }
    await this.transaction('todoLists', 'readwrite', (store) => store.put(todoList))
    return todoList
  }

  // Speichere oder aktualisiere Liste basierend auf Server-ID
  async upsertTodoListByServerId(todoList: TodoList): Promise<TodoList> {
    if (typeof todoList.id === 'number') {
      const existing = await this.getTodoListByServerId(todoList.id)
      if (existing) {
        // Existierende Liste aktualisieren
        todoList._localId = existing._localId
      }
    }
    if (!todoList._localId) {
      todoList._localId = this.generateUUID()
    }
    await this.transaction('todoLists', 'readwrite', (store) => store.put(todoList))
    return todoList
  }

  async deleteTodoList(localId: string): Promise<void> {
    const todoList = await this.getTodoList(localId)
    if (todoList) {
      todoList._deleted = true
      await this.saveTodoList(todoList)
      // Also mark all todos in this list as deleted
      const todos = await this.getTodosByListId(localId)
      for (const todo of todos) {
        todo._deleted = true
        await this.saveTodo(todo)
      }
    }
  }

  // Hard delete - actually removes from database (used for sync cleanup)
  async hardDeleteTodoList(localId: string): Promise<void> {
    await this.transaction('todoLists', 'readwrite', (store) => store.delete(localId))
  }

  async clearTodoLists(): Promise<void> {
    await this.transaction('todoLists', 'readwrite', (store) => store.clear())
  }

  // ==========================================================================
  // Todos Operations
  // ==========================================================================

  async getAllTodos(): Promise<Todo[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todos', 'readonly')
      const store = transaction.objectStore('todos')
      const request = store.getAll()

      request.onsuccess = () => {
        const todos = request.result.filter((todo: Todo) => !todo._deleted)
        resolve(todos)
      }
      request.onerror = () => reject(request.error)
    })
  }

  // Get deleted todos (for trash/recycle bin)
  async getDeletedTodos(): Promise<Todo[]> {
    const db = await this.getDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('todos', 'readonly')
      const store = transaction.objectStore('todos')
      const request = store.getAll()

      request.onsuccess = () => {
        const todos = request.result.filter((todo: Todo) => todo._deleted === true)
        resolve(todos)
      }
      request.onerror = () => reject(request.error)
    })
  }

  // Get deleted todos for a specific list
  async getDeletedTodosByListId(listLocalId: string): Promise<Todo[]> {
    const deletedTodos = await this.getDeletedTodos()
    const list = await this.getTodoList(listLocalId)
    
    return deletedTodos.filter((todo) => {
      if (todo.todo_list_id === listLocalId) return true
      if (list?.id && (todo.todo_list_id === list.id || todo.todo_list_id === String(list.id))) return true
      if (list?.id && typeof list.id === 'number' && todo.todo_list_id === list.id) return true
      return false
    })
  }

  async getTodosByListId(listLocalId: string): Promise<Todo[]> {
    const allTodos = await this.getAllTodos()
    // Suche Liste um server ID zu bekommen
    const list = await this.getTodoList(listLocalId)
    
    return allTodos.filter((todo) => {
      // Vergleich mit lokaler ID
      if (todo.todo_list_id === listLocalId) return true
      // Vergleich mit Server ID (als Zahl oder String)
      if (list?.id && (todo.todo_list_id === list.id || todo.todo_list_id === String(list.id))) return true
      // Vergleich mit nummerischer Server ID
      if (list?.id && typeof list.id === 'number' && todo.todo_list_id === list.id) return true
      return false
    })
  }

  async getTodosByListServerId(listId: number): Promise<Todo[]> {
    const allTodos = await this.getAllTodos()
    return allTodos.filter((todo) => todo.todo_list_id === listId)
  }

  async getTodo(localId: string): Promise<Todo | undefined> {
    return this.transaction('todos', 'readonly', (store) => store.get(localId))
  }

  // Suche Todo nach Server-ID
  async getTodoByServerId(serverId: number): Promise<Todo | undefined> {
    const allTodos = await this.getAllTodos()
    return allTodos.find(t => t.id === serverId)
  }

  async saveTodo(todo: Todo): Promise<Todo> {
    if (!todo._localId) {
      todo._localId = this.generateUUID()
    }
    await this.transaction('todos', 'readwrite', (store) => store.put(todo))
    return todo
  }

  // Speichere oder aktualisiere Todo basierend auf Server-ID
  async upsertTodoByServerId(todo: Todo): Promise<Todo> {
    if (typeof todo.id === 'number') {
      const existing = await this.getTodoByServerId(todo.id)
      if (existing) {
        // Existierendes Todo aktualisieren
        todo._localId = existing._localId
      }
    }
    if (!todo._localId) {
      todo._localId = this.generateUUID()
    }
    await this.transaction('todos', 'readwrite', (store) => store.put(todo))
    return todo
  }

  async deleteTodo(localId: string): Promise<void> {
    const todo = await this.getTodo(localId)
    if (todo) {
      todo._deleted = true
      await this.saveTodo(todo)
    }
  }

  // Hard delete - actually removes from database (used for sync cleanup)
  async hardDeleteTodo(localId: string): Promise<void> {
    await this.transaction('todos', 'readwrite', (store) => store.delete(localId))
  }

  async clearTodos(): Promise<void> {
    await this.transaction('todos', 'readwrite', (store) => store.clear())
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
      const index = store.index('timestamp')
      const request = index.getAll()

      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  async removeFromSyncQueue(localId: string): Promise<void> {
    await this.transaction('syncQueue', 'readwrite', (store) => store.delete(localId))
  }

  async clearSyncQueue(): Promise<void> {
    await this.transaction('syncQueue', 'readwrite', (store) => store.clear())
  }

  // Clear all synced data (but keep unsynced local changes)
  async clearSyncedData(): Promise<void> {
    const db = await this.getDB()
    
    // Clear synced lists - get ALL entries, not just non-deleted
    const listsPromise = new Promise<TodoList[]>((resolve, reject) => {
      const transaction = db.transaction('todoLists', 'readonly')
      const store = transaction.objectStore('todoLists')
      const request = store.getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    
    const allLists = await listsPromise
    for (const list of allLists) {
      if (list._synced && list._localId) {
        await this.transaction('todoLists', 'readwrite', (store) => store.delete(list._localId!))
      }
    }
    
    // Clear synced todos - get ALL entries, not just non-deleted
    const todosPromise = new Promise<Todo[]>((resolve, reject) => {
      const transaction = db.transaction('todos', 'readonly')
      const store = transaction.objectStore('todos')
      const request = store.getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    
    const allTodos = await todosPromise
    for (const todo of allTodos) {
      if (todo._synced && todo._localId) {
        await this.transaction('todos', 'readwrite', (store) => store.delete(todo._localId!))
      }
    }
  }

  // Clear ALL data (for fresh start)
  async clearAllData(): Promise<void> {
    await this.clearTodoLists()
    await this.clearTodos()
    await this.clearSyncQueue()
  }

  // ==========================================================================
  // Meta Operations (Auth, Settings)
  // ==========================================================================

  async getMeta<T>(key: string): Promise<T | undefined> {
    const result = await this.transaction('meta', 'readonly', (store) => store.get(key))
    return result?.value as T | undefined
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    await this.transaction('meta', 'readwrite', (store) => store.put({ key, value }))
  }

  async deleteMeta(key: string): Promise<void> {
    await this.transaction('meta', 'readwrite', (store) => store.delete(key))
  }

  // ==========================================================================
  // Utility Methods
  // ==========================================================================

  generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0
      const v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
  }

  async clearAll(): Promise<void> {
    await this.clearTodoLists()
    await this.clearTodos()
    await this.clearSyncQueue()
  }
}

// Singleton instance
export const db = new IndexedDBManager()
export default db
