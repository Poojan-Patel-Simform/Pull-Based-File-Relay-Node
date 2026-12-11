# Pull Based File Relay

Node.js + Express 5 + TypeScript service skeleton (ESM, strict).

## Requirements

Node >= 22 (see `.nvmrc`), npm.

## Getting started

```bash
cp .env.example .env
docker compose up -d db   # PostgreSQL (set POSTGRES_PORT if 5432 is taken)
npm install              # also generates the Prisma client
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

## Database

PostgreSQL via Prisma 7 (`prisma/schema.prisma`, client generated to `src/generated/prisma`).
Migrations are never run on app boot: apply them with `npm run db:deploy` as a deploy step.

| Script                     | Purpose                              |
| -------------------------- | ------------------------------------ |
| `db:generate`              | Regenerate the Prisma client         |
| `db:migrate` / `db:deploy` | Create+apply (dev) / apply (deploy)  |
| `db:studio` / `db:reset`   | Browse data / reset the dev database |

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
