import { Category } from '@prisma/client';
import { Expose, Type } from 'class-transformer';


export class SubCategoryResponseDto {
  @Expose()
  id: string;

  @Expose()
  name: string;


}
