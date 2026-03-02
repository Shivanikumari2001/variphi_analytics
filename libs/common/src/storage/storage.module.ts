import { Module } from '@nestjs/common';
import { AWSModule } from '../aws/aws.module';
import { StorageProvider, STORAGE_SERVICE } from './storage.provider';

@Module({
  imports: [AWSModule],
  providers: [StorageProvider],
  exports: [STORAGE_SERVICE],
})
export class StorageModule { } 