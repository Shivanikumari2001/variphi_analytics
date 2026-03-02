import { Status } from '@prisma/client';
import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdateVideoDto {
  @IsOptional()
  name: string;

  @IsOptional()
  description: string;

  @IsOptional()
  @IsEnum(Status)
  status: Status;

  @IsArray()
  @IsOptional()
  categories: [];

  @IsString()
  @IsOptional()
  location_id: string;

  @IsString()
  @IsOptional()
  remark: string;

  @IsOptional()
  @IsOptional()
  client_id: string;

  @IsString()
  @IsOptional()
  instruction_id:string
}
