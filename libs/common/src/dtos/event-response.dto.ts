import { EventStatus, ResolutionStatus } from '@prisma/client';
import { Expose, Type } from 'class-transformer';
import { AnnotationResponseDto } from './annotation-response.dto';
import { RemarkResponseDto } from './remark-response.dto';
import { SubCategoryResponseDto } from './sub-category-reponse.dto';
import { PreEventResponseDto } from './pre-event-response.dto';
import { CameraResponseDto } from './camera-response.dto';


export class EventResponseDto {
  @Expose()
  id: string;

  @Expose()
  status: EventStatus;

  @Expose()
  description: string;

  @Expose()
  image_link: string;

  @Expose()
  capture_time: string;

  @Expose()
  @Type(() => RemarkResponseDto)
  client_remarks: RemarkResponseDto[]

  @Expose()
  @Type(() => AnnotationResponseDto)
  annotations: AnnotationResponseDto[];

  @Expose()
  @Type(() => SubCategoryResponseDto)
  sub_categories: SubCategoryResponseDto[];

  @Expose()
  resolution_status: ResolutionStatus;

  @Expose()
  @Type(() => PreEventResponseDto)
  pre_event_capture: PreEventResponseDto;

  @Expose()
  @Type(() => CameraResponseDto)
  camera_detail: CameraResponseDto;

  @Expose()
  es_updated: string;
}
