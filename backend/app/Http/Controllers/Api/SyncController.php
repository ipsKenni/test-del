<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Todo;
use App\Models\TodoList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SyncController extends Controller
{
    /**
     * Pull all data for the authenticated user in a single request.
     * Returns all lists with their todos.
     */
    public function pull(Request $request): JsonResponse
    {
        $user = auth()->user();

        // Get optional "since" parameter for incremental sync
        $since = $request->query('since');

        $query = $user->todoLists()->with(['todos' => function ($q) use ($since) {
            if ($since) {
                $q->where('updated_at', '>', $since);
            }
        }]);

        if ($since) {
            // Incremental sync - only get changed items
            $query->where('updated_at', '>', $since);
        }

        $lists = $query->get();

        // Also get lists that weren't changed but have changed todos
        if ($since) {
            $listsWithChangedTodos = $user->todoLists()
                ->whereHas('todos', fn($q) => $q->where('updated_at', '>', $since))
                ->whereNotIn('id', $lists->pluck('id'))
                ->with(['todos' => fn($q) => $q->where('updated_at', '>', $since)])
                ->get();

            $lists = $lists->merge($listsWithChangedTodos);
        }

        return response()->json([
            'data' => $lists->map(fn($list) => [
                'id' => $list->id,
                'name' => $list->name,
                'created_at' => $list->created_at->toIso8601String(),
                'updated_at' => $list->updated_at->toIso8601String(),
                'todos' => $list->todos->map(fn($todo) => [
                    'id' => $todo->id,
                    'list_id' => $todo->todo_list_id,
                    'title' => $todo->title,
                    'is_completed' => $todo->is_completed,
                    'created_at' => $todo->created_at->toIso8601String(),
                    'updated_at' => $todo->updated_at->toIso8601String(),
                ]),
            ]),
            'server_time' => now()->toIso8601String(),
        ]);
    }

    /**
     * Push changes from client to server in a single batch request.
     * Handles creates, updates, and deletes for both lists and todos.
     */
    public function push(Request $request): JsonResponse
    {
        $request->validate([
            'operations' => 'required|array',
            'operations.*.type' => 'required|in:create,update,delete',
            'operations.*.entity' => 'required|in:list,todo',
            'operations.*.data' => 'required|array',
            'operations.*.client_id' => 'nullable|string', // For mapping local IDs to server IDs
        ]);

        $user = auth()->user();
        $results = [];
        $idMappings = []; // Maps client_id to server_id

        DB::beginTransaction();

        try {
            foreach ($request->operations as $index => $operation) {
                $result = $this->processOperation($user, $operation, $idMappings);
                $results[] = [
                    'index' => $index,
                    'success' => $result['success'],
                    'data' => $result['data'] ?? null,
                    'error' => $result['error'] ?? null,
                    'client_id' => $operation['client_id'] ?? null,
                    'server_id' => $result['server_id'] ?? null,
                ];

                // Track ID mappings for subsequent operations
                if ($result['success'] && isset($operation['client_id']) && isset($result['server_id'])) {
                    $idMappings[$operation['entity']][$operation['client_id']] = $result['server_id'];
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'results' => $results,
                'id_mappings' => $idMappings,
                'server_time' => now()->toIso8601String(),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'success' => false,
                'message' => 'Sync failed: ' . $e->getMessage(),
                'results' => $results,
            ], 500);
        }
    }

    /**
     * Process a single sync operation.
     */
    private function processOperation($user, array $operation, array &$idMappings): array
    {
        $type = $operation['type'];
        $entity = $operation['entity'];
        $data = $operation['data'];

        try {
            if ($entity === 'list') {
                return $this->processListOperation($user, $type, $data);
            } else {
                return $this->processTodoOperation($user, $type, $data, $idMappings);
            }
        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * Process a list operation.
     */
    private function processListOperation($user, string $type, array $data): array
    {
        switch ($type) {
            case 'create':
                $list = $user->todoLists()->create([
                    'name' => $data['name'],
                ]);
                return [
                    'success' => true,
                    'server_id' => $list->id,
                    'data' => [
                        'id' => $list->id,
                        'name' => $list->name,
                        'created_at' => $list->created_at->toIso8601String(),
                        'updated_at' => $list->updated_at->toIso8601String(),
                    ],
                ];

            case 'update':
                $list = $user->todoLists()->findOrFail($data['id']);
                $list->update(['name' => $data['name']]);
                return [
                    'success' => true,
                    'server_id' => $list->id,
                    'data' => [
                        'id' => $list->id,
                        'name' => $list->name,
                        'updated_at' => $list->updated_at->toIso8601String(),
                    ],
                ];

            case 'delete':
                $list = $user->todoLists()->findOrFail($data['id']);
                $list->delete();
                return [
                    'success' => true,
                    'server_id' => $data['id'],
                ];

            default:
                throw new \InvalidArgumentException("Unknown operation type: $type");
        }
    }

    /**
     * Process a todo operation.
     */
    private function processTodoOperation($user, string $type, array $data, array &$idMappings): array
    {
        switch ($type) {
            case 'create':
                // Resolve list_id - might be a client_id that was just created
                $listId = $data['list_id'];
                if (isset($idMappings['list'][$listId])) {
                    $listId = $idMappings['list'][$listId];
                }

                $list = $user->todoLists()->findOrFail($listId);
                $todo = $list->todos()->create([
                    'title' => $data['title'],
                    'is_completed' => $data['is_completed'] ?? false,
                ]);

                return [
                    'success' => true,
                    'server_id' => $todo->id,
                    'data' => [
                        'id' => $todo->id,
                        'list_id' => $todo->todo_list_id,
                        'title' => $todo->title,
                        'is_completed' => $todo->is_completed,
                        'created_at' => $todo->created_at->toIso8601String(),
                        'updated_at' => $todo->updated_at->toIso8601String(),
                    ],
                ];

            case 'update':
                $todo = Todo::whereHas('todoList', fn($q) => $q->where('user_id', $user->id))
                    ->findOrFail($data['id']);

                $updateData = [];
                if (isset($data['title'])) $updateData['title'] = $data['title'];
                if (isset($data['is_completed'])) $updateData['is_completed'] = $data['is_completed'];

                $todo->update($updateData);

                return [
                    'success' => true,
                    'server_id' => $todo->id,
                    'data' => [
                        'id' => $todo->id,
                        'title' => $todo->title,
                        'is_completed' => $todo->is_completed,
                        'updated_at' => $todo->updated_at->toIso8601String(),
                    ],
                ];

            case 'delete':
                $todo = Todo::whereHas('todoList', fn($q) => $q->where('user_id', $user->id))
                    ->findOrFail($data['id']);
                $todo->delete();

                return [
                    'success' => true,
                    'server_id' => $data['id'],
                ];

            default:
                throw new \InvalidArgumentException("Unknown operation type: $type");
        }
    }

    /**
     * Full sync - combines pull and push in one request.
     * Client sends local changes and receives server state.
     */
    public function sync(Request $request): JsonResponse
    {
        $user = auth()->user();

        $request->validate([
            'operations' => 'nullable|array',
            'last_sync' => 'nullable|date',
        ]);

        $results = [];
        $idMappings = [];

        DB::beginTransaction();

        try {
            // First, process any push operations
            if ($request->has('operations') && count($request->operations) > 0) {
                foreach ($request->operations as $index => $operation) {
                    $result = $this->processOperation($user, $operation, $idMappings);
                    $results[] = [
                        'index' => $index,
                        'success' => $result['success'],
                        'data' => $result['data'] ?? null,
                        'error' => $result['error'] ?? null,
                        'client_id' => $operation['client_id'] ?? null,
                        'server_id' => $result['server_id'] ?? null,
                    ];

                    if ($result['success'] && isset($operation['client_id']) && isset($result['server_id'])) {
                        $idMappings[$operation['entity']][$operation['client_id']] = $result['server_id'];
                    }
                }
            }

            DB::commit();

            // Then, pull all server data
            $lists = $user->todoLists()->with('todos')->get();

            return response()->json([
                'success' => true,
                'push_results' => $results,
                'id_mappings' => $idMappings,
                'data' => $lists->map(fn($list) => [
                    'id' => $list->id,
                    'name' => $list->name,
                    'created_at' => $list->created_at->toIso8601String(),
                    'updated_at' => $list->updated_at->toIso8601String(),
                    'todos' => $list->todos->map(fn($todo) => [
                        'id' => $todo->id,
                        'list_id' => $todo->todo_list_id,
                        'title' => $todo->title,
                        'is_completed' => $todo->is_completed,
                        'created_at' => $todo->created_at->toIso8601String(),
                        'updated_at' => $todo->updated_at->toIso8601String(),
                    ]),
                ]),
                'server_time' => now()->toIso8601String(),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'success' => false,
                'message' => 'Sync failed: ' . $e->getMessage(),
            ], 500);
        }
    }
}
