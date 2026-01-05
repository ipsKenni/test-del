// Domain Value Object: SyncOperation
export type SyncOperationType = 'create' | 'update' | 'delete' | 'complete'
export type SyncEntityType = 'todoList' | 'todo'

export interface SyncOperation {
  id: string
  entityType: SyncEntityType
  operationType: SyncOperationType
  localId: string
  serverId?: number
  data?: Record<string, any>
  createdAt: string
  retryCount: number
  lastError?: string
}

export function createSyncOperation(
  entityType: SyncEntityType,
  operationType: SyncOperationType,
  localId: string,
  data?: Record<string, any>,
  serverId?: number
): SyncOperation {
  return {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    entityType,
    operationType,
    localId,
    serverId,
    data,
    createdAt: new Date().toISOString(),
    retryCount: 0,
  }
}
