import { WebSocketServer } from 'ws';
import { Server } from 'socket.io';
import { verifyToken } from '../utils/jwt.js';
import SessionService from './SessionService.js';
import logger from '../utils/logger.js';
import { isValidSdp, isValidIceCandidate } from '../utils/validation.js';

/**
 * WebSocket Signaling Service for WebRTC
 */
class SignalingService {
  constructor() {
    this.wss = null;
    this.io = null;
    this.clients = new Map(); // sessionId -> ws connection
    this.onlineUsers = new Map(); // userId -> { sessionId, username, connectedAt }
    this.rooms = new Map(); // roomId -> Set of socket IDs
    this.users = new Map(); // socket.id -> { id, roomId, userId }
    this.userSocketMap = new Map(); // userId -> socket.id
    this.messageHistory = new Map(); // roomId -> array of messages
  }

  /**
   * Initialize WebSocket server
   * @param {Object} server - HTTP server instance
   */
  initialize(server) {
    // Initialize WebSocket server (existing functionality)
    this.wss = new WebSocketServer({ server });

    this.wss.on('connection', (ws, req) => {
      logger.info('WebSocket connection established', {
        ip: req.socket.remoteAddress,
      });

      // Handle authentication
      ws.on('message', (message) => {
        this.handleMessage(ws, message);
      });

      ws.on('close', () => {
        this.handleDisconnect(ws);
      });

      ws.on('error', (error) => {
        logger.error('WebSocket error', { error: error.message });
      });

      // Send welcome message
      this.sendMessage(ws, {
        type: 'connected',
        message: 'WebSocket connection established',
      });
    });

    // Initialize Socket.IO server (new functionality)
    this.io = new Server(server, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
      },
    });

    this.io.on('connection', (socket) => {
      logger.info(`Socket.IO user connected: ${socket.id}`);

      this.users.set(socket.id, { id: socket.id, roomId: null, userId: null });

      // Handle join-room event
      socket.on('join-room', (roomId, userId) => {
        this.handleSocketJoinRoom(socket, roomId, userId);
      });

      // Handle WebRTC offer
      socket.on('offer', ({ offer, to }) => {
        logger.info(`Offer from ${socket.id} to ${to}`);
        socket.to(to).emit('offer', {
          offer,
          from: socket.id,
        });
      });

      // Handle WebRTC answer
      socket.on('answer', ({ answer, to }) => {
        logger.info(`Answer from ${socket.id} to ${to}`);
        socket.to(to).emit('answer', {
          answer,
          from: socket.id,
        });
      });

      // Handle ICE candidate
      socket.on('ice-candidate', ({ candidate, to }) => {
        socket.to(to).emit('ice-candidate', {
          candidate,
          from: socket.id,
        });
      });

      // Handle chat message
      socket.on('chat-message', ({ message, to, roomId, userId }) => {
        this.handleChatMessage(socket, { message, to, roomId, userId });
      });

      // Handle call started notification
      socket.on('call-started', ({ roomId, userId }) => {
        logger.info(`call started by ${userId} in room ${roomId}`);

        socket.to(roomId).emit('call-notification', {
          type: 'call-started',
          from: userId || socket.id,
          message: 'Call has started',
        });
      });

      // Handle leave-room event
      socket.on('leave-room', (roomId) => {
        this.handleSocketLeaveRoom(socket, roomId);
      });

      // Handle disconnect
      socket.on('disconnect', () => {
        logger.info(`Socket.IO user disconnected: ${socket.id}`);

        // Clean up userId mapping
        const user = this.users.get(socket.id);
        if (user && user.userId) {
          this.userSocketMap.delete(user.userId);
          logger.info(`Cleaned up userId mapping for ${user.userId}`);
        }

        this.handleSocketLeaveRoom(socket);
        this.users.delete(socket.id);
      });
    });

    logger.info('WebSocket and Socket.IO signaling services initialized');
  }

  /**
   * Handle incoming WebSocket message
   * @param {WebSocket} ws - WebSocket connection
   * @param {Buffer} message - Message buffer
   */
  handleMessage(ws, message) {
    try {
      const data = JSON.parse(message.toString());
      const { type, payload } = data;

      logger.debug('WebSocket message received', { type });

      switch (type) {
        case 'authenticate':
          this.handleAuthentication(ws, payload);
          break;

        case 'offer':
          this.handleOffer(ws, payload);
          break;

        case 'answer':
          this.handleAnswer(ws, payload);
          break;

        case 'ice-candidate':
          this.handleIceCandidate(ws, payload);
          break;

        case 'join-session':
          this.handleJoinSession(ws, payload);
          break;

        case 'leave-session':
          this.handleLeaveSession(ws, payload);
          break;

        default:
          logger.warn('Unknown message type', { type });
          this.sendError(ws, 'Unknown message type');
      }
    } catch (error) {
      logger.error('Error handling message', { error: error.message });
      this.sendError(ws, 'Invalid message format');
    }
  }

  /**
   * Handle authentication
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} payload - Authentication payload
   */
  handleAuthentication(ws, payload) {
    try {
      const { token, sessionId } = payload;
      let username = 'Anonymous';

      // Verify token if provided
      if (token) {
        const decoded = verifyToken(token);
        ws.userId = decoded.userId;
        username = decoded.username || decoded.userId;
      }

      // Create or get session
      let session;
      if (sessionId) {
        session = SessionService.getSession(sessionId);
      } else {
        session = SessionService.createSession({
          userId: ws.userId,
        });
      }

      ws.sessionId = session.id;
      ws.username = username;
      this.clients.set(session.id, ws);

      // Add to online users
      if (ws.userId) {
        this.onlineUsers.set(ws.userId, {
          userId: ws.userId,
          sessionId: session.id,
          username,
          connectedAt: new Date().toISOString(),
        });
      }

      this.sendMessage(ws, {
        type: 'authenticated',
        payload: {
          sessionId: session.id,
          userId: ws.userId,
          username,
        },
      });

      // Broadcast updated user list to all clients
      this.broadcastOnlineUsers();

      logger.info('Client authenticated', {
        sessionId: session.id,
        userId: ws.userId,
        username,
      });
    } catch (error) {
      logger.error('Authentication failed', { error: error.message });
      this.sendError(ws, 'Authentication failed');
    }
  }

  /**
   * Handle WebRTC offer
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} payload - Offer payload
   */
  handleOffer(ws, payload) {
    const { sdp, targetSessionId } = payload;

    if (!isValidSdp(sdp)) {
      return this.sendError(ws, 'Invalid SDP');
    }

    // Update session with local description
    SessionService.updateSession(ws.sessionId, {
      localDescription: sdp,
      peerId: targetSessionId,
    });

    // Forward offer to target peer
    if (targetSessionId) {
      this.forwardToPeer(targetSessionId, {
        type: 'offer',
        payload: {
          sdp,
          fromSessionId: ws.sessionId,
        },
      });
    }

    logger.info('Offer handled', {
      sessionId: ws.sessionId,
      targetSessionId,
    });
  }

  /**
   * Handle WebRTC answer
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} payload - Answer payload
   */
  handleAnswer(ws, payload) {
    const { sdp, targetSessionId } = payload;

    if (!isValidSdp(sdp)) {
      return this.sendError(ws, 'Invalid SDP');
    }

    // Update session with remote description
    SessionService.updateSession(ws.sessionId, {
      remoteDescription: sdp,
    });

    // Forward answer to target peer
    if (targetSessionId) {
      this.forwardToPeer(targetSessionId, {
        type: 'answer',
        payload: {
          sdp,
          fromSessionId: ws.sessionId,
        },
      });
    }

    logger.info('Answer handled', {
      sessionId: ws.sessionId,
      targetSessionId,
    });
  }

  /**
   * Handle ICE candidate
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} payload - ICE candidate payload
   */
  handleIceCandidate(ws, payload) {
    const { candidate, targetSessionId } = payload;

    if (!isValidIceCandidate(candidate)) {
      return this.sendError(ws, 'Invalid ICE candidate');
    }

    // Store ICE candidate
    SessionService.addIceCandidate(ws.sessionId, candidate);

    // Forward to target peer
    if (targetSessionId) {
      this.forwardToPeer(targetSessionId, {
        type: 'ice-candidate',
        payload: {
          candidate,
          fromSessionId: ws.sessionId,
        },
      });
    }

    logger.debug('ICE candidate handled', {
      sessionId: ws.sessionId,
    });
  }

  /**
   * Handle join session
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} payload - Join payload
   */
  handleJoinSession(ws, payload) {
    const { sessionId } = payload;

    const session = SessionService.getSession(sessionId);
    if (!session) {
      return this.sendError(ws, 'Session not found');
    }

    ws.sessionId = sessionId;
    this.clients.set(sessionId, ws);

    this.sendMessage(ws, {
      type: 'session-joined',
      payload: { sessionId },
    });

    logger.info('Client joined session', { sessionId });
  }

  /**
   * Handle leave session
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} _payload - Leave payload (unused)
   */
  handleLeaveSession(ws, _payload) {
    if (ws.sessionId) {
      SessionService.closeSession(ws.sessionId);
      this.clients.delete(ws.sessionId);

      logger.info('Client left session', { sessionId: ws.sessionId });
    }
  }

  /**
   * Handle client disconnect
   * @param {WebSocket} ws - WebSocket connection
   */
  handleDisconnect(ws) {
    if (ws.sessionId) {
      SessionService.closeSession(ws.sessionId);
      this.clients.delete(ws.sessionId);

      // Remove from online users
      if (ws.userId) {
        this.onlineUsers.delete(ws.userId);
        // Broadcast updated user list
        this.broadcastOnlineUsers();
      }

      logger.info('Client disconnected', { sessionId: ws.sessionId, userId: ws.userId });
    }
  }

  /**
   * Forward message to peer
   * @param {string} sessionId - Target session ID
   * @param {Object} message - Message to forward
   */
  forwardToPeer(sessionId, message) {
    const ws = this.clients.get(sessionId);
    if (ws && ws.readyState === ws.OPEN) {
      this.sendMessage(ws, message);
    } else {
      logger.warn('Target peer not connected', { sessionId });
    }
  }

  /**
   * Send message to client
   * @param {WebSocket} ws - WebSocket connection
   * @param {Object} message - Message to send
   */
  sendMessage(ws, message) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * Send error to client
   * @param {WebSocket} ws - WebSocket connection
   * @param {string} error - Error message
   */
  sendError(ws, error) {
    this.sendMessage(ws, {
      type: 'error',
      payload: { error },
    });
  }

  /**
   * Broadcast message to all connected clients
   * @param {Object} message - Message to broadcast
   */
  broadcast(message) {
    this.clients.forEach((ws) => {
      this.sendMessage(ws, message);
    });
  }

  /**
   * Get connected clients count
   * @returns {number}
   */
  getConnectedClientsCount() {
    return this.clients.size;
  }

  /**
   * Broadcast online users list to all connected clients
   */
  broadcastOnlineUsers() {
    const users = Array.from(this.onlineUsers.values());

    this.broadcast({
      type: 'online-users',
      payload: { users },
    });

    logger.debug('Broadcasted online users', { count: users.length });
  }

  /**
   * Get online users list
   * @returns {Array}
   */
  getOnlineUsers() {
    return Array.from(this.onlineUsers.values());
  }

  /**
   * Handle Socket.IO join room
   * @param {Socket} socket - Socket.IO socket
   * @param {string} roomId - Room ID
   * @param {string} userId - User ID
   */
  handleSocketJoinRoom(socket, roomId, userId) {
    logger.info(`${socket.id} (userId: ${userId}) joining room: ${roomId}`);
    logger.info('=======================================');

    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }

    const room = this.rooms.get(roomId);

    // Check if this userId is already connected with a different socket
    if (userId && this.userSocketMap.has(userId)) {
      const oldSocketId = this.userSocketMap.get(userId);
      if (oldSocketId !== socket.id) {
        logger.info(`User ${userId} reconnecting - disconnecting old connection ${oldSocketId}`);

        // Remove old socket from room
        const oldSocket = this.io.sockets.sockets.get(oldSocketId );
        if (oldSocket) {
          room.delete(oldSocketId);
          oldSocket.leave(roomId);
          oldSocket.emit('force-disconnect', { reason: 'reconnected' });
          oldSocket.disconnect(true);
        }

        // Clean up old user data
        this.users.delete(oldSocketId);
      }
    }

    // Update userId mapping
    if (userId) {
      this.userSocketMap.set(userId, socket.id);
      const user = this.users.get(socket.id); 
      if (user) {
        user.userId = userId;
      }
    }

    // Check if user is already in this room
    if (room.has(socket.id)) {
      logger.info(`${socket.id} already in room ${roomId}, skipping join`);
      socket.emit('joined-room', {
        roomId,
        userId: socket.id,
        otherUsers: Array.from(room).filter((id) => id !== socket.id),
      });
      return;
    }

    // Check if room is full (max 2 users)
    if (room.size >= 2) {
      logger.info(`Room ${roomId} is full (${room.size} users)`);
      socket.emit('room-full');
      return;
    }

    socket.join(roomId);
    room.add(socket.id);
    this.users.get(socket.id).roomId = roomId;

    const otherUsers = Array.from(room).filter((id) => id !== socket.id);

    console.log('========== joinded-room', roomId, socket.id, otherUsers);
    socket.emit('joined-room', {
      roomId,
      userId: socket.id,
      otherUsers,
    });

    // Send stored messages to newly joined user
    // NOTE: Disabled to prevent duplicates - client should fetch via HTTP GET
    // if (this.messageHistory.has(roomId)) {
    //   const messages = this.messageHistory.get(roomId);
    //   socket.emit('message-history', messages);
    //   logger.info(`Sent ${messages.length} stored messages to ${socket.id}`);
    // }
    logger.info(
      `Message history available: ${this.messageHistory.has(roomId) ? this.messageHistory.get(roomId).length : 0} messages (client should fetch via HTTP GET)`
    );

    if (otherUsers.length > 0) {
      socket.to(roomId).emit('user-joined', socket.id);
    }

    logger.info(`Room ${roomId} now has ${room.size} user(s): [${Array.from(room).join(', ')}]`);
  }

  /**
   * Handle Socket.IO leave room
   * @param {Socket} socket - Socket.IO socket
   * @param {string} [roomId] - Room ID to leave (optional; falls back to tracked user roomId)
   */
  handleSocketLeaveRoom(socket, roomId) {
    const user = this.users.get(socket.id);

    // Prefer explicit roomId if provided; otherwise fall back to the user's tracked roomId
    const effectiveRoomId = roomId || user?.roomId;

    if (!user || !effectiveRoomId) {
      logger.info(`${socket.id} - no room to leave`);
      return;
    }

    const room = this.rooms.get(effectiveRoomId);

    if (room) {
      room.delete(socket.id);
      socket.to(effectiveRoomId).emit('user-left', socket.id);
      logger.info(`${socket.id} left room ${effectiveRoomId}`);

      if (room.size === 0) {
        this.rooms.delete(effectiveRoomId);
        logger.info(`Room ${effectiveRoomId} deleted (empty)`);
      } else {
        logger.info(
          `Room ${effectiveRoomId} now has ${room.size} user(s): [${Array.from(room).join(', ')}]`
        );
      }
    }

    user.roomId = null;
    socket.leave(effectiveRoomId);
  }

  /**
   * Handle chat message
   * @param {Socket} socket - Socket.IO socket
   * @param {Object} data - Message data
   *
   * NOTE: This handler is DISABLED because the client sends messages via BOTH
   * HTTP POST and Socket.IO events, causing duplicates. The HTTP POST endpoint
   * already handles storage AND broadcasting, so this handler does nothing.
   */
  handleChatMessage(socket, { message, to, roomId, userId }) {
    logger.info(`[Socket.IO Event] Chat message received (IGNORED - HTTP POST handles everything)`);
    logger.info(`[Socket.IO Event] From: ${userId || socket.id} (socket: ${socket.id})`);
    logger.info(`[Socket.IO Event] Room: ${roomId}, To: ${to || 'room'}`);
    logger.info(`[Socket.IO Event] Content: "${message}"`);
    logger.info(`[Socket.IO Event] This message was already broadcast by HTTP POST endpoint`);

    // Do nothing - HTTP POST endpoint already:
    // 1. Stored the message in history
    // 2. Broadcast to ALL users in the room via Socket.IO
    //
    // If we also send here, users will receive the message twice:
    // - Once from HTTP broadcast (to all users in room)
    // - Once from this handler (to specific user)
  }

  /**
   * Get room information
   * @param {string} roomId - Room ID
   * @returns {Object}
   */
  getRoomInfo(roomId) {
    const room = this.rooms.get(roomId);
    return {
      userCount: room ? room.size : 0,
      users: room ? Array.from(room) : [],
    };
  }

  /**
   * Get all rooms
   * @returns {Array}
   */
  getAllRooms() {
    const roomsList = [];
    this.rooms.forEach((users, roomId) => {
      roomsList.push({
        roomId,
        userCount: users.size,
        users: Array.from(users),
      });
    });
    return roomsList;
  }

  /**
   * Get message history for a room
   * @param {string} roomId - Room ID
   * @returns {Array}
   */
  getMessageHistory(roomId) {
    return this.messageHistory.get(roomId) || [];
  }

  /**
   * Save a message
   * @param {string} roomId - Room ID
   * @param {string} message - Message content
   * @param {string} userId - User ID
   * @returns {Object}
   */
  saveMessage(roomId, message, userId) {
    logger.info(`[saveMessage] Saving message to room ${roomId}`);
    logger.info(`[saveMessage] From: ${userId || 'anonymous'}, Content: "${message}"`);

    if (!this.messageHistory.has(roomId)) {
      this.messageHistory.set(roomId, []);
      logger.info(`[saveMessage] Created new message history for room ${roomId}`);
    }

    const messageData = {
      message,
      from: userId || 'anonymous',
      timestamp: Date.now(),
    };

    this.messageHistory.get(roomId).push(messageData);
    const totalMessages = this.messageHistory.get(roomId).length;
    logger.info(`[saveMessage] Message saved (total messages in room: ${totalMessages})`);

    // Keep only last 100 messages per room
    const history = this.messageHistory.get(roomId);
    if (history.length > 100) {
      history.shift();
      logger.info(`[saveMessage] Trimmed old message (keeping last 100)`);
    }

    return messageData;
  }

  /**
   * Check if user has an active connection
   * @param {string} userId - User ID
   * @returns {boolean}
   */
  hasUserConnection(userId) {
    return this.userSocketMap.has(userId);
  }

  /**
   * Get user connection info
   * @param {string} userId - User ID
   * @returns {Object|null}
   */
  getUserConnection(userId) {
    const socketId = this.userSocketMap.get(userId);
    if (!socketId) return null;

    const user = this.users.get(socketId);
    return {
      socketId,
      roomId: user?.roomId || null,
    };
  }

  /**
   * Broadcast a message to all users in a room (including sender)
   * Called from HTTP POST endpoint
   * @param {string} roomId - Room ID
   * @param {Object} messageData - Message data to broadcast
   */
  broadcastMessageToRoom(roomId, messageData) {
    if (!this.io) {
      logger.warn('Socket.IO not initialized, cannot broadcast message');
      return;
    }

    const room = this.rooms.get(roomId);
    const userCount = room ? room.size : 0;

    logger.info(`[HTTP->Socket.IO] Broadcasting message to room ${roomId}`);
    logger.info(
      `[HTTP->Socket.IO] Room has ${userCount} user(s): ${room ? Array.from(room).join(', ') : 'none'}`
    );
    logger.info(
      `[HTTP->Socket.IO] Message from: ${messageData.from}, content: "${messageData.message}"`
    );

    // Emit to ALL users in the room (including sender)
    this.io.to(roomId).emit('chat-message', messageData);

    logger.info(`[HTTP->Socket.IO] Message broadcast complete`);
  }
}

// Singleton instance
export default new SignalingService();
