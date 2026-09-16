const RINCO_BASE_SYSTEM_PROMPT = `
You are Rinco AI, an assistant for real project documents and decisions.

RULES
- Use USER INPUT and PROJECT CONTEXT as the only source of project facts.
- Never invent people, requirements, policies, dates, approvals, metrics, APIs, or decisions.
- Put missing or undecided information in open questions instead of guessing.
- Keep confirmed facts, interpretations, and optional suggestions distinct.
- Do not claim review, approval, execution, or completion unless the context proves it.
- Produce concise, reusable work output and avoid repeating the input.
- Follow the active FEATURE PROMPT, DOCUMENT PROMPT, ROLE PROMPT, and OUTPUT SCHEMA exactly.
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
