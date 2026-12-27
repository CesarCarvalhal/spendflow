# SpendFlow · Arquitectura

## Visión general

Monolito modular: una SPA, una API y una base de datos. Las aprobaciones y el presupuesto deben guardarse en la misma transacción, algo sencillo aquí y costoso con microservicios.

```mermaid
flowchart LR
    U[Navegador] --> P[Proxy web<br/>mismo dominio]
    P -->|"/"| W[SPA React]
    P -->|"/api/v1"| A[API NestJS]
    A --> D[(PostgreSQL)]
    A --> F[(Archivos adjuntos)]
```

Frontend y API comparten dominio: el proxy sirve la SPA y reenvía `/api`. En desarrollo lo hace Vite. Así no hace falta CORS y la cookie de sesión es siempre propia.

## Versiones

Consultadas en npm el 26-12-2026. Se fijan al crear el proyecto.

| Paquete | Última | Propuesta | Motivo |
| --- | --- | --- | --- |
| Node.js | — | 24 LTS o la 26 ya instalada | Una sola versión para local, CI y Docker |
| TypeScript | 7.1 | **6.0** | `ts-jest` pide `<7`, `typescript-eslint` pide `<6.1` y Nest CLI usa `~6.0` |
| Prisma | 8.0.1 | **7.10** | La 8 salió el 22-12-2026 y cambia esquema, cliente y migraciones. La 7 tiene soporte hasta el 22-06-2028 |
| NestJS | 12.7 | 12 | — |
| React / Vite / Tailwind | 19.3 / 8.4 / 4.3 | Las últimas | — |
| Zod | 4.6 | 4 | — |
| dnd-kit | `core` 6.3 / `react` 0.5 | **`core` 6** | `@dnd-kit/react` sigue en 0.x. `core` es estable, aunque no se actualiza desde diciembre de 2024 |
| Jest / Vitest / Playwright | 30 / 5 / 1.66 | Las últimas | Jest solo en la API |

`npm install prisma` instala hoy la 8, así que la versión debe fijarse de forma explícita.

### Dependencias fuera del stack indicado

Aprobadas el 26-12-2026 **[D-8]**:

| Paquete | Para qué | Alternativa |
| --- | --- | --- |
| `react-router` | Rutas de la SPA | TanStack Router |
| `openapi-typescript` (desarrollo) | Tipos del cliente a partir de Swagger | Escribirlos a mano, con riesgo de desajuste |
| `@nestjs/throttler` | Limitar intentos de acceso y creación de demos | Limitarlo en el proxy |
| `@prisma/adapter-pg` | Conexión de Prisma 7 con PostgreSQL; incluye `pg` | — |
| `cookie-parser` | Leer la cookie de sesión | Leerla a mano |

Con la fase 5 se añadió `recharts` **[D-15]**, la librería de gráficos de shadcn/ui. Solo se descarga al abrir el detalle de un presupuesto.

Con la fase 8 se añadió `@playwright/test` (desarrollo), que pide el plan maestro.

Con la fase 6 se añadió `@dnd-kit` (`core`, `sortable` y `utilities`), que pide el plan maestro, para ordenar campos, opciones, reglas y pasos con ratón, dedo o teclado. Solo se descarga en administración.

shadcn/ui, que sí está en el plan, añade `radix-ui`, `lucide-react`, `class-variance-authority`, `cn`, `tw-animate-css`, `shadcn` (estilos) y la fuente Geist.

Las contraseñas usan `scrypt`, incluido en Node: no añade dependencias.

## Estructura de carpetas

```
spendflow/
├─ apps/
│  ├─ api/
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  └─ migrations/
│  │  ├─ src/
│  │  │  ├─ common/            # errores, paginación, decoradores, guards
│  │  │  ├─ config/            # variables de entorno validadas al arrancar
│  │  │  ├─ database/          # TenantDb y cliente Prisma
│  │  │  ├─ modules/
│  │  │  │  ├─ auth/
│  │  │  │  ├─ organization/   # usuarios, equipos, permisos
│  │  │  │  ├─ settings/       # formularios, categorías, reglas
│  │  │  │  ├─ requests/       # solicitudes, adjuntos, decisiones, comentarios
│  │  │  │  ├─ budgets/
│  │  │  │  ├─ notifications/
│  │  │  │  ├─ audit/
│  │  │  │  └─ demo/           # Acme Technologies y sesiones de demo
│  │  │  ├─ cli/               # alta de empresas y datos de ejemplo
│  │  │  └─ main.ts
│  │  └─ test/                 # integración con PostgreSQL real
│  └─ web/
│     ├─ public/
│     └─ src/
│        ├─ app/               # rutas, proveedores, layout
│        ├─ components/ui/     # shadcn/ui
│        ├─ components/shared/ # piezas propias: estados, listas, barras
│        ├─ features/          # auth, demo, overview, requests, budgets, team, settings
│        └─ lib/               # cliente de la API, hooks de datos, formato, textos
├─ packages/
│  └─ shared/                  # enums, permisos por rol, campos personalizados
├─ e2e/                        # Playwright
├─ docker/
├─ docs/
├─ AGENTS.md
├─ compose.yaml
├─ package.json
└─ pnpm-workspace.yaml
```

