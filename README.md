# SpendFlow

SaaS multiempresa para pedir compras, justificar gastos, aprobarlos por pasos y controlar el presupuesto de cada equipo.

**[Probar la demo](https://spendflow-five.vercel.app)**, sin registro · [API en Swagger](https://spendflow-api-gm37.onrender.com/api/docs)

Usa servicios gratuitos: si lleva un rato sin visitas, tarda cerca de un minuto en despertar.

![Finanzas revisa la compra de un portátil con el presupuesto a la vista](docs/images/approval.png)

Responde a tres preguntas que por correo no tienen respuesta: en qué estado está mi solicitud, cuánto presupuesto queda y quién aprobó esto y por qué.

## Funcionalidades

- **Aislamiento entre empresas** con Row-Level Security de PostgreSQL, comprobado con pruebas.
- **Aprobación por pasos** con reglas por importe, equipo y categoría. Nadie decide sobre lo suyo ni dos veces.
- **Presupuestos que no se gastan dos veces**: aprobar compromete el dinero y dos aprobaciones simultáneas no pueden usar el mismo.
- **Permisos por rol** más permisos de finanzas que se conceden a personas concretas.
- **Formularios configurables**: nueve tipos de campo con condiciones y validaciones, comprobados con el mismo código en la web y en la API.
- **Editor visual de formularios** con arrastrar y soltar, vista previa y versiones: cambiar un formulario nunca altera lo ya enviado.
- **Interfaz adaptable**, del móvil al escritorio, para empleados, responsables, finanzas y administración.
- **Demo sin registro**: cada visitante recibe su propia empresa ficticia y una guía para probarla.

| | |
| --- | --- |
| ![Presupuesto de un equipo](docs/images/budget.png) | ![Editor de formularios](docs/images/form-editor.png) |

## Cómo está hecho

**Stack:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, NestJS, Prisma y PostgreSQL.

```mermaid
flowchart LR
  N[Navegador] --> V[Web<br/>React]
  V -- "/api" --> A[API<br/>NestJS]
  A -- "usuario sin acceso<br/>a otras empresas" --> P[(PostgreSQL<br/>RLS)]
  A --> F[Adjuntos]
```

Decisiones que marcan el proyecto, con sus alternativas en [ARCHITECTURE](docs/ARCHITECTURE.md):

- **El aislamiento lo garantiza la base de datos**, no solo el código. Si la API se conecta con un usuario que se lo salta, no se da por lista.
- **El saldo se calcula desde los movimientos** en vez de guardarse: no hay un segundo dato que pueda no cuadrar. Con 95.000 movimientos tarda 12 ms.
- **Los tipos de la web salen del contrato de la API**, y CI falla si se separan.
- **Las pruebas de la API usan PostgreSQL real**: RLS, bloqueos y restricciones son justo lo que hay que probar.
- **Sesiones en base de datos en vez de JWT**, para poder cerrarlas al instante.

**Estado:** terminado y con la [demo publicada](https://spendflow-five.vercel.app) en Vercel, Render y Neon. Así se [despliega](docs/DEPLOYMENT.md).

**Limitaciones conocidas:** una divisa por empresa, importes sin desglose de impuestos, avisos solo dentro de la aplicación y empresas creadas a mano, sin registro público. El resto está en la [hoja de ruta](docs/ROADMAP.md).

Más documentación: [producto](docs/PRODUCT_SPEC.md), [permisos](docs/PERMISSIONS.md), [flujos](docs/WORKFLOWS.md), [datos](docs/DATABASE.md) y [API](docs/API_SPEC.md). Las reglas de desarrollo están en [AGENTS.md](AGENTS.md).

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

Detén `pnpm dev` antes de repetir `generate`, `db:seed`, `build` o `e2e`: comparten la carpeta `dist`.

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
| `TRUST_PROXY` | Cuántos intermediarios hay delante de la API, para limitar por IP | `0` |
| `TEST_DATABASE_URL`, `TEST_MIGRATION_DATABASE_URL` | Base de datos de pruebas | Local |

## Comprobaciones

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test         # necesita la base de datos en marcha
pnpm build
pnpm e2e          # recorridos en un navegador; compila antes
```

La primera vez, `pnpm e2e` necesita su navegador: `pnpm --filter @spendflow/e2e exec playwright install chromium`.

Al cambiar un DTO o una ruta, ejecuta `pnpm generate` y guarda también `openapi.json` y `schema.d.ts`.
