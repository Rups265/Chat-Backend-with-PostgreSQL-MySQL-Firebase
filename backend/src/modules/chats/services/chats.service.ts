import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { UsersService } from '../../users/users.service';
import { type CreateDirectChatDto } from '../dto/create-direct-chat.dto';
import { type CreateGroupChatDto } from '../dto/create-group-chat.dto';
import { type AddGroupMemberDto } from '../dto/manage-group-member.dto';
import { type ChatEntity } from '../entities/chat.entity';
import {
  CHAT_REPOSITORY,
  type ChatRepository,
  type DirectChatUpsertResult,
} from '../repositories/chat.repository.interface';

@Injectable()
export class ChatsService {
  constructor(
    @Inject(CHAT_REPOSITORY)
    private readonly chatRepository: ChatRepository,
    private readonly usersService: UsersService,
  ) {}

  static buildDirectKey(userAId: string, userBId: string): string {
    return userAId < userBId ? `${userAId}:${userBId}` : `${userBId}:${userAId}`;
  }

  async createOrGetDirectChat(
    dto: CreateDirectChatDto,
  ): Promise<DirectChatUpsertResult> {
    if (dto.userAId === dto.userBId) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.INVALID_DIRECT_CHAT_PARTICIPANTS,
        'A 1:1 chat requires two distinct user IDs',
      );
    }

    await this.usersService.assertUsersExist([dto.userAId, dto.userBId]);

    const directKey = ChatsService.buildDirectKey(dto.userAId, dto.userBId);
    return this.chatRepository.createOrGetDirectChat(
      dto.userAId,
      dto.userBId,
      directKey,
    );
  }

  async createGroupChat(dto: CreateGroupChatDto): Promise<ChatEntity> {
    const allUserIds = Array.from(new Set([dto.creatorId, ...dto.memberIds]));
    await this.usersService.assertUsersExist(allUserIds);

    return this.chatRepository.createGroupChat({
      name: dto.name,
      creatorId: dto.creatorId,
      memberIds: allUserIds,
    });
  }

  async addGroupMember(
    chatId: string,
    dto: AddGroupMemberDto,
  ): Promise<ChatEntity> {
    const chat = await this.assertChatExists(chatId);
    if (chat.type !== 'GROUP') {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.INVALID_CHAT_OPERATION,
        'Cannot add members to a 1:1 direct chat',
      );
    }

    const actorRole = await this.chatRepository.getMemberRole(
      chatId,
      dto.actorId,
    );
    if (actorRole === null) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.NOT_CHAT_MEMBER,
        `Actor "${dto.actorId}" is not a member of chat "${chatId}"`,
      );
    }
    if (actorRole !== 'OWNER' && actorRole !== 'ADMIN') {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.INSUFFICIENT_PERMISSIONS,
        'Only group OWNER or ADMIN can add members',
      );
    }

    await this.usersService.assertUsersExist([dto.userId]);
    return this.chatRepository.addMember(chatId, dto.userId, 'MEMBER');
  }

  async removeGroupMember(
    chatId: string,
    targetUserId: string,
    actorId: string,
  ): Promise<ChatEntity> {
    const chat = await this.assertChatExists(chatId);
    if (chat.type !== 'GROUP') {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.INVALID_CHAT_OPERATION,
        'Cannot remove members from a 1:1 direct chat',
      );
    }

    const actorRole = await this.chatRepository.getMemberRole(chatId, actorId);
    if (actorRole === null) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.NOT_CHAT_MEMBER,
        `Actor "${actorId}" is not a member of chat "${chatId}"`,
      );
    }

    const isSelfRemoval = actorId === targetUserId;
    if (!isSelfRemoval && actorRole !== 'OWNER' && actorRole !== 'ADMIN') {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.INSUFFICIENT_PERMISSIONS,
        'Only group OWNER or ADMIN can remove other members',
      );
    }

    return this.chatRepository.removeMember(chatId, targetUserId);
  }

  async listUserChats(userId: string): Promise<readonly ChatEntity[]> {
    await this.usersService.getUserById(userId);
    return this.chatRepository.findUserChats(userId);
  }

  async assertChatExists(chatId: string): Promise<ChatEntity> {
    const chat = await this.chatRepository.findById(chatId);
    if (chat === null) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CHAT_NOT_FOUND,
        `Chat "${chatId}" was not found`,
      );
    }
    return chat;
  }

  async assertChatMember(chatId: string, userId: string): Promise<ChatEntity> {
    const chat = await this.assertChatExists(chatId);
    const isMember = chat.members.some((member) => member.userId === userId);
    if (!isMember) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.NOT_CHAT_MEMBER,
        `User "${userId}" is not a member of chat "${chatId}"`,
      );
    }
    return chat;
  }

  async touchChatUpdatedAt(chatId: string): Promise<void> {
    await this.chatRepository.touchUpdatedAt(chatId);
  }
}
