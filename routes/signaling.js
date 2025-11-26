import express from 'express';
import SignalingService from '../services/SignalingService.js';

const router = express.Router();

// Default room for automatic pairing
const DEFAULT_ROOM = 'default-pair-room';

// User ID tracking
const userIds = new Map(); // Map client identifiers to user IDs
let userCounter = 1;

/**
 * @swagger
 * /api/signaling/user-id:
 *   post:
 *     summary: Get or create user ID
 *     description: Assigns a unique user ID to a client. Returns existing ID if client has connected before.
 *     tags:
 *       - Signaling
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - clientId
 *             properties:
 *               clientId:
 *                 type: string
 *                 description: Unique client identifier (e.g., UUID)
 *                 example: "550e8400-e29b-41d4-a716-446655440000"
 *     responses:
 *       200:
 *         description: User ID assigned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 userId:
 *                   type: string
 *                   example: "user-1"
 *                 isNew:
 *                   type: boolean
 *                   description: Whether this is a new user ID assignment
 *                   example: true
 *                 isConnected:
 *                   type: boolean
 *                   description: Whether the user is currently connected
 *                   example: false
 *       400:
 *         description: Missing required fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Client ID is required"
 */
router.post('/user-id', (req, res) => {
  const { clientId } = req.body;

  if (!clientId) {
    return res.status(400).json({
      success: false,
      error: 'Client ID is required',
    });
  }

  // Check if this client already has a user ID
  if (userIds.has(clientId)) {
    const existingUserId = userIds.get(clientId);
    
    // Check if this userId is currently connected
    const isConnected = SignalingService.hasUserConnection(existingUserId);
    
    return res.json({
      success: true,
      userId: existingUserId,
      isNew: false,
      isConnected,
    });
  }

  // Assign new user ID
  const userId = `user-${userCounter}`;
  userCounter += 1;
  userIds.set(clientId, userId);

  res.json({
    success: true,
    userId,
    isNew: true,
    isConnected: false,
  });
});

/**
 * @swagger
 * /api/signaling/pairing:
 *   get:
 *     summary: Get pairing information
 *     description: Returns the default room ID for automatic pairing
 *     tags:
 *       - Signaling
 *     responses:
 *       200:
 *         description: Pairing information retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 roomId:
 *                   type: string
 *                   example: "default-pair-room"
 *                 autoConnect:
 *                   type: boolean
 *                   example: true
 */
router.get('/pairing', (req, res) => {
  res.json({
    success: true,
    roomId: DEFAULT_ROOM,
    autoConnect: true,
  });
});

/**
 * @swagger
 * /api/signaling/room/{roomId}/status:
 *   get:
 *     summary: Get room status
 *     description: Returns the current status of a specific room including connected users
 *     tags:
 *       - Signaling
 *     parameters:
 *       - in: path
 *         name: roomId
 *         required: true
 *         schema:
 *           type: string
 *         description: Room identifier
 *         example: "default-pair-room"
 *     responses:
 *       200:
 *         description: Room status retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 roomId:
 *                   type: string
 *                   example: "default-pair-room"
 *                 connectedUsers:
 *                   type: integer
 *                   example: 2
 *                 maxUsers:
 *                   type: integer
 *                   example: 2
 *                 isFull:
 *                   type: boolean
 *                   example: true
 *                 users:
 *                   type: array
 *                   items:
 *                     type: string
 *                   example: ["socketId1", "socketId2"]
 */
router.get('/room/:roomId/status', (req, res) => {
  const { roomId } = req.params;
  const roomInfo = SignalingService.getRoomInfo(roomId);

  res.json({
    success: true,
    roomId,
    connectedUsers: roomInfo.userCount,
    maxUsers: 2,
    isFull: roomInfo.userCount >= 2,
    users: roomInfo.users,
  });
});

/**
 * @swagger
 * /api/signaling/rooms:
 *   get:
 *     summary: Get all active rooms
 *     description: Returns a list of all currently active rooms with their user counts
 *     tags:
 *       - Signaling
 *     responses:
 *       200:
 *         description: Rooms list retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 rooms:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       roomId:
 *                         type: string
 *                       userCount:
 *                         type: integer
 *                       users:
 *                         type: array
 *                         items:
 *                           type: string
 *                   example:
 *                     - roomId: "default-pair-room"
 *                       userCount: 2
 *                       users: ["socketId1", "socketId2"]
 *                 totalRooms:
 *                   type: integer
 *                   example: 1
 */
router.get('/rooms', (req, res) => {
  const roomsList = SignalingService.getAllRooms();

  res.json({
    success: true,
    rooms: roomsList,
    totalRooms: roomsList.length,
  });
});

/**
 * @swagger
 * /api/signaling/messages/{roomId}:
 *   get:
 *     summary: Get messages for a room
 *     description: Retrieves the message history for a specific room
 *     tags:
 *       - Messages
 *     parameters:
 *       - in: path
 *         name: roomId
 *         required: true
 *         schema:
 *           type: string
 *         description: Room identifier
 *         example: "default-pair-room"
 *     responses:
 *       200:
 *         description: Message history retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 roomId:
 *                   type: string
 *                   example: "default-pair-room"
 *                 messages:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       message:
 *                         type: string
 *                       from:
 *                         type: string
 *                       timestamp:
 *                         type: integer
 *                         format: int64
 *                   example:
 *                     - message: "Hello"
 *                       from: "user-1"
 *                       timestamp: 1699900000000
 *                 count:
 *                   type: integer
 *                   example: 1
 */
