import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { type UserEntity } from '../entities/user.entity';
import {
  type CreateUserRecordInput,
  type UserRepository,
} from './user.repository.interface';

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateUserRecordInput): Promise<UserEntity> {
    try {
      return await this.prisma.user.create({
        data: {
          email: input.email.toLowerCase(),
          displayName: input.displayName,
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCode.USER_EMAIL_ALREADY_EXISTS,
          `A user with email "${input.email.toLowerCase()}" already exists`,
        );
      }
      throw error;
    }
  }

  async findAll(): Promise<readonly UserEntity[]> {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async findByIds(ids: readonly string[]): Promise<readonly UserEntity[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.prisma.user.findMany({
      where: {
        id: {
          in: [...ids],
        },
      },
    });
  }
}
