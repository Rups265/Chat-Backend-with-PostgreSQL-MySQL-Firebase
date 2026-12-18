import { HttpStatus, Injectable } from '@nestjs/common';
import { Timestamp } from 'firebase-admin/firestore';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { FirestoreService } from '../../../infrastructure/firestore/firestore.service';
import {
  type LastSeenDocument,
  type MessageDocument,
} from '../../../infrastructure/firestore/firestore.types';
import { type LastSeenEntity } from '../entities/last-seen.entity';
import { type MessageEntity } from '../entities/message.entity';
import {
  type CreateMessageInput,
  type EditMessageInput,
  type GetMessagesOptions,
  type GetMessagesResult,
  type MarkMessageReadInput,
  type MarkMessageReadResult,
  type MessageRepository,
  type SoftDeleteMessageInput,
  type UpdateLastSeenInput,
} from './message.repository.interface';

function compareTimestamps(a: Timestamp, b: Timestamp): number {
  if (a.seconds !== b.seconds) {
    return a.seconds - b.seconds;
  }
  return a.nanoseconds - b.nanoseconds;
}

function mapReadBy(
  readBy: Readonly<Record<string, Timestamp>>,
): Readonly<Record<string, Date>> {
  const result: Record<string, Date> = {};
  for (const [userId, timestamp] of Object.entries(readBy)) {
    result[userId] = timestamp.toDate();
  }
  return result;
}

function mapMessage(id: string, doc: MessageDocument): MessageEntity {
  return {
    messageId: id,
    chatId: doc.chatId,
    senderId: doc.senderId,
    text: doc.status === 'DELETED' ? '' : doc.text,
    status: doc.status,
    readBy: mapReadBy(doc.readBy),
    createdAt: doc.createdAt.toDate(),
    updatedAt: doc.updatedAt.toDate(),
    editedAt: doc.editedAt !== null ? doc.editedAt.toDate() : null,
    deletedAt: doc.deletedAt !== null ? doc.deletedAt.toDate() : null,
  };
}

function mapLastSeen(doc: LastSeenDocument): LastSeenEntity {
  return {
    chatId: doc.chatId,
    userId: doc.userId,
    lastSeenMessageId: doc.lastSeenMessageId,
    lastSeenMessageCreatedAt: doc.lastSeenMessageCreatedAt.toDate(),
    updatedAt: doc.updatedAt.toDate(),
  };
}

@Injectable()
export class FirestoreMessageRepository implements MessageRepository {
  private lastMillis = 0;
  private lastNanos = 0;

  constructor(private readonly firestore: FirestoreService) {}

  private nextMonotonicTimestamp(): Timestamp {
    const nowMillis = Date.now();
    if (nowMillis > this.lastMillis) {
      this.lastMillis = nowMillis;
      this.lastNanos = 0;
    } else {
      this.lastNanos += 1000;
      if (this.lastNanos >= 1_000_000_000) {
        this.lastMillis += 1;
        this.lastNanos = 0;
      }
    }
    return new Timestamp(
      Math.floor(this.lastMillis / 1000),
      (this.lastMillis % 1000) * 1_000_000 + this.lastNanos,
    );
  }

  async createMessage(input: CreateMessageInput): Promise<MessageEntity> {
    const collection = this.firestore.messagesCollection(input.chatId);
    const docRef = collection.doc();
    const now = this.nextMonotonicTimestamp();

    const doc: MessageDocument = {
      chatId: input.chatId,
      senderId: input.senderId,
      text: input.text,
      status: 'ACTIVE',
      readBy: {
        [input.senderId]: now,
      },
      createdAt: now,
      updatedAt: now,
      editedAt: null,
      deletedAt: null,
    };

    await docRef.set(doc);
    return mapMessage(docRef.id, doc);
  }

  async getMessages(
    chatId: string,
    options: GetMessagesOptions,
  ): Promise<GetMessagesResult> {
    const collection = this.firestore.messagesCollection(chatId);
    let query = collection
      .orderBy('createdAt', 'desc')
      .limit(options.limit + 1);

    if (options.cursor !== undefined) {
      const cursorSnapshot = await collection.doc(options.cursor).get();
      if (!cursorSnapshot.exists) {
        throw new DomainException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.VALIDATION_ERROR,
          `Pagination cursor message "${options.cursor}" was not found in chat "${chatId}"`,
        );
      }
      query = query.startAfter(cursorSnapshot);
    }

    const snapshot = await query.get();
    const hasMore = snapshot.docs.length > options.limit;
    const pageDocs = hasMore
      ? snapshot.docs.slice(0, options.limit)
      : snapshot.docs;

    const chronological = pageDocs
      .map((doc) => mapMessage(doc.id, doc.data()))
      .reverse();

