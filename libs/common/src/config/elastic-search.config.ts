import { registerAs } from '@nestjs/config';

export const ELASTIC_SEARCH_CONFIG = registerAs('ELASTIC_SEARCH', () => {
  const config: any = {
    node: process.env.ELASTICSEARCH_NODE || 'http://localhost:9200',
    // node: process.env.ELASTICSEARCH_NODE || 'http://34.68.245.236:9200',
    requestTimeout: 60000, // 60 seconds timeout
    maxRetries: 3,
    pingTimeout: 10000, // 10 seconds for ping
    resurrectStrategy: 'ping',
  };

  // Only add auth if username and password are provided
  if (
    process.env.ELASTICSEARCH_USERNAME &&
    process.env.ELASTICSEARCH_PASSWORD
  ) {
    config.auth = {
      username: process.env.ELASTICSEARCH_USERNAME,
      password: process.env.ELASTICSEARCH_PASSWORD,
    };
  }

  return config;
});
