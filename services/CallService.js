import { Call, CallStatus } from '../models/Call.js';
import logger from '../utils/logger.js';

/**
 * Call Service - Manages call lifecycle and routing
 */
class CallService {
  constructor() {
    this.activeCalls = new Map();
  }

  /**
   * Create a new call
   * @param {Object} callData - Call data
   * @returns {Call}
   */
  createCall(callData) {
    const call = new Call(callData);
    this.activeCalls.set(call.id, call);

    logger.info('Call created', {
      callId: call.id,
      callerId: call.callerId,
      target: call.targetNumber || call.targetUri,
    });

    return call;
  }

  /**
   * Get call by ID
   * @param {string} callId - Call ID
   * @returns {Call|null}
   */
  getCall(callId) {
    return this.activeCalls.get(callId) || null;
  }

  /**
   * Update call status
   * @param {string} callId - Call ID
   * @param {string} status - New status
   * @returns {Call|null}
   */
  updateCallStatus(callId, status) {
    const call = this.getCall(callId);
    if (!call) {
      logger.warn('Call not found for status update', { callId, status });
      return null;
    }

    call.updateStatus(status);
    logger.info('Call status updated', { callId, status });

    // Remove from active calls if ended
    if ([CallStatus.ENDED, CallStatus.FAILED].includes(status)) {
      this.activeCalls.delete(callId);
    }

    return call;
  }

  /**
   * End call
   * @param {string} callId - Call ID
   * @returns {Call|null}
   */
  endCall(callId) {
    return this.updateCallStatus(callId, CallStatus.ENDED);
  }

  /**
   * Get all active calls
   * @returns {Array<Call>}
   */
  getActiveCalls() {
    return Array.from(this.activeCalls.values());
  }

  /**
   * Get calls by caller ID
   * @param {string} callerId - Caller ID
   * @returns {Array<Call>}
   */
  getCallsByCallerId(callerId) {
    return this.getActiveCalls().filter((call) => call.callerId === callerId);
  }

  /**
   * Route call based on business logic
   * @param {Object} routingData - Routing parameters
   * @returns {Object} Routing result
   */
  routeCall(routingData) {
    const { callerId, targetNumber, targetUri, metadata } = routingData;

    // Create call record
    const call = this.createCall({
      callerId,
      targetNumber,
      targetUri,
      metadata,
      status: CallStatus.INITIATED,
    });

    // Basic routing logic (can be extended)
    const routingResult = {
      callId: call.id,
      destination: targetUri || `sip:${targetNumber}@default.sip.server`,
      routingStrategy: 'direct',
      timestamp: new Date(),
    };

    logger.info('Call routed', routingResult);

    return {
      success: true,
      call: call.toJSON(),
      routing: routingResult,
    };
  }
}

// Singleton instance
export default new CallService();
