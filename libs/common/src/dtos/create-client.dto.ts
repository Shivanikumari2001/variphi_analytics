import { ClientRole, ReportFrequency } from '@prisma/client';
import { IsString, IsNotEmpty, IsArray, IsEnum, IsOptional, IsBoolean, IsNumber } from 'class-validator';

export class CreateClientDto {
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @IsNumber()
  @IsOptional()
  level?: number;


  @IsString()
  @IsOptional()
  company_name: string;

  @IsArray()
  @IsNotEmpty()
  roles: ClientRole[];

  @IsString()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsOptional()
  password: string;

  @IsArray()
  @IsEnum(ReportFrequency, { each: true })
  @IsOptional()
  report_frequency: ReportFrequency[];

  @IsString()
  @IsNotEmpty()
  contact: string;

  @IsString()
  @IsNotEmpty()
  designation: string;

  @IsString()
  @IsNotEmpty()
  department: string;

  @IsArray()
  @IsOptional()
  admin_camera_details: string[];

  @IsArray()
  @IsOptional()
  viewer_camera_details: string[];
}
