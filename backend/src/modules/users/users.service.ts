import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ErrorCode } from '../../common/constants/error-codes';
import { DomainException } from '../../common/exceptions/domain.exception';
import { type CreateUserDto } from './dto/create-user.dto';
import { type UserEntity } from './entities/user.entity';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './repositories/user.repository.interface';

@Injectable()
export class UsersService {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
  ) {}

  async createUser(dto: CreateUserDto): Promise<UserEntity> {
    return this.userRepository.create({
      email: dto.email,
      displayName: dto.displayName,
    });
  }

  async listUsers(): Promise<readonly UserEntity[]> {
    return this.userRepository.findAll();
  }

  async getUserById(userId: string): Promise<UserEntity> {
    const user = await this.userRepository.findById(userId);
    if (user === null) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCode.USER_NOT_FOUND,
        `User "${userId}" was not found`,
      );
    }
    return user;
  }

  async assertUsersExist(userIds: readonly string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds));
    if (uniqueIds.length === 0) {
      return;
    }

    const found = await this.userRepository.findByIds(uniqueIds);
    const foundIds = new Set(found.map((user) => user.id));
    const missingIds = uniqueIds.filter((id) => !foundIds.has(id));

    if (missingIds.length > 0) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCode.USER_NOT_FOUND,
        'One or more referenced users do not exist',
        { missingUserIds: missingIds },
      );
    }
  }
}
