import express from 'express';
import { generateToken, verifyToken } from '../utils/jwt.js';
import logger from '../utils/logger.js';

const router = express.Router();

/**
 * @swagger
 * /api/auth/token:
 *   post:
 *     summary: Generate JWT token
 *     description: Generate a JWT token for authentication (testing/development)
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *             properties:
 *               userId:
 *                 type: string
 *                 description: User identifier
 *                 example: user123
 *               username:
 *                 type: string
 *                 description: Username (optional)
 *                 example: john_doe
 *               role:
 *                 type: string
 *                 description: User role
 *                 enum: [user, agent, admin]
 *                 example: agent
 *     responses:
 *       200:
 *         description: Token generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 token:
 *                   type: string
 *                   description: JWT access token
 *                 expiresIn:
 *                   type: string
 *                   example: 24h
 *                 user:
 *                   type: object
 *                   properties:
 *                     userId:
 *                       type: string
 *                     username:
 *                       type: string
 *                     role:
 *                       type: string
 *       400:
 *         description: Bad request - userId is required
 *       500:
 *         description: Server error
 */
router.post('/token', (req, res) => {
  try {
    const { userId, username, role } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    const payload = {
      userId,
      username: username || `user_${userId}`,
      role: role || 'user',
      iat: Math.floor(Date.now() / 1000),
    };

    const token = generateToken(payload);

    logger.info('Token generated', { userId, username });

    res.json({
      success: true,
      token,
      expiresIn: '24h',
      user: payload,
    });
  } catch (error) {
    logger.error('Error generating token', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to generate token',
      message: error.message,
    });
  }
});

/**
 * @swagger
 * /api/auth/verify:
 *   post:
 *     summary: Verify JWT token
 *     description: Verify the validity of a JWT token
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - token
 *             properties:
 *               token:
 *                 type: string
 *                 description: JWT token to verify
 *                 example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *     responses:
 *       200:
 *         description: Token is valid
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 valid:
 *                   type: boolean
 *                   example: true
 *                 user:
 *                   type: object
 *                   description: Decoded token payload
 *       400:
 *         description: Token is required
 *       401:
 *         description: Invalid or expired token
 */
router.post('/verify', (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        error: 'Token is required',
      });
    }

    const decoded = verifyToken(token);

    res.json({
      success: true,
      valid: true,
      user: decoded,
    });
  } catch (error) {
    res.status(401).json({
      success: false,
      valid: false,
      error: error.message,
    });
  }
});

export default router;
