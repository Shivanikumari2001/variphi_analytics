import { EventStatus, ResolutionStatus } from '@prisma/client';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsBoolean
} from 'class-validator';


export class UpdateEventDto {
  @IsEnum(ResolutionStatus)
  @IsNotEmpty()
  resolution_status: ResolutionStatus;  
}
