import { Expose, Type } from 'class-transformer';

export class SafetyReportDto {
  @Expose()
  id: string;

  @Expose()
  client_id: string;

  @Expose()
  created_at: string;

  @Expose()
  updated_at: string;

  @Expose()
  type: string;

  @Expose()
  link: string;
}

export class PaginationDto {
  @Expose()
  current_page: number;

  @Expose()
  per_page: number;

  @Expose()
  total: number;

  @Expose()
  total_pages: number;

  @Expose()
  from: number;

  @Expose()
  to: number;
}

export class SafetyReportsResponseDto {
  @Expose()
  @Type(() => SafetyReportDto)
  data: SafetyReportDto[];

  @Expose()
  @Type(() => PaginationDto)
  pagination: PaginationDto;
}
