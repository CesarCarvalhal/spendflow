# SpendFlow · API REST

El contrato de referencia es el OpenAPI generado (`apps/api/openapi.json`, visible en Swagger). Este documento explica las reglas y describe también lo que aún no existe.

**Implementado (fases 2 a 5):** autenticación, usuarios, equipos, categorías, empresa, avisos, auditoría, solicitudes, aprobaciones y presupuestos completos; lectura de formularios y reglas. Lo que falta indica su fase con **[F6]** o **[F7]**.

## Convenciones

- Base: `/api/v1`. JSON en `camelCase`.
- Sesión por cookie. La empresa sale siempre de la sesión.
- Dinero: entero en unidades mínimas (`amountMinor: 120000` = 1.200,00 €).
- Fechas de negocio `YYYY-MM-DD`; instantes ISO 8601 en UTC.
- Las transiciones son `POST` a una acción, no un `PATCH` de `status`.
- Listados: `?page=1&pageSize=25` (máximo 100) → `{ "items": [], "page": 1, "pageSize": 25, "total": 0 }`.
- Orden: `?sort=-createdAt`, solo por campos permitidos.
- Los campos desconocidos se rechazan. En un `PATCH`, omitir un campo lo deja igual; enviarlo a `null` es un error si no lo admite.
- Las acciones de sesión y de avisos responden `204` sin cuerpo; el resto, el recurso resultante.
- Toda respuesta lleva `X-Request-Id`, generado por el servidor.

## Errores

`application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "code": "BUDGET_EXCEEDED",
  "detail": "The request exceeds the available budget.",
  "requestId": "…",
  "errors": []
}
```

En validación, `errors` contiene elementos como `{ "path": "email", "code": "isEmail" }`, donde `code` es la regla incumplida. El frontend traduce por `code`; no muestra `detail`.

| HTTP | `code` | Cuándo |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Forma o contenido no válido |
| 401 | `UNAUTHENTICATED` | Sin sesión o caducada |
| 401 | `INVALID_CREDENTIALS` | Acceso fallido |
| 403 | `FORBIDDEN` | Acción no permitida |
| 403 | `SELF_APPROVAL_FORBIDDEN` | Decide sobre su propia solicitud |
| 403 | `DUPLICATE_APPROVER` | Ya decidió otro paso de la ronda |
| 404 | `NOT_FOUND` | No existe o no es visible |
| 409 | `VERSION_CONFLICT` | La solicitud cambió |
| 409 | `INVALID_TRANSITION` | El estado no admite la acción |
| 409 | `FORM_OUTDATED` | Hay una versión nueva del formulario |
| 409 | `BUDGET_NOT_FOUND` | No hay presupuesto para equipo y fecha |
| 409 | `BUDGET_EXCEEDED` | No alcanza y no se autorizó el exceso |
| 409 | `BUDGET_OVERLAP` | El periodo se solapa |
| 409 | `BUDGET_IN_USE` | Cambio incompatible con sus movimientos |
| 409 | `PURCHASE_NOT_AVAILABLE` | La compra vinculada no admite gastos |
| 409 | `PURCHASE_HAS_PENDING_EXPENSES` | No se puede cerrar aún |
| 409 | `PURCHASE_HAS_EXPENSES` | No se puede cancelar: tiene gastos |
| 409 | `ACCOUNT_SHARED` | La persona también pertenece a otra empresa, aunque esté desactivada en ella; no se genera su enlace de contraseña |
| 409 | `LAST_ADMIN` | Dejaría la empresa sin administrador |
| 409 | `DUPLICATE_VALUE` | Nombre o correo ya usado |
| 410 | `TOKEN_EXPIRED` | Enlace caducado o usado |
| 413 | `FILE_TOO_LARGE` | |
| 415 | `UNSUPPORTED_FILE_TYPE` | |
| 429 | `RATE_LIMITED` | |
| 500 | `INTERNAL_ERROR` | |

