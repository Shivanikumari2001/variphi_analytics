import { Type } from 'class-transformer';
import { IsString, IsNotEmpty, IsArray } from 'class-validator';

export class UpdateImageDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  legal_name: string;

  @IsString()
  @IsNotEmpty()
  state: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  pin_code: string;

  @IsString()
  @IsNotEmpty()
  street_address: string;

  @IsArray()
  @IsNotEmpty()
  locations: string[];

  @IsString()
  @IsNotEmpty()
  country_id: string;
}
