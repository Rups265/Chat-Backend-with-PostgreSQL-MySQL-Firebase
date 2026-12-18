import { randomUUID } from 'node:crypto';
import { HttpStatus, type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ErrorCode } from '../../src/common/constants/error-codes';
import { DomainException } from '../../src/common/exceptions/domain.exception';
import { GlobalExceptionFilter } from '../../src/common/filters/global-exception.filter';
import { CorrelationIdInterceptor } from '../../src/common/interceptors/correlation-id.interceptor';
import { ChatController } from '../../src/modules/chats/controllers/chat.controller';
import { UserChatsController } from '../../src/modules/chats/controllers/user-chats.controller';
import {
  type ChatEntity,
  type ChatMemberRole,
} from '../../src/modules/chats/entities/chat.entity';
import {
  CHAT_REPOSITORY,
  type ChatRepository,
  type CreateGroupChatRecordInput,
  type DirectChatUpsertResult,
} from '../../src/modules/chats/repositories/chat.repository.interface';
import { ChatsService } from '../../src/modules/chats/services/chats.service';
import { MessagesController } from '../../src/modules/messages/controllers/messages.controller';
import { type LastSeenEntity } from '../../src/modules/messages/entities/last-seen.entity';
import { type MessageEntity } from '../../src/modules/messages/entities/message.entity';
import {
  type CreateMessageInput,
  type EditMessageInput,
  type GetMessagesOptions,
  type GetMessagesResult,
  type MarkMessageReadInput,
  type MarkMessageReadResult,
  MESSAGE_REPOSITORY,
  type MessageRepository,
  type SoftDeleteMessageInput,
  type UpdateLastSeenInput,
} from '../../src/modules/messages/repositories/message.repository.interface';
import { MessagesService } from '../../src/modules/messages/services/messages.service';
import { type UserEntity } from '../../src/modules/users/entities/user.entity';
import {
  type CreateUserRecordInput,
  USER_REPOSITORY,
  type UserRepository,
} from '../../src/modules/users/repositories/user.repository.interface';
import { UsersController } from '../../src/modules/users/users.controller';
import { UsersService } from '../../src/modules/users/users.service';

class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, UserEntity>();

  create(input: CreateUserRecordInput): Promise<UserEntity> {
    const emailLower = input.email.toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email === emailLower) {
        return Promise.reject(
          new DomainException(
            HttpStatus.CONFLICT,
            ErrorCode.USER_EMAIL_ALREADY_EXISTS,
            `User with email "${emailLower}" already exists`,
          ),
        );
      }
    }
    const now = new Date();
    const user: UserEntity = {
      id: randomUUID(),
      email: emailLower,
      displayName: input.displayName,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return Promise.resolve(user);
  }

  findAll(): Promise<readonly UserEntity[]> {
    return Promise.resolve(Array.from(this.users.values()));
  }

  findById(id: string): Promise<UserEntity | null> {
    return Promise.resolve(this.users.get(id) ?? null);
  }

  findByIds(ids: readonly string[]): Promise<readonly UserEntity[]> {
    const result: UserEntity[] = [];
    for (const id of ids) {
      const user = this.users.get(id);
      if (user !== undefined) {
        result.push(user);
      }
    }
    return Promise.resolve(result);
  }
}

class InMemoryChatRepository implements ChatRepository {
  private readonly chats = new Map<string, ChatEntity>();
  private readonly directKeyIndex = new Map<string, string>();

  createOrGetDirectChat(
    userAId: string,
    userBId: string,
    directKey: string,
  ): Promise<DirectChatUpsertResult> {
    const existingId = this.directKeyIndex.get(directKey);
    if (existingId !== undefined) {
      const existing = this.chats.get(existingId);
      if (existing !== undefined) {
        return Promise.resolve({ chat: existing, created: false });
      }
    }

    const chatId = randomUUID();
    const now = new Date();
    const chat: ChatEntity = {
      id: chatId,
      type: 'DIRECT',
      name: null,
      directKey,
      createdById: userAId,
      createdAt: now,
      updatedAt: now,
      members: [
        { id: randomUUID(), chatId, userId: userAId, role: 'MEMBER', joinedAt: now },
        { id: randomUUID(), chatId, userId: userBId, role: 'MEMBER', joinedAt: now },
      ],
    };

    this.chats.set(chatId, chat);
    this.directKeyIndex.set(directKey, chatId);
    return Promise.resolve({ chat, created: true });
  }

