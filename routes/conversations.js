/**
 * Conversation Routes
 * Endpoints for managing customer-agent conversations
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { ConversationService } from '../models/Conversation.js';
import { AgentService } from '../models/Agent.js';
import { authenticate } from '../middleware/auth.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|txt|mp3|mp4|wav/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Invalid file type'));
  },
});

/**
 * POST /api/conversations
 * Create a new conversation (customer initiates)
 */
router.post('/', authenticate, async (req, res) => {
  try {
    const { customerId, customerName, type, skills } = req.body;

    if (!customerId || !customerName || !type) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate type
    const validTypes = ['chat', 'voice', 'video', 'screenshare'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: 'Invalid conversation type' });
    }

    // Find best available agent
    const agent = AgentService.findBestAgent(skills || []);

    // Create conversation
    const conversation = ConversationService.createConversation({
      customerId,
      customerName,
      type,
      status: agent ? 'waiting' : 'waiting',
      metadata: { requestedSkills: skills || [] },
    });

    // If agent available, assign immediately
    if (agent) {
      ConversationService.assignAgent(conversation.id, agent.id, agent.name);
      AgentService.assignSession(agent.id, conversation.id);

      logger.info('Conversation created and agent assigned', {
        conversationId: conversation.id,
        agentId: agent.id,
      });

      return res.status(201).json({
        message: 'Conversation created and agent assigned',
        conversation: conversation.toJSON(),
        agent: agent.toJSON(),
      });
    }

    logger.info('Conversation created, waiting for agent', {
      conversationId: conversation.id,
    });

    res.status(201).json({
      message: 'Conversation created, waiting for available agent',
      conversation: conversation.toJSON(),
      agent: null,
    });
  } catch (error) {
    logger.error('Error creating conversation', { error: error.message });
    res.status(500).json({ error: 'Failed to create conversation' });
  }
});

/**
 * GET /api/conversations/:conversationId
 * Get conversation details
 */
router.get('/:conversationId', authenticate, (req, res) => {
  try {
    const { conversationId } = req.params;
    const conversation = ConversationService.getConversation(conversationId);

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({ conversation: conversation.toJSON() });
  } catch (error) {
    logger.error('Error fetching conversation', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch conversation' });
  }
});

/**
 * GET /api/conversations/:conversationId/messages
 * Get conversation messages
 */
router.get('/:conversationId/messages', authenticate, (req, res) => {
  try {
    const { conversationId } = req.params;
    const conversation = ConversationService.getConversation(conversationId);

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({
      conversationId: conversation.id,
      messages: conversation.messages,
    });
  } catch (error) {
    logger.error('Error fetching messages', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

/**
 * POST /api/conversations/:conversationId/messages
 * Send a message in conversation
 */
router.post('/:conversationId/messages', authenticate, (req, res) => {
  try {
    const { conversationId } = req.params;
    const { senderId, senderName, senderType, type, content, attachments } = req.body;

    if (!senderId || !senderName || !senderType || !content) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const message = ConversationService.addMessage(conversationId, {
      senderId,
      senderName,
      senderType,
      type: type || 'text',
      content,
      attachments: attachments || [],
    });

    if (!message) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    logger.info('Message sent', { conversationId, messageId: message.id });

    res.status(201).json({
      message: 'Message sent successfully',
      data: message,
    });
  } catch (error) {
    logger.error('Error sending message', { error: error.message });
    res.status(500).json({ error: 'Failed to send message' });
  }
});

/**
 * POST /api/conversations/:conversationId/messages/file
 * Upload file attachment
 */
router.post('/:conversationId/messages/file', authenticate, upload.single('file'), (req, res) => {
  try {
    const { conversationId } = req.params;
    const { senderId, senderName, senderType } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;

    const message = ConversationService.addMessage(conversationId, {
      senderId,
      senderName,
      senderType,
      type: 'file',
      content: req.file.originalname,
      attachments: [
        {
          type: req.file.mimetype,
          url: fileUrl,
          name: req.file.originalname,
          size: req.file.size,
        },
      ],
    });

    if (!message) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    logger.info('File uploaded', {
      conversationId,
      messageId: message.id,
      filename: req.file.filename,
    });

    res.status(201).json({
      message: 'File uploaded successfully',
      data: message,
    });
  } catch (error) {
    logger.error('Error uploading file', { error: error.message });
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

/**
 * PUT /api/conversations/:conversationId/read
 * Mark messages as read
 */
router.put('/:conversationId/read', authenticate, (req, res) => {
  try {
    const { conversationId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    const conversation = ConversationService.markAsRead(conversationId, userId);

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({ message: 'Messages marked as read' });
  } catch (error) {
    logger.error('Error marking messages as read', { error: error.message });
    res.status(500).json({ error: 'Failed to mark messages as read' });
  }
});

/**
 * PUT /api/conversations/:conversationId/end
 * End conversation
 */
router.put('/:conversationId/end', authenticate, (req, res) => {
  try {
    const { conversationId } = req.params;
    const conversation = ConversationService.endConversation(conversationId);

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    // Remove session from agent
    if (conversation.agentId) {
      AgentService.removeSession(conversation.agentId, conversationId);
    }

    logger.info('Conversation ended', { conversationId });

    res.json({
      message: 'Conversation ended successfully',
      conversation: conversation.toJSON(),
    });
  } catch (error) {
    logger.error('Error ending conversation', { error: error.message });
    res.status(500).json({ error: 'Failed to end conversation' });
  }
});

/**
 * POST /api/conversations/:conversationId/rating
 * Add rating and feedback
 */
router.post('/:conversationId/rating', authenticate, (req, res) => {
  try {
    const { conversationId } = req.params;
    const { rating, feedback } = req.body;

    if (rating === undefined) {
      return res.status(400).json({ error: 'Rating is required' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }

    const conversation = ConversationService.addRating(conversationId, rating, feedback);

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    logger.info('Rating added', { conversationId, rating });

    res.json({
      message: 'Rating added successfully',
      conversation: conversation.toJSON(),
    });
  } catch (error) {
    logger.error('Error adding rating', { error: error.message });
    res.status(500).json({ error: 'Failed to add rating' });
  }
});

/**
 * GET /api/conversations/customer/:customerId
 * Get customer's conversations
 */
router.get('/customer/:customerId', authenticate, (req, res) => {
  try {
    const { customerId } = req.params;
    const conversations = ConversationService.getCustomerConversations(customerId);

    res.json({
      conversations: conversations.map((conv) => conv.toJSON()),
    });
  } catch (error) {
    logger.error('Error fetching customer conversations', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

/**
 * GET /api/conversations/agent/:agentId
 * Get agent's conversations
 */
router.get('/agent/:agentId', authenticate, (req, res) => {
  try {
    const { agentId } = req.params;
    const conversations = ConversationService.getAgentConversations(agentId);

    res.json({
      conversations: conversations.map((conv) => conv.toJSON()),
    });
  } catch (error) {
    logger.error('Error fetching agent conversations', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

export default router;
