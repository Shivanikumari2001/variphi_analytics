
import { Expose, Type } from 'class-transformer';


export class ProfileResponseDto {
  @Expose()
  username: string;
  @Expose()
  email: string;
  @Expose()
  image: string;
  @Expose()
  roles: string;
  @Expose()
  contact:string
  @Expose()
  captured: number;
  @Expose()
  approved: number;
  @Expose()
  rejected:number
  @Expose()
  performance_category:string


}