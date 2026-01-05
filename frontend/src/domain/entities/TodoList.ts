// Domain Entity: TodoList
import type { Todo } from './Todo'

export interface TodoListProps {
  id?: number
  name: string
  todosCount: number
  createdAt: string
  updatedAt: string
}

export interface TodoListLocalState {
  localId: string
  synced: boolean
  deleted: boolean
  pendingAction?: 'create' | 'update' | 'delete'
  todos: Todo[] // Embedded todos for sync operations
}

export interface TodoList extends TodoListProps, TodoListLocalState {}

export function createTodoList(name: string, localId: string): TodoList {
  const now = new Date().toISOString()
  return {
    name,
    todosCount: 0,
    createdAt: now,
    updatedAt: now,
    localId,
    synced: false,
    deleted: false,
    todos: [],
  }
}

export function todoListFromServer(serverList: any, localId: string): TodoList {
  return {
    id: serverList.id,
    name: serverList.name,
    todosCount: serverList.todos_count ?? 0,
    createdAt: serverList.created_at,
    updatedAt: serverList.updated_at,
    localId,
    synced: true,
    deleted: false,
    todos: [],
  }
}

export function todoListToServer(list: TodoList): Record<string, any> {
  return {
    name: list.name,
  }
}

// Legacy format conversion for IndexedDB compatibility
export function todoListToLegacy(list: TodoList): any {
  return {
    id: list.id,
    name: list.name,
    todos_count: list.todosCount,
    created_at: list.createdAt,
    updated_at: list.updatedAt,
    _localId: list.localId,
    _synced: list.synced,
    _deleted: list.deleted,
    _pendingAction: list.pendingAction,
  }
}

export function todoListFromLegacy(legacy: any): TodoList {
  return {
    id: legacy.id,
    name: legacy.name,
    todosCount: legacy.todos_count ?? 0,
    createdAt: legacy.created_at,
    updatedAt: legacy.updated_at,
    localId: legacy._localId,
    synced: legacy._synced ?? false,
    deleted: legacy._deleted ?? false,
    pendingAction: legacy._pendingAction,
    todos: [],
  }
}
