// Infrastructure: API Repository for server communication
import type { TodoList, Todo } from '@/domain'
import { todoListFromServer, todoFromServer } from '@/domain'
import { localStorageRepository } from './LocalStorageRepository'

// In dev mode, API runs on port 8000; in production, it's on the same host under /api
const API_BASE = import.meta.env.PROD ? '/api' : (import.meta.env.VITE_API_URL || 'http://localhost:8000/api')

// Sync API Types
export interface SyncOperation {
  type: 'create' | 'update' | 'delete'
  entity: 'list' | 'todo'
  data: Record<string, any>
  client_id?: string
}

export interface SyncOperationResult {
  index: number
  success: boolean
  data?: Record<string, any>
  error?: string
  client_id?: string
  server_id?: number
}

export interface SyncPushResult {
  success: boolean
  results: SyncOperationResult[]
  id_mappings: Record<string, Record<string, number>>
  server_time: string
}

export interface SyncResult {
  success: boolean
  pushResults: SyncOperationResult[]
  idMappings: Record<string, Record<string, number>>
  data: TodoList[]
  serverTime: string
}

class ApiRepository {
  private token: string | null = null

  constructor() {
    this.token = localStorage.getItem('auth_token')
  }

  setToken(token: string | null): void {
    this.token = token
    if (token) {
      localStorage.setItem('auth_token', token)
    } else {
      localStorage.removeItem('auth_token')
    }
  }

  getToken(): string | null {
    // Always read from localStorage to ensure we have the latest token
    this.token = localStorage.getItem('auth_token')
    return this.token
  }

  isAuthenticated(): boolean {
    // Always read from localStorage to ensure we have the latest token
    this.token = localStorage.getItem('auth_token')
    return !!this.token
  }

  private async request<T>(
    method: string,
    endpoint: string,
    body?: any
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(error.message || `HTTP ${response.status}`)
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return undefined as T
    }

    return response.json()
  }

  // ==========================================================================
  // Auth Operations
  // ==========================================================================

  async login(email: string, password: string): Promise<{ token: string; user: any }> {
    const response = await this.request<{ access_token: string; user: any }>('POST', '/auth/login', {
      email,
      password,
    })
    this.setToken(response.access_token)
    return { token: response.access_token, user: response.user }
  }

  async register(name: string, email: string, password: string): Promise<{ token: string; user: any }> {
    const response = await this.request<{ access_token: string; user: any }>('POST', '/auth/register', {
      name,
      email,
      password,
      password_confirmation: password,
    })
    this.setToken(response.access_token)
    return { token: response.access_token, user: response.user }
  }

  async logout(): Promise<void> {
    try {
      await this.request('POST', '/auth/logout')
    } finally {
      this.setToken(null)
    }
  }

  async getUser(): Promise<any> {
    return this.request('GET', '/auth/me')
  }

  // ==========================================================================
  // Efficient Sync API - Single request for all data
  // ==========================================================================

  /**
   * Pull all lists and todos in a single request
   */
  async syncPull(since?: string): Promise<{ data: TodoList[]; serverTime: string }> {
    const params = since ? `?since=${encodeURIComponent(since)}` : ''
    const response = await this.request<{ data: any[]; server_time: string }>('GET', `/sync/pull${params}`)
    
    const lists = response.data.map(listData => {
      const list = todoListFromServer(listData, localStorageRepository.generateUUID())
      // Todos are included in the response - ensure it's always an array
      list.todos = (listData.todos || []).map((todoData: any) => 
        todoFromServer(todoData, localStorageRepository.generateUUID())
      )
      return list
    })
    
    return { data: lists, serverTime: response.server_time }
  }

  /**
   * Push local changes to server in a single batch request
   */
  async syncPush(operations: SyncOperation[]): Promise<SyncPushResult> {
    const response = await this.request<SyncPushResult>('POST', '/sync/push', { operations })
    return response
  }

  /**
   * Combined sync - push changes and pull server state in one request
   */
  async sync(operations?: SyncOperation[], lastSync?: string): Promise<SyncResult> {
    const response = await this.request<{
      success: boolean
      push_results: SyncOperationResult[]
      id_mappings: Record<string, Record<string, number>>
      data: any[]
      server_time: string
    }>('POST', '/sync', { operations: operations || [], last_sync: lastSync })
    
    const lists = response.data.map(listData => {
      const list = todoListFromServer(listData, localStorageRepository.generateUUID())
      // Ensure todos is always an array
      list.todos = (listData.todos || []).map((todoData: any) => 
        todoFromServer(todoData, localStorageRepository.generateUUID())
      )
      return list
    })
    
    return {
      success: response.success,
      pushResults: response.push_results,
      idMappings: response.id_mappings,
      data: lists,
      serverTime: response.server_time,
    }
  }

  // ==========================================================================
  // TodoList Operations (kept for backwards compatibility)
  // ==========================================================================

  async fetchLists(): Promise<TodoList[]> {
    const response = await this.request<{ data: any[] }>('GET', '/lists')
    return response.data.map(list => 
      todoListFromServer(list, localStorageRepository.generateUUID())
    )
  }

  async fetchList(id: number): Promise<TodoList> {
    const response = await this.request<{ data: any }>('GET', `/lists/${id}`)
    return todoListFromServer(response.data, localStorageRepository.generateUUID())
  }

  async createList(name: string): Promise<TodoList> {
    const response = await this.request<{ data: any }>('POST', '/lists', { name })
    return todoListFromServer(response.data, localStorageRepository.generateUUID())
  }

  async updateList(id: number, name: string): Promise<TodoList> {
    const response = await this.request<{ data: any }>('PUT', `/lists/${id}`, { name })
    return todoListFromServer(response.data, localStorageRepository.generateUUID())
  }

  async deleteList(id: number): Promise<void> {
    await this.request('DELETE', `/lists/${id}`)
  }

  // ==========================================================================
  // Todo Operations
  // ==========================================================================

  async fetchTodos(listId: number): Promise<Todo[]> {
    const response = await this.request<{ data: any[] }>('GET', `/lists/${listId}/todos`)
    return response.data.map(todo => 
      todoFromServer(todo, localStorageRepository.generateUUID())
    )
  }

  async createTodo(listId: number, title: string): Promise<Todo> {
    const response = await this.request<{ data: any }>('POST', `/lists/${listId}/todos`, { title })
    return todoFromServer(response.data, localStorageRepository.generateUUID())
  }

  async updateTodo(todoId: number, data: { title?: string; is_completed?: boolean }): Promise<Todo> {
    const response = await this.request<{ data: any }>('PUT', `/todos/${todoId}`, data)
    return todoFromServer(response.data, localStorageRepository.generateUUID())
  }

  async completeTodo(todoId: number): Promise<Todo> {
    const response = await this.request<{ data: any }>('PUT', `/todos/${todoId}/complete`)
    return todoFromServer(response.data, localStorageRepository.generateUUID())
  }

  async deleteTodo(todoId: number): Promise<void> {
    await this.request('DELETE', `/todos/${todoId}`)
  }
}

export const apiRepository = new ApiRepository()
