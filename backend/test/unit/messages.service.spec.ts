import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../../src/common/constants/error-codes';
import { DomainException } from '../../src/common/exceptions/domain.exception';
import { type ChatEntity } from '../../src/modules/chats/entities/chat.entity';
import { type ChatsService } from '../../src/modules/chats/services/chats.service';
import { GetMessagesQueryDto } from '../../src/modules/messages/dto/get-messages-query.dto';
import { MarkMessageReadDto } from '../../src/modules/messages/dto/mark-message-read.dto';
import { SendMessageDto } from '../../src/modules/messages/dto/send-message.dto';
import { UpdateLastSeenDto } from '../../src/modules/messages/dto/update-last-seen.dto';
import { type LastSeenEntity } from '../../src/modules/messages/entities/last-seen.entity';
import { type MessageEntity } from '../../src/modules/messages/entities/message.entity';
import { type MessageRepository } from '../../src/modules/messages/repositories/message.repository.interface';
import { MessagesService } from '../../src/modules/messages/services/messages.service';

const CHAT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function makeMessage(overrides: Partial<MessageEntity> = {}): MessageEntity {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    messageId: 'msg-1',
    chatId: CHAT_ID,
    senderId: USER_A,
    text: 'Hello',
    status: 'ACTIVE',
    readBy: { [USER_A]: now },
    createdAt: now,
    updatedAt: now,
    editedAt: null,
    deletedAt: null,
    ...overrides,
  };
}

function makeChat(): ChatEntity {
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
  };
}

describe('MessagesService', () => {
  let service: MessagesService;
  let messageRepo: jest.Mocked<MessageRepository>;
  let chatsService: jest.Mocked<
    Pick<
      ChatsService,
      'assertChatMember' | 'assertChatExists' | 'touchChatUpdatedAt'
    >
  >;

  beforeEach(() => {
    messageRepo = {
      createMessage: jest.fn(),
      getMessages: jest.fn(),
      markMessageRead: jest.fn(),
      updateLastSeen: jest.fn(),
      editMessage: jest.fn(),
      softDeleteMessage: jest.fn(),
    };

    chatsService = {
      assertChatMember: jest.fn(),
      assertChatExists: jest.fn(),
      touchChatUpdatedAt: jest.fn(),
    };

    service = new MessagesService(
      messageRepo,
      chatsService as unknown as ChatsService,
    );
  });

  it('sendMessage checks membership, persists message, and updates chat timestamp', async () => {
    const msg = makeMessage();
    chatsService.assertChatMember.mockResolvedValue(makeChat());
    messageRepo.createMessage.mockResolvedValue(msg);
    chatsService.touchChatUpdatedAt.mockResolvedValue();

    const result = await service.sendMessage(
      CHAT_ID,
      Object.assign(new SendMessageDto(), {
        senderId: USER_A,
        text: 'Hello',
      }),
    );

    expect(result).toEqual(msg);
    expect(chatsService.assertChatMember).toHaveBeenCalledWith(CHAT_ID, USER_A);
    expect(messageRepo.createMessage).toHaveBeenCalledWith({
      chatId: CHAT_ID,
      senderId: USER_A,
      text: 'Hello',
    });
    expect(chatsService.touchChatUpdatedAt).toHaveBeenCalledWith(CHAT_ID);
  });

  it('sendMessage does not write to Firestore if membership check fails', async () => {
    chatsService.assertChatMember.mockRejectedValue(
      new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCode.NOT_CHAT_MEMBER,
        'Not a member',
      ),
    );

    await expect(
      service.sendMessage(
        CHAT_ID,
        Object.assign(new SendMessageDto(), {
          senderId: USER_B,
          text: 'Hello',
        }),
      ),
    ).rejects.toThrow(DomainException);
    expect(messageRepo.createMessage).not.toHaveBeenCalled();
  });

  it('getMessages verifies chat existence and passes pagination options', async () => {
    const msg = makeMessage();
    chatsService.assertChatExists.mockResolvedValue(makeChat());
    messageRepo.getMessages.mockResolvedValue({
      messages: [msg],
      nextCursor: null,
    });

    const result = await service.getMessages(
      CHAT_ID,
      Object.assign(new GetMessagesQueryDto(), { limit: 50 }),
    );

    expect(result.messages).toEqual([msg]);
    expect(messageRepo.getMessages).toHaveBeenCalledWith(CHAT_ID, { limit: 50 });
  });

  it('markMessageRead verifies membership and delegates to repository', async () => {
    const readAt = new Date('2026-01-01T00:01:00.000Z');
    chatsService.assertChatMember.mockResolvedValue(makeChat());
    messageRepo.markMessageRead.mockResolvedValue({
      chatId: CHAT_ID,
      messageId: 'msg-1',
      userId: USER_B,
      readAt,
    });

    const result = await service.markMessageRead(
      CHAT_ID,
      'msg-1',
      Object.assign(new MarkMessageReadDto(), {
        userId: USER_B,
      }),
    );

    expect(result.readAt).toEqual(readAt);
  });

  it('updateLastSeen verifies membership and delegates to repository', async () => {
    const lastSeen: LastSeenEntity = {
      chatId: CHAT_ID,
      userId: USER_B,
      lastSeenMessageId: 'msg-1',
      lastSeenMessageCreatedAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:02:00.000Z'),
    };
    chatsService.assertChatMember.mockResolvedValue(makeChat());
    messageRepo.updateLastSeen.mockResolvedValue(lastSeen);

    const result = await service.updateLastSeen(
      CHAT_ID,
      Object.assign(new UpdateLastSeenDto(), {
        userId: USER_B,
        messageId: 'msg-1',
      }),
    );

    expect(result).toEqual(lastSeen);
  });
});
