import { EventStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsNumber,
  IsEnum,
  ValidateNested,
} from 'class-validator';
import { CreateAnnotationDto } from './create-annotation.dto';


export class CreateEventDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAnnotationDto)
  annotations: CreateAnnotationDto[];

  @IsEnum(EventStatus)
  @IsNotEmpty()
  status: EventStatus;


  @IsOptional()
  @IsString()
  remark: string;

  @IsOptional()
  @IsNotEmpty()
  pre_event_capture_id: string;

  @IsOptional()
  @IsNotEmpty()
  image_id: string;
}
