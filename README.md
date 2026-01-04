# OffTodo - Offline-First ToDo Application

Eine moderne, typensichere ToDo-Webanwendung mit Local-First-Ansatz und PWA-Funktionalität.

## 🚀 Features

- **Local-First**: Arbeite offline, synchronisiere wenn online
- **PWA**: Installierbar auf Desktop und Mobile
- **JWT Auth**: Sichere Authentifizierung
- **Echtzeit-Sync**: Automatische Synchronisation mit dem Server
- **Dark/Light Mode**: Vuetify Theme Support

## 📁 Projektstruktur

```
offtodo/
├── backend/          # Laravel 12 API
├── frontend/         # Vue 3 + Vuetify SPA
├── docker/           # Docker Konfigurationen
│   ├── api/          # PHP-FPM Dockerfile
│   ├── frontend/     # Node Dockerfile
│   ├── nginx/        # Nginx Configs
│   └── mysql/        # MySQL Init Scripts
├── docs/             # Dokumentation
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example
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
- IndexedDB (Custom Implementation)
- Vite 7

### Infrastructure
- Docker & Docker Compose
- Nginx
- PWA (Workbox)

## 🏃 Schnellstart

### Voraussetzungen

- Docker & Docker Compose
- Node.js 20+ (für lokale Frontend-Entwicklung)
- PHP 8.4+ & Composer (für lokale Backend-Entwicklung)

### Mit Docker (empfohlen)

```bash
# Repository klonen
git clone <repository-url>
cd offtodo

# Environment konfigurieren
cp .env.example .env

# Container starten (Development)
docker-compose -f docker-compose.yml -f docker-compose.dev.yml up -d

# Migrations ausführen
docker-compose exec api php artisan migrate --seed

# JWT Secret generieren
docker-compose exec api php artisan jwt:secret
```

Die Anwendung ist dann verfügbar unter:
- Frontend: http://localhost:3000
- API: http://localhost:8000
- Mailpit: http://localhost:8025

### Lokale Entwicklung (ohne Docker)

#### Backend

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
php artisan migrate --seed
php artisan serve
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
docker-compose build

# Container starten
docker-compose up -d

# Migrations ausführen
docker-compose exec api php artisan migrate --force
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
