import { type UserEntity } from '../entities/user.entity';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface CreateUserRecordInput {
  readonly email: string;
  readonly displayName: string;
}

export interface UserRepository {
  create(input: CreateUserRecordInput): Promise<UserEntity>;
  findAll(): Promise<readonly UserEntity[]>;
  findById(id: string): Promise<UserEntity | null>;
  findByIds(ids: readonly string[]): Promise<readonly UserEntity[]>;
}
