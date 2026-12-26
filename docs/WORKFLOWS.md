# SpendFlow · Estados, flujos y presupuesto

## Estados de una solicitud

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PENDING_APPROVAL: enviar
    RETURNED --> PENDING_APPROVAL: reenviar (nueva ronda)
    PENDING_APPROVAL --> PENDING_APPROVAL: aprobar paso intermedio
    PENDING_APPROVAL --> APPROVED: aprobar último paso
    PENDING_APPROVAL --> RETURNED: devolver
    PENDING_APPROVAL --> REJECTED: rechazar
    DRAFT --> CANCELLED: cancelar
    RETURNED --> CANCELLED: cancelar
    PENDING_APPROVAL --> CANCELLED: cancelar
    APPROVED --> CLOSED: cerrar (compra con gastos)
    APPROVED --> CANCELLED: cancelar (compra sin gastos)
    REJECTED --> [*]
    CANCELLED --> [*]
    CLOSED --> [*]
```

| Estado | Significado | Editable | Efecto en presupuesto |
| --- | --- | :---: | --- |
| `DRAFT` | Borrador del solicitante | Sí | Ninguno |
| `PENDING_APPROVAL` | Esperando la decisión del paso actual | No | Ninguno; se muestra como pendiente |
| `RETURNED` | Devuelta para corregir | Sí | Ninguno |
| `APPROVED` | Todos los pasos aprobados | No | Compra: comprometido. Gasto: consumido |
| `REJECTED` | Denegada. Final | No | Ninguno |
| `CANCELLED` | Retirada. Final | No | Ninguno; si era una compra aprobada, libera lo comprometido |
| `CLOSED` | Compra ejecutada y terminada. Final | No | Libera lo comprometido que no se gastó |

**«En revisión de finanzas» no es un estado aparte.** Es `PENDING_APPROVAL` con un paso actual de tipo `FINANCE`. La API devuelve el paso actual y la interfaz muestra «Pendiente de finanzas». Así, añadir tipos de paso no obliga a cambiar los estados.

**No hay estado `SUBMITTED`.** Enviar activa el primer paso en la misma transacción, así que nadie llegaría a verlo. El momento del envío queda en `submitted_at` y en la auditoría.

`APPROVED` es final para un gasto. Una compra queda abierta hasta que se cierra o se cancela.

## Reglas de aprobación

Una regla tiene condiciones y una lista ordenada de pasos.

| Condición | Se cumple si |
| --- | --- |
| Tipo | Es compra, gasto o cualquiera |
| Equipo | Coincide, o la regla no lo limita |
| Categoría | Coincide, o la regla no la limita |
| Importe superior a | El importe es estrictamente mayor que el indicado |

- Se evalúan por prioridad y **se aplica solo la primera que coincide**.
- Cada empresa tiene una regla por defecto, sin condiciones, siempre la última, que no se puede borrar ni desactivar. Sus pasos sí se editan.
- Una regla tiene entre 1 y 5 pasos, de tipo `TEAM_MANAGER`, `SPECIFIC_USER` o `FINANCE`.
- `TEAM_MANAGER` y `FINANCE` aparecen como máximo una vez, en cualquier posición, y la misma persona no puede estar en dos pasos. Se puede exigir, por ejemplo, Dirección después de Finanzas.
- Una regla nueva se coloca después de las demás. Desactivada, se conserva pero no se aplica.
- No hay aprobación automática en la primera versión.

Ejemplo inicial:

| Prioridad | Regla | Pasos |
| --- | --- | --- |
| 1 | Más de 1.000 € | Responsable → Finanzas → Dirección (persona concreta) |
| 2 | Más de 300 € | Responsable → Finanzas |
| — | Por defecto (hasta 300 €) | Responsable |

### Copia al enviar

Al enviar se copian los pasos de la regla en la solicitud. Cambiar una regla **no afecta** a lo que ya está en curso. Una solicitud devuelta y reenviada empieza otra ronda y se evalúa con las reglas vigentes.

Los pasos `TEAM_MANAGER` y `FINANCE` guardan el tipo, no la persona: si cambia el responsable, decide el nuevo.

## Flujos

### Enviar

Todo en una transacción:

1. Bloquear la solicitud y comprobar versión, estado y pertenencia al equipo.
2. Comprobar que usa el formulario y la versión vigentes para su tipo y categoría; si no, `FORM_OUTDATED`.
3. Validar campos fijos y personalizados, incluidos los archivos obligatorios. Los campos ocultos no se validan y su valor se descarta.
4. Si es un gasto vinculado, validar la compra.
5. Elegir la regla y copiar sus pasos en una ronda nueva.
6. Si no hay presupuesto o no alcanza, añadir un paso `FINANCE` al final cuando la regla no lo tenga.
7. Pasar a `PENDING_APPROVAL`, registrar auditoría y avisar a quienes pueden decidir el primer paso.

### Decidir

```mermaid
flowchart TD
    A[Decisión] --> B[Bloquear solicitud<br/>y comprobar versión, estado y permisos]
    B --> C{¿Qué decide?}
    C -- Rechazar --> R[REJECTED]
    C -- Devolver --> T[RETURNED]
    C -- Aprobar --> P{¿Es paso FINANCE<br/>o el último?}
    P -- No --> E[Activar siguiente paso]
    P -- Sí --> F[Bloquear presupuesto<br/>y calcular lo que falta]
    F --> G{¿Alcanza, o lo que falta<br/>ya está autorizado?}
    G -- Sí --> Q{¿Quedan pasos?}
    G -- No --> I{¿Es paso FINANCE?}
    I -- No --> J[Guardar decisión y<br/>añadir paso FINANCE]
    I -- Sí --> K{¿Existe el presupuesto?}
    K -- No --> L[409 BUDGET_NOT_FOUND]
    K -- Sí --> M{¿Autoriza el exceso<br/>con comentario?}
    M -- No --> N[409 BUDGET_EXCEEDED]
    M -- Sí --> O[Guardar importe autorizado]
    O --> Q
    Q -- Sí --> E
    Q -- No --> H[Registrar movimientos<br/>APPROVED]
