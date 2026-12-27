# SpendFlow · Modelo de datos

PostgreSQL con Prisma. La fuente de verdad son `schema.prisma` y las migraciones; este documento explica el modelo y sus porqués. Todas las tablas existen desde la fase 2, aunque algunas todavía solo se leen.

## Convenciones

- Tablas y columnas en `snake_case`; modelos y campos de Prisma en `PascalCase` y `camelCase`.
- Claves `uuid` versión 7: ordenables por fecha y no adivinables por secuencia.
- Fechas con hora en `timestamptz` (UTC). Fechas de negocio en `date`, sin zona horaria.
- **Dinero** en `bigint`, en unidades mínimas (céntimos) y con sufijo `_minor`. Máximo 10¹³, que cabe con exactitud en un número de JavaScript. Nunca decimales flotantes.
- Toda tabla de empresa tiene `tenant_id NOT NULL`, `UNIQUE (tenant_id, id)` y RLS.
- Las relaciones entre tablas de empresa usan clave compuesta `(tenant_id, x_id)`.
- Todas las tablas llevan `created_at`; las editables, también `updated_at`. No se repite abajo.

## Diagrama

```mermaid
erDiagram
    users ||--o{ memberships : tiene
    tenants ||--o{ memberships : agrupa
    memberships ||--o{ sessions : abre
    memberships ||--o{ user_permissions : recibe
    memberships ||--o{ team_members : pertenece
    memberships ||--o{ notifications : recibe
    tenants ||--o{ teams : tiene
    teams ||--o{ team_members : agrupa
    teams ||--o{ budgets : dispone
    forms ||--|{ form_versions : publica
    forms ||--o{ form_categories : atiende
    categories ||--o{ form_categories : elige
    categories ||--o{ requests : clasifica
    form_versions ||--o{ requests : define
    teams ||--o{ requests : origina
    memberships ||--o{ requests : solicita
    requests |o--o{ requests : "compra vinculada"
    requests ||--o{ approval_steps : requiere
    requests ||--o{ request_comments : recibe
    requests ||--o{ attachments : adjunta
    approval_rules ||--|{ approval_rule_steps : define
    budgets ||--o{ budget_entries : registra
    requests ||--o{ budget_entries : genera
    tenants ||--o{ audit_events : registra
```

En todas las tablas de empresa, las columnas que identifican a una persona (`requester_id`, `actor_id`, `assignee_id`…) guardan el `user_id` y apuntan a `memberships (tenant_id, user_id)`. Así es imposible referirse a alguien que no pertenece a la empresa.

## Tablas globales

No tienen RLS porque se consultan **antes** de conocer la empresa. Solo accede a ellas `auth/`; los demás módulos, demo incluida, lo hacen a través de su servicio.

### `users`
La cuenta de acceso de una persona, común a todas sus empresas.

| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | uuid PK | |
| `email` | text | Único en toda la plataforma, en minúsculas |
| `password_hash` | text null | Vacío hasta aceptar la primera invitación y siempre en usuarios demo |

No contiene nombre, rol ni permisos: eso pertenece a cada empresa. Los usuarios demo llevan un correo interno generado, porque hay una Ana García por cada demo.

### `sessions`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | uuid PK | |
| `token_hash` | text | Único |
| `tenant_id`, `user_id` | uuid | Empresa activa. FK compuesta a `memberships` |
| `is_demo` | boolean | |
| `last_used_at`, `expires_at` | timestamptz | |

### `credential_tokens`
Enlaces de un solo uso: `id`, `token_hash` (único), `tenant_id`, `user_id`, `purpose` (`INVITE`, `RESET`), `expires_at`, `used_at`.

## Organización

### `tenants`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | uuid PK | RLS compara con esta columna |
| `name` | text | |
| `currency` | char(3) | No cambia si existen solicitudes o presupuestos |
| `next_request_number` | integer | Numeración de solicitudes |
| `budget_alert_thresholds` | integer[] | Por defecto `{70,85,100}`. De 1 a 5 valores entre 1 y 100, ordenados y sin repetir |
| `is_demo` | boolean | Inmutable |
| `demo_expires_at` | timestamptz null | Obligatorio solo si `is_demo` |

