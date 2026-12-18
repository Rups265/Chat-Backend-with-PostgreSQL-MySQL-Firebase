import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AddGroupMemberDto {
  @ApiProperty({ format: 'uuid', description: 'Owner or Admin adding the user' })
  @IsUUID('4')
  actorId!: string;

  @ApiProperty({ format: 'uuid', description: 'User ID to add to the group' })
  @IsUUID('4')
  userId!: string;
}

export class RemoveGroupMemberDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Owner/Admin removing a member, or the member leaving themselves',
  })
  @IsUUID('4')
  actorId!: string;
}
