/**
 * Default Configuration Module
 * Loads and validates environment variables with proper defaults
 * @module config/default
 */

import dotenv from 'dotenv';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load environment variables from .env.local first, then .env
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const serverRoot = join(__dirname, '..');

// Load .env.local if it exists (takes precedence)
dotenv.config({ path: join(serverRoot, '.env.local') });
// Load .env as fallback
dotenv.config({ path: join(serverRoot, '.env') });

/**
 * Validates required environment variables
 * @throws {Error} If required environment variables are missing
 */
const validateConfig = () => {
  const requiredVars = ['JWT_SECRET'];
  const missing = requiredVars.filter((varName) => !process.env[varName]);

  if (missing.length > 0 && process.env.NODE_ENV === 'production') {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  // Warn about default JWT secret in production
  if (
    process.env.NODE_ENV === 'production' &&
    (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'default-secret-change-in-production')
  ) {
    console.warn('⚠️  WARNING: Using default JWT_SECRET in production is insecure!');
  }
};

/**
 * Parses comma-separated string into array
 * @param {string} value - Comma-separated string
 * @param {Array<string>} defaultValue - Default array if value is empty
 * @returns {Array<string>} Parsed array
 */
const parseArray = (value, defaultValue = []) => {
  if (!value) return defaultValue;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

/**
 * Parses integer from environment variable
 * @param {string} value - String value to parse
 * @param {number} defaultValue - Default value if parsing fails
 * @returns {number} Parsed integer
 */
const parseInteger = (value, defaultValue) => {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? defaultValue : parsed;
};

/**
 * Parses boolean from environment variable
 * @param {string} value - String value to parse
 * @returns {boolean} Parsed boolean
 */
const parseBoolean = (value) => value === 'true';

/**
 * Application configuration object
 * @type {Object}
 */
const config = {
  // Server Configuration
  server: {
    port: parseInteger(process.env.PORT, 3000),
    wsPort: parseInteger(process.env.WS_PORT, 3001),
    nodeEnv: process.env.NODE_ENV || 'development',
    host: process.env.HOST || '0.0.0.0',
  },

  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'default-secret-change-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    algorithm: 'HS256',
  },

  // CORS Configuration
  cors: {
    allowedOrigins: parseArray(process.env.ALLOWED_ORIGINS, [
      'http://localhost:5173',
      'http://localhost:8080',
      'http://192.168.68.82:3000',
      'http://localhost:3000',
    ]),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  },

  // SSL/TLS Configuration
  ssl: {
    enabled: parseBoolean(process.env.SSL_ENABLED),
    keyPath: process.env.SSL_KEY_PATH || join(__dirname, '..', 'certs', 'private.key'),
    certPath: process.env.SSL_CERT_PATH || join(__dirname, '..', 'certs', 'certificate.crt'),
    caPath: process.env.SSL_CA_PATH || '',
  },

  // ICE Servers Configuration
  ice: {
    stunServer: process.env.STUN_SERVER_URL || 'stun:stun.l.google.com:19302',
    turnServer: process.env.TURN_SERVER_URL || '',
    turnUsername: process.env.TURN_USERNAME || '',
    turnCredential: process.env.TURN_CREDENTIAL || '',
    turnTTL: parseInteger(process.env.TURN_TTL, 3600), // default 1 hour for dynamic credentials
    turnSharedSecret: process.env.TURN_SHARED_SECRET || '', // For CoTURN REST API (optional)
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInteger(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000), // 15 minutes
    max: parseInteger(process.env.RATE_LIMIT_MAX_REQUESTS, 100),
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
  },

  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    maskSensitive: process.env.NODE_ENV === 'production',
    format: process.env.LOG_FORMAT || 'json',
  },

  // Security Configuration
  security: {
    bcryptRounds: parseInteger(process.env.BCRYPT_ROUNDS, 10),
    sessionTimeout: parseInteger(process.env.SESSION_TIMEOUT, 30 * 60 * 1000), // 30 minutes
    maxLoginAttempts: parseInteger(process.env.MAX_LOGIN_ATTEMPTS, 5),
  },

  // File Upload Configuration
  upload: {
    maxFileSize: parseInteger(process.env.MAX_FILE_SIZE, 5 * 1024 * 1024), // 5MB
    allowedMimeTypes: parseArray(process.env.ALLOWED_MIME_TYPES, [
      'image/jpeg',
      'image/png',
      'image/gif',
      'application/pdf',
    ]),
    destination: process.env.UPLOAD_DESTINATION || 'uploads/',
  },

  // WebSocket Configuration
  websocket: {
    pingInterval: parseInteger(process.env.WS_PING_INTERVAL, 25000),
    pingTimeout: parseInteger(process.env.WS_PING_TIMEOUT, 60000),
    maxPayload: parseInteger(process.env.WS_MAX_PAYLOAD, 1024 * 1024), // 1MB
  },
};

