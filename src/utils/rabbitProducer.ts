import { getRabbitChannel } from '../config/rabbit';
import logger from '../config/winstonLogger';

type PublishOptions = {
  exchange: string;
  routingKey?: string;
  durable?: boolean;
  ttlMs?: number;
};

export const iotDetailsSendToReflect = async (
  payload: unknown,
  options: PublishOptions
): Promise<{ published: boolean; exchange: string; routingKey: string; size: number }> => {
  const channel = await getRabbitChannel();
  const { exchange, routingKey = '', durable = true, ttlMs } = options;

  await channel.assertExchange(exchange, 'topic', {
    durable,
  });

  const buffer = Buffer.from(JSON.stringify(payload));
  logger.info(
    `RabbitMQ publish start exchange=${exchange} routingKey=${routingKey} bytes=${buffer.length}`
  );

  const published = channel.publish(exchange, routingKey, buffer, {
    persistent: true,
    ...(ttlMs ? { expiration: String(ttlMs) } : {}),
    contentType: 'application/json',
  });

  logger.info(
    `RabbitMQ publish ${published ? 'success' : 'failed'} exchange=${exchange} routingKey=${routingKey} bytes=${buffer.length}`
  );

  if (!published) {
    throw new Error('Failed to publish message to RabbitMQ');
  }

  return { published, exchange, routingKey, size: buffer.length };
};


