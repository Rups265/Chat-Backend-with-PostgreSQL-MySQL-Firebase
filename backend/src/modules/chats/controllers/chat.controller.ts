import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
import {
  ChatSummaryDto,
  CreateDirectChatResponseDto,
} from '../dto/chat-response.dto';
import { CreateDirectChatDto } from '../dto/create-direct-chat.dto';
import { CreateGroupChatDto } from '../dto/create-group-chat.dto';
import {
  AddGroupMemberDto,
  RemoveGroupMemberDto,
} from '../dto/manage-group-member.dto';
import { ChatsService } from '../services/chats.service';

@ApiTags('Chats')
@Controller('chat')
export class ChatController {
  constructor(private readonly chatsService: ChatsService) {}

  @Post('create')
  @ApiOperation({
    summary: 'Create or retrieve an existing 1:1 chat between two users',
  })
  @ApiResponse({ status: 201, type: CreateDirectChatResponseDto })
  @ApiResponse({
    status: 200,
    type: CreateDirectChatResponseDto,
    description: 'Existing 1:1 chat returned idempotently',
  })
  async createOrGetDirectChat(
    @Body() dto: CreateDirectChatDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CreateDirectChatResponseDto> {
    const result = await this.chatsService.createOrGetDirectChat(dto);
    res.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return CreateDirectChatResponseDto.fromResult(result.chat, result.created);
  }

  @Post('group')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a group chat (Bonus)' })
  @ApiResponse({ status: 201, type: ChatSummaryDto })
  async createGroupChat(
    @Body() dto: CreateGroupChatDto,
  ): Promise<ChatSummaryDto> {
    const chat = await this.chatsService.createGroupChat(dto);
    return new ChatSummaryDto(chat);
  }

  @Post(':chatId/members')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add a member to a group chat (Bonus)' })
  @ApiResponse({ status: 200, type: ChatSummaryDto })
  async addGroupMember(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Body() dto: AddGroupMemberDto,
  ): Promise<ChatSummaryDto> {
    const chat = await this.chatsService.addGroupMember(chatId, dto);
    return new ChatSummaryDto(chat);
  }

  @Delete(':chatId/members/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a member from a group chat (Bonus)' })
  @ApiResponse({ status: 200, type: ChatSummaryDto })
  async removeGroupMember(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: RemoveGroupMemberDto,
  ): Promise<ChatSummaryDto> {
    const chat = await this.chatsService.removeGroupMember(
      chatId,
      userId,
      dto.actorId,
    );
    return new ChatSummaryDto(chat);
  }
}
