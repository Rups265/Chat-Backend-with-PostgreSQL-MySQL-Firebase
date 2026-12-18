import {
  type DocumentData,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
  Timestamp,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { type MessageDocument, type MessageStatus } from '../firestore.types';

function readRequiredString(
  record: Readonly<Record<string, unknown>>,
  key: string,
): string {
  const value = record[key];
  if (typeof value !== 'string') {
    throw new Error(`Corrupt Firestore message document: "${key}" must be a string`);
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
      `Corrupt Firestore message document: "${key}" must be a Timestamp`,
    );
  }
  return value;
}

function readNullableTimestamp(
  record: Readonly<Record<string, unknown>>,
  key: string,
): Timestamp | null {
  const value = record[key];
  if (value === null || value === undefined) {
    return null;
  }
  if (!(value instanceof Timestamp)) {
    throw new Error(
      `Corrupt Firestore message document: "${key}" must be a Timestamp or null`,
    );
  }
  return value;
}

function readStatus(record: Readonly<Record<string, unknown>>): MessageStatus {
  const value = record['status'];
  if (value === 'ACTIVE' || value === 'EDITED' || value === 'DELETED') {
    return value;
  }
  throw new Error('Corrupt Firestore message document: invalid "status"');
}

function readReadByMap(
  record: Readonly<Record<string, unknown>>,
): Readonly<Record<string, Timestamp>> {
  const value = record['readBy'];
  if (value === undefined || value === null) {
    return {};
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Corrupt Firestore message document: "readBy" must be a map');
  }

  const result: Record<string, Timestamp> = {};
  for (const [userId, readAt] of Object.entries(value)) {
    if (readAt instanceof Timestamp) {
      result[userId] = readAt;
    }
  }
  return result;
}

export const messageConverter: FirestoreDataConverter<MessageDocument> = {
  toFirestore(modelObject: WithFieldValue<MessageDocument>): DocumentData {
    return {
      chatId: modelObject.chatId,
      senderId: modelObject.senderId,
      text: modelObject.text,
      status: modelObject.status,
      readBy: modelObject.readBy,
      createdAt: modelObject.createdAt,
      updatedAt: modelObject.updatedAt,
      editedAt: modelObject.editedAt,
      deletedAt: modelObject.deletedAt,
    };
  },

  fromFirestore(snapshot: QueryDocumentSnapshot): MessageDocument {
    const raw: Readonly<Record<string, unknown>> = snapshot.data();

    return {
      chatId: readRequiredString(raw, 'chatId'),
      senderId: readRequiredString(raw, 'senderId'),
      text: readRequiredString(raw, 'text'),
      status: readStatus(raw),
      readBy: readReadByMap(raw),
      createdAt: readRequiredTimestamp(raw, 'createdAt'),
      updatedAt: readRequiredTimestamp(raw, 'updatedAt'),
      editedAt: readNullableTimestamp(raw, 'editedAt'),
      deletedAt: readNullableTimestamp(raw, 'deletedAt'),
    };
  },
};
