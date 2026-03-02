import { Global, Module } from '@nestjs/common';
import { TrimingService } from './triming.service';
import { StorageModule } from '../storage';


@Global()
@Module({
  imports:[StorageModule],
  providers: [TrimingService],
  exports:[TrimingService]
})
export class TrimingModule {}
