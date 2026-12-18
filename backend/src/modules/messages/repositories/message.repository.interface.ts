import { type LastSeenEntity } from '../entities/last-seen.entity';
import { type MessageEntity } from '../entities/message.entity';

export const MESSAGE_REPOSITORY = Symbol('MESSAGE_REPOSITORY');

export interface CreateMessageInput {
  readonly chatId: string;
  readonly senderId: string;
  readonly text: string;
}

export interface GetMessagesOptions {
  readonly limit: number;
  readonly cursor?: string;
}

export interface GetMessagesResult {
  readonly messages: readonly MessageEntity[];
  readonly nextCursor: string | null;
}

export interface MarkMessageReadInput {
  readonly chatId: string;
  readonly messageId: string;
  readonly userId: string;
}

export interface MarkMessageReadResult {
  readonly chatId: string;
  readonly messageId: string;
  readonly userId: string;
  readonly readAt: Date;
}

export interface UpdateLastSeenInput {
  readonly chatId: string;
  readonly userId: string;
  readonly messageId: string;
}

export interface EditMessageInput {
  readonly chatId: string;
  readonly messageId: string;
  readonly senderId: string;
  readonly text: string;
}

export interface SoftDeleteMessageInput {
  readonly chatId: string;
  readonly messageId: string;
  readonly senderId: string;
}

export interface MessageRepository {
  createMessage(input: CreateMessageInput): Promise<MessageEntity>;
  getMessages(
    chatId: string,
    options: GetMessagesOptions,
  ): Promise<GetMessagesResult>;
  markMessageRead(input: MarkMessageReadInput): Promise<MarkMessageReadResult>;
  updateLastSeen(input: UpdateLastSeenInput): Promise<LastSeenEntity>;
  editMessage(input: EditMessageInput): Promise<MessageEntity>;
  softDeleteMessage(input: SoftDeleteMessageInput): Promise<MessageEntity>;
}
