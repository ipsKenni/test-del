# Entwicklungsanleitung

## Schnellstart

```bash
# Mit Make (empfohlen)
make dev

# Ohne Make
docker compose -f docker-compose.dev.yml up -d
```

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

# Environment konfigurieren (bereits vorhanden)
# .env.dev für Development
# .env.production für Production

# Dev Server starten
npm run dev
```

## Architektur verstehen

### DDD-Schichten

- **Domain**: Business-Logik (Entities, Value Objects)
- **Application**: Use Cases (Services)
- **Infrastructure**: Externe Abhängigkeiten (Repositories)
- **Presentation**: UI (Views, Stores)

### Wichtige Dateien

- `src/domain/`: Business-Entities
- `src/application/services/`: Business-Services
- `src/infrastructure/repositories/`: Daten-Zugriff
- `src/stores/`: Pinia State-Management
- `src/views/`: Vue-Komponenten

## Docker Entwicklung

### Development Environment

Die Development-Umgebung läuft mit **einzelnen Instanzen** und zusätzlichen Dev-Tools:

```bash
# Starten
make dev
# oder
docker compose -f docker-compose.dev.yml up -d

# Status prüfen
make dev-ps

# Logs anzeigen
make dev-logs

# Stoppen
make dev-down
```

### Services

| Service | Container | Port | Beschreibung |
|---------|-----------|------|--------------|
| API | offtodo-api | - | Laravel PHP-FPM |
| Nginx | offtodo-nginx | 8000 | API Gateway |
| Frontend | offtodo-frontend | 3000 | Vite Dev Server |
| MySQL | offtodo-mysql | 3306 | Datenbank |
| Redis | offtodo-redis | 6379 | Cache |
| Queue | offtodo-queue | - | Laravel Queue Worker |
| Mailpit | offtodo-mailpit | 8025, 1025 | E-Mail Testing |
| Adminer | offtodo-adminer | 8080 | DB Management |

### URLs

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API | http://localhost:8000 |
| Adminer | http://localhost:8080 |
| Mailpit | http://localhost:8025 |

## Make Commands

```bash
make help             # Alle Befehle anzeigen

# Development
make dev              # Starten
make dev-down         # Stoppen
make dev-build        # Images bauen
make dev-logs         # Logs (follow)
make dev-logs-api     # Nur API Logs
make dev-logs-frontend # Nur Frontend Logs
make dev-ps           # Container Status
make dev-restart      # Neustarten
make dev-rebuild      # Rebuild + Restart

# Laravel Artisan
make migrate          # Migrations ausführen
make migrate-fresh    # Fresh Migration
make seed             # Seeder ausführen
make fresh            # Fresh + Seed
make test             # Tests ausführen
make tinker           # Tinker öffnen
make artisan CMD="cache:clear"  # Beliebiger Artisan Befehl

# Shell Access
make shell-api        # Shell in API Container
make shell-frontend   # Shell in Frontend Container
make shell-mysql      # MySQL CLI
make shell-redis      # Redis CLI

# Cleanup
make clean            # Alles stoppen + Volumes löschen
make clean-dev        # Nur Dev stoppen + Volumes
make prune            # Ungenutzte Docker Ressourcen löschen

# Installation
make install          # Initial Setup
make composer-install # Composer Install
make npm-install      # NPM Install
```

## Container Shell Access

```bash
# API Container
make shell-api
# oder
docker compose -f docker-compose.dev.yml exec api sh

# Frontend Container
make shell-frontend
# oder
docker compose -f docker-compose.dev.yml exec frontend sh

# MySQL
make shell-mysql
# oder
docker compose -f docker-compose.dev.yml exec mysql mysql -u offtodo -psecret offtodo

# Redis
make shell-redis
# oder
docker compose -f docker-compose.dev.yml exec redis redis-cli
```

## Artisan Befehle

```bash
# Mit Make
make migrate
make fresh
make tinker
make artisan CMD="route:list"

# Direkt
docker compose -f docker-compose.dev.yml exec api php artisan migrate
docker compose -f docker-compose.dev.yml exec api php artisan tinker
docker compose -f docker-compose.dev.yml exec api php artisan config:clear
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