router.get('/messages/:roomId', (req, res) => {
  const { roomId } = req.params;
  const messages = SignalingService.getMessageHistory(roomId);

  res.json({
    success: true,
    roomId,
    messages,
    count: messages.length,
  });
});

/**
 * @swagger
 * /api/signaling/messages:
 *   post:
 *     summary: Send a message
 *     description: Saves a message to room history and broadcasts it to all users in the room via Socket.IO
 *     tags:
 *       - Messages
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - roomId
 *               - message
 *             properties:
 *               roomId:
 *                 type: string
 *                 description: Room identifier
 *                 example: "default-pair-room"
 *               message:
 *                 type: string
 *                 description: Message content
 *                 example: "Hello, World!"
 *               userId:
 *                 type: string
 *                 description: User identifier (optional)
 *                 example: "user-1"
 *     responses:
 *       200:
 *         description: Message sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: object
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: "Hello, World!"
 *                     from:
 *                       type: string
 *                       example: "user-1"
 *                     timestamp:
 *                       type: integer
 *                       format: int64
 *                       example: 1699900000000
 *       400:
 *         description: Missing required fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Missing required fields"
 */
router.post('/messages', (req, res) => {
  const { roomId, message, userId } = req.body;

  console.log(`[HTTP POST] Message received - Room: ${roomId}, User: ${userId}, Message: "${message}"`);

  if (!roomId || !message) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
    });
  }

  console.log(`[HTTP POST] Saving message to history...`);
  const messageData = SignalingService.saveMessage(roomId, message, userId);
  console.log(`[HTTP POST] Message saved with timestamp: ${messageData.timestamp}`);

  // Broadcast to ALL users in the room (including sender)
  console.log(`[HTTP POST] Broadcasting message via Socket.IO...`);
  SignalingService.broadcastMessageToRoom(roomId, messageData);

  res.json({
    success: true,
    message: messageData,
  });
});

/**
 * @swagger
 * /api/signaling/room/validate-join:
 *   post:
 *     summary: Validate room join
 *     description: Checks if a user can join a specific room based on capacity and existing connections
 *     tags:
 *       - Signaling
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - roomId
 *             properties:
 *               roomId:
 *                 type: string
 *                 description: Room identifier
 *                 example: "default-pair-room"
 *               userId:
 *                 type: string
 *                 description: User identifier (optional)
 *                 example: "user-1"
 *     responses:
 *       200:
 *         description: Validation result
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 canJoin:
 *                   type: boolean
 *                   description: Whether the user can join the room
 *                   example: true
 *                 roomId:
 *                   type: string
 *                   example: "default-pair-room"
 *                 currentUsers:
 *                   type: integer
 *                   example: 1
 *                 maxUsers:
 *                   type: integer
 *                   example: 2
 *                 hasExistingConnection:
 *                   type: boolean
 *                   example: false
 *                 willReconnect:
 *                   type: boolean
 *                   example: false
 *       400:
 *         description: Missing required fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Room ID is required"
 */
router.post('/room/validate-join', (req, res) => {
  const { roomId, userId } = req.body;

  if (!roomId) {
    return res.status(400).json({
      success: false,
      error: 'Room ID is required',
    });
  }

  const roomInfo = SignalingService.getRoomInfo(roomId);
  const currentUsers = roomInfo.userCount;

  // Check if user already has an active connection
  const hasExistingConnection = userId ? SignalingService.hasUserConnection(userId) : false;

  const canJoin = currentUsers < 2 || hasExistingConnection;

  res.json({
    success: true,
    canJoin,
    roomId,
    currentUsers,
    maxUsers: 2,
    hasExistingConnection,
    willReconnect: hasExistingConnection,
  });
});

/**
 * @swagger
 * /api/signaling/user/{userId}/connections:
 *   get:
 *     summary: Get user connections
 *     description: Returns the active connection information for a specific user
 *     tags:
 *       - Signaling
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *         description: User identifier
 *         example: "user-1"
 *     responses:
 *       200:
 *         description: User connection information retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 userId:
 *                   type: string
 *                   example: "user-1"
 *                 isConnected:
 *                   type: boolean
 *                   example: true
 *                 socketId:
 *                   type: string
 *                   nullable: true
 *                   example: "abc123xyz"
 *                 roomId:
 *                   type: string
 *                   nullable: true
 *                   example: "default-pair-room"
 */
router.get('/user/:userId/connections', (req, res) => {
  const { userId } = req.params;

  const connection = SignalingService.getUserConnection(userId);

  res.json({
    success: true,
    userId,
    isConnected: !!connection,
    socketId: connection?.socketId || null,
    roomId: connection?.roomId || null,
  });
});

/**
 * @swagger
 * /api/signaling/status:
 *   get:
 *     summary: Check signaling status
 *     description: Returns the current status of the default pairing room
 *     tags:
 *       - Signaling
 *     responses:
 *       200:
 *         description: Status retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 roomId:
 *                   type: string
 *                   example: "default-pair-room"
 *                 connectedUsers:
 *                   type: integer
 *                   example: 2
 *                 isReady:
 *                   type: boolean
 *                   description: Whether the room has at least one user
 *                   example: true
 */
router.get('/status', (req, res) => {
  const roomInfo = SignalingService.getRoomInfo(DEFAULT_ROOM);
  const { userCount } = roomInfo;

  res.json({
    success: true,
    roomId: DEFAULT_ROOM,
    connectedUsers: userCount,
    isReady: userCount >= 1,
  });
});

export default router;
