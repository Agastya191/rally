import * as chrono from "chrono-node";
import { DateTime, IANAZone } from "luxon";

export const DEFAULT_TIMEZONE = "UTC";

const ALL_ZONES: string[] = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((z) => z !== "UTC")];

export function isValidZone(zone: string): boolean {
  return IANAZone.isValidZone(zone);
}

/** Up to 25 time zone names matching what the user has typed, for autocomplete. */
export function suggestZones(query: string): string[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, "_");
  if (!q) return ["UTC", "America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];
  return ALL_ZONES.filter((z) => z.toLowerCase().includes(q)).slice(0, 25);
}

/**
 * Parses natural language like "friday 8pm", "tomorrow 18:30" or "2026-12-31 21:00"
 * as a wall-clock time in `zone`. If the text names its own zone ("8pm EST"), that wins.
 * Returns unix seconds, or null if nothing could be parsed.
 */
export function parseWhen(text: string, zone: string): number | null {
  // chrono reads the reference date's local fields, so hand it "now" as seen in the target zone.
  const now = DateTime.now().setZone(zone);
  const ref = new Date(now.year, now.month - 1, now.day, now.hour, now.minute, now.second);
  const result = chrono.parse(text, ref, { forwardDate: true })[0];
  if (!result) return null;

  const s = result.start;
  if (s.isCertain("timezoneOffset")) return Math.floor(s.date().getTime() / 1000);

  const dt = DateTime.fromObject(
    {
      year: s.get("year") ?? now.year,
      month: s.get("month") ?? now.month,
      day: s.get("day") ?? now.day,
      hour: s.get("hour") ?? 0,
      minute: s.get("minute") ?? 0,
    },
    { zone },
  );
  return dt.isValid ? Math.floor(dt.toSeconds()) : null;
}
