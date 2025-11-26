import CallService from '../services/CallService.js';
import { validateRoutingRequest } from '../utils/validation.js';
import logger from '../utils/logger.js';
import config from '../config.js';

/**
 * Handle call routing request
 * POST /api/routing
 */
export const routeCall = async (req, res) => {
  try {
    const { callerId, targetNumber, targetUri, metadata } = req.body;

    // Validate request
    const validation = validateRoutingRequest(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: validation.errors,
      });
    }

    // Route the call
    const result = CallService.routeCall({
      callerId,
      targetNumber,
      targetUri,
      metadata,
    });

    // Return ICE servers configuration with routing result
    res.json({
      ...result,
      iceServers: config.iceServers,
    });
  } catch (error) {
    logger.error('Error routing call', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to route call',
      message: error.message,
    });
  }
};

/**
 * Get call status
 * GET /api/routing/:callId
 */
export const getCallStatus = async (req, res) => {
  try {
    const { callId } = req.params;
    const call = CallService.getCall(callId);

    if (!call) {
      return res.status(404).json({
        success: false,
        error: 'Call not found',
      });
    }

    res.json({
      success: true,
      call: call.toJSON(),
    });
  } catch (error) {
    logger.error('Error getting call status', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to get call status',
      message: error.message,
    });
  }
};

/**
 * Update call status
 * PUT /api/routing/:callId/status
 */
export const updateCallStatus = async (req, res) => {
  try {
    const { callId } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'Status is required',
      });
    }

    const call = CallService.updateCallStatus(callId, status);

    if (!call) {
      return res.status(404).json({
        success: false,
        error: 'Call not found',
      });
    }

    res.json({
      success: true,
      call: call.toJSON(),
    });
  } catch (error) {
    logger.error('Error updating call status', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to update call status',
      message: error.message,
    });
  }
};

/**
 * End call
 * POST /api/routing/:callId/end
 */
export const endCall = async (req, res) => {
  try {
    const { callId } = req.params;
    const call = CallService.endCall(callId);

    if (!call) {
      return res.status(404).json({
        success: false,
        error: 'Call not found',
      });
    }

    res.json({
      success: true,
      call: call.toJSON(),
    });
  } catch (error) {
    logger.error('Error ending call', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to end call',
      message: error.message,
    });
  }
};

/**
 * Get active calls
 * GET /api/routing/active
 */
export const getActiveCalls = async (req, res) => {
  try {
    const calls = CallService.getActiveCalls();

    res.json({
      success: true,
      count: calls.length,
      calls: calls.map((call) => call.toJSON()),
    });
  } catch (error) {
    logger.error('Error getting active calls', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to get active calls',
      message: error.message,
    });
  }
};
