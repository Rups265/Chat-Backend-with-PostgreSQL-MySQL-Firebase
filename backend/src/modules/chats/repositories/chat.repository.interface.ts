import { type ChatEntity, type ChatMemberRole } from '../entities/chat.entity';

export const CHAT_REPOSITORY = Symbol('CHAT_REPOSITORY');

export interface CreateGroupChatRecordInput {
  readonly name: string;
  readonly creatorId: string;
  readonly memberIds: readonly string[];
}

export interface DirectChatUpsertResult {
  readonly chat: ChatEntity;
  readonly created: boolean;
}

export interface ChatRepository {
  createOrGetDirectChat(
    userAId: string,
    userBId: string,
    directKey: string,
  ): Promise<DirectChatUpsertResult>;
  createGroupChat(input: CreateGroupChatRecordInput): Promise<ChatEntity>;
  findById(chatId: string): Promise<ChatEntity | null>;
  findUserChats(userId: string): Promise<readonly ChatEntity[]>;
  isMember(chatId: string, userId: string): Promise<boolean>;
  getMemberRole(chatId: string, userId: string): Promise<ChatMemberRole | null>;
  addMember(
    chatId: string,
    userId: string,
    role: ChatMemberRole,
  ): Promise<ChatEntity>;
  removeMember(chatId: string, userId: string): Promise<ChatEntity>;
  touchUpdatedAt(chatId: string): Promise<void>;
}
