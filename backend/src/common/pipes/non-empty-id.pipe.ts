import {
  type ArgumentMetadata,
  HttpStatus,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';
import { ErrorCode } from '../constants/error-codes';
import { DomainException } from '../exceptions/domain.exception';

@Injectable()
export class NonEmptyIdPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    const trimmed = value.trim();
    const paramName = metadata.data ?? 'id';

    if (trimmed.length === 0 || trimmed.length > 128 || trimmed.includes('/')) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_ERROR,
        `Parameter "${paramName}" must be a valid non-empty identifier without "/"`,
      );
    }

    return trimmed;
  }
}
