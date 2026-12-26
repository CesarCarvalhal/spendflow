# SpendFlow

SaaS multiempresa para pedir compras, justificar gastos, aprobarlos por pasos y controlar el presupuesto de cada equipo.

- **Aislamiento entre empresas** con Row-Level Security de PostgreSQL, comprobado con pruebas.
- **Permisos por rol** más permisos de finanzas que se conceden a personas concretas.
- **Interfaz adaptable**, del móvil al escritorio, para empleados, responsables, finanzas y administración.

**Stack:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, NestJS, Prisma y PostgreSQL.

**Estado:** en desarrollo. Hecho: la interfaz, con datos de ejemplo en memoria, y la API con acceso, empresas, usuarios, equipos, permisos, avisos, auditoría y consulta de solicitudes y presupuestos. Todavía no están conectadas. El plan está en la [hoja de ruta](docs/ROADMAP.md).

La documentación está en [docs](docs/PRODUCT_SPEC.md) y las reglas de desarrollo en [AGENTS.md](AGENTS.md).

## Requisitos

Node 24.11 o superior (CI usa la 26), pnpm 12 y Docker.

## Puesta en marcha

```sh
pnpm install
pnpm db:up        # PostgreSQL en Docker
pnpm db:migrate
pnpm generate     # cliente Prisma y tipos de la API
pnpm db:seed      # empresas y usuarios de ejemplo
pnpm dev
```

- Web: http://localhost:5175. La barra superior permite cambiar de perfil
- Swagger: http://localhost:3000/api/docs

Detén `pnpm dev` antes de repetir `generate`, `db:seed` o `build`: comparten la carpeta `dist`.

### Usuarios de ejemplo

Solo existen en local; el comando se niega a ejecutarse en producción. Contraseña: `spendflow-local`.

| Correo | Perfil |
| --- | --- |
| `ana@acme.example` | Empleada |
| `carlos@acme.example` | Responsable de dos equipos |
| `marta@acme.example` | Finanzas |
| `laura@acme.example` | Administradora de Acme y empleada en Estudio Nébula |

Para probar la API, entra con `POST /auth/login` desde Swagger; la cookie se guarda sola.

### Crear una empresa

No hay registro público. Este comando crea la empresa y muestra el enlace de invitación de su administrador:

```sh
pnpm org:create --name "Mi empresa" --admin-name "Nombre" --admin-email "correo@ejemplo.com"
```

## Variables de entorno

En local no hace falta ninguna: hay valores por defecto para la base de datos de Docker.

| Variable | Uso | Por defecto |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test` o `production` | `development` |
| `API_PORT` | Puerto de la API | `3000` |
| `DATABASE_URL` | Conexión de la API, con `spendflow_app` | Local. **Obligatoria en producción** |
| `APP_URL` | Dirección de la web: enlaces de invitación y comprobación de origen | `http://localhost:5175`. **Obligatoria en producción** |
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
