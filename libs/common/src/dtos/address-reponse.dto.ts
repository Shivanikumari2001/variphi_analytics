import { Expose, Type } from 'class-transformer';
import { CountryResponseDto } from './country-response.dto';


export class AddressResponseDto {
  @Expose()
  id: string;

  @Expose()
  state: string;

  @Expose()
  city: string;

  @Expose()
  pin_code: string;

  @Expose()
  street_address: string;

  @Expose()
  @Type(() => CountryResponseDto)
  country: CountryResponseDto;
}
