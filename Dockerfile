# Multi-stage Dockerfile for ReadyNow signaling server

# --- Builder stage ---
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

# Install build dependencies
RUN apk add --no-cache python3 make g++ curl

# Copy package metadata
COPY package*.json ./

# Install all dependencies (including dev) for lint/tests if needed
RUN npm install

# Copy source code
COPY . .

# Optionally run tests/lint here (kept commented to avoid slowing CI by default)
# RUN npm test

# Remove dev dependencies to prepare production node_modules
RUN npm prune --omit=dev


# --- Runtime stage ---
FROM node:20-alpine AS runtime

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /usr/src/app

# Install curl for HEALTHCHECK
RUN apk add --no-cache curl

# Copy only production node_modules and source from builder
COPY --from=builder /usr/src/app/node_modules ./node_modules
COPY --from=builder /usr/src/app/. ./

# Expose configurable HTTP/WebSocket port
EXPOSE 8080

# Healthcheck endpoint
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD sh -c "curl -f http://localhost:${PORT:-8080}/health || exit 1"

# Default command: start the Express/WebSocket server
CMD ["npm", "start"]
