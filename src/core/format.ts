export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** 02 Dec, 10:41:07 */
export function fmt(value: string | number | null | undefined): string {
  if (value == null || value === "") return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export interface Duration {
  permanent: boolean;
  months: number;
  days: number;
}

export function durTxt(d: Duration): string {
  if (d.permanent) return "Permanent access";
  return [d.months ? plural(d.months, "month") : "", d.days ? plural(d.days, "day") : ""].filter(Boolean).join(" and ") || "Not set";
}

/** When access ends, counted from when it became active. */
export function expTxt(d: Duration, activeAt: string | null): string {
  if (d.permanent) return "Never";
  const date = new Date(activeAt ?? Date.now());
  date.setMonth(date.getMonth() + d.months);
  date.setDate(date.getDate() + d.days);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const euroFormatter = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export const money = (n: number) => euroFormatter.format(n);

/** A calendar date (yyyy-mm-dd) such as a start date or last working day, e.g. "Thu, 24 Dec 2026". */
export const dayLabel = (iso: string | null | undefined): string => (iso ? new Date(`${iso}T00:00:00Z`)
  .toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "");
