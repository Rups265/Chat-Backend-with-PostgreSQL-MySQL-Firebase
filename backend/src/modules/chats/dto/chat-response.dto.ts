import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { type ChatEntity, type ChatType } from '../entities/chat.entity';

export class ChatSummaryDto {
  @ApiProperty({ format: 'uuid' })
  readonly chatId: string;

  @ApiProperty({ enum: ['DIRECT', 'GROUP'] })
  readonly type: ChatType;

  @ApiPropertyOptional({ nullable: true, type: String })
  readonly name: string | null;

  @ApiProperty({ type: [String], format: 'uuid' })
  readonly memberIds: readonly string[];

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: string;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: string;

  constructor(entity: ChatEntity) {
    this.chatId = entity.id;
    this.type = entity.type;
    this.name = entity.name;
    this.memberIds = entity.members.map((member) => member.userId);
    this.createdAt = entity.createdAt.toISOString();
    this.updatedAt = entity.updatedAt.toISOString();
  }
}

export class CreateDirectChatResponseDto extends ChatSummaryDto {
  @ApiProperty({
    description: 'True if newly created; false if an existing 1:1 chat was returned',
  })
  readonly isNew: boolean;

  private constructor(entity: ChatEntity, isNew: boolean) {
    super(entity);
    this.isNew = isNew;
  }

  static fromResult(
    entity: ChatEntity,
    isNew: boolean,
  ): CreateDirectChatResponseDto {
    return new CreateDirectChatResponseDto(entity, isNew);
  }
}

export class UserChatsResponseDto {
  @ApiProperty({ format: 'uuid' })
  readonly userId: string;

  @ApiProperty({ type: [ChatSummaryDto] })
  readonly chats: readonly ChatSummaryDto[];

  constructor(userId: string, entities: readonly ChatEntity[]) {
    this.userId = userId;
    this.chats = entities.map((chat) => new ChatSummaryDto(chat));
  }
}
