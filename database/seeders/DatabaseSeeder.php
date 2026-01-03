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
        // Create admin user
        $admin = User::factory()->create([
            'name' => 'Admin',
            'email' => 'admin@offtodo.local',
            'password' => Hash::make('password'),
        ]);

        // Create regular user
        $user = User::factory()->create([
            'name' => 'Test User',
            'email' => 'user@offtodo.local',
            'password' => Hash::make('password'),
        ]);

        // Create todo lists for admin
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

        // Create todo lists for regular user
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
