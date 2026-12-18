import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../../src/common/constants/error-codes';
import { DomainException } from '../../src/common/exceptions/domain.exception';
import { CreateDirectChatDto } from '../../src/modules/chats/dto/create-direct-chat.dto';
import { AddGroupMemberDto } from '../../src/modules/chats/dto/manage-group-member.dto';
import { type ChatEntity } from '../../src/modules/chats/entities/chat.entity';
import { type ChatRepository } from '../../src/modules/chats/repositories/chat.repository.interface';
import { ChatsService } from '../../src/modules/chats/services/chats.service';
import { type UserEntity } from '../../src/modules/users/entities/user.entity';
import { type UserRepository } from '../../src/modules/users/repositories/user.repository.interface';
import { UsersService } from '../../src/modules/users/users.service';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';
const CHAT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeUser(id: string): UserEntity {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id,
    email: `${id}@fintech.io`,
    displayName: id,
    createdAt: now,
    updatedAt: now,
  };
}

function makeChat(overrides: Partial<ChatEntity> = {}): ChatEntity {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: CHAT_ID,
    type: 'DIRECT',
    name: null,
    directKey: `${USER_A}:${USER_B}`,
    createdById: USER_A,
    createdAt: now,
    updatedAt: now,
    members: [
      { id: 'm1', chatId: CHAT_ID, userId: USER_A, role: 'MEMBER', joinedAt: now },
      { id: 'm2', chatId: CHAT_ID, userId: USER_B, role: 'MEMBER', joinedAt: now },
    ],
    ...overrides,
  };
}

describe('ChatsService', () => {
  let chatsService: ChatsService;
  let chatRepo: jest.Mocked<ChatRepository>;
  let userRepo: jest.Mocked<UserRepository>;

  beforeEach(() => {
    chatRepo = {
      createOrGetDirectChat: jest.fn(),
      createGroupChat: jest.fn(),
      findById: jest.fn(),
      findUserChats: jest.fn(),
      isMember: jest.fn(),
      getMemberRole: jest.fn(),
      addMember: jest.fn(),
      removeMember: jest.fn(),
      touchUpdatedAt: jest.fn(),
    };
    userRepo = {
      create: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      findByIds: jest.fn(),
    };
    const usersService = new UsersService(userRepo);
    chatsService = new ChatsService(chatRepo, usersService);
  });

  it('builds a symmetric canonical directKey regardless of argument order', () => {
    expect(ChatsService.buildDirectKey(USER_A, USER_B)).toBe(
      ChatsService.buildDirectKey(USER_B, USER_A),
    );
  });

  it('rejects 1:1 chat creation with the same user twice', async () => {
    try {
      const dto = Object.assign(new CreateDirectChatDto(), {
        userAId: USER_A,
        userBId: USER_A,
      });
      await chatsService.createOrGetDirectChat(dto);
      throw new Error('Expected DomainException');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(DomainException);
      const domainError = error as DomainException;
      expect(domainError.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(domainError.errorCode).toBe(
        ErrorCode.INVALID_DIRECT_CHAT_PARTICIPANTS,
      );
    }
  });

  it('creates or gets a 1:1 chat using sorted directKey', async () => {
    const chat = makeChat();
    userRepo.findByIds.mockResolvedValue([makeUser(USER_A), makeUser(USER_B)]);
    chatRepo.createOrGetDirectChat.mockResolvedValue({ chat, created: true });

    const dto = Object.assign(new CreateDirectChatDto(), {
      userAId: USER_B,
      userBId: USER_A,
    });
    const result = await chatsService.createOrGetDirectChat(dto);

    expect(result.created).toBe(true);
    expect(result.chat.id).toBe(CHAT_ID);
    expect(chatRepo.createOrGetDirectChat).toHaveBeenCalledWith(
      USER_B,
      USER_A,
      `${USER_A}:${USER_B}`,
    );
  });

  it('prevents adding members to a DIRECT chat', async () => {
    chatRepo.findById.mockResolvedValue(makeChat({ type: 'DIRECT' }));

    try {
      const dto = Object.assign(new AddGroupMemberDto(), {
        actorId: USER_A,
        userId: USER_C,
      });
      await chatsService.addGroupMember(CHAT_ID, dto);
      throw new Error('Expected DomainException');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(DomainException);
      expect((error as DomainException).errorCode).toBe(
        ErrorCode.INVALID_CHAT_OPERATION,
      );
    }
  });

  it('allows OWNER to add a member to a GROUP chat and blocks regular MEMBER', async () => {
    const groupChat = makeChat({ type: 'GROUP', name: 'Ops', directKey: null });
    chatRepo.findById.mockResolvedValue(groupChat);
    chatRepo.getMemberRole.mockResolvedValueOnce('MEMBER');

    await expect(
      chatsService.addGroupMember(
        CHAT_ID,
        Object.assign(new AddGroupMemberDto(), {
          actorId: USER_B,
          userId: USER_C,
        }),
      ),
    ).rejects.toThrow(DomainException);

    chatRepo.getMemberRole.mockResolvedValueOnce('OWNER');
    userRepo.findByIds.mockResolvedValue([makeUser(USER_C)]);
    chatRepo.addMember.mockResolvedValue(groupChat);

    await chatsService.addGroupMember(
      CHAT_ID,
      Object.assign(new AddGroupMemberDto(), {
        actorId: USER_A,
        userId: USER_C,
      }),
    );
    expect(chatRepo.addMember).toHaveBeenCalledWith(CHAT_ID, USER_C, 'MEMBER');
  });

  it('assertChatMember throws NOT_CHAT_MEMBER for non-members', async () => {
    chatRepo.findById.mockResolvedValue(makeChat());

    try {
      await chatsService.assertChatMember(CHAT_ID, USER_C);
      throw new Error('Expected DomainException');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(DomainException);
      const domainError = error as DomainException;
      expect(domainError.getStatus()).toBe(HttpStatus.FORBIDDEN);
      expect(domainError.errorCode).toBe(ErrorCode.NOT_CHAT_MEMBER);
    }
  });
});
