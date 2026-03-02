import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IStorageService } from './storage.interface';
import { AWSService } from '../aws/aws.service';

export const STORAGE_SERVICE = 'STORAGE_SERVICE';

export const StorageProvider: Provider = {
  provide: STORAGE_SERVICE,
  useFactory: (
    configService: ConfigService,
    awsService: AWSService,
  ): IStorageService => {
    const storageType = configService.get<string>('STORAGE_TYPE', 'AWS');

    switch (storageType.toUpperCase()) {
      case 'AWS':
        return awsService;
      default:
        return awsService;
    }
  },
  inject: [ConfigService, AWSService],
}; 