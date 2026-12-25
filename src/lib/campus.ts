export type Purpose = string;

export const EMAIL_DOMAIN = "venue-booking-pec.vercel.app";

export function usernameToEmail(username: string) {
  return `${username.trim().toLowerCase()}@${EMAIL_DOMAIN}`;
}

/** "14:00:00" | "14:00" -> "2:00 PM" */
export function formatTime(value: string) {
  const [hStr, mStr] = value.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr ?? "00"} ${suffix}`;
}

export function formatRange(start: string, end: string) {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function toHHMM(value: string) {
  return value.slice(0, 5);
}

export function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString(undefined, {

    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function todayISO() {
  const now = new Date();
  return toISODate(now);
}

export function toISODate(date: Date) {
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

export function minutesBetween(start: string, end: string) {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  return toMin(end) - toMin(start);
}

/** Count whitespace-separated words (not characters). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export const MIN_REPORT_WORDS = 100;
export const MIN_REPORT_IMAGES = 4;
export const REPORT_BUCKET = "event-reports";

/** Minimum number of days between today and the event date for room bookings. */
export const MIN_BOOKING_ADVANCE_DAYS = 3;
export const CAMPUS_TIME_ZONE = "Asia/Kolkata";

/**
 * Today's date (YYYY-MM-DD) in the campus timezone. Used for booking rules so
 * client and server agree even when the server runs in UTC.
 */
export function campusTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAMPUS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Add calendar days to a YYYY-MM-DD date string without timezone drift. */
export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  const month = `${date.getUTCMonth() + 1}`.padStart(2, "0");
  const day = `${date.getUTCDate()}`.padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

/**
 * Earliest date a room/venue can be booked. Example: if today is the 1st,
 * the earliest bookable date is the 4th (3 days further).
 */
export function earliestBookingDateISO(now: Date = new Date()): string {
  return addDaysISO(campusTodayISO(now), MIN_BOOKING_ADVANCE_DAYS);
}

/** Earliest date a new/updated booking date is allowed. */
export function isBookingDateAllowed(
  dateISO: string,
  now: Date = new Date(),
): boolean {
  return dateISO >= earliestBookingDateISO(now);
}

export function bookingAdvanceMessage(earliestISO?: string): string {
  const earliest = earliestISO ?? earliestBookingDateISO();
  return `Rooms must be booked at least ${MIN_BOOKING_ADVANCE_DAYS} days in advance. Earliest bookable date is ${formatDate(earliest)}.`;
}

export const ADMIN_CONTACT_NAME = "Ansh";
export const ADMIN_CONTACT_PHONE = "7259490848";
export const ADMIN_CONTACT_TEXT = `For any changes, contact Admin - ${ADMIN_CONTACT_NAME} (${ADMIN_CONTACT_PHONE})`;

