import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserChatsResponseDto } from '../dto/chat-response.dto';
import { ChatsService } from '../services/chats.service';

@ApiTags('Chats')
@Controller('user')
export class UserChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @Get(':userId/chats')
  @ApiOperation({
    summary: 'List all chats for a user along with member IDs',
  })
  @ApiResponse({ status: 200, type: UserChatsResponseDto })
  @ApiResponse({ status: 404, description: 'User not found' })
  async listUserChats(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
  ): Promise<UserChatsResponseDto> {
    const chats = await this.chatsService.listUserChats(userId);
    return new UserChatsResponseDto(userId, chats);
  }
}
