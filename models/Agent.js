/**
 * Agent Model
 * Represents a live agent in the system
 */

const agents = new Map(); // In-memory storage (use database in production)

class Agent {
  constructor(data) {
    this.id = data.id;
    this.userId = data.userId;
    this.name = data.name;
    this.email = data.email;
    this.avatar = data.avatar || null;
    this.status = data.status || 'offline'; // offline, available, busy, away
    this.skills = data.skills || [];
    this.currentSessions = [];
    this.maxConcurrentSessions = data.maxConcurrentSessions || 5;
    this.rating = data.rating || 0;
    this.totalChats = data.totalChats || 0;
    this.createdAt = new Date();
    this.lastActiveAt = new Date();
  }

  /**
   * Check if agent is available
   */
  isAvailable() {
    return this.status === 'available' && this.currentSessions.length < this.maxConcurrentSessions;
  }

  /**
   * Add session to agent
   */
  addSession(sessionId) {
    if (!this.currentSessions.includes(sessionId)) {
      this.currentSessions.push(sessionId);
      if (this.currentSessions.length >= this.maxConcurrentSessions) {
        this.status = 'busy';
      }
    }
  }

  /**
   * Remove session from agent
   */
  removeSession(sessionId) {
    this.currentSessions = this.currentSessions.filter((id) => id !== sessionId);
    if (this.currentSessions.length < this.maxConcurrentSessions && this.status === 'busy') {
      this.status = 'available';
    }
  }

  /**
   * Update agent status
   */
  updateStatus(status) {
    const validStatuses = ['offline', 'available', 'busy', 'away'];
    if (validStatuses.includes(status)) {
      this.status = status;
      this.lastActiveAt = new Date();
    }
  }

  /**
   * Convert to JSON
   */
  toJSON() {
    return {
      id: this.id,
      userId: this.userId,
      name: this.name,
      email: this.email,
      avatar: this.avatar,
      status: this.status,
      skills: this.skills,
      currentSessions: this.currentSessions.length,
      maxConcurrentSessions: this.maxConcurrentSessions,
      rating: this.rating,
      totalChats: this.totalChats,
      isAvailable: this.isAvailable(),
      lastActiveAt: this.lastActiveAt,
    };
  }
}

/**
 * Agent Service
 */
export const AgentService = {
  /**
   * Create or update agent
   */
  createAgent(data) {
    const agent = new Agent(data);
    agents.set(agent.id, agent);
    return agent;
  },

  /**
   * Get agent by ID
   */
  getAgent(agentId) {
    return agents.get(agentId);
  },

  /**
   * Get all agents
   */
  getAllAgents() {
    return Array.from(agents.values());
  },

  /**
   * Get available agents
   */
  getAvailableAgents() {
    return Array.from(agents.values()).filter((agent) => agent.isAvailable());
  },

  /**
   * Get agent by user ID
   */
  getAgentByUserId(userId) {
    return Array.from(agents.values()).find((agent) => agent.userId === userId);
  },

  /**
   * Update agent status
   */
  updateAgentStatus(agentId, status) {
    const agent = agents.get(agentId);
    if (agent) {
      agent.updateStatus(status);
      return agent;
    }
    return null;
  },

  /**
   * Assign session to agent
   */
  assignSession(agentId, sessionId) {
    const agent = agents.get(agentId);
    if (agent) {
      agent.addSession(sessionId);
      return agent;
    }
    return null;
  },

  /**
   * Remove session from agent
   */
  removeSession(agentId, sessionId) {
    const agent = agents.get(agentId);
    if (agent) {
      agent.removeSession(sessionId);
      return agent;
    }
    return null;
  },

  /**
   * Find best available agent
   */
  findBestAgent(skills = []) {
    const availableAgents = this.getAvailableAgents();

    if (availableAgents.length === 0) {
      return null;
    }

    // If skills specified, filter by skills
    if (skills.length > 0) {
      const matchingAgents = availableAgents.filter((agent) =>
        skills.some((skill) => agent.skills.includes(skill))
      );
      if (matchingAgents.length > 0) {
        // Return agent with least sessions
        return matchingAgents.sort(
          (a, b) => a.currentSessions.length - b.currentSessions.length
        )[0];
      }
    }

    // Return agent with least sessions
    return availableAgents.sort((a, b) => a.currentSessions.length - b.currentSessions.length)[0];
  },

  /**
   * Delete agent
   */
  deleteAgent(agentId) {
    return agents.delete(agentId);
  },
};

export default Agent;
