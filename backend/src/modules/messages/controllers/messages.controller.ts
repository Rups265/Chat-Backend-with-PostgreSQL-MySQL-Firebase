import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { NonEmptyIdPipe } from '../../../common/pipes/non-empty-id.pipe';
import {
  DeleteMessageDto,
  EditMessageDto,
} from '../dto/edit-delete-message.dto';
import { GetMessagesQueryDto } from '../dto/get-messages-query.dto';
import { MarkMessageReadDto } from '../dto/mark-message-read.dto';
import {
  GetMessagesResponseDto,
  MarkMessageReadResponseDto,
  MessageResponseDto,
  UpdateLastSeenResponseDto,
} from '../dto/message-response.dto';
import { SendMessageDto } from '../dto/send-message.dto';
import { UpdateLastSeenDto } from '../dto/update-last-seen.dto';
import { MessagesService } from '../services/messages.service';

@ApiTags('Messages')
@Controller('chat/:chatId')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post('message/send')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send a message to a chat (stored in Firestore)' })
  @ApiResponse({ status: 201, type: MessageResponseDto })
  async sendMessage(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Body() dto: SendMessageDto,
  ): Promise<MessageResponseDto> {
    const message = await this.messagesService.sendMessage(chatId, dto);
    return MessageResponseDto.fromEntity(message);
  }

  @Get('messages')
  @ApiOperation({
    summary: 'Get messages for a chat ordered chronologically by timestamp',
  })
  @ApiResponse({ status: 200, type: GetMessagesResponseDto })
  async getMessages(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Query() query: GetMessagesQueryDto,
  ): Promise<GetMessagesResponseDto> {
    const result = await this.messagesService.getMessages(chatId, query);
    return new GetMessagesResponseDto(
      chatId,
      result.messages,
      result.nextCursor,
    );
  }

  @Post('message/:messageId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark a specific message as read by a user' })
  @ApiResponse({ status: 200, type: MarkMessageReadResponseDto })
  async markMessageRead(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('messageId', NonEmptyIdPipe) messageId: string,
    @Body() dto: MarkMessageReadDto,
  ): Promise<MarkMessageReadResponseDto> {
    const result = await this.messagesService.markMessageRead(
      chatId,
      messageId,
      dto,
    );
    return new MarkMessageReadResponseDto(result);
  }

  @Post('lastseen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update monotonic last seen message pointer for a user in a chat',
  })
  @ApiResponse({ status: 200, type: UpdateLastSeenResponseDto })
  async updateLastSeen(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Body() dto: UpdateLastSeenDto,
  ): Promise<UpdateLastSeenResponseDto> {
    const lastSeen = await this.messagesService.updateLastSeen(chatId, dto);
    return new UpdateLastSeenResponseDto(lastSeen);
  }

  @Patch('message/:messageId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Edit a message sent by the user (Bonus)' })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async editMessage(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('messageId', NonEmptyIdPipe) messageId: string,
    @Body() dto: EditMessageDto,
  ): Promise<MessageResponseDto> {
    const updated = await this.messagesService.editMessage(
      chatId,
      messageId,
      dto,
    );
    return MessageResponseDto.fromEntity(updated);
  }

  @Delete('message/:messageId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft-delete a message sent by the user (Bonus)' })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async softDeleteMessage(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('messageId', NonEmptyIdPipe) messageId: string,
    @Body() dto: DeleteMessageDto,
  ): Promise<MessageResponseDto> {
    const deleted = await this.messagesService.softDeleteMessage(
      chatId,
      messageId,
      dto,
    );
    return MessageResponseDto.fromEntity(deleted);
  }
}