  createGroupChat(input: CreateGroupChatRecordInput): Promise<ChatEntity> {
    const chatId = randomUUID();
    const now = new Date();
    const uniqueOthers = Array.from(
      new Set(input.memberIds.filter((id) => id !== input.creatorId)),
    );
    const chat: ChatEntity = {
      id: chatId,
      type: 'GROUP',
      name: input.name,
      directKey: null,
      createdById: input.creatorId,
      createdAt: now,
      updatedAt: now,
      members: [
        {
          id: randomUUID(),
          chatId,
          userId: input.creatorId,
          role: 'OWNER',
          joinedAt: now,
        },
        ...uniqueOthers.map((userId) => ({
          id: randomUUID(),
          chatId,
          userId,
          role: 'MEMBER' as const,
          joinedAt: now,
        })),
      ],
    };
    this.chats.set(chatId, chat);
    return Promise.resolve(chat);
  }

  findById(chatId: string): Promise<ChatEntity | null> {
    return Promise.resolve(this.chats.get(chatId) ?? null);
  }

  findUserChats(userId: string): Promise<readonly ChatEntity[]> {
    const matches = Array.from(this.chats.values())
      .filter((chat) => chat.members.some((m) => m.userId === userId))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return Promise.resolve(matches);
  }

  isMember(chatId: string, userId: string): Promise<boolean> {
    const chat = this.chats.get(chatId);
    return Promise.resolve(
      chat !== undefined && chat.members.some((m) => m.userId === userId),
    );
  }

  getMemberRole(chatId: string, userId: string): Promise<ChatMemberRole | null> {
    const chat = this.chats.get(chatId);
    const member = chat?.members.find((m) => m.userId === userId);
    return Promise.resolve(member?.role ?? null);
  }

  addMember(
    chatId: string,
    userId: string,
    role: ChatMemberRole,
  ): Promise<ChatEntity> {
    const chat = this.chats.get(chatId);
    if (chat === undefined) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.CHAT_NOT_FOUND,
          'Chat not found',
        ),
      );
    }
    if (chat.members.some((m) => m.userId === userId)) {
      return Promise.reject(
        new DomainException(
          HttpStatus.CONFLICT,
          ErrorCode.CONFLICT,
          'Already a member',
        ),
      );
    }
    const updated: ChatEntity = {
      ...chat,
      members: [
        ...chat.members,
        { id: randomUUID(), chatId, userId, role, joinedAt: new Date() },
      ],
    };
    this.chats.set(chatId, updated);
    return Promise.resolve(updated);
  }

  removeMember(chatId: string, userId: string): Promise<ChatEntity> {
    const chat = this.chats.get(chatId);
    if (chat === undefined) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.CHAT_NOT_FOUND,
          'Chat not found',
        ),
      );
    }
    const updated: ChatEntity = {
      ...chat,
      members: chat.members.filter((m) => m.userId !== userId),
    };
    this.chats.set(chatId, updated);
    return Promise.resolve(updated);
  }

  touchUpdatedAt(chatId: string): Promise<void> {
    const chat = this.chats.get(chatId);
    if (chat !== undefined) {
      this.chats.set(chatId, { ...chat, updatedAt: new Date() });
    }
    return Promise.resolve();
  }
}

class InMemoryMessageRepository implements MessageRepository {
  private readonly messagesByChat = new Map<string, MessageEntity[]>();
  private readonly lastSeenByChat = new Map<string, Map<string, LastSeenEntity>>();
  private tick = 1_700_000_000_000;

  private nextDate(): Date {
    this.tick += 10;
    return new Date(this.tick);
  }

