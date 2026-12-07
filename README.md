# Stellar DanceFun

Full-stack **TypeScript** monorepo for Stellar DEX trade streaming, wallet authentication, and account monitoring, powered by `@stellar/stellar-sdk`, Express, and Next.js.

## Monorepo Layout

```text
stellar-dancefun/
├── backend/   # Node.js + TypeScript API, Horizon SSE trade streamer, wallet auth, and CLI
├── frontend/  # Next.js 15 + React 19 + Tailwind CSS v4 wallet console
└── docs/      # Architecture and protocol documentation
```

## Quick Start

### 1. Backend (`backend/`)

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:4000` by default (targeting Stellar Testnet).

#### Key API Endpoints

| Method & Path | Description |
|---|---|
| `GET /health` | Service health, active Stellar network, and uptime |
| `GET /auth/challenge?wallet=G...` | Issue a single-use wallet authentication challenge |
| `POST /auth/verify` | Verify Ed25519 / SEP-53 wallet signature and issue session tokens |
| `POST /auth/refresh` | Rotate refresh cookie and issue a fresh access token |
| `POST /auth/logout` | Revoke the active refresh session |
| `GET /auth/me` | Return the authenticated wallet from the Bearer access token |
| `GET /api/v1/network` | Active network configuration and latest Horizon ledger |
| `GET /api/v1/accounts/:address` | Account summary, sequence, and asset balances |
| `GET /api/v1/trades?pair=XLM/USDC` | Normalized DEX & AMM trade records |
| `GET /api/v1/trades/stream?pair=XLM/USDC` | Live Server-Sent Events (SSE) trade stream |
| `GET /api/v1/ledgers` | Recent Stellar ledgers |
| `GET /api/v1/transactions` | Recent Stellar transactions (optionally filtered by `?account=`) |
| `GET /api/v1/fee-stats` | Current Horizon fee statistics |

#### CLI Usage

```bash
cd backend
npm run cli -- --help
npm run cli -- trades --pair XLM/USDC --limit 5 --json
npm run cli -- ledgers --limit 5
npm run cli -- fee-stats --json
```

### 2. Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Set `NEXT_PUBLIC_PRISM_API_URL=http://localhost:4000` in `frontend/.env.local` to connect wallet session authentication to the local TypeScript backend.

## Verification

From the repository root:

```bash
make typecheck
make lint
make test
make build
```
