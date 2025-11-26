import { v4 as uuidv4 } from 'uuid';

/**
 * WebRTC Session Model
 */
export class Session {
  constructor(data) {
    this.id = data.id || uuidv4();
    this.userId = data.userId;
    this.peerId = data.peerId || null;
    this.connectionState = data.connectionState || 'new';
    this.iceConnectionState = data.iceConnectionState || 'new';
    this.signalingState = data.signalingState || 'stable';
    this.localDescription = data.localDescription || null;
    this.remoteDescription = data.remoteDescription || null;
    this.iceCandidates = data.iceCandidates || [];
    this.createdAt = data.createdAt || new Date();
    this.updatedAt = data.updatedAt || new Date();
  }

  /**
   * Update session state
   * @param {Object} state - State updates
   */
  updateState(state) {
    Object.assign(this, state);
    this.updatedAt = new Date();
  }

  /**
   * Add ICE candidate
   * @param {Object} candidate - ICE candidate
   */
  addIceCandidate(candidate) {
    this.iceCandidates.push({
      candidate,
      timestamp: new Date(),
    });
    this.updatedAt = new Date();
  }

  /**
   * Convert to JSON
   * @returns {Object}
   */
  toJSON() {
    return {
      id: this.id,
      userId: this.userId,
      peerId: this.peerId,
      connectionState: this.connectionState,
      iceConnectionState: this.iceConnectionState,
      signalingState: this.signalingState,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

/**
 * Connection State Enum
 */
export const ConnectionState = {
  NEW: 'new',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  FAILED: 'failed',
  CLOSED: 'closed',
};
