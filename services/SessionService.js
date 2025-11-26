import { Session, ConnectionState } from '../models/Session.js';
import logger from '../utils/logger.js';

/**
 * Session Service - Manages WebRTC sessions
 */
class SessionService {
  constructor() {
    this.sessions = new Map();
    this.userSessions = new Map(); // userId -> sessionId mapping
  }

  /**
   * Create a new session
   * @param {Object} sessionData - Session data
   * @returns {Session}
   */
  createSession(sessionData) {
    const session = new Session(sessionData);
    this.sessions.set(session.id, session);

    if (session.userId) {
      this.userSessions.set(session.userId, session.id);
    }

    logger.info('Session created', {
      sessionId: session.id,
      userId: session.userId,
    });

    return session;
  }

  /**
   * Get session by ID
   * @param {string} sessionId - Session ID
   * @returns {Session|null}
   */
  getSession(sessionId) {
    return this.sessions.get(sessionId) || null;
  }

  /**
   * Get session by user ID
   * @param {string} userId - User ID
   * @returns {Session|null}
   */
  getSessionByUserId(userId) {
    const sessionId = this.userSessions.get(userId);
    return sessionId ? this.getSession(sessionId) : null;
  }

  /**
   * Update session state
   * @param {string} sessionId - Session ID
   * @param {Object} state - State updates
   * @returns {Session|null}
   */
  updateSession(sessionId, state) {
    const session = this.getSession(sessionId);
    if (!session) {
      logger.warn('Session not found for update', { sessionId });
      return null;
    }

    session.updateState(state);
    logger.debug('Session updated', { sessionId, state });

    return session;
  }

  /**
   * Add ICE candidate to session
   * @param {string} sessionId - Session ID
   * @param {Object} candidate - ICE candidate
   * @returns {Session|null}
   */
  addIceCandidate(sessionId, candidate) {
    const session = this.getSession(sessionId);
    if (!session) {
      logger.warn('Session not found for ICE candidate', { sessionId });
      return null;
    }

    session.addIceCandidate(candidate);
    logger.debug('ICE candidate added', { sessionId });

    return session;
  }

  /**
   * Close session
   * @param {string} sessionId - Session ID
   * @returns {boolean}
   */
  closeSession(sessionId) {
    const session = this.getSession(sessionId);
    if (!session) {
      return false;
    }

    session.updateState({
      connectionState: ConnectionState.CLOSED,
    });

    // Clean up
    if (session.userId) {
      this.userSessions.delete(session.userId);
    }
    this.sessions.delete(sessionId);

    logger.info('Session closed', { sessionId });

    return true;
  }

  /**
   * Get all active sessions
   * @returns {Array<Session>}
   */
  getActiveSessions() {
    return Array.from(this.sessions.values()).filter(
      (s) => s.connectionState !== ConnectionState.CLOSED
    );
  }

  /**
   * Clean up stale sessions (older than timeout)
   * @param {number} timeoutMs - Timeout in milliseconds
   * @returns {number} Number of sessions cleaned
   */
  cleanupStaleSessions(timeoutMs = 3600000) {
    // 1 hour default
    const now = new Date();
    let cleaned = 0;

    this.sessions.forEach((session, sessionId) => {
      const age = now - session.updatedAt;
      if (age > timeoutMs) {
        this.closeSession(sessionId);
        cleaned += 1;
      }
    });

    if (cleaned > 0) {
      logger.info('Cleaned up stale sessions', { count: cleaned });
    }

    return cleaned;
  }
}

// Singleton instance
export default new SessionService();
