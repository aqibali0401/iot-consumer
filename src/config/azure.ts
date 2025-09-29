import { Client } from 'azure-iothub';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../../.env'), override: true });

let cachedClient: Client | null = null;

const getValidatedConnectionString = (): string => {
  const raw = (process.env.IOTHUB_CONNECTION_STRING || '').trim();
  const value = raw.replace(/^['"]|['"]$/g, '');
  const hasHost = /HostName=/.test(value);
  const hasKeyName = /SharedAccessKeyName=/.test(value);
  const hasKey = /SharedAccessKey=/.test(value);
  if (!value || !hasHost || !hasKeyName || !hasKey) {
    throw new Error(
      'Invalid IOTHUB_CONNECTION_STRING. Expected service connection string with HostName, SharedAccessKeyName and SharedAccessKey.'
    );
  }
  return value;
};

export const getIotHubClient = (): Client => {
  if (cachedClient) return cachedClient;
  const conn = getValidatedConnectionString();
  cachedClient = Client.fromConnectionString(conn);
  return cachedClient;
};
