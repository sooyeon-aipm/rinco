function valueMatchesType(value, expectedType) {
  const types = Array.isArray(expectedType) ? expectedType : [expectedType];
  return types.some((type) => {
    if (type === "null") return value === null;
    if (type === "array") return Array.isArray(value);
    if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
    if (type === "integer") return Number.isInteger(value);
    return typeof value === type;
  });
}

function validateValue(value, schema, path, errors) {
  if (!schema || typeof schema !== "object") return;
  if (schema.type && !valueMatchesType(value, schema.type)) {
    errors.push(`${path}: 타입이 올바르지 않습니다.`);
    return;
  }
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: 허용되지 않은 값입니다.`);
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: 최솟값보다 작습니다.`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: 최댓값보다 큽니다.`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: 항목 수가 너무 적습니다.`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: 항목 수가 너무 많습니다.`);
    value.forEach((item, index) => validateValue(item, schema.items, `${path}[${index}]`, errors));
    return;
  }
  if (value && typeof value === "object") {
    (schema.required || []).forEach((key) => {
      if (!(key in value)) errors.push(`${path}.${key}: 필수 값이 없습니다.`);
    });
    Object.entries(value).forEach(([key, child]) => {
      if (schema.additionalProperties === false && !schema.properties?.[key]) {
        errors.push(`${path}.${key}: 정의되지 않은 값입니다.`);
      } else if (schema.properties?.[key]) {
        validateValue(child, schema.properties[key], `${path}.${key}`, errors);
      }
    });
  }
}

function extractJson(rawText) {
  const text = String(rawText || "").trim();
  try {
    return JSON.parse(text);
  } catch (error) {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced) return JSON.parse(fenced[1]);
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
    throw error;
  }
}

function parseStructuredOutput(rawText, outputSchema) {
  let data;
  try {
    data = extractJson(rawText);
  } catch (_) {
    const error = new Error("AI 응답이 올바른 JSON 형식이 아닙니다.");
    error.code = "invalid_ai_json";
    throw error;
  }

  const errors = [];
  validateValue(data, outputSchema?.schema || outputSchema, "$", errors);
  if (errors.length) {
    const error = new Error("AI 응답이 출력 스키마와 일치하지 않습니다.");
    error.code = "invalid_ai_schema";
    error.validationErrors = errors;
    throw error;
  }
  return data;
}

module.exports = { parseStructuredOutput, validateValue };
