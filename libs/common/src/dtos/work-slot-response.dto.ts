import { Expose, Transform, Type } from 'class-transformer';
import { formatTimeToAMPM } from '../datetime-zone';

export class WorkSlotResponseDto {
  @Expose()
  name: string;
  @Expose()
  id: string;
  @Transform(({ value }) => formatTimeToAMPM(value), { toClassOnly: true })
  @Expose()
  start_time: string;
  @Transform(({ value }) => formatTimeToAMPM(value), { toClassOnly: true })
  @Expose()
  end_time: string;
  @Expose()
  is_available: string;
}

