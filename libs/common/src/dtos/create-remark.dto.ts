import {
    IsString,
    IsNotEmpty
  } from 'class-validator';
  
  export class CreateRemarkDto {
    @IsString()
    @IsNotEmpty()
    message: string;

    @IsString()
    @IsNotEmpty()
    event_capture_id:string
  }
  