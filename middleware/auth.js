/**
 * Authentication Middleware
 * Verifies JWT tokens for protected routes
 */

import { verifyToken } from '../utils/jwt.js';
import logger from '../utils/logger.js';

/**
 * Authenticate middleware
 * Verifies JWT token and attaches user info to request
 */
export const authenticate = (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({ error: 'No authorization token provided' });
    }

    // Extract token (format: "Bearer <token>")
    const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : authHeader;

    if (!token) {
      return res.status(401).json({ error: 'Invalid authorization format' });
    }

    // Verify token
    const decoded = verifyToken(token);

    // Attach user info to request
    req.user = {
      userId: decoded.userId,
      username: decoded.username,
      sessionId: decoded.sessionId,
    };

    next();
  } catch (error) {
    logger.error('Authentication failed', { error: error.message });

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    }

    return res.status(401).json({ error: 'Authentication failed' });
  }
};

/**
 * Optional authentication middleware
 * Attaches user info if token is present, but doesn't fail if missing
 */
export const optionalAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader) {
      const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : authHeader;

      if (token) {
        const decoded = verifyToken(token);
        req.user = {
          userId: decoded.userId,
          username: decoded.username,
          sessionId: decoded.sessionId,
        };
      }
    }

    next();
  } catch (error) {
    // Don't fail, just continue without user info
    logger.debug('Optional auth failed', { error: error.message });
    next();
  }
};

export default { authenticate, optionalAuth };
