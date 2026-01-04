<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\TodoController;
use App\Http\Controllers\Api\TodoListController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

// =============================================================================
// Authentication Routes (Public)
// =============================================================================
Route::prefix('auth')->group(function () {
    Route::post('login', [AuthController::class, 'login']);
    Route::post('logout', [AuthController::class, 'logout'])->middleware('auth:api');
    Route::post('refresh', [AuthController::class, 'refresh'])->middleware('auth:api');
    Route::get('me', [AuthController::class, 'me'])->middleware('auth:api');
});

// =============================================================================
// Protected Routes (Require Authentication)
// =============================================================================
Route::middleware('auth:api')->group(function () {
    // Todo Lists
    Route::apiResource('lists', TodoListController::class);

    // Todos (nested under lists)
    Route::apiResource('lists.todos', TodoController::class)->shallow();

    // Complete a todo (marks as done)
    Route::patch('todos/{todo}/complete', [TodoController::class, 'complete']);
});
