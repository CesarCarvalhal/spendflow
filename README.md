# SpendFlow

Plataforma SaaS de compras, gastos, aprobaciones y presupuestos. La documentación está en [docs](docs/PRODUCT_SPEC.md) y las reglas de desarrollo en [AGENTS.md](AGENTS.md).

## Requisitos

Node 24.11 o superior (CI usa la 26), pnpm 12 y Docker.

## Puesta en marcha

```sh
pnpm install
pnpm db:up        # PostgreSQL en Docker
pnpm db:migrate
pnpm generate     # cliente Prisma y tipos de la API
pnpm dev
```

- Web: http://localhost:5175
- Swagger: http://localhost:3000/api/docs

## Variables de entorno

En local no hace falta ninguna: hay valores por defecto para la base de datos de Docker.

| Variable | Uso | Por defecto |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test` o `production` | `development` |
| `API_PORT` | Puerto de la API | `3000` |
| `DATABASE_URL` | Conexión de la API, con `spendflow_app` | Local. **Obligatoria en producción** |
| `MIGRATION_DATABASE_URL` | Migraciones, con `spendflow_owner` | Local. Debe definirse al migrar cualquier otro entorno |
| `DEMO_MODE` | Activa la demo (fase 7) | `false` |
| `TEST_DATABASE_URL`, `TEST_MIGRATION_DATABASE_URL` | Base de datos de pruebas | Local |

## Comprobaciones

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test         # necesita la base de datos en marcha
pnpm build
```

Al cambiar un DTO o una ruta, ejecuta `pnpm generate` y guarda también `openapi.json` y `schema.d.ts`.
