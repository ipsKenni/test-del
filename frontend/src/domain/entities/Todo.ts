// Domain Entity: Todo
export interface TodoProps {
  id?: number
  title: string
  isCompleted: boolean
  completedAt: string | null
  todoListId: number | string
  createdAt: string
  updatedAt: string
}

export interface TodoLocalState {
  localId: string
  listLocalId?: string  // Reference to the list's localId (for offline-created todos)
  synced: boolean
  deleted: boolean
  pendingAction?: 'create' | 'update' | 'delete' | 'complete'
}

export interface Todo extends TodoProps, TodoLocalState {}

export function createTodo(props: Partial<TodoProps> & { title: string; todoListId: number | string }, localId: string, listLocalId?: string): Todo {
  const now = new Date().toISOString()
  return {
    title: props.title,
    isCompleted: props.isCompleted ?? false,
    completedAt: props.completedAt ?? null,
    todoListId: props.todoListId,
    createdAt: props.createdAt ?? now,
    updatedAt: props.updatedAt ?? now,
    localId,
    listLocalId: listLocalId || (typeof props.todoListId === 'string' ? props.todoListId : undefined),
    synced: false,
    deleted: false,
  }
}

export function todoFromServer(serverTodo: any, localId: string): Todo {
  return {
    id: serverTodo.id,
    title: serverTodo.title,
    isCompleted: serverTodo.is_completed ?? false,
    completedAt: serverTodo.completed_at,
    todoListId: serverTodo.todo_list_id,
    createdAt: serverTodo.created_at,
    updatedAt: serverTodo.updated_at,
    localId,
    synced: true,
    deleted: false,
  }
}

export function todoToServer(todo: Todo): Record<string, any> {
  return {
    title: todo.title,
    is_completed: todo.isCompleted,
    completed_at: todo.completedAt,
  }
}

// Legacy format conversion for IndexedDB compatibility
export function todoToLegacy(todo: Todo): any {
  return {
    id: todo.id,
    title: todo.title,
    is_completed: todo.isCompleted,
    completed_at: todo.completedAt,
    todo_list_id: todo.todoListId,
    created_at: todo.createdAt,
    updated_at: todo.updatedAt,
    _localId: todo.localId,
    _listLocalId: todo.listLocalId,
    _synced: todo.synced,
    _deleted: todo.deleted,
    _pendingAction: todo.pendingAction,
  }
}

export function todoFromLegacy(legacy: any): Todo {
  return {
    id: legacy.id,
    title: legacy.title,
    isCompleted: legacy.is_completed ?? false,
    completedAt: legacy.completed_at,
    todoListId: legacy.todo_list_id,
    createdAt: legacy.created_at,
    updatedAt: legacy.updated_at,
    localId: legacy._localId,
    listLocalId: legacy._listLocalId,
    synced: legacy._synced ?? false,
    deleted: legacy._deleted ?? false,
    pendingAction: legacy._pendingAction,
  }
}
