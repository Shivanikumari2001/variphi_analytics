import { Status } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateVideoDto {
  @IsOptional()
  name: string;

  @IsOptional()
  description: string;

  @IsOptional()
  @IsEnum(Status)
  status: Status;

  @IsString()
  @IsNotEmpty()
  preview_link: string;

  @IsString()
  @IsNotEmpty()
  access_link: string;

  @IsArray()
  @IsOptional()
  categories: [];

  @IsString()
  @IsOptional()
  location_id: string;

  @IsString()
  @IsOptional()
  remark: string;

  @IsString()
  @IsOptional()
  client_id: string;

  @IsString()
  @IsOptional()
  video_captain_id: string;

  @IsString()
  @IsOptional()
  video_quality_controller_id: string;

  @IsString()
  @IsOptional()
  instruction_id:string

  @IsString()
  @IsOptional()
  creator_id:string
}
