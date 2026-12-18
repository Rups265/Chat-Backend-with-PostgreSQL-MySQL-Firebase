import { Module } from '@nestjs/common';
import { ChatsModule } from '../chats/chats.module';
import { MessagesController } from './controllers/messages.controller';
import { FirestoreMessageRepository } from './repositories/firestore-message.repository';
import { MESSAGE_REPOSITORY } from './repositories/message.repository.interface';
import { MessagesService } from './services/messages.service';

@Module({
  imports: [ChatsModule],
  controllers: [MessagesController],
  providers: [
    MessagesService,
    {
      provide: MESSAGE_REPOSITORY,
      useClass: FirestoreMessageRepository,
    },
  ],
  exports: [MessagesService],
})
export class MessagesModule {}
