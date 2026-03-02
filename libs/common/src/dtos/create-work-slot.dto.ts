import { IsString, IsNotEmpty, IsBoolean, IsOptional } from 'class-validator';

export class CreateWorkSlotDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  start_time: string;

  @IsString()
  @IsNotEmpty()
  end_time: string;

  @IsOptional()
  @IsBoolean()
  is_available: boolean;
}
