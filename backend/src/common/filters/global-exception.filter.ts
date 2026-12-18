import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { type Request, type Response } from 'express';
import { ErrorCode } from '../constants/error-codes';
import { DomainException } from '../exceptions/domain.exception';
import { type ApiErrorResponse } from '../types/api-response.type';

interface HttpExceptionObject {
  readonly message?: unknown;
  readonly errorCode?: unknown;
  readonly details?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const correlationIdHeader = request.headers['x-correlation-id'];
    const correlationId =
      typeof correlationIdHeader === 'string' && correlationIdHeader.length > 0
        ? correlationIdHeader
        : 'unknown';

    const mapped = this.mapException(exception);

    const payload: ApiErrorResponse = {
      statusCode: mapped.statusCode,
      errorCode: mapped.errorCode,
      message: mapped.message,
      ...(mapped.details !== undefined ? { details: mapped.details } : {}),
      path: request.url,
      timestamp: new Date().toISOString(),
      correlationId,
    };

    if (mapped.statusCode >= 500) {
      this.logger.error(
        `[${correlationId}] ${request.method} ${request.url} -> ${mapped.statusCode}: ${mapped.message}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(
        `[${correlationId}] ${request.method} ${request.url} -> ${mapped.statusCode} (${mapped.errorCode}): ${mapped.message}`,
      );
    }

    response.status(mapped.statusCode).json(payload);
  }

  private mapException(exception: unknown): {
    readonly statusCode: number;
    readonly errorCode: ErrorCode;
    readonly message: string;
    readonly details?: Readonly<Record<string, unknown>> | readonly string[];
  } {
    if (exception instanceof DomainException) {
      return {
        statusCode: exception.getStatus(),
        errorCode: exception.errorCode,
        message: exception.message,
        ...(exception.details !== undefined
          ? { details: exception.details }
          : {}),
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const rawResponse = exception.getResponse();

      if (typeof rawResponse === 'string') {
        return {
          statusCode,
          errorCode: this.statusToErrorCode(statusCode),
          message: rawResponse,
        };
      }

      if (isRecord(rawResponse)) {
        const body: HttpExceptionObject = rawResponse;
        if (isStringArray(body.message)) {
          return {
            statusCode,
            errorCode: ErrorCode.VALIDATION_ERROR,
            message: 'Request validation failed',
            details: body.message,
          };
        }

        const message =
          typeof body.message === 'string' ? body.message : exception.message;

        return {
          statusCode,
          errorCode: this.statusToErrorCode(statusCode),
          message,
        };
      }

      return {
        statusCode,
        errorCode: this.statusToErrorCode(statusCode),
        message: exception.message,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.mapPrismaError(exception);
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      errorCode: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected internal error occurred',
    };
  }

  private mapPrismaError(error: Prisma.PrismaClientKnownRequestError): {
    readonly statusCode: number;
    readonly errorCode: ErrorCode;
    readonly message: string;
  } {
    switch (error.code) {
      case 'P2002':
        return {
          statusCode: HttpStatus.CONFLICT,
          errorCode: ErrorCode.CONFLICT,
          message: 'A resource with the same unique key already exists',
        };
      case 'P2025':
        return {
          statusCode: HttpStatus.NOT_FOUND,
          errorCode: ErrorCode.NOT_FOUND,
          message: 'Requested database record was not found',
        };
      case 'P2003':
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.VALIDATION_ERROR,
          message: 'Referenced relational entity does not exist',
        };
      default:
        return {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          errorCode: ErrorCode.DATABASE_ERROR,
          message: 'Relational database operation failed',
        };
    }
  }

  private statusToErrorCode(status: number): ErrorCode {
    switch (status) {
      case 400:
        return ErrorCode.VALIDATION_ERROR;
      case 403:
        return ErrorCode.FORBIDDEN;
      case 404:
        return ErrorCode.NOT_FOUND;
      case 409:
        return ErrorCode.CONFLICT;
      default:
        return status >= 500
          ? ErrorCode.INTERNAL_ERROR
          : ErrorCode.VALIDATION_ERROR;
    }
  }
}
