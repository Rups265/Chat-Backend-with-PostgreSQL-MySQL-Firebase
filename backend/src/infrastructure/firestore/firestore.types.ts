import { type Timestamp } from 'firebase-admin/firestore';

export type MessageStatus = 'ACTIVE' | 'EDITED' | 'DELETED';

export interface MessageDocument {
  readonly chatId: string;
  readonly senderId: string;
  readonly text: string;
  readonly status: MessageStatus;
  readonly readBy: Readonly<Record<string, Timestamp>>;
  readonly createdAt: Timestamp;
  readonly updatedAt: Timestamp;
  readonly editedAt: Timestamp | null;
  readonly deletedAt: Timestamp | null;
}

export interface LastSeenDocument {
  readonly chatId: string;
  readonly userId: string;
  readonly lastSeenMessageId: string;
  readonly lastSeenMessageCreatedAt: Timestamp;
  readonly updatedAt: Timestamp;
}
