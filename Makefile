# =============================================================================
# Offtodo - Docker Compose Makefile
# =============================================================================

.PHONY: help dev dev-up dev-down dev-build dev-logs dev-ps dev-restart \
        prod prod-up prod-down prod-build prod-logs prod-ps prod-restart \
        clean prune shell-api shell-frontend migrate seed fresh test

# Default target
.DEFAULT_GOAL := help

# =============================================================================
# HELP
# =============================================================================
help: ## Show this help
	@echo ""
	@echo "╔══════════════════════════════════════════════════════════════════╗"
	@echo "║                    Offtodo Docker Commands                       ║"
	@echo "╚══════════════════════════════════════════════════════════════════╝"
	@echo ""
	@echo "Development:"
	@echo "  make dev              Start development environment"
	@echo "  make dev-down         Stop development environment"
	@echo "  make dev-build        Build development images"
	@echo "  make dev-logs         Show development logs"
	@echo "  make dev-ps           Show development container status"
	@echo "  make dev-restart      Restart development environment"
	@echo ""
	@echo "Production:"
	@echo "  make prod             Start production environment"
	@echo "  make prod-down        Stop production environment"
	@echo "  make prod-build       Build production images"
	@echo "  make prod-logs        Show production logs"
	@echo "  make prod-ps          Show production container status"
	@echo "  make prod-restart     Restart production environment"
	@echo ""
	@echo "Laravel:"
	@echo "  make migrate          Run database migrations"
	@echo "  make seed             Run database seeders"
	@echo "  make fresh            Fresh migrate with seed"
	@echo "  make test             Run PHPUnit tests"
	@echo ""
	@echo "Utilities:"
	@echo "  make shell-api        Open shell in API container"
	@echo "  make shell-frontend   Open shell in Frontend container"
	@echo "  make clean            Stop all and remove volumes"
	@echo "  make prune            Remove unused Docker resources"
	@echo ""

# =============================================================================
# DEVELOPMENT
# =============================================================================
dev: dev-up ## Start development environment
	@echo "✓ Development environment started"
	@echo ""
	@echo "  Frontend:  http://localhost:3000"
	@echo "  API:       http://localhost:8000"
	@echo "  Adminer:   http://localhost:8080"
	@echo "  Mailpit:   http://localhost:8025"
	@echo ""

dev-up: ## Start development containers
	docker compose -f docker-compose.dev.yml up -d

dev-down: ## Stop development containers
	docker compose -f docker-compose.dev.yml down

dev-build: ## Build development images
	docker compose -f docker-compose.dev.yml build

dev-build-no-cache: ## Build development images without cache
	docker compose -f docker-compose.dev.yml build --no-cache

dev-logs: ## Show development logs (follow)
	docker compose -f docker-compose.dev.yml logs -f

dev-logs-api: ## Show API logs
	docker compose -f docker-compose.dev.yml logs -f api

dev-logs-frontend: ## Show Frontend logs
	docker compose -f docker-compose.dev.yml logs -f frontend

dev-ps: ## Show development container status
	docker compose -f docker-compose.dev.yml ps

dev-restart: dev-down dev-up ## Restart development environment

dev-rebuild: dev-down dev-build dev-up ## Rebuild and restart development

# =============================================================================
# PRODUCTION
# =============================================================================
prod: prod-up ## Start production environment
	@echo "✓ Production environment started"
	@echo ""
	@echo "  App:  http://localhost (Port 80)"
	@echo ""

prod-up: ## Start production containers
	docker compose up -d

prod-down: ## Stop production containers
	docker compose down

prod-build: ## Build production images
	docker compose build

prod-build-no-cache: ## Build production images without cache
	docker compose build --no-cache

prod-logs: ## Show production logs (follow)
	docker compose logs -f

prod-logs-api: ## Show API logs
	docker compose logs -f api

prod-logs-frontend: ## Show Frontend logs
	docker compose logs -f frontend

prod-ps: ## Show production container status
	docker compose ps

prod-restart: prod-down prod-up ## Restart production environment

prod-rebuild: prod-down prod-build prod-up ## Rebuild and restart production

prod-scale-api: ## Scale API containers (usage: make prod-scale-api N=5)
	docker compose up -d --scale api=$(N)

prod-scale-frontend: ## Scale Frontend containers (usage: make prod-scale-frontend N=5)
	docker compose up -d --scale frontend=$(N)

# =============================================================================
# LARAVEL ARTISAN COMMANDS
# =============================================================================
migrate: ## Run database migrations
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan migrate; \
	else \
		docker compose exec api php artisan migrate; \
	fi

migrate-fresh: ## Fresh migration (drop all tables)
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan migrate:fresh; \
	else \
		docker compose exec api php artisan migrate:fresh; \
	fi

seed: ## Run database seeders
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan db:seed; \
	else \
		docker compose exec api php artisan db:seed; \
	fi

fresh: ## Fresh migrate with seed
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan migrate:fresh --seed; \
	else \
		docker compose exec api php artisan migrate:fresh --seed; \
	fi

test: ## Run PHPUnit tests
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan test; \
	else \
		docker compose exec api php artisan test; \
	fi

tinker: ## Open Laravel Tinker
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan tinker; \
	else \
		docker compose exec api php artisan tinker; \
	fi

artisan: ## Run artisan command (usage: make artisan CMD="cache:clear")
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api php artisan $(CMD); \
	else \
		docker compose exec api php artisan $(CMD); \
	fi

# =============================================================================
# SHELL ACCESS
# =============================================================================
shell-api: ## Open shell in API container
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api sh; \
	else \
		docker compose exec api sh; \
	fi

shell-frontend: ## Open shell in Frontend container
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet frontend 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec frontend sh; \
	else \
		docker compose exec frontend sh; \
	fi

shell-mysql: ## Open MySQL shell
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet mysql 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec mysql mysql -u offtodo -psecret offtodo; \
	else \
		docker compose exec mysql mysql -u offtodo -psecret offtodo; \
	fi

shell-redis: ## Open Redis CLI
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet redis 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec redis redis-cli; \
	else \
		docker compose exec redis redis-cli; \
	fi

# =============================================================================
# CLEANUP
# =============================================================================
clean: ## Stop all containers and remove volumes
	docker compose -f docker-compose.dev.yml down -v 2>/dev/null || true
	docker compose down -v 2>/dev/null || true
	@echo "✓ All containers stopped and volumes removed"

clean-dev: ## Stop dev containers and remove volumes
	docker compose -f docker-compose.dev.yml down -v

clean-prod: ## Stop prod containers and remove volumes
	docker compose down -v

prune: ## Remove unused Docker resources
	docker system prune -f
	docker volume prune -f
	@echo "✓ Unused Docker resources removed"

# =============================================================================
# INSTALLATION / SETUP
# =============================================================================
install: ## Initial setup (composer install, npm install, migrations)
	@echo "Installing backend dependencies..."
	docker compose -f docker-compose.dev.yml exec api composer install
	@echo "Running migrations..."
	docker compose -f docker-compose.dev.yml exec api php artisan migrate
	@echo "Generating app key..."
	docker compose -f docker-compose.dev.yml exec api php artisan key:generate
	@echo "✓ Installation complete"

composer-install: ## Run composer install
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet api 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec api composer install; \
	else \
		docker compose exec api composer install; \
	fi

npm-install: ## Run npm install in frontend
	@if [ -f docker-compose.dev.yml ] && docker compose -f docker-compose.dev.yml ps --quiet frontend 2>/dev/null; then \
		docker compose -f docker-compose.dev.yml exec frontend npm install; \
	else \
		docker compose exec frontend npm install; \
	fi