    const oldestMessage = chronological[0];
    const nextCursor =
      hasMore && oldestMessage !== undefined ? oldestMessage.messageId : null;

    return {
      messages: chronological,
      nextCursor,
    };
  }

  async markMessageRead(
    input: MarkMessageReadInput,
  ): Promise<MarkMessageReadResult> {
    const collection = this.firestore.messagesCollection(input.chatId);
    const msgRef = collection.doc(input.messageId);

    const readAt = await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      const data = snap.data();
      if (data === undefined) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      const existingReadAt = data.readBy[input.userId];
      if (existingReadAt !== undefined) {
        return existingReadAt.toDate();
      }

      const now = this.nextMonotonicTimestamp();
      tx.update(msgRef, {
        readBy: {
          ...data.readBy,
          [input.userId]: now,
        },
        updatedAt: now,
      });

      return now.toDate();
    });

    return {
      chatId: input.chatId,
      messageId: input.messageId,
      userId: input.userId,
      readAt,
    };
  }

  async updateLastSeen(input: UpdateLastSeenInput): Promise<LastSeenEntity> {
    const msgRef = this.firestore
      .messagesCollection(input.chatId)
      .doc(input.messageId);
    const lastSeenRef = this.firestore
      .lastSeenCollection(input.chatId)
      .doc(input.userId);

    const resultDoc = await this.firestore.runTransaction(async (tx) => {
      const [msgSnap, lastSeenSnap] = await Promise.all([
        tx.get(msgRef),
        tx.get(lastSeenRef),
      ]);

      if (!msgSnap.exists) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      const msgData = msgSnap.data();
      if (msgData === undefined) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      const currentLastSeen = lastSeenSnap.exists
        ? lastSeenSnap.data()
        : undefined;

      // Enforce monotonic progression: never roll lastSeen backward
      if (
        currentLastSeen !== undefined &&
        compareTimestamps(
          msgData.createdAt,
          currentLastSeen.lastSeenMessageCreatedAt,
        ) < 0
      ) {
        return currentLastSeen;
      }

      const now = this.nextMonotonicTimestamp();
      const updatedDoc: LastSeenDocument = {
        chatId: input.chatId,
        userId: input.userId,
        lastSeenMessageId: input.messageId,
        lastSeenMessageCreatedAt: msgData.createdAt,
        updatedAt: now,
      };

      tx.set(lastSeenRef, updatedDoc);
      return updatedDoc;
    });

    return mapLastSeen(resultDoc);
  }

  async editMessage(input: EditMessageInput): Promise<MessageEntity> {
    const msgRef = this.firestore
      .messagesCollection(input.chatId)
      .doc(input.messageId);

    const updatedDoc = await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      const data = snap.data();
      if (data === undefined) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      if (data.senderId !== input.senderId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCode.INSUFFICIENT_PERMISSIONS,
          'Only the original sender can edit this message',
        );
      }

      if (data.status === 'DELETED') {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCode.MESSAGE_ALREADY_DELETED,
          'Cannot edit a deleted message',
        );
      }

      const now = this.nextMonotonicTimestamp();
      const nextDoc: MessageDocument = {
        ...data,
        text: input.text,
        status: 'EDITED',
        editedAt: now,
        updatedAt: now,
      };

      tx.update(msgRef, {
        text: nextDoc.text,
        status: nextDoc.status,
        editedAt: nextDoc.editedAt,
        updatedAt: nextDoc.updatedAt,
      });

      return nextDoc;
    });

    return mapMessage(input.messageId, updatedDoc);
  }

  async softDeleteMessage(
    input: SoftDeleteMessageInput,
  ): Promise<MessageEntity> {
    const msgRef = this.firestore
      .messagesCollection(input.chatId)
      .doc(input.messageId);

    const deletedDoc = await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      const data = snap.data();
      if (data === undefined) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          `Message "${input.messageId}" was not found in chat "${input.chatId}"`,
        );
      }

      if (data.senderId !== input.senderId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCode.INSUFFICIENT_PERMISSIONS,
          'Only the original sender can delete this message',
        );
      }

      if (data.status === 'DELETED') {
        return data;
      }

      const now = this.nextMonotonicTimestamp();
      const nextDoc: MessageDocument = {
        ...data,
        text: '',
        status: 'DELETED',
        deletedAt: now,
        updatedAt: now,
      };

      tx.update(msgRef, {
        text: nextDoc.text,
        status: nextDoc.status,
        deletedAt: nextDoc.deletedAt,
        updatedAt: nextDoc.updatedAt,
      });

      return nextDoc;
    });

    return mapMessage(input.messageId, deletedDoc);
  }
}
