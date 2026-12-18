export type ChatType = 'DIRECT' | 'GROUP';

export type ChatMemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface ChatMemberEntity {
  readonly id: string;
  readonly chatId: string;
  readonly userId: string;
  readonly role: ChatMemberRole;
  readonly joinedAt: Date;
}

export interface ChatEntity {
  readonly id: string;
  readonly type: ChatType;
  readonly name: string | null;
  readonly directKey: string | null;
  readonly createdById: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly members: readonly ChatMemberEntity[];
}
