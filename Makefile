.PHONY: install build test lint typecheck \
	backend-install backend-dev backend-build backend-test backend-lint backend-typecheck \
	frontend-install frontend-dev frontend-build frontend-lint frontend-typecheck

# Combined targets
install: backend-install frontend-install
build: backend-build frontend-build
test: backend-test frontend-typecheck
lint: backend-lint frontend-lint
typecheck: backend-typecheck frontend-typecheck

# Backend (TypeScript / Node.js)
backend-install:
	cd backend && npm ci

backend-dev:
	cd backend && npm run dev

backend-build:
	cd backend && npm run build

backend-test:
	cd backend && npm test

backend-lint:
	cd backend && npm run lint

backend-typecheck:
	cd backend && npm run typecheck

# Frontend (Next.js / TypeScript)
frontend-install:
	cd frontend && npm ci

frontend-dev:
	cd frontend && npm run dev

frontend-build:
	cd frontend && npm run build

frontend-lint:
	cd frontend && npm run lint

frontend-typecheck:
	cd frontend && npm run typecheck
