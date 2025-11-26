import express from 'express';
import {
  routeCall,
  getCallStatus,
  updateCallStatus,
  endCall,
  getActiveCalls,
} from '../controllers/routingController.js';
import { authenticateToken, optionalAuth } from '../utils/jwt.js';

const router = express.Router();

/**
 * @route   POST /api/routing
 * @desc    Route a new call
 * @access  Public (can be protected with authenticateToken)
 */
router.post('/', optionalAuth, routeCall);

/**
 * @route   GET /api/routing/active
 * @desc    Get all active calls
 * @access  Protected
 */
router.get('/active', authenticateToken, getActiveCalls);

/**
 * @route   GET /api/routing/:callId
 * @desc    Get call status by ID
 * @access  Public
 */
router.get('/:callId', getCallStatus);

/**
 * @route   PUT /api/routing/:callId/status
 * @desc    Update call status
 * @access  Public
 */
router.put('/:callId/status', updateCallStatus);

/**
 * @route   POST /api/routing/:callId/end
 * @desc    End a call
 * @access  Public
 */
router.post('/:callId/end', endCall);

export default router;
