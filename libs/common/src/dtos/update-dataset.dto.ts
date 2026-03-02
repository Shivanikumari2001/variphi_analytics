import { Type } from 'class-transformer';
import { IsString, IsNotEmpty, IsArray, IsOptional } from 'class-validator';

export class UpdateDatasetDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsOptional()
  @IsOptional()
  category_id : string;

  @IsArray()
  @IsOptional()
  sub_categories: [];

  @IsOptional()
  @IsOptional()
  client_id: string;

  @IsString()
  @IsOptional()
  instruction_id:string
}
