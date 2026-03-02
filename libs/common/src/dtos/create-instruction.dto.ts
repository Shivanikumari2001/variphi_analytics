import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateInstructionDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsNotEmpty()
  creator_id:string
}
