import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { ChatController } from './controllers/chat.controller';
import { UserChatsController } from './controllers/user-chats.controller';
import { CHAT_REPOSITORY } from './repositories/chat.repository.interface';
import { PrismaChatRepository } from './repositories/prisma-chat.repository';
import { ChatsService } from './services/chats.service';

@Module({
  imports: [UsersModule],
  controllers: [ChatController, UserChatsController],
  providers: [
    ChatsService,
    {
      provide: CHAT_REPOSITORY,
      useClass: PrismaChatRepository,
    },
  ],
  exports: [ChatsService],
})
export class ChatsModule {}
