# Database migrations run as an explicit deploy step, never on app boot

We use Prisma with PostgreSQL and apply migrations with `prisma migrate deploy` as a separate step (CI/CD job or one-off container), not from the app's startup. Running them on boot races between replicas and turns a failed migration into a crash loop. As a result the runtime image ships without the Prisma CLI.
