import { type MessageStatus } from '../../../infrastructure/firestore/firestore.types';

export interface MessageEntity {
  readonly messageId: string;
  readonly chatId: string;
  readonly senderId: string;
  readonly text: string;
  readonly status: MessageStatus;
  readonly readBy: Readonly<Record<string, Date>>;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly editedAt: Date | null;
  readonly deletedAt: Date | null;
}