### `memberships`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `tenant_id`, `user_id` | uuid | PK compuesta |
| `name` | text | Nombre visible en esta empresa |
| `email` | text | Copia del correo de la cuenta, para mostrarlo sin leer `users`. Único por empresa. No editable en la primera versión |
| `role` | enum | `EMPLOYEE`, `MANAGER`, `ADMIN` |
| `status` | enum | `INVITED`, `ACTIVE`, `DISABLED` |
| `last_access_at` | timestamptz null | Último inicio de sesión en esta empresa. Decide en cuál se entra; null hasta aceptar la invitación |

### `user_permissions`
`tenant_id`, `user_id`, `permission`, `granted_by_id`. PK `(tenant_id, user_id, permission)`. `CHECK permission IN ('finance.review', 'budgets.manage')`.

### `teams`
`id`, `tenant_id`, `name` (único por empresa), `archived_at` null.

### `team_members`
`tenant_id`, `team_id`, `user_id`, `is_manager`. PK `(tenant_id, team_id, user_id)`. Una persona puede estar en varios equipos y un equipo puede tener varios responsables.

## Configuración

### `categories`
`id`, `tenant_id`, `name` (único por empresa), `archived_at` null.

### `forms`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id` | uuid | Único además `(tenant_id, id, request_type)` |
| `request_type` | enum | `PURCHASE`, `EXPENSE`. Inmutable |
| `name` | text | Único por empresa |
| `is_default` | boolean | Índice único parcial: uno por empresa y tipo |
| `is_active` | boolean | `CHECK`: el formulario por defecto está activo |

### `form_categories`
`tenant_id`, `request_type`, `category_id`, `form_id`. PK `(tenant_id, request_type, category_id)`: cada categoría lleva a un solo formulario por tipo. La FK a `forms` incluye `request_type`, así que no se puede asignar un formulario del otro tipo.

### `form_versions`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id`, `form_id` | uuid | |
| `version` | integer | Único por formulario |
| `fields` | jsonb | Definición de campos personalizados |
| `is_current` | boolean | Índice único parcial: una vigente por formulario |
| `published_by_id` | uuid | |

Elemento de `fields`:

```json
{
  "key": "f_8kd2",
  "type": "SELECT",
  "label": "Centro de coste",
  "description": null,
  "required": true,
  "defaultValue": "o_1",
  "options": [{ "key": "o_1", "label": "Oficina" }],
  "validation": null,
  "visibleWhen": { "field": "f_2hx9", "operator": "EQUALS", "value": true }
}
```

