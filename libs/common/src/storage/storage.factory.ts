import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IStorageService } from './storage.interface';
import { AWSService } from '../aws/aws.service';

@Injectable()
export class StorageFactory {
  constructor(
    private readonly configService: ConfigService,
    private readonly awsService: AWSService,
  ) { }

  getStorageService(): IStorageService {
    const storageType = this.configService.get<string>('STORAGE_TYPE', 'AWS');
    console.log('storageType', storageType);

    switch (storageType.toUpperCase()) {
      case 'AWS':
        return this.awsService;
      default:
        return this.awsService;
    }
  }
} 