// Some dashboard imports preserve the quotation marks from a dotenv line.
export function legalValue(value) {
  return (value ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
}

export function contactEmail(env) {
  const value = legalValue(env.NEXT_CONTACT) || legalValue(env.NEXT_PUBLIC_CONTACT);
  return /^[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+$/.test(value) ? value : "";
}
