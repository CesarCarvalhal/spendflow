import { ApiError } from './client';

const MESSAGES: Partial<Record<NonNullable<ApiError['code']>, string>> = {
  VALIDATION_ERROR: 'Hay algún dato que no es válido. Revísalo y vuelve a probar.',
  DUPLICATE_VALUE: 'Ya existe otro igual. Cambia el nombre.',
  FORBIDDEN: 'No tienes permiso para hacer esto.',
  SELF_APPROVAL_FORBIDDEN: 'No puedes decidir sobre tu propia solicitud.',
  DUPLICATE_APPROVER: 'Ya has decidido otro paso: este le corresponde a otra persona.',
  NOT_IN_DEMO: 'En la demo no hay contraseñas, así que los enlaces de acceso no se pueden usar.',
  NOT_FOUND: 'Ya no existe o has dejado de tener acceso.',
  RATE_LIMITED: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.',
  VERSION_CONFLICT:
    'Ha cambiado mientras la tenías abierta. Recarga la página para ver la última versión.',
  INVALID_TRANSITION: 'Su estado ha cambiado y ya no se puede. Recarga la página.',
  LAST_ADMIN: 'La empresa necesita al menos una persona activa que la administre.',
  ACCOUNT_SHARED:
    'Esta persona también usa otra empresa, así que solo ella puede cambiar su contraseña.',
  DEFAULT_REQUIRED: 'El que se aplica por defecto siempre tiene que estar activo.',
  BUDGET_OVERLAP: 'El equipo ya tiene un presupuesto en esas fechas.',
  BUDGET_IN_USE:
    'Ya tiene movimientos: no se puede borrar, ni cambiar sus fechas, ni bajar de lo comprometido y consumido.',
  FILE_TOO_LARGE: 'El archivo ocupa demasiado.',
  UNSUPPORTED_FILE_TYPE: 'El contenido no es un PDF, JPG, PNG o WebP válido.',
  BUDGET_NOT_FOUND: 'No hay presupuesto para esa fecha. Créalo antes de aprobar.',
  BUDGET_EXCEEDED:
    'El presupuesto ha cambiado y ahora falta más dinero. Cierra este aviso y revisa el nuevo importe.',
  PURCHASE_HAS_PENDING_EXPENSES:
    'Tiene gastos esperando aprobación. Cuando se decidan podrás cerrarla.',
  PURCHASE_HAS_EXPENSES: 'Ya tiene gastos, así que no se puede cancelar.',
  PURCHASE_NOT_AVAILABLE: 'La compra vinculada ya no admite gastos. Elige otra o quita el vínculo.',
};

/** What to tell the person. The text of the API is for developers. */
export const errorMessage = (error: unknown): string =>
  (error instanceof ApiError && error.code && MESSAGES[error.code]) ||
  'No se ha podido completar. Comprueba tu conexión e inténtalo de nuevo.';
