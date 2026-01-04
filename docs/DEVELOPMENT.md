# Entwicklungsanleitung

## Lokale Entwicklung

### Backend (Laravel)

```bash
cd backend

# Dependencies installieren
composer install

# Environment konfigurieren
cp .env.example .env
php artisan key:generate
php artisan jwt:secret

# Datenbank migrieren
php artisan migrate --seed

# Server starten
php artisan serve
```

### Frontend (Vue)

```bash
cd frontend

# Dependencies installieren
npm install

# Environment konfigurieren
cp .env.example .env

# Dev Server starten
npm run dev
```

## Docker Entwicklung

### Scaled Infrastructure (Load Balancing)

Die Entwicklungsumgebung läuft mit Load Balancing:
- **3x API Container** (api-1, api-2, api-3) hinter Nginx Load Balancer
- **3x Frontend Container** (frontend-1, frontend-2, frontend-3) hinter Nginx Load Balancer

```bash
# Alle Services starten (mit Load Balancing)
docker compose -f docker-compose.dev.yml up -d

# Status aller Container prüfen
docker compose -f docker-compose.dev.yml ps

# Logs anzeigen
docker compose -f docker-compose.dev.yml logs -f

# Logs eines spezifischen Service
docker compose -f docker-compose.dev.yml logs -f api-1
docker compose -f docker-compose.dev.yml logs -f nginx

# In API Container einloggen (einer der 3)
docker exec -it offtodo-api-1 sh

# Artisan Befehle ausführen
docker exec offtodo-api-1 php artisan migrate
docker exec offtodo-api-1 php artisan tinker
docker exec offtodo-api-1 php artisan config:clear

# Frontend Container
docker exec -it offtodo-frontend-1 sh
```

### Ports

| Service         | Port  | URL                      |
|-----------------|-------|--------------------------|
| Frontend (LB)   | 3000  | http://localhost:3000    |
| API (LB)        | 8000  | http://localhost:8000    |
| MySQL           | 3306  | localhost:3306           |
| Redis           | 6379  | localhost:6379           |
| Mailpit UI      | 8025  | http://localhost:8025    |
| Mailpit SMTP    | 1025  | localhost:1025           |

### Load Balancer Konfiguration

Die Nginx Load Balancer verwenden `least_conn` Strategie:
- [docker/nginx/default.dev.conf](../docker/nginx/default.dev.conf) - API Load Balancer
- [docker/nginx/frontend.dev.conf](../docker/nginx/frontend.dev.conf) - Frontend Load Balancer

### Health Checks

```bash
# API Health Check
curl http://localhost:8000/health

# Frontend Health Check
curl http://localhost:3000/health
```

## Code Style

### Backend (PHP)

```bash
# Laravel Pint für Code Formatting
cd backend
./vendor/bin/pint

# PHPStan für statische Analyse
./vendor/bin/phpstan analyse
```

### Frontend (TypeScript/Vue)

```bash
cd frontend

# ESLint
npm run lint

# TypeScript Check
npm run type-check

# Format mit Prettier
npm run format
```

## Git Workflow

### Commit Messages

```
feat: Neues Feature hinzugefügt
fix: Bug behoben
docs: Dokumentation aktualisiert
style: Code-Formatierung
refactor: Code-Refactoring
test: Tests hinzugefügt
chore: Maintenance-Aufgaben
```

### Branching

- `main` - Production-ready Code
- `develop` - Integration Branch
- `feature/*` - Neue Features
- `fix/*` - Bug Fixes
- `release/*` - Release Preparation

## Debugging

### Backend

```php
// In Laravel
dd($variable);           // Dump and Die
dump($variable);         // Dump
Log::info('Message');    // Log
```

### Frontend

```typescript
// Vue DevTools verwenden
console.log(variable)

// Pinia Store inspizieren
import { useTodosStore } from '@/stores/todos'
const store = useTodosStore()
console.log(store.$state)
```

### IndexedDB

Browser DevTools → Application → IndexedDB → offtodo

## Testing

### Backend

```bash
cd backend
php artisan test
php artisan test --filter=TodoListTest
```

### Frontend

```bash
cd frontend
npm run test
npm run test:coverage
```

## Hilfreiche Befehle

### Laravel

```bash
# Cache leeren
php artisan cache:clear
php artisan config:clear
php artisan route:clear
php artisan view:clear

# Alle Caches leeren
php artisan optimize:clear

# Routes anzeigen
php artisan route:list

# Model erstellen
php artisan make:model ModelName -mcrf
```

### Vue/Vite

```bash
# Production Build
npm run build

# Preview Production Build
npm run preview

# Dependency Updates
npm update
npm audit fix
```
