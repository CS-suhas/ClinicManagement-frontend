export default function normalizeSpec(spec) {
  normalizeNumbers(spec);
  return spec;
}

function normalizeNumbers(node) {
  if (Array.isArray(node)) {
    for (const item of node) normalizeNumbers(item);
    return;
  }
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node.type)) {
    const numeric = node.type.find((t) => t === "integer" || t === "number");
    if (numeric && node.type.includes("string")) {
      const rest = node.type.filter((t) => t !== "string");
      node.type = rest.length === 1 ? rest[0] : rest;
      delete node.pattern;
    }
  }
  for (const value of Object.values(node)) normalizeNumbers(value);
}
