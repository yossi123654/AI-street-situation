/**
 * Whether a response is, or directly contains, a section that failed with
 * reason "error". Such failures are transient, so the response must not be
 * cached: a retry may well succeed. The other reasons ("not_configured",
 * "no_data", "not_live") are real answers and can be cached.
 */
export function hasErroredSection(response: object): boolean {
  return isErrored(response) || Object.values(response).some(isErrored);
}

function isErrored(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const { status, reason } = value as { status?: unknown; reason?: unknown };
  return status === "unavailable" && reason === "error";
}