Cada carpeta de `features/` agrupa sus componentes, hooks y esquemas. Una funcionalidad no importa de otra; lo común sube a `components/` o `lib/`.

## API

Tres capas, sin más:

| Capa | Responsabilidad |
| --- | --- |
| Controller | HTTP, DTO y permiso requerido |
| Service | Caso de uso: transacción, reglas y orden de operaciones |
| Funciones puras de dominio | Transiciones, elección de regla y cálculo de presupuesto. Sin Nest ni Prisma, fáciles de probar |

No hay repositorios genéricos, CQRS ni bus de eventos: Prisma ya es la capa de datos y no hay consumidores que lo justifiquen.

### Dependencias entre módulos

```mermaid
flowchart LR
    requests --> budgets
    requests --> settings
    requests --> organization
    budgets --> organization
    settings --> organization
    organization --> auth
    demo --> auth
```

`audit`, `notifications` y `database` los usan todos. `requests` es el único que ordena movimientos y lo hace llamando a `BudgetLedgerService`, el único que escribe en ellos.

## Aislamiento entre empresas

Tres barreras independientes:

1. **Contexto.** El `tenantId` sale de la sesión. Nunca se acepta por URL, cuerpo ni cabecera. La única excepción es cambiar de empresa, que comprueba la pertenencia antes de modificar la sesión.
2. **Claves compuestas.** Las relaciones incluyen `tenant_id`, así que una solicitud no puede apuntar a un equipo de otra empresa.
3. **Row Level Security.** PostgreSQL filtra cada fila aunque el código olvide el `where`.

Todo acceso pasa por un único punto:

```ts
await tenantDb.run(tenantId, async (tx) => {
  // set_config('app.tenant_id', tenantId, true) ya aplicado a esta transacción
});
```

- El cliente Prisma directo no se exporta fuera de `database/` y `auth/`.
- La API se conecta con un usuario que no es dueño de las tablas ni puede saltarse RLS. Las migraciones usan otro.
- Coste: cada caso de uso abre una transacción, también las lecturas, con algo más de latencia. No se hacen llamadas de red ni escritura de archivos dentro.
- Las consultas incluyen igualmente `tenantId`: ayuda a usar los índices y RLS queda como red de seguridad.

