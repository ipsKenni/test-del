// Domain Value Object: MergeConflict
import type { TodoList } from '../entities/TodoList'
import type { Todo } from '../entities/Todo'

export type MergeStrategy = 'keepLocal' | 'keepServer' | 'merge'

export interface ListMergeCandidate {
  localList: TodoList
  serverList?: TodoList          // Matching server list (same name)
  allServerLists: TodoList[]     // All available server lists for manual merge target selection
  localTodos: Todo[]
  serverTodos: Todo[]
  suggestedStrategy: MergeStrategy
}

export interface MergeDecision {
  localListId: string
  serverListId?: number
  strategy: MergeStrategy
  // For merge strategy: which server list to merge into
  targetServerListId?: number
}

export interface MergeResult {
  success: boolean
  mergedLists: TodoList[]
  mergedTodos: Todo[]
  errors: string[]
}
