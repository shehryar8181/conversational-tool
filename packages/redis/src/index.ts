export { createBullMqConnectionOptions } from './client/bullmq-connection.js';
export {
  closeRedisClient,
  connectRedis,
  createRedisClient,
  createRedisOptions,
  type RedisConnectionPurpose,
} from './client/connection.js';
export {
  closeSharedRedisClients,
  createRedisHandle,
  getSharedRedisClient,
  toBullMqConnection,
  type RedisClientHandle,
} from './client/factory.js';
export { assertLocalRedisUrl, loadRedisConfig, type RedisConfig } from './config/redis-config.js';
export { mapRedisError, RedisError, type RedisErrorCode } from './errors/redis-error.js';
export {
  checkRedisHealth,
  type RedisHealthResult,
  type RedisHealthStatus,
} from './health/check-redis-health.js';
