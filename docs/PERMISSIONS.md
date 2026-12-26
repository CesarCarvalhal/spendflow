# SpendFlow · Permisos

El acceso se decide respondiendo a tres preguntas, siempre en el servidor:

1. **Permiso**: ¿puede hacer este tipo de acción?
2. **Alcance**: ¿puede hacerla sobre *este* recurso?
3. **Estado**: ¿la admite la solicitud ahora mismo? Ver [WORKFLOWS.md](WORKFLOWS.md).

## Permisos

| Permiso | Permite | EMPLOYEE | MANAGER | ADMIN | Asignable a personas |
| --- | --- | :---: | :---: | :---: | :---: |
| `requests.create` | Crear y gestionar solicitudes propias | ✅ | ✅ | ✅ | — |
| `requests.decide` | Decidir pasos de responsable o asignados a su nombre | — | ✅ | ✅ | — |
| `finance.review` | Decidir pasos de finanzas, autorizar excesos y cerrar o cancelar compras aprobadas | — | — | ✅ | ✅ |
| `budgets.manage` | Crear y editar presupuestos | — | — | ✅ | ✅ |
| `org.manage` | Usuarios, equipos, roles y permisos | — | — | ✅ | — |
| `settings.manage` | Empresa, formularios, categorías, reglas de aprobación y umbrales de alerta | — | — | ✅ | — |
| `audit.read` | Consultar la auditoría de la empresa | — | — | ✅ | — |

Permisos efectivos = los del rol + los asignados a la persona. Ambos pertenecen a la **pertenencia** (persona + empresa): alguien puede ser `ADMIN` en una empresa y `EMPLOYEE` en otra.

- La relación rol → permisos vive en código (`packages/shared`): es igual para todas las empresas.
- Las asignaciones a personas viven en la tabla `user_permissions`.
- «Finanzas» es quien tiene `finance.review` y, normalmente, también `budgets.manage`. Van separados para que se pueda revisar sin poder cambiar presupuestos.
- **Solo esos dos permisos son asignables**, y la base de datos lo impone. Así nadie puede obtener poderes de administrador por esta vía.

## Alcance

### Lectura de solicitudes

Una persona ve una solicitud si cumple **al menos una** condición:

| Condición | Qué ve |
| --- | --- |
| Es quien la creó | Todas las suyas, borradores incluidos |
| Es responsable del equipo de la solicitud | Las del equipo, salvo borradores |
| Tiene un paso asignado a su nombre | Esa solicitud |
| Tiene `finance.review` | Todas las de la empresa, salvo borradores |
| Es `ADMIN` | Todas las de la empresa |

Los adjuntos, comentarios e historial heredan exactamente este alcance.

### Lectura de presupuestos

| Quién | Presupuestos | Movimientos |
| --- | --- | --- |
| Miembro del equipo | Totales de sus equipos | No |
| Responsable | Los de los equipos que dirige | Sí |
| `finance.review`, `budgets.manage` o `ADMIN` | Todos | Sí |

### Avisos

Cada persona solo lee y marca los suyos, dentro de la empresa activa.

### Responsables

Ser responsable requiere dos cosas: el rol `MANAGER` (o `ADMIN`) **y** estar marcado como responsable en ese equipo. El rol dice que puede dirigir; la pertenencia dice qué equipos dirige.

Al quitar el rol a una persona se retira también su marca de responsable, en la misma transacción.

## Quién puede decidir un paso

| Tipo de paso | Quién decide |
| --- | --- |
| `TEAM_MANAGER` | Cualquier responsable **actual** del equipo |
| `SPECIFIC_USER` | La persona indicada, que debe conservar `requests.decide` |
| `FINANCE` | Cualquier persona con `finance.review` |

Un `ADMIN` puede decidir cualquier paso. Es la salida cuando no hay responsable disponible, por ejemplo si el propio responsable es quien solicita. La auditoría marca que actuó como administrador.

