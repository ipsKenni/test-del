# OffTodo - Offline-First ToDo Application

Eine moderne, typensichere ToDo-Webanwendung mit Local-First-Ansatz, DDD-Architektur und PWA-Funktionalität.

## 🚀 Features

- **Local-First**: Arbeite offline, synchronisiere wenn online
- **Batch-Sync**: Effiziente Synchronisation mit minimalen API-Requests
- **DDD-Architektur**: Domain-Driven Design mit klarer Trennung der Schichten
- **Merge-Handling**: Intelligente Konfliktlösung bei parallelen Änderungen
- **PWA**: Installierbar auf Desktop und Mobile
- **JWT Auth**: Sichere Authentifizierung
- **Echtzeit-Sync**: Automatische Synchronisation mit dem Server
- **Dark/Light Mode**: Vuetify Theme Support
- **Skalierbar**: Production-ready mit Load Balancing

## 📁 Projektstruktur

```
offtodo/
├── backend/              # Laravel 12 API
│   ├── app/
│   │   ├── Http/Controllers/Api/
│   │   │   └── SyncController.php  # Batch-Sync API
│   └── routes/api.php
├── frontend/             # Vue 3 + Vuetify SPA
│   ├── src/
│   │   ├── domain/       # Domain Layer (Entities, Value Objects)
│   │   ├── infrastructure/ # Infrastructure Layer (Repositories)
│   │   ├── application/  # Application Layer (Services)
│   │   ├── stores/       # Pinia Stores
│   │   ├── views/        # Vue Views
│   │   └── components/   # Vue Components
│   ├── .env.dev          # Development Config
│   ├── .env.production   # Production Config
│   └── vite.config.ts
├── docker/               # Docker Konfigurationen
│   ├── api/              # PHP-FPM Dockerfile
│   ├── frontend/         # Multi-stage Build Dockerfile
│   ├── nginx/            # Nginx Configs (Dev & Prod)
│   └── mysql/            # MySQL Init Scripts
├── docs/                 # Dokumentation
├── docker-compose.yml    # Production (skaliert)
├── docker-compose.dev.yml # Development (single instance)
├── Makefile              # Make Commands
└── README.md
```

## 🛠️ Technologie-Stack

### Backend
- PHP 8.4
- Laravel 12
- JWT Auth (tymon/jwt-auth)
- MySQL 8.0
- Redis

### Frontend
- Vue 3 (Composition API)
- TypeScript
- Vuetify 3
- Pinia
- Vue Router 4
- **DDD-Architektur**: Domain, Infrastructure, Application Layer
- IndexedDB (Custom Implementation)
- Vite 7

### Infrastructure
- Docker & Docker Compose
- Nginx (Load Balancer)
- PWA (Workbox)
- Multi-stage Docker Builds

## 🏃 Schnellstart

### Voraussetzungen

- Docker & Docker Compose
- Make (optional, aber empfohlen)

### Mit Make (empfohlen)

```bash
# Repository klonen
git clone <repository-url>
cd offtodo

# Environment konfigurieren
cp .env.example .env

# Development starten
make dev

# Oder Production starten
make prod
```

### Mit Docker Compose

```bash
# Development
docker compose -f docker-compose.dev.yml up -d

# Production
docker compose up -d

# Migrations ausführen
make migrate
# oder
docker compose exec api php artisan migrate --seed
```

## 🌐 URLs

### Development
| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API | http://localhost:8000 |
| Adminer | http://localhost:8080 |
| Mailpit | http://localhost:8025 |

### Production
| Service | URL |
|---------|-----|
| App | http://localhost |

## 📋 Make Commands

```bash
make help             # Alle Befehle anzeigen

# Development
make dev              # Development starten
make dev-down         # Development stoppen
make dev-logs         # Logs anzeigen
make dev-restart      # Neustarten

# Production
make prod             # Production starten
make prod-down        # Production stoppen
make prod-build       # Images bauen
make prod-scale-api N=5  # API skalieren

# Laravel
make migrate          # Migrations ausführen
make fresh            # Fresh migrate + seed
make test             # Tests ausführen
make tinker           # Laravel Tinker
make artisan CMD="..."  # Artisan Befehl

# Utilities
make shell-api        # Shell in API Container
make shell-mysql      # MySQL CLI
make clean            # Alles stoppen + Volumes löschen
```

#### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

## 👤 Test-Accounts

| E-Mail | Passwort |
|--------|----------|
| admin@offtodo.local | password |
| user@offtodo.local | password |

## 🏗️ Architektur

### Development vs Production

| Aspekt | Development | Production |
|--------|-------------|------------|
| API | 1 Instanz | 3 Replicas (skalierbar) |
| Frontend | Vite Dev Server | 3 Nginx Replicas (skalierbar) |
| Database | MySQL + Adminer | MySQL |
| Mail | Mailpit | - |
| Hot Reload | ✅ | ❌ |
| Load Balancer | ❌ | ✅ Nginx |

### Skalierung (Production)

```bash
# API auf 5 Instanzen skalieren
make prod-scale-api N=5

# Frontend auf 5 Instanzen skalieren
make prod-scale-frontend N=5
```

## 📝 API Endpoints

### Auth
- `POST /api/auth/login` - Login
- `POST /api/auth/logout` - Logout
- `POST /api/auth/refresh` - Token erneuern
- `GET /api/auth/me` - Aktueller User

### ToDo Listen
- `GET /api/lists` - Alle Listen
- `POST /api/lists` - Liste erstellen
- `GET /api/lists/{id}` - Einzelne Liste
- `PUT /api/lists/{id}` - Liste aktualisieren
- `DELETE /api/lists/{id}` - Liste löschen

### ToDos
- `GET /api/lists/{listId}/todos` - Todos einer Liste
- `POST /api/lists/{listId}/todos` - Todo erstellen
- `PUT /api/todos/{id}` - Todo aktualisieren
- `DELETE /api/todos/{id}` - Todo löschen
- `PATCH /api/todos/{id}/complete` - Todo als erledigt markieren

## 🔧 Konfiguration

### Environment Variables

| Variable | Beschreibung | Default |
|----------|--------------|---------|
| `APP_ENV` | Application Environment | local |
| `APP_DEBUG` | Debug Mode | true |
| `DB_DATABASE` | Datenbankname | offtodo |
| `DB_USERNAME` | Datenbankbenutzer | offtodo |
| `DB_PASSWORD` | Datenbankpasswort | secret |
| `JWT_SECRET` | JWT Signing Key | - |
| `JWT_TTL` | Token Gültigkeit (Minuten) | 60 |

## 📦 Production Deployment

```bash
# Production Container bauen
make prod-build

# Container starten
make prod

# Oder manuell:
docker compose build
docker compose up -d

# Migrations ausführen
make migrate
# oder
docker compose exec api php artisan migrate --force

# Skalieren
docker compose up -d --scale api=5 --scale frontend=5
```

## 🧪 Tests

### Backend Tests

```bash
cd backend
php artisan test
```

### Frontend Tests

```bash
cd frontend
npm run test
```

## 📄 Lizenz

MIT License