## Autenticación

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `POST /auth/login` | Público | Correo y contraseña. Entra en la última empresa usada |
| `POST /auth/logout` | Sesión | Cierra la sesión |
| `GET /auth/me` | Sesión | Usuario, empresa activa, permisos, equipos y lista de empresas |
| `POST /auth/switch-organization` | Sesión | `{ "organizationId": "…" }`. Exige pertenencia activa y renueva la sesión |
| `POST /auth/change-password` | Sesión | Pide la actual y cierra las demás sesiones |
| `POST /auth/credential-tokens/verify` | Público | Comprueba un enlace; el token va en el cuerpo |
| `POST /auth/credential-tokens/accept` | Público | Cuenta nueva: fija la contraseña. Cuenta existente: pide la que ya tiene |

`switch-organization` es la única ruta que recibe un identificador de empresa, y solo sirve para elegir entre las propias.

El token va en el fragmento del enlace (`/invite#…`), que el navegador no envía al servidor, y la SPA lo manda en el cuerpo. Así no queda en ningún log.

`verify` devuelve `hasPassword` para que la web sepa si debe pedir la contraseña actual o una nueva. Quien tiene el enlace puede saber así si ese correo ya tenía cuenta: también el administrador que lo generó, si lo abre.

## Usuarios y equipos

Requieren `org.manage`, salvo donde se indica. `/users` se refiere siempre a la pertenencia a la empresa activa.

| Método y ruta | Descripción |
| --- | --- |
| `GET /users` | Filtros `search`, `role`, `status` |
| `POST /users` | Crea e invita; devuelve el enlace una sola vez. No revela si el correo ya tenía cuenta |
| `GET /users/:id` | Detalle |
| `PATCH /users/:id` | Nombre y rol |
| `PUT /users/:id/permissions` | Sustituye los permisos asignados |
| `POST /users/:id/credential-link` | Nuevo enlace de invitación o contraseña |
| `POST /users/:id/disable` · `/enable` | Desactiva o reactiva |
| `GET /teams` · `GET /teams/:id` | Con sesión: los propios. Con `org.manage`, `finance.review` o `budgets.manage`: todos. Incluye sus miembros; `includeArchived` solo para administración |
| `POST /teams` · `PATCH /teams/:id` | Crea o renombra |
| `POST /teams/:id/archive` · `/unarchive` | Archiva o recupera |
| `PUT /teams/:id/members/:userId` | Añade o cambia `isManager` |
| `DELETE /teams/:id/members/:userId` | Quita del equipo |

## Configuración

Escritura con `settings.manage`.

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `GET /categories` | Sesión | Activas; `includeArchived` solo para administración |
| `POST /categories` · `PATCH /categories/:id` | `settings.manage` | |
| `POST /categories/:id/archive` · `/unarchive` | `settings.manage` | |
| `GET /forms/resolve` | Sesión | `?type=&categoryId=`: formulario y versión que corresponden |
| `GET /forms` | `settings.manage` | Lista; filtro `type` |
| `POST /forms` **[F6]** | `settings.manage` | Crea; con `copyFromId`, duplica |
| `PATCH /forms/:id` **[F6]** | `settings.manage` | Nombre, `isActive` y `categoryIds` |
| `GET /forms/:id/versions` | `settings.manage` | Historial |
| `POST /forms/:id/versions` **[F6]** | `settings.manage` | Publica; envía `baseVersion` para detectar cambios ajenos |
| `GET /approval-rules` | `settings.manage` | Con sus pasos |
| `POST /approval-rules` **[F6]** | `settings.manage` | |
| `PUT /approval-rules/:id` **[F6]** | `settings.manage` | Sustituye condiciones y pasos |
| `DELETE /approval-rules/:id` **[F6]** | `settings.manage` | Salvo la regla por defecto |
| `PUT /approval-rules/order` **[F6]** | `settings.manage` | Lista completa de identificadores |
| `GET /organization` · `PATCH /organization` | `settings.manage` | Nombre y `budgetAlertThresholds` |

