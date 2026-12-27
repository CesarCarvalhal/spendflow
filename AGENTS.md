# SpendFlow · Reglas de desarrollo

SaaS multiempresa de compras, gastos, aprobaciones y presupuestos. Monorepo pnpm: `apps/api` (NestJS, Prisma, PostgreSQL), `apps/web` (React, Vite) y `packages/shared`.

**Estado: fases 0 a 8 implementadas y demo publicada.** Lo siguiente está en [ROADMAP](docs/ROADMAP.md): no lo empieces sin que el usuario lo pida.

## Qué leer

Solo lo que afecte a la tarea:

| Tarea | Documento |
| --- | --- |
| Alcance y pantallas | [PRODUCT_SPEC](docs/PRODUCT_SPEC.md) |
| Capas, módulos, sesión, demo | [ARCHITECTURE](docs/ARCHITECTURE.md) |
| Tablas y migraciones | [DATABASE](docs/DATABASE.md) |
| Quién puede hacer qué | [PERMISSIONS](docs/PERMISSIONS.md) |
| Estados y presupuesto | [WORKFLOWS](docs/WORKFLOWS.md) |
| Rutas y errores | [API_SPEC](docs/API_SPEC.md) |
| Publicar, copias de seguridad | [DEPLOYMENT](docs/DEPLOYMENT.md) |

Si el código y la documentación se contradicen, avisa; no elijas en silencio. Un cambio de comportamiento actualiza su documento en la misma tarea.

## Reglas que no se rompen

1. `tenantId` sale de la sesión. Nunca de la URL, el cuerpo o una cabecera, salvo al cambiar de empresa, que comprueba la pertenencia.
2. Todo acceso a datos de empresa pasa por `tenantDb.run`. Nada de Prisma directo fuera de `database/` y `auth/`.
3. Toda tabla de empresa nueva lleva `tenant_id`, claves compuestas, RLS y prueba de acceso cruzado.
4. La autorización se decide en la API. El frontend usa `allowedActions` y los permisos recibidos solo para mostrar u ocultar.
5. Nadie decide su propia solicitud, tampoco `ADMIN`, ni dos pasos de la misma ronda. La única excepción está en [PERMISSIONS](docs/PERMISSIONS.md#separación-de-funciones).
6. Solo `BudgetLedgerService` escribe movimientos, dentro de la transacción de la solicitud. Los totales se calculan; no se guardan.
7. Orden de bloqueo: solicitud → compra vinculada → presupuesto.
8. Dinero en enteros de unidades mínimas. Nunca `float` ni cálculos con decimales.
9. `audit_events`, `budget_entries` y `request_comments` no se modifican ni se borran.
10. El código de demo vive en `modules/demo` y no relaja ninguna comprobación del resto.
11. Una cuenta puede pertenecer a varias empresas: nada que haga una empresa cambia el acceso a otra.
12. Toda transición de solicitud registra en auditoría el estado anterior y el nuevo.
13. Ni secretos ni datos personales en logs, pruebas o repositorio. No leas ni edites `.env*`.

## Código

- Identificadores, código y commits en inglés. Interfaz y documentación en español.
- TypeScript estricto. Sin `any` ni `@ts-ignore`; valida lo que llega como `unknown`.
- La solución más simple que cumpla. Sin repositorios genéricos, clases base ni abstracciones con un solo uso.
- Sin dependencias nuevas sin permiso.
- Toca solo lo necesario para la tarea.
- Comentarios solo para explicar un porqué que el código no muestra.

### API
- Controller: HTTP, DTO y permiso. Service: caso de uso y transacción. Reglas puras: funciones sin Nest ni Prisma.
- Cada ruta declara `@RequirePermission`, `@Authenticated` o `@Public`.
- Cada DTO valida con `class-validator` y aparece en Swagger.
- Errores de negocio con un `code` de API_SPEC. No lances textos sueltos.
- Sin red ni archivos dentro de una transacción.
- Listados siempre paginados y sin consultas N+1.

### Web
- Datos del servidor con TanStack Query, sin copiarlos a estado local.
- Tipos de la API generados; `lib/api/types.ts` solo les da nombre.
- Los componentes piden datos con los hooks de `lib/api/hooks.ts`. Los errores se traducen por `code` en `lib/api/error-message.ts`.
- Los campos personalizados se validan con `checkCustomValues` y su definición con `checkFormDefinition`, de `packages/shared`, también en la API. No dupliques sus reglas.
- Textos de estados y roles en `lib/labels.ts`; dinero y fechas con `lib/format.ts`.
- React Hook Form y Zod en formularios. Filtros en la URL.
- Una funcionalidad no importa de otra.
- Cada vista contempla carga, vacío, error y sin permiso.
- Usable con teclado, también lo que se arrastra. Etiquetas y foco visibles.

### Base de datos
- Migraciones pequeñas y revisadas a mano. No edites una ya aplicada.
- Comprueba que la migración generada no elimina RLS, `CHECK` ni índices parciales.
- Pide permiso antes de ejecutar migraciones o borrar datos.

## Pruebas

- Dominio y API con Jest; web y `shared` con Vitest; recorridos con Playwright.
- La API se prueba contra PostgreSQL real, conectada como `spendflow_app`. No simules Prisma.
- Un cambio en permisos, estados o presupuesto incluye el caso permitido y el denegado.
- Un error corregido incluye la prueba que lo reproduce.

## Antes de terminar

Pasa lint, tipos y pruebas de lo afectado y comunica el resultado real.

| Comando | Qué hace |
| --- | --- |
| `pnpm db:up` | Levanta PostgreSQL; las pruebas de la API lo necesitan |
| `pnpm db:seed` | Empresas y usuarios de ejemplo en la base de datos local |
| `pnpm generate` | Cliente Prisma, `openapi.json` y tipos de la web. Tras cambiar el esquema, un DTO o una ruta |
| `pnpm format:check` · `lint` · `typecheck` · `test` · `build` | Comprobaciones, las mismas que CI |
| `pnpm e2e` | Compila y recorre la aplicación con Playwright, en sus propias bases de datos y puertos |
| `pnpm --filter @spendflow/api test <patrón>` | Un solo archivo de pruebas |

En la API los imports relativos llevan extensión `.js` (ESM). `build`, `generate`, `db:seed` y `org:create` vacían `dist`: detén antes `pnpm dev`.

## Git

- Conventional Commits en inglés, cortos. Sin `Co-Authored-By` ni menciones a IA.
- No hagas commit si no se pide. Nunca `push`, merge, rebase ni despliegues.
