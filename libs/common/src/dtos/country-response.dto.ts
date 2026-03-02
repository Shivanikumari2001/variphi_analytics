import { Expose } from 'class-transformer';

export class CountryResponseDto {
  @Expose()
  id:string;
  @Expose()
  name:string;
  @Expose()
  code:string;
  @Expose()
  phone_code:string;
  @Expose()
  currency:string;
  @Expose()
  flag:string;
  @Expose()
  currency_symbol:string;
}


