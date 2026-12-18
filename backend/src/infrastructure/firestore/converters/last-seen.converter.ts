import {
  type DocumentData,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
  Timestamp,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { type LastSeenDocument } from '../firestore.types';

function readRequiredString(
  record: Readonly<Record<string, unknown>>,
  key: string,
): string {
  const value = record[key];
  if (typeof value !== 'string') {
    throw new Error(
      `Corrupt Firestore lastSeen document: "${key}" must be a string`,
    );
  }
  return value;
}

function readRequiredTimestamp(
  record: Readonly<Record<string, unknown>>,
  key: string,
): Timestamp {
  const value = record[key];
  if (!(value instanceof Timestamp)) {
    throw new Error(
      `Corrupt Firestore lastSeen document: "${key}" must be a Timestamp`,
    );
  }
  return value;
}

export const lastSeenConverter: FirestoreDataConverter<LastSeenDocument> = {
  toFirestore(modelObject: WithFieldValue<LastSeenDocument>): DocumentData {
    return {
      chatId: modelObject.chatId,
      userId: modelObject.userId,
      lastSeenMessageId: modelObject.lastSeenMessageId,
      lastSeenMessageCreatedAt: modelObject.lastSeenMessageCreatedAt,
      updatedAt: modelObject.updatedAt,
    };
  },

  fromFirestore(snapshot: QueryDocumentSnapshot): LastSeenDocument {
    const raw: Readonly<Record<string, unknown>> = snapshot.data();

    return {
      chatId: readRequiredString(raw, 'chatId'),
      userId: readRequiredString(raw, 'userId'),
      lastSeenMessageId: readRequiredString(raw, 'lastSeenMessageId'),
      lastSeenMessageCreatedAt: readRequiredTimestamp(
        raw,
        'lastSeenMessageCreatedAt',
      ),
      updatedAt: readRequiredTimestamp(raw, 'updatedAt'),
    };
  },
};
