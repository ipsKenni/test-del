<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Todo\StoreTodoRequest;
use App\Http\Requests\Todo\UpdateTodoRequest;
use App\Http\Resources\TodoResource;
use App\Models\Todo;
use App\Models\TodoList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TodoController extends Controller
{
    /**
     * Display a listing of todos for a specific list.
     */
    public function index(TodoList $list): AnonymousResourceCollection
    {
        $this->authorize('view', $list);

        $todos = $list->todos()
            ->whereNull('completed_at')
            ->orderBy('created_at', 'desc')
            ->get();

        return TodoResource::collection($todos);
    }

    /**
     * Store a newly created todo.
     */
    public function store(StoreTodoRequest $request, TodoList $list): JsonResponse
    {
        $this->authorize('update', $list);

        $todo = $list->todos()->create($request->validated());

        return response()->json(new TodoResource($todo), 201);
    }

    /**
     * Display the specified todo.
     */
    public function show(Todo $todo): TodoResource
    {
        $this->authorize('view', $todo->todoList);

        return new TodoResource($todo);
    }

    /**
     * Update the specified todo.
     */
    public function update(UpdateTodoRequest $request, Todo $todo): TodoResource
    {
        $this->authorize('update', $todo->todoList);

        $todo->update($request->validated());

        return new TodoResource($todo);
    }

    /**
     * Remove the specified todo.
     */
    public function destroy(Todo $todo): JsonResponse
    {
        $this->authorize('delete', $todo->todoList);

        $todo->delete();

        return response()->json(null, 204);
    }

    /**
     * Mark a todo as complete (soft delete by setting completed_at).
     */
    public function complete(Todo $todo): JsonResponse
    {
        $this->authorize('update', $todo->todoList);

        $todo->update(['completed_at' => now()]);

        return response()->json([
            'message' => 'Todo erfolgreich abgehakt.',
            'todo' => new TodoResource($todo),
        ]);
    }
}
