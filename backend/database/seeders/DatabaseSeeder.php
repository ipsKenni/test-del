<?php

namespace Database\Seeders;

use App\Models\Todo;
use App\Models\TodoList;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Create admin user (or get existing)
        $admin = User::firstOrCreate(
            ['email' => 'admin@offtodo.local'],
            [
                'name' => 'Admin',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        // Create regular user (or get existing)
        $user = User::firstOrCreate(
            ['email' => 'user@offtodo.local'],
            [
                'name' => 'Test User',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        // Create todo lists for admin (skip if already has lists)
        if ($admin->todoLists()->count() === 0) {
            $adminLists = [
                'Einkaufsliste' => ['Milch kaufen', 'Brot kaufen', 'Obst und Gemüse', 'Käse'],
                'Arbeit' => ['E-Mails beantworten', 'Meeting vorbereiten', 'Präsentation erstellen'],
            ];

            foreach ($adminLists as $listName => $todos) {
                $list = TodoList::factory()->create([
                    'user_id' => $admin->id,
                    'name' => $listName,
                ]);

                foreach ($todos as $todoTitle) {
                    Todo::factory()->create([
                        'todo_list_id' => $list->id,
                        'title' => $todoTitle,
                    ]);
                }
            }
        }

        // Create todo lists for regular user (skip if already has lists)
        if ($user->todoLists()->count() === 0) {
            $userLists = [
                'Privat' => ['Sport machen', 'Buch lesen', 'Freunde treffen'],
                'Haushalt' => ['Wäsche waschen', 'Staubsaugen', 'Küche putzen', 'Müll rausbringen'],
            ];

            foreach ($userLists as $listName => $todos) {
                $list = TodoList::factory()->create([
                    'user_id' => $user->id,
                    'name' => $listName,
                ]);

                foreach ($todos as $todoTitle) {
                    Todo::factory()->create([
                        'todo_list_id' => $list->id,
                        'title' => $todoTitle,
                    ]);
                }
            }
        }
    }
}
