## Frontend Architektur (DDD)

### Domain Layer
- **Entities**: Todo, TodoList (Business Objects)
- **Value Objects**: SyncOperation, MergeConflict
- **Business Rules**: Validierung, Status-Übergänge

### Application Layer
- **Services**: TodoListService, SyncService
- **Use Cases**: CRUD-Operationen, Synchronisation, Merge-Handling
- **Application Logic**: Orchestrierung der Domain-Objekte

### Infrastructure Layer
- **Repositories**: ApiRepository, LocalStorageRepository
- **External APIs**: HTTP-Client, IndexedDB
- **Adapters**: Daten-Transformation, Error-Handling

### Presentation Layer
- **Views**: Vue-Komponenten (ListsView, ListDetailView)
- **Stores**: Pinia (todos, auth)
- **Router**: Vue Router
- **UI Framework**: Vuetify

### Production Architektur (Skaliert)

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
│                    Nginx Load Balancer (Port 80/443)                 │
│                                                                      │
│    ┌──────────────────────────┐    ┌──────────────────────────┐    │
│    │   /api/* → API Backend   │    │   /* → Frontend          │    │
│    └────────────┬─────────────┘    └────────────┬─────────────┘    │
└─────────────────┼──────────────────────────────┼────────────────────┘
                  │                              │
         ┌────────┼────────┐            ┌────────┼────────┐
         ▼        ▼        ▼            ▼        ▼        ▼
    ┌────────┐┌────────┐┌────────┐ ┌────────┐┌────────┐┌────────┐
    │ API-1  ││ API-2  ││ API-3  │ │Front-1 ││Front-2 ││Front-3 │
    │PHP-FPM ││PHP-FPM ││PHP-FPM │ │ Nginx  ││ Nginx  ││ Nginx  │
    └────┬───┘└────┬───┘└────┬───┘ └────────┘└────────┘└────────┘
         │         │         │
         └─────────┼─────────┘
                   │
    ┌──────────────┴──────────────┐
    ▼                             ▼
┌────────────────┐    ┌────────────────────┐
│   MySQL 8.0    │    │      Redis         │
│  (Persistence) │    │   (Cache/Session)  │
└────────────────┘    └────────────────────┘
```

### Development Architektur (Single Instance)

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Browser                                    │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                                               ▼
┌───────────────────┐                     ┌───────────────────┐
│  Vite Dev Server  │                     │   Nginx Gateway   │
│   Port 3000       │                     │    Port 8000      │
│   (Hot Reload)    │                     │                   │
└───────────────────┘                     └─────────┬─────────┘
                                                    │
                                                    ▼
                                          ┌───────────────────┐
                                          │   Laravel API     │
                                          │    (PHP-FPM)      │
                                          └─────────┬─────────┘
                                                    │
                    ┌───────────────┬───────────────┼───────────────┐
                    ▼               ▼               ▼               ▼
            ┌───────────┐   ┌───────────┐   ┌───────────┐   ┌───────────┐
            │  MySQL    │   │   Redis   │   │  Mailpit  │   │  Adminer  │
            │   3306    │   │   6379    │   │   8025    │   │   8080    │
            └───────────┘   └───────────┘   └───────────┘   └───────────┘
```

## Docker Compose Struktur

### Production (docker-compose.yml)

```yaml
services:
  api:          # 3 Replicas (deploy.replicas: 3)
  frontend:     # 3 Replicas (deploy.replicas: 3)
  nginx:        # Load Balancer
  mysql:        # Database
  redis:        # Cache
  queue:        # Queue Worker
```

### Development (docker-compose.dev.yml)

```yaml
services:
  api:          # 1 Instanz
  frontend:     # 1 Instanz (Vite Dev Server)
  nginx:        # API Gateway
  mysql:        # Database
  redis:        # Cache
  queue:        # Queue Worker
  mailpit:      # E-Mail Testing
  adminer:      # DB Management
```

## Skalierung

Mit `deploy.replicas` in docker-compose.yml:

```yaml
api:
  deploy:
    replicas: 3

frontend:
  deploy:
    replicas: 3
```

Docker DNS balanciert automatisch zwischen allen Replicas.

### Manuelles Skalieren

```bash
# API auf 5 Instanzen
docker compose up -d --scale api=5

# Frontend auf 5 Instanzen
docker compose up -d --scale frontend=5

# Mit Make
make prod-scale-api N=5
make prod-scale-frontend N=5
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
