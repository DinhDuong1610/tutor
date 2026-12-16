export function parseShotSpec(spec) {
  const separator = spec.indexOf("=");
  if (separator < 1 || separator === spec.length - 1) {
    throw new Error("Expected screenshot name=path");
  }
  return [spec.slice(0, separator), spec.slice(separator + 1)];
}
