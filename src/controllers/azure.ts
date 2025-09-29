import { Request, Response } from 'express';
import { Message } from 'azure-iot-common';
import { getIotHubClient } from '../config/azure';
import logger from '../config/winstonLogger';
import { iotDetailsSendToReflect } from '../utils/rabbitProducer';

// Simple in-memory dedupe for incoming Event Grid events
const seenEventIds = new Set<string>();

export const sendC2D = async (req: Request, res: Response) => {
  try {
    const { deviceId, payload } = req.query;

    if (!deviceId)
      return res.status(400).json({
        statusCode: 400,
        message: 'Please provide a valid device id to continue',
      });

    if (!payload)
      return res
        .status(400)
        .json({ statusCode: 400, message: 'Please provide a message' });

    const stringifiedPayload = JSON.stringify(payload);

    const msg = new Message(stringifiedPayload);
    msg.ack = 'full';
    msg.messageId = Date.now().toString();

    const msgStatus = await new Promise((resolve, reject) => {
      const client = getIotHubClient();
      client.open((err) => {
        if (err) return reject(err);
        client.send(deviceId as string, payload as string, (err, res) => {
          if (err) reject(err);
          else resolve(res);
        });
      });
    });

    if (!msgStatus)
      return res.status(400).json({
        statusCode: 400,
        message: 'Unable to send message to the device',
      });

    return res
      .status(200)
      .json({ statusCode: 200, message: 'Message delivered to device' });
  } catch (error) {
    return res.status(500).json({
      statusCode: 500,
      message: 'Internal server error',
    });
  }
};

export const triggerDirectMethod = async (req: Request, res: Response) => {
  try {
    const { deviceId, methodName, payload: additionPayload } = req.query;

    if (!deviceId)
      return res.status(400).json({
        statusCode: 400,
        message: 'Please provide a valid device id to continue',
      });

    if (!methodName)
      return res.status(400).json({
        statusCode: 400,
        message: 'Please provide a valid method name',
      });

    const status = await getIotHubClient().invokeDeviceMethod(deviceId as string, {
      methodName: methodName as string,
      ...(additionPayload
        ? { payload: JSON.parse(additionPayload as string) }
        : {}),
      responseTimeoutInSeconds: 10,
    });

    if (status?.result?.status !== 200)
      return res.status(status?.result?.status).json({
        statusCode: status?.result?.status,
        message: status?.result?.payload,
      });

    return res
      .status(200)
      .json({ statusCode: 200, message: 'Message delivered to device' });
  } catch (error) {
    logger.error(error as unknown as string);
    return res.status(500).json({
      statusCode: 500,
      message: 'Internal server error',
    });
  }
};

export const postEvents = async (req: Request, res: Response) => {
  const events = Array.isArray(req.body) ? req.body : [req.body];
  logger.info(`POST /events received. Count=${events.length}`);
  logger.debug(`POST /events raw body: ${JSON.stringify(req.body)}`);

  // Handle Event Grid subscription validation handshake
  if (
    events[0] &&
    events[0].eventType === 'Microsoft.EventGrid.SubscriptionValidationEvent'
  ) {
    const validationCode = events[0].data && events[0].data.validationCode;
    logger.info(
      `EventGrid validation received. validationCode=${validationCode}`
    );
    const response = { validationResponse: validationCode } as const;
    logger.info(`Responding to validation: ${JSON.stringify(response)}`);
    return res.json(response);
  }

  for (const ev of events) {
    // basic dedupe using event id (keep small window)
    if (seenEventIds.has(ev.id)) {
      logger.info(`Skipping duplicate event id=${ev.id}`);
      continue;
    }
    seenEventIds.add(ev.id);
    setTimeout(() => seenEventIds.delete(ev.id), 60_000);

    logger.info(`Processing eventType=${ev.eventType} subject=${ev.subject}`);
    switch (ev.eventType) {
      case 'Microsoft.Devices.DeviceConnected':
        logger.info(`Device connected: ${ev.subject}`);
        try {
          await iotDetailsSendToReflect(ev, {
            exchange: 'iot.events',
            routingKey: 'device.connected',
            durable: true,
            ttlMs: Number(process.env.RABBIT_MESSAGE_TTL || 300000),
          });
        } catch (err) {
          logger.error(`Rabbit publish failed: ${String(err)}`);
        }
        break;
      case 'Microsoft.Devices.DeviceDisconnected':
        logger.info(`Device disconnected: ${ev.subject}`);
        try {
          await iotDetailsSendToReflect(ev, {
            exchange: 'iot.events',
            routingKey: 'device.disconnected',
            durable: true,
            ttlMs: Number(process.env.RABBIT_MESSAGE_TTL || 300000),
          });
        } catch (err) {
          logger.error(`Rabbit publish failed: ${String(err)}`);
        }
        break;
      case 'Microsoft.Devices.DeviceCreated':
        logger.info(`Device created: ${ev.subject}`);
        try {
          await iotDetailsSendToReflect(ev, {
            exchange: 'iot.events',
            routingKey: 'device.created',
            durable: true,
            ttlMs: Number(process.env.RABBIT_MESSAGE_TTL || 300000),
          });
        } catch (err) {
          logger.error(`Rabbit publish failed: ${String(err)}`);
        }
        break;
      case 'Microsoft.Devices.DeviceDeleted':
        logger.info(`Device deleted: ${ev.subject}`);
        try {
          await iotDetailsSendToReflect(ev, {
            exchange: 'iot.events',
            routingKey: 'device.deleted',
            durable: true,
            ttlMs: Number(process.env.RABBIT_MESSAGE_TTL || 300000),
          });
        } catch (err) {
          logger.error(`Rabbit publish failed: ${String(err)}`);
        }
        break;
      default:
        logger.info(`Other event ${ev.eventType} ${ev.subject}`);
        try {
          await iotDetailsSendToReflect(ev, {
            exchange: 'iot.events',
            routingKey: 'device.other',
            durable: true,
            ttlMs: Number(process.env.RABBIT_MESSAGE_TTL || 300000),
          });
        } catch (err) {
          logger.error(`Rabbit publish failed: ${String(err)}`);
        }
    }
  }

  // Event Grid expects 2xx for success
  res.status(200).send();
};
