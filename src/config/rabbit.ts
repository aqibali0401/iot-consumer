import amqplib from 'amqplib';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../../.env'), override: true });

let connection: any = null;
let channel: any = null;

const getRabbitUrl = (): string => {
  const protocol = process.env.RABBIT_PROTOCOL || 'amqp';
  const hostname = process.env.RABBIT_HOSTNAME || 'localhost';
  const port = process.env.RABBIT_PORT || '5672';
  const username = process.env.RABBIT_USERNAME || 'guest';
  const password = process.env.RABBIT_PASSWORD || 'guest';
  return `${protocol}://${username}:${password}@${hostname}:${port}`;
};

export const getRabbitChannel = async (): Promise<any> => {
  if (channel) return channel;

  const url = getRabbitUrl();
  connection = await amqplib.connect(url, {
    heartbeat: Number(process.env.RABBIT_HEARTBEAT || 10),
  });

  channel = await connection.createChannel();
  const prefetch = Number(process.env.RABBIT_PREFETCH_COUNT || 10);
  await channel.prefetch(prefetch);
  return channel;
};

export const closeRabbit = async () => {
  try {
    await channel?.close();
  } catch {}
  try {
    await connection?.close();
  } catch {}
  channel = null;
  connection = null;
};

export const ensureRabbitTopology = async (): Promise<void> => {
  const ch = await getRabbitChannel();

  const exchangeName = process.env.RABBIT_EXCHANGE_NAME || 'iot.events';
  const exchangeType = process.env.RABBIT_EXCHANGE_TYPE || 'topic';
  const exchangeDurable = true;

  const queueName = process.env.RABBIT_QUEUE_NAME || 'reflect.service';
  const queueDurable = true;

  const bindingKeysEnv = process.env.RABBIT_BINDING_KEYS || 'device.*';
  const bindingKeys = bindingKeysEnv
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  await ch.assertExchange(exchangeName, exchangeType, { durable: exchangeDurable });
  await ch.assertQueue(queueName, { durable: queueDurable });

  for (const key of bindingKeys) {
    await ch.bindQueue(queueName, exchangeName, key);
  }
};


