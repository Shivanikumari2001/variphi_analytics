
import { Settings } from '@prisma/client';
import { Expose } from 'class-transformer';

export class AuthResponseDto {
  @Expose()
  id: string;
  @Expose()
  username: string;
  @Expose()
  email: string;
  @Expose()
  settings: Settings[];
  @Expose()
  token: string;
  @Expose()
  roles: string;

}
