/**
 * Conversation Model
 * Represents a customer-agent conversation/session
 */

import { v4 as uuidv4 } from 'uuid';

const conversations = new Map(); // In-memory storage (use database in production)

class Conversation {
  constructor(data) {
    this.id = data.id || uuidv4();
    this.customerId = data.customerId;
    this.customerName = data.customerName;
    this.agentId = data.agentId || null;
    this.agentName = data.agentName || null;
    this.type = data.type || 'chat'; // chat, voice, video, screenshare
    this.status = data.status || 'waiting'; // waiting, active, ended
    this.messages = [];
    this.startedAt = new Date();
    this.endedAt = null;
    this.duration = 0;
    this.rating = null;
    this.feedback = null;
    this.metadata = data.metadata || {};
  }

  /**
   * Add message to conversation
   */
  addMessage(message) {
    const msg = {
      id: uuidv4(),
      conversationId: this.id,
      senderId: message.senderId,
      senderName: message.senderName,
      senderType: message.senderType, // customer, agent
      type: message.type || 'text', // text, file, emoji, voice, system
      content: message.content,
      attachments: message.attachments || [],
      timestamp: new Date(),
      read: false,
    };
    this.messages.push(msg);
    return msg;
  }

  /**
   * Assign agent to conversation
   */
  assignAgent(agentId, agentName) {
    this.agentId = agentId;
    this.agentName = agentName;
    this.status = 'active';

    // Add system message
    this.addMessage({
      senderId: 'system',
      senderName: 'System',
      senderType: 'system',
      type: 'system',
      content: `${agentName} has joined the conversation`,
    });
  }

  /**
   * End conversation
   */
  end() {
    this.status = 'ended';
    this.endedAt = new Date();
    this.duration = Math.floor((this.endedAt - this.startedAt) / 1000); // seconds

    // Add system message
    this.addMessage({
      senderId: 'system',
      senderName: 'System',
      senderType: 'system',
      type: 'system',
      content: 'Conversation ended',
    });
  }

  /**
   * Add rating and feedback
   */
  addRating(rating, feedback) {
    this.rating = rating;
    this.feedback = feedback;
  }

  /**
   * Mark messages as read
   */
  markAsRead(userId) {
    this.messages.forEach((msg) => {
      if (msg.senderId !== userId) {
        msg.read = true;
      }
    });
  }

  /**
   * Get unread message count for user
   */
  getUnreadCount(userId) {
    return this.messages.filter((msg) => msg.senderId !== userId && !msg.read).length;
  }

  /**
   * Convert to JSON
   */
  toJSON() {
    return {
      id: this.id,
      customerId: this.customerId,
      customerName: this.customerName,
      agentId: this.agentId,
      agentName: this.agentName,
      type: this.type,
      status: this.status,
      messageCount: this.messages.length,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      duration: this.duration,
      rating: this.rating,
      feedback: this.feedback,
      metadata: this.metadata,
    };
  }

  /**
   * Convert to JSON with messages
   */
  toJSONWithMessages() {
    return {
      ...this.toJSON(),
      messages: this.messages,
    };
  }
}

/**
 * Conversation Service
 */
export const ConversationService = {
  /**
   * Create conversation
   */
  createConversation(data) {
    const conversation = new Conversation(data);
    conversations.set(conversation.id, conversation);
    return conversation;
  },

  /**
   * Get conversation by ID
   */
  getConversation(conversationId) {
    return conversations.get(conversationId);
  },

  /**
   * Get all conversations
   */
  getAllConversations() {
    return Array.from(conversations.values());
  },

  /**
   * Get conversations by customer ID
   */
  getCustomerConversations(customerId) {
    return Array.from(conversations.values()).filter((conv) => conv.customerId === customerId);
  },

  /**
   * Get conversations by agent ID
   */
  getAgentConversations(agentId) {
    return Array.from(conversations.values()).filter((conv) => conv.agentId === agentId);
  },

  /**
   * Get active conversations
   */
  getActiveConversations() {
    return Array.from(conversations.values()).filter((conv) => conv.status === 'active');
  },

  /**
   * Get waiting conversations
   */
  getWaitingConversations() {
    return Array.from(conversations.values()).filter((conv) => conv.status === 'waiting');
  },

  /**
   * Add message to conversation
   */
  addMessage(conversationId, message) {
    const conversation = conversations.get(conversationId);
    if (conversation) {
      return conversation.addMessage(message);
    }
    return null;
  },

  /**
   * Assign agent to conversation
   */
  assignAgent(conversationId, agentId, agentName) {
    const conversation = conversations.get(conversationId);
    if (conversation) {
      conversation.assignAgent(agentId, agentName);
      return conversation;
    }
    return null;
  },

  /**
   * End conversation
   */
  endConversation(conversationId) {
    const conversation = conversations.get(conversationId);
    if (conversation) {
      conversation.end();
      return conversation;
    }
    return null;
  },

  /**
   * Add rating
   */
  addRating(conversationId, rating, feedback) {
    const conversation = conversations.get(conversationId);
    if (conversation) {
      conversation.addRating(rating, feedback);
      return conversation;
    }
    return null;
  },

  /**
   * Mark messages as read
   */
  markAsRead(conversationId, userId) {
    const conversation = conversations.get(conversationId);
    if (conversation) {
      conversation.markAsRead(userId);
      return conversation;
    }
    return null;
  },

  /**
   * Delete conversation
   */
  deleteConversation(conversationId) {
    return conversations.delete(conversationId);
  },
};

export default Conversation;
