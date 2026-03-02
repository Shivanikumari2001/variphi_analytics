import {  Status } from '@prisma/client';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsNumber,
  IsBoolean,
  IsEnum,
  IsDateString,
} from 'class-validator';

export class CreateCameraDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  client_id: string;

  @IsString()
  @IsNotEmpty()
  ip_address: string;

  @IsString()
  @IsNotEmpty()
  location_id: string;

  @IsString()
  @IsNotEmpty()
  streaming_key: string;

  @IsEnum(Status)
  @IsNotEmpty()
  status: Status;

  @IsString()
  @IsOptional()
  last_error: string;

  @IsDateString()
  @IsOptional()
  last_error_time: Date;

  @IsNumber()
  @IsNotEmpty()
  storage_chunk_size: number;

  @IsNumber()
  @IsNotEmpty()
  storage_time: number;

  @IsNumber()
  @IsNotEmpty()
  recording_length: number;

  @IsBoolean()
  @IsNotEmpty()
  is_video_capture: boolean;

  @IsNumber()
  @IsNotEmpty()
  video_trim_time: number;

  @IsArray()
  @IsOptional()
  categories: [];

  @IsString()
  @IsNotEmpty()
  remark: string;

  @IsString()
  @IsNotEmpty()
  streaming_captain_id: string;

  @IsString()
  @IsNotEmpty()
  streaming_quality_controller_id: string;

  @IsString()
  @IsOptional()
  instruction_id:string
}
