import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

const trimString = ({ value }: { readonly value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SendMessageDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  senderId!: string;

  @ApiProperty({ example: 'Wire transfer #4829 confirmed.' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  text!: string;
}