### Separación de funciones

Se aplican a todos, **también al administrador**:

1. Nadie decide sobre su propia solicitud.
2. Nadie decide dos pasos de la misma ronda. Única excepción: quien decidió el paso de finanzas puede decidir el paso `FINANCE` que se añade por falta de presupuesto.

Consecuencia: una empresa necesita al menos dos personas capaces de decidir. Con un único administrador, sus propias solicitudes solo avanzan si otra persona puede decidir cada paso. La interfaz debe avisarlo al configurar las reglas **[F6]**.

Por la segunda norma, quien aprueba un paso y tiene a su nombre otro posterior ya no podrá decidir ese: le tocará a un administrador. El diálogo lo avisa antes de aprobar. Si no hay otro administrador, la solicitud se queda parada hasta que el solicitante la cancele.

## Matriz de acciones

| Acción | Quién | Condición |
| --- | --- | --- |
| Editar, adjuntar o quitar adjuntos | Solicitante | `DRAFT` o `RETURNED` |
| Enviar | Solicitante | `DRAFT` o `RETURNED`, y miembro del equipo |
| Cancelar | Solicitante | `DRAFT`, `RETURNED` o `PENDING_APPROVAL` |
| Cancelar compra aprobada | Solicitante o `finance.review` | Compra `APPROVED` sin gastos aprobados ni pendientes, con comentario |
| Comentar | Quien pueda verla | Cualquier estado salvo `DRAFT` |
| Aprobar, rechazar, devolver | Quien pueda decidir el paso actual | `PENDING_APPROVAL` |
| Autorizar exceso de presupuesto | `finance.review` | Paso `FINANCE`, con comentario |
| Cerrar compra | `finance.review` | Compra `APPROVED` con algún gasto aprobado y ninguno pendiente |
| Crear o editar presupuesto | `budgets.manage` | Ver [reglas](WORKFLOWS.md#reglas-presupuestarias) |

## Protecciones administrativas

- No se puede desactivar ni degradar al último administrador activo.
- Nadie cambia su propio rol ni sus propios permisos.
- Las personas se desactivan **en la empresa**, no se borran: el historial las necesita. No afecta a sus otras empresas.
- Desactivar, cambiar el rol o cambiar permisos cierra las sesiones de esa persona en esa empresa.
- Un administrador solo puede generar un enlace de contraseña si la persona no pertenece a otra empresa. Si no, podría entrar en la otra con su cuenta. Cuenta también si está desactivada en la otra, que podría reactivarla; no cuenta una invitación sin aceptar.
- Todos estos cambios quedan en la auditoría.

## Aplicación en código

- La API **deniega por defecto**: una ruta sin permiso declarado ni marca `@Public()` o `@Authenticated()` hace fallar una prueba.
- `@RequirePermission(...)` comprueba el permiso. El alcance se aplica en la consulta, no filtrando después.
- Las reglas de alcance de solicitudes viven en un único sitio (`visibleRequests`), que usan listado, detalle, adjuntos, comentarios e historial. Quién decide está en `whyCannotDecide`; la bandeja aplica lo mismo como consulta y las pruebas comparan ambas.
- La API devuelve `allowedActions` en el detalle de cada solicitud. El frontend muestra botones a partir de ahí y **no** vuelve a calcular permisos.
- Recurso fuera de alcance o de otra empresa: `404`. Recurso visible pero acción no permitida: `403`. Estado incompatible: `409`.

## Pruebas obligatorias

- Tabla rol × acción × estado para solicitudes.
- Acceso cruzado entre dos empresas en cada recurso.
- Autoaprobación y doble decisión, incluido `ADMIN`.
- Intento de asignar un permiso no asignable.
- Persona con roles distintos en dos empresas: los permisos no pasan de una a otra.
- Cambio a una empresa a la que no se pertenece o donde se está desactivado.
