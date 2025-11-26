/**
 * ReadyNow Server - Main Application Entry Point
 * WebRTC Communication Platform Backend
 * @module app
 */

import express from 'express';
import { createServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import { readFileSync, existsSync } from 'fs';
import { networkInterfaces } from 'os';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import yaml from 'js-yaml';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import config from './config.js';
import logger from './utils/logger.js';
import sanitizeInput from './middleware/sanitize.js';
import swaggerSpec from './config/swagger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Import routes
import routingRoutes from './routes/routing.js';
import analyticsRoutes from './routes/analytics.js';
import agentAssistRoutes from './routes/agentAssist.js';
import authRoutes from './routes/auth.js';
import agentRoutes from './routes/agents.js';
import conversationRoutes from './routes/conversations.js';
import signalingRoutes from './routes/signaling.js';
import webrtcRoutes from './routes/webrtc.js';

// Import services
import SignalingService from './services/SignalingService.js';
import SessionService from './services/SessionService.js';

// Initialize Express app
const app = express();

// Create HTTP or HTTPS server based on SSL configuration
let server;
if (config.ssl.enabled && config.ssl.keyPath && config.ssl.certPath) {
  try {
    // Check if SSL files exist
    if (!existsSync(config.ssl.keyPath)) {
      throw new Error(`SSL key file not found: ${config.ssl.keyPath}`);
    }
    if (!existsSync(config.ssl.certPath)) {
      throw new Error(`SSL certificate file not found: ${config.ssl.certPath}`);
    }

    const httpsOptions = {
      key: readFileSync(config.ssl.keyPath),
      cert: readFileSync(config.ssl.certPath),
    };

    // Add CA certificate if provided
    if (config.ssl.caPath && existsSync(config.ssl.caPath)) {
      httpsOptions.ca = readFileSync(config.ssl.caPath);
    }

    server = createHttpsServer(httpsOptions, app);
    logger.info('HTTPS server initialized with SSL certificates');
  } catch (error) {
    logger.error('Failed to initialize HTTPS server', { error: error.message });
    logger.info('Falling back to HTTP server');
    server = createServer(app);
  }
} else {
  server = createServer(app);
  logger.info('HTTP server initialized (SSL not configured)');
}

// Security Middleware
app.use(
  helmet({
    contentSecurityPolicy:
      config.nodeEnv === 'production'
        ? {
            directives: {
              defaultSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              scriptSrc: ["'self'"],
              imgSrc: ["'self'", 'data:', 'https:'],
              connectSrc: ["'self'"],
              fontSrc: ["'self'"],
              objectSrc: ["'none'"],
              mediaSrc: ["'self'"],
              frameSrc: ["'none'"],
            },
          }
        : false,
    crossOriginEmbedderPolicy: false,
    hsts:
      config.nodeEnv === 'production'
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
    noSniff: true,
    xssFilter: true,
    hidePoweredBy: true,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, Postman, etc.)
      if (!origin) return callback(null, true);

      // In development, allow all origins (useful for LAN testing)
      if (config.nodeEnv === 'development') {
        return callback(null, true);
      }

      // In production, only allow configured origins
      if (config.cors.allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
    exposedHeaders: ['Content-Range', 'X-Content-Range'],
    maxAge: 600,
  })
);

// Body parsing with size limits
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Input sanitization
app.use(sanitizeInput);

// Logging
if (config.nodeEnv === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Rate limiting - Relaxed for development/testing
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.nodeEnv === 'development' ? 1000 : config.rateLimit.max, // 1000 requests in dev
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => config.nodeEnv === 'development' && req.path.includes('/auth/token'), // Skip rate limit for auth in dev
});

app.use('/api/', limiter);

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Health check endpoint
 *     description: Check if the server is running and healthy
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server is healthy
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthCheck'
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    uptime: process.uptime(),
    environment: config.nodeEnv,
  });
});

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

// Serve public static files (for AsyncAPI HTML)
app.use('/public', express.static('public'));

// Serve AsyncAPI React Component files locally (for Docker environments without CDN access)
app.use('/asyncapi-assets', express.static('node_modules/@asyncapi/react-component'));

// Serve React and ReactDOM UMD bundles locally (for Docker environments without CDN access)
app.use('/react-assets/react', express.static('node_modules/react/umd'));
app.use('/react-assets/react-dom', express.static('node_modules/react-dom/umd'));

// Swagger API Documentation (REST API)
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'ReadyNow REST API Documentation',
}));

// AsyncAPI Documentation (WebSocket/Socket.IO)
// Note: CSP relaxed for this route to allow AsyncAPI component to work (requires eval for schema validation)
app.get('/asyncapi-docs', (req, res, next) => {
  // Temporarily relax CSP for AsyncAPI docs page
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"], // AsyncAPI requires eval for schema validation
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
  })(req, res, () => {
    res.sendFile(join(__dirname, 'public', 'asyncapi.html'));
  });
});

