import { type ErrorCode } from '../constants/error-codes';

export interface ApiErrorResponse {
  readonly statusCode: number;
  readonly errorCode: ErrorCode;
  readonly message: string;
  readonly details?: Readonly<Record<string, unknown>> | readonly string[];
  readonly path: string;
  readonly timestamp: string;
  readonly correlationId: string;
}
