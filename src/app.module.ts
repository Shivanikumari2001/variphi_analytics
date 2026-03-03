import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { KafkaConsumersModule } from './kafka/kafka-consumers.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), KafkaConsumersModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
