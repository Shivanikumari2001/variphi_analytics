import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConsumerService } from '../../libs/common/src/kafka';

@Injectable()
export class VariphiEventsConsumer implements OnModuleInit {
  private eventBuffer: string[] = [];
  private readonly BATCH_SIZE = 1000;
  private readonly BATCH_EVENT_INTERVAL = 1 * 60 * 1000; // 1 minute
  private readonly logger = new Logger(VariphiEventsConsumer.name);

  constructor(private readonly consumerService: ConsumerService) {}

  async onModuleInit() {
    try {
      await this.initializeVariphiEventsConsumer();
      this.logger.log('VariphiEventsConsumer initialized');
    } catch (error) {
      this.logger.error('Error initializing VariphiEventsConsumer', error);
    }
  }

  private async initializeVariphiEventsConsumer() {
    await this.consumerService.consume({
      topics: { topics: ['variphievents'] },
      config: { groupId: 'variphievents-consumer-group' },
      onMessage: async (message, topic) => {
        const topicName = topic.toString();
        const payload = JSON.parse(message.value?.toString());
        this.logger.log(`Processing message on topic ${topic}`);
        if (topicName === 'variphievents') {
          this.logger.log(`VariphiEventsConsumer processing message: ${JSON.stringify(payload)}`,
          );
          
        }
      },
    });
  }
}
