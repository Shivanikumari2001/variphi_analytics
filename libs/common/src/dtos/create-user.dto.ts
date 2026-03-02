import { UserRole, Status, Settings } from '@prisma/client';
import {
  IsString,
  IsNotEmpty,
  IsArray,
  IsOptional,
  IsDateString,
  IsEnum,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  username: string;

  @IsString()
  @IsNotEmpty()
  contact: string;

  @IsString()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  remark: string;

  @IsOptional()
  @IsNotEmpty()
  country_id: string;

  @IsArray()
  roles: UserRole[];

  @IsArray()
  settings: Settings[];

  @IsOptional()
  @IsEnum(Status)
  status: Status;

  @IsString()
  @IsNotEmpty()
  password: string;

  @IsOptional()
  @IsNotEmpty()
  member_assigned_work_slot_id: string;

  @IsOptional()
  @IsNotEmpty()
  creator_id: string;
}
