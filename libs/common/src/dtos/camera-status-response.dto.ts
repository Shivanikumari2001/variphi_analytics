import { Expose } from 'class-transformer';

export class CameraStatusItemDto {
  @Expose()
  id: string;

  @Expose()
  camera_id: string;

  @Expose()
  client_id: string;

  @Expose()
  location_id: string;

  @Expose()
  location_name: string;

  @Expose()
  camera_status: string | number;

  @Expose()
  name: string;

  @Expose()
  timestamp: string;
}
