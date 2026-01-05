// Application Service: Todo List Management
import type { TodoList, Todo } from '@/domain'
import { createTodoList, createTodo, createSyncOperation } from '@/domain'
import { localStorageRepository, apiRepository } from '@/infrastructure'

export class TodoListService {
  // ==========================================================================
  // List Operations
  // ==========================================================================

  async createList(name: string): Promise<TodoList> {
    const localId = localStorageRepository.generateUUID()
    const list = createTodoList(name, localId)
    
    await localStorageRepository.saveList(list)
    
    // Queue for sync if not online
    if (!navigator.onLine || !apiRepository.isAuthenticated()) {
      await localStorageRepository.addToSyncQueue(
        createSyncOperation('todoList', 'create', localId, { name })
      )
    }
    
    return list
  }

  async updateList(localId: string, name: string): Promise<TodoList | undefined> {
    const list = await localStorageRepository.getList(localId)
    if (!list) return undefined

    list.name = name
    list.updatedAt = new Date().toISOString()
    
    // If already synced, mark for update
    if (list.synced && !list.pendingAction) {
      list.pendingAction = 'update'
    }
    
    await localStorageRepository.saveList(list)

    // If online and synced, update immediately
    if (navigator.onLine && apiRepository.isAuthenticated() && typeof list.id === 'number') {
      try {
        await apiRepository.updateList(list.id, name)
        list.pendingAction = undefined
        await localStorageRepository.saveList(list)
      } catch (error) {
        // Queue for later sync
        await localStorageRepository.addToSyncQueue(
          createSyncOperation('todoList', 'update', localId, { name }, list.id)
        )
      }
    }

    return list
  }

  async deleteList(localId: string): Promise<void> {
    const list = await localStorageRepository.getList(localId)
    if (!list) return

    // If synced and online, delete on server
    if (navigator.onLine && apiRepository.isAuthenticated() && typeof list.id === 'number') {
      try {
        await apiRepository.deleteList(list.id)
        // Hard delete locally after successful server delete
        await localStorageRepository.hardDeleteList(localId)
        // Also delete associated todos
        const todos = await localStorageRepository.getTodosByListLocalId(localId)
        for (const todo of todos) {
          await localStorageRepository.hardDeleteTodo(todo.localId)
        }
        return
      } catch (error) {
        console.error('Failed to delete on server:', error)
      }
    }

    // Soft delete locally and queue for sync
    await localStorageRepository.deleteList(localId)
    
    if (typeof list.id === 'number') {
      await localStorageRepository.addToSyncQueue(
        createSyncOperation('todoList', 'delete', localId, undefined, list.id)
      )
    }
  }

  async getList(localId: string): Promise<TodoList | undefined> {
    return localStorageRepository.getList(localId)
  }

  async getAllLists(): Promise<TodoList[]> {
    return localStorageRepository.getAllLists()
  }

  async getUnsyncedLists(): Promise<TodoList[]> {
    return localStorageRepository.getUnsyncedLists()
  }

  // ==========================================================================
  // Todo Operations
  // ==========================================================================

  async createTodo(listLocalId: string, title: string): Promise<Todo> {
    const list = await localStorageRepository.getList(listLocalId)
    const localId = localStorageRepository.generateUUID()
    const todoListId = list?.id || listLocalId
    
    const todo = createTodo({ title, todoListId }, localId, listLocalId)
    await localStorageRepository.saveTodo(todo)

    // Update list count
    if (list) {
      list.todosCount = (list.todosCount || 0) + 1
      await localStorageRepository.saveList(list)
    }

    // Queue for sync if not online
    if (!navigator.onLine || !apiRepository.isAuthenticated()) {
      await localStorageRepository.addToSyncQueue(
        createSyncOperation('todo', 'create', localId, { title, listLocalId })
      )
    }

    return todo
  }

  async toggleTodo(localId: string): Promise<Todo | undefined> {
    const todo = await localStorageRepository.getTodo(localId)
    if (!todo) return undefined

    const wasCompleted = todo.isCompleted
    todo.isCompleted = !wasCompleted
    todo.completedAt = todo.isCompleted ? new Date().toISOString() : null
    todo.updatedAt = new Date().toISOString()

    // If synced, mark for update
    if (todo.synced && !todo.pendingAction) {
      todo.pendingAction = 'update'
    }

    await localStorageRepository.saveTodo(todo)

    // Update list count
    const lists = await localStorageRepository.getAllLists()
    const list = lists.find(l => l.id === todo.todoListId || l.localId === todo.todoListId)
    if (list) {
      if (todo.isCompleted) {
        // Was uncompleted, now completed -> decrement count
        list.todosCount = Math.max(0, (list.todosCount || 1) - 1)
      } else {
        // Was completed, now uncompleted -> increment count
        list.todosCount = (list.todosCount || 0) + 1
      }
      await localStorageRepository.saveList(list)
    }

    // If online and synced, update immediately
    if (navigator.onLine && apiRepository.isAuthenticated() && typeof todo.id === 'number') {
      try {
        await apiRepository.updateTodo(todo.id, { is_completed: todo.isCompleted })
        todo.pendingAction = undefined
        await localStorageRepository.saveTodo(todo)
      } catch (error) {
        // Queue for later sync
        await localStorageRepository.addToSyncQueue(
          createSyncOperation('todo', 'update', localId, { is_completed: todo.isCompleted }, todo.id)
        )
      }
    }

    return todo
  }

  // Alias for backward compatibility
  async completeTodo(localId: string): Promise<Todo | undefined> {
    return this.toggleTodo(localId)
  }

  async deleteTodo(localId: string): Promise<Todo | undefined> {
    const todo = await localStorageRepository.getTodo(localId)
    if (!todo) return undefined

    // If synced and online, delete on server
    if (navigator.onLine && apiRepository.isAuthenticated() && typeof todo.id === 'number') {
      try {
        await apiRepository.deleteTodo(todo.id)
      } catch (error) {
        console.error('Failed to delete on server:', error)
        // Queue for later sync
        await localStorageRepository.addToSyncQueue(
          createSyncOperation('todo', 'delete', localId, undefined, todo.id)
        )
      }
    } else if (typeof todo.id === 'number') {
      // Queue for sync if was synced but now offline
      await localStorageRepository.addToSyncQueue(
        createSyncOperation('todo', 'delete', localId, undefined, todo.id)
      )
    }

    // Soft delete locally
    await localStorageRepository.deleteTodo(localId)
    
    return { ...todo, deleted: true }
  }

  async permanentlyDeleteTodo(localId: string): Promise<void> {
    await localStorageRepository.hardDeleteTodo(localId)
  }

  async restoreTodo(localId: string): Promise<Todo | undefined> {
    const todo = await localStorageRepository.getTodo(localId)
    if (!todo) {
      // Check in deleted todos
      const deletedTodos = await localStorageRepository.getDeletedTodos()
      const deletedTodo = deletedTodos.find(t => t.localId === localId)
      if (!deletedTodo) return undefined

      deletedTodo.deleted = false
      deletedTodo.synced = false
      await localStorageRepository.saveTodo(deletedTodo)
      return deletedTodo
    }

    todo.deleted = false
    todo.synced = false
    await localStorageRepository.saveTodo(todo)
    return todo
  }

  async getTodosByList(listLocalId: string): Promise<Todo[]> {
    return localStorageRepository.getTodosByListLocalId(listLocalId)
  }

  async getDeletedTodosByList(listLocalId: string): Promise<Todo[]> {
    return localStorageRepository.getDeletedTodosByListLocalId(listLocalId)
  }
}

export const todoListService = new TodoListService()
