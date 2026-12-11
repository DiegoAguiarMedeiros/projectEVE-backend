
import { createClient } from 'redis';
import { RedisClientType } from '@redis/client';
import { authConfig } from '../../../../config';

const redisUrl = authConfig.redisConnectionString || authConfig.redisServerURL;
const safeRedisUrl = redisUrl ? redisUrl.replace(/:\/\/[^@]+@/, '://***@') : 'undefined';
const useTls = Boolean(redisUrl?.startsWith('rediss://'));

if (!redisUrl) {
  console.warn('[Redis]: REDIS_URL is not defined; defaulting to redis://localhost:6379');
}

const redisConnection: RedisClientType = createClient({
  url: redisUrl,
  disableOfflineQueue: true,
  socket: {
    tls: useTls,
    connectTimeout: 10000,
  },
});

redisConnection.on('connect', () => {
  console.info(`[Redis]: Connecting to redis server at ${safeRedisUrl}`);
});

redisConnection.on('ready', () => {
  console.info(`[Redis]: Ready at ${safeRedisUrl}`);
});

redisConnection.on('reconnecting', () => {
  console.warn(`[Redis]: Reconnecting to ${safeRedisUrl}...`);
});

redisConnection.on('end', () => {
  console.warn(`[Redis]: Connection closed (${safeRedisUrl})`);
});

redisConnection.on('error', (err) => {
  console.error(`[Redis]: Client error (${safeRedisUrl}):`, err);
});

redisConnection.connect().catch((err) => {
  console.error(`[Redis]: Failed to connect to ${safeRedisUrl}:`, err);
});

export { redisConnection };