  createMessage(input: CreateMessageInput): Promise<MessageEntity> {
    const now = this.nextDate();
    const message: MessageEntity = {
      messageId: randomUUID(),
      chatId: input.chatId,
      senderId: input.senderId,
      text: input.text,
      status: 'ACTIVE',
      readBy: { [input.senderId]: now },
      createdAt: now,
      updatedAt: now,
      editedAt: null,
      deletedAt: null,
    };
    const list = this.messagesByChat.get(input.chatId) ?? [];
    list.push(message);
    this.messagesByChat.set(input.chatId, list);
    return Promise.resolve(message);
  }

  getMessages(
    chatId: string,
    options: GetMessagesOptions,
  ): Promise<GetMessagesResult> {
    const all = [...(this.messagesByChat.get(chatId) ?? [])].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );

    let endIndex = all.length;
    if (options.cursor !== undefined) {
      const idx = all.findIndex((m) => m.messageId === options.cursor);
      if (idx === -1) {
        return Promise.reject(
          new DomainException(
            HttpStatus.BAD_REQUEST,
            ErrorCode.VALIDATION_ERROR,
            'Invalid cursor',
          ),
        );
      }
      endIndex = idx;
    }

    const startIndex = Math.max(0, endIndex - options.limit);
    const slice = all.slice(startIndex, endIndex);
    const hasMore = startIndex > 0;
    const oldest = slice[0];

    return Promise.resolve({
      messages: slice,
      nextCursor: hasMore && oldest !== undefined ? oldest.messageId : null,
    });
  }

  markMessageRead(input: MarkMessageReadInput): Promise<MarkMessageReadResult> {
    const list = this.messagesByChat.get(input.chatId) ?? [];
    const idx = list.findIndex((m) => m.messageId === input.messageId);
    if (idx === -1) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          'Message not found',
        ),
      );
    }

    const existing = list[idx];
    if (existing === undefined) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          'Message not found',
        ),
      );
    }

    const alreadyRead = existing.readBy[input.userId];
    if (alreadyRead !== undefined) {
      return Promise.resolve({
        chatId: input.chatId,
        messageId: input.messageId,
        userId: input.userId,
        readAt: alreadyRead,
      });
    }

    const readAt = this.nextDate();
    list[idx] = {
      ...existing,
      readBy: { ...existing.readBy, [input.userId]: readAt },
      updatedAt: readAt,
    };

    return Promise.resolve({
      chatId: input.chatId,
      messageId: input.messageId,
      userId: input.userId,
      readAt,
    });
  }

  updateLastSeen(input: UpdateLastSeenInput): Promise<LastSeenEntity> {
    const list = this.messagesByChat.get(input.chatId) ?? [];
    const target = list.find((m) => m.messageId === input.messageId);
    if (target === undefined) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          'Message not found',
        ),
      );
    }

    const chatLastSeen =
      this.lastSeenByChat.get(input.chatId) ??
      new Map<string, LastSeenEntity>();
    this.lastSeenByChat.set(input.chatId, chatLastSeen);

    const current = chatLastSeen.get(input.userId);
    if (
      current !== undefined &&
      target.createdAt.getTime() < current.lastSeenMessageCreatedAt.getTime()
    ) {
      return Promise.resolve(current);
    }

    const updated: LastSeenEntity = {
      chatId: input.chatId,
      userId: input.userId,
      lastSeenMessageId: input.messageId,
      lastSeenMessageCreatedAt: target.createdAt,
      updatedAt: this.nextDate(),
    };
    chatLastSeen.set(input.userId, updated);
    return Promise.resolve(updated);
  }

  editMessage(input: EditMessageInput): Promise<MessageEntity> {
    const list = this.messagesByChat.get(input.chatId) ?? [];
    const idx = list.findIndex((m) => m.messageId === input.messageId);
    const existing = idx !== -1 ? list[idx] : undefined;
    if (existing === undefined) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          'Message not found',
        ),
      );
    }
    if (existing.senderId !== input.senderId) {
      return Promise.reject(
        new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCode.INSUFFICIENT_PERMISSIONS,
          'Only sender can edit',
        ),
      );
    }
    if (existing.status === 'DELETED') {
      return Promise.reject(
        new DomainException(
          HttpStatus.CONFLICT,
          ErrorCode.MESSAGE_ALREADY_DELETED,
          'Already deleted',
        ),
      );
    }

    const now = this.nextDate();
    const updated: MessageEntity = {
      ...existing,
      text: input.text,
      status: 'EDITED',
      editedAt: now,
      updatedAt: now,
    };
    list[idx] = updated;
    return Promise.resolve(updated);
  }

  softDeleteMessage(input: SoftDeleteMessageInput): Promise<MessageEntity> {
    const list = this.messagesByChat.get(input.chatId) ?? [];
    const idx = list.findIndex((m) => m.messageId === input.messageId);
    const existing = idx !== -1 ? list[idx] : undefined;
    if (existing === undefined) {
      return Promise.reject(
        new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCode.MESSAGE_NOT_FOUND,
          'Message not found',
        ),
      );
    }
    if (existing.senderId !== input.senderId) {
      return Promise.reject(
        new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCode.INSUFFICIENT_PERMISSIONS,
          'Only sender can delete',
        ),
      );
    }
    const now = this.nextDate();
    const deleted: MessageEntity = {
      ...existing,
      text: '',
      status: 'DELETED',
      deletedAt: now,
      updatedAt: now,
    };
    list[idx] = deleted;
    return Promise.resolve(deleted);
  }
}

