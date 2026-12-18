import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { type MessageStatus } from '../../../infrastructure/firestore/firestore.types';
import { type LastSeenEntity } from '../entities/last-seen.entity';
import { type MessageEntity } from '../entities/message.entity';
import { type MarkMessageReadResult } from '../repositories/message.repository.interface';

export class MessageResponseDto {
  @ApiProperty()
  readonly messageId: string;

  @ApiProperty({ format: 'uuid' })
  readonly chatId: string;

  @ApiProperty({ format: 'uuid' })
  readonly senderId: string;

  @ApiProperty()
  readonly text: string;

  @ApiProperty({ enum: ['ACTIVE', 'EDITED', 'DELETED'] })
  readonly status: MessageStatus;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string', format: 'date-time' },
  })
  readonly readBy: Readonly<Record<string, string>>;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: string;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: string;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  readonly editedAt: string | null;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  readonly deletedAt: string | null;

  private constructor(entity: MessageEntity) {
    this.messageId = entity.messageId;
    this.chatId = entity.chatId;
    this.senderId = entity.senderId;
    this.text = entity.text;
    this.status = entity.status;

    const readByIso: Record<string, string> = {};
    for (const [userId, date] of Object.entries(entity.readBy)) {
      readByIso[userId] = date.toISOString();
    }
    this.readBy = readByIso;

    this.createdAt = entity.createdAt.toISOString();
    this.updatedAt = entity.updatedAt.toISOString();
    this.editedAt = entity.editedAt !== null ? entity.editedAt.toISOString() : null;
    this.deletedAt =
      entity.deletedAt !== null ? entity.deletedAt.toISOString() : null;
  }

  static fromEntity(entity: MessageEntity): MessageResponseDto {
    return new MessageResponseDto(entity);
  }
}

export class GetMessagesResponseDto {
  @ApiProperty({ format: 'uuid' })
  readonly chatId: string;

  @ApiProperty()
  readonly count: number;

  @ApiProperty({ type: [MessageResponseDto] })
  readonly messages: readonly MessageResponseDto[];

  @ApiPropertyOptional({ nullable: true, type: String })
  readonly nextCursor: string | null;

  constructor(
    chatId: string,
    messages: readonly MessageEntity[],
    nextCursor: string | null,
  ) {
    this.chatId = chatId;
    this.count = messages.length;
    this.messages = messages.map((msg) => MessageResponseDto.fromEntity(msg));
    this.nextCursor = nextCursor;
  }
}

export class MarkMessageReadResponseDto {
  @ApiProperty({ format: 'uuid' })
  readonly chatId: string;

  @ApiProperty()
  readonly messageId: string;

  @ApiProperty({ format: 'uuid' })
  readonly userId: string;

  @ApiProperty({ format: 'date-time' })
  readonly readAt: string;

  constructor(result: MarkMessageReadResult) {
    this.chatId = result.chatId;
    this.messageId = result.messageId;
    this.userId = result.userId;
    this.readAt = result.readAt.toISOString();
  }
}

export class UpdateLastSeenResponseDto {
  @ApiProperty({ format: 'uuid' })
  readonly chatId: string;

  @ApiProperty({ format: 'uuid' })
  readonly userId: string;

  @ApiProperty()
  readonly lastSeenMessageId: string;

  @ApiProperty({ format: 'date-time' })
  readonly lastSeenMessageCreatedAt: string;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: string;

  constructor(entity: LastSeenEntity) {
    this.chatId = entity.chatId;
    this.userId = entity.userId;
    this.lastSeenMessageId = entity.lastSeenMessageId;
    this.lastSeenMessageCreatedAt =
      entity.lastSeenMessageCreatedAt.toISOString();
    this.updatedAt = entity.updatedAt.toISOString();
  }
}
