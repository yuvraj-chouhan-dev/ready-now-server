import express from 'express';
import { agentAssist, getAgentStatus } from '../controllers/agentAssistController.js';
import { authenticateToken } from '../utils/jwt.js';

const router = express.Router();

/**
 * @route   POST /api/agent-assist
 * @desc    Agent assist endpoint (placeholder for Genesys integration)
 * @access  Protected
 */
router.post('/', authenticateToken, agentAssist);

/**
 * @route   GET /api/agent-assist/status/:agentId
 * @desc    Get agent status
 * @access  Protected
 */
router.get('/status/:agentId', authenticateToken, getAgentStatus);

export default router;
