export function jsonError(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  // Composio error text can echo part of the API key, so never log it for auth failures.
  if (!/API key|credentials/i.test(message)) console.error(error);
  return Response.json({ error: message }, { status });
}
