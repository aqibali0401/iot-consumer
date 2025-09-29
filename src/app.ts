import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import { sendC2D, triggerDirectMethod, postEvents } from './controllers/azure';
import { iotDetailsSendToReflect } from './utils/rabbitProducer';

export const main = (app: Application) => {
  // Cors enabled
  app.use(cors());

  app.use(express.json());


  // Route Handling
  app.get('/', (req: Request, res: Response) => {
    return res.status(200).json({
      status: 200,
      isSuccess: true,
      message: 'Whoa! You are connected to the server',
      data: {},
    });
  });

  app.get('/new-event', sendC2D);

  app.get('/new-method', triggerDirectMethod);


  app.post('/events', postEvents);

  app.post('/rabbit-test', async (req: Request, res: Response) => {
    try {
      const result = await iotDetailsSendToReflect(
        { hello: 'world', note: 'test message for testing only' },
        {
          exchange: process.env.RABBIT_EXCHANGE_NAME || 'iot.events',
          routingKey: 'test.message',
          durable: true,
          ttlMs: Number(process.env.RABBIT_MESSAGE_TTL || 300000),
        }
      );
      return res.status(200).json({ statusCode: 200, result });
    } catch (e) {
      return res.status(500).json({ statusCode: 500, error: String(e) });
    }
  });

  //   Unhandled Route
  app.get('*', (req: Request, res: Response) => {
    return res.status(404).json({
      status: 404,
      isSuccess: false,
      error: 'Oops! Seems to be an invalid route',
    });
  });
};
