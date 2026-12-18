import { Inject, Injectable } from '@nestjs/common';
import { ChatsService } from '../../chats/services/chats.service';
import {
  type DeleteMessageDto,
  type EditMessageDto,
} from '../dto/edit-delete-message.dto';
import { type GetMessagesQueryDto } from '../dto/get-messages-query.dto';
import { type MarkMessageReadDto } from '../dto/mark-message-read.dto';
import { type SendMessageDto } from '../dto/send-message.dto';
import { type UpdateLastSeenDto } from '../dto/update-last-seen.dto';
import { type LastSeenEntity } from '../entities/last-seen.entity';
import { type MessageEntity } from '../entities/message.entity';
import {
  type GetMessagesResult,
  type MarkMessageReadResult,
  MESSAGE_REPOSITORY,
  type MessageRepository,
} from '../repositories/message.repository.interface';

@Injectable()
export class MessagesService {
  constructor(
    @Inject(MESSAGE_REPOSITORY)
    private readonly messageRepository: MessageRepository,
    private readonly chatsService: ChatsService,
  ) {}

  async sendMessage(
    chatId: string,
    dto: SendMessageDto,
  ): Promise<MessageEntity> {
    await this.chatsService.assertChatMember(chatId, dto.senderId);

    const message = await this.messageRepository.createMessage({
      chatId,
      senderId: dto.senderId,
      text: dto.text,
    });

    await this.chatsService.touchChatUpdatedAt(chatId);
    return message;
  }

  async getMessages(
    chatId: string,
    query: GetMessagesQueryDto,
  ): Promise<GetMessagesResult> {
    await this.chatsService.assertChatExists(chatId);

    return this.messageRepository.getMessages(chatId, {
      limit: query.limit,
      ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
    });
  }

  async markMessageRead(
    chatId: string,
    messageId: string,
    dto: MarkMessageReadDto,
  ): Promise<MarkMessageReadResult> {
    await this.chatsService.assertChatMember(chatId, dto.userId);

    return this.messageRepository.markMessageRead({
      chatId,
      messageId,
      userId: dto.userId,
    });
  }

  async updateLastSeen(
    chatId: string,
    dto: UpdateLastSeenDto,
  ): Promise<LastSeenEntity> {
    await this.chatsService.assertChatMember(chatId, dto.userId);

    return this.messageRepository.updateLastSeen({
      chatId,
      userId: dto.userId,
      messageId: dto.messageId,
    });
  }

  async editMessage(
    chatId: string,
    messageId: string,
    dto: EditMessageDto,
  ): Promise<MessageEntity> {
    await this.chatsService.assertChatMember(chatId, dto.senderId);

    return this.messageRepository.editMessage({
      chatId,
      messageId,
      senderId: dto.senderId,
      text: dto.text,
    });
  }

  async softDeleteMessage(
    chatId: string,
    messageId: string,
    dto: DeleteMessageDto,
  ): Promise<MessageEntity> {
    await this.chatsService.assertChatMember(chatId, dto.senderId);

    return this.messageRepository.softDeleteMessage({
      chatId,
      messageId,
      senderId: dto.senderId,
    });
  }
}
