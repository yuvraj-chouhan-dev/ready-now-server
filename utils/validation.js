/**
 * Validate SIP URI format
 * @param {string} uri - SIP URI to validate
 * @returns {boolean}
 */
export const isValidSipUri = (uri) => {
  if (!uri || typeof uri !== 'string') return false;
  const sipUriPattern = /^sip:[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return sipUriPattern.test(uri);
};

/**
 * Validate WebRTC session description
 * @param {Object} sdp - Session description object
 * @returns {boolean}
 */
export const isValidSdp = (sdp) => {
  if (!sdp || typeof sdp !== 'object') return false;
  return sdp.type && sdp.sdp && ['offer', 'answer', 'pranswer', 'rollback'].includes(sdp.type);
};

/**
 * Validate ICE candidate
 * @param {Object} candidate - ICE candidate object
 * @returns {boolean}
 */
export const isValidIceCandidate = (candidate) => {
  if (!candidate || typeof candidate !== 'object') return false;
  return candidate.candidate && typeof candidate.sdpMLineIndex === 'number' && candidate.sdpMid;
};

/**
 * Sanitize user input
 * @param {string} input - User input to sanitize
 * @returns {string}
 */
export const sanitizeInput = (input) => {
  if (typeof input !== 'string') return '';
  return input.trim().replace(/[<>]/g, '');
};

/**
 * Validate call routing request
 * @param {Object} data - Routing request data
 * @returns {Object} { valid: boolean, errors: string[] }
 */
export const validateRoutingRequest = (data) => {
  const errors = [];

  if (!data.callerId) {
    errors.push('callerId is required');
  }

  if (!data.targetNumber && !data.targetUri) {
    errors.push('targetNumber or targetUri is required');
  }

  if (data.targetUri && !isValidSipUri(data.targetUri)) {
    errors.push('Invalid SIP URI format');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};
