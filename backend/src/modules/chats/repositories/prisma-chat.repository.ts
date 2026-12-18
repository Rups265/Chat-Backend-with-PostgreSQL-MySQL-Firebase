import { HttpStatus, Injectable } from '@nestjs/common';
import { ChatType, Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import {
  type ChatEntity,
  type ChatMemberRole,
} from '../entities/chat.entity';
import {
  type ChatRepository,
  type CreateGroupChatRecordInput,
  type DirectChatUpsertResult,
} from './chat.repository.interface';

type PrismaChatWithMembers = Prisma.ChatGetPayload<{
  include: { members: true };
}>;

function mapChat(record: PrismaChatWithMembers): ChatEntity {
  return {
    id: record.id,
    type: record.type,
    name: record.name,
    directKey: record.directKey,
    createdById: record.createdById,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    members: record.members.map((member) => ({
      id: member.id,
      chatId: member.chatId,
      userId: member.userId,
      role: member.role,
      joinedAt: member.joinedAt,
    })),
  };
}

@Injectable()
export class PrismaChatRepository implements ChatRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createOrGetDirectChat(
    userAId: string,
    userBId: string,
    directKey: string,
  ): Promise<DirectChatUpsertResult> {
    const existing = await this.prisma.chat.findUnique({
      where: { directKey },
      include: { members: { orderBy: { joinedAt: 'asc' } } },
    });

    if (existing !== null) {
      return { chat: mapChat(existing), created: false };
    }

    try {
      const createdChat = await this.prisma.$transaction(async (tx) => {
        return tx.chat.create({
          data: {
            type: ChatType.DIRECT,
            directKey,
            createdById: userAId,
            members: {
              create: [
                { userId: userAId, role: 'MEMBER' },
                { userId: userBId, role: 'MEMBER' },
              ],
            },
          },
          include: { members: { orderBy: { joinedAt: 'asc' } } },
        });
      });

      return { chat: mapChat(createdChat), created: true };
    } catch (error: unknown) {
      // Handle race condition when two concurrent requests create the same 1:1 chat
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const concurrentChat = await this.prisma.chat.findUnique({
          where: { directKey },
          include: { members: { orderBy: { joinedAt: 'asc' } } },
        });
        if (concurrentChat !== null) {
          return { chat: mapChat(concurrentChat), created: false };
        }
      }
      throw error;
    }
  }

  async createGroupChat(
    input: CreateGroupChatRecordInput,
  ): Promise<ChatEntity> {
    const uniqueOtherMembers = Array.from(
      new Set(input.memberIds.filter((id) => id !== input.creatorId)),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      return tx.chat.create({
        data: {
          type: ChatType.GROUP,
          name: input.name,
          directKey: null,
          createdById: input.creatorId,
          members: {
            create: [
              { userId: input.creatorId, role: 'OWNER' },
              ...uniqueOtherMembers.map((userId) => ({
                userId,
                role: 'MEMBER' as const,
              })),
            ],
          },
        },
        include: { members: { orderBy: { joinedAt: 'asc' } } },
      });
    });

    return mapChat(created);
  }

  async findById(chatId: string): Promise<ChatEntity | null> {
    const chat = await this.prisma.chat.findUnique({
      where: { id: chatId },
      include: { members: { orderBy: { joinedAt: 'asc' } } },
    });

    return chat !== null ? mapChat(chat) : null;
  }

  async findUserChats(userId: string): Promise<readonly ChatEntity[]> {
    const chats = await this.prisma.chat.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        members: { orderBy: { joinedAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return chats.map(mapChat);
  }

  async isMember(chatId: string, userId: string): Promise<boolean> {
    const member = await this.prisma.chatMember.findUnique({
      where: {
        chatId_userId: { chatId, userId },
      },
      select: { id: true },
    });

    return member !== null;
  }

  async getMemberRole(
    chatId: string,
    userId: string,
  ): Promise<ChatMemberRole | null> {
    const member = await this.prisma.chatMember.findUnique({
      where: {
        chatId_userId: { chatId, userId },
      },
      select: { role: true },
    });

    return member !== null ? member.role : null;
  }

  async addMember(
    chatId: string,
    userId: string,
    role: ChatMemberRole,
  ): Promise<ChatEntity> {
    try {
      await this.prisma.chatMember.create({
        data: { chatId, userId, role },
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCode.CONFLICT,
          `User "${userId}" is already a member of chat "${chatId}"`,
        );
      }
      throw error;
    }

    const updated = await this.findById(chatId);
    if (updated === null) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CHAT_NOT_FOUND,
        `Chat "${chatId}" was not found`,
      );
    }
    return updated;
  }

  async removeMember(chatId: string, userId: string): Promise<ChatEntity> {
    const deleted = await this.prisma.chatMember.deleteMany({
      where: { chatId, userId },
    });

    if (deleted.count === 0) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_CHAT_MEMBER,
        `User "${userId}" is not a member of chat "${chatId}"`,
      );
    }

    const updated = await this.findById(chatId);
    if (updated === null) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CHAT_NOT_FOUND,
        `Chat "${chatId}" was not found`,
      );
    }
    return updated;
  }

  async touchUpdatedAt(chatId: string): Promise<void> {
    await this.prisma.chat.updateMany({
      where: { id: chatId },
      data: { updatedAt: new Date() },
    });
  }
}