```

- Rechazar y devolver exigen comentario.
- Quién puede decidir cada paso y la separación de funciones están en [PERMISSIONS.md](PERMISSIONS.md#quién-puede-decidir-un-paso).
- Solo se decide el paso activo. Al aprobarlo se activa el siguiente; al aprobar el último, la solicitud queda `APPROVED`.
- Cada decisión guarda persona, fecha y comentario, y deja un evento de auditoría con estado anterior y nuevo.
- Al rechazar, devolver o cancelar, los pasos sin decidir quedan como `SKIPPED`.
- Un responsable nunca se queda bloqueado por falta de presupuesto: su aprobación se guarda y la solicitud pasa a finanzas.
- **Finanzas autoriza un importe concreto**, el que ve en pantalla, y vale para esa ronda. Si al confirmar ya falta más, no se aprueba y se le muestra el importe nuevo. Si al terminar falta más, porque otra solicitud gastó antes, se añade un paso `FINANCE`.
- Ese paso añadido puede decidirlo quien ya decidió el paso de finanzas de la regla. Es la única excepción a «nadie decide dos pasos».
- Cada decisión avisa a quien le afecta. Ver [Avisos](#avisos).

### Compra completa

```mermaid
sequenceDiagram
    actor E as Empleado
    actor R as Responsable
    actor F as Finanzas
    participant S as SpendFlow
    E->>S: Envía compra de 900 €
    S->>S: Regla «más de 300 €»: Responsable → Finanzas
    R->>S: Aprueba
    F->>S: Aprueba
    S->>S: COMMIT 900 €
    E->>S: Registra gasto real de 850 € vinculado
    R->>S: Aprueba
    F->>S: Aprueba
    S->>S: RELEASE 850 € + CONSUME 850 €
    F->>S: Cierra la compra
    S->>S: RELEASE 50 €
