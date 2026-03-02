import { Expose, Type } from 'class-transformer';


export class LocationResponseDto {
  @Expose()
  id: string;
  @Expose()
  name: string;
}