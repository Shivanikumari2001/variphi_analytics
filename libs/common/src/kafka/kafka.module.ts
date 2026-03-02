import { Module, Global } from '@nestjs/common';
import { ProducerService } from './producer.service';
import { ConsumerService } from './consumer.service';
import { ProducersService } from './producers.service';
import { VariphiEventsConsumer } from './variphi-events.consumer';


@Global()
@Module({
  providers: [ProducerService, ConsumerService, ProducersService, VariphiEventsConsumer],
  exports: [ProducerService, ConsumerService, ProducersService, VariphiEventsConsumer],
})
export class KafkaModule { }
