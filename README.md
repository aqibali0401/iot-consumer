Consumer AIO – Azure IoT to RabbitMQ bridge

Overview
This service exposes HTTP endpoints to:
- Receive Azure Event Grid events (IoT Hub device lifecycle) and forward them to RabbitMQ (topic exchange)
- Send Azure IoT Hub Cloud-to-Device messages
- Invoke Azure IoT Hub direct methods
- Manually test RabbitMQ publishing

Tech
- Node.js + TypeScript + Express
- Azure IoT Hub service SDK
- RabbitMQ (amqplib)
- Winston logging (console + rotate files)

Prerequisites
- Node.js 18+
- Docker Desktop (for RabbitMQ)
- An Azure IoT Hub service connection string (policy with service permissions)

Environment (.env)
Create a .env at repo root:

IOTHUB_CONNECTION_STRING=HostName=<your-hub>.azure-devices.net;SharedAccessKeyName=iothubowner;SharedAccessKey=<your-service-key>

# Rabbit
RABBIT_PROTOCOL=amqp
RABBIT_HOSTNAME=0.0.0.0
RABBIT_PORT=32775
RABBIT_USERNAME=guest
RABBIT_PASSWORD=guest
RABBIT_PREFETCH_COUNT=10
RABBIT_HEARTBEAT=10
RABBIT_MESSAGE_TTL=300000

# Topology
RABBIT_EXCHANGE_NAME=iot.events
RABBIT_EXCHANGE_TYPE=topic
RABBIT_QUEUE_NAME=reflect.service
RABBIT_BINDING_KEYS=device.*,test.message

Run RabbitMQ (Docker)
docker compose up -d

Open UI: http://localhost:15672 (guest/guest)

Install & Run
npm install
npm run start

Endpoints
- GET /
  Health/status

- GET /new-event?deviceId=<id>&payload=<jsonString>
  Sends Cloud-to-Device message to deviceId with payload.

- GET /new-method?deviceId=<id>&methodName=<name>&payload=<jsonString>
  Invokes a direct method on the device.

- POST /events
  Accepts Event Grid events (array or single). Handles subscription validation and forwards device lifecycle events to RabbitMQ.

- POST /rabbit-test
  Publishes a dummy message to RabbitMQ for end-to-end verification.

RabbitMQ Topology
On startup, the app ensures:
- Exchange: RABBIT_EXCHANGE_NAME (topic)
- Queue: RABBIT_QUEUE_NAME
- Bindings: RABBIT_BINDING_KEYS (comma-separated)

Routing keys sent by this app:
- device.connected | device.disconnected | device.created | device.deleted
- test.message (from /rabbit-test)

Testing
1) Event Grid validation
curl -X POST http://localhost:5000/events \
  -H "Content-Type: application/json" \
  -d '{ "id":"v1","eventType":"Microsoft.EventGrid.SubscriptionValidationEvent","data":{"validationCode":"abc123"}}'

2) Device lifecycle
curl -X POST http://localhost:5000/events \
  -H "Content-Type: application/json" \
  -d '{ "id":"e1-123","eventType":"Microsoft.Devices.DeviceConnected","subject":"devices/test" }'

3) Rabbit test
curl -X POST http://localhost:5000/rabbit-test -H "Content-Type: application/json" -d '{}'

Consumer (other microservice)
Bind a queue to the same exchange with keys in RABBIT_BINDING_KEYS. Example consumer pseudocode (Node.js/amqplib):

const conn = await amqplib.connect('amqp://guest:guest@localhost:32775', { heartbeat: 10 });
const ch = await conn.createChannel();
await ch.assertExchange('iot.events', 'topic', { durable: true });
await ch.assertQueue('reflect.service', { durable: true });
await ch.bindQueue('reflect.service', 'iot.events', 'device.*');
await ch.bindQueue('reflect.service', 'iot.events', 'test.message');
await ch.consume('reflect.service', (msg) => { /* handle */ ch.ack(msg!); });

Development notes
- Logging: see console and logs/ folder (if created by rotate transport)
- Dedupe window: 60s by event id
- If port 5000 is in use on Windows: netstat -ano | findstr :5000 then taskkill /PID <PID> /F
