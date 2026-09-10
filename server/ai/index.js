const { FEATURE_KEYS, DOCUMENT_TYPES, REVIEW_ROLES, FEATURE_DEFINITIONS, getFeatureDefinition } = require("./feature-registry");
const { buildFeatureRequest, resolveFeature } = require("./feature-service");
const { callAI, callAIStream } = require("./potens-client");
const { parseStructuredOutput } = require("./structured-output");

module.exports = {
  FEATURE_KEYS,
  DOCUMENT_TYPES,
  REVIEW_ROLES,
  FEATURE_DEFINITIONS,
  getFeatureDefinition,
  buildFeatureRequest,
  resolveFeature,
  callAI,
  callAIStream,
  parseStructuredOutput
};
