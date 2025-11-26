import express from 'express';
import {
  logQueueEvent,
  getCallAnalytics,
  getSessionAnalytics,
  getSystemHealth,
} from '../controllers/analyticsController.js';
import { authenticateToken } from '../utils/jwt.js';

const router = express.Router();

/**
 * @route   POST /api/analytics/queue-event
 * @desc    Log a queue event
 * @access  Public
 */
router.post('/queue-event', logQueueEvent);

/**
 * @route   GET /api/analytics/calls
 * @desc    Get call analytics
 * @access  Protected
 */
router.get('/calls', authenticateToken, getCallAnalytics);

/**
 * @route   GET /api/analytics/sessions
 * @desc    Get session analytics
 * @access  Protected
 */
router.get('/sessions', authenticateToken, getSessionAnalytics);

/**
 * @route   GET /api/analytics/health
 * @desc    Get system health metrics
 * @access  Public
 */
router.get('/health', getSystemHealth);

export default router;
