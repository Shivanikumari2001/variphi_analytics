import { Expose, Type } from 'class-transformer';
import { ClientResponseDto } from './client-response.dto';


export class RemarkResponseDto {
  @Expose()
  id: string;
  @Expose()
  message: string;
  @Expose()
  @Type(() => ClientResponseDto)
  client : ClientResponseDto
  @Expose()
  es_updated: string;
}