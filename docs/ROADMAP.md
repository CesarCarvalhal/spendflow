# SpendFlow · Hoja de ruta

Cada fase termina con algo que se puede usar y probar. No se empieza una sin cerrar la anterior.

## Fase 0 · Base y comprobaciones técnicas

**Estado (26-12-2026):** implementada y probada en local. El workflow de CI está escrito, pero aún no se ha ejecutado en GitHub.

- Monorepo, TypeScript, lint, formato, Docker Compose y CI.
- API y web mínimas conectadas, con Swagger y tipos generados.
- `TenantDb`, usuarios de base de datos y RLS.
- **Pruebas técnicas**, antes de construir encima:
  1. RLS con Prisma 7 y conexiones compartidas: el contexto no pasa de una petición a otra.
  2. Claves compuestas con relaciones opcionales en Prisma.
  3. Jest con NestJS 12, cuyos paquetes son ESM.
  4. `packages/shared` consumido por Vite, NestJS y Jest.

Resultado de las pruebas técnicas:

| Prueba | Resultado |
| --- | --- |
| RLS con conexiones compartidas | Correcta: 200 transacciones simultáneas de dos empresas sobre 2 conexiones, sin mezclas. Es un test permanente |
| Claves compuestas opcionales | Correcta: admite nulos, permite vaciar la relación y rechaza referencias a otra empresa |
| Jest con NestJS 12 | Correcta en ESM con `--experimental-vm-modules`, que Node marca como experimental |
| `packages/shared` | Correcta en Vite, Node, Jest y Vitest; se compila antes que el resto |

También se comprobó que Prisma no detecta como diferencia el SQL manual (RLS y `CHECK`) y que `FOR UPDATE` serializa dos transacciones.

**Hecho cuando:** dos empresas con datos no pueden leerse entre sí en una prueba real y CI pasa en verde.

## Fase 1 · Diseño e interfaz

**Estado (26-12-2026):** implementada con datos ficticios. Revisados a mano los perfiles de empleado, responsable, finanzas y administración en 375, 768, 1024 y 1440 px.

- Diseño visual, navegación por perfil, cabecera y las diez pantallas del plan.
- Datos ficticios tipados, sin lógica definitiva de backend.

**Hecho cuando:** los tres perfiles recorren todas las rutas en móvil y escritorio, con estados de carga, vacío y error.

Queda para su fase, y la interfaz no muestra botones que aún no funcionen:

| Qué falta | Fase |
| --- | --- |
| Decidir, comentar y bandeja de pendientes | 4 |
| Cerrar una compra, gráficos y lo pendiente de aprobar en presupuestos | 5 |
| Editar usuarios, equipos, presupuestos y configuración | 6 |
| Selector de perfiles | 7 |

## Fase 2 · Backend y base de datos

**Estado (26-12-2026):** implementada y probada en local. Es solo de API; la web se conectó en la fase 3.

- **Primero:** migración que separa la cuenta (`users`) de la pertenencia (`memberships`), con su RLS y pruebas.
- Acceso, cambio de empresa, usuarios, equipos, permisos, avisos, auditoría y resto del modelo de datos.
- Lectura de solicitudes, presupuestos, formularios y reglas. Su escritura llega en las fases 3 a 6.
- Errores centralizados, Swagger, datos de ejemplo, filtros y paginación.

**Hecho cuando:** cada recurso tiene pruebas de acceso permitido, denegado y desde otra empresa.

## Fase 3 · Solicitudes y formularios dinámicos

**Estado (26-12-2026):** implementada y probada en local. La web usa la API real y ya no hay datos ficticios. Revisado a mano: un gasto y una compra de principio a fin, borrador, edición de una devuelta, cancelación, adjuntos no válidos, cambio de empresa y enlaces de contraseña.

- Pantallas de acceso e invitación, y conexión de la web con la API de la fase 2.
- Formulario por pasos, campos definidos en el backend, borradores, adjuntos, filtros y cancelación.
- Adelantado de la fase 4, porque el detalle lo necesita: `allowedActions`, historial y efecto en el presupuesto.

Queda para la fase 5 cancelar una compra ya aprobada, porque libera presupuesto.

**Hecho cuando:** una compra y un gasto se crean, envían y consultan contra la API real.

