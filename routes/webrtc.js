import express from 'express';
import crypto from 'crypto';
import config from '../config/default.js';
import logger from '../utils/logger.js';
import { authenticateToken } from '../utils/jwt.js';

const router = express.Router();

/**
 * @swagger
 * /api/webrtc/ice-config:
 *   get:
 *     summary: Get WebRTC ICE server configuration
 *     description: |
 *       Returns ICE server configuration (STUN/TURN) for WebRTC. In production,
 *       this endpoint should be called by authenticated clients to obtain
 *       short-lived TURN credentials.
 *     tags: [WebRTC]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: ICE server configuration returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 iceServers:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Unauthorized
 */
//router.get('/ice-config', authenticateToken, (req, res) => {
router.get('/ice-config', (req, res) => {
  try {
    const user = req.user || {};

    // First, build base/dynamic servers (without TURN credential)
    const servers = config.getDynamicIceServers(user);

    console.log('Generated ICE servers:', servers);
    // If a TURN shared secret is configured, generate HMAC credential
    const { turnSharedSecret, turnTTL } = config.ice;

    if (turnSharedSecret && config.ice.turnServer) {
      const now = Math.floor(Date.now() / 1000);
      const expiry = now + turnTTL;
      const userId = user.userId || 'anonymous';
      const username = `${expiry}:${userId}`;

      const hmac = crypto.createHmac('sha1', turnSharedSecret);
      hmac.update(username);
      const credential = hmac.digest('base64');

      // Replace or augment TURN server entry with credential
      const updatedServers = servers.map((s) => {
        if (s.urls === config.ice.turnServer) {
          return {
            ...s,
            username,
            credential,
          };
        }
        return s;
      });

      return res.json({
        success: true,
        iceServers: updatedServers,
        ttl: turnTTL,
      });
    }

    // Fallback: static TURN credentials or STUN-only
    return res.json({
      success: true,
      iceServers: servers,
      ttl: config.ice.turnTTL,
    });
  } catch (error) {
    logger.error('Failed to generate ICE config', { error: error.message });
    return res.status(500).json({
      success: false,
      error: 'Failed to generate ICE configuration',
    });
  }
});

export default router;
