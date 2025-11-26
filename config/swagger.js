/**
 * Swagger API Documentation Configuration
 * @module config/swagger
 */

import swaggerJsdoc from 'swagger-jsdoc';
import config from './default.js';

const protocol = config.ssl.enabled ? 'https' : 'http';
const port = config.server.port;

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'ReadyNow Server API',
      version: '1.0.0',
      description: 'WebRTC Communication Platform - Backend API Documentation',
      contact: {
        name: 'API Support',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: `${protocol}://localhost:${port}`,
        description: 'Local server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter your JWT token',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Error message',
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              description: 'Error timestamp',
            },
          },
        },
        HealthCheck: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              example: 'healthy',
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
            },
            uptime: {
              type: 'number',
              description: 'Server uptime in seconds',
            },
            environment: {
              type: 'string',
              example: 'development',
            },
          },
        },
        TokenRequest: {
          type: 'object',
          required: ['userId'],
          properties: {
            userId: {
              type: 'string',
              description: 'User identifier',
              example: 'user123',
            },
            role: {
              type: 'string',
              description: 'User role',
              enum: ['agent', 'customer', 'admin'],
              example: 'agent',
            },
          },
        },
        TokenResponse: {
          type: 'object',
          properties: {
            token: {
              type: 'string',
              description: 'JWT access token',
            },
            expiresIn: {
              type: 'string',
              description: 'Token expiration time',
              example: '24h',
            },
          },
        },
        Agent: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Agent unique identifier',
            },
            name: {
              type: 'string',
              description: 'Agent name',
            },
            status: {
              type: 'string',
              enum: ['available', 'busy', 'offline'],
              description: 'Agent availability status',
            },
            skills: {
              type: 'array',
              items: {
                type: 'string',
              },
              description: 'Agent skills',
            },
          },
        },
        Conversation: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Conversation unique identifier',
            },
            participants: {
              type: 'array',
              items: {
                type: 'string',
              },
              description: 'List of participant IDs',
            },
            status: {
              type: 'string',
              enum: ['active', 'ended', 'waiting'],
              description: 'Conversation status',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
    tags: [
      {
        name: 'Health',
        description: 'Health check endpoints',
      },
      {
        name: 'Authentication',
        description: 'Authentication and authorization endpoints',
      },
      {
        name: 'Agents',
        description: 'Agent management endpoints',
      },
      {
        name: 'Conversations',
        description: 'Conversation management endpoints',
      },
      {
        name: 'Routing',
        description: 'Call routing endpoints',
      },
      {
        name: 'Analytics',
        description: 'Analytics and reporting endpoints',
      },
      {
        name: 'Agent Assist',
        description: 'AI-powered agent assistance endpoints',
      },
      {
        name: 'Signaling',
        description: 'WebRTC signaling endpoints',
      },
    ],
  },
  apis: [
    './routes/*.js',
    './app.js',
  ],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

export default swaggerSpec;