## Solicitudes

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `GET /requests` | Según alcance | Filtros `type`, `status`, `teamId`, `categoryId`, `requesterId`, `purchaseId` (gastos de una compra), `mine`, `from`, `to` (fecha del gasto), `search` y `sort` |
| `POST /requests` | `requests.create` | Crea un borrador |
| `GET /requests/:id` | Según alcance | Detalle |
| `PATCH /requests/:id` | Solicitante | Edita |
| `POST /requests/:id/submit` | Solicitante | Envía o reenvía |
| `POST /requests/:id/cancel` | Solicitante; `finance.review` en compras aprobadas | Cancela. `comment` obligatorio si estaba aprobada |
| `POST /requests/:id/decisions` | Quien pueda decidir | Aprueba, rechaza o devuelve |
| `POST /requests/:id/close` | `finance.review` | Cierra una compra ejecutada |
| `GET /requests/:id/history` | Según alcance | Eventos en orden, con el comentario de cada decisión |
| `POST /requests/:id/comments` | Según alcance | `{ "body": "…" }`, hasta 2000 caracteres. No en borradores |
| `POST /requests/:id/attachments` | Solicitante | `multipart/form-data`: un archivo y `fieldKey` opcional |
| `GET /requests/:id/attachments/:attachmentId` | Según alcance | Descarga |
| `DELETE /requests/:id/attachments/:attachmentId` | Solicitante | Quita |
| `GET /approvals` | `requests.decide` o `finance.review` | Lo que **yo** puedo decidir ahora |

`PATCH`, `submit`, `cancel`, `decisions` y `close` incluyen la `version` que vio el usuario.

`GET /approvals` excluye las solicitudes propias y aquellas en las que ya decidí en la ronda. Un administrador ve también las que podría decidir por otros, con `?scope=mine|all` (por defecto `mine`). A los demás, `all` no les añade nada. Van primero las que se enviaron antes.

### Crear

```json
{
  "type": "PURCHASE",
  "teamId": "…",
  "title": "Monitores para el equipo",
  "description": "Dos monitores de 27 pulgadas",
  "supplier": "Proveedor de ejemplo",
  "categoryId": "…",
  "amountMinor": 120000,
  "spendDate": "2027-01-15",
  "purchaseId": null,
  "customValues": { "f_8kd2": "o_1" }
}
```

En un borrador solo son obligatorios `type`, `categoryId`, `teamId` y `title`. El tipo no cambia después; la categoría sí, y con ella puede cambiar el formulario. Al guardar, el servidor pasa el borrador a la versión vigente y descarta las respuestas que ya no encajan; las obligatorias se exigen al enviar.

### Detalle

```json
{
  "id": "…",
  "number": 42,
  "type": "PURCHASE",
  "status": "PENDING_APPROVAL",
  "version": 3,
  "round": 1,
  "amountMinor": 120000,
  "currency": "EUR",
  "requester": { "id": "…", "name": "…" },
  "team": { "id": "…", "name": "…" },
  "category": { "id": "…", "name": "…" },
  "formVersion": { "id": "…", "formId": "…", "version": 2, "fields": [] },
  "customValues": {},
  "currentStep": { "id": "…", "type": "FINANCE", "assignee": null, "origin": "RULE" },
  "steps": [],
  "attachments": [],
  "budget": { "id": "…", "availableMinor": 500000, "neededMinor": 120000, "missingMinor": 0, "status": "SUFFICIENT" },
  "committedMinor": null,
  "purchase": null,
  "allowedActions": ["cancel"]
}
```

`allowedActions` contiene `edit`, `submit`, `cancel`, `approve`, `reject`, `return`, `close` y `comment`, según quién consulta y el estado. `purchase` es `null` también cuando quien consulta no puede ver esa compra.

`budget.status`: `SUFFICIENT`, `INSUFFICIENT` o `MISSING`. `missingMinor` es lo que quedaría por debajo de cero al aprobar. `budget` es `null` si la solicitud no está pendiente o quien consulta no puede ver ese presupuesto. `committedMinor` es lo que le queda comprometido a una compra aprobada.

