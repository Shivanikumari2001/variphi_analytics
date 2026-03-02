import { Expose } from 'class-transformer';

export class RecordingResponseDto {
  @Expose()
  id: string;
  @Expose()
  camera_name: string;
  @Expose()
  streaming_key: string;
  @Expose()
  url: string;
  @Expose()
  length: number;
  @Expose()
  saving_timestamp: Date;
}
