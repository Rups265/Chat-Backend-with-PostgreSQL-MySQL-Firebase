import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../../src/common/constants/error-codes';
import { DomainException } from '../../src/common/exceptions/domain.exception';
import { CreateUserDto } from '../../src/modules/users/dto/create-user.dto';
import { type UserEntity } from '../../src/modules/users/entities/user.entity';
import { type UserRepository } from '../../src/modules/users/repositories/user.repository.interface';
import { UsersService } from '../../src/modules/users/users.service';

function makeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'alice@fintech.io',
    displayName: 'Alice Johnson',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('UsersService', () => {
  let service: UsersService;
  let repo: jest.Mocked<UserRepository>;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      findByIds: jest.fn(),
    };
    service = new UsersService(repo);
  });

  it('creates a user via repository', async () => {
    const user = makeUser();
    repo.create.mockResolvedValue(user);

    const dto = Object.assign(new CreateUserDto(), {
      email: 'alice@fintech.io',
      displayName: 'Alice Johnson',
    });
    const result = await service.createUser(dto);

    expect(result).toEqual(user);
    expect(repo.create).toHaveBeenCalledWith({
      email: 'alice@fintech.io',
      displayName: 'Alice Johnson',
    });
  });

  it('throws USER_NOT_FOUND when getUserById finds null', async () => {
    repo.findById.mockResolvedValue(null);

    await expect(
      service.getUserById('11111111-1111-4111-8111-111111111111'),
    ).rejects.toThrow(DomainException);

    try {
      await service.getUserById('11111111-1111-4111-8111-111111111111');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(DomainException);
      const domainError = error as DomainException;
      expect(domainError.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(domainError.errorCode).toBe(ErrorCode.USER_NOT_FOUND);
    }
  });

  it('assertUsersExist passes when all deduplicated users exist', async () => {
    const userA = makeUser({ id: '11111111-1111-4111-8111-111111111111' });
    const userB = makeUser({ id: '22222222-2222-4222-8222-222222222222' });
    repo.findByIds.mockResolvedValue([userA, userB]);

    await expect(
      service.assertUsersExist([userA.id, userB.id, userA.id]),
    ).resolves.toBeUndefined();
    expect(repo.findByIds).toHaveBeenCalledWith([userA.id, userB.id]);
  });

  it('assertUsersExist throws USER_NOT_FOUND listing missing IDs', async () => {
    const userA = makeUser({ id: '11111111-1111-4111-8111-111111111111' });
    const missingId = '22222222-2222-4222-8222-222222222222';
    repo.findByIds.mockResolvedValue([userA]);

    try {
      await service.assertUsersExist([userA.id, missingId]);
      throw new Error('Expected DomainException');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(DomainException);
      const domainError = error as DomainException;
      expect(domainError.errorCode).toBe(ErrorCode.USER_NOT_FOUND);
      expect(domainError.details).toEqual({ missingUserIds: [missingId] });
    }
  });
});
