import { IsString, IsNotEmpty, IsArray, IsOptional } from 'class-validator';

export class CreateDatasetDto {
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

  @IsArray()
  @IsOptional()
  image_captains: any;

  @IsArray()
  @IsOptional()
  image_quality_controllers: any;

  @IsString()
  @IsOptional()
  client_id: string; 

  @IsString()
  @IsOptional()
  instruction_id:string
}
