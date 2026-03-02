import { IsString, IsNotEmpty, IsArray, IsOptional } from 'class-validator';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  color:string

  @IsArray()
  @IsNotEmpty()
  sub_categories: string[];
}