```

### Gasto sin compra previa

Empleado registra → pasos según regla → `APPROVED` → `CONSUME` por el importe.

## Reglas presupuestarias

### Cálculo

```
comprometido = suma de COMMIT − suma de RELEASE
consumido    = suma de CONSUME
disponible   = importe − comprometido − consumido
% consumido  = consumido / importe
```

Nada de esto se guarda: **se calcula siempre desde los movimientos**. Para decidir, se bloquea antes la fila del presupuesto, de modo que dos aprobaciones se evalúan una detrás de otra.

| Movimiento | Cuándo | Efecto |
| --- | --- | --- |
| `COMMIT` | Se aprueba una compra | Comprometido + |
| `RELEASE` | Se aprueba un gasto vinculado, o se cierra o cancela la compra | Comprometido − |
| `CONSUME` | Se aprueba un gasto | Consumido + |

Los movimientos nunca se editan ni se borran.

### Reglas

1. **Imputación.** Se usa el presupuesto del equipo cuyo periodo contiene la fecha de la solicitud: prevista en compras, real en gastos.
2. **Sin solapes.** Un equipo no puede tener dos presupuestos para el mismo día.
3. **Solo cuenta lo aprobado.** Lo pendiente se muestra, pero no reserva dinero. No incluye gastos vinculados, que ya están comprometidos por su compra. **[D-6]**
4. **Comprobación.** El disponible se mira al enviar (para avisar y añadir finanzas), en el paso de finanzas y, de forma definitiva y con bloqueo, en la última aprobación.
5. **Exceso.** Solo finanzas puede autorizarlo, con comentario y por un importe concreto. El disponible queda negativo y visible. Nunca ocurre por concurrencia. **[D-7]**
6. **Sin presupuesto no hay aprobación final.** Debe crearse antes, aunque sea de 0 €, para que todo movimiento tenga dónde anotarse.
7. **Importe del presupuesto.** Se puede ampliar siempre. No se puede reducir por debajo de comprometido + consumido.
8. **Equipo y periodo.** El equipo no cambia nunca; el periodo, solo si no hay movimientos. Un presupuesto con movimientos no se borra.
9. **Moneda.** La de la empresa. Todos los importes son enteros en unidades mínimas (céntimos).

### Gastos vinculados a una compra

- La compra debe estar `APPROVED`, ser del mismo equipo y ser visible para el solicitante. Se comprueba al enviar y al aprobar.
- El gasto se imputa **al presupuesto de la compra**, aunque su fecha caiga en otro periodo.
- Se libera el menor valor entre el importe del gasto y lo que quede comprometido. Se consume el importe completo.
- Solo el exceso sobre lo comprometido necesita disponible adicional.
- Una compra admite varios gastos.

| Compra | Gasto | `RELEASE` | `CONSUME` | Necesita disponible |
| ---: | ---: | ---: | ---: | ---: |
| 1.000 € | 400 € | 400 € | 400 € | 0 € |
| 1.000 € | 1.000 € | 1.000 € | 1.000 € | 0 € |
| 1.000 € | 1.150 € | 1.000 € | 1.150 € | 150 € |

### Cierre y cancelación de una compra aprobada

| Situación | Acción | Efecto |
| --- | --- | --- |
| Tiene algún gasto aprobado | Cerrar (`finance.review`) | `CLOSED`; libera lo que quede comprometido |
| No tiene gastos aprobados ni pendientes | Cancelar (solicitante o `finance.review`), con comentario | `CANCELLED`; libera todo |

- Cerrar se rechaza con `PURCHASE_HAS_PENDING_EXPENSES` si hay gastos vinculados en `PENDING_APPROVAL`.
- Cancelar se rechaza con `PURCHASE_HAS_EXPENSES` si hay gastos aprobados o pendientes.
- Un gasto en `DRAFT` o `RETURNED` vinculado a una compra cerrada o cancelada no se puede enviar hasta quitar el vínculo.

### Alertas de consumo

- Umbrales por empresa, configurables: 70, 85 y 100 % por defecto. Se miden sobre lo **consumido**.
- Al aprobar un gasto se compara el porcentaje de antes y el de después. Si cruza uno o varios umbrales, se envía un único aviso con el más alto a los responsables del equipo, a quien tenga `budgets.manage` y a los administradores, salvo a quien aprobó.
- Un presupuesto de 0 € se considera al 100 % con cualquier consumo.
- Si se amplía el presupuesto y se vuelve a cruzar un umbral, se avisa otra vez.

## Concurrencia

- Cada solicitud tiene `version`. Las acciones envían la que vio el usuario; si cambió, `409 VERSION_CONFLICT`. Decidir envía además el paso que se veía.
- De dos decisiones simultáneas solo cuenta la primera: la segunda espera al bloqueo y recibe el conflicto. La base de datos impide además dos pasos activos a la vez.
- Los bloqueos siguen siempre el mismo orden para evitar interbloqueos: **solicitud → compra vinculada → presupuesto**.
- Los movimientos, el cambio de estado, la auditoría y los avisos van en la misma transacción.
- La base de datos impide dos movimientos del mismo tipo para la misma solicitud.

## Formularios

### Elección

- Puede haber varios por tipo de solicitud. Cada categoría se asigna, por tipo, a un formulario; sin asignación se usa el **formulario por defecto** de ese tipo.
- El formulario por defecto no se puede desactivar. Al desactivar otro, sus categorías pasan al de por defecto.
- Duplicar crea un formulario nuevo, inactivo y sin categorías.
- Cambiar la categoría de un borrador puede cambiar su formulario. Se conservan los valores cuya clave y tipo existan en el nuevo; la interfaz avisa de los que se pierden.

### Versiones

- Publicar crea una **versión nueva e inmutable**; las solicitudes guardan con cuál se rellenaron.
- Quien publica indica la versión que editaba. Si otra persona publicó antes, se rechaza y no se pisa su trabajo.
- El editor no guarda borradores: avisa antes de salir con cambios sin publicar.
- Guardar un borrador lo pasa a la versión vigente. Si cambia mientras tanto, enviar devuelve `FORM_OUTDATED` y la interfaz pide revisar.

### Campos

Los fijos no se pueden quitar. Los personalizados son:

| Tipo | Valor | Validaciones |
| --- | --- | --- |
| `TEXT`, `TEXTAREA` | Texto | Longitud mínima y máxima |
| `NUMBER` | Número | Mínimo y máximo |
| `MONEY` | Entero en unidades mínimas | Mínimo y máximo |
| `DATE` | Fecha | Mínima y máxima |
| `SELECT` | Clave de una opción | Pertenece a las opciones |
| `MULTI_SELECT` | Claves de opciones | Mínimo y máximo de selecciones |
| `BOOLEAN` | Sí o no | Si es obligatorio, debe ser «sí» |
| `FILE` | Adjuntos ligados al campo | Máximo de archivos |

- Todos tienen etiqueta, descripción y obligatoriedad. Todos salvo `FILE` admiten valor por defecto.
- Cada campo tiene una clave estable que no cambia al renombrar la etiqueta.
- Un campo `MONEY` es informativo: solo el importe fijo afecta a reglas y presupuesto.

### Visibilidad condicional

- Una condición por campo: otro campo **anterior** es igual, es distinto o contiene un valor. Sin combinaciones «y/o».
- La condición solo puede depender de `SELECT`, `MULTI_SELECT` o `BOOLEAN`.
- Si el campo del que depende está oculto, cuenta como vacío.
- Un campo oculto no es obligatorio y el servidor descarta su valor.
- Publicar valida que las referencias existan y sean a campos anteriores, lo que también evita ciclos.

Las reglas de aprobación no usan campos personalizados en la primera versión.

## Avisos

Son internos de la aplicación; no hay correos. Se crean en la misma transacción que el hecho que los provoca y nunca se envían a quien realizó la acción.

| Aviso | Destinatario |
| --- | --- |
| `APPROVAL_REQUESTED` | Quienes pueden decidir el paso que se activa, sin incluir administradores que solo podrían sustituir. Si no queda nadie más que pueda decidirlo, se avisa a los administradores |
| `REQUEST_RETURNED`, `REQUEST_APPROVED`, `REQUEST_REJECTED` | Solicitante |
| `REQUEST_COMMENTED` | Solicitante y quienes ya han decidido o comentado |
| `BUDGET_THRESHOLD_REACHED` | Responsables del equipo, `budgets.manage` y administradores |

Un aviso no da acceso: si la persona ya no puede ver la solicitud, al abrirlo recibe `404`.
