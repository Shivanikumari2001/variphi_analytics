import { Expose } from 'class-transformer';

export class ApiKeyResponseDto {
  @Expose()
  id: string;
  @Expose()
  key: string;
  @Expose()
  secret: string;
  @Expose()
  name: string;
  @Expose()
  username: string;
  @Expose()
  email:string;
  @Expose()
  roles:string;
  @Expose()
  expire_at: Date;
  @Expose()
  is_active: Boolean;
  @Expose()
  token: string;
}