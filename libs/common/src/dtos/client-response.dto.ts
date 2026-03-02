import { Expose, Type } from 'class-transformer';
import { LocationResponseDto } from './location-response.dto';
import { CountryResponseDto } from './country-response.dto';
import { ClientRole, ReportFrequency, Status } from '@prisma/client';
import { AddressResponseDto } from './address-reponse.dto';
import { CameraResponseDto } from './camera-response.dto';

export class ClientResponseDto {
  @Expose()
  id: string;

  @Expose()
  full_name: string;

  @Expose()
  company_name: string;


  @Expose()
  designation: string;

  @Expose()
  roles: ClientRole[];

  @Expose()
  email: ClientRole[];

  @Expose()
  contact: ClientRole[];

  @Expose()
  status: Status

  @Expose()
  creator_id: string;

  @Expose()
  owner_id: string;

  @Expose()
  department: string;

  @Expose()
  report_frequency: ReportFrequency[];

  @Expose()
  @Type(() => AddressResponseDto)
  address: AddressResponseDto;

  @Expose()
  @Type(() => CameraResponseDto)
  viewer_camera_details: CameraResponseDto[];

  @Expose()
  @Type(() => CameraResponseDto)
  admin_camera_details: CameraResponseDto[];

  @Expose()
  @Type(() => LocationResponseDto)
  locations: LocationResponseDto;

  @Expose()
  level: number;
}
