# OffTodo Architektur

## Übersicht

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Browser / PWA                              │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    Vue 3 SPA (Vuetify)                       │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │   │
│  │  │   Pinia     │  │ Vue Router  │  │   IndexedDB         │ │   │
│  │  │   Store     │  │             │  │   (Local-First)     │ │   │
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘ │   │
│  └─────────────────────────────────────────────────────────────┘   │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ HTTPS/REST API
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                           Nginx (Reverse Proxy)                      │
│                    Port 80 (Dev) / Port 443 (Prod)                  │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      Laravel 12 API (PHP-FPM)                        │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐     │
│  │  JWT Auth       │  │  Controllers    │  │  Policies       │     │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘     │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐     │
│  │  Models         │  │  Migrations     │  │  Resources      │     │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘     │
└────────────────┬────────────────────────────────────┬───────────────┘
                 │                                    │
                 ▼                                    ▼
┌────────────────────────────┐       ┌────────────────────────────────┐
│       MySQL 8.0            │       │          Redis                 │
│       (Persistence)        │       │          (Cache/Session)       │
└────────────────────────────┘       └────────────────────────────────┘
```

## Local-First Architektur

### Datenfluß

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Frontend (Vue)                               │
│                                                                      │
│  ┌────────────┐     ┌────────────┐     ┌────────────────────────┐  │
│  │   User     │────▶│   Pinia    │────▶│      IndexedDB         │  │
│  │   Action   │     │   Store    │     │  (Primary Storage)     │  │
│  └────────────┘     └────────────┘     └────────────────────────┘  │
│                            │                        │               │
│                            │                        │               │
│                            ▼                        ▼               │
│                     ┌────────────┐          ┌────────────┐         │
│                     │   Sync     │◀────────▶│   Sync     │         │
│                     │  Service   │          │   Queue    │         │
│                     └────────────┘          └────────────┘         │
│                            │                                        │
└────────────────────────────┼────────────────────────────────────────┘
                             │ Online?
                             ▼
                     ┌────────────────┐
                     │   REST API     │
                     │   (Backend)    │
                     └────────────────┘
```

### Sync-Strategie

1. **Offline-First**: Alle Operationen werden zuerst lokal in IndexedDB gespeichert
2. **Sync Queue**: Änderungen werden in einer Queue gesammelt
3. **Background Sync**: Bei Netzwerkverbindung werden Änderungen synchronisiert
4. **Conflict Resolution**: Server-Daten haben Priorität (Last-Write-Wins)

## Datenmodell

### User
```typescript
interface User {
  id: number
  name: string
  email: string
  created_at: string
  updated_at: string
}
```

### TodoList
```typescript
interface TodoList {
  id: number | string      // number = server ID, string = local UUID
  name: string
  todos_count?: number
  created_at: string
  updated_at: string
  _localId?: string        // Local UUID
  _synced?: boolean        // Sync status
  _deleted?: boolean       // Soft delete flag
}
```

### Todo
```typescript
interface Todo {
  id: number | string
  title: string
  completed_at: string | null
  is_completed: boolean
  todo_list_id: number | string
  created_at: string
  updated_at: string
  _localId?: string
  _synced?: boolean
  _deleted?: boolean
}
```

## API Design

### Authentication Flow

```
┌──────────┐     ┌──────────┐     ┌──────────┐
│  Client  │     │   API    │     │   DB     │
└────┬─────┘     └────┬─────┘     └────┬─────┘
     │                │                │
     │  POST /login   │                │
     │───────────────▶│                │
     │                │  Check Creds   │
     │                │───────────────▶│
     │                │◀───────────────│
     │                │                │
     │  JWT Token     │                │
     │◀───────────────│                │
     │                │                │
     │  GET /me       │                │
     │  + Bearer Token│                │
     │───────────────▶│                │
     │                │  Get User      │
     │                │───────────────▶│
     │                │◀───────────────│
     │  User Data     │                │
     │◀───────────────│                │
```

### REST Endpoints

| Method | Endpoint | Beschreibung |
|--------|----------|--------------|
| POST | /api/auth/login | Login |
| POST | /api/auth/logout | Logout |
| POST | /api/auth/refresh | Token erneuern |
| GET | /api/auth/me | Aktueller User |
| GET | /api/lists | Alle Listen |
| POST | /api/lists | Liste erstellen |
| GET | /api/lists/{id} | Liste abrufen |
| PUT | /api/lists/{id} | Liste aktualisieren |
| DELETE | /api/lists/{id} | Liste löschen |
| GET | /api/lists/{id}/todos | Todos einer Liste |
| POST | /api/lists/{id}/todos | Todo erstellen |
| PUT | /api/todos/{id} | Todo aktualisieren |
| DELETE | /api/todos/{id} | Todo löschen |
| PATCH | /api/todos/{id}/complete | Todo abschließen |
