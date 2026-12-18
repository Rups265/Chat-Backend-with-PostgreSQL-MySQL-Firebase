import {
  type ArgumentsHost,
  BadRequestException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../src/common/constants/error-codes';
import { DomainException } from '../../src/common/exceptions/domain.exception';
import { GlobalExceptionFilter } from '../../src/common/filters/global-exception.filter';
import { type ApiErrorResponse } from '../../src/common/types/api-response.type';

interface MockResponse {
  status: jest.Mock<MockResponse, [number]>;
  json: jest.Mock<undefined, [ApiErrorResponse]>;
}

function createMockHost(url = '/chat/create'): {
  host: ArgumentsHost;
  response: MockResponse;
} {
  const response: MockResponse = {
    status: jest.fn<MockResponse, [number]>(),
    json: jest.fn<undefined, [ApiErrorResponse]>(),
  };
  response.status.mockReturnValue(response);

  const request = {
    method: 'POST',
    url,
    headers: { 'x-correlation-id': 'corr-123' },
  };

  const host: ArgumentsHost = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
      getNext: () => undefined,
    }),
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => {
      throw new Error('Not RPC');
    },
    switchToWs: () => {
      throw new Error('Not WS');
    },
    getType: () => 'http',
  } as unknown as ArgumentsHost;

  return { host, response };
}

describe('GlobalExceptionFilter', () => {
  const filter = new GlobalExceptionFilter();

  it('formats DomainException with errorCode and correlationId', () => {
    const { host, response } = createMockHost();

    filter.catch(
      new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.NOT_CHAT_MEMBER,
        'User is not a member',
      ),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(403);
    const payload = response.json.mock.calls[0]?.[0];
    expect(payload?.statusCode).toBe(403);
    expect(payload?.errorCode).toBe(ErrorCode.NOT_CHAT_MEMBER);
    expect(payload?.message).toBe('User is not a member');
    expect(payload?.correlationId).toBe('corr-123');
  });

  it('formats ValidationPipe BadRequestException with details array', () => {
    const { host, response } = createMockHost();

    filter.catch(
      new BadRequestException(['userAId must be a UUID']),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(400);
    const payload = response.json.mock.calls[0]?.[0];
    expect(payload?.statusCode).toBe(400);
    expect(payload?.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(payload?.details).toEqual(['userAId must be a UUID']);
  });

  it('maps Prisma P2002 unique constraint error to 409 CONFLICT', () => {
    const { host, response } = createMockHost();

    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '6.6.0' },
    );

    filter.catch(prismaError, host);

    expect(response.status).toHaveBeenCalledWith(409);
    const payload = response.json.mock.calls[0]?.[0];
    expect(payload?.statusCode).toBe(409);
    expect(payload?.errorCode).toBe(ErrorCode.CONFLICT);
  });
});
