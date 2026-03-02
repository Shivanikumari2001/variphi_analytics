import { IsString, IsNumber, IsUUID, IsOptional, IsArray, IsNotEmpty, ValidateNested, IsEmpty } from 'class-validator';
import { Type } from 'class-transformer';
import { LabelDto } from './create-label.dto';

export class CreateAnnotationDto {
  @IsNumber()
  @IsNotEmpty()
  image_rotation:number

  @IsString()
  @IsNotEmpty()
  color:string

  @IsString()
  @IsNotEmpty()
  from_name:string

  @IsString()
  @IsNotEmpty()
  to_name:string

  @IsString()
  @IsNotEmpty()
  origin:string

  @IsNumber()
  @IsNotEmpty()
  original_width:number

  @IsNumber()
  @IsNotEmpty()
  original_height:number

  @IsString()
  @IsNotEmpty()
  type:string

  @ValidateNested()
  @Type(() => LabelDto)
  value: LabelDto;

  @IsUUID()
  @IsOptional()
  event_capture_id?: string;
}
