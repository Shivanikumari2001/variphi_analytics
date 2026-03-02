import { Global, Module } from '@nestjs/common';
import { UtilService } from './util.service';
import { JwtModule } from '@nestjs/jwt';
import { JwtConfigService } from '../jwt';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useClass: JwtConfigService,
    })
  ],
  providers: [UtilService],
  exports: [UtilService],
})
export class UtilModule {}
