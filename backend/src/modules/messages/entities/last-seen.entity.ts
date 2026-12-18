export interface LastSeenEntity {
  readonly chatId: string;
  readonly userId: string;
  readonly lastSeenMessageId: string;
  readonly lastSeenMessageCreatedAt: Date;
  readonly updatedAt: Date;
}
