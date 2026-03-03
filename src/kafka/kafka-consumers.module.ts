import { Module } from '@nestjs/common';
import { KafkaModule } from '../../libs/common/src/kafka';
import { VariphiEventsConsumer } from './variphi-events.consumer';

@Module({
  imports: [KafkaModule],
  providers: [VariphiEventsConsumer],
})
export class KafkaConsumersModule {}
