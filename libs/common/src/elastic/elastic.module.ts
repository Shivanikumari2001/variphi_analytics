import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ElasticsearchModule } from '@nestjs/elasticsearch';
import { ELASTIC_SEARCH_CONFIG } from '../config/elastic-search.config';
import { ElasticService } from './elastic.service';
import { StorageModule } from '../storage';

const elasticsearchModule = ElasticsearchModule.registerAsync({
  imports: [ConfigModule],
  useFactory: async (configService: ConfigService) => ({
    ...configService.get('ELASTIC_SEARCH'),
  }),
  inject: [ConfigService],
});

@Global()
@Module({
  imports: [
    ConfigModule.forFeature(ELASTIC_SEARCH_CONFIG),
    elasticsearchModule,
    StorageModule,
  ],
  providers: [ElasticService],
  exports: [ElasticService, elasticsearchModule],
})
export class ElasticModule {}
