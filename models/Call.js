import { v4 as uuidv4 } from 'uuid';

/**
 * Call Model - Represents a call session
 */
export class Call {
  constructor(data) {
    this.id = data.id || uuidv4();
    this.callerId = data.callerId;
    this.targetNumber = data.targetNumber;
    this.targetUri = data.targetUri;
    this.status = data.status || 'initiated';
    this.startTime = data.startTime || new Date();
    this.endTime = data.endTime || null;
    this.duration = data.duration || 0;
    this.metadata = data.metadata || {};
  }

  /**
   * Update call status
   * @param {string} status - New status
   */
  updateStatus(status) {
    this.status = status;
    if (status === 'ended' && !this.endTime) {
      this.endTime = new Date();
      this.duration = Math.floor((this.endTime - this.startTime) / 1000);
    }
  }

  /**
   * Convert to JSON
   * @returns {Object}
   */
  toJSON() {
    return {
      id: this.id,
      callerId: this.callerId,
      targetNumber: this.targetNumber,
      targetUri: this.targetUri,
      status: this.status,
      startTime: this.startTime,
      endTime: this.endTime,
      duration: this.duration,
      metadata: this.metadata,
    };
  }
}

/**
 * Call Status Enum
 */
export const CallStatus = {
  INITIATED: 'initiated',
  RINGING: 'ringing',
  ANSWERED: 'answered',
  ENDED: 'ended',
  FAILED: 'failed',
  BUSY: 'busy',
  NO_ANSWER: 'no_answer',
};
