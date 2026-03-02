import { Status} from '@prisma/client';
import { Expose, Type } from 'class-transformer';
import { AuthResponseDto } from './auth-response.dto';
import { ClientResponseDto } from './client-response.dto';
import { SubCategoryResponseDto } from './sub-category-reponse.dto';
import { LocationResponseDto } from './location-response.dto';
import { UserResponseDto } from './user.response.dto';


export class CameraResponseDto {
  @Expose()
  id: string;
  @Expose()
  name: string;
  @Expose()
  rtmp_link : string;
  @Expose()
  preview_link: string;
  @Expose()
  hls_link: string;
  @Expose()
  dash_link: string;
  @Expose()
  rtsp_link: string;
  @Expose()
  streaming_key: string;
  @Expose()
  ip_address: string;
  @Expose()
  status: Status;
  @Expose()
  last_error: string;
  @Expose()
  last_error_time: Date;
  @Expose()
  chunk_size : number;
  @Expose()
  storage_time : number;
  @Expose()
  is_video_capture : boolean;
  @Expose()
  is_image_capture : boolean;
  @Expose()
  video_trim_time: number;
  @Expose()
  remark : string;
  @Expose()
  recording_length: number;
  // @Expose()
  // @Type(()=>AuthResponseDto)
  // created_by: AuthResponseDto;
  @Expose()
  @Type(()=>UserResponseDto)
  streaming_quality_controller: UserResponseDto;
  @Expose()
  @Type(()=>UserResponseDto)
  streaming_captain: UserResponseDto;
  @Expose()
  @Type(()=>ClientResponseDto)
  client: ClientResponseDto;
  @Expose()
  @Type(()=>SubCategoryResponseDto)
  sub_categories: SubCategoryResponseDto[];
  @Expose()
  @Type(()=>LocationResponseDto)
  location:LocationResponseDto

  @Expose()
  instruction_id: string
}
