const projectChat = require("./project-chat");
const prd = require("./prd");
const featureSpec = require("./feature-spec");
const screenSpec = require("./screen-spec");
const roleReview = require("./role-review");
const reviewFeedback = require("./review-feedback");
const nextAction = require("./next-action");
const screenSpecProposal = require("./screen-spec-proposal");
const prdSectionProposals = require("./prd-section-proposals");

const OUTPUT_SCHEMAS = Object.freeze({
  [projectChat.OUTPUT_SCHEMA.name]: projectChat.OUTPUT_SCHEMA,
  [prd.OUTPUT_SCHEMA.name]: prd.OUTPUT_SCHEMA,
  [featureSpec.OUTPUT_SCHEMA.name]: featureSpec.OUTPUT_SCHEMA,
  [screenSpec.OUTPUT_SCHEMA.name]: screenSpec.OUTPUT_SCHEMA,
  [roleReview.OUTPUT_SCHEMA.name]: roleReview.OUTPUT_SCHEMA,
  [reviewFeedback.OUTPUT_SCHEMA.name]: reviewFeedback.OUTPUT_SCHEMA,
  [nextAction.OUTPUT_SCHEMA.name]: nextAction.OUTPUT_SCHEMA,
  [screenSpecProposal.OUTPUT_SCHEMA.name]: screenSpecProposal.OUTPUT_SCHEMA,
  [prdSectionProposals.OUTPUT_SCHEMA.name]: prdSectionProposals.OUTPUT_SCHEMA
});

function getOutputSchema(key) {
  return OUTPUT_SCHEMAS[key] || null;
}

function listOutputSchemas() {
  return Object.values(OUTPUT_SCHEMAS).map(({ name, description }) => ({ name, description }));
}

module.exports = { OUTPUT_SCHEMAS, getOutputSchema, listOutputSchemas };
