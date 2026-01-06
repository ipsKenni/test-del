// API Client for OffTodo Backend
import axios, { AxiosError, type AxiosInstance } from 'axios'
import type {
  AuthResponse,
  LoginCredentials,
  TodoList,
  Todo,
  ApiError,
} from '@/types'
import { db } from '@/db/indexeddb'

// In production, use relative URL so nginx can proxy to backend
// In development, use VITE_API_URL from .env (e.g., http://localhost:8000/api)
const API_BASE_URL = import.meta.env.PROD ? '/api' : (import.meta.env.VITE_API_URL || 'http://localhost:8000/api')

class ApiClient {
  private client: AxiosInstance
  private token: string | null = null

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    })

    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      (config) => {
        if (this.token) {
          config.headers.Authorization = `Bearer ${this.token}`
        }
        return config
      },
      (error) => Promise.reject(error)
    )

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (error.response?.status === 401) {
          this.token = null
          db.deleteMeta('token')
          window.dispatchEvent(new CustomEvent('auth:expired'))
        }
        return Promise.reject(error)
      }
    )

    // Load token from IndexedDB on init
    this.loadToken()
  }

  private async loadToken(): Promise<void> {
    const token = await db.getMeta<string>('token')
    if (token) {
      this.token = token
    }
  }

  setToken(token: string | null): void {
    this.token = token
    if (token) {
      db.setMeta('token', token)
    } else {
      db.deleteMeta('token')
    }
  }

  getToken(): string | null {
    return this.token
  }

  isAuthenticated(): boolean {
    return !!this.token
  }

  // ==========================================================================
  // Auth Endpoints
  // ==========================================================================

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await this.client.post<AuthResponse>('/auth/login', credentials)
    this.setToken(response.data.access_token)
    return response.data
  }

  async logout(): Promise<void> {
    try {
      await this.client.post('/auth/logout')
    } catch {
      // Ignore errors on logout
    } finally {
      this.setToken(null)
    }
  }

  async getMe(): Promise<{ id: number; name: string; email: string }> {
    const response = await this.client.get('/auth/me')
    return response.data
  }

  async refresh(): Promise<AuthResponse> {
    const response = await this.client.post<AuthResponse>('/auth/refresh')
    this.setToken(response.data.access_token)
    return response.data
  }

  // ==========================================================================
  // TodoList Endpoints
  // ==========================================================================

  async getLists(): Promise<TodoList[]> {
    const response = await this.client.get<{ data: TodoList[] }>('/lists')
    return response.data.data
  }

  async getList(id: number): Promise<TodoList> {
    const response = await this.client.get<{ data: TodoList }>(`/lists/${id}`)
    return response.data.data
  }

  async createList(name: string): Promise<TodoList> {
    const response = await this.client.post<{ data: TodoList }>('/lists', { name })
    return response.data.data
  }

  async updateList(id: number, name: string): Promise<TodoList> {
    const response = await this.client.put<{ data: TodoList }>(`/lists/${id}`, { name })
    return response.data.data
  }

  async deleteList(id: number): Promise<void> {
    await this.client.delete(`/lists/${id}`)
  }

  // ==========================================================================
  // Todo Endpoints
  // ==========================================================================

  async getTodos(listId: number): Promise<Todo[]> {
    const response = await this.client.get<{ data: Todo[] }>(`/lists/${listId}/todos`)
    return response.data.data
  }

  async createTodo(listId: number, title: string): Promise<Todo> {
    const response = await this.client.post<{ data: Todo }>(`/lists/${listId}/todos`, { title })
    return response.data.data
  }

  async updateTodo(todoId: number, title: string): Promise<Todo> {
    const response = await this.client.put<{ data: Todo }>(`/todos/${todoId}`, { title })
    return response.data.data
  }

  async deleteTodo(todoId: number): Promise<void> {
    await this.client.delete(`/todos/${todoId}`)
  }

  async completeTodo(todoId: number): Promise<Todo> {
    const response = await this.client.patch<{ todo: Todo }>(`/todos/${todoId}/complete`)
    return response.data.todo
  }

  // ==========================================================================
  // Health Check
  // ==========================================================================

  async healthCheck(): Promise<boolean> {
    try {
      await this.client.get('/up', { timeout: 5000 })
      return true
    } catch {
      return false
    }
  }
}

// Singleton instance
export const api = new ApiClient()
export default api
