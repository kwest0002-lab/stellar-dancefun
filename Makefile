.PHONY: build test test-e2e bench lint fmt \
	backend-build backend-test backend-test-e2e backend-bench backend-lint backend-fmt \
	frontend-install frontend-dev frontend-build frontend-lint frontend-typecheck

# Combined targets
build: backend-build frontend-build
test: backend-test frontend-typecheck
lint: backend-lint frontend-lint
fmt: backend-fmt

# Backend (Go)
backend-build:
	$(MAKE) -C backend build

backend-test:
	$(MAKE) -C backend test

backend-test-e2e:
	$(MAKE) -C backend test-e2e

backend-bench:
	$(MAKE) -C backend bench

backend-lint:
	$(MAKE) -C backend lint

backend-fmt:
	$(MAKE) -C backend fmt

# Frontend (Next.js)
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

# Legacy aliases
test-e2e: backend-test-e2e
bench: backend-bench
