/**
 * Agent Routes
 * Endpoints for agent management
 */

import express from 'express';
import { AgentService } from '../models/Agent.js';
import { authenticate } from '../middleware/auth.js';
import logger from '../utils/logger.js';

const router = express.Router();

/**
 * GET /api/agents/availability
 * Check if any agents are available
 */
router.get('/availability', (req, res) => {
  try {
    const availableAgents = AgentService.getAvailableAgents();

    res.json({
      available: availableAgents.length > 0,
      count: availableAgents.length,
      agents: availableAgents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        avatar: agent.avatar,
        rating: agent.rating,
        skills: agent.skills,
      })),
    });
  } catch (error) {
    logger.error('Error checking agent availability', { error: error.message });
    res.status(500).json({ error: 'Failed to check availability' });
  }
});

/**
 * GET /api/agents
 * Get all agents
 */
router.get('/', authenticate, (req, res) => {
  try {
    const agents = AgentService.getAllAgents();

    res.json({
      agents: agents.map((agent) => agent.toJSON()),
    });
  } catch (error) {
    logger.error('Error fetching agents', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch agents' });
  }
});

/**
 * GET /api/agents/available
 * Get available agents
 */
router.get('/available', (req, res) => {
  try {
    const { skills } = req.query;
    const skillsArray = skills ? skills.split(',') : [];

    let agents = AgentService.getAvailableAgents();

    // Filter by skills if provided
    if (skillsArray.length > 0) {
      agents = agents.filter((agent) => skillsArray.some((skill) => agent.skills.includes(skill)));
    }

    res.json({
      agents: agents.map((agent) => agent.toJSON()),
    });
  } catch (error) {
    logger.error('Error fetching available agents', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch available agents' });
  }
});

/**
 * GET /api/agents/:agentId
 * Get agent by ID
 */
router.get('/:agentId', authenticate, (req, res) => {
  try {
    const { agentId } = req.params;
    const agent = AgentService.getAgent(agentId);

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    res.json({ agent: agent.toJSON() });
  } catch (error) {
    logger.error('Error fetching agent', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch agent' });
  }
});

/**
 * POST /api/agents
 * Create or register agent
 */
router.post('/', authenticate, (req, res) => {
  try {
    const { id, userId, name, email, avatar, skills, maxConcurrentSessions } = req.body;

    if (!id || !userId || !name || !email) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const agent = AgentService.createAgent({
      id,
      userId,
      name,
      email,
      avatar,
      skills: skills || [],
      maxConcurrentSessions: maxConcurrentSessions || 5,
      status: 'available',
    });

    logger.info('Agent created', { agentId: agent.id, name: agent.name });

    res.status(201).json({
      message: 'Agent created successfully',
      agent: agent.toJSON(),
    });
  } catch (error) {
    logger.error('Error creating agent', { error: error.message });
    res.status(500).json({ error: 'Failed to create agent' });
  }
});

/**
 * PUT /api/agents/:agentId/status
 * Update agent status
 */
router.put('/:agentId/status', authenticate, (req, res) => {
  try {
    const { agentId } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const validStatuses = ['offline', 'available', 'busy', 'away'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const agent = AgentService.updateAgentStatus(agentId, status);

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    logger.info('Agent status updated', { agentId, status });

    res.json({
      message: 'Status updated successfully',
      agent: agent.toJSON(),
    });
  } catch (error) {
    logger.error('Error updating agent status', { error: error.message });
    res.status(500).json({ error: 'Failed to update status' });
  }
});

/**
 * POST /api/agents/find-best
 * Find best available agent
 */
router.post('/find-best', (req, res) => {
  try {
    const { skills } = req.body;

    const agent = AgentService.findBestAgent(skills || []);

    if (!agent) {
      return res.json({
        available: false,
        agent: null,
        message: 'No agents available at the moment',
      });
    }

    res.json({
      available: true,
      agent: agent.toJSON(),
    });
  } catch (error) {
    logger.error('Error finding best agent', { error: error.message });
    res.status(500).json({ error: 'Failed to find agent' });
  }
});

/**
 * DELETE /api/agents/:agentId
 * Delete agent
 */
router.delete('/:agentId', authenticate, (req, res) => {
  try {
    const { agentId } = req.params;

    const deleted = AgentService.deleteAgent(agentId);

    if (!deleted) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    logger.info('Agent deleted', { agentId });

    res.json({ message: 'Agent deleted successfully' });
  } catch (error) {
    logger.error('Error deleting agent', { error: error.message });
    res.status(500).json({ error: 'Failed to delete agent' });
  }
});

export default router;
