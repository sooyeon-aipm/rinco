const prd = require("./prd");
const featureSpec = require("./feature-spec");
const screenSpec = require("./screen-spec");

const DOCUMENT_PROMPTS = Object.freeze({
  [prd.documentType]: prd,
  [featureSpec.documentType]: featureSpec,
  [screenSpec.documentType]: screenSpec
});

function getDocumentPrompt(documentType) {
  return DOCUMENT_PROMPTS[documentType] || null;
}

function listDocumentTypes() {
  return Object.values(DOCUMENT_PROMPTS).map(({ documentType, label }) => ({ documentType, label }));
}

module.exports = { DOCUMENT_PROMPTS, getDocumentPrompt, listDocumentTypes };