### Decidir

```json
{
  "stepId": "…",
  "version": 3,
  "decision": "APPROVE",
  "comment": null
}
```

`decision`: `APPROVE`, `REJECT` o `RETURN`. `comment` es obligatorio en las dos últimas. `stepId` es el paso que la persona tenía delante: si ya no es el actual, `VERSION_CONFLICT`. Responde con el detalle.

Comprobaciones, en este orden: visible (`404`), versión, estado, permiso sobre el paso (`FORBIDDEN`), solicitud propia (`SELF_APPROVAL_FORBIDDEN`) y doble decisión (`DUPLICATE_APPROVER`).

`authorizedOverrunMinor` autoriza un exceso y exige comentario. Es el importe que finanzas vio en pantalla (`budget.missingMinor`): si al decidir falta más, se responde `BUDGET_EXCEEDED` y no se aprueba nada. Se guarda lo que realmente faltaba. Fuera de un paso `FINANCE` se rechaza.

## Presupuestos

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `GET /budgets` | Según alcance | Filtros `teamId`, `on` (fecha) |
| `POST /budgets` | `budgets.manage` | `teamId`, `name`, `startsOn`, `endsOn`, `amountMinor` |
| `GET /budgets/:id` | Según alcance | Totales |
| `PATCH /budgets/:id` | `budgets.manage` | Todo menos el equipo. El periodo, solo sin movimientos |
| `DELETE /budgets/:id` | `budgets.manage` | Solo sin movimientos |
| `GET /budgets/:id/entries` | Responsable, finanzas, administrador | Histórico de movimientos |
| `GET /budgets/:id/breakdown` | Responsable, finanzas, administrador | Consumo por mes y por categoría |
| `GET /budgets/:id/commitments` | Responsable, finanzas, administrador | Compras con importe comprometido |
| `GET /budgets/overview` | `finance.review`, `budgets.manage` o `ADMIN` | Totales de la empresa en una fecha (`?on=`) |

```json
{
  "id": "…",
  "team": { "id": "…", "name": "…" },
  "name": "2027",
  "startsOn": "2027-01-01",
  "endsOn": "2027-12-31",
  "amountMinor": 1000000,
  "committedMinor": 120000,
  "consumedMinor": 380000,
  "availableMinor": 500000,
  "pendingMinor": 75000,
  "consumedPercent": 38,
  "reachedThreshold": null,
  "canSeeDetails": true
}
```

Todos los totales se calculan desde los movimientos. `pendingMinor` no incluye los gastos vinculados a una compra, porque su dinero ya está comprometido. `canSeeDetails` indica si quien consulta puede pedir movimientos y desgloses; si no, reciben `403`.

## Avisos

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `GET /notifications` | Sesión | Los propios; filtro `unread` |
| `GET /notifications/unread-count` | Sesión | Para el contador de la cabecera |
| `POST /notifications/:id/read` | Sesión | Marca uno |
| `POST /notifications/read-all` | Sesión | Marca todos |

La web consulta el contador cada minuto mientras la pestaña está visible. No hay WebSockets en la primera versión.

## Auditoría

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `GET /audit-events` | `audit.read` | Filtros `actorId`, `action`, `entityType`, `entityId`, `from`, `to`. Incluye `fromStatus`, `toStatus` y el comentario |

## Demo

**[F7]** Solo existen con `DEMO_MODE` activo.

| Método y ruta | Acceso | Descripción |
| --- | --- | --- |
| `POST /demo/sessions` | Público, limitado | Crea empresa ficticia y sesión |
| `GET /demo/users` | Sesión demo | Usuarios disponibles |
| `POST /demo/switch-user` | Sesión demo | Cambia de usuario |
| `POST /demo/reset` | Sesión demo | Restaura los datos |

La SPA sabe si mostrar la demo por `GET /config`, público, que devuelve `{ "demoMode": false }`.

## Salud

`GET /health/live` y `GET /health/ready`, fuera de `/api/v1` y no expuestas por el proxy.
