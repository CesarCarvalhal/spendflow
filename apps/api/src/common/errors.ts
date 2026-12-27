/** Stable codes that clients translate. Listed in docs/API_SPEC.md. */
const STATUS_BY_CODE = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  FORBIDDEN: 403,
  NOT_IN_DEMO: 403,
  SELF_APPROVAL_FORBIDDEN: 403,
  DUPLICATE_APPROVER: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  INVALID_TRANSITION: 409,
  FORM_OUTDATED: 409,
  BUDGET_NOT_FOUND: 409,
  BUDGET_EXCEEDED: 409,
  BUDGET_OVERLAP: 409,
  BUDGET_IN_USE: 409,
  PURCHASE_NOT_AVAILABLE: 409,
  PURCHASE_HAS_PENDING_EXPENSES: 409,
  PURCHASE_HAS_EXPENSES: 409,
  ACCOUNT_SHARED: 409,
  LAST_ADMIN: 409,
  DEFAULT_REQUIRED: 409,
  DUPLICATE_VALUE: 409,
  TOKEN_EXPIRED: 410,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_FILE_TYPE: 415,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof STATUS_BY_CODE;
export const ERROR_CODES = Object.keys(STATUS_BY_CODE) as ErrorCode[];

export interface FieldError {
  path: string;
  code: string;
}

/** An expected failure. Anything else reaches the client as INTERNAL_ERROR. */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string = code,
    readonly errors: FieldError[] = [],
  ) {
    super(message);
    this.status = STATUS_BY_CODE[code];
  }
}

export const invalid = (errors: FieldError[]) =>
  new AppError('VALIDATION_ERROR', 'Some fields are not valid.', errors);
export const notFound = () => new AppError('NOT_FOUND', 'The resource does not exist.');
