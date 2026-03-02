import { Expose, Type } from 'class-transformer';
import { CameraResponseDto } from './camera-response.dto';


export class PreEventResponseDto {
  @Expose()
  id: string;

  @Expose()
  image_link: string;

  @Expose()
  video_link: string;

  @Expose()
  segment_uri: string;

  @Expose()
  is_streaming: boolean;

  @Expose()
  labelled:boolean;

  @Expose()
  labelled_captain_id:string

  @Expose()
  instruction_link: string

  @Expose()
  camera_detail_id:string

  // @Expose()
  // @Type(()=>CameraResponseDto)
  // camera_detail: CameraResponseDto;
}