interface CreatedUserBody {
  id: string;
}

interface CreatedChatBody {
  chatId: string;
  isNew?: boolean;
  memberIds: string[];
}

interface SentMessageBody {
  messageId: string;
  text: string;
  status: string;
  readBy: Record<string, string>;
}

interface GetMessagesBody {
  count: number;
  messages: SentMessageBody[];
  nextCursor: string | null;
}

interface LastSeenBody {
  lastSeenMessageId: string;
}

interface UserChatsBody {
  userId: string;
  chats: CreatedChatBody[];
}

describe('Chat Backend End-to-End Flow', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        UsersController,
        ChatController,
        UserChatsController,
        MessagesController,
      ],
      providers: [
        UsersService,
        ChatsService,
        MessagesService,
        { provide: USER_REPOSITORY, useClass: InMemoryUserRepository },
        { provide: CHAT_REPOSITORY, useClass: InMemoryChatRepository },
        { provide: MESSAGE_REPOSITORY, useClass: InMemoryMessageRepository },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: false },
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new CorrelationIdInterceptor());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('executes full 1:1 chat, messaging, read receipts, monotonic lastSeen, group chat, and edit/delete lifecycle', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    // 1. Create 3 users
    const aliceRes = await request(server)
      .post('/users')
      .send({ email: 'alice@fintech.io', displayName: 'Alice' })
      .expect(201);
    const aliceId = (aliceRes.body as CreatedUserBody).id;

    const bobRes = await request(server)
      .post('/users')
      .send({ email: 'bob@fintech.io', displayName: 'Bob' })
      .expect(201);
    const bobId = (bobRes.body as CreatedUserBody).id;

    const charlieRes = await request(server)
      .post('/users')
      .send({ email: 'charlie@fintech.io', displayName: 'Charlie' })
      .expect(201);
    const charlieId = (charlieRes.body as CreatedUserBody).id;

    // 2. Create 1:1 chat (201), then call again in reverse order (200 idempotent)
    const chatRes1 = await request(server)
      .post('/chat/create')
      .send({ userAId: aliceId, userBId: bobId })
      .expect(201);
    const chatBody1 = chatRes1.body as CreatedChatBody;
    expect(chatBody1.isNew).toBe(true);

    const chatRes2 = await request(server)
      .post('/chat/create')
      .send({ userAId: bobId, userBId: aliceId })
      .expect(200);
    const chatBody2 = chatRes2.body as CreatedChatBody;
    expect(chatBody2.chatId).toBe(chatBody1.chatId);
    expect(chatBody2.isNew).toBe(false);

    const chatId = chatBody1.chatId;

    // 3. Reject non-member sending a message
    await request(server)
      .post(`/chat/${chatId}/message/send`)
      .send({ senderId: charlieId, text: 'Unauthorized intrusion' })
      .expect(403);

    // 4. Send 3 ordered messages
    const m1 = (
      await request(server)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: aliceId, text: 'First message' })
        .expect(201)
    ).body as SentMessageBody;

    const m2 = (
      await request(server)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: bobId, text: 'Second message' })
        .expect(201)
    ).body as SentMessageBody;

    const m3 = (
      await request(server)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: aliceId, text: 'Third message' })
        .expect(201)
    ).body as SentMessageBody;

    // 5. Fetch messages ordered chronologically + pagination check
    const page1 = (
      await request(server)
        .get(`/chat/${chatId}/messages?limit=2`)
        .expect(200)
    ).body as GetMessagesBody;
    expect(page1.count).toBe(2);
    expect(page1.messages.map((m) => m.messageId)).toEqual([
      m2.messageId,
      m3.messageId,
    ]);
    expect(page1.nextCursor).toBe(m2.messageId);

    const page2 = (
      await request(server)
        .get(`/chat/${chatId}/messages?limit=2&cursor=${page1.nextCursor ?? ''}`)
        .expect(200)
    ).body as GetMessagesBody;
    expect(page2.messages.map((m) => m.messageId)).toEqual([m1.messageId]);
    expect(page2.nextCursor).toBeNull();

    // 6. Mark message read
    await request(server)
      .post(`/chat/${chatId}/message/${m1.messageId}/read`)
      .send({ userId: bobId })
      .expect(200);

    const afterRead = (
      await request(server)
        .get(`/chat/${chatId}/messages?limit=50`)
        .expect(200)
    ).body as GetMessagesBody;
    const fetchedM1 = afterRead.messages.find(
      (m) => m.messageId === m1.messageId,
    );
    expect(fetchedM1?.readBy[bobId]).toBeDefined();

    // 7. Monotonic lastSeen (advance to m3, then attempt rollback to m1 -> stays at m3)
    const ls1 = (
      await request(server)
        .post(`/chat/${chatId}/lastseen`)
        .send({ userId: bobId, messageId: m3.messageId })
        .expect(200)
    ).body as LastSeenBody;
    expect(ls1.lastSeenMessageId).toBe(m3.messageId);

    const lsRollback = (
      await request(server)
        .post(`/chat/${chatId}/lastseen`)
        .send({ userId: bobId, messageId: m1.messageId })
        .expect(200)
    ).body as LastSeenBody;
    expect(lsRollback.lastSeenMessageId).toBe(m3.messageId);

    // 8. Edit & Soft-Delete Bonus
    const edited = (
      await request(server)
        .patch(`/chat/${chatId}/message/${m1.messageId}`)
        .send({ senderId: aliceId, text: 'Edited first message' })
        .expect(200)
    ).body as SentMessageBody;
    expect(edited.status).toBe('EDITED');
    expect(edited.text).toBe('Edited first message');

    const deleted = (
      await request(server)
        .delete(`/chat/${chatId}/message/${m1.messageId}`)
        .send({ senderId: aliceId })
        .expect(200)
    ).body as SentMessageBody;
    expect(deleted.status).toBe('DELETED');
    expect(deleted.text).toBe('');

    // 9. List user chats
    const aliceChats = (
      await request(server)
        .get(`/user/${aliceId}/chats`)
        .expect(200)
    ).body as UserChatsBody;
    expect(aliceChats.chats.length).toBe(1);
    expect(aliceChats.chats[0]?.memberIds).toContain(bobId);

    // 10. Bonus: Group chat create + add/remove member
    const groupRes = await request(server)
      .post('/chat/group')
      .send({
        name: 'Risk & Compliance',
        creatorId: aliceId,
        memberIds: [bobId],
      })
      .expect(201);
    const groupId = (groupRes.body as CreatedChatBody).chatId;

    const addedRes = await request(server)
      .post(`/chat/${groupId}/members`)
      .send({ actorId: aliceId, userId: charlieId })
      .expect(200);
    expect((addedRes.body as CreatedChatBody).memberIds).toContain(charlieId);

    const removedRes = await request(server)
      .delete(`/chat/${groupId}/members/${charlieId}`)
      .send({ actorId: aliceId })
      .expect(200);
    expect((removedRes.body as CreatedChatBody).memberIds).not.toContain(
      charlieId,
    );
  });
});