/**
 * Gets ICE servers configuration
 * @returns {Array<Object>} Array of ICE server configurations
 */
config.getIceServers = () => {
  const servers = [
    {
      urls: config.ice.stunServer,
    },
  ];

  if (config.ice.turnServer) {
    servers.push({
      urls: config.ice.turnServer,
      username: config.ice.turnUsername,
      credential: config.ice.turnCredential,
    });
  }

  return servers;
};

/**
 * Gets ICE servers configuration with optional dynamic TURN credentials
 * If TURN_SHARED_SECRET is configured, generate CoTURN REST-style
 * short-lived credentials for the current user; otherwise fall back
 * to static TURN username/credential.
 *
 * @param {Object} [user] - Optional user object with userId
 * @returns {Array<Object>} Array of ICE server configurations
 */
config.getDynamicIceServers = (user = {}) => {
  const baseServers = [
    {
      urls: config.ice.stunServer,
    },
  ];

  if (!config.ice.turnServer) {
    return baseServers;
  }
console.log('STUN servers:', baseServers);

  // If no shared secret is configured, fall back to static credentials
  if (!config.ice.turnSharedSecret) {
    baseServers.push({
      urls: config.ice.turnServer,
      username: config.ice.turnUsername,
      credential: config.ice.turnCredential,
    });
    return baseServers;
  }

  const now = Math.floor(Date.now() / 1000);
  const expiry = now + config.ice.turnTTL;
  const userId = user.userId || 'anonymous';
  const username = `${expiry}:${userId}`;

  // Password must be generated by the caller using the shared secret,
  // because we avoid importing crypto here to keep config lightweight.
  // The API route will sign this username with HMAC using TURN_SHARED_SECRET.

  baseServers.push({
    urls: config.ice.turnServer,
    username,
    // credential will be filled in by API route
  });

  return baseServers;
};

/**
 * Checks if running in production mode
 * @returns {boolean} True if in production
 */
config.isProduction = () => config.server.nodeEnv === 'production';

/**
 * Checks if running in development mode
 * @returns {boolean} True if in development
 */
config.isDevelopment = () => config.server.nodeEnv === 'development';

/**
 * Checks if running in test mode
 * @returns {boolean} True if in test
 */
config.isTest = () => config.server.nodeEnv === 'test';

/**
 * Validates SSL certificate files exist
 * @returns {boolean} True if SSL files are valid
 */
config.validateSSL = () => {
  if (!config.ssl.enabled) return true;

  const keyExists = existsSync(config.ssl.keyPath);
  const certExists = existsSync(config.ssl.certPath);

  if (!keyExists || !certExists) {
    console.error('❌ SSL enabled but certificate files not found');
    console.error(`   Key: ${config.ssl.keyPath} - ${keyExists ? '✓' : '✗'}`);
    console.error(`   Cert: ${config.ssl.certPath} - ${certExists ? '✓' : '✗'}`);
    return false;
  }

  return true;
};

// Validate configuration on load
try {
  validateConfig();
} catch (error) {
  console.error('❌ Configuration validation failed:', error.message);
  if (config.isProduction()) {
    process.exit(1);
  }
}

export default config;
