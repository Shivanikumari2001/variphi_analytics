import { PartialType } from '@nestjs/swagger';
import { CreateWorkSlotDto } from './create-work-slot.dto';

export class UpdateWorkSlotDto extends PartialType(CreateWorkSlotDto) {}
