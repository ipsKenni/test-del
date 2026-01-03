// TypeScript Types for the Application

export interface User {
  id: number
  name: string
  email: string
  created_at: string
  updated_at: string
}

export interface TodoList {
  id: number | string // string for local IDs (uuid)
  name: string
  todos_count?: number
  todos?: Todo[]
  created_at: string
  updated_at: string
  // Sync metadata
  _localId?: string
  _synced?: boolean
  _deleted?: boolean
}

export interface Todo {
  id: number | string
  title: string
  completed_at: string | null
  is_completed: boolean
  todo_list_id: number | string
  created_at: string
  updated_at: string
  // Sync metadata
  _localId?: string
  _synced?: boolean
  _deleted?: boolean
}

export interface AuthResponse {
  access_token: string
  token_type: string
  expires_in: number
}

export interface ApiError {
  message: string
  errors?: Record<string, string[]>
}

export interface LoginCredentials {
  email: string
  password: string
}

// Sync types
export interface SyncOperation {
  type: 'create' | 'update' | 'delete' | 'complete'
  entity: 'todoList' | 'todo'
  localId: string
  data: Record<string, unknown>
  timestamp: number
}

export interface SyncResult {
  success: boolean
  synced: number
  failed: number
  errors: string[]
}
