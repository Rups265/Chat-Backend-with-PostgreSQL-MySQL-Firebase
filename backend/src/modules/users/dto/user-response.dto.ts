import { ApiProperty } from '@nestjs/swagger';
import { type UserEntity } from '../entities/user.entity';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  readonly id: string;

  @ApiProperty({ example: 'alice@fintech.io' })
  readonly email: string;

  @ApiProperty({ example: 'Alice Johnson' })
  readonly displayName: string;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: string;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: string;

  private constructor(entity: UserEntity) {
    this.id = entity.id;
    this.email = entity.email;
    this.displayName = entity.displayName;
    this.createdAt = entity.createdAt.toISOString();
    this.updatedAt = entity.updatedAt.toISOString();
  }

  static fromEntity(entity: UserEntity): UserResponseDto {
    return new UserResponseDto(entity);
  }
}
