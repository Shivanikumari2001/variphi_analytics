
import { Expose, Type } from 'class-transformer';
import { CountryResponseDto } from './country-response.dto';
import { WorkSlotResponseDto } from './work-slot-response.dto';
import { Status } from '@prisma/client';

export class UserResponseDto {
  @Expose()
  id: string;
  @Expose()
  username: string;
  @Expose()
  email: string;
  @Expose()
  token: string;
  @Expose()
  roles: string;
  @Expose()
  contact:string
  @Expose()
  status:Status
  @Expose()
  remark:string
  @Expose()
  creator_id:string

  @Expose()
  @Type(()=>CountryResponseDto)
  country: CountryResponseDto
  // @Expose()
  // @Type(()=>WorkSlotResponseDto)
  // work_slot: WorkSlotResponseDto
}
