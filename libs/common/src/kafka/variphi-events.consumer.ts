import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConsumerService } from './consumer.service';

@Injectable()
export class VariphiEventsConsumer implements OnModuleInit {
    private readonly logger = new Logger(VariphiEventsConsumer.name);

    constructor(private readonly consumerService: ConsumerService) { }

    async onModuleInit() {
        await this.consumerService.consume({
            topics: { topics: ['variphievents'] },
            config: { groupId: 'variphievents-consumer-group' },
            onMessage: async (message, topic) => {
                const payload = message.value?.toString();
                this.logger.log(`DomainConsumer processing message on topic ${topic}: ${payload}`);
                // Domain specific handling logic for variphievents goes here
            },
        });
    }
}
