# SpendFlow

SaaS multiempresa para pedir compras, justificar gastos, aprobarlos por pasos y controlar el presupuesto de cada equipo.

- **Aislamiento entre empresas** con Row-Level Security de PostgreSQL, comprobado con pruebas.
- **Permisos por rol** más permisos de finanzas que se conceden a personas concretas.
- **Formularios configurables**: nueve tipos de campo con condiciones y validaciones, comprobados con el mismo código en la web y en la API.
- **Editor visual de formularios** con arrastrar y soltar, vista previa y versiones: cambiar un formulario nunca altera lo ya enviado.
- **Interfaz adaptable**, del móvil al escritorio, para empleados, responsables, finanzas y administración.

**Stack:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, NestJS, Prisma y PostgreSQL.

**Estado:** en desarrollo. Hecho: acceso, empresas, equipos, permisos, avisos, auditoría, el recorrido completo de una solicitud (borrador con campos configurables y adjuntos, envío, aprobación por pasos, devolución y comentarios), presupuestos con movimientos, alertas y gráficos, administración desde la aplicación y demo interactiva. Lo siguiente es la revisión de calidad y seguridad y la publicación. El plan está en la [hoja de ruta](docs/ROADMAP.md).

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

- Web: http://localhost:5175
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

Los gastos de Viajes y las compras de Software tienen campos propios: sirven para ver los formularios configurables. Para probar la API, entra con `POST /auth/login` desde Swagger; la cookie se guarda sola.

### Demo

```sh
pnpm demo
```

Entra sin registro en una copia propia de Acme Technologies, con una guía que lleva una compra de principio a fin cambiando de persona. Usa los mismos puertos que `pnpm dev` y otra base de datos, `spendflow_demo`, que se crea sola.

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
| `UPLOADS_DIR` | Carpeta de los adjuntos; en producción, un disco persistente | `uploads`, dentro de `apps/api`. **Obligatoria en producción** |
| `MIGRATION_DATABASE_URL` | Migraciones, con `spendflow_owner` | Local. Debe definirse al migrar cualquier otro entorno |
| `DEMO_MODE` | Activa la demo. Exige una base de datos propia | `false` |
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
