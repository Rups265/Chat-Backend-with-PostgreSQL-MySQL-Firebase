import { HttpException, type HttpStatus } from '@nestjs/common';
import { type ErrorCode } from '../constants/error-codes';

export class DomainException extends HttpException {
  public readonly errorCode: ErrorCode;
  public readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    status: HttpStatus,
    errorCode: ErrorCode,
    message: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super({ message, errorCode, details }, status);
    this.errorCode = errorCode;
    if (details !== undefined) {
      this.details = details;
    }
  }
}
