import { ClientRole, ReportFrequency, Status } from '@prisma/client';
import { IsString, IsArray, IsEnum, IsOptional, IsNumber } from 'class-validator';
import { Transform } from 'class-transformer';

export class UpdateClientDto {
  @IsString()
  @IsOptional()
  full_name?: string;

  @IsString()
  @IsOptional()
  company_name?: string;

  @IsNumber()
  @IsOptional()
  level?: number;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return value;
      }
    }
    return Array.isArray(value) ? value : [value];
  })
  @IsArray()
  @IsEnum(ClientRole, { each: true })
  roles?: ClientRole[];

  @IsString()
  @IsOptional()
  email?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return value;
      }
    }
    return Array.isArray(value) ? value : [value];
  })
  @IsArray()
  @IsEnum(ReportFrequency, { each: true })
  report_frequency?: ReportFrequency[];

  @IsString()
  @IsOptional()
  contact?: string;

  @IsString()
  @IsOptional()
  password?: string;

  @IsString()
  @IsOptional()
  designation?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsEnum(Status)
  @IsOptional()
  status?: Status;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return value;
      }
    }
    return Array.isArray(value) ? value : [value];
  })
  @IsArray()
  viewer_camera_details?: string[];

  @IsString()
  @IsOptional()
  image?: string;
}