## Fase 4 · Aprobaciones

**Estado (26-12-2026):** implementada y probada en local. Revisado a mano: aprobar, devolver, corregir y reenviar en una segunda ronda, comentar, decisión sobre una solicitud que ya había cambiado y bandeja de responsable, finanzas y administración.

- Pasos en orden, devolución, rechazo, comentarios, historial, bandeja de pendientes y control de concurrencia.
- Las reglas son datos de cada empresa, pero cambiarlas desde la aplicación es de la fase 6.

Queda para la fase 5 todo lo que toca al presupuesto al decidir: comprobarlo, autorizar excesos, añadir el paso de finanzas a mitad y registrar movimientos. Las solicitudes aprobadas antes de esa fase no tendrán movimientos.

**Hecho cuando:** la tabla rol × acción × estado pasa y dos decisiones simultáneas no rompen el flujo.

Hasta cerrar la fase 5 la aprobación no mueve presupuesto: **no es desplegable a clientes**.

## Fase 5 · Presupuestos

- Movimientos, reservas, gastos vinculados, alertas y gráficos.

**Hecho cuando:** las pruebas de concurrencia no permiten gastar dos veces el mismo dinero.

## Fase 6 · Administración y editor visual

- Usuarios, equipos, constructor de formularios con versiones, reglas y presupuestos.

**Hecho cuando:** publicar un formulario o cambiar una regla no altera solicitudes ya enviadas.

## Fase 7 · Demo

- Acme Technologies, sus usuarios y escenarios, selector de usuario y restauración.

