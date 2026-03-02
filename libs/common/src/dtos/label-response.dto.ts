import { Expose } from 'class-transformer';

export class LabelResponseDto {
  @Expose()
  id: string;
  @Expose()
  x: number;
  @Expose()
  y: number;
  @Expose()
  height: number;
  @Expose()
  width: number;
  @Expose()
  rotation: number;
  @Expose()
  rectanglelabels: string[];
}