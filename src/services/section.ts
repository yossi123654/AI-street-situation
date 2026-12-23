import type { Freshness, Section, SourceInfo } from "@/lib/types";

/** Keeps the first entry per provider, in order. */
export function uniqueSources(sources: SourceInfo[]): SourceInfo[] {
  const seen = new Map<string, SourceInfo>();
  for (const source of sources)
    if (!seen.has(source.providerId)) seen.set(source.providerId, source);
  return [...seen.values()];
}

/**
 * Builds one section of a report. A failure becomes "unavailable" instead of
 * an exception, so the other sections still reach the user.
 */
export async function section<T>(
  /** Shown in the server log, e.g. "trip weather". */
  name: string,
  /** False when no provider is configured for this section. */
  available: boolean,
  /** Resolves to null when the provider answered but had no data for this place. */
  load: () => Promise<{ data: T; freshness: Freshness; sources: SourceInfo[] } | null>,
): Promise<Section<T>> {
  if (!available) return { status: "unavailable", reason: "not_configured" };
  try {
    const result = await load();
    return result ? { status: "ok", ...result } : { status: "unavailable", reason: "no_data" };
  } catch (error) {
    console.warn(`[report] ${name} failed:`, error);
    return {
      status: "unavailable",
      reason: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