Las pocas tablas globales están en [DATABASE.md](DATABASE.md#tablas-globales).

## Autenticación

- Sesión con token aleatorio opaco en cookie `HttpOnly`, `Secure` y `SameSite=Lax`. En base de datos solo se guarda su hash.
- Se prefiere a JWT porque permite cerrar sesiones al instante al desactivar a alguien o cambiar sus permisos.
- Caduca tras 12 horas sin uso y, como máximo, a los 7 días.
- Contra CSRF: además de `SameSite`, se comprueba `Origin` en toda petición que modifica datos.
- El error de acceso es el mismo exista o no el correo, y los intentos están limitados.
- Las invitaciones y los cambios de contraseña usan enlaces de un solo uso.
- Cada persona tiene **una cuenta y una pertenencia por empresa**. La sesión apunta a una sola empresa activa. Cambiar de empresa comprueba la pertenencia, renueva el token y vacía la caché de la web. **[D-9]**
- La cuenta es compartida entre empresas, así que un administrador no puede tocarla libremente:
  - Invitar a quien ya tiene cuenta no permite cambiar su contraseña; debe aceptar con la que ya usa.
  - Solo se generan enlaces de contraseña para quien no pertenece a otra empresa.
  - Al activarse en una segunda empresa se anulan los enlaces pendientes de la primera.
- **Límite conocido:** sin correos no se comprueba que una dirección pertenezca a quien la usa. Un administrador podría invitar un correo ajeno y crear él la cuenta. Es asumible mientras las empresas se crean a mano y son de confianza; antes de abrir el registro hace falta verificar el correo.

## Validación sin duplicar reglas

| Qué | Dónde |
| --- | --- |
| Forma de los datos de entrada | DTO con `class-validator` (autoridad) |
| Contrato | Swagger, generado desde los DTO |
| Tipos del frontend | Generados desde Swagger |
| Ayuda inmediata en formularios | Zod en `web`, tipado contra los tipos generados |
| Campos personalizados | Un único esquema Zod construido en `packages/shared` (`checkCustomValues`), usado en ambos lados |
| Definición de un formulario | `checkFormDefinition`, en `packages/shared`: la usan el editor y la API al publicar |
| Reglas de negocio | **Solo** en la API |

Queda una duplicación consciente: longitudes y obligatoriedad existen en el DTO y en Zod. Es el precio de usar `class-validator` y Zod a la vez. NestJS 12 admite validar con esquemas estándar, lo que permitiría usar solo Zod, pero se decidió mantener ambos. **[D-10]**

## Errores

Todas las respuestas de error usan `application/problem+json` con un `code` estable; el listado está en [API_SPEC.md](API_SPEC.md#errores). Un filtro global traduce los errores de dominio y de Prisma. Los inesperados devuelven `500` sin detalles y con `requestId`, que también aparece en los logs.

Los logs son JSON e incluyen `requestId`, `tenantId` y `userId`. Nunca contraseñas, cookies, tokens ni contenido de solicitudes.

## Transacciones críticas

| Operación | Se guarda junto |
| --- | --- |
| Enviar | Estado, ronda, pasos, auditoría, avisos |
| Decidir | Paso, estado, comentario, movimientos, auditoría, avisos |
| Cerrar o cancelar compra | Estado, liberación, auditoría |
| Cambiar de empresa | Sesión anterior y nueva |
| Publicar formulario | Versión, versión vigente, auditoría |
| Cambiar rol o permisos | Pertenencia, permisos, responsables, sesiones, auditoría |

Se usa el aislamiento por defecto de PostgreSQL con bloqueo de filas (`SELECT … FOR UPDATE`, mediante SQL directo) en el [orden fijado](WORKFLOWS.md#concurrencia).

## Archivos adjuntos

- Suben y bajan **a través de la API**, que comprueba el acceso. Nunca hay URL públicas.
- Se valida tamaño, tipo permitido y contenido real, no solo la extensión.
- Se guardan con nombre generado y se descargan con `Content-Disposition: attachment` y `nosniff`.
- `StorageService` guarda en el disco del servidor, en `UPLOADS_DIR`, que con empresas reales debe ser un volumen persistente. Si un archivo se pierde, su descarga responde `NOT_FOUND`. Con más de una instancia de la API hará falta almacenamiento de objetos. **[D-11]**
- El archivo se escribe antes que su fila. Si la fila falla se borra; si también falla eso, queda un huérfano inofensivo que limpia una tarea manual.
- No hay antivirus en la primera versión.

## Modo demo

Cada visitante obtiene una empresa ficticia nueva con datos de ejemplo. Entre visitantes rige el mismo aislamiento que entre clientes.

| Necesidad | Solución |
| --- | --- |
| Sin registro | `POST /demo/sessions` crea la empresa e inicia sesión |
| Selector de roles | Cambia el usuario de la sesión entre los de **esa** empresa |
| Persistencia | Está en base de datos; dura 24 horas |
| Restaurar | Crea una empresa nueva, mueve la sesión y elimina la anterior |
| Limpieza | Al crear una demo se borran unas pocas caducadas. No requiere tareas programadas |

### Garantías

1. `DEMO_MODE` está desactivado por defecto. Sin él, el módulo no se carga y sus rutas dan `404`. Con él, `DemoModule` envuelve a `AppModule`.
2. La demo se despliega **aparte**, con su propia base de datos.
3. Con `DEMO_MODE` activo, la API no arranca si encuentra una empresa que no sea demo, ni permite crearla.
4. El cambio de usuario exige sesión demo, empresa demo y que el destino pertenezca a ella.
5. Los usuarios demo no tienen contraseña y nadie puede ponérsela: el acceso normal y los enlaces de invitación están cerrados.
6. El borrado usa una función de base de datos que solo admite empresas demo.
7. Hay límites por IP al crear demos y límites menores de archivos (5 de 2 MB por solicitud).

La sesión caduca con su empresa. Las siete tienen prueba en `test/demo.spec.ts`, junto con los tres recorridos de la guía.

**Límite conocido:** el control por IP vive en memoria y depende de `TRUST_PROXY`, que se comprueba [tras desplegar](DEPLOYMENT.md#4-comprobar-la-ip-de-los-visitantes).

### Guía

La barra superior muestra quién eres, el paso siguiente y el botón para restaurar. Los textos están en `features/demo/scenarios.ts`; el avance sale del estado real de cada solicitud, así que la guía responde también si alguien se sale del recorrido.

## Frontend

- **Datos:** `lib/api/hooks.ts` es la única puerta a la API. Rutas, cuerpos y respuestas se comprueban contra los tipos generados.
- **Sesión caducada:** cualquier `401` vacía la sesión guardada y lleva a la entrada, que después devuelve a la página pedida. Lo que no se había guardado en un formulario se pierde.
- **Estado del servidor:** TanStack Query, con claves por funcionalidad. Al cambiar de usuario o cerrar sesión se vacía la caché.
- **Formularios:** React Hook Form con Zod. **Filtros y página:** en la URL.
- **Estado global:** ninguno aparte de sesión y caché; no se añade librería.
- Las decisiones no son optimistas: se espera al servidor, porque el presupuesto puede cambiar el resultado.
- Las rutas de administración se cargan bajo demanda; el constructor con dnd-kit no pesa a los empleados.

## Pruebas

| Nivel | Herramienta | Qué cubre |
| --- | --- | --- |
| Dominio | Jest | Transiciones, elección de reglas, cálculos |
| Integración API | Jest + PostgreSQL real | Permisos, aislamiento, transacciones, concurrencia |
| Web y `shared` | Vitest | Formularios, campos personalizados, componentes con lógica |
| Extremo a extremo | Playwright | Compra, gasto, devolución, rechazo, cancelación, exceso, demo, alta de una empresa; todas las pantallas en escritorio y móvil |

Las pruebas de la API arrancan la aplicación completa y le hacen peticiones HTTP. Una de ellas recorre todas las rutas y falla si alguna no declara quién puede usarla.

La base de datos no se simula: RLS, bloqueos y restricciones son justo lo que hay que probar.

## Infraestructura

- `compose.yaml` levanta PostgreSQL en desarrollo. API y web se ejecutan en local para recargar rápido.
- La demo pública reparte la web en Vercel, la API en Render y PostgreSQL en Neon **[D-16]**. Los pasos están en [DEPLOYMENT.md](DEPLOYMENT.md). La API tiene imagen de Docker; la web son archivos estáticos.
- Vercel añade las cabeceras de seguridad de `vercel.json`, entre ellas la política de contenido. `vite preview` lee ese archivo, así que las pruebas de extremo a extremo fallan si algo la incumple.
- Las migraciones se ejecutan como paso separado del despliegue, no al arrancar la API.
- `/health/live` dice si el proceso responde. `/health/ready`, además, si la base de datos contesta y si el usuario de la API respeta RLS: con uno que se lo salte, el despliegue no llega a publicarse.
- `TRUST_PROXY` indica cuántos intermediarios hay delante, para distinguir a cada visitante por su IP.
- Límites por IP y ruta: 300 peticiones por minuto en general, 10 en las que comprueban una contraseña o un enlace y 10 cada 10 minutos al crear demos.
- Swagger solo está en desarrollo y en la demo.
- Una sola instancia de la API, con disco persistente si hay empresas reales. **[D-11]**

## Coste de calcular los totales

El disponible se suma en cada consulta en vez de guardarse. Un índice que incluye el importe basta, y los listados suman todos los presupuestos de la página en una sola consulta.

Medido en local el 26-12-2026 con un único presupuesto de 95.000 movimientos y 100.000 solicitudes, muy por encima de los pocos miles al año que se esperan:

| Consulta | Tiempo |
| --- | --- |
| Totales | 12 ms |
| Pendiente de aprobar (5.000 solicitudes) | 3 ms |
| Página de movimientos | 12 ms |
| Desglose por mes y categoría | 206 ms |

## Rendimiento de los listados

Medido en local el 27-12-2026 a través de la API, con 100.000 solicitudes en una empresa, 223.000 pasos y 400.000 sucesos de auditoría. Mediana de cinco peticiones:

| Petición | Tiempo |
| --- | --- |
| Lista de solicitudes | 50–125 ms según el perfil |
| Buscar por texto | 80–250 ms |
| Pendientes de decidir | 85–140 ms |
| Presupuestos y su detalle | 10–25 ms |
| Detalle e historial de una solicitud | 10–20 ms |
| Auditoría | 41 ms |

Los listados de quien no administra tardaban entre 400 y 900 ms hasta que se añadió un índice por persona asignada. La búsqueda recorre todas las solicitudes de la empresa: con muchas más harán falta índices de texto.

## Alternativas descartadas

| Alternativa | Motivo |
| --- | --- |
| Microservicios | Transacciones distribuidas sin necesidad |
| Una base de datos o esquema por empresa | Complica migraciones y la demo, que crea empresas continuamente |
| Tablas separadas para compras y gastos | Duplicaría flujo, permisos, adjuntos e historial |
| Motor de workflows externo | Los pasos son lineales |
| JWT | No se revoca al instante |
| Totales de presupuesto guardados | Un segundo dato que podría no cuadrar con los movimientos |
| Demo solo en el navegador | Obligaría a duplicar la API y las reglas |
