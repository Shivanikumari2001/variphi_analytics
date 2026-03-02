import { Transform } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  isBoolean,
  IsNumber,
  IsEnum
} from 'class-validator';
import { StreamingType } from '../enums';

export class CreatePreEventDto {
 
  @IsString()
  segment_uri : string;

  @IsBoolean()
  @Transform(({ value }) => {
    if (value === 'true') {
      return true;
    } else if (value === 'false') {
      return false;
    }else{
      return value
    } 
  })
  is_streaming: boolean;

  @IsString()
  @IsOptional()
  camera_detail_id: string;

  @IsString()
  @IsOptional()
  labelled_captain_id: string;

  @IsOptional()
  @IsEnum(StreamingType)
  streaming_type: StreamingType;

  @IsString()
  @IsOptional()
  video_detail_id: string;

  @IsString()
  @IsOptional()
  video_link: string;

  @IsString()
  @IsOptional()
  image_link: string;
}
