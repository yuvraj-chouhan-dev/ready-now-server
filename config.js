/**
 * Configuration Module (Backward Compatibility)
 * @deprecated Use config/default.js directly
 * This file maintains backward compatibility with existing imports
 */

import config from './config/default.js';

// Maintain backward compatibility with old structure
const legacyConfig = {
  port: config.server.port,
  wsPort: config.server.wsPort,
  nodeEnv: config.server.nodeEnv,
  jwt: config.jwt,
  cors: config.cors,
  iceServers: config.getIceServers(),
  rateLimit: config.rateLimit,
  logLevel: config.logging.level,
  ssl: config.ssl,
  // Add helper methods
  isProduction: config.isProduction,
  isDevelopment: config.isDevelopment,
  isTest: config.isTest,
};

export default legacyConfig;