**Hecho cuando:** las siete garantías de [ARCHITECTURE.md](ARCHITECTURE.md#garantías) tienen prueba.

## Fase 8 · Calidad, seguridad y publicación

- Recorridos con Playwright, accesibilidad, rendimiento con 100.000 solicitudes, imágenes Docker, copias de seguridad, despliegue y material de portfolio.

**Hecho cuando:** no quedan errores críticos ni flujos principales sin probar.

## Relación con el plan maestro

El plan maestro manda sobre el alcance. Las once diferencias que tenía con la documentación se aplicaron el 26-12-2026:

| ID | Resuelto así |
| --- | --- |
| P-1 | Cuenta única con una pertenencia por empresa y selector de empresa |
| P-2 | Finanzas puede ir en cualquier posición; el exceso autorizado se guarda como importe |
| P-3 | Los totales de presupuesto se calculan siempre desde los movimientos |
| P-4 | Nueve tipos de campo, con valor por defecto, validaciones y visibilidad condicional |
| P-5 | Varios formularios por tipo, elegidos por categoría |
| P-6 | `PENDING_APPROVAL`; sin `SUBMITTED`, que nunca sería visible |
| P-7 | Una compra aprobada sin gastos se puede cancelar |
| P-8 | Avisos dentro de la aplicación |
| P-9 | Alertas de consumo con umbrales por empresa y desgloses |
| P-10 | La auditoría guarda estado anterior y nuevo |
| P-11 | Menú y rutas del plan |

Nombres distintos a los del plan, que permite adaptarlos: `Organization` es `tenants`; `RequestHistory` y `AuditLog` son `audit_events`; `BudgetReservation` son movimientos `COMMIT` y `RELEASE`; `RequestFieldValue` es `custom_values` y `FormField` es `fields`, ambos en JSONB; `ApprovalWorkflow` es una regla con sus pasos; `ApprovalAction` es la decisión guardada en `approval_steps`.

## Más adelante

Correos, delegaciones, exportación, anulación de gastos, SSO, varias divisas, impuestos y registro público.

## Decisiones pendientes

Hay una propuesta para cada una. La columna «Antes de» indica cuándo hace falta la respuesta.

| ID | Decisión | Propuesta | Si se cambia después | Antes de |
| --- | --- | --- | --- | --- |
| D-1 | ¿Presupuesto por equipo y periodo, o también por categoría? | Equipo y periodo | **Caro**: cambia imputación y restricciones | Fase 5 |
| D-7 | ¿Se puede aprobar sin presupuesto suficiente? | Solo finanzas, con comentario | Fácil | Fase 5 |
| D-12 | ¿Cuánto se conservan los datos personales? | Consultarlo con asesoría legal | Medio | Fase 8 |
| D-15 | ¿Se añade una librería de gráficos? | La que usa shadcn/ui (Recharts), cargada solo en presupuestos | Fácil | Fase 5 |

## Decisiones aceptadas

| ID | Decisión | Fecha |
| --- | --- | --- |
| D-2 | Las empresas se crean con un comando interno, sin registro público | 26-12-2026 |
| D-3 | Una sola divisa por empresa | 26-12-2026 |
| D-4 | Importes con impuestos incluidos, sin desglose | 26-12-2026 |
| D-5 | Sin correos en la primera versión: el enlace se copia a mano | 26-12-2026 |
| D-6 | Lo pendiente no reserva presupuesto, como fija el plan maestro | 26-12-2026 |
| D-8 | Se aprueban las [dependencias extra](ARCHITECTURE.md#dependencias-fuera-del-stack-indicado) | 26-12-2026 |
| D-9 | Una persona puede pertenecer a varias empresas | 26-12-2026 |
| D-10 | `class-validator` en la API y Zod en el frontend y los campos personalizados | 26-12-2026 |
| D-11 | Adjuntos en el disco del servidor y una sola instancia de la API; el proveedor se elige en la fase 8 | 26-12-2026 |
| D-13 | Nadie decide sobre su propia solicitud, tampoco un administrador | 26-12-2026 |
| D-14 | Prisma 7.10, con versión fijada ([motivo](ARCHITECTURE.md#versiones)) | 26-12-2026 |

## Riesgos

| Riesgo | Impacto | Mitigación |
| --- | --- | --- |
| Fuga de datos entre empresas | Muy alto | Tres barreras y pruebas por recurso |
| RLS sin contexto o con el de otra petición | Muy alto | Punto único de acceso, contexto limitado a la transacción, prueba técnica en fase 0 |
| Dos aprobaciones gastan el mismo dinero | Alto | Bloqueo, orden fijo y restricciones únicas |
| Contar dos veces compra y gasto | Alto | Vínculo explícito. **No evita** que alguien olvide vincularlo; la interfaz avisará si hay compras abiertas |
| Un administrador toma la cuenta de alguien de otra empresa | Muy alto | Sin enlaces de contraseña para cuentas compartidas; las invitaciones no cambian contraseñas |
| Correos sin verificar | Alto | Empresas creadas a mano y de confianza. **Verificar el correo antes de abrir el registro** |
| Sumar movimientos resulta lento | Bajo | Índice específico y medición en la fase 5 |
| Demo como puerta de entrada | Alto | Despliegue y base de datos aparte |
| Compras aprobadas que nadie cierra | Medio | Listado de compras abiertas para finanzas |
| Empresa sin quien pueda aprobar | Medio | Aviso al configurar; el administrador puede intervenir |
| Migraciones que eliminan SQL manual | Medio | Revisión y prueba que comprueba RLS en todas las tablas |
| Jest en ESM depende de una opción experimental de Node | Bajo | Funciona hoy; si se rompe, proponer Vitest también en la API |
| Tras un proxy, todas las peticiones parecen venir de la misma IP y comparten el límite de intentos | Alto | Configurar `trust proxy` según el alojamiento, en la fase 8 |
| Prisma lanza en paralelo las consultas de un `include` sobre una conexión y `pg` avisa de que dejará de admitirlo en su versión 9 | Bajo | Hoy funciona: `pg` las pone en cola. No subir a `pg` 9 sin que Prisma lo corrija |
| Prisma 7 deja de ser la versión principal | Medio | Acceso a datos concentrado en servicios; soporte hasta junio de 2028 |
| Constructor de formularios crece sin límite | Medio | Tipos cerrados y una sola condición por campo |
| Adjuntos maliciosos | Medio | Tipo real, descarga forzada; sin antivirus por ahora |
| `openapi-typescript` 7 declara TypeScript 5 y usamos el 6 | Bajo | Genera bien los tipos; pnpm muestra un aviso. Revisar al actualizar |
| Validación duplicada en DTO y Zod | Bajo | Tipos generados y la API como autoridad |

## Requisitos del equipo de desarrollo

Node, pnpm y Docker. Los pasos están en el [README](../README.md).
