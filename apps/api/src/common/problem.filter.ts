import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { AppError, ERROR_CODES, type ErrorCode, type FieldError } from './errors.js';
import type { HttpRequest } from './http.js';

class FieldErrorDto implements FieldError {
  @ApiProperty({ example: 'email' })
  path!: string;

  @ApiProperty({ example: 'isEmail' })
  code!: string;
}

export class ProblemDto {
  @ApiProperty({ example: 'about:blank' })
  type!: string;

  @ApiProperty({ example: 'Not Found' })
  title!: string;

  @ApiProperty({ example: 404 })
  status!: number;

  @ApiProperty({ enum: ERROR_CODES, enumName: 'ErrorCode' })
  code!: ErrorCode;

  @ApiProperty()
  detail!: string;

  @ApiProperty()
  requestId!: string;

  @ApiProperty({ type: [FieldErrorDto] })
  errors!: FieldErrorDto[];
}

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'FILE_TOO_LARGE',
  429: 'RATE_LIMITED',
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof HttpException) {
    const status = error.getStatus();
    const code = CODE_BY_STATUS[status] ?? (status < 500 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR');
    return new AppError(code, error.message);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return new AppError('DUPLICATE_VALUE', 'The value is in use.');
    if (error.code === 'P2025') return new AppError('NOT_FOUND', 'The resource does not exist.');
  }
  return new AppError('INTERNAL_ERROR', 'Unexpected error.');
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(error: unknown, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<HttpRequest>();
    const response = host.switchToHttp().getResponse<Response>();

    // Health checks answer in the plain format their callers expect.
    if (error instanceof HttpException && error.getStatus() === 503) {
      response.status(503).json(error.getResponse());
      return;
    }

    const { status, code, message, errors } = toAppError(error);
    if (status === 500) {
      this.logger.error(
        {
          requestId: request.id,
          tenantId: request.principal?.tenantId,
          userId: request.principal?.userId,
          method: request.method,
          path: request.path,
        },
        error instanceof Error ? error.stack : undefined,
      );
    }
    const problem: ProblemDto = {
      type: 'about:blank',
      title: STATUS_CODES[status] ?? 'Error',
      status,
      code,
      detail: message,
      requestId: request.id,
      errors,
    };
    response.status(status).type('application/problem+json').send(JSON.stringify(problem));
  }
}