// Serve AsyncAPI spec as YAML
app.get('/asyncapi-spec', (req, res) => {
  try {
    const asyncapiPath = join(__dirname, 'config', 'asyncapi.yaml');
    const asyncapiSpec = readFileSync(asyncapiPath, 'utf8');
    res.type('text/yaml').send(asyncapiSpec);
  } catch (error) {
    logger.error('Error loading AsyncAPI spec', { error: error.message });
    res.status(500).json({ error: 'Failed to load AsyncAPI specification' });
  }
});

// Serve AsyncAPI spec as JSON (optional)
app.get('/asyncapi-spec.json', (req, res) => {
  try {
    const asyncapiPath = join(__dirname, 'config', 'asyncapi.yaml');
    const asyncapiYaml = readFileSync(asyncapiPath, 'utf8');
    const asyncapiJson = yaml.load(asyncapiYaml);
    res.json(asyncapiJson);
  } catch (error) {
    logger.error('Error converting AsyncAPI spec to JSON', { error: error.message });
    res.status(500).json({ error: 'Failed to convert AsyncAPI specification' });
  }
});

// API Routes
app.use('/api/routing', routingRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/agent-assist', agentAssistRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/signaling', signalingRoutes);
app.use('/api/webrtc', webrtcRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'ReadyNow Server',
    version: '1.0.0',
    description: 'WebRTC Communication Platform - Backend Server',
    endpoints: {
      health: '/health',
      apiDocs: '/api-docs',
      asyncApiDocs: '/asyncapi-docs',
      routing: '/api/routing',
      analytics: '/api/analytics',
      agentAssist: '/api/agent-assist',
      auth: '/api/auth',
      agents: '/api/agents',
      conversations: '/api/conversations',
      signaling: '/api/signaling',
    },
    documentation: {
      rest: '/api-docs',
      websocket: '/asyncapi-docs',
      asyncapiSpec: '/asyncapi-spec',
    },
    websocket: {
      url: `${config.ssl.enabled ? 'wss' : 'ws'}://localhost:${config.port}`,
      protocols: ['webrtc-signaling'],
    },
    ssl: {
      enabled: config.ssl.enabled,
      protocol: config.ssl.enabled ? 'https' : 'http',
    },
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.url} not found`,
    timestamp: new Date(),
  });
});

// Error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  logger.error('Server error', {
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
  });

  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    ...(config.nodeEnv === 'development' && { stack: err.stack }),
  });
});

// Initialize WebSocket signaling service
SignalingService.initialize(server);

// Cleanup stale sessions periodically (every 30 minutes)
setInterval(
  () => {
    SessionService.cleanupStaleSessions();
  },
  30 * 60 * 1000
);

// Start server - Listen on all network interfaces for local network testing
server.listen(config.port, '0.0.0.0', () => {
  const nets = networkInterfaces();
  const localIPs = [];

  // Get all local IP addresses
  Object.values(nets).forEach((interfaces) => {
    interfaces.forEach((iface) => {
      if (iface.family === 'IPv4' && !iface.internal) {
        localIPs.push(iface.address);
      }
    });
  });

  const protocol = config.ssl.enabled ? 'https' : 'http';
  const wsProtocol = config.ssl.enabled ? 'wss' : 'ws';

  logger.info(`ReadyNow Server started`, {
    port: config.port,
    protocol,
    environment: config.nodeEnv,
    nodeVersion: process.version,
    networkIPs: localIPs,
    sslEnabled: config.ssl.enabled,
  });

  console.log(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║   🚀 ReadyNow Server is running!                     ║
║   ${config.ssl.enabled ? '🔒 HTTPS/WSS Enabled' : '⚠️  HTTP Mode (Development)'}                        ║
║                                                       ║
║   Local:        ${protocol}://localhost:${config.port}              ║
║   WebSocket:    ${wsProtocol}://localhost:${config.port}                ║
${localIPs.length > 0 ? `║   Network:      ${protocol}://${localIPs[0]}:${config.port}         ║` : ''}
║   Environment:  ${config.nodeEnv}                        ║
║                                                       ║
║   API Documentation:                                  ║
║   - REST API:     ${protocol}://localhost:${config.port}/api-docs        ║
║   - WebSocket:    ${protocol}://localhost:${config.port}/asyncapi-docs   ║
║   - Health:       GET  /health                        ║
║   - Auth:         POST /api/auth/token                ║
║                                                       ║
${
  localIPs.length > 0
    ? `║   💡 For local network testing:                      ║
║   1. Use ${protocol}://${localIPs[0]}:${config.port} on other devices  ║
║   2. Update CORS in .env to include network IP       ║
║                                                       ║`
    : ''
}
╚═══════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

export default app;
