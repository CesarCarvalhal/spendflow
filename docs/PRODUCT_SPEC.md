# SpendFlow · Especificación de producto

Plataforma SaaS multiempresa para solicitar compras, registrar gastos, aprobarlos y controlar el presupuesto de cada equipo.

Las marcas **[D-n]** remiten a las decisiones, pendientes o aceptadas, de [ROADMAP.md](ROADMAP.md#decisiones-pendientes).

## Problema y objetivo

Las compras y gastos se piden por correo o chat, nadie sabe en qué estado están y el presupuesto se revisa cuando el dinero ya está gastado. SpendFlow debe responder en todo momento a tres preguntas:

1. ¿En qué estado está mi solicitud y quién tiene que actuar?
2. ¿Cuánto presupuesto le queda a este equipo?
3. ¿Quién aprobó esto, cuándo y por qué?

## Usuarios

| Perfil | Necesidad principal |
| --- | --- |
| Empleado (`EMPLOYEE`) | Pedir una compra o registrar un gasto y saber cómo va |
| Responsable (`MANAGER`) | Decidir sobre las solicitudes de sus equipos con el presupuesto a la vista |
| Finanzas (permiso, no rol) | Revisar lo que le corresponde y gestionar presupuestos |
| Administrador (`ADMIN`) | Configurar la empresa, sus personas y sus reglas |

El detalle de lo que puede hacer cada uno está en [PERMISSIONS.md](PERMISSIONS.md).

## Conceptos

| Término | Significado |
| --- | --- |
| Empresa (*tenant*) | Cliente de SpendFlow. Sus datos están aislados de los demás |
| Equipo | Grupo de personas con uno o más responsables. Los presupuestos son por equipo |
| Solicitud (*request*) | Una compra (`PURCHASE`) o un gasto (`EXPENSE`) |
| Compra | Petición **antes** de gastar. Al aprobarse **compromete** presupuesto |
| Gasto | Registro de algo **ya pagado**. Al aprobarse **consume** presupuesto |
| Ronda | Cada envío de una solicitud. Si se devuelve y se reenvía, empieza otra ronda |
| Paso | Cada decisión necesaria dentro de una ronda |
| Regla de aprobación | Condiciones que determinan los pasos de una solicitud |
| Pertenencia (*membership*) | Relación de una persona con una empresa, con su rol y permisos. Una persona puede tener varias |
| Aviso | Notificación dentro de la aplicación |

## Alcance de la primera versión

### Solicitudes
- Creación en cuatro pasos: tipo y categoría; datos principales; campos adicionales y documentos; resumen y envío.
- Guardar como borrador, enviar, cancelar y corregir tras una devolución.
- Cancelar una compra aprobada que no llegó a hacerse, liberando su presupuesto.
- Campos fijos: título, descripción, importe, equipo, categoría, proveedor y fecha (prevista en compras, real en gastos).
- Campos personalizados definidos por la empresa, con valores por defecto, validaciones y visibilidad condicional.
- Adjuntos: PDF, JPG, PNG y WebP; hasta 10 archivos de 10 MB por solicitud.
- Un gasto puede vincularse a una compra aprobada para no contar dos veces el mismo dinero.
- Historial completo y comentarios en cada solicitud.

### Aprobaciones
- Bandeja con lo que espera mi decisión.
- Aprobar, rechazar o devolver. Rechazar y devolver exigen comentario.
- El presupuesto del equipo se muestra junto a la solicitud.

### Presupuestos
- Un presupuesto por equipo y periodo, sin solapes. **[D-1]**
- Importe total, comprometido, consumido y disponible, más lo pendiente de aprobar como dato informativo.
- Porcentaje consumido y alertas al 70, 85 y 100 %, con umbrales configurables.
- Resumen global, histórico de movimientos, consumo mensual, desglose por categoría y compras comprometidas.

### Avisos
- Bandeja en la cabecera con los avisos sin leer: aprobaciones pendientes, decisiones, comentarios y alertas de presupuesto.

### Varias empresas
- Selector en la cabecera para quien pertenece a más de una. Cambiar de empresa cambia rol, permisos, menú y datos.

### Administración
- Usuarios (alta por invitación, rol, permisos y baja) y equipos.
- Categorías.
- Constructor de formularios con arrastrar y soltar: crear, duplicar, activar y desactivar varios por tipo, asignados por categoría, con vista previa.
- Reglas de aprobación ordenables por prioridad y con pasos ordenables.
- Auditoría con filtros.

### Demo
- Entrada sin registro desde un botón.
- Cada visitante recibe **su propia copia de Acme Technologies**, aislada del resto y con caducidad de 24 horas.
- Selector para cambiar entre Ana García (empleada), Carlos Martínez (responsable), Laura Fernández (administradora) y una persona de finanzas.
- Botón para restaurar los datos iniciales.

La seguridad de la demo se explica en [ARCHITECTURE.md](ARCHITECTURE.md#modo-demo).

## Fuera de alcance en la primera versión

- Registro público de empresas y facturación de la suscripción. Las empresas se crean con un comando interno. **[D-2]**
- Varias divisas en una misma empresa y conversión de moneda. **[D-3]**
- Desglose de impuestos: los importes son totales con impuestos incluidos. **[D-4]**
- Reembolso o pago al empleado: SpendFlow aprueba el gasto, no lo paga.
- Correos y notificaciones externas. El enlace de invitación lo copia el administrador. **[D-5]**
- Inicio de sesión con proveedores externos (SSO) y doble factor.
- Anular un gasto ya aprobado.
- Delegaciones por vacaciones. Un administrador puede decidir en lugar del responsable.
- Lectura automática de recibos, integraciones contables y aplicación móvil nativa.

## Navegación y pantallas

Menú lateral, según permisos:

| Menú | Ruta | Quién lo ve |
| --- | --- | --- |
| Overview | `/` | Todos; contenido distinto para empleado, responsable y administrador |
| Solicitudes | `/requests` | Todos; quien puede decidir ve además la vista «Pendientes de mí» |
| Compras | `/purchases` | Todos; listado de solicitudes filtrado |
| Gastos | `/expenses` | Todos; listado de solicitudes filtrado |
| Presupuestos | `/budgets`, `/budgets/:id` | Todos; alcance según permisos |
| Equipo | `/team`, `/team/:id` | Todos ven los suyos; administración ve y edita todos |
| Configuración | `/settings/…` | Administrador |

Apartados de Configuración: `general` (empresa y umbrales), `users`, `categories`, `forms`, `approval-rules` y `audit`.

Otras pantallas:

| Pantalla | Ruta | Acceso |
| --- | --- | --- |
| Acceso | `/login` | Público |
| Aceptar invitación | `/invite#token` | Público con token |
| Crear compra | `/purchases/new` | Todos |
| Registrar gasto | `/expenses/new` | Todos |
| Pendientes de mí | `/requests/pending` | Quien puede decidir |
| Detalle | `/requests/:id` | Quien pueda verla |
| Editar | `/requests/:id/edit` | Solicitante |

Cabecera: ruta de navegación, búsqueda, avisos, selector de empresa, avatar y, solo en la demo, selector de usuario.

## Requisitos no funcionales

| Área | Requisito |
| --- | --- |
| Seguridad | Ninguna consulta puede devolver datos de otra empresa. Se comprueba con pruebas automáticas en cada recurso |
| Integridad | Una aprobación y su efecto en el presupuesto se guardan juntos o no se guardan |
| Rendimiento | Objetivo: listados por debajo de 300 ms (p95) en servidor con 100.000 solicitudes por empresa. Está por medir |
| Accesibilidad | WCAG 2.2 AA. Todo lo que se arrastra se puede hacer también con teclado |
| Dispositivos | Solicitar y aprobar funcionan bien en móvil. La administración se diseña para escritorio |
| Idioma | Interfaz en español. Los textos se agrupan por funcionalidad, sin librería de traducción de momento |

## Criterios de aceptación globales

1. Un empleado crea una compra, su responsable la aprueba y el presupuesto refleja el importe comprometido.
2. Si la regla exige finanzas, la solicitud no queda aprobada hasta que finanzas decide.
3. Una solicitud rechazada o devuelta no genera ningún movimiento de presupuesto.
4. Dos aprobaciones simultáneas no pueden gastar el mismo dinero sin que finanzas lo autorice.
5. Nadie, tampoco un administrador, aprueba su propia solicitud.
6. Un usuario de la empresa A recibe `404` al pedir cualquier recurso de la empresa B.
7. Con el modo demo desactivado, sus rutas no existen.
