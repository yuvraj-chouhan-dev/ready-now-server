import CallService from '../services/CallService.js';
import SessionService from '../services/SessionService.js';
import logger from '../utils/logger.js';

/**
 * Log queue event
 * POST /api/analytics/queue-event
 */
export const logQueueEvent = async (req, res) => {
  try {
    const { eventType, callId, queueId, metadata } = req.body;

    if (!eventType || !callId) {
      return res.status(400).json({
        success: false,
        error: 'eventType and callId are required',
      });
    }

    // Log the event
    logger.info('Queue event logged', {
      eventType,
      callId,
      queueId,
      metadata,
      timestamp: new Date(),
    });

    // In a production system, this would be stored in a database
    res.json({
      success: true,
      message: 'Event logged successfully',
      eventId: `evt_${Date.now()}`,
    });
  } catch (error) {
    logger.error('Error logging queue event', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to log event',
      message: error.message,
    });
  }
};

/**
 * Get call analytics
 * GET /api/analytics/calls
 */
export const getCallAnalytics = async (req, res) => {
  try {
    const { callerId } = req.query;
    // TODO: Implement date filtering with startDate and endDate

    // Get active calls
    let calls = CallService.getActiveCalls();

    // Filter by caller ID if provided
    if (callerId) {
      calls = calls.filter((call) => call.callerId === callerId);
    }

    // Calculate basic statistics
    const stats = {
      totalCalls: calls.length,
      byStatus: {},
      averageDuration: 0,
    };

    let totalDuration = 0;
    calls.forEach((call) => {
      stats.byStatus[call.status] = (stats.byStatus[call.status] || 0) + 1;
      totalDuration += call.duration;
    });

    if (calls.length > 0) {
      stats.averageDuration = Math.floor(totalDuration / calls.length);
    }

    res.json({
      success: true,
      stats,
      calls: calls.map((call) => call.toJSON()),
    });
  } catch (error) {
    logger.error('Error getting call analytics', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to get analytics',
      message: error.message,
    });
  }
};

/**
 * Get session analytics
 * GET /api/analytics/sessions
 */
export const getSessionAnalytics = async (req, res) => {
  try {
    const sessions = SessionService.getActiveSessions();

    const stats = {
      totalSessions: sessions.length,
      byConnectionState: {},
      byIceConnectionState: {},
    };

    sessions.forEach((session) => {
      stats.byConnectionState[session.connectionState] =
        (stats.byConnectionState[session.connectionState] || 0) + 1;
      stats.byIceConnectionState[session.iceConnectionState] =
        (stats.byIceConnectionState[session.iceConnectionState] || 0) + 1;
    });

    res.json({
      success: true,
      stats,
      sessions: sessions.map((session) => session.toJSON()),
    });
  } catch (error) {
    logger.error('Error getting session analytics', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Failed to get session analytics',
      message: error.message,
    });
  }
};

/**
 * Get system health
 * GET /api/analytics/health
 */
export const getSystemHealth = async (req, res) => {
  try {
    const activeCalls = CallService.getActiveCalls();
    const activeSessions = SessionService.getActiveSessions();

    const health = {
      status: 'healthy',
      timestamp: new Date(),
      metrics: {
        activeCalls: activeCalls.length,
        activeSessions: activeSessions.length,
      },
    };

    return res.json({
      success: true,
      health,
    });
  } catch (error) {
    logger.error('Error getting system health', { error: error.message });
    return res.status(500).json({
      success: false,
      error: 'Failed to get system health',
      message: error.message,
    });
  }
};
