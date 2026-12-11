# Pull Based File Relay

Node.js + Express 5 + TypeScript service skeleton (ESM, strict).

## Requirements

Node >= 22 (see `.nvmrc`), npm.

## Getting started

```bash
cp .env.example .env
npm install
npm run dev
```

## Scripts

| Script                            | Purpose                           |
| --------------------------------- | --------------------------------- |
| `npm run dev`                     | Run with watch mode (tsx)         |
| `npm run build` / `npm start`     | Compile to `dist/` / run compiled |
| `npm run typecheck`               | Type check only                   |
| `npm run lint` / `lint:fix`       | ESLint                            |
| `npm run format` / `format:check` | Prettier                          |

## Endpoints

- `GET /health/live` – liveness
- `GET /health/ready` – readiness (503 while shutting down)
- `/api/v1/*` – versioned API (feature routers mounted in `src/routes.ts`)

## Layout

```
src/
  config/       env validation (zod)
  core/         logger, errors
  middlewares/  request id, 404, error handler
  modules/      feature modules (health)
  app.ts        createApp()
  server.ts     bootstrap + graceful shutdown
```

## Docker

```bash
docker compose up --build
```

## Conventions

Conventional Commits are enforced by commitlint (Husky `commit-msg` hook); lint-staged runs on pre-commit.
