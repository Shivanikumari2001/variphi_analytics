import { Expose, Type } from 'class-transformer';
import { LabelResponseDto } from './label-response.dto';

export class AnnotationResponseDto {
  @Expose()
  id: string;
  @Expose()
  color: string;
  @Expose()
  image_rotation: number;
  @Expose()
  origin: string;
  @Expose()
  original_width: number;
  @Expose()
  original_height: number;
  @Expose()
  type: number;
  @Expose()
  from_name: string;
  @Expose()
  to_name: string;
  @Expose()
  @Type(() => LabelResponseDto)
  value: number;
}