- Tipos, validaciones y reglas de visibilidad: [WORKFLOWS.md](WORKFLOWS.md#campos).
- `operator`: `EQUALS`, `NOT_EQUALS` o `CONTAINS` (este último solo con `MULTI_SELECT`).
- `validation` admite `min` y `max`; su significado depende del tipo.
- El orden del array es el orden en pantalla. Máximo 30 campos.

Se usa JSONB, en lugar de una tabla por campo y valor, porque se leen y escriben siempre en bloque y cada versión es inmutable. La contrapartida es que no se podrá filtrar por ellos con eficiencia sin trabajo adicional.

### `approval_rules`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id` | uuid | |
| `name` | text | |
| `priority` | integer | Único por empresa, diferible para reordenar |
| `is_default` | boolean | Índice único parcial: una por empresa |
| `is_active` | boolean | |
| `request_type`, `team_id`, `category_id` | null | Null = cualquiera |
| `above_amount_minor` | bigint null | Se aplica a importes estrictamente mayores |

`CHECK`: la regla por defecto está activa y no tiene condiciones.

### `approval_rule_steps`
`id`, `tenant_id`, `rule_id`, `position`, `type` (`TEAM_MANAGER`, `SPECIFIC_USER`, `FINANCE`), `user_id` null. `CHECK`: `user_id` solo, y siempre, en `SPECIFIC_USER`. Único `(tenant_id, rule_id, position)`.

## Solicitudes

### `requests`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id` | uuid | |
| `number` | integer | Único por empresa. Se muestra como `SF-42`. Puede haber saltos |
| `type` | enum | `PURCHASE`, `EXPENSE` |
| `status` | enum | `DRAFT`, `PENDING_APPROVAL`, `RETURNED`, `APPROVED`, `REJECTED`, `CANCELLED`, `CLOSED` |
| `requester_id`, `team_id` | uuid | |
| `category_id` | uuid | Determina el formulario |
| `title` | text | |
| `description`, `supplier` | text null | |
| `amount_minor` | bigint null | Obligatorio y > 0 al enviar |
| `spend_date` | date null | Prevista o real. Obligatoria al enviar |
| `purchase_id` | uuid null | Compra vinculada; solo en `EXPENSE` |
| `form_version_id` | uuid | |
| `custom_values` | jsonb | `{ "f_8kd2": "o_1" }`. Los campos `FILE` no aparecen: son adjuntos |
| `round` | integer | 0 en borrador |
| `version` | integer | Control de concurrencia |
| `submitted_at`, `resolved_at` | timestamptz null | |

`CHECK`:
- `purchase_id` solo en gastos.
- `CLOSED` solo en compras.
- Salvo `DRAFT`, `RETURNED` y `CANCELLED`: importe y fecha presentes.

La moneda no se copia: es la de la empresa, que no puede cambiar.

### `approval_steps`
Copia de los pasos para cada ronda.

| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id`, `request_id` | uuid | |
| `round`, `position` | integer | Único `(tenant_id, request_id, round, position)` |
| `type` | enum | |
| `assignee_id` | uuid null | Solo en `SPECIFIC_USER` |
| `origin` | enum | `RULE`, `BUDGET` (añadido por falta de presupuesto) |
| `status` | enum | `WAITING`, `ACTIVE`, `APPROVED`, `RETURNED`, `REJECTED`, `SKIPPED` |
| `decided_by_id`, `decided_at` | null | |
| `authorized_overrun_minor` | bigint null | Exceso autorizado por finanzas. > 0 y solo en pasos `FINANCE` aprobados |

Índice único parcial `(tenant_id, request_id) WHERE status = 'ACTIVE'`: solo hay un paso activo.
Índice único parcial `(tenant_id, request_id, round, decided_by_id) WHERE decided_by_id IS NOT NULL AND origin = 'RULE'`: nadie decide dos pasos de la misma ronda. Para los pasos con origen `BUDGET`, el servicio comprueba que quien decide no haya decidido otro paso que no sea de finanzas.

### `request_comments`
`id`, `tenant_id`, `request_id`, `author_id`, `step_id` null, `body`. Con `step_id`, es el comentario de una decisión. No se editan ni se borran.

### `attachments`
`id`, `tenant_id`, `request_id`, `uploaded_by_id`, `field_key` null, `file_name`, `storage_key` (único), `mime_type`, `size_bytes`. Con `field_key`, responde a un campo `FILE`; sin él, es un adjunto general.

## Presupuestos

### `budgets`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id`, `team_id` | uuid | |
| `name` | text | |
| `starts_on`, `ends_on` | date | Ambos incluidos; `ends_on >= starts_on` |
| `amount_minor` | bigint | ≥ 0 |

Una restricción de exclusión sobre `(tenant_id, team_id, daterange(starts_on, ends_on, '[]'))` impide solapes. Requiere la extensión `btree_gist`.

### `budget_entries`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id`, `budget_id` | uuid | |
| `request_id` | uuid | Solicitud que causa el movimiento |
| `purchase_id` | uuid null | Compra cuyo compromiso cambia; en `COMMIT` y `RELEASE` |
| `type` | enum | `COMMIT`, `RELEASE`, `CONSUME` |
| `amount_minor` | bigint | > 0 |
| `actor_id` | uuid | |

Único `(tenant_id, request_id, type)`: repetir una operación no duplica dinero.

Comprometido restante de una compra = suma de `COMMIT` − suma de `RELEASE` con su `purchase_id`.

**Sin totales guardados.** Comprometido, consumido y disponible se suman desde esta tabla. Para decidir se bloquea primero la fila de `budgets` y luego se suma: ninguna otra aprobación puede añadir movimientos entre medias. Solo `BudgetLedgerService` escribe aquí.

El consumo mensual y por categoría se obtiene uniendo los `CONSUME` con la fecha y categoría de su solicitud.

## Avisos

### `notifications`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id`, `user_id` | uuid | Destinatario |
| `type` | enum | Ver [WORKFLOWS.md](WORKFLOWS.md#avisos) |
| `request_id`, `budget_id` | uuid null | `CHECK`: exactamente uno |
| `data` | jsonb | Lo mínimo para mostrarlo, sin texto de comentarios |
| `read_at` | timestamptz null | Lo único modificable |

## Auditoría

### `audit_events`
| Columna | Tipo | Notas |
| --- | --- | --- |
| `id`, `tenant_id` | uuid | |
| `actor_id` | uuid null | Null = sistema |
| `action` | text | `request.submitted`, `user.role_changed`… |
| `entity_type`, `entity_id` | text, uuid | |
| `from_status`, `to_status` | enum null | Estado anterior y nuevo de la solicitud |
| `comment_id` | uuid null | Comentario de la decisión |
| `data` | jsonb | Otros cambios relevantes. Sin secretos ni textos de comentarios |
| `request_id_http` | text null | Para cruzar con los logs |

`CHECK`: toda transición de solicitud lleva `to_status`, y también `from_status` salvo al crearla. Una aprobación intermedia guarda `PENDING_APPROVAL` en ambos.

Alimenta tanto la auditoría general como el historial de cada solicitud: una sola fuente. Los comentarios se referencian por identificador.

## Permisos de base de datos

| Usuario | Uso | Privilegios |
| --- | --- | --- |
| `spendflow_owner` | Migraciones | Dueño de las tablas |
| `spendflow_app` | API y comandos | Lectura y escritura con RLS; sin `BYPASSRLS` |

- Sobre `audit_events`, `budget_entries` y `request_comments`, la aplicación solo puede leer e insertar.
- Tampoco puede borrar solicitudes, equipos, categorías ni formularios. De `form_versions` solo cambia `is_current`; de `notifications`, `read_at`; de `users`, la contraseña.
- Política de cada tabla de empresa, para lectura y escritura:

```sql
tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
```

- **Excepción para el selector de empresa.** Una persona debe poder listar sus empresas sin conocerlas de antemano. `memberships` y `tenants` tienen una segunda política, **solo de lectura**, que deja ver las propias filas según `app.user_id`. Solo `auth/` fija ese valor, en una transacción aparte; `tenantDb.run` nunca lo hace.

La aplicación no tiene permiso para modificar `tenants.is_demo`.

Sin contexto no se devuelve ninguna fila. El alta de una empresa fija antes su nuevo identificador como contexto.

La demo necesita tres cosas que ese usuario no puede hacer. Las hacen funciones `SECURITY DEFINER`, con `search_path` fijo, que solo él puede ejecutar:

| Función | Qué hace |
| --- | --- |
| `has_real_companies()` | Dice si hay alguna empresa que no sea demo |
| `delete_demo(uuid)` | Borra una empresa demo entera. Falla si no es demo |
| `delete_expired_demos(integer)` | Borra como máximo ese número de demos caducadas y devuelve sus identificadores |

Una tabla de empresa nueva hay que añadirla a `delete_demo`; si se olvida, falla una prueba.

## Índices principales

| Tabla | Índice | Uso |
| --- | --- | --- |
| `requests` | `(tenant_id, requester_id, created_at DESC)` | Mis solicitudes |
| `requests` | `(tenant_id, team_id, status, created_at DESC)` | Solicitudes de un equipo |
| `requests` | `(tenant_id, status, created_at DESC)` | Finanzas y administración |
| `requests` | `(tenant_id, purchase_id)` parcial, no nulos | Gastos de una compra |
| `approval_steps` | `(tenant_id, type, assignee_id)` donde `status = 'ACTIVE'` | Bandeja de aprobaciones |
| `team_members` | `(tenant_id, user_id)` | Alcance por persona |
| `memberships` | `(user_id)` | Empresas de una persona |
| `notifications` | `(tenant_id, user_id, created_at DESC)` | Bandeja de avisos |
| `notifications` | `(tenant_id, user_id)` donde `read_at IS NULL` | Contador sin leer |
| `budget_entries` | `(tenant_id, budget_id, created_at DESC)` | Movimientos |
| `budget_entries` | `(tenant_id, budget_id, type, amount_minor)` | Totales |
| `budget_entries` | `(tenant_id, purchase_id)` | Comprometido restante |
| `audit_events` | `(tenant_id, created_at DESC)` | Auditoría |
| `audit_events` | `(tenant_id, entity_type, entity_id, created_at)` | Historial |

## SQL fuera de Prisma

RLS, privilegios, restricciones `CHECK` y de exclusión, índices parciales y las funciones de la demo se escriben a mano en las migraciones. Prisma los ignora al comparar el esquema, pero hay que revisar cada migración generada. Un test falla si una tabla nueva no tiene RLS.

## Borrado y conservación

- Pertenencias, equipos, categorías y formularios se desactivan o archivan.
- Solicitudes, movimientos y auditoría no se borran.
- Los datos personales se conservan mientras exista la empresa: no hay borrado automático. Antes de usarlo con empresas reales hay que decidir los plazos con asesoría legal. **[D-12]** La demo se borra entera a las 24 horas.
