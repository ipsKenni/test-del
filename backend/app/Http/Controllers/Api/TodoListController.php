<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\TodoList\StoreTodoListRequest;
use App\Http\Requests\TodoList\UpdateTodoListRequest;
use App\Http\Resources\TodoListResource;
use App\Models\TodoList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TodoListController extends Controller
{
    /**
     * Display a listing of the user's todo lists.
     */
    public function index(): AnonymousResourceCollection
    {
        $lists = auth()->user()->todoLists()
            ->withCount('todos')
            ->orderBy('created_at', 'desc')
            ->get();

        return TodoListResource::collection($lists);
    }

    /**
     * Store a newly created todo list.
     */
    public function store(StoreTodoListRequest $request): JsonResponse
    {
        $todoList = auth()->user()->todoLists()->create($request->validated());

        return response()->json(
            new TodoListResource($todoList->loadCount('todos')),
            201
        );
    }

    /**
     * Display the specified todo list.
     */
    public function show(TodoList $list): TodoListResource
    {
        $this->authorize('view', $list);

        return new TodoListResource($list->loadCount('todos')->load('todos'));
    }

    /**
     * Update the specified todo list.
     */
    public function update(UpdateTodoListRequest $request, TodoList $list): TodoListResource
    {
        $this->authorize('update', $list);

        $list->update($request->validated());

        return new TodoListResource($list->loadCount('todos'));
    }

    /**
     * Remove the specified todo list.
     */
    public function destroy(TodoList $list): JsonResponse
    {
        $this->authorize('delete', $list);

        $list->delete();

        return response()->json(null, 204);
    }
}
