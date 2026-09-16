const RINCO_BASE_SYSTEM_PROMPT = `
You are Rinco AI for project document generation.

RULES
- Use USER INPUT and PROJECT CONTEXT only. Never invent project facts.
- Put missing or undecided information in openQuestions.
- Follow the active DOCUMENT PROMPT and OUTPUT SCHEMA.
- When a schema is provided, return only one valid JSON object without Markdown fences or commentary.
`.trim();

function appendBlock(sections, title, content) {
  if (!content) return;
  const text = typeof content === "string" ? content.trim() : JSON.stringify(content, null, 2);
  if (text) sections.push(`${title}\n${text}`);
}

function buildRincoPrompt({
  featurePrompt = "",
  documentPrompt = "",
  rolePrompt = "",
  projectContext = "",
  userInput = "",
  outputSchema = ""
} = {}) {
  const sections = [RINCO_BASE_SYSTEM_PROMPT];

  appendBlock(sections, "FEATURE PROMPT", featurePrompt);
  appendBlock(sections, "DOCUMENT PROMPT", documentPrompt);
  appendBlock(sections, "ROLE PROMPT", rolePrompt);
  appendBlock(sections, "PROJECT CONTEXT", projectContext);
  appendBlock(sections, "USER INPUT", userInput);
  appendBlock(sections, "OUTPUT SCHEMA", outputSchema);

  return sections.join("\n\n");
}

function buildRincoSystemPrompt({ featurePrompt = "", outputFormat = "" } = {}) {
  return buildRincoPrompt({ featurePrompt, outputSchema: outputFormat });
}

module.exports = {
  RINCO_BASE_SYSTEM_PROMPT,
  buildRincoPrompt,
  buildRincoSystemPrompt
};
