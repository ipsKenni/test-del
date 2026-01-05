// Application Service: Synchronization - using efficient batch API
import type { TodoList, SyncOperation as DomainSyncOperation, ListMergeCandidate, MergeDecision, MergeResult } from '@/domain'
import { localStorageRepository, apiRepository } from '@/infrastructure'
import type { SyncOperation } from '@/infrastructure/repositories/ApiRepository'

export interface SyncStatus {
  isOnline: boolean
  isAuthenticated: boolean
  isSyncing: boolean
  pendingOperations: number
  lastSyncedAt: Date | null
  hasUnsyncedLocalData: boolean
}

export interface SyncResult {
  success: boolean
  synced: number
  failed: number
  errors: string[]
}

class SyncService {
  private isSyncing = false
  private lastSyncedAt: Date | null = null
  private lastServerTime: string | null = null
  private onlineListeners: ((online: boolean) => void)[] = []
    // Removed unused variable 'mergeRequiredCallback'

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.notifyOnlineStatus(true))
      window.addEventListener('offline', () => this.notifyOnlineStatus(false))
      // Load last sync time from storage
      this.lastServerTime = localStorage.getItem('last_sync_time')
    }
  }

  private notifyOnlineStatus(online: boolean): void {
    this.onlineListeners.forEach(listener => listener(online))
  }

  onOnlineStatusChange(callback: (online: boolean) => void): () => void {
    this.onlineListeners.push(callback)
    return () => {
      this.onlineListeners = this.onlineListeners.filter(l => l !== callback)
    }
  }

  // setMergeCallback removed: mergeRequiredCallback is no longer used

  getStatus(): SyncStatus {
    return {
      isOnline: navigator.onLine,
      isAuthenticated: apiRepository.isAuthenticated(),
      isSyncing: this.isSyncing,
      pendingOperations: 0,
      lastSyncedAt: this.lastSyncedAt,
      hasUnsyncedLocalData: false,
    }
  }

  async getDetailedStatus(): Promise<SyncStatus> {
    const queue = await localStorageRepository.getSyncQueue()
    const unsyncedLists = await localStorageRepository.getUnsyncedLists()
    const unsyncedTodos = await localStorageRepository.getUnsyncedTodos()

    return {
      isOnline: navigator.onLine,
      isAuthenticated: apiRepository.isAuthenticated(),
      isSyncing: this.isSyncing,
      pendingOperations: queue.length,
      lastSyncedAt: this.lastSyncedAt,
      hasUnsyncedLocalData: unsyncedLists.length > 0 || unsyncedTodos.length > 0,
    }
  }

  // ==========================================================================
  // Main Sync Operation - Single efficient request
  // ==========================================================================

  async sync(): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      synced: 0,
      failed: 0,
      errors: [],
    }

    if (this.isSyncing || !navigator.onLine || !apiRepository.isAuthenticated()) {
      return result
    }

    this.isSyncing = true
    console.log('SyncService.sync: Starting efficient batch sync...')

    try {
      // 1. Collect all pending operations
      const operations = await this.collectPendingOperations()
      console.log('SyncService.sync: Collected operations:', operations.length)

      // 2. Execute single batch sync request
      const apiResult = await apiRepository.sync(operations, this.lastServerTime || undefined)
      console.log('SyncService.sync: API result:', apiResult)

      // 3. Process results and update local storage
      if (apiResult.success) {
        // Update local IDs with server IDs
        await this.processIdMappings(apiResult.idMappings)
        
        // Update local storage with server data (single source of truth)
        await this.updateLocalFromServer(apiResult.data)
        
        // Clear processed sync queue
        await localStorageRepository.clearSyncQueue()
        
        // Save last sync time
        this.lastServerTime = apiResult.serverTime
        localStorage.setItem('last_sync_time', apiResult.serverTime)
        
        result.synced = operations.length
      } else {
        result.failed = operations.length
        result.errors.push('Sync failed')
      }

      // Process individual operation results
      if (apiResult.pushResults) {
        for (const opResult of apiResult.pushResults) {
          if (!opResult.success && opResult.error) {
            result.errors.push(opResult.error)
          }
        }
      }

      this.lastSyncedAt = new Date()
      result.success = result.failed === 0
    } catch (error) {
      console.error('SyncService.sync: Error:', error)
      result.success = false
      result.errors.push(error instanceof Error ? error.message : 'Unknown error')
    } finally {
      this.isSyncing = false
    }

    return result
  }

  // ==========================================================================
  // Collect Pending Operations
  // ==========================================================================

  private async collectPendingOperations(): Promise<SyncOperation[]> {
    const operations: SyncOperation[] = []
    const processedListIds = new Set<string>()
    const processedTodoIds = new Set<string>()
    
    // Get sync queue (offline changes) - but skip create operations as they'll be handled below
    const queue = await localStorageRepository.getSyncQueue()
    for (const op of queue) {
      // Skip create operations - they'll be collected from unsynced items
      if (op.operationType === 'create') {
        if (op.entityType === 'todoList') processedListIds.add(op.localId)
        if (op.entityType === 'todo') processedTodoIds.add(op.localId)
        continue
      }
      operations.push(this.convertToApiOperation(op))
    }

    // Get unsynced lists (new lists created offline)
    const unsyncedLists = await localStorageRepository.getUnsyncedLists()
    for (const list of unsyncedLists) {
      if (!list.synced && typeof list.id !== 'number' && !processedListIds.has(list.localId)) {
        processedListIds.add(list.localId)
        operations.push({
          type: 'create',
          entity: 'list',
          data: { name: list.name },
          client_id: list.localId,
        })
      }
    }

    // Get unsynced todos (new todos created offline)
    const unsyncedTodos = await localStorageRepository.getUnsyncedTodos()
    for (const todo of unsyncedTodos) {
      if (!todo.synced && typeof todo.id !== 'number' && !processedTodoIds.has(todo.localId)) {
        processedTodoIds.add(todo.localId)
        
        // Find the list this todo belongs to
        const list = await localStorageRepository.getListByLocalId(todo.listLocalId || '')
        const listId = list?.id || todo.todoListId
        
        // If list ID is a string (local-only), use client_id reference
        const listIdOrClientId = typeof listId === 'number' ? listId : (list?.localId || todo.listLocalId)
        
        operations.push({
          type: 'create',
          entity: 'todo',
          data: { 
            list_id: listIdOrClientId,
            title: todo.title,
            is_completed: todo.isCompleted,
          },
          client_id: todo.localId,
        })
      }
    }

    return operations
  }

  private convertToApiOperation(op: DomainSyncOperation): SyncOperation {
    if (op.entityType === 'todoList') {
      switch (op.operationType) {
        case 'delete':
          return {
            type: 'delete',
            entity: 'list',
            data: { id: op.serverId },
            client_id: op.localId,
          }
        case 'update':
          return {
            type: 'update',
            entity: 'list',
            data: { id: op.serverId, name: op.data?.name },
            client_id: op.localId,
          }
        default:
          return {
            type: 'create',
            entity: 'list',
            data: { name: op.data?.name || '' },
            client_id: op.localId,
          }
      }
    } else {
      switch (op.operationType) {
        case 'delete':
          return {
            type: 'delete',
            entity: 'todo',
            data: { id: op.serverId },
            client_id: op.localId,
          }
        case 'complete':
          return {
            type: 'update',
            entity: 'todo',
            data: { id: op.serverId, is_completed: true },
            client_id: op.localId,
          }
        default:
          return {
            type: 'update',
            entity: 'todo',
            data: { id: op.serverId, ...op.data },
            client_id: op.localId,
          }
      }
    }
  }

  // ==========================================================================
  // Process Results
  // ==========================================================================

  private async processIdMappings(idMappings: Record<string, Record<string, number>>): Promise<void> {
    // Update lists with server IDs
    if (idMappings.list) {
      for (const [clientId, serverId] of Object.entries(idMappings.list)) {
        const list = await localStorageRepository.getList(clientId)
        if (list) {
          list.id = serverId
          list.synced = true
          list.pendingAction = undefined
          await localStorageRepository.saveList(list)
        }
      }
    }

    // Update todos with server IDs
    if (idMappings.todo) {
      for (const [clientId, serverId] of Object.entries(idMappings.todo)) {
        const todo = await localStorageRepository.getTodo(clientId)
        if (todo) {
          todo.id = serverId
          todo.synced = true
          todo.pendingAction = undefined
          await localStorageRepository.saveTodo(todo)
        }
      }
    }
  }

  private async updateLocalFromServer(serverLists: TodoList[]): Promise<void> {
    console.log('SyncService.updateLocalFromServer: Updating with', serverLists.length, 'lists')
    
    // Build map of existing local items by server ID
    const existingListMap = new Map<number, string>()
    const existingTodoMap = new Map<number, string>()
    
    const allLocalLists = await localStorageRepository.getAllLists()
    for (const list of allLocalLists) {
      if (typeof list.id === 'number') {
        existingListMap.set(list.id, list.localId)
      }
      // Ensure todos is an array before iterating
      const todos = list.todos || []
      for (const todo of todos) {
        if (typeof todo.id === 'number') {
          existingTodoMap.set(todo.id, todo.localId)
        }
      }
    }

    // Clear synced data (but keep unsynced local-only data)
    await localStorageRepository.clearAllSyncedData()

    // Save server data with preserved local IDs
    for (const list of serverLists) {
      // Preserve localId if we already had this list
      if (list.id && existingListMap.has(list.id)) {
        list.localId = existingListMap.get(list.id)!
      }
      
      // Ensure todos is an array before iterating
      const todos = list.todos || []
      
      // Preserve todo localIds
      for (const todo of todos) {
        if (todo.id && existingTodoMap.has(todo.id)) {
          todo.localId = existingTodoMap.get(todo.id)!
        }
      }
      
      list.synced = true
      list.todos = todos // Ensure todos is set
      await localStorageRepository.saveList(list)
      
      // Save todos
      for (const todo of todos) {
        todo.synced = true
        todo.listLocalId = list.localId
        await localStorageRepository.saveTodo(todo)
      }
    }
    
    console.log('SyncService.updateLocalFromServer: Complete')
  }

  // ==========================================================================
  // Pull Server Data (for initial load or refresh)
  // ==========================================================================

  async pullServerData(): Promise<TodoList[]> {
    console.log('SyncService.pullServerData: Fetching all data...')
    
    const { data: serverLists, serverTime } = await apiRepository.syncPull()
    console.log('SyncService.pullServerData: Received', serverLists.length, 'lists')
    
    await this.updateLocalFromServer(serverLists)
    
    this.lastServerTime = serverTime
    localStorage.setItem('last_sync_time', serverTime)
    this.lastSyncedAt = new Date()
    
    return serverLists
  }

  // ==========================================================================
  // Merge Operations (for first login with local data)
  // ==========================================================================

  async checkForMergeRequired(): Promise<ListMergeCandidate[]> {
    const unsyncedLists = await localStorageRepository.getUnsyncedLists()
    
    if (unsyncedLists.length === 0) {
      return []
    }

    // Fetch server data in single request
    const { data: serverLists } = await apiRepository.syncPull()
    const candidates: ListMergeCandidate[] = []

    for (const localList of unsyncedLists) {
      if (typeof localList.id !== 'number') {
        const localTodos = await localStorageRepository.getTodosByListLocalId(localList.localId)
        const matchingServerList = serverLists.find(sl => sl.name === localList.name)
        
        candidates.push({
          localList,
          serverList: matchingServerList,
          allServerLists: serverLists, // Provide all server lists for manual selection
          localTodos,
          serverTodos: matchingServerList?.todos || [],
          suggestedStrategy: matchingServerList ? 'merge' : 'keepLocal',
        })
      }
    }

    return candidates
  }

  async executeMergeDecisions(decisions: MergeDecision[]): Promise<MergeResult> {
    const result: MergeResult = {
      success: true,
      mergedLists: [],
      mergedTodos: [],
      errors: [],
    }

    // Collect all operations for batch processing
    const operations: SyncOperation[] = []
    const decisionMap = new Map<string, MergeDecision>()

    for (const decision of decisions) {
      decisionMap.set(decision.localListId, decision)
      
      const localList = await localStorageRepository.getList(decision.localListId)
      if (!localList) continue

      switch (decision.strategy) {
        case 'keepLocal':
          // Create list on server
          operations.push({
            type: 'create',
            entity: 'list',
            data: { name: localList.name },
            client_id: localList.localId,
          })
          
          // Create todos
          const localTodos = await localStorageRepository.getTodosByListLocalId(localList.localId)
          for (const todo of localTodos) {
            operations.push({
              type: 'create',
              entity: 'todo',
              data: {
                list_id: localList.localId, // Will be resolved by server
                title: todo.title,
                is_completed: todo.isCompleted,
              },
              client_id: todo.localId,
            })
          }
          break

        case 'keepServer':
          // Just delete local data (handled after sync)
          break

        case 'merge':
          if (decision.targetServerListId) {
            // Add local todos to existing server list
            const todosToMerge = await localStorageRepository.getTodosByListLocalId(localList.localId)
            for (const todo of todosToMerge) {
              operations.push({
                type: 'create',
                entity: 'todo',
                data: {
                  list_id: decision.targetServerListId,
                  title: todo.title,
                  is_completed: todo.isCompleted,
                },
                client_id: todo.localId,
              })
            }
          }
          break
      }
    }

    try {
      // Execute batch operation
      if (operations.length > 0) {
        const apiResult = await apiRepository.sync(operations)
        
        if (apiResult.success) {
          await this.processIdMappings(apiResult.idMappings)
          await this.updateLocalFromServer(apiResult.data)
        }
      }

      // Handle keepServer decisions (delete local data)
      for (const decision of decisions) {
        if (decision.strategy === 'keepServer') {
          const localTodos = await localStorageRepository.getTodosByListLocalId(decision.localListId)
          for (const todo of localTodos) {
            await localStorageRepository.hardDeleteTodo(todo.localId)
          }
          await localStorageRepository.hardDeleteList(decision.localListId)
        }
        
        if (decision.strategy === 'merge' && decision.targetServerListId) {
          // Delete the local list (todos are now on server)
          await localStorageRepository.hardDeleteList(decision.localListId)
        }
      }

      // Refresh from server to get final state
      await this.pullServerData()
      
    } catch (error) {
      result.success = false
      result.errors.push(error instanceof Error ? error.message : 'Unknown error')
    }

    return result
  }

  // ==========================================================================
  // Initial Sync (after login)
  // ==========================================================================

  async initialSync(): Promise<{ needsMerge: boolean; candidates: ListMergeCandidate[] }> {
    console.log('SyncService.initialSync: Starting...')
    
    // Check if there's local data that needs merging
    const candidates = await this.checkForMergeRequired()
    console.log('SyncService.initialSync: Merge candidates:', candidates.length)
    
    if (candidates.length > 0) {
      return { needsMerge: true, candidates }
    }

    // No merge needed, just pull server data in single request
    await this.pullServerData()
    
    return { needsMerge: false, candidates: [] }
  }

  // ==========================================================================
  // Upload Selected Lists (simplified merge)
  // ==========================================================================

  async uploadSelectedLists(selectedListIds: string[], candidates: ListMergeCandidate[]): Promise<void> {
    const operations: SyncOperation[] = []

    for (const candidate of candidates) {
      const isSelected = selectedListIds.includes(candidate.localList.localId)
      
      if (isSelected) {
        // Upload this list and its todos
        operations.push({
          type: 'create',
          entity: 'list',
          data: { name: candidate.localList.name },
          client_id: candidate.localList.localId,
        })
        
        for (const todo of candidate.localTodos) {
          operations.push({
            type: 'create',
            entity: 'todo',
            data: {
              list_id: candidate.localList.localId, // Will be resolved via id_mappings
              title: todo.title,
              is_completed: todo.isCompleted,
            },
            client_id: todo.localId,
          })
        }
      } else {
        // Delete local data for non-selected lists
        for (const todo of candidate.localTodos) {
          await localStorageRepository.hardDeleteTodo(todo.localId)
        }
        await localStorageRepository.hardDeleteList(candidate.localList.localId)
      }
    }

    // Execute batch upload
    if (operations.length > 0) {
      const result = await apiRepository.sync(operations)
      
      if (result.success) {
        await this.processIdMappings(result.idMappings)
        await this.updateLocalFromServer(result.data)
      }
    }

    // Pull fresh data from server
    await this.pullServerData()
  }
}

export const syncService = new SyncService()
