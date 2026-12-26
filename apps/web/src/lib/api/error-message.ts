import { ApiError } from './client';

const MESSAGES: Partial<Record<NonNullable<ApiError['code']>, string>> = {
  FORBIDDEN: 'No tienes permiso para hacer esto.',
  SELF_APPROVAL_FORBIDDEN: 'No puedes decidir sobre tu propia solicitud.',
  DUPLICATE_APPROVER: 'Ya has decidido otro paso: este le corresponde a otra persona.',
  NOT_FOUND: 'Ya no existe o has dejado de tener acceso.',
  RATE_LIMITED: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.',
  VERSION_CONFLICT:
    'Ha cambiado mientras la tenías abierta. Recarga la página para ver la última versión.',
  INVALID_TRANSITION: 'Su estado ha cambiado y ya no se puede. Recarga la página.',
  FILE_TOO_LARGE: 'Cada archivo puede ocupar hasta 10 MB.',
  UNSUPPORTED_FILE_TYPE: 'El contenido no es un PDF, JPG, PNG o WebP válido.',
  PURCHASE_NOT_AVAILABLE: 'La compra vinculada ya no admite gastos. Elige otra o quita el vínculo.',
};

/** What to tell the person. The text of the API is for developers. */
export const errorMessage = (error: unknown): string =>
  (error instanceof ApiError && error.code && MESSAGES[error.code]) ||
  'No se ha podido completar. Comprueba tu conexión e inténtalo de nuevo.';
